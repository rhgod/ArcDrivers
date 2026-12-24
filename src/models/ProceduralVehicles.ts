import * as THREE from 'three';
import { mergeStatic } from './MergeStatic.ts';
import { sharedCylinder, sharedLambert, sharedPlane, sharedTorus } from './SharedGeometry.ts';
import { createDriver, createTrafficDriver } from './DriverModels.ts';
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
  for (const side of [-1, 1]) {
    const px = side * (cw / 2 - 0.035);
    const aLen = Math.hypot(frontZ - roofFrontZ, h);
    box(root, 0.065, aLen, 0.07, MAT_PILLAR, px, sideY, (frontZ + roofFrontZ) / 2, -Math.atan2(frontZ - roofFrontZ, h), 0, 0);
    box(root, 0.05, h, 0.07, MAT_PILLAR, px, sideY, -0.26);
    const cLen = Math.hypot(roofBackZ - backZ, h);
    box(root, 0.085, cLen, hatchback ? 0.18 : 0.13, bodyMat, px, sideY, (backZ + roofBackZ) / 2, Math.atan2(roofBackZ - backZ, h), 0, 0);
  }

  // Roof (with real open panoramic sunroof cutout for Burak's VW Polo!)
  if (sunroof) {
    const holeW = cw - 0.34;
    const holeLen = Math.min(0.92, roofLen - 0.22);
    const frontStrip = (roofLen - holeLen) * 0.35;
    const backStrip = roofLen - holeLen - frontStrip;
    box(root, cw + 0.04, 0.075, frontStrip, roofMat, 0, topY, roofFrontZ - frontStrip / 2);
    box(root, cw + 0.04, 0.075, backStrip, roofMat, 0, topY, roofBackZ + backStrip / 2);
    const railW = (cw + 0.04 - holeW) / 2;
    for (const side of [-1, 1]) {
      box(root, railW, 0.075, holeLen + 0.04, roofMat, side * (holeW / 2 + railW / 2), topY, roofCZ + 0.08);
    }
    const pane = new THREE.Mesh(SHADOW_GEOM, MAT_SUNROOF);
    pane.scale.set(holeW, 1, holeLen);
    pane.position.set(0, topY + 0.032, roofCZ + 0.08);
    root.add(pane);
    root.userData.sunroof = pane;
  } else {
    box(root, cw + 0.04, 0.085, roofLen, roofMat, 0, topY, roofCZ);
  }

  // Semi-transparent windshields & side windows (opacity: 0.4)
  const wsRun = frontZ - roofFrontZ;
  const wsLen = Math.hypot(wsRun, h);
  const ws = new THREE.Mesh(sharedPlane(cw - 0.1, wsLen - 0.02), MAT_GLASS);
  ws.position.set(0, sideY, (frontZ + roofFrontZ) / 2);
  ws.rotation.x = -Math.atan2(wsRun, h);
  root.add(ws);

  const rsRun = Math.abs(backZ - roofBackZ);
  const rsLen = Math.hypot(rsRun, h);
  const rs = new THREE.Mesh(sharedPlane(cw - 0.12, rsLen - 0.02), MAT_GLASS);
  rs.position.set(0, sideY, (backZ + roofBackZ) / 2);
  rs.rotation.x = Math.atan2(rsRun, h);
  root.add(rs);

  const windows = [];
  const winH = h - 0.08;
  const fWinZ = (roofFrontZ - 0.26) / 2;
  const fWinLen = Math.max(0.5, roofFrontZ + 0.22);
  const rWinZ = (-0.28 + roofBackZ) / 2;
  const rWinLen = Math.max(0.35, Math.abs(-0.3 - roofBackZ));
  for (const side of [-1, 1]) {
    const fPane = box(root, 0.022, winH, fWinLen, MAT_GLASS, side * (cw / 2 - 0.035), sideY, fWinZ);
    windows.push(fPane);
    const rPane = box(root, 0.022, winH - 0.02, rWinLen, MAT_GLASS, side * (cw / 2 - 0.035), sideY, rWinZ);
    windows.push(rPane);
  }
  root.userData.windows = windows;
  root.userData.sideWinBaseY = sideY;
}

