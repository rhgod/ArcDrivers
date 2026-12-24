import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Plain colours move into the vertices, so parts of any colour share one material and one draw call. */
const SOLID_LAMBERT = new THREE.MeshLambertMaterial({ vertexColors: true });
const SOLID_BASIC = new THREE.MeshBasicMaterial({ vertexColors: true });

const cache = new Map<string, THREE.BufferGeometry>();
const merged = new WeakSet<THREE.Object3D>();

function getSolidMaterial(material: THREE.Material): THREE.Material | null {
  const { map, vertexColors } = material as THREE.MeshLambertMaterial;
  if (map || vertexColors || material.transparent || material.side !== THREE.FrontSide) return null;
  if (material instanceof THREE.MeshLambertMaterial && !material.flatShading && !material.emissive.getHex()) return SOLID_LAMBERT;
  return material instanceof THREE.MeshBasicMaterial ? SOLID_BASIC : null;
}

function bake(mesh: THREE.Mesh, node: THREE.Object3D, solid: boolean): THREE.BufferGeometry {
  const matrix = new THREE.Matrix4();
  for (let part: THREE.Object3D = mesh; part !== node; part = part.parent!) {
    part.updateMatrix();
    matrix.premultiply(part.matrix);
  }
  const geometry = mesh.geometry.clone().applyMatrix4(matrix);
  const count = geometry.getAttribute('position').count;
  if (!geometry.index) geometry.setIndex(Array.from({ length: count }, (_, i) => i));
  if (solid) {
    const { r, g, b } = (mesh.material as THREE.MeshLambertMaterial).color;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  return geometry;
}

/**
 * Merges every mesh that never moves on its own, so a model costs a few draw calls instead of one per part.
 * `moving` lists the parts that are animated, hidden, recoloured or looked up later; groups among them are merged
 * within themselves, unless they went through here already, like a driver in a car. `paint` is a material that differs between models sharing a key, so it keeps its own mesh.
 * Geometry is cached: models built with the same key must have identical parts.
 */
export function mergeStatic(node: THREE.Object3D, key: string, moving: (THREE.Object3D | null | undefined)[] = [], paint?: THREE.Material): void {
  if (merged.has(node)) return;
  merged.add(node);
  const pivots = new Set(moving.filter((part) => part) as THREE.Object3D[]);
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  const inner: THREE.Object3D[] = [];

  /** Returns true when something below still moves, which means this part has to stay. */
  const collect = (part: THREE.Object3D): boolean => {
    let holdsPivot = false;
    for (const child of part.children) {
      if (pivots.has(child)) {
        inner.push(child);
        holdsPivot = true;
      } else if (collect(child)) {
        holdsPivot = true;
      }
    }
    if (part !== node && part instanceof THREE.Mesh && !holdsPivot) {
      const material = part.material as THREE.Material;
      const target = material === paint ? material : getSolidMaterial(material) ?? material;
      const batch = batches.get(target);
      if (batch) batch.push(part);
      else batches.set(target, [part]);
    }
    return holdsPivot;
  };
  collect(node);

  let index = 0;
  const replaced: THREE.Mesh[] = []; // Detached last: a part may hang on another one
  const results: THREE.Mesh[] = [];
  for (const [material, meshes] of batches) {
    const batchKey = `${key}/${index++}`;
    if (meshes.length === 1) continue;
    let geometry = cache.get(batchKey);
    if (!geometry) {
      const solid = material === SOLID_LAMBERT || material === SOLID_BASIC;
      const parts = meshes.map((mesh) => bake(mesh, node, solid));
      geometry = mergeGeometries(parts);
      cache.set(batchKey, geometry);
    }
    replaced.push(...meshes);
    results.push(new THREE.Mesh(geometry, material));
  }
  for (const mesh of replaced) mesh.removeFromParent();
  if (results.length) node.add(...results);

  inner.forEach((part, i) => mergeStatic(part, `${key}/p${i}`, moving, paint));
}
