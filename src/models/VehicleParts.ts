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
  round: number; // How far both ends draw in, seen from above
  radius?: number;
};

const HUB = 0.36;
const SILL = 0.31;
const RADIUS = 0.43;

function section(z: number, { line, halfWidth, arches, round, radius = RADIUS }: Hull) {
  const end = Math.min(z - line[0][0], line[line.length - 1][0] - z);
  const draw = end >= 0.26 ? 0 : (1 - Math.max(0, end) / 0.26) ** 2;
  const belt = heightAt(line, z);
  // Beyond the axles the underside lifts and tucks in, so the tyres show from in front and behind
  const overhang = Math.min(1, Math.max(0, ...arches.map((axle) => (Math.abs(z) - Math.abs(axle) - radius * 0.7) / 0.15)));
  const bottom = Math.max(archAt(z, arches, radius, HUB, SILL), SILL + overhang * 0.13) + draw * 0.03;
  const flare = Math.max(0, ...arches.map((axle) => 1 - Math.abs(z - axle) / (radius + 0.1)));
  const wide = halfWidth - draw * round - 0.025 + Math.min(0.035, flare * 0.06);
  return {
    bottom, belt,
    shoulder: Math.max(bottom + 0.035, belt - 0.14),
    foot: wide - 0.035 - overhang * 0.2,
    wide,
    ledge: halfWidth - 0.11 - draw * round,
  };
}

/**
 * A car body lofted through cross sections: sill, a shoulder that swells over each wheel, a ledge tucked in under the
 * windows and a crowned deck. The arches are openings in the body itself.
 */
export function carShell(key: string, hull: Hull, material: THREE.Material): THREE.Mesh {
  const geometry = cached(`shell:${key}`, () => {
    const { line, arches, radius = RADIUS } = hull;
    const tail = line[0][0];
    const nose = line[line.length - 1][0];
    const stations = [tail, tail + 0.07, tail + 0.26, nose - 0.26, nose - 0.07, nose, ...line.map(([z]) => z)];
    for (const axle of arches) {
      for (let i = 0; i <= 8; i++) stations.push(axle - Math.cos((i / 8) * Math.PI) * radius);
      stations.push(axle - radius - 0.1, axle + radius + 0.1);
    }
    const zs = [...new Set(stations.filter((z) => z >= tail && z <= nose).map((z) => Math.round(z * 1000) / 1000))].sort((a, b) => a - b);
    const sections = zs.map((z) => {
      const { bottom, shoulder, belt, foot, wide, ledge } = section(z, hull);
      const right: [number, number][] = [[foot, bottom], [wide, shoulder], [ledge, belt], [0, belt + 0.025]];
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
    return solid(points);
  });
  return new THREE.Mesh(geometry, material);
}

/** Loose triangles with what `mergeStatic` needs. Corners are not shared, so every facet stays flat. */
function solid(points: THREE.Vector3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(points.length * 2), 2));
  return geometry;
}

/** A band round one arch that lies on the shell, with a lip turning in under it. */
export function archBand(key: string, hull: Hull, axle: number, side: number, band: number, material: THREE.Material): THREE.Mesh {
  const geometry = cached(`band:${key}:${axle}:${side}`, () => {
    const radius = hull.radius ?? RADIUS;
    const surface = (z: number, y: number, out: number): THREE.Vector3 => {
      const { bottom, shoulder, belt, foot, wide, ledge } = section(z, hull);
      const x = y <= shoulder
        ? THREE.MathUtils.mapLinear(Math.max(y, bottom), bottom, shoulder, foot, wide)
        : THREE.MathUtils.mapLinear(Math.min(y, belt), shoulder, belt, wide, ledge);
      return new THREE.Vector3(side * (x + out), y, z);
    };
    const points: THREE.Vector3[] = [];
    const outward = new THREE.Vector3(side, 0, 0);
    const steps = 10;
    const at = (i: number, r: number, out: number): THREE.Vector3 => {
      const angle = (i / steps) * Math.PI;
      return surface(axle - Math.cos(angle) * r, HUB - 0.04 + Math.sin(angle) * r, out);
    };
    for (let i = 0; i < steps; i++) {
      const inner = [at(i, radius, 0.022), at(i + 1, radius, 0.022)];
      const rim = [at(i, radius + band, 0.012), at(i + 1, radius + band, 0.012)];
      facet(points, [inner[0], rim[0], rim[1], inner[1]], outward);
      const under = [inner[0].clone().setX(inner[0].x - side * 0.12), inner[1].clone().setX(inner[1].x - side * 0.12)];
      const angle = ((i + 0.5) / steps) * Math.PI;
      facet(points, [under[0], inner[0], inner[1], under[1]], new THREE.Vector3(0, -Math.sin(angle), Math.cos(angle)));
    }
    return solid(points);
  });
  return new THREE.Mesh(geometry, material);
}

