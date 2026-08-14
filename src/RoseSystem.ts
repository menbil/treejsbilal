import * as THREE from 'three';
import { RoseInstancePool } from './RoseInstancePool.ts';

// ── Petal geometry — hand-crafted low-poly oval leaf shape ───────────────────
function makePetalGeo(s = 1): THREE.BufferGeometry {
  const w = 0.20 * s;
  const h = 0.44 * s;
  // 6 vertices: base(0) left(1) left-upper(2) tip(3) right-upper(4) right(5)
  // Slight Z curve so it cups inward (crystal facet effect)
  const verts = new Float32Array([
     0,       0,     0,         // 0 base
    -w,       h*0.28, 0.04*h,  // 1 left
    -w*0.58,  h*0.68, 0.1*h,   // 2 left-upper
     0,       h,     0.13*h,   // 3 tip
     w*0.58,  h*0.68, 0.1*h,   // 4 right-upper
     w,       h*0.28, 0.04*h,  // 5 right
  ]);
  // CCW winding (DoubleSide anyway)
  const idx = [0, 5, 4,  0, 4, 3,  0, 3, 2,  0, 2, 1];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ── Per-layer material — MeshStandardMaterial: responds to lights in roseScene ────
const PETAL_TONES = [0xffddf3, 0xffaada, 0xff77c0, 0xff3399, 0xcc0066] as const;

function makePetalMat(layerIdx: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color:             PETAL_TONES[layerIdx % PETAL_TONES.length],
    emissive:          0xff1493,
    emissiveIntensity: 0.22,
    metalness:         0.18,
    roughness:         0.06,
    transparent:       true,
    opacity:           0.88,
    flatShading:       true,
    side:              THREE.DoubleSide,
  });
}

// ── Free-flying particle (after explosion) — real Mesh, cloned material so its
// fade-out never affects the shared pooled material used by idle roses ────────
interface PetalData {
  mesh:     THREE.Mesh;
  velocity: THREE.Vector3;
  spin:     THREE.Euler;    // angular velocity (rad/s per axis)
}

// ── Single crystal rose ───────────────────────────────────────────────────────
const LAYERS = [
  { count: 6, tilt: 48, scale: 1.00, y: 0.00 },
  { count: 5, tilt: 62, scale: 0.76, y: 0.09 },
  { count: 4, tilt: 74, scale: 0.56, y: 0.17 },
  { count: 3, tilt: 82, scale: 0.36, y: 0.23 },
] as const;

const EXPLOSION_DURATION = 1.7; // seconds

/** How many roses may keep their own point-light glow at once. Beyond this,
 * new roses render fine (fed by ambient/rim lights) but skip the extra light —
 * three.js recompiles shader programs whenever the active light count changes,
 * so an unbounded number of lights would cause visible hitches on every
 * spawn/explosion. */
const MAX_ROSE_LIGHTS = 10;
let _activeLights = 0;

/** Hard cap on simultaneous roses — also sizes the instance pools below. */
const MAX_ROSES = 42;

interface RosePools {
  petals: RoseInstancePool[]; // one pool per layer index
  bud:    RoseInstancePool;
  stem:   RoseInstancePool;
}

interface InstanceSlot {
  pool:        RoseInstancePool;
  index:       number;
  localMatrix: THREE.Matrix4;
}

class Rose {
  /** Detached math-only node (never added to the scene) — holds the rose's
   * transform so idle sway + hit-testing reuse the exact same code as before. */
  readonly group: THREE.Object3D;
  private readonly _scene:     THREE.Scene;
  private readonly _slots:     InstanceSlot[] = []; // idle instanced parts
  private readonly _petals:    PetalData[] = [];    // explosion-only real meshes
  private readonly _phase:     number;
  private readonly _baseY:     number;
  private readonly _rotSpeed:  number;
  private readonly _initTiltX: number;
  private readonly _initTiltZ: number;
  private _light: THREE.PointLight | null = null;

  isExploding = false;
  private _age = 0;

  constructor(scene: THREE.Scene, pos: THREE.Vector3, pools: RosePools) {
    this._scene      = scene;
    this._phase      = Math.random() * Math.PI * 2;
    this._baseY      = pos.y;
    this._rotSpeed   = (Math.random() * 0.28 + 0.07) * (Math.random() < 0.5 ? 1 : -1);
    this._initTiltX  = (Math.random() - 0.5) * 0.80;
    this._initTiltZ  = (Math.random() - 0.5) * 0.50;

    this.group = new THREE.Object3D();
    this.group.position.copy(pos);
    this.group.scale.setScalar(0.7);
    this.group.rotation.x = this._initTiltX;
    this.group.rotation.z = this._initTiltZ;
    this.group.updateMatrixWorld(true);

    this._allocateSlots(pools);
    this._writeInstances();

    if (_activeLights < MAX_ROSE_LIGHTS) {
      this._light = new THREE.PointLight(0xff69b4, 1.2, 1.4);
      this._light.position.set(pos.x, pos.y + 0.1, pos.z);
      scene.add(this._light);
      _activeLights++;
    }
  }

