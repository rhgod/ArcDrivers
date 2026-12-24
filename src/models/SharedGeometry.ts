import * as THREE from 'three';

/**
 * Geometry and material caches for procedural models. Vehicles, drivers, obstacles and pickups are created and
 * dropped constantly, so anything allocated per instance would pile up in GPU memory. Cached results are shared:
 * never mutate or dispose them.
 */
const geometries = new Map<string, THREE.BufferGeometry>();

function cached<A extends number[], G extends THREE.BufferGeometry>(
  type: string,
  create: (...args: A) => G,
): (...args: A) => G {
  return (...args) => {
    const key = `${type}:${args.join(',')}`;
    let geometry = geometries.get(key) as G | undefined;
    if (!geometry) {
      geometry = create(...args);
      geometries.set(key, geometry);
    }
    return geometry;
  };
}

export const sharedBox = cached('box', (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d));
export const sharedPlane = cached('plane', (w: number, h: number) => new THREE.PlaneGeometry(w, h));
/** An upright plane narrower at the top than at the bottom. */
export const sharedTrapezoid = cached('trapezoid', (bottom: number, top: number, h: number) => {
  const geometry = new THREE.PlaneGeometry(1, h);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setX(i, position.getX(i) * (position.getY(i) > 0 ? top : bottom));
  return geometry;
});
export const sharedCone = cached('cone', (r: number, h: number, segments: number) => new THREE.ConeGeometry(r, h, segments));
export const sharedCylinder = cached('cylinder', (top: number, bottom: number, h: number, segments: number) => (
  new THREE.CylinderGeometry(top, bottom, h, segments)
));
export const sharedTorus = cached('torus', (r: number, tube: number, radial: number, tubular: number) => (
  new THREE.TorusGeometry(r, tube, radial, tubular)
));
export const sharedIcosahedron = cached('icosahedron', (r: number, detail: number) => new THREE.IcosahedronGeometry(r, detail));

const lamberts = new Map<THREE.ColorRepresentation, THREE.MeshLambertMaterial>();

export function sharedLambert(color: THREE.ColorRepresentation): THREE.MeshLambertMaterial {
  let material = lamberts.get(color);
  if (!material) {
    material = new THREE.MeshLambertMaterial({ color });
    lamberts.set(color, material);
  }
  return material;
}