/** Adds a flat convex polygon as triangles facing `outward`, whatever order its corners came in. */
function facet(points: THREE.Vector3[], corners: readonly THREE.Vector3[], outward: THREE.Vector3): void {
  const triangle = new THREE.Triangle();
  const normal = new THREE.Vector3();
  for (let i = 1; i < corners.length - 1; i++) {
    triangle.set(corners[0], corners[i], corners[i + 1]).getNormal(normal);
    if (normal.dot(outward) < 0) points.push(corners[0], corners[i + 1], corners[i]);
    else points.push(corners[0], corners[i], corners[i + 1]);
  }
}

export type Cabin = {
  halfWidth: number; // At the beltline
  lean: number; // How far each side tips in by the roof
  beltY: number;
  topY: number;
  front: readonly [belt: number, roof: number]; // Windscreen, as z at its foot and top
  rear: readonly [belt: number, roof: number];
  pillarB: number;
  pillarC: readonly [belt: number, roof: number]; // Front edge of the rear pillar
  sill: number; // Painted height of the tailgate under the rear window
  roofEnd: readonly [z: number, lift: number]; // Lip over the rear window
  sunroof?: readonly [from: number, to: number];
};

export type CabinPaint = {
  body: THREE.Material;
  roof: THREE.Material;
  pillar: THREE.Material;
  trim: THREE.Material;
  glass: THREE.Material;
  rearGlass: THREE.Material;
};

/**
 * The greenhouse as one closed skin: pillars, windows, tailgate and domed roof share their edges. Returns the four
 * side windows, front then rear for each side, which sit at the height of `beltY`/`topY`'s middle so they can drop.
 */
