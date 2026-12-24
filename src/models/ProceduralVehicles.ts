import * as THREE from 'three';
import { mergeStatic } from './MergeStatic.ts';
import { sharedCylinder, sharedLambert, sharedPlane, sharedTorus, sharedTrapezoid } from './SharedGeometry.ts';
import { createDriver, createTrafficDriver } from './DriverModels.ts';
import { alloyWheel, carShell, chamfered, disc, panel, rod, slab } from './VehicleParts.ts';
import type { Point, RimStyle } from './VehicleParts.ts';
import type { CharacterId } from '../game/Characters.ts';

// Shared ultra-cheap materials & textures (ZERO PointLights, ZERO clearcoat!)
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT_RUBBER = new THREE.MeshLambertMaterial({ color: 0x181c22 });
const MAT_RIM = new THREE.MeshLambertMaterial({ color: 0xb7c4cf });
const MAT_RIM_DARK = new THREE.MeshLambertMaterial({ color: 0x2a313a });
const MAT_CHROME = new THREE.MeshLambertMaterial({ color: 0xd0d9e2 });
const MAT_INTERIOR = new THREE.MeshLambertMaterial({ color: 0x1d232b });
const MAT_SEAT = new THREE.MeshLambertMaterial({ color: 0x2d3540 });
const MAT_PILLAR = new THREE.MeshLambertMaterial({ color: 0x171d24 });
const MAT_HEADLIGHT = new THREE.MeshBasicMaterial({ color: 0xfff0c4 });
const MAT_HEADLIGHT_COOL = new THREE.MeshBasicMaterial({ color: 0xe6f4ff });
const MAT_BRAKE = new THREE.MeshBasicMaterial({ color: 0xff2842 });
const MAT_PLATE = new THREE.MeshLambertMaterial({ color: 0xedf0f2 });
const MAT_GLASS = new THREE.MeshLambertMaterial({
  color: 0x99d0ec,
  transparent: true,
  opacity: 0.4,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAT_HERO_GLASS = new THREE.MeshLambertMaterial({
  color: 0x3f6f8f,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAT_HERO_REAR_GLASS = new THREE.MeshLambertMaterial({
  color: 0x35627f,
  transparent: true,
  opacity: 0.86,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAT_SUNROOF = new THREE.MeshLambertMaterial({
  color: 0x56b0db,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
  side: THREE.DoubleSide,
});

function makeContactShadowTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.68)');
  g.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeBeamTex() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  // PlaneGeometry.rotateX(-PI/2) maps canvas TOP (y=0) to -Z (NEAR the car)
  // and canvas BOTTOM (y=128) to +Z (FAR ahead on the road).
  // So draw NARROW & BRIGHT at y=0, widening smoothly & fading out toward y=128!
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,242,198,0.44)');
  g.addColorStop(0.45, 'rgba(255,235,182,0.18)');
  g.addColorStop(1, 'rgba(255,235,182,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.lineTo(58, 0);
  ctx.lineTo(94, 128);
  ctx.lineTo(2, 128);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(c);
}

function makeTaxiSignTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffe14d';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#111518';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAKSI', 64, 25);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFordScriptTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'italic bold 52px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Ford', 62, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FORD_SCRIPT_MAT = new THREE.MeshBasicMaterial({ map: makeFordScriptTex(), transparent: true, depthWrite: false });
const SHADOW_MAT = new THREE.MeshBasicMaterial({ map: makeContactShadowTex(), transparent: true, depthWrite: false });
const BEAM_MAT = new THREE.MeshBasicMaterial({ map: makeBeamTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
const TAXI_SIGN_MAT = new THREE.MeshBasicMaterial({ map: makeTaxiSignTex() });
const WHEEL_GEOM = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 10);
WHEEL_GEOM.rotateZ(Math.PI / 2);
const RIM_GEOM = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 8);
RIM_GEOM.rotateZ(Math.PI / 2);
const SHADOW_GEOM = new THREE.PlaneGeometry(1, 1);
SHADOW_GEOM.rotateX(-Math.PI / 2);
const BEAM_GEOM = new THREE.PlaneGeometry(2.2, 4.6);
BEAM_GEOM.rotateX(-Math.PI / 2);

const lambert = sharedLambert;

// Stands in for the body colour while a traffic model is built, so all colours share its merged geometry
const PAINT = new THREE.MeshLambertMaterial();

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addShadow(parent: THREE.Group, w: number, l: number): void {
  const s = new THREE.Mesh(SHADOW_GEOM, SHADOW_MAT);
  s.scale.set(w, 1, l);
  s.position.y = 0.015;
  parent.add(s);
}

/** Beams are pointless in daylight. */
export function setHeadlightBeams(on: boolean): void {
  BEAM_MAT.visible = on;
}

function addHeadlightBeam(parent: THREE.Group, z: number): void {
  const b = new THREE.Mesh(BEAM_GEOM, BEAM_MAT);
  b.name = 'headlight-beam';
  b.position.set(0, 0.02, z + 2.25);
  parent.add(b);
}

function addWheel(parent: THREE.Group, x: number, y: number, z: number, scale = 1, rimMat: THREE.Material = MAT_RIM): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (scale !== 1) g.scale.setScalar(scale);
  g.add(new THREE.Mesh(WHEEL_GEOM, MAT_RUBBER));
  g.add(new THREE.Mesh(RIM_GEOM, rimMat));
  parent.add(g);
  return g;
}

function addHollowCabinAndDriver(root: THREE.Group, {
  width,
  beltY,
  topY,
  frontZ,
  backZ,
  roofFrontZ,
  roofBackZ,
  roofMat,
  bodyMat,
  sunroof = false,
  driverId = null,
  trafficGender = null,
  hatchback = true,
  roofKey = null,
  taper = 0,
  glass = MAT_GLASS,
  rearGlass = glass,
  cPillar = null,
  sunroofGlass = MAT_SUNROOF,
}: {
  width: number;
  beltY: number;
  topY: number;
  frontZ: number;
  backZ: number;
  roofFrontZ: number;
  roofBackZ: number;
  roofMat: THREE.Material;
  bodyMat: THREE.Material;
  sunroof?: boolean;
  driverId?: CharacterId | null;
  trafficGender?: 'male' | 'female' | null;
  hatchback?: boolean;
  roofKey?: string | null; // Gives the roof a domed side view instead of a flat plate
  taper?: number; // How far each side of the greenhouse leans in towards the roof
  glass?: THREE.Material;
  rearGlass?: THREE.Material;
  sunroofGlass?: THREE.Material;
  cPillar?: { key: string; points: readonly Point[]; material: THREE.Material } | null; // Own side view, joining roof to body
}): void {
  const cw = width - 0.24;
  const sideY = (beltY + topY) / 2;
  const h = topY - beltY;
  const roofLen = roofFrontZ - roofBackZ;
  const roofCZ = (roofFrontZ + roofBackZ) / 2;

  // Interior floor, dash, steering wheel, seats
  box(root, cw, 0.08, frontZ - backZ - 0.1, MAT_INTERIOR, 0, beltY - 0.24, (frontZ + backZ) / 2);
  box(root, cw - 0.06, 0.24, 0.3, MAT_INTERIOR, 0, beltY - 0.02, frontZ - 0.18);

  const steerGroup = new THREE.Group();
  steerGroup.position.set(0.35, beltY + 0.08, frontZ - 0.42);
  steerGroup.rotation.x = -0.35;
  const wheelRing = new THREE.Mesh(sharedTorus(0.135, 0.022, 6, 12), MAT_RUBBER);
  steerGroup.add(wheelRing);
  root.add(steerGroup);
  root.userData.steeringWheel = steerGroup;

  // Bright seats so driver silhouettes pop clearly through glass!
  for (const sx of [0.35, -0.35]) {
    box(root, 0.44, 0.1, 0.4, MAT_SEAT, sx, beltY - 0.18, -0.02);
    box(root, 0.42, 0.5, 0.1, MAT_SEAT, sx, beltY + 0.08, -0.24, -0.14, 0, 0);
  }

  let driver: THREE.Group | null = null;
  if (driverId) {
    driver = createDriver(driverId, { pose: 'car' });
    driver.position.set(0.35, beltY - 0.21, -0.04);
    root.add(driver);
  } else if (trafficGender) {
    driver = createTrafficDriver(trafficGender);
    driver.position.set(0.35, beltY - 0.17, -0.06);
    root.add(driver);
  }
  root.userData.driver = driver;

  // Pillars (A, B, C)
  const lean = Math.atan2(taper, h);
  for (const side of [-1, 1]) {
    const px = side * (cw / 2 - 0.035 - taper / 2);
    const aLen = Math.hypot(frontZ - roofFrontZ, h);
    box(root, 0.065, aLen, 0.07, MAT_PILLAR, px, sideY, (frontZ + roofFrontZ) / 2, -Math.atan2(frontZ - roofFrontZ, h), 0, side * lean);
    box(root, 0.05, h, 0.07, MAT_PILLAR, px, sideY, -0.26, 0, 0, side * lean);
    const cLen = Math.hypot(roofBackZ - backZ, h);
    if (cPillar) {
      const hinge = new THREE.Group(); // Leans in from the beltline
      hinge.position.set(side * (cw / 2 - 0.02), beltY, 0);
      hinge.rotation.z = side * lean;
      const pillar = slab(`pillar:${cPillar.key}`, cPillar.points, 0.1, cPillar.material, 0.02);
      pillar.position.y = -beltY;
      hinge.add(pillar);
      root.add(hinge);
    } else box(root, 0.085, cLen, hatchback ? (taper ? 0.26 : 0.18) : 0.13, bodyMat, px, sideY, (backZ + roofBackZ) / 2, Math.atan2(roofBackZ - backZ, h), 0, side * lean);
  }

  // Roof (with real open panoramic sunroof cutout for Burak's VW Polo!)
  if (sunroof) {
    const holeW = cw - 0.34 - taper * 2;
    const holeLen = Math.min(0.92, roofLen - 0.22);
    const frontStrip = (roofLen - holeLen) * 0.35;
    const backStrip = roofLen - holeLen - frontStrip;
    box(root, cw + 0.04 - taper * 2, 0.075, frontStrip, roofMat, 0, topY, roofFrontZ - frontStrip / 2);
    box(root, cw + 0.04 - taper * 2, 0.075, backStrip, roofMat, 0, topY, roofBackZ + backStrip / 2);
    const railW = (cw + 0.04 - taper * 2 - holeW) / 2;
    for (const side of [-1, 1]) {
      box(root, railW, 0.075, holeLen + 0.04, roofMat, side * (holeW / 2 + railW / 2), topY, roofCZ + 0.08);
    }
    const pane = new THREE.Mesh(SHADOW_GEOM, sunroofGlass);
    pane.scale.set(holeW, 1, holeLen);
    pane.position.set(0, topY + 0.032, roofCZ + 0.08);
    root.add(pane);
    root.userData.sunroof = pane;
  } else if (roofKey) {
    root.add(slab(`roof:${roofKey}`, [
      [roofBackZ - 0.06, topY - 0.05], [roofFrontZ + 0.07, topY - 0.05], [roofFrontZ - 0.08, topY + 0.035],
      [roofCZ + 0.1, topY + 0.085], [roofBackZ + 0.22, topY + (roofKey === 'fiesta' ? 0.02 : 0.075)], [roofBackZ - 0.04, topY + (roofKey === 'fiesta' ? -0.03 : 0.01)],
    ], cw + 0.08 - taper * 2, roofMat, 0.045));
  } else {
    box(root, cw + 0.04, 0.085, roofLen, roofMat, 0, topY, roofCZ);
  }

  // Semi-transparent windshields & side windows
  const wsRun = frontZ - roofFrontZ;
  const rsRun = Math.abs(backZ - roofBackZ);
  for (const [base, roof, inset] of [[frontZ, roofFrontZ, 0.1], [backZ, roofBackZ, 0.12]]) {
    const half = (cw - inset) / 2;
    const run = base === frontZ ? wsRun : rsRun;
    const len = Math.hypot(run, h) - 0.02;
    const pane = new THREE.Mesh(taper ? sharedTrapezoid(half * 2, (half - taper) * 2, len) : sharedPlane(half * 2, len), base === frontZ ? glass : rearGlass);
    pane.position.set(0, sideY, (base + roof) / 2);
    pane.rotation.x = Math.sign(roof - base) * Math.atan2(run, h);
    root.add(pane);
  }

  const windows = [];
  const winH = h - 0.08;
  const fWinZ = (roofFrontZ - 0.26) / 2;
  const fWinLen = Math.max(0.5, roofFrontZ + 0.22);
  const rWinZ = (-0.28 + roofBackZ) / 2;
  const rWinLen = Math.max(0.35, Math.abs(-0.3 - roofBackZ));
  for (const side of [-1, 1]) {
    const paneX = side * (cw / 2 - 0.035 - taper / 2);
    // A shaped greenhouse cuts its windows to the pillars, so no open wedge is left beside them
    const pane = (name: string, points: Point[], material: THREE.Material): THREE.Mesh => {
      const mesh = slab(`${roofKey}:${name}`, points, 0.022, material, 0);
      mesh.position.set(paneX, sideY, 0);
      mesh.rotation.z = side * lean;
      root.add(mesh);
      return mesh;
    };
    const [low, high] = [-h / 2 + 0.02, h / 2 - 0.04];
    windows.push(roofKey
      ? pane('front', [[-0.26, low], [frontZ - 0.05, low], [roofFrontZ - 0.01, high], [-0.26, high]], glass)
      : box(root, 0.022, winH, fWinLen, glass, paneX, sideY, fWinZ, 0, 0, side * lean));
    windows.push(roofKey
      ? pane('rear', [[backZ + 0.14, low], [-0.27, low], [-0.27, high], [roofBackZ + 0.02, high]], rearGlass)
      : box(root, 0.022, winH - 0.02, rWinLen, rearGlass, paneX, sideY, rWinZ, 0, 0, side * lean));
  }
  root.userData.windows = windows;
  root.userData.sideWinBaseY = sideY;
}

type HeroShape = {
  body: number;
  roof: number;
  length: number;
  width: number;
  top: Point[]; // Side view from the tail to the nose, drawn around the cabin's beltline
  beltY: number;
  topY: number;
  frontZ: number;
  backZ: number;
  roofFrontZ: number;
  roofBackZ: number;
  driver: CharacterId;
  rim: RimStyle;
};

const HERO_CARS: Record<'c3' | 'polo' | 'fiesta', HeroShape> = {
  c3: {
    body: 0x55585d, roof: 0xf2f4f6, length: 3.30, width: 1.80,
    top: [[-1.65, 0.46], [-1.65, 0.9], [-1.6, 0.99], [-1.4, 1.01], [0.7, 1.01], [1.38, 1.03], [1.58, 0.98], [1.65, 0.86], [1.65, 0.44]],
    beltY: 0.98, topY: 1.66, frontZ: 0.66, backZ: -1.57, roofFrontZ: 0.24, roofBackZ: -1.4, driver: 'borta',
    rim: { face: 0x22272e, spoke: 0xc9d2da, spokes: 5, split: 0.045, cap: 0xe23748 },
  },
  polo: {
    body: 0x10305a, roof: 0x0b2242, length: 3.68, width: 1.82,
    top: [[-1.84, 0.46], [-1.84, 0.82], [-1.76, 0.91], [-1.5, 0.93], [0.68, 0.93], [1.5, 0.87], [1.76, 0.81], [1.84, 0.7], [1.84, 0.42]],
    beltY: 0.90, topY: 1.57, frontZ: 0.64, backZ: -1.72, roofFrontZ: 0.16, roofBackZ: -1.34, driver: 'burak',
    rim: { face: 0x39424e, spoke: 0xd5dee6, spokes: 10, split: 0, cap: 0x10305a },
  },
  fiesta: {
    body: 0x737f8a, roof: 0x67727c, length: 3.52, width: 1.82,
    top: [[-1.76, 0.46], [-1.76, 0.84], [-1.68, 0.93], [-1.4, 0.92], [0.64, 0.93], [1.3, 0.87], [1.66, 0.77], [1.76, 0.64], [1.76, 0.42]],
    beltY: 0.90, topY: 1.49, frontZ: 0.6, backZ: -1.66, roofFrontZ: 0.08, roofBackZ: -0.94, driver: 'umut',
    rim: { face: 0x161a20, spoke: 0x8d98a3, spokes: 5, split: 0.07, cap: 0xd0d9e2 },
  },
};

/** White Turkish plate with its blue country band and a hint of lettering. `face` is the direction it looks. */
function addPlate(root: THREE.Object3D, y: number, z: number, face: number): void {
  box(root, 0.54, 0.14, 0.02, MAT_PILLAR, 0, y, z);
  box(root, 0.5, 0.11, 0.02, MAT_PLATE, 0, y, z + face * 0.006);
  box(root, 0.06, 0.11, 0.02, lambert(0x1d4fb0), face * -0.22, y, z + face * 0.009);
  for (const x of [-0.11, -0.065, 0.005, 0.05, 0.095, 0.165]) box(root, 0.028, 0.06, 0.02, MAT_PILLAR, face * x, y, z + face * 0.009);
}

/** What the three cars share: shell, arches, seams, handles, mirrors, wipers, lamps on the roof, exhaust and wheels. */
function addHeroBody(root: THREE.Group, variant: keyof typeof HERO_CARS, bodyMat: THREE.Material, trim: THREE.Material): void {
  const { length, width, top, beltY, topY, frontZ, backZ, roofFrontZ, roofBackZ, body } = HERO_CARS[variant];
  const half = width / 2;
  const nose = length / 2;
  const axle = length * 0.31;
  const edge = lambert(new THREE.Color(body).lerp(new THREE.Color(0xffffff), 0.2).getHex());
  const seam = lambert(new THREE.Color(body).multiplyScalar(0.45).getHex());

  root.add(carShell(variant, { line: top.slice(1, -1), halfWidth: half, arches: [-axle, axle] }, bodyMat));
  // Dark wheel wells and underbody, so nothing shows through the arches
  for (const z of [-axle, axle]) box(root, width - 0.34, 0.42, 0.86, MAT_PILLAR, 0, 0.55, z);
  box(root, width - 0.6, 0.12, length - 0.4, MAT_PILLAR, 0, 0.36, 0);

  for (const side of [-1, 1]) {
    // A solid faceted band round each arch, flush with the flank; the C3's is broad black cladding
    for (const z of [-axle, axle]) {
      const outer = variant === 'c3' ? 0.53 : 0.49;
      const ring = (r: number): Point[] => Array.from({ length: 7 }, (_, i) => {
        const angle = (i / 6) * Math.PI;
        return [z - Math.cos(angle) * r, 0.36 + Math.sin(angle) * r];
      });
      root.add(slab(`arch:${variant}:${z}`, [...ring(outer), ...ring(0.425).reverse()], 0.05, variant === 'c3' ? trim : seam, 0.01)
        .translateX(side * (half - 0.008)));
    }
    // Light catching the shoulder line between the arches and along the tail
    box(root, 0.012, 0.022, axle * 2 - 1.04, edge, side * (half - 0.012), beltY - 0.14, 0);
    // Rocker sill, shoulder crease and two door outlines with their handles
    box(root, 0.07, 0.11, axle * 2 - 0.86, trim, side * (half - 0.01), 0.35, 0);
    for (const z of [frontZ - 0.12, -0.26, -0.98]) box(root, 0.012, beltY - 0.5, 0.018, seam, side * (half - 0.027), (beltY + 0.22) / 2, z);
    for (const z of [0.02, -0.56]) {
      box(root, 0.02, 0.07, 0.19, seam, side * (half + 0.004), beltY - 0.17, z);
      box(root, 0.03, 0.035, 0.15, MAT_CHROME, side * (half + 0.012), beltY - 0.16, z);
    }
    // Black window surround along the beltline and rain gutter under the roof
    box(root, 0.04, 0.04, frontZ - backZ - 0.06, MAT_PILLAR, side * (half - 0.11), beltY + 0.035, (frontZ + backZ) / 2);
    box(root, 0.035, 0.035, roofFrontZ - roofBackZ, MAT_PILLAR, side * (half - 0.28), topY - 0.045, (roofFrontZ + roofBackZ) / 2);
    // Wedge mirror on a stalk at the foot of the A-pillar, glass facing back
    const capMat = variant === 'c3' ? trim : bodyMat;
    rod(root, [side * (half - 0.12), beltY + 0.04, frontZ - 0.08], [side * (half + 0.06), beltY + 0.11, frontZ - 0.1], 0.045, MAT_PILLAR, 6);
    const mirror = panel('mirror', chamfered(0.2, 0.12, 0.04), 0.09, capMat);
    mirror.position.set(side * (half + 0.09), beltY + 0.13, frontZ - 0.1);
    root.add(mirror);
    box(root, 0.15, 0.08, 0.012, MAT_RIM_DARK, side * (half + 0.09), beltY + 0.13, frontZ - 0.15);
    // Side repeaters and tail reflectors
    box(root, 0.014, 0.03, 0.09, lambert(0xffa526), side * (half + 0.004), beltY - 0.2, frontZ + 0.02);
    box(root, 0.22, 0.04, 0.03, lambert(0xb01830), side * (half - 0.4), 0.5, -nose - 0.02);
  }
  // Exhaust tip set into the rear valance
  const tip = -0.46;
  box(root, 0.22, 0.14, 0.06, MAT_PILLAR, tip, 0.43, -nose - 0.03);
  rod(root, [tip, 0.43, -nose + 0.14], [tip, 0.43, -nose - 0.07], 0.06, MAT_CHROME, 10);
  rod(root, [tip, 0.43, -nose - 0.05], [tip, 0.43, -nose - 0.076], 0.042, MAT_PILLAR, 10);
  // Creases along the hood, following its fall towards the nose
  const hood = top.filter(([z]) => z >= frontZ);
  for (const side of [-1, 1]) {
    for (let i = 1; i < hood.length - 2; i++) {
      rod(root, [side * (half - 0.34), hood[i][1] + 0.004, hood[i][0]], [side * (half - 0.34), hood[i + 1][1] + 0.004, hood[i + 1][0]], 0.012, seam, 5);
    }
  }
  // Wipers, tailgate seam and handle, rear wiper, high brake light and antenna
  const rake = -Math.atan2(frontZ - roofFrontZ, topY - beltY);
  for (const x of [-0.28, 0.24]) {
    const wiper = box(root, 0.025, 0.02, 0.02, MAT_PILLAR, x, beltY + 0.08, frontZ - 0.02);
    wiper.scale.set(0.46, 0.022, 0.03);
    wiper.rotation.set(rake, 0, 0.12);
  }
  box(root, width - 0.5, 0.016, 0.012, seam, 0, beltY - 0.06, -nose - 0.004);
  box(root, 0.22, 0.04, 0.03, MAT_PILLAR, 0, beltY - 0.11, -nose - 0.012);
  const slope = Math.atan2(roofBackZ - backZ, topY - beltY);
  const rearY = beltY + 0.2;
  const rearZ = backZ + (roofBackZ - backZ) * 0.2 / (topY - beltY) - 0.04;
  rod(root, [0.02, rearY - 0.03, rearZ - 0.02], [-0.32, rearY - 0.01, rearZ], 0.014, MAT_PILLAR, 5);
  disc(root, 0.035, 0.05, MAT_PILLAR, 0.03, rearY - 0.03, rearZ - 0.02, 8);
  box(root, 0.3, 0.035, 0.05, MAT_BRAKE, 0, topY - (variant === 'fiesta' ? 0.045 : 0.005), roofBackZ - 0.045, slope, 0, 0);
  const rise = 0.15;
  const lift = (roofBackZ - backZ) * rise / (topY - beltY);
  root.add(slab(`${variant}:gate`, [
    [backZ - 0.035, beltY - 0.03], [backZ + 0.07, beltY - 0.03], [backZ + lift + 0.05, beltY + rise], [backZ + lift - 0.035, beltY + rise],
  ], width - 0.36, bodyMat, 0.015));
  box(root, width - 0.42, 0.022, 0.02, edge, 0, beltY + rise - 0.01, backZ + lift - 0.04);
  // Parcel shelf and rear seat back, so the tail glass does not look onto a bare floor
  box(root, width - 0.4, 0.05, 0.42, MAT_INTERIOR, 0, beltY - 0.01, backZ + 0.25);
  box(root, width - 0.46, 0.34, 0.12, MAT_SEAT, 0, beltY + 0.04, backZ + 0.5);
}

/**
 * Unmistakable Character Cars:
 *  - 'c3'     : Smoke-grey Citroen C3 (bubbly rounded hatch, split two-tier DRL/headlights, red accents, black Airbumps, white roof)
 *  - 'polo'   : Navy 2016 VW Polo (sharp German hatch wedge, horizontal chrome grille + VW badge, open glass sunroof!)
 *  - 'fiesta' : Grey Ford Fiesta (sporty wedge hood, trapezoidal chrome Aston-style grille, roof spoiler!)
 */
export function createHeroCar(variant = 'c3', { withDriver = true }: { withDriver?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const key = variant === 'c3' || variant === 'polo' ? variant : 'fiesta';
  const shape = HERO_CARS[key];
  const { length, width, beltY, topY } = shape;
  const nose = length / 2;
  const half = width / 2;
  const bodyMat = lambert(shape.body);
  const roofMat = lambert(shape.roof);
  const black = lambert(0x1a1e24);
  const lens = lambert(0x9fb2c4);

  addShadow(root, width + 0.65, length + 0.6);
  addHeadlightBeam(root, nose);
  addHeroBody(root, key, bodyMat, key === 'c3' ? black : MAT_INTERIOR);

  if (key === 'c3') {
    const red = lambert(0xe23748);
    for (const side of [-1, 1]) {
      // One long Airbump pad with raised capsules, the front one ringed in red
      const pad = panel('airbump', chamfered(1.2, 0.22, 0.09), 0.05, black);
      pad.position.set(side * (half + 0.012), 0.6, -0.02);
      pad.rotation.y = Math.PI / 2;
      root.add(pad);
      for (let i = 0; i < 3; i++) {
        const capsule = panel('capsule', chamfered(0.3, 0.12, 0.05), 0.02, lambert(0x6a737d));
        capsule.position.set(side * (half + 0.045), 0.6, -0.36 + i * 0.34);
        capsule.rotation.y = Math.PI / 2;
        root.add(capsule);
      }

      // Fog lamps in red surrounds, DRL eyebrows and the main lamps below them
      box(root, 0.27, 0.16, 0.05, lambert(0x6a737d), side * 0.56, 0.51, nose + 0.008);
      box(root, 0.25, 0.022, 0.02, red, side * 0.56, 0.44, nose + 0.042);
      box(root, 0.23, 0.13, 0.05, black, side * 0.56, 0.51, nose + 0.022);
      disc(root, 0.045, 0.02, MAT_HEADLIGHT, side * 0.56, 0.51, nose + 0.045, 12).rotation.set(Math.PI / 2, 0, 0);
      box(root, 0.44, 0.06, 0.06, black, side * 0.54, 0.935, nose + 0.012);
      box(root, 0.4, 0.035, 0.04, MAT_HEADLIGHT_COOL, side * 0.54, 0.94, nose + 0.032);
      box(root, 0.38, 0.2, 0.05, black, side * 0.6, 0.74, nose + 0.01);
      for (const [dx, r] of [[0.07, 0.072], [-0.09, 0.05]]) {
        disc(root, r, 0.02, lens, side * (0.6 + dx), 0.74, nose + 0.04, 14).rotation.set(Math.PI / 2, 0, 0);
        disc(root, r * 0.62, 0.02, MAT_HEADLIGHT, side * (0.6 + dx), 0.74, nose + 0.05, 14).rotation.set(Math.PI / 2, 0, 0);
      }

      // Rounded 3D taillights
      for (const [w, h, cut, mat, z] of [[0.44, 0.24, 0.055, black, -0.01], [0.38, 0.18, 0.045, MAT_BRAKE, -0.025], [0.24, 0.085, 0.02, lambert(0x5a0f1b), -0.04], [0.15, 0.028, 0.008, MAT_HEADLIGHT_COOL, -0.055]] as const) {
        const lamp = panel(`c3tail:${w}`, chamfered(w, h, cut), 0.04, mat);
        lamp.position.set(side * 0.58, 0.79, -nose + z);
        root.add(lamp);
      }

      // Slim roof rails
      rod(root, [side * 0.55, topY + 0.092, 0.1], [side * 0.55, topY + 0.092, -1.1], 0.018, black);
      for (const z of [0.08, -1.08]) box(root, 0.045, 0.05, 0.08, black, side * 0.55, topY + 0.066, z);
    }
    // Double chrome bars running into the chevrons
    for (const [y, w] of [[0.955, 0.66], [0.895, 0.66]]) box(root, w, 0.028, 0.05, MAT_CHROME, 0, y, nose + 0.025);
    for (const y of [0.915, 0.855]) {
      for (const side of [-1, 1]) box(root, 0.13, 0.028, 0.04, MAT_CHROME, side * 0.054, y, nose + 0.05, 0, 0, side * -0.5);
    }
    // Honeycomb mouth, silver skid plates and the tailgate badge
    box(root, 0.7, 0.2, 0.04, black, 0, 0.5, nose + 0.012);
    for (const y of [0.45, 0.5, 0.55]) box(root, 0.66, 0.012, 0.02, lambert(0x4a535d), 0, y, nose + 0.035);
    box(root, 0.74, 0.06, 0.06, MAT_CHROME, 0, 0.33, nose + 0.03);
    box(root, 0.74, 0.07, 0.05, lambert(0x6a737d), 0, 0.34, -nose - 0.02);
    for (const y of [0.83, 0.73]) {
      for (const side of [-1, 1]) box(root, 0.19, 0.038, 0.03, MAT_CHROME, side * 0.08, y, -nose - 0.012, 0, 0, side * -0.5);
    }
  } else if (key === 'polo') {
    for (const side of [-1, 1]) {
      // Angular headlamps with twin lenses
      box(root, 0.44, 0.15, 0.05, black, side * 0.56, 0.69, nose + 0.008);
      box(root, 0.39, 0.028, 0.03, MAT_HEADLIGHT_COOL, side * 0.56, 0.745, nose + 0.035);
      for (const dx of [-0.1, 0.09]) {
        disc(root, 0.048, 0.02, MAT_HEADLIGHT_COOL, side * (0.56 + dx), 0.68, nose + 0.035, 12).rotation.set(Math.PI / 2, 0, 0);
      }
      // Wide lamps wrapping round the corner, lit in an L
      const lampShape = (inner: number, outer: number, top: number): [number, number][] => [
        [inner * 0.82, -top * 0.62], [outer * 0.82, -top * 0.84], [outer * 0.82, top * 0.84], [inner * 0.82, top * 0.62],
      ];
      for (const [name, corners, mat, z] of [
        ['case', lampShape(-0.27, 0.27, 0.13), black, -0.008],
        ['lens', lampShape(-0.24, 0.25, 0.105), MAT_BRAKE, -0.024],
        ['core', lampShape(-0.2, 0.17, 0.05), lambert(0x52101c), -0.04],
      ] as const) {
        const lamp = panel(`polo${name}:${side}`, side > 0 ? corners : corners.map(([x, y]) => [-x, y] as const).reverse(), 0.04, mat);
        lamp.position.set(side * 0.56, 0.71, -nose + z);
        root.add(lamp);
      }
      box(root, 0.045, 0.12, 0.02, MAT_HEADLIGHT_COOL, side * 0.7, 0.72, -nose - 0.065);
      box(root, 0.18, 0.03, 0.02, MAT_HEADLIGHT_COOL, side * 0.62, 0.665, -nose - 0.065);
      // Fog lamps and lower vents
      box(root, 0.3, 0.12, 0.04, black, side * 0.6, 0.47, nose + 0.008);
      box(root, 0.12, 0.05, 0.03, MAT_HEADLIGHT, side * 0.62, 0.47, nose + 0.03);
      // Sunroof frame rails
      rod(root, [side * 0.57, topY + 0.045, 0.14], [side * 0.57, topY + 0.045, -1.14], 0.022, MAT_PILLAR);
    }
    // Slatted grille between the lamps and the round VW badge
    box(root, 0.74, 0.14, 0.04, black, 0, 0.69, nose + 0.012);
    for (const y of [0.66, 0.73]) box(root, 0.72, 0.018, 0.02, MAT_CHROME, 0, y, nose + 0.035);
    box(root, 0.88, 0.14, 0.04, black, 0, 0.48, nose + 0.01);
    for (const y of [0.45, 0.5]) box(root, 0.82, 0.012, 0.02, lambert(0x4a535d), 0, y, nose + 0.033);
    box(root, width - 0.14, 0.06, 0.16, black, 0, 0.3, nose - 0.04);
    for (const [y, z, face] of [[0.7, nose + 0.05, 1], [0.79, -nose - 0.02, -1]]) {
      disc(root, 0.095, 0.025, MAT_CHROME, 0, y, z, 20).rotation.set(Math.PI / 2, 0, 0);
      disc(root, 0.078, 0.028, lambert(0x10305a), 0, y, z + face * 0.004, 20).rotation.set(Math.PI / 2, 0, 0);
      const stroke = (x1: number, y1: number, x2: number, y2: number): void => {
        rod(root, [face * x1 * 0.78, y + y1 * 0.78, z + face * 0.022], [face * x2 * 0.78, y + y2 * 0.78, z + face * 0.022], 0.008, MAT_CHROME, 4);
      };
      // V over W
      stroke(-0.038, 0.088, 0, 0.012);
      stroke(0, 0.012, 0.038, 0.088);
      stroke(-0.085, 0.035, -0.035, -0.08);
      stroke(-0.035, -0.08, 0, -0.008);
      stroke(0, -0.008, 0.035, -0.08);
      stroke(0.035, -0.08, 0.085, 0.035);
    }
  } else {
    root.add(slab('fiesta:wing', [
      [shape.roofBackZ - 0.28, topY + 0.005], [shape.roofBackZ + 0.16, topY - 0.035], [shape.roofBackZ + 0.14, topY + 0.045], [shape.roofBackZ - 0.28, topY + 0.04],
    ], width - 0.62, black, 0.012));
    for (const side of [-1, 1]) {
      // Swept-back cat-eye lamps running up into the wings
      box(root, 0.44, 0.13, 0.05, black, side * 0.54, 0.6, nose + 0.006, 0, 0, side * 0.14);
      box(root, 0.36, 0.04, 0.03, MAT_HEADLIGHT, side * 0.56, 0.635, nose + 0.032, 0, 0, side * 0.14);
      disc(root, 0.042, 0.02, MAT_HEADLIGHT, side * 0.5, 0.58, nose + 0.034, 12).rotation.set(Math.PI / 2, 0, 0);
      // Tall lamps climbing from the tail up the rear pillar
      for (const [name, w, h, cut, mat, z] of [['case', 0.25, 0.4, 0.07, black, 0.012], ['lens', 0.21, 0.36, 0.055, MAT_BRAKE, -0.002], ['core', 0.11, 0.05, 0.015, MAT_HEADLIGHT_COOL, -0.018]] as const) {
        const lamp = panel(`fiesta${name}`, chamfered(w, h, cut), 0.04, mat);
        lamp.position.set(side * 0.63, name === 'core' ? 0.7 : 0.77, -nose + z);
        root.add(lamp);
      }
      // Corner air intakes
      box(root, 0.26, 0.15, 0.04, black, side * 0.64, 0.46, nose + 0.006, 0, 0, side * -0.2);
      box(root, 0.11, 0.035, 0.03, MAT_HEADLIGHT, side * 0.66, 0.46, nose + 0.028, 0, 0, side * -0.2);
    }
    // Trapezoid grille with its chrome frame and slats
    const trapezoid = (w: number, y: number, h: number, mat: THREE.Material, z: number): void => {
      box(root, w, h, 0.04, mat, 0, y, z);
      for (const side of [-1, 1]) box(root, 0.11, h * 1.04, 0.04, mat, side * w / 2, y, z - 0.001, 0, 0, side * -0.42);
    };
    trapezoid(0.66, 0.51, 0.24, MAT_CHROME, nose + 0.008);
    trapezoid(0.62, 0.51, 0.19, black, nose + 0.022);
    for (const y of [0.46, 0.51, 0.56]) box(root, 0.62, 0.012, 0.02, MAT_CHROME, 0, y, nose + 0.045);
    // Oval badges, rear diffuser and the roof spoiler over the tailgate
    for (const [y, z, face] of [[0.7, nose + 0.026, 1], [0.79, -nose - 0.016, -1]]) {
      for (const [r, mat, dz] of [[0.066, MAT_CHROME, 0], [0.053, lambert(0x1d4fb0), 0.008]] as const) {
        const badge = disc(root, r, 0.02, mat, 0, y, z + face * dz, 20);
        badge.rotation.set(Math.PI / 2, 0, 0);
        badge.scale.x = 1.65;
      }
      const script = new THREE.Mesh(sharedPlane(0.17, 0.085), FORD_SCRIPT_MAT);
      script.position.set(0, y, z + face * 0.022);
      if (face < 0) script.rotation.y = Math.PI;
      root.add(script);
    }
    box(root, width - 0.5, 0.1, 0.1, black, 0, 0.3, -nose);
  }

  const { backZ, roofBackZ } = shape;
  const pillar = (baseDepth: number, topDepth: number): Point[] => [
    [backZ - 0.01, beltY - 0.02], [backZ + baseDepth, beltY - 0.02],
    [roofBackZ + topDepth, topY + 0.01], [roofBackZ - 0.03, topY + 0.01],
  ];
  const cPillar = {
    c3: { key, points: pillar(0.26, 0.2), material: black }, // Black, so the white roof floats
    polo: { key, points: pillar(0.54, 0.22), material: bodyMat }, // Thick and kicked forward
    fiesta: { key, points: pillar(0.55, 0.06), material: black }, // Leaves a pointed rear window
  }[key];

  addHollowCabinAndDriver(root, {
    width, beltY, topY,
    frontZ: shape.frontZ, backZ: shape.backZ, roofFrontZ: shape.roofFrontZ, roofBackZ: shape.roofBackZ,
    roofMat, bodyMat, sunroof: key === 'polo', driverId: withDriver ? shape.driver : null, hatchback: true, roofKey: key, taper: 0.17, glass: MAT_HERO_GLASS, rearGlass: MAT_HERO_REAR_GLASS, sunroofGlass: MAT_HERO_REAR_GLASS, cPillar, 
  });

  // Front & rear bumpers + license plates
  box(root, width - 0.16, 0.11, 0.1, MAT_INTERIOR, 0, 0.37, nose - 0.01);
  box(root, width - 0.5, 0.09, 0.12, bodyMat, 0, 0.49, -nose + 0.005);
  box(root, width - 0.56, 0.07, 0.11, MAT_INTERIOR, 0, 0.415, -nose + 0.012);
  box(root, width - 1.0, 0.025, 0.03, lambert(0x8f9aa5), 0, 0.39, -nose - 0.045);
  addPlate(root, 0.38, nose + 0.065, 1);
  addPlate(root, key === 'c3' ? 0.6 : 0.56, -nose - 0.012, -1);

  const wheels: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    for (const z of [length * 0.31, -length * 0.31]) {
      const wheel = alloyWheel(side, shape.rim);
      wheel.position.set(side * (half - 0.085), 0.36, z);
      wheel.scale.x = 1.3;
      root.add(wheel);
      wheels.push(wheel);
    }
  }
  root.userData.wheels = wheels;
  root.userData.model = variant;
  mergeStatic(root, `hero:${variant}:${withDriver}`, [root.userData.driver, root.userData.steeringWheel, ...root.userData.windows, ...wheels]);
  return root;
}

/** Alper's KTM Duke 390 — unmistakable orange-black streetfighter bike! */
export function createBike({ primary = 0xff641f, secondary = 0x181d24, withDriver = true }: {
  primary?: THREE.ColorRepresentation;
  secondary?: THREE.ColorRepresentation;
  withDriver?: boolean;
} = {}): THREE.Group {
  const root = new THREE.Group();
  const orange = lambert(primary);
  const dark = lambert(secondary);
  const metal = lambert(0x8f9aa5);
  const engine = lambert(0x3a414b);
  const white = lambert(0xf2f4f6);
  const amber = lambert(0xffa526);

  addShadow(root, 1.35, 2.75);
  addHeadlightBeam(root, 1.0);

  const makeWheel = (z: number, discSide: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(0, 0.4, z);
    const ring = (radius: number, tube: number, mat: THREE.Material, x = 0): void => {
      const m = new THREE.Mesh(sharedTorus(radius, tube, 8, 24), mat);
      m.rotation.y = Math.PI / 2;
      m.position.x = x;
      g.add(m);
    };
    ring(0.335, 0.095, MAT_RUBBER);
    if (z < 0) for (const x of [-0.075, 0.075]) ring(0.335, 0.09, MAT_RUBBER, x); // Fat rear tyre
    ring(0.262, 0.026, orange);
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Group();
      arm.rotation.x = (i / 5) * Math.PI * 2;
      for (const tilt of [-0.16, 0.16]) rod(arm, [0, 0.05, 0], [0, 0.25, tilt * 0.3], 0.016, orange, 5);
      g.add(arm);
    }
    disc(g, 0.065, 0.16, dark, 0, 0, 0, 10);
    // Drilled brake disc, seen at the front
    if (discSide > 0) ring(0.11, 0.018, metal, discSide * 0.07);
    for (let i = 0; i < 6 && discSide > 0; i++) {
      const angle = (i / 6) * Math.PI * 2;
      rod(g, [discSide * 0.07, 0, 0], [discSide * 0.07, Math.cos(angle) * 0.11, Math.sin(angle) * 0.11], 0.012, metal, 4);
    }
    root.add(g);
    return g;
  };
  const frontWheel = makeWheel(0.95, 1);
  const rearWheel = makeWheel(-0.92, -1);

  // Engine: crankcase, finned cylinder, radiator and belly pan
  disc(root, 0.19, 0.36, engine, 0, 0.56, -0.04, 14);
  disc(root, 0.11, 0.4, metal, 0, 0.56, -0.04, 14);
  box(root, 0.26, 0.3, 0.28, dark, 0, 0.75, 0.1, 0.35, 0, 0);
  for (let i = 0; i < 4; i++) box(root, 0.3, 0.018, 0.32, engine, 0, 0.67 + i * 0.065, 0.08 + i * 0.022, 0.35, 0, 0);
  box(root, 0.36, 0.3, 0.07, engine, 0, 0.78, 0.45, -0.2, 0, 0);
  for (let i = 0; i < 4; i++) box(root, 0.32, 0.02, 0.02, dark, 0, 0.69 + i * 0.06, 0.5 - i * 0.012);
  root.add(slab('duke:block', [[-0.3, 0.5], [0.14, 0.38], [0.46, 0.62], [0.42, 0.92], [-0.26, 0.92]], 0.3, engine, 0.05));
  root.add(slab('duke:hugger', [[-1.36, 0.72], [-1.22, 0.86], [-0.94, 0.93], [-0.7, 0.82], [-0.74, 0.77], [-0.95, 0.86], [-1.18, 0.8], [-1.3, 0.68]], 0.26, orange, 0.02));
  // Clutch and alternator covers, and the cylinder head
  for (const side of [-1, 1]) {
    disc(root, 0.14, 0.05, metal, side * 0.21, 0.56, -0.04, 14);
    disc(root, 0.075, 0.06, orange, side * 0.215, 0.56, -0.04, 10);
  }
  box(root, 0.34, 0.11, 0.24, metal, 0, 0.91, 0.2, 0.35, 0, 0);
  root.add(slab('duke:belly', [[-0.14, 0.34], [0.34, 0.42], [0.42, 0.56], [-0.06, 0.45]], 0.3, dark, 0.04));

  for (const side of [-1, 1]) {
    const x = side * 0.2;
    // Orange trellis frame
    rod(root, [x * 0.6, 1.08, 0.6], [x, 0.56, -0.24], 0.038, orange);
    rod(root, [x * 0.6, 1.08, 0.6], [x, 0.98, -0.3], 0.04, orange);
    rod(root, [x * 0.7, 0.8, 0.46], [x, 0.98, -0.3], 0.04, orange);
    rod(root, [x * 0.7, 0.8, 0.46], [x, 0.93, 0.14], 0.04, orange);
    rod(root, [x, 0.98, -0.3], [x * 0.7, 1.08, -0.9], 0.04, orange);
    rod(root, [x, 0.6, -0.24], [x * 0.7, 1.04, -0.78], 0.04, orange);
    // Inverted fork with chrome stanchions, clamps and calipers
    rod(root, [side * 0.135, 0.4, 0.95], [side * 0.135, 0.76, 0.83], 0.032, MAT_CHROME);
    rod(root, [side * 0.135, 0.74, 0.84], [side * 0.135, 1.2, 0.69], 0.046, dark, 10);
    box(root, 0.07, 0.1, 0.1, orange, side * 0.135, 0.42, 0.94);
    box(root, 0.06, 0.1, 0.12, orange, side * 0.19, 0.5, 0.8);
    // Swingarm, rear shock, footpeg and passenger peg
    box(root, 0.07, 0.12, 0.76, engine, side * 0.16, 0.48, -0.56, -0.22, 0, 0);
    rod(root, [side * 0.16, 0.48, -0.52], [side * 0.14, 0.6, -0.3], 0.02, orange);
    rod(root, [side * 0.2, 0.52, -0.16], [side * 0.36, 0.52, -0.16], 0.022, metal);
    rod(root, [side * 0.18, 0.72, -0.56], [side * 0.3, 0.68, -0.6], 0.018, metal);

    // Sharp tank shrouds with the white flash
    root.add(slab('duke:shroud', [[0.08, 0.92], [0.5, 0.82], [0.78, 1.08], [0.5, 1.19], [0.2, 1.12]], 0.11, orange, 0.025)
      .translateX(side * 0.29));
    box(root, 0.012, 0.05, 0.36, white, side * 0.352, 1.04, 0.42, -0.22, 0, 0);
    box(root, 0.012, 0.06, 0.22, dark, side * 0.352, 0.96, 0.36, -0.22, 0, 0);
    // Front indicators, mirrors and grips
    rod(root, [side * 0.16, 1.04, 0.86], [side * 0.29, 1.02, 0.84], 0.014, dark, 5);
    box(root, 0.07, 0.05, 0.08, amber, side * 0.32, 1.02, 0.84);
    rod(root, [side * 0.3, 1.25, 0.62], [side * 0.54, 1.37, 0.6], 0.016, dark, 5);
    box(root, 0.17, 0.09, 0.05, dark, side * 0.6, 1.39, 0.6, 0, side * -0.18, side * 0.12);
    box(root, 0.14, 0.065, 0.012, engine, side * 0.6, 1.39, 0.57, 0, side * -0.18, side * 0.12);
    rod(root, [side * 0.28, 1.24, 0.62], [side * 0.44, 1.23, 0.59], 0.032, MAT_RUBBER);
    rod(root, [side * 0.44, 1.23, 0.59], [side * 0.47, 1.23, 0.585], 0.038, orange);
    rod(root, [side * 0.3, 1.27, 0.68], [side * 0.42, 1.26, 0.68], 0.012, metal, 5);
    // Rear indicators
    rod(root, [side * 0.04, 0.9, -1.14], [side * 0.14, 0.9, -1.16], 0.03, dark, 6);
    box(root, 0.07, 0.055, 0.07, amber, side * 0.17, 0.9, -1.16);
    // Solid tail flanks over the subframe
    root.add(slab('duke:flank', [[-1.1, 1.13], [-0.34, 0.86], [-0.2, 0.98], [-0.6, 1.09], [-1.08, 1.19]], 0.1, orange, 0.02).translateX(side * 0.22));
    // LED mask: split vertical lamps
    box(root, 0.07, 0.17, 0.04, MAT_HEADLIGHT, side * 0.065, 1.11, 1.02, 0, 0, side * -0.16);
    box(root, 0.02, 0.2, 0.05, MAT_HEADLIGHT_COOL, side * 0.135, 1.11, 1.0, 0, 0, side * -0.16);
  }
  // Exhaust header down to the stubby side silencer
  rod(root, [-0.08, 0.66, 0.24], [-0.14, 0.4, 0.3], 0.04, metal);
  rod(root, [-0.14, 0.4, 0.3], [-0.2, 0.38, -0.24], 0.04, metal);
  rod(root, [-0.2, 0.38, -0.24], [-0.27, 0.54, -0.46], 0.045, metal);
  rod(root, [-0.27, 0.54, -0.46], [-0.28, 0.58, -0.7], 0.08, engine, 10);
  rod(root, [-0.28, 0.58, -0.69], [-0.283, 0.592, -0.74], 0.05, metal, 10);
  box(root, 0.09, 0.22, 0.07, dark, -0.22, 0.72, -0.62);
  // Chain
  for (const y of [0.34, 0.5]) rod(root, [0.19, y === 0.5 ? 0.56 : 0.5, -0.16], [0.14, y, -0.92], 0.014, engine, 5);

  // Sculpted tank, split seat and sharp tail
  root.add(slab('duke:tank', [[-0.04, 0.92], [0.6, 0.94], [0.62, 1.13], [0.44, 1.25], [0.18, 1.25], [-0.02, 1.02]], 0.5, orange, 0.09));
  disc(root, 0.06, 0.03, metal, 0, 1.262, 0.32, 12).rotation.set(0, 0, 0);
  box(root, 0.08, 0.012, 0.4, dark, 0, 1.253, 0.3);
  root.add(slab('duke:seat', [[-0.52, 0.93], [-0.04, 0.9], [0.04, 1.0], [-0.34, 0.98], [-0.52, 1.02]], 0.32, MAT_RUBBER, 0.04));
  root.add(slab('duke:tail', [[-1.14, 1.12], [-0.4, 0.8], [-0.3, 1.02], [-0.66, 1.14], [-1.1, 1.25]], 0.48, orange, 0.09));
  root.add(slab('duke:undertail', [[-1.1, 1.14], [-0.5, 0.82], [-0.24, 0.86], [-0.4, 0.96]], 0.34, dark, 0.03));
  box(root, 0.2, 0.05, 0.4, MAT_RUBBER, 0, 1.165, -0.82, 0.2, 0, 0);
  box(root, 0.28, 0.1, 0.05, MAT_BRAKE, 0, 1.15, -1.14);
  // Fenders and plate hanger
  root.add(slab('duke:fender', [[0.66, 0.84], [0.86, 0.93], [1.16, 0.91], [1.36, 0.76], [1.3, 0.75], [1.12, 0.855], [0.88, 0.87], [0.7, 0.8]], 0.2, orange, 0.02));
  box(root, 0.14, 0.36, 0.07, dark, 0, 0.95, -1.08, 0.75, 0, 0);
  box(root, 0.24, 0.17, 0.02, MAT_PILLAR, 0, 0.76, -1.22, 0.3, 0, 0);
  box(root, 0.2, 0.13, 0.02, MAT_PLATE, 0, 0.76, -1.232, 0.3, 0, 0);
  box(root, 0.035, 0.13, 0.022, lambert(0x1d4fb0), 0.08, 0.76, -1.236, 0.3, 0, 0);

  // Handlebar, clamp, dash and mask
  rod(root, [-0.3, 1.25, 0.62], [0.3, 1.25, 0.62], 0.025, dark);
  box(root, 0.34, 0.07, 0.1, dark, 0, 1.19, 0.68);
  box(root, 0.18, 0.1, 0.04, engine, 0, 1.31, 0.76, -0.5, 0, 0);
  box(root, 0.14, 0.07, 0.012, MAT_HEADLIGHT_COOL, 0, 1.314, 0.737, -0.5, 0, 0);
  root.add(slab('duke:mask', [[0.82, 0.96], [0.98, 0.98], [1.01, 1.22], [0.9, 1.29], [0.8, 1.2]], 0.3, orange, 0.06));
  box(root, 0.26, 0.24, 0.03, dark, 0, 1.11, 1.0);

  let driver = null;
  if (withDriver) {
    driver = createDriver('alper', { pose: 'bike' });
    driver.position.set(0, 1.0, -0.08);
    root.add(driver);
    // Shins and boots down to the pegs
    for (const side of [-1, 1]) {
      rod(root, [side * 0.24, 0.84, 0.27], [side * 0.3, 0.6, -0.08], 0.062, lambert(0x1d2330));
      box(root, 0.11, 0.11, 0.25, MAT_PILLAR, side * 0.31, 0.57, -0.08, 0.18, 0, 0);
    }
  }
  root.userData.frontWheel = frontWheel;
  root.userData.rearWheel = rearWheel;
  root.userData.driver = driver;
  mergeStatic(root, `bike:${primary}:${secondary}:${withDriver}`, [frontWheel, rearWheel, driver]);
  return root;
}

/** Umut's Military Battle Tank with open hatch & Umut cheering outside! */
export function createTank({ withUmut = true }: { withUmut?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const olive = lambert(0x5f6d46);
  const oliveDark = lambert(0x414c30);
  const oliveLight = lambert(0x74835a);
  const track = lambert(0x2b2c2b);
  const tread = lambert(0x55564f);
  const steel = lambert(0x565d52);

  addShadow(root, 3.1, 4.1);

  for (const side of [-1, 1]) {
    const x = side * 0.98;
    // Track belt as a closed loop with sloped ends, plus its cleats
    const loop: Point[] = [[-1.38, 0.02], [1.38, 0.02], [1.74, 0.34], [1.7, 0.56], [-1.7, 0.56], [-1.74, 0.34]];
    root.add(slab('tank:track', loop, 0.4, track, 0.03).translateX(x));
    for (let z = -1.3; z <= 1.31; z += 0.2) {
      box(root, 0.46, 0.045, 0.09, tread, x, 0.02, z);
      box(root, 0.46, 0.045, 0.09, tread, x, 0.57, z);
    }
    // Cleats carry on round the sloped ends
    for (const end of [-1, 1]) {
      for (const [z, y, tilt] of [[1.47, 0.1, -0.73], [1.62, 0.24, -0.73], [1.73, 0.45, -1.4]]) {
        box(root, 0.46, 0.045, 0.09, tread, x, y, end * z, end * tilt, 0, 0);
      }
    }
    for (let i = 0; i < 5; i++) {
      const z = -1.16 + i * 0.58;
      disc(root, 0.23, 0.08, steel, side * 1.19, 0.28, z, 14);
      disc(root, 0.16, 0.1, oliveDark, side * 1.2, 0.28, z, 14);
      disc(root, 0.06, 0.14, steel, side * 1.21, 0.28, z, 8);
    }
    for (const z of [-1.56, 1.56]) disc(root, 0.16, 0.44, oliveDark, x, 0.35, z, 10);
    // Fenders, side skirts with bolts and headlamps
    box(root, 0.52, 0.06, 3.5, oliveDark, x * 1.02, 0.66, 0);
    for (let i = 0; i < 4; i++) {
      box(root, 0.07, 0.2, 0.74, olive, side * 1.24, 0.55, -1.14 + i * 0.76);
      for (const dz of [-0.28, 0.28]) disc(root, 0.025, 0.09, steel, side * 1.245, 0.6, -1.14 + i * 0.76 + dz, 6);
    }
    box(root, 0.2, 0.14, 0.12, oliveDark, side * 0.72, 0.99, 1.62);
    box(root, 0.13, 0.08, 0.02, MAT_HEADLIGHT, side * 0.72, 0.99, 1.69);
    box(root, 0.22, 0.15, 0.04, track, side * 0.72, 0.8, -1.77);
    box(root, 0.15, 0.08, 0.05, MAT_BRAKE, side * 0.72, 0.8, -1.79);
    // Stowage boxes on the fenders and tow hooks
    box(root, 0.3, 0.2, 0.62, oliveLight, side * 1.04, 0.8, -0.9);
    for (const dz of [-0.2, 0.2]) box(root, 0.32, 0.22, 0.04, oliveDark, side * 1.04, 0.8, -0.9 + dz);
    for (const z of [1.78, -1.78]) {
      const hook = new THREE.Mesh(sharedTorus(0.08, 0.025, 5, 10), steel);
      hook.position.set(side * 0.5, 0.6, z);
      root.add(hook);
    }
  }
  // Hull with a sloped glacis
  root.add(slab('tank:hull', [[-1.75, 0.5], [1.4, 0.46], [1.88, 0.68], [1.36, 1.06], [-1.6, 1.06], [-1.75, 0.92]], 1.66, olive, 0.06));
  // Driver's vision block, engine deck grilles and exhausts
  box(root, 0.5, 0.1, 0.16, oliveDark, 0, 1.1, 1.2);
  box(root, 0.34, 0.035, 0.02, MAT_PILLAR, 0, 1.11, 1.29);
  for (let i = 0; i < 5; i++) box(root, 1.0, 0.035, 0.07, oliveDark, 0, 1.075, -1.04 - i * 0.12);
  // Rear fuel drums
  for (const side of [-1, 1]) {
    disc(root, 0.2, 0.6, oliveDark, side * 0.42, 0.92, -1.88, 14);
    for (const dx of [-0.18, 0.18]) disc(root, 0.212, 0.05, steel, side * 0.42 + dx, 0.92, -1.88, 14);
  }

  const turret = new THREE.Group();
  turret.position.set(0, 1.08, -0.05);
  const dome = new THREE.Mesh(sharedCylinder(0.76, 0.94, 0.5, 8), olive);
  dome.rotation.y = Math.PI / 8;
  dome.position.y = 0.25;
  turret.add(dome);
  const collar = new THREE.Mesh(sharedCylinder(0.98, 0.98, 0.07, 16), oliveDark);
  collar.position.y = 0.02;
  turret.add(collar);
  const deck = new THREE.Mesh(sharedCylinder(0.66, 0.76, 0.08, 8), oliveLight);
  deck.rotation.y = Math.PI / 8;
  deck.position.y = 0.53;
  turret.add(deck);

  // Side insignia stripe, smoke launchers and rear basket
  const stripeMat = lambert(0xebd77f);
  for (const side of [-1, 1]) {
    box(turret, 0.04, 0.11, 0.46, stripeMat, side * 0.83, 0.26, -0.08);
    box(turret, 0.12, 0.08, 0.42, oliveDark, side * 0.68, 0.33, 0.38, 0, side * -0.65, 0); // Launcher bracket
    for (let i = 0; i < 3; i++) {
      rod(turret, [side * (0.6 + i * 0.07), 0.3, 0.5 - i * 0.13], [side * (0.76 + i * 0.09), 0.46, 0.62 - i * 0.13], 0.05, steel);
    }
    rod(turret, [side * 0.52, 0.42, -0.72], [side * 0.52, 0.42, -1.06], 0.022, oliveDark, 6);
  }
  rod(turret, [-0.52, 0.42, -1.06], [0.52, 0.42, -1.06], 0.022, oliveDark, 6);
  box(turret, 0.86, 0.22, 0.3, lambert(0x6b6246), 0, 0.27, -0.9);
  for (const x of [-0.24, 0.24]) box(turret, 0.05, 0.24, 0.32, track, x, 0.27, -0.9);

  // Cannon: mantlet, stepped barrel, bore evacuator and muzzle brake
  box(turret, 0.56, 0.32, 0.34, oliveDark, 0, 0.3, 0.84);
  rod(turret, [0, 0.33, 0.96], [0, 0.33, 1.4], 0.14, olive, 12);
  rod(turret, [0, 0.33, 1.4], [0, 0.33, 2.86], 0.085, oliveDark, 12);
  rod(turret, [0, 0.33, 1.9], [0, 0.33, 2.24], 0.125, olive, 12);
  rod(turret, [0, 0.33, 2.82], [0, 0.33, 3.06], 0.13, track, 12);
  rod(turret, [0, 0.33, 3.05], [0, 0.33, 3.07], 0.07, MAT_PILLAR, 10);

  // Antenna
  rod(turret, [-0.55, 0.5, -0.45], [-0.6, 1.75, -0.6], 0.016, track, 5);
  box(turret, 0.12, 0.1, 0.12, oliveDark, -0.55, 0.54, -0.45);

  // Open commander hatch ring + swung-open lid
  const hatchRing = new THREE.Mesh(sharedTorus(0.32, 0.055, 6, 18), oliveDark);
  hatchRing.rotation.x = Math.PI / 2;
  hatchRing.position.set(0, 0.57, -0.02);
  turret.add(hatchRing);
  // White stars on the turret cheeks and the engine deck
  const white = lambert(0xe9ecdf);
  for (const [x, y, z, ry, rx] of [[0.8, 0.27, 0.34, Math.PI / 2, 0], [-0.8, 0.27, 0.34, -Math.PI / 2, 0]]) {
    const points: [number, number][] = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 0.055 : 0.14;
      const angle = Math.PI / 2 + (i * Math.PI) / 5;
      return [Math.cos(angle) * r, Math.sin(angle) * r];
    });
    const star = panel('star', points, 0.04, white);
    star.position.set(x, y, z);
    star.rotation.set(rx, ry, 0);
    turret.add(star);
  }
  const lid = new THREE.Mesh(sharedCylinder(0.3, 0.3, 0.05, 16), oliveDark);
  lid.position.set(0, 0.62, -0.6);
  lid.rotation.x = -0.25;
  turret.add(lid);

  let driver: THREE.Group | null = null;
  if (withUmut) {
    driver = createDriver('umut', { pose: 'car', tankHatch: true });
    driver.position.set(0, 0.42, -0.02);
    turret.add(driver);
  }
  root.add(turret);
  root.userData.turret = turret;
  root.userData.driver = driver;
  mergeStatic(root, `tank:${withUmut}`, [turret, driver]);
  return root;
}

export function createCharacterVehicle(characterId: CharacterId, { withDriver = true }: { withDriver?: boolean } = {}): THREE.Group {
  switch (characterId) {
    case 'alper': return createBike({ withDriver });
    case 'borta': return createHeroCar('c3', { withDriver });
    case 'burak': return createHeroCar('polo', { withDriver });
    case 'umut': return createHeroCar('fiesta', { withDriver });
    default: return createBike({ withDriver });
  }
}

/**
 * 5 unmistakably distinct low-poly traffic types so cars NEVER look like clones!
 * Types: 'taxi', 'van', 'suv', 'sedan', 'coupe'
 */
export function createTrafficVehicle(kind = 'sedan', gender: 'male' | 'female' = 'male'): THREE.Group {
  const root = new THREE.Group();
  const colors = [0x8b95a0, 0x3b5870, 0x8f564a, 0xc2b299, 0x2b4257, 0x5c6970, 0x6f434a, 0x456b5b, 0xb8b8ba];
  const color = kind === 'taxi' ? 0xf2c229 : (kind === 'van' ? 0xe6e8eb : colors[Math.floor(Math.random() * colors.length)]);
  let paint = color;
  const bodyMat = PAINT;

  if (kind === 'van') {
    // Tall boxy white panel van / Istanbul dolmuş (Ford Transit / Doblo style)
    const w = 1.92;
    const l = 4.25;
    addShadow(root, w + 0.65, l + 0.6);
    box(root, w, 1.56, 3.35, bodyMat, 0, 1.18, -0.4);
    box(root, w - 0.04, 0.68, 0.95, bodyMat, 0, 0.72, 1.62);
    // Windshield
    box(root, w - 0.22, 0.62, 0.06, MAT_GLASS, 0, 1.4, 1.28, -0.22, 0, 0);
    // Side dark window strip
    for (const s of [-1, 1]) {
      box(root, 0.04, 0.48, 0.85, MAT_GLASS, s * (w / 2 + 0.01), 1.38, 0.75);
      box(root, 0.4, 0.14, 0.05, MAT_HEADLIGHT, s * 0.62, 0.74, l / 2 + 0.01);
      box(root, 0.22, 0.46, 0.05, MAT_BRAKE, s * 0.78, 0.98, -l / 2 + 0.04);
      addWheel(root, s * (w / 2 - 0.04), 0.37, 1.32, 1.04);
      addWheel(root, s * (w / 2 - 0.04), 0.37, -1.28, 1.04);
    }
    const d = createTrafficDriver(gender);
    d.position.set(0.38, 0.88, 0.72);
    root.add(d);
    box(root, w - 0.08, 0.14, 0.14, MAT_INTERIOR, 0, 0.42, l / 2 + 0.01);
    box(root, 0.46, 0.1, 0.02, MAT_PLATE, 0, 0.5, l / 2 + 0.09);
  } else if (kind === 'suv') {
    // Muscular tall boxy SUV (G-Class / Duster style) with roof rack & rear spare wheel!
    const w = 1.94;
    const l = 3.95;
    addShadow(root, w + 0.65, l + 0.6);
    box(root, w, 0.62, l, bodyMat, 0, 0.78, 0);
    // Cladding bumpers
    box(root, w + 0.08, 0.16, 0.22, MAT_INTERIOR, 0, 0.48, l / 2 - 0.02);
    box(root, w + 0.08, 0.16, 0.22, MAT_INTERIOR, 0, 0.48, -l / 2 + 0.02);
    // Tall boxy upright cabin
    addHollowCabinAndDriver(root, {
      width: w - 0.04, beltY: 1.08, topY: 1.82,
      frontZ: 0.72, backZ: -1.65, roofFrontZ: 0.52, roofBackZ: -1.52,
      roofMat: bodyMat, bodyMat, trafficGender: gender, hatchback: true,
    });
    // Roof rack bars
    for (const s of [-1, 1]) {
      box(root, 0.06, 0.06, 1.85, MAT_INTERIOR, s * 0.65, 1.88, -0.5);
      box(root, 0.34, 0.16, 0.05, MAT_HEADLIGHT_COOL, s * 0.62, 0.88, l / 2 + 0.01);
      box(root, 0.32, 0.16, 0.05, MAT_BRAKE, s * 0.64, 0.9, -l / 2 - 0.01);
      addWheel(root, s * (w / 2 - 0.02), 0.43, 1.24, 1.18, MAT_RIM_DARK);
      addWheel(root, s * (w / 2 - 0.02), 0.43, -1.24, 1.18, MAT_RIM_DARK);
    }
    // Rear-mounted spare tire!
    const spare = new THREE.Mesh(WHEEL_GEOM, MAT_RUBBER);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.04, -l / 2 - 0.14);
    root.add(spare);
  } else if (kind === 'coupe') {
    // Low slung sport coupe with fastback roof & aggressive rear wing!
    const w = 1.88;
    const l = 3.85;
    addShadow(root, w + 0.65, l + 0.6);
    box(root, w, 0.42, l, bodyMat, 0, 0.52, 0);
    box(root, w - 0.1, 0.12, 1.15, bodyMat, 0, 0.74, 1.22, 0.08, 0, 0);
    // Aggressive rear spoiler wing
    box(root, w - 0.2, 0.05, 0.28, MAT_INTERIOR, 0, 1.08, -1.68);
    for (const s of [-1, 1]) {
      box(root, 0.06, 0.24, 0.12, MAT_INTERIOR, s * 0.55, 0.94, -1.68);
      box(root, 0.48, 0.09, 0.05, MAT_HEADLIGHT_COOL, s * 0.6, 0.62, l / 2 + 0.01);
      box(root, 0.5, 0.09, 0.05, MAT_BRAKE, s * 0.58, 0.68, -l / 2 - 0.01);
      addWheel(root, s * (w / 2 - 0.02), 0.35, 1.2, 0.98, MAT_RIM);
      addWheel(root, s * (w / 2 - 0.02), 0.35, -1.2, 0.98, MAT_RIM);
    }
    addHollowCabinAndDriver(root, {
      width: w - 0.06, beltY: 0.74, topY: 1.32,
      frontZ: 0.65, backZ: -1.18, roofFrontZ: 0.05, roofBackZ: -0.68,
      roofMat: MAT_INTERIOR, bodyMat, trafficGender: gender, hatchback: false,
    });
  } else if (kind === 'pickup') {
    // Muscular raised Pickup Truck (Ranger / Hilux style) with open rear cargo bed & roll bar!
    const w = 1.94;
    const l = 4.45;
    addShadow(root, w + 0.65, l + 0.6);
    // Lower chassis & front hood
    box(root, w, 0.56, l, bodyMat, 0, 0.78, 0);
    // Open rear cargo bed hollow look (dark bed floor + side walls + tailgate)
    const bedFloorMat = MAT_INTERIOR;
    box(root, w - 0.24, 0.08, 1.85, bedFloorMat, 0, 1.07, -1.24);
    for (const s of [-1, 1]) {
      box(root, 0.14, 0.34, 1.92, bodyMat, s * (w / 2 - 0.07), 1.2, -1.24);
    }
    box(root, w, 0.34, 0.14, bodyMat, 0, 1.2, -l / 2 + 0.07);
    // Chrome roll bar behind the cab
    for (const s of [-1, 1]) {
      box(root, 0.08, 0.68, 0.08, MAT_CHROME, s * 0.72, 1.44, -0.34);
      box(root, 0.08, 0.08, 0.92, MAT_CHROME, s * 0.72, 1.48, -0.78, -0.58, 0, 0);
    }
    box(root, 1.52, 0.08, 0.08, MAT_CHROME, 0, 1.76, -0.34);
    // Bold front cab
    addHollowCabinAndDriver(root, {
      width: w - 0.04, beltY: 1.06, topY: 1.82,
      frontZ: 0.98, backZ: -0.26, roofFrontZ: 0.66, roofBackZ: -0.22,
      roofMat: bodyMat, bodyMat, trafficGender: gender, hatchback: true,
    });
    // Heavy front bumper + bullbar hint
    box(root, w + 0.06, 0.18, 0.22, MAT_INTERIOR, 0, 0.5, l / 2);
    box(root, 1.05, 0.24, 0.06, MAT_INTERIOR, 0, 0.84, l / 2 + 0.02);
    for (const s of [-1, 1]) {
      box(root, 0.36, 0.16, 0.05, MAT_HEADLIGHT_COOL, s * 0.66, 0.86, l / 2 + 0.02);
      box(root, 0.26, 0.22, 0.05, MAT_BRAKE, s * 0.74, 0.96, -l / 2 - 0.01);
      addWheel(root, s * (w / 2 - 0.02), 0.44, 1.42, 1.22, MAT_RIM_DARK);
      addWheel(root, s * (w / 2 - 0.02), 0.44, -1.36, 1.22, MAT_RIM_DARK);
    }
    root.userData.halfLength = 2.45;
  } else if (kind === 'truck') {
    // Heavy European Cargo Truck (Kamyon) with cab-over front & huge box trailer!
    const cabW = 2.18;
    const cargoW = 2.26;
    const l = 6.2;
    const cabColors = [0xe8edf2, 0xff7b29, 0x265999, 0xc93b3b];
    paint = cabColors[Math.floor(Math.random() * cabColors.length)];
    const cabMat = PAINT;
    const cargoMat = lambert(0xdce2e8);
    const frameMat = MAT_INTERIOR;
    addShadow(root, cargoW + 0.7, l + 0.7);
    // Steel chassis frame
    box(root, 1.6, 0.34, l - 0.4, frameMat, 0, 0.54, -0.1);
    // Tall flat cab-over front
    box(root, cabW, 1.98, 1.65, cabMat, 0, 1.68, 2.12);
    // Roof aero wind deflector
    box(root, cabW - 0.12, 0.46, 0.95, cabMat, 0, 2.86, 1.88, -0.32, 0, 0);
    // Large panoramic truck windshield with visible driver
    box(root, cabW - 0.24, 0.82, 0.06, MAT_GLASS, 0, 2.02, 2.96);
    const d = createTrafficDriver(gender);
    d.position.set(0.45, 1.38, 2.38);
    root.add(d);
    // Huge corrugated box cargo container behind cab
    box(root, cargoW, 2.35, 4.35, cargoMat, 0, 1.92, -0.82);
    // Cargo side accent stripe
    const stripeMat = lambert(0xff7b29);
    for (const s of [-1, 1]) {
      box(root, 0.04, 0.22, 4.2, stripeMat, s * (cargoW / 2 + 0.01), 1.48, -0.82);
      box(root, 0.04, 0.62, 0.65, MAT_GLASS, s * (cabW / 2 + 0.01), 2.02, 2.28);
      box(root, 0.42, 0.18, 0.05, MAT_HEADLIGHT, s * 0.76, 0.92, 2.97);
      box(root, 0.36, 0.16, 0.05, MAT_BRAKE, s * 0.82, 0.86, -3.02);
      // Heavy front + dual rear axles
      addWheel(root, s * (cabW / 2 - 0.04), 0.46, 2.18, 1.28, MAT_RIM_DARK);
      addWheel(root, s * (cargoW / 2 - 0.06), 0.46, -1.05, 1.28, MAT_RIM_DARK);
      addWheel(root, s * (cargoW / 2 - 0.06), 0.46, -2.18, 1.28, MAT_RIM_DARK);
    }
    box(root, cabW - 0.04, 0.26, 0.2, frameMat, 0, 0.62, 2.94);
    box(root, 0.5, 0.12, 0.02, MAT_PLATE, 0, 0.64, 3.05);
    root.userData.halfLength = 3.2;
  } else if (kind === 'bus') {
    // Long Istanbul City Bus (Otobüs) with bright yellow body, window band & destination sign!
    const w = 2.24;
    const l = 6.6;
    const busYellow = lambert(0xf0b822);
    const darkBand = lambert(0x1f262e);
    addShadow(root, w + 0.7, l + 0.6);
    box(root, w, 2.28, l, busYellow, 0, 1.56, 0);
    // Dark continuous side window band
    for (const s of [-1, 1]) {
      box(root, 0.04, 0.86, l - 0.45, MAT_GLASS, s * (w / 2 + 0.01), 1.98, -0.05);
      // Dark stripe near lower skirt
      box(root, 0.04, 0.22, l - 0.1, darkBand, s * (w / 2 + 0.01), 0.72, 0);
      box(root, 0.42, 0.16, 0.05, MAT_HEADLIGHT, s * 0.76, 0.82, l / 2 + 0.02);
      box(root, 0.28, 0.36, 0.05, MAT_BRAKE, s * 0.88, 0.96, -l / 2 - 0.02);
      addWheel(root, s * (w / 2 - 0.04), 0.46, 2.15, 1.24, MAT_RIM_DARK);
      addWheel(root, s * (w / 2 - 0.04), 0.46, -1.95, 1.24, MAT_RIM_DARK);
    }
    // Tall front windshield + glowing orange LED route sign!
    box(root, w - 0.2, 1.05, 0.06, MAT_GLASS, 0, 1.88, l / 2 + 0.02);
    box(root, 1.35, 0.22, 0.06, new THREE.MeshBasicMaterial({ color: 0xffaa2b }), 0, 2.52, l / 2 + 0.03);
    // Roof AC pods
    box(root, 1.35, 0.24, 1.4, lambert(0xdde3e8), 0, 2.82, 0.6);
    box(root, 1.2, 0.2, 1.1, lambert(0xdde3e8), 0, 2.8, -1.4);
    const d = createTrafficDriver(gender);
    d.position.set(0.5, 1.24, 2.65);
    root.add(d);
    root.userData.halfLength = 3.45;
  } else {
    // True 3-box Sedan or Istanbul Yellow Taxi!
    const w = 1.82;
    const l = 4.08;
    addShadow(root, w + 0.65, l + 0.6);
    box(root, w, 0.52, l, bodyMat, 0, 0.6, 0);
    // Distinct rear trunk lip
    box(root, w - 0.1, 0.1, 0.72, bodyMat, 0, 0.88, -l / 2 + 0.42);
    // Hood
    box(root, w - 0.1, 0.1, 1.0, bodyMat, 0, 0.86, l / 2 - 0.56, 0.05, 0, 0);
    addHollowCabinAndDriver(root, {
      width: w, beltY: 0.88, topY: 1.5,
      frontZ: 0.82, backZ: -1.06, roofFrontZ: 0.34, roofBackZ: -0.64,
      roofMat: bodyMat, bodyMat, trafficGender: gender, hatchback: false,
    });
    if (kind === 'taxi') {
      // Glowing Istanbul TAKSI roof sign + black checkered side stripe!
      box(root, 0.56, 0.18, 0.22, TAXI_SIGN_MAT, 0, 1.62, -0.1);
      const checkerMat = lambert(0x16191e);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          box(root, 0.03, 0.1, 0.2, checkerMat, s * (w / 2 + 0.01), 0.66, -1.0 + i * 0.4);
        }
      }
    }
    for (const s of [-1, 1]) {
      box(root, 0.42, 0.12, 0.05, MAT_HEADLIGHT, s * 0.58, 0.74, l / 2 + 0.01);
      box(root, 0.44, 0.13, 0.05, MAT_BRAKE, s * 0.58, 0.74, -l / 2 - 0.01);
      addWheel(root, s * (w / 2 - 0.02), 0.36, 1.24, 1);
      addWheel(root, s * (w / 2 - 0.02), 0.36, -1.24, 1);
    }
    box(root, 0.46, 0.1, 0.02, MAT_PLATE, 0, 0.45, l / 2 + 0.02);
  }

  const wheels = root.children.filter((c) => c.type === 'Group' && c.children.length === 2);
  root.userData.wheels = wheels;
  root.userData.kind = kind;
  mergeStatic(root, `traffic:${kind}:${gender}`, wheels, PAINT);
  const paintMat = lambert(paint);
  root.traverse((part) => {
    if (part instanceof THREE.Mesh && part.material === PAINT) part.material = paintMat;
  });
  return root;
}

function makePoliceSignTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 40;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d3166';
  ctx.fillRect(0, 0, 128, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('POLİS', 64, 21);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const POLICE_LABEL_MAT = new THREE.MeshBasicMaterial({ map: makePoliceSignTex() });

/** Low-poly Turkish Police chase cruiser with flashing red/blue lightbar (ZERO PointLights!). */
export function createPoliceCar() {
  const root = new THREE.Group();
  const w = 1.84;
  const l = 4.1;
  const whiteMat = lambert(0xf0f4f8);
  const blueMat = lambert(0x0f3b7d);

  addShadow(root, w + 0.65, l + 0.6);
  addHeadlightBeam(root, l / 2);

  box(root, w, 0.54, l, whiteMat, 0, 0.61, 0);
  box(root, w - 0.1, 0.11, 0.72, whiteMat, 0, 0.89, -l / 2 + 0.42);
  box(root, w - 0.1, 0.11, 1.02, whiteMat, 0, 0.87, l / 2 - 0.56, 0.05, 0, 0);
  // Blue police side stripes + hood panel
  for (const s of [-1, 1]) {
    box(root, 0.04, 0.18, l * 0.86, blueMat, s * (w / 2 + 0.008), 0.64, 0);
    box(root, 0.05, 0.22, 0.8, POLICE_LABEL_MAT, s * (w / 2 + 0.012), 0.64, 0.05);
  }
  box(root, w - 0.36, 0.04, 0.7, blueMat, 0, 0.92, 1.44);

  addHollowCabinAndDriver(root, {
    width: w, beltY: 0.89, topY: 1.52,
    frontZ: 0.82, backZ: -1.06, roofFrontZ: 0.34, roofBackZ: -0.64,
    roofMat: whiteMat, bodyMat: whiteMat, trafficGender: 'male', hatchback: false,
  });

  // Flashing red / blue roof lightbar (color toggled in Game loop — zero dynamic PointLights!)
  const redMat = new THREE.MeshBasicMaterial({ color: 0xff1e38 });
  const blueFlashMat = new THREE.MeshBasicMaterial({ color: 0x1e80ff });
  box(root, 0.92, 0.08, 0.26, MAT_INTERIOR, 0, 1.59, -0.05);
  const redBar = box(root, 0.4, 0.13, 0.22, redMat, 0.25, 1.65, -0.05);
  const blueBar = box(root, 0.4, 0.13, 0.22, blueFlashMat, -0.25, 1.65, -0.05);

  const wheels = [];
  for (const s of [-1, 1]) {
    box(root, 0.42, 0.12, 0.05, MAT_HEADLIGHT_COOL, s * 0.58, 0.74, l / 2 + 0.01);
    box(root, 0.44, 0.13, 0.05, MAT_BRAKE, s * 0.58, 0.74, -l / 2 - 0.01);
    wheels.push(addWheel(root, s * (w / 2 - 0.02), 0.36, 1.24, 1));
    wheels.push(addWheel(root, s * (w / 2 - 0.02), 0.36, -1.24, 1));
  }
  root.userData.wheels = wheels;
  root.userData.redBar = redBar;
  root.userData.blueBar = blueBar;
  root.userData.redMat = redMat;
  root.userData.blueMat = blueFlashMat;
  mergeStatic(root, 'police', [redBar, blueBar, ...wheels]);
  return root;
}
