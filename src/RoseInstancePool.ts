import * as THREE from 'three';

/**
 * Fixed-capacity InstancedMesh pool with a simple free-list allocator.
 * Lets many "idle" rose parts share a handful of draw calls instead of
 * one THREE.Mesh per petal per rose.
 */
export class RoseInstancePool {
  readonly mesh: THREE.InstancedMesh;
  private readonly _free: number[] = [];
  private readonly _hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Instances are spread across world space far beyond the base geometry's
    // local bounds — the default bounding sphere would cause incorrect culling.
    this.mesh.frustumCulled = false;
    for (let i = 0; i < capacity; i++) {
      this.mesh.setMatrixAt(i, this._hidden);
      this._free.push(i);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Allocate a free instance slot, or -1 if the pool is full. */
  allocate(): number {
    return this._free.length > 0 ? this._free.pop()! : -1;
  }

  free(index: number) {
    this.mesh.setMatrixAt(index, this._hidden);
    this._free.push(index);
  }

  setMatrixAt(index: number, matrix: THREE.Matrix4) {
    this.mesh.setMatrixAt(index, matrix);
  }

  markDirty() {
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