  // ─ Build (allocate instance slots instead of creating meshes) ─────────────

  private _allocateSlots(pools: RosePools) {
    LAYERS.forEach((layer, li) => {
      const pool = pools.petals[li];
      for (let i = 0; i < layer.count; i++) {
        const index = pool.allocate();
        if (index === -1) continue; // pool exhausted — this petal just won't render

        const angle = (i / layer.count) * Math.PI * 2 + li * 0.44; // spiral twist
        const r     = 0.045 * layer.scale;
        const position = new THREE.Vector3(Math.sin(angle) * r, layer.y, Math.cos(angle) * r);
        // Rotation: Y = azimuth, then X = tilt outward (negative = tip away from center)
        const quaternion = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-(layer.tilt * Math.PI) / 180, angle, 0, 'YXZ'),
        );
        const localMatrix = new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(1, 1, 1));
        this._slots.push({ pool, index, localMatrix });
      }
    });

    const budIndex = pools.bud.allocate();
    if (budIndex !== -1) {
      const localMatrix = new THREE.Matrix4().compose(
        new THREE.Vector3(0, 0.18, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1),
      );
      this._slots.push({ pool: pools.bud, index: budIndex, localMatrix });
    }

    const stemIndex = pools.stem.allocate();
    if (stemIndex !== -1) {
      const localMatrix = new THREE.Matrix4().compose(
        new THREE.Vector3(0, -0.40, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1),
      );
      this._slots.push({ pool: pools.stem, index: stemIndex, localMatrix });
    }
  }

  private _writeInstances() {
    const world = new THREE.Matrix4();
    this._slots.forEach(slot => {
      world.multiplyMatrices(this.group.matrixWorld, slot.localMatrix);
      slot.pool.setMatrixAt(slot.index, world);
    });
  }

  // ─ Interaction ────────────────────────────────────────────────────────────

  /** Bounding-sphere hit test — generous radius for easy clicking. */
  checkHit(ray: THREE.Ray): boolean {
    const center = new THREE.Vector3();
    this.group.getWorldPosition(center);
    return ray.distanceToPoint(center) < 0.55;
  }

  explode() {
    if (this.isExploding) return;
    this.isExploding = true;

    const wPos   = new THREE.Vector3();
    const wQuat  = new THREE.Quaternion();
    const wScale = new THREE.Vector3();
    const world  = new THREE.Matrix4();

    this._slots.forEach(slot => {
      world.multiplyMatrices(this.group.matrixWorld, slot.localMatrix);
      world.decompose(wPos, wQuat, wScale);

      // Free-flying particle: real Mesh sharing the pool's geometry, but with
      // its own cloned (transparent) material so its fade doesn't leak into
      // the shared instanced material used by every other idle rose.
      const material = (slot.pool.mesh.material as THREE.Material).clone();
      material.transparent = true;
      const mesh = new THREE.Mesh(slot.pool.mesh.geometry, material);
      mesh.position.copy(wPos);
      mesh.quaternion.copy(wQuat);
      mesh.scale.copy(wScale);
      this._scene.add(mesh);

      // Burst outward: radial direction + upward pop
      const radial = wPos.clone().sub(this.group.position).normalize();
      const velocity = new THREE.Vector3(
        radial.x * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2,
        Math.random() * 3.5 + 0.8,
        radial.z * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2,
      );
      const spin = new THREE.Euler(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
      );
      this._petals.push({ mesh, velocity, spin });

      slot.pool.free(slot.index);
    });
    this._slots.length = 0;

    if (this._light) {
      this._scene.remove(this._light);
      this._light = null;
      _activeLights--;
    }
  }

  // ─ Update — returns true when it's safe to remove ─────────────────────────

  update(time: number, delta: number): boolean {
    if (this.isExploding) {
      this._age += delta;
      const t = this._age / EXPLOSION_DURATION;

      this._petals.forEach(pd => {
        // Gravity
        pd.velocity.y -= 6 * delta;
        // Position
        pd.mesh.position.addScaledVector(pd.velocity, delta);
        // Rotation (angular velocity stored in pd.spin as rad/s per axis)
        pd.mesh.rotation.x += pd.spin.x * delta;
        pd.mesh.rotation.y += pd.spin.y * delta;
        pd.mesh.rotation.z += pd.spin.z * delta;
        // Fade — material-type agnostic
        (pd.mesh.material as THREE.Material).opacity = Math.max(0, 0.9 * (1 - t * t));
      });

      if (t >= 1) {
        this._petals.forEach(pd => {
          this._scene.remove(pd.mesh);
          (pd.mesh.material as THREE.Material).dispose();
        });
        this._petals.length = 0;
        return true; // signal: remove me
      }
      return false;
    }

    // Idle: float + varied spin + organic sway
    this.group.position.y = this._baseY + Math.sin(time * 1.1 + this._phase) * 0.05;
    this.group.rotation.y = time * this._rotSpeed + this._phase;
    this.group.rotation.x = this._initTiltX + Math.sin(time * 0.35 + this._phase) * 0.07;
    this.group.rotation.z = this._initTiltZ + Math.cos(time * 0.28 + this._phase + 1) * 0.045;
    this.group.updateMatrixWorld(true);
    this._writeInstances();
    if (this._light) this._light.position.set(this.group.position.x, this.group.position.y + 0.1, this.group.position.z);
    return false;
  }

  dispose() {
    if (this.isExploding) return;
    this._slots.forEach(slot => slot.pool.free(slot.index));
    this._slots.length = 0;
    if (this._light) {
      this._scene.remove(this._light);
      this._light = null;
      _activeLights--;
    }
  }
}