/**
 * Unmistakable Character Cars:
 *  - 'c3'     : Grey Citroen C3 (bubbly rounded hatch, split two-tier DRL/headlights, red accents, black Airbumps, dark roof)
 *  - 'polo'   : Navy 2016 VW Polo (sharp German hatch wedge, horizontal chrome grille + VW badge, open glass sunroof!)
 *  - 'fiesta' : Grey Ford Fiesta (sporty wedge hood, trapezoidal chrome Aston-style grille, roof spoiler!)
 */
export function createHeroCar(variant = 'c3', { withDriver = true }: { withDriver?: boolean } = {}): THREE.Group {
  const root = new THREE.Group();
  const isC3 = variant === 'c3';
  const isPolo = variant === 'polo';

  const bodyColor = isC3 ? 0x939da7 : (isPolo ? 0x10305a : 0x737f8a);
  const roofColor = isC3 ? 0xf2f4f6 : (isPolo ? 0x0b2242 : 0x67727c); // Iconic pearl-white two-tone C3 roof!
  const bodyMat = lambert(bodyColor);
  const roofMat = lambert(roofColor);
  const length = isC3 ? 3.30 : (isPolo ? 3.68 : 3.52);
  const width = isC3 ? 1.80 : 1.82;

  addShadow(root, width + 0.65, length + 0.6);
  addHeadlightBeam(root, length / 2);

  // Lower body shell shaped per car
  if (isC3) {
    // Iconic Gen-3 Citroen C3: taller, rounder, quirky French crossover-supermini!
    const redMat = lambert(0xe23748);
    const bumpMat = lambert(0x282e35);
    const whiteMat = lambert(0xf2f4f6);

    // Tall bubbly rounded body + raised blunt nose hood
    box(root, width, 0.58, length, bodyMat, 0, 0.67, 0);
    box(root, width - 0.12, 0.2, 0.78, bodyMat, 0, 0.99, length / 2 - 0.44, 0.06, 0, 0);
    // Soft rounded nose brow
    box(root, width - 0.18, 0.14, 0.26, bodyMat, 0, 0.89, length / 2 - 0.06);

    // Matte-black crossover wheel-arch cladding & lower rocker skirts
    for (const side of [-1, 1]) {
      box(root, 0.09, 0.18, 0.88, bumpMat, side * (width / 2 + 0.01), 0.5, length * 0.30);
      box(root, 0.09, 0.18, 0.88, bumpMat, side * (width / 2 + 0.01), 0.5, -length * 0.30);
      box(root, 0.08, 0.14, 1.1, bumpMat, side * (width / 2 + 0.005), 0.41, 0);

      // Chunky signature 3-pod Airbump side door strip (front pod with signature red ring!)
      for (let i = 0; i < 3; i++) {
        const az = -0.38 + i * 0.44;
        box(root, 0.085, 0.18, 0.36, bumpMat, side * (width / 2 + 0.025), 0.62, az);
        if (i === 0) {
          box(root, 0.095, 0.12, 0.22, redMat, side * (width / 2 + 0.03), 0.62, az);
          box(root, 0.10, 0.07, 0.16, bumpMat, side * (width / 2 + 0.032), 0.62, az);
        }
      }

      // Bold cherry-red side mirror caps + front fog-light ring surrounds
      box(root, 0.14, 0.13, 0.17, redMat, side * (width / 2 + 0.06), 1.07, 0.58);
      box(root, 0.28, 0.16, 0.06, redMat, side * 0.56, 0.52, length / 2 + 0.02);
      box(root, 0.16, 0.09, 0.07, MAT_HEADLIGHT, side * 0.56, 0.52, length / 2 + 0.03);

      // Iconic Citroen C3 upper thin LED DRL eyebrow strips
      box(root, 0.48, 0.055, 0.05, MAT_HEADLIGHT_COOL, side * 0.58, 0.94, length / 2 + 0.025);
      // Lower chunky rounded main headlamps inside recessed black housing
      box(root, 0.34, 0.19, 0.05, bumpMat, side * 0.58, 0.75, length / 2 + 0.015);
      box(root, 0.24, 0.12, 0.06, MAT_HEADLIGHT, side * 0.58, 0.75, length / 2 + 0.025);

      // Iconic C3 rounded-rect 3D LED ring taillights on upright cute rear hatch!
      box(root, 0.38, 0.26, 0.06, bumpMat, side * 0.6, 0.86, -length / 2 - 0.01);
      box(root, 0.3, 0.19, 0.07, MAT_BRAKE, side * 0.6, 0.86, -length / 2 - 0.018);
      box(root, 0.16, 0.09, 0.08, lambert(0x4a1019), side * 0.6, 0.86, -length / 2 - 0.022);

      // Contrast red/white roof graphic decal bar on C-pillar area
      box(root, 0.04, 0.07, 0.56, redMat, side * 0.74, 1.56, -0.78);
      // Glossy pearl-white roof rail accent
      box(root, 0.055, 0.055, 1.12, whiteMat, side * 0.64, 1.71, -0.3);
    }

    // Full-width iconic Citroen chrome double-chevron mustache grille connecting upper DRLs!
    box(root, 1.32, 0.04, 0.06, MAT_CHROME, 0, 0.96, length / 2 + 0.028);
    box(root, 1.24, 0.036, 0.06, MAT_CHROME, 0, 0.91, length / 2 + 0.028);
    // Double chevron center badge
    box(root, 0.14, 0.04, 0.07, MAT_CHROME, -0.05, 0.94, length / 2 + 0.034, 0, 0, 0.5);
    box(root, 0.14, 0.04, 0.07, MAT_CHROME, 0.05, 0.94, length / 2 + 0.034, 0, 0, -0.5);
    // Lower dark honeycomb grille mouth
    box(root, 0.82, 0.16, 0.05, bumpMat, 0, 0.52, length / 2 + 0.018);

    addHollowCabinAndDriver(root, {
      width, beltY: 0.98, topY: 1.66,
      frontZ: 0.78, backZ: -1.2, roofFrontZ: 0.36, roofBackZ: -1.04,
      roofMat, bodyMat, driverId: withDriver ? 'borta' : null, hatchback: true,
    });
  } else if (isPolo) {
    // Low sharp German hatchback wedge
    box(root, width, 0.48, length, bodyMat, 0, 0.58, 0);
    // Low sporty sloped hood
    box(root, width - 0.08, 0.14, 1.05, bodyMat, 0, 0.84, length / 2 - 0.56, 0.07, 0, 0);
    // Sharp horizontal chrome grille bar + circular VW badge
    box(root, 0.98, 0.045, 0.05, MAT_CHROME, 0, 0.72, length / 2 + 0.02);
    box(root, 0.88, 0.14, 0.04, MAT_INTERIOR, 0, 0.68, length / 2 + 0.01);
    const badge = new THREE.Mesh(sharedCylinder(0.095, 0.095, 0.04, 12), MAT_CHROME);
    badge.rotation.x = Math.PI / 2;
    badge.position.set(0, 0.72, length / 2 + 0.032);
    root.add(badge);
    // Lower front splitter & side skirts
    box(root, width + 0.02, 0.08, 0.18, MAT_INTERIOR, 0, 0.33, length / 2 - 0.02);
    for (const side of [-1, 1]) {
      box(root, 0.1, 0.11, 0.14, bodyMat, side * (width / 2 + 0.05), 0.96, 0.54);
      // Angular VW headlamps & sharp square taillights
      box(root, 0.46, 0.12, 0.05, MAT_HEADLIGHT_COOL, side * 0.6, 0.73, length / 2 + 0.02);
      box(root, 0.42, 0.16, 0.05, MAT_BRAKE, side * 0.6, 0.75, -length / 2 - 0.02);
      box(root, 0.08, 0.14, length * 0.68, MAT_INTERIOR, side * (width / 2 - 0.01), 0.37, 0);
    }
    addHollowCabinAndDriver(root, {
      width, beltY: 0.90, topY: 1.54,
      frontZ: 0.78, backZ: -1.32, roofFrontZ: 0.28, roofBackZ: -1.04,
      roofMat, bodyMat, sunroof: true, driverId: withDriver ? 'burak' : null, hatchback: true,
    });
  } else {
    // Ford Fiesta: lower sporty wedge hood, trapezoidal Aston-style grille, roof spoiler!
    box(root, width, 0.49, length, bodyMat, 0, 0.58, 0);
    box(root, width - 0.08, 0.15, 1.02, bodyMat, 0, 0.85, length / 2 - 0.54, 0.14, 0, 0);
    // Iconic Fiesta trapezoidal dark grille + chrome surround
    box(root, 0.9, 0.22, 0.05, MAT_CHROME, 0, 0.56, length / 2 + 0.015);
    box(root, 0.82, 0.16, 0.06, MAT_INTERIOR, 0, 0.56, length / 2 + 0.02);
    // Sporty rear roof spoiler (contrasts cleanly with rounded C3!)
    box(root, width - 0.34, 0.06, 0.38, bodyMat, 0, 1.56, -1.2, -0.18, 0, 0);
    for (const side of [-1, 1]) {
      box(root, 0.1, 0.11, 0.14, bodyMat, side * (width / 2 + 0.05), 0.97, 0.52);
      // Swept-back cat-eye headlamps
      box(root, 0.46, 0.1, 0.05, MAT_HEADLIGHT, side * 0.58, 0.75, length / 2 + 0.02, 0, side * -0.2, side * 0.14);
      box(root, 0.38, 0.15, 0.05, MAT_BRAKE, side * 0.6, 0.77, -length / 2 - 0.02);
    }
    addHollowCabinAndDriver(root, {
      width, beltY: 0.90, topY: 1.53,
      frontZ: 0.74, backZ: -1.26, roofFrontZ: 0.24, roofBackZ: -1.06,
      roofMat, bodyMat, driverId: withDriver ? 'umut' : null, hatchback: true,
    });
  }

  // Front & rear bumpers + license plates
  box(root, width - 0.08, 0.12, 0.12, MAT_INTERIOR, 0, 0.38, length / 2 + 0.01);
  box(root, width - 0.08, 0.14, 0.12, MAT_INTERIOR, 0, 0.4, -length / 2 - 0.01);
  box(root, 0.46, 0.1, 0.02, MAT_PLATE, 0, 0.44, length / 2 + 0.08);
  box(root, 0.46, 0.1, 0.02, MAT_PLATE, 0, 0.46, -length / 2 - 0.08);

  const wheels = [];
  const rimMat = isPolo ? MAT_RIM : MAT_RIM_DARK;
  for (const side of [-1, 1]) {
    wheels.push(addWheel(root, side * (width / 2 - 0.02), 0.36, length * 0.31, 1, rimMat));
    wheels.push(addWheel(root, side * (width / 2 - 0.02), 0.36, -length * 0.31, 1, rimMat));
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

  addShadow(root, 1.35, 2.75);
  addHeadlightBeam(root, 1.0);

  const makeWheel = (z: number): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(0, 0.4, z);
    const tire = new THREE.Mesh(sharedTorus(0.35, 0.095, 7, 14), MAT_RUBBER);
    tire.rotation.y = Math.PI / 2;
    g.add(tire);
    const rim = new THREE.Mesh(sharedTorus(0.27, 0.025, 5, 12), orange);
    rim.rotation.y = Math.PI / 2;
    g.add(rim);
    root.add(g);
    return g;
  };
  const frontWheel = makeWheel(0.95);
  const rearWheel = makeWheel(-0.92);

  // Exposed KTM orange trellis frame & dark engine core
  box(root, 0.38, 0.38, 0.88, dark, 0, 0.72, -0.02);
  for (const side of [-1, 1]) {
    box(root, 0.055, 0.055, 0.92, orange, side * 0.21, 0.92, 0.14, 0.18, 0, 0);
    box(root, 0.05, 0.05, 0.68, orange, side * 0.21, 0.76, -0.22, -0.52, 0, 0);
    // Inverted fork
    box(root, 0.065, 0.84, 0.065, MAT_CHROME, side * 0.13, 0.78, 0.82, -0.34, 0, 0);
    // Rear swingarm
    box(root, 0.06, 0.08, 0.68, dark, side * 0.16, 0.46, -0.58, 0.14, 0, 0);
    // Angular tank shroud
    box(root, 0.08, 0.24, 0.5, orange, side * 0.28, 1.0, 0.42, 0.2, side * 0.15, 0);
  }
  // Stubby side exhaust
  box(root, 0.1, 0.1, 0.64, MAT_CHROME, -0.24, 0.62, -0.62, -0.22, 0, 0);
  // Fuel tank, split seat, sharp tail
  box(root, 0.5, 0.26, 0.64, orange, 0, 1.05, 0.28);
  box(root, 0.38, 0.11, 0.6, MAT_RUBBER, 0, 0.96, -0.26);
  box(root, 0.3, 0.16, 0.52, dark, 0, 1.06, -0.78, 0.12, 0, 0);
  box(root, 0.24, 0.065, 0.05, MAT_BRAKE, 0, 1.08, -1.06);

  // Handlebar, orange grips, split LED mask
  box(root, 0.76, 0.045, 0.045, dark, 0, 1.24, 0.62);
  for (const side of [-1, 1]) box(root, 0.14, 0.06, 0.06, orange, side * 0.36, 1.24, 0.62);
  box(root, 0.32, 0.26, 0.2, orange, 0, 1.12, 0.9);
  box(root, 0.22, 0.18, 0.05, MAT_HEADLIGHT, 0, 1.12, 1.02);

  let driver = null;
  if (withDriver) {
    driver = createDriver('alper', { pose: 'bike' });
    driver.position.set(0, 1.0, -0.08);
    root.add(driver);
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
  const track = lambert(0x202521);

  addShadow(root, 3.1, 4.1);

  for (const side of [-1, 1]) {
    box(root, 0.44, 0.56, 3.35, track, side * 0.98, 0.32, 0);
    box(root, 0.1, 0.34, 3.2, oliveDark, side * 1.2, 0.62, 0);
    for (let i = 0; i < 5; i++) {
      addWheel(root, side * 0.98, 0.28, -1.16 + i * 0.58, 0.68, MAT_RIM_DARK);
    }
  }
  box(root, 1.84, 0.6, 3.5, olive, 0, 0.76, 0);
  box(root, 1.72, 0.34, 0.78, oliveDark, 0, 0.78, 1.54, 0.42, 0, 0);
  // Rear fuel drums
  for (const side of [-1, 1]) box(root, 0.38, 0.36, 0.38, oliveDark, side * 0.56, 1.02, -1.62);

  const turret = new THREE.Group();
  turret.position.set(0, 1.08, -0.05);
  const dome = new THREE.Mesh(sharedCylinder(0.76, 0.94, 0.56, 8), olive);
  dome.rotation.y = Math.PI / 8;
  dome.position.y = 0.28;
  turret.add(dome);

  // Side insignia stripe
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xebd77f });
  for (const side of [-1, 1]) box(turret, 0.04, 0.12, 0.5, stripeMat, side * 0.84, 0.3, -0.08);

  // Cannon + muzzle brake
  box(turret, 0.52, 0.28, 0.38, oliveDark, 0, 0.32, 0.84);
  const barrel = new THREE.Mesh(sharedCylinder(0.09, 0.12, 2.35, 8), oliveDark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.34, 1.85);
  turret.add(barrel);
  box(turret, 0.26, 0.26, 0.26, track, 0, 0.34, 2.94);

  // Antenna
  box(turret, 0.03, 1.25, 0.03, track, -0.55, 1.1, -0.45);

  // Open commander hatch ring + swung-open lid
  const hatchRing = new THREE.Mesh(sharedTorus(0.32, 0.055, 6, 12), oliveDark);
  hatchRing.rotation.x = Math.PI / 2;
  hatchRing.position.set(0, 0.57, -0.02);
  turret.add(hatchRing);
  box(turret, 0.62, 0.05, 0.58, oliveDark, 0, 0.78, -0.34, -1.25, 0, 0);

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
