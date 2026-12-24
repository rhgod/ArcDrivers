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

/** Height of a side-view line at `z`; the points run from the tail to the nose. */
export function heightAt(line: readonly Point[], z: number): number {
  const next = line.findIndex(([pz]) => pz >= z);
  if (next === 0) return line[0][1];
  if (next < 0) return line[line.length - 1][1];
  const [z0, y0] = line[next - 1];
  const [z1, y1] = line[next];
  return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
}

/** How high the underside has to clear the wheels at `z`. */
export function archAt(z: number, arches: readonly number[], radius: number, hub: number, sill: number): number {
  return arches.reduce((y, axle) => {
    const offset = Math.abs(z - axle);
    return offset < radius ? Math.max(y, hub + Math.sqrt(radius * radius - offset * offset)) : y;
  }, sill);
}

export type Hull = {
  line: readonly Point[]; // Beltline and bonnet, tail to nose
  halfWidth: number;
  arches: readonly number[];
  radius?: number;
  hub?: number;
  sill?: number;
};

/**
 * A car body lofted through cross sections: sill, a shoulder that swells over each wheel, a ledge tucked in under the
 * windows and a crowned deck. Both ends draw in, and the arches are openings in the body itself.
 */
export function carShell(key: string, { line, halfWidth, arches, radius = 0.43, hub = 0.36, sill = 0.31 }: Hull, material: THREE.Material): THREE.Mesh {
  const geometry = cached(`shell:${key}`, () => {
    const tail = line[0][0];
    const nose = line[line.length - 1][0];
    const stations = [tail, tail + 0.07, tail + 0.24, nose - 0.24, nose - 0.07, nose, ...line.map(([z]) => z)];
    for (const axle of arches) {
      for (let i = 0; i <= 8; i++) stations.push(axle - Math.cos((i / 8) * Math.PI) * radius);
      stations.push(axle - radius - 0.1, axle + radius + 0.1);
    }
    const zs = [...new Set(stations.filter((z) => z >= tail && z <= nose).map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);

    const sections = zs.map((z) => {
      const end = Math.min(z - tail, nose - z);
      const draw = end >= 0.24 ? 0 : (1 - end / 0.24) ** 2; // Plan view rounds off into both ends
      const belt = heightAt(line, z);
      // Beyond the axles the underside lifts and tucks in, so the tyres show from in front and behind
      const overhang = Math.min(1, Math.max(0, ...arches.map((axle) => (Math.abs(z) - Math.abs(axle) - radius * 0.7) / 0.15)));
      const bottom = Math.max(archAt(z, arches, radius, hub, sill), sill + overhang * 0.13) + draw * 0.03;
      const flare = Math.max(0, ...arches.map((axle) => 1 - Math.abs(z - axle) / (radius + 0.1)));
      const wide = halfWidth - draw * 0.08 - 0.025 + Math.min(0.035, flare * 0.06);
      const shoulder = Math.max(bottom + 0.035, belt - 0.14);
      const right: [number, number][] = [
        [wide - 0.035 - overhang * 0.2, bottom], [wide, shoulder], [halfWidth - 0.11 - draw * 0.08, belt], [0, belt + 0.025],
      ];
      const ring = [...right, ...right.slice(0, -1).reverse().map(([x, y]): [number, number] => [-x, y])];
      return ring.map(([x, y]) => new THREE.Vector3(x, y, z));
    });

    const points: THREE.Vector3[] = [];
    const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void => {
      points.push(a, b, c, a, c, d);
    };
    const count = sections[0].length;
    for (let s = 0; s < sections.length - 1; s++) {
      const [a, b] = [sections[s], sections[s + 1]];
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count; // The last strip closes the underside
        quad(a[i], a[j], b[j], b[i]);
      }
    }
    // End faces
    for (const [ring, flip] of [[sections[0], true], [sections[sections.length - 1], false]] as const) {
      for (let i = 1; i < count - 1; i++) {
        const [b, c] = flip ? [ring[i + 1], ring[i]] : [ring[i], ring[i + 1]];
        points.push(ring[0], b, c);
      }
    }
    const shell = new THREE.BufferGeometry().setFromPoints(points);
    shell.computeVertexNormals(); // Unshared corners, so every facet stays flat
    shell.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length * 2), 2));
    return shell;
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