// ── RoseSystem — public API ───────────────────────────────────────────────────
export class RoseSystem {
  private _roses: Rose[] = [];
  private readonly _scene:      THREE.Scene;
  private readonly _spawnPlane: THREE.Plane;
  private readonly _pools:      RosePools;
  private readonly _poolMeshes: THREE.InstancedMesh[];

  // Ajout de la propriété pour stocker ton callback
  public onRoseExplode?: () => void;

  // On ajoute le callback en paramètre optionnel du constructeur
  constructor(scene: THREE.Scene, onRoseExplode?: () => void) {
    this._scene = scene;
    this._spawnPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2);
    this.onRoseExplode = onRoseExplode;

    // One InstancedMesh per layer (+ bud + stem) shared by every idle rose —
    // this keeps draw calls flat (6 total) no matter how many roses exist.
    const petalPools = LAYERS.map(
      (layer, li) => new RoseInstancePool(makePetalGeo(layer.scale), makePetalMat(li), MAX_ROSES * layer.count),
    );

    const budGeo = new THREE.SphereGeometry(0.08, 5, 4);
    const budMat = new THREE.MeshStandardMaterial({
      color: 0xff1493, emissive: 0xff69b4, emissiveIntensity: 0.55,
      metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.95, flatShading: true,
    });
    const stemGeo = new THREE.CylinderGeometry(0.018, 0.032, 0.68, 6);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x1e6b2e, flatShading: true });

    this._pools = {
      petals: petalPools,
      bud:    new RoseInstancePool(budGeo, budMat, MAX_ROSES),
      stem:   new RoseInstancePool(stemGeo, stemMat, MAX_ROSES),
    };

    this._poolMeshes = [...petalPools.map(p => p.mesh), this._pools.bud.mesh, this._pools.stem.mesh];
    this._poolMeshes.forEach(mesh => scene.add(mesh));
  }

  /** Call on left-click: spawns a rose or explodes an existing one. */
  handleClick(ray: THREE.Ray) {
    // Check if an existing rose is hit
    for (const rose of this._roses) {
      if (!rose.isExploding && rose.checkHit(ray)) {
        rose.explode();

        // DÉCLENCHEMENT DU SCROLL ICI
        if (this.onRoseExplode) {
          this.onRoseExplode();
        }

        return;
      }
    }
    if (this._roses.length >= MAX_ROSES) return;
    // Spawn new rose at click world position
    const pos = new THREE.Vector3();
    ray.intersectPlane(this._spawnPlane, pos);
    this._roses.push(new Rose(this._scene, pos, this._pools));
  }

  /** Spawn a rose unconditionally (used for music-reactive auto-spawn). */
  spawnAt(ray: THREE.Ray) {
    if (this._roses.length >= MAX_ROSES) return;
    const pos = new THREE.Vector3();
    ray.intersectPlane(this._spawnPlane, pos);
    this._roses.push(new Rose(this._scene, pos, this._pools));
  }

  /** Returns true when cursor is over any live rose. */
  checkAnyHover(ray: THREE.Ray): boolean {
    return this._roses.some(r => !r.isExploding && r.checkHit(ray));
  }

  /** Call every frame. */
  update(time: number, delta: number) {
    this._roses = this._roses.filter(r => !r.update(time, delta));
    this._pools.petals.forEach(p => p.markDirty());
    this._pools.bud.markDirty();
    this._pools.stem.markDirty();
  }

  dispose() {
    this._roses.forEach(r => r.dispose());
    this._roses = [];
    this._poolMeshes.forEach(mesh => this._scene.remove(mesh));
  }
}
