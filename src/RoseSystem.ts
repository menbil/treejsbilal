import * as THREE from 'three';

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

// ── Per-petal material — MeshStandardMaterial: responds to lights in roseScene ────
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

// ── Petal particle (after explosion) ─────────────────────────────────────────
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

class Rose {
  readonly group: THREE.Group;
  private readonly _scene:     THREE.Scene;
  private readonly _petals:    PetalData[] = [];
  private readonly _phase:     number;
  private readonly _baseY:     number;
  private readonly _rotSpeed:  number;
  private readonly _initTiltX: number;
  private readonly _initTiltZ: number;

  isExploding = false;
  private _age = 0;

  constructor(scene: THREE.Scene, pos: THREE.Vector3) {
    this._scene      = scene;
    this._phase      = Math.random() * Math.PI * 2;
    this._baseY      = pos.y;
    this._rotSpeed   = (Math.random() * 0.28 + 0.07) * (Math.random() < 0.5 ? 1 : -1);
    this._initTiltX  = (Math.random() - 0.5) * 0.80;
    this._initTiltZ  = (Math.random() - 0.5) * 0.50;

    this.group = new THREE.Group();
    this.group.position.copy(pos);
    this.group.scale.setScalar(0.7);
    this.group.rotation.x = this._initTiltX;
    this.group.rotation.z = this._initTiltZ;
    scene.add(this.group);

    this._buildPetals();
    this._buildStemAndBud();
    this._buildGlow();
  }

  // ─ Build ─────────────────────────────────────────────────────────────────

  private _buildPetals() {
    LAYERS.forEach((layer, li) => {
      const geo = makePetalGeo(layer.scale);
      for (let i = 0; i < layer.count; i++) {
        const angle = (i / layer.count) * Math.PI * 2 + li * 0.44; // spiral twist
        const mat   = makePetalMat(li);
        const mesh  = new THREE.Mesh(geo, mat);

        // Rotation: Y = azimuth, then X = tilt outward (negative = tip away from center)
        mesh.rotation.order = 'YXZ';
        mesh.rotation.y = angle;
        mesh.rotation.x = -(layer.tilt * Math.PI) / 180;

        // Slight radial offset so bases don't all overlap
        const r = 0.045 * layer.scale;
        mesh.position.set(Math.sin(angle) * r, layer.y, Math.cos(angle) * r);

        this.group.add(mesh);
        this._petals.push({
          mesh,
          velocity: new THREE.Vector3(),
          spin:     new THREE.Euler(),
        });
      }
    });
  }

  private _buildStemAndBud() {
    const budGeo = new THREE.SphereGeometry(0.08, 5, 4);
    const budMat = new THREE.MeshStandardMaterial({
      color: 0xff1493, emissive: 0xff69b4, emissiveIntensity: 0.55,
      metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.95, flatShading: true,
    });
    const bud = new THREE.Mesh(budGeo, budMat);
    bud.position.y = 0.18;
    this.group.add(bud);
    this._petals.push({ mesh: bud, velocity: new THREE.Vector3(), spin: new THREE.Euler() });

    const stemGeo = new THREE.CylinderGeometry(0.018, 0.032, 0.68, 6);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x1e6b2e, flatShading: true });
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = -0.40;
    this.group.add(stem);
    this._petals.push({ mesh: stem, velocity: new THREE.Vector3(), spin: new THREE.Euler() });
  }

  private _buildGlow() {
    // Soft crystal inner light — illuminates petals from the rose heart
    const light = new THREE.PointLight(0xff69b4, 1.2, 1.4);
    light.position.y = 0.1;
    this.group.add(light);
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

    // Bake all child world matrices
    this.group.updateWorldMatrix(true, true);

    const wPos   = new THREE.Vector3();
    const wQuat  = new THREE.Quaternion();
    const wScale = new THREE.Vector3();

    this._petals.forEach(pd => {
      pd.mesh.matrixWorld.decompose(wPos, wQuat, wScale);

      // Re-parent to scene root (Three.js removes from group automatically)
      this._scene.add(pd.mesh);
      pd.mesh.position.copy(wPos);
      pd.mesh.quaternion.copy(wQuat);
      pd.mesh.scale.copy(wScale);

      // Burst outward: radial direction + upward pop
      const radial = wPos.clone().sub(this.group.position).normalize();
      pd.velocity.set(
        radial.x * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2,
        Math.random() * 3.5 + 0.8,
        radial.z * (2 + Math.random() * 4) + (Math.random() - 0.5) * 2,
      );
      pd.spin.set(
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
        (Math.random() - 0.5) * 8,
      );
    });

    this._scene.remove(this.group);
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
          pd.mesh.geometry.dispose();
          (pd.mesh.material as THREE.Material).dispose();
        });
        return true; // signal: remove me
      }
      return false;
    }

    // Idle: float + varied spin + organic sway
    this.group.position.y = this._baseY + Math.sin(time * 1.1 + this._phase) * 0.05;
    this.group.rotation.y = time * this._rotSpeed + this._phase;
    this.group.rotation.x = this._initTiltX + Math.sin(time * 0.35 + this._phase) * 0.07;
    this.group.rotation.z = this._initTiltZ + Math.cos(time * 0.28 + this._phase + 1) * 0.045;
    return false;
  }

  dispose() {
    if (!this.isExploding) this._scene.remove(this.group);
  }
}

// ── RoseSystem — public API ───────────────────────────────────────────────────
export class RoseSystem {
  private _roses: Rose[] = [];
  private readonly _scene:      THREE.Scene;
  private readonly _spawnPlane: THREE.Plane;

  constructor(scene: THREE.Scene) {
    this._scene = scene;
    // Spawn roses at z = 2 (in front of GIF planes at z=0..−3)
    this._spawnPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2);
  }

  /** Call on left-click: spawns a rose or explodes an existing one. */
  handleClick(ray: THREE.Ray) {
    // Check if an existing rose is hit
    for (const rose of this._roses) {
      if (!rose.isExploding && rose.checkHit(ray)) {
        rose.explode();
        return;
      }
    }
    // Spawn new rose at click world position
    const pos = new THREE.Vector3();
    ray.intersectPlane(this._spawnPlane, pos);
    this._roses.push(new Rose(this._scene, pos));
  }

  /** Spawn a rose unconditionally (used for music-reactive auto-spawn). */
  spawnAt(ray: THREE.Ray) {
    const pos = new THREE.Vector3();
    ray.intersectPlane(this._spawnPlane, pos);
    this._roses.push(new Rose(this._scene, pos));
  }

  /** Returns true when cursor is over any live rose. */
  checkAnyHover(ray: THREE.Ray): boolean {
    return this._roses.some(r => !r.isExploding && r.checkHit(ray));
  }

  /** Call every frame. */
  update(time: number, delta: number) {
    this._roses = this._roses.filter(r => !r.update(time, delta));
  }

  dispose() {
    this._roses.forEach(r => r.dispose());
    this._roses = [];
  }
}