export function greenhouse(parent: THREE.Object3D, key: string, cabin: Cabin, paint: CabinPaint): THREE.Mesh[] {
  const { halfWidth, lean, beltY, topY, front, rear, pillarB, pillarC, sill, roofEnd, sunroof } = cabin;
  const height = topY - beltY;
  const widthAt = (y: number): number => halfWidth - (lean * (y - beltY)) / height;
  const along = ([belt, roof]: readonly [number, number], y: number): number => belt + ((roof - belt) * (y - beltY)) / height;
  const add = (name: string, material: THREE.Material, build: (points: THREE.Vector3[]) => void, y = 0): THREE.Mesh => {
    const geometry = cached(`cabin:${key}:${name}`, () => {
      const points: THREE.Vector3[] = [];
      build(points);
      return solid(points).translate(0, -y, 0);
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    parent.add(mesh);
    return mesh;
  };

  const windows: THREE.Mesh[] = [];
  const low = beltY + 0.035;
  const high = topY - 0.055;
  const sideY = (beltY + topY) / 2;
  for (const side of [-1, 1]) {
    const out = new THREE.Vector3(side, 0.2, 0);
    // A strip of the side between two edges, each given as z at a height
    const strip = (from: (y: number) => number, to: (y: number) => number, y0: number, y1: number) => (points: THREE.Vector3[]) => {
      const at = (z: number, y: number): THREE.Vector3 => new THREE.Vector3(side * widthAt(y), y, z);
      facet(points, [at(from(y0), y0), at(to(y0), y0), at(to(y1), y1), at(from(y1), y1)], out);
    };
    const windscreen = (y: number): number => along(front, y);
    const windscreenInner = (y: number): number => along(front, y) - 0.075;
    const quarter = (y: number): number => along(pillarC, y);
    const tail = (y: number): number => along(rear, y);
    add(`a${side}`, paint.trim, strip(windscreenInner, windscreen, beltY, topY));
    add(`b${side}`, paint.trim, strip(() => pillarB - 0.035, () => pillarB + 0.035, beltY, topY));
    add(`c${side}`, paint.pillar, strip(tail, quarter, beltY, topY));
    add(`sill${side}`, paint.trim, strip(quarter, windscreenInner, beltY, low));
    add(`rail${side}`, paint.trim, strip(quarter, windscreenInner, high, topY));
    windows.push(
      add(`front${side}`, paint.glass, strip(() => pillarB + 0.035, windscreenInner, low, high), sideY),
      add(`rear${side}`, paint.rearGlass, strip(quarter, () => pillarB - 0.035, low, high), sideY),
    );
  }

  const across = (ends: readonly [number, number], out: THREE.Vector3, y0: number, y1: number, inset0 = 0, inset1 = 1) => (
    (points: THREE.Vector3[]) => {
      const at = (share: number, y: number): THREE.Vector3 => new THREE.Vector3((share * 2 - 1) * widthAt(y), y, along(ends, y));
      facet(points, [at(inset0, y0), at(inset1, y0), at(inset1, y1), at(inset0, y1)], out);
    }
  );
  add('windscreen', paint.glass, across(front, new THREE.Vector3(0, 0.5, 1), beltY, topY));
  // Tailgate: painted foot, framed window, painted header
  const back = new THREE.Vector3(0, 0.3, -1);
  add('gate', paint.body, across(rear, back, beltY, beltY + sill));
  add('gate-left', paint.pillar, across(rear, back, beltY + sill, high, 0, 0.06));
  add('gate-right', paint.pillar, across(rear, back, beltY + sill, high, 0.94, 1));
  add('gate-glass', paint.rearGlass, across(rear, back, beltY + sill, high, 0.06, 0.94));
  add('header', paint.roof, across(rear, back, high, topY));

  // Roof: chamfered edges and a low crown, lofted from the windscreen to the lip
  const half = widthAt(topY);
  const flat = half - 0.09;
  const stations: [z: number, lift: number][] = [
    [front[1] + 0.02, 0], [front[1] - 0.16, 0.055], [(front[1] + rear[1]) / 2, 0.075], [rear[1] + 0.14, 0.055], [roofEnd[0], roofEnd[1]],
  ];
  if (sunroof) stations.push([sunroof[0], 0.065], [sunroof[1], 0.065]);
  stations.sort((a, b) => b[0] - a[0]);
  const ring = ([z, lift]: readonly [number, number]): THREE.Vector3[] => [
    new THREE.Vector3(-half, topY, z), new THREE.Vector3(-flat, topY + lift * 0.8, z), new THREE.Vector3(0, topY + lift, z),
    new THREE.Vector3(flat, topY + lift * 0.8, z), new THREE.Vector3(half, topY, z),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const open = (a: number, b: number): boolean => Boolean(sunroof) && a <= sunroof![0] && b >= sunroof![1];
  add('roof', paint.roof, (points) => {
    for (let i = 0; i < stations.length - 1; i++) {
      const [a, b] = [ring(stations[i]), ring(stations[i + 1])];
      for (let j = 0; j < 4; j++) {
        if ((j === 1 || j === 2) && open(stations[i][0], stations[i + 1][0])) continue;
        facet(points, [a[j], a[j + 1], b[j + 1], b[j]], up);
      }
    }
    facet(points, ring(stations[0]), new THREE.Vector3(0, 0, 1));
    facet(points, ring(stations[stations.length - 1]), new THREE.Vector3(0, 0, -1));
  });
  if (sunroof) {
    add('sunroof', paint.rearGlass, (points) => {
      for (let i = 0; i < stations.length - 1; i++) {
        if (!open(stations[i][0], stations[i + 1][0])) continue;
        const [a, b] = [ring(stations[i]), ring(stations[i + 1])];
        for (const j of [1, 2]) facet(points, [a[j], a[j + 1], b[j + 1], b[j]].map((p) => p.clone().setY(p.y - 0.035)), up);
      }
    });
    for (const x of [-flat, flat]) rod(parent, [x, topY + 0.06, sunroof[0]], [x, topY + 0.06, sunroof[1]], 0.022, paint.trim);
    for (const z of sunroof) rod(parent, [-flat, topY + 0.06, z], [flat, topY + 0.06, z], 0.022, paint.trim);
  }
  return windows;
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
  const tyre = new THREE.Mesh(cached('tyre', () => new THREE.LatheGeometry(
    [[0.22, -0.12], [0.315, -0.12], [0.36, -0.075], [0.36, 0.075], [0.315, 0.12], [0.22, 0.12]].map(([r, x]) => new THREE.Vector2(r, x)),
    20,
  ).rotateZ(Math.PI / 2)), rubber);
  g.add(tyre);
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
