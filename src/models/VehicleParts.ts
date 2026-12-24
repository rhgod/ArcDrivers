import * as THREE from 'three';
import { sharedCylinder, sharedLambert, sharedTorus } from './SharedGeometry.ts';

/** Shaped parts for the drivers' own vehicles. Geometry is cached and shared: never mutate or dispose it. */
export type Point = readonly [z: number, y: number];

const cache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, create: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = create();
    cache.set(key, geometry);
  }
  return geometry;
}

function prism(shape: THREE.Shape, width: number, bevel: number): THREE.BufferGeometry {
  const depth = width - bevel * 2;
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 10,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel, // The outline stays where it was drawn
    bevelSegments: 2,
  }).translate(0, 0, -depth / 2).rotateY(-Math.PI / 2);
}

/**
 * A side view (points from the rear end to the front, over the top) stretched across the car, with chamfered edges.
 * `arches` cuts the wheel openings out of the underside.
 */
export function sideProfile(
  key: string,
  top: readonly Point[],
  width: number,
  material: THREE.Material,
  { bottom = 0.3, arches = [], radius = 0.43, hub = 0.36, bevel = 0.06 }: {
    bottom?: number;
    arches?: readonly number[];
    radius?: number;
    hub?: number;
    bevel?: number;
  } = {},
): THREE.Mesh {
  const geometry = cached(`profile:${key}`, () => {
    const shape = new THREE.Shape();
    const [rear, front] = [top[0], top[top.length - 1]];
    const reach = Math.sqrt(radius * radius - (bottom - hub) ** 2);
    const start = Math.asin((bottom - hub) / radius);
    shape.moveTo(rear[0], rear[1]);
    shape.lineTo(rear[0] + 0.04, bottom);
    for (const z of [...arches].sort((a, b) => a - b)) {
      shape.lineTo(z - reach, bottom);
      shape.absarc(z, hub, radius, Math.PI - start, start, true);
    }
    shape.lineTo(front[0] - 0.04, bottom);
    for (const [z, y] of [...top].reverse()) shape.lineTo(z, y);
    return prism(shape, width, bevel);
  });
  return new THREE.Mesh(geometry, material);
}

/** A closed side view stretched across the car: roofs, tanks, tails. */
export function slab(key: string, points: readonly Point[], width: number, material: THREE.Material, bevel = 0.03): THREE.Mesh {
  const geometry = cached(`slab:${key}`, () => {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    return prism(shape, width, bevel);
  });
  return new THREE.Mesh(geometry, material);
}

/** A flat panel with cut corners facing along the car: lamps and their lenses. Corners run anticlockwise, seen from the front. */
export function panel(key: string, corners: readonly (readonly [x: number, y: number])[], depth: number, material: THREE.Material): THREE.Mesh {
  const geometry = cached(`panel:${key}`, () => new THREE.ExtrudeGeometry(
    new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))),
    { depth, bevelEnabled: false },
  ).translate(0, 0, -depth / 2));
  return new THREE.Mesh(geometry, material);
}

/** A rectangle with its corners cut, as `panel` takes it. */
export function chamfered(w: number, h: number, cut: number): [number, number][] {
  const x = w / 2;
  const y = h / 2;
  return [[-x + cut, -y], [x - cut, -y], [x, -y + cut], [x, y - cut], [x - cut, y], [-x + cut, y], [-x, y - cut], [-x, -y + cut]];
}

/** Half ring over a wheel, lying flat against the side of the car. */
export function archFlare(radius: number, tube: number, material: THREE.Material): THREE.Mesh {
  const geometry = cached(`arch:${radius},${tube}`, () => new THREE.TorusGeometry(radius, tube, 4, 14, Math.PI).rotateY(Math.PI / 2));
  return new THREE.Mesh(geometry, material);
}

/** A round bar from one point to another. */
export function rod(
  parent: THREE.Object3D,
  from: readonly [number, number, number],
  to: readonly [number, number, number],
  radius: number,
  material: THREE.Material,
  segments = 8,
): THREE.Mesh {
  const a = new THREE.Vector3(...from);
  const axis = new THREE.Vector3(...to).sub(a);
  const mesh = new THREE.Mesh(sharedCylinder(radius, radius, 1, segments), material);
  mesh.scale.y = axis.length();
  mesh.position.copy(a).addScaledVector(axis, 0.5);
  mesh.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis.normalize());
  parent.add(mesh);
  return mesh;
}

/** A disc or drum whose axle runs across the car. */
export function disc(parent: THREE.Object3D, radius: number, width: number, material: THREE.Material, x = 0, y = 0, z = 0, segments = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(sharedCylinder(radius, radius, width, segments), material);
  mesh.rotation.z = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export type RimStyle = { face: number; spoke: number; spokes: number; split: number; cap: number };

/** Road wheel with a rounded tyre and a spoked alloy facing `side`. One group, so it spins as a whole. */
export function alloyWheel(side: number, style: RimStyle): THREE.Group {
  const g = new THREE.Group();
  const rubber = sharedLambert(0x15181d);
  const spoke = sharedLambert(style.spoke);
  disc(g, 0.33, 0.24, rubber);
  for (const x of [-0.09, 0.09]) {
    const shoulder = new THREE.Mesh(sharedTorus(0.305, 0.055, 6, 20), rubber);
    shoulder.rotation.y = Math.PI / 2;
    shoulder.position.x = x;
    g.add(shoulder);
  }
  disc(g, 0.245, 0.02, sharedLambert(style.face), side * 0.128);
  const lip = new THREE.Mesh(sharedTorus(0.236, 0.022, 5, 20), spoke);
  lip.rotation.y = Math.PI / 2;
  lip.position.x = side * 0.142;
  g.add(lip);
  for (let i = 0; i < style.spokes; i++) {
    const arm = new THREE.Group();
    arm.rotation.x = (i / style.spokes) * Math.PI * 2;
    for (const offset of style.split ? [-style.split, style.split] : [0]) {
      const bar = new THREE.Mesh(sharedCylinder(0.02, 0.03, 0.2, 5), spoke);
      bar.position.set(side * 0.142, 0.14, offset * 0.6);
      bar.rotation.x = offset * 4;
      arm.add(bar);
    }
    g.add(arm);
  }
  disc(g, 0.07, 0.05, spoke, side * 0.145, 0, 0, 10);
  disc(g, 0.032, 0.02, sharedLambert(style.cap), side * 0.175, 0, 0, 8);
  return g;
}
