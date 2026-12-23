import * as THREE from 'three';
import { sharedCone, sharedCylinder, sharedLambert } from '../models/SharedGeometry.ts';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const MAT_ORANGE = new THREE.MeshLambertMaterial({ color: 0xff621f });
const MAT_RED = new THREE.MeshLambertMaterial({ color: 0xd92b3a });
const MAT_WHITE = new THREE.MeshLambertMaterial({ color: 0xf2f4f7 });
const MAT_DARK = new THREE.MeshLambertMaterial({ color: 0x20262e });
const MAT_YELLOW = new THREE.MeshLambertMaterial({ color: 0xf5c824 });
const MAT_WOOD = new THREE.MeshLambertMaterial({ color: 0x9b6b3e });
const MAT_WOOD_DARK = new THREE.MeshLambertMaterial({ color: 0x613f22 });
const MAT_BEACON = new THREE.MeshBasicMaterial({ color: 0xffaa2b });

function box(
  parent: THREE.Group,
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

const OBSTACLE_LABELS = {
  barrier: 'YOL ÇALIŞMASI!',
  cones: 'KONİLERE ÇARPTIN!',
  barrels: 'VARİLE ÇARPTIN!',
  crate: 'SANDIĞA ÇARPTIN!',
  manhole: 'ÇUKURA GİRDİN!',
};
type ObstacleKind = keyof typeof OBSTACLE_LABELS;
const OBSTACLE_KINDS: ObstacleKind[] = ['barrier', 'cones', 'barrels', 'crate', 'manhole'];

function createBarrier() {
  const g = new THREE.Group();
  // Support feet
  for (const s of [-0.95, 0.95]) {
    box(g, 0.22, 0.14, 0.72, MAT_DARK, s, 0.07, 0);
    box(g, 0.12, 1.05, 0.12, MAT_DARK, s, 0.56, 0);
  }
  // Red-and-white striped crossboard
  for (let i = 0; i < 6; i++) {
    box(g, 0.42, 0.42, 0.16, i % 2 === 0 ? MAT_RED : MAT_WHITE, -1.05 + i * 0.42, 0.88, 0);
  }
  // Lower board
  box(g, 2.38, 0.18, 0.14, MAT_WHITE, 0, 0.44, 0);
  // Top warning amber beacons
  for (const s of [-0.95, 0.95]) {
    const beacon = box(g, 0.16, 0.18, 0.16, MAT_BEACON, s, 1.22, 0);
    g.userData.beacons = g.userData.beacons || [];
    g.userData.beacons.push(beacon);
  }
  return g;
}

function createCones() {
  const g = new THREE.Group();
  const coneGeom = sharedCone(0.24, 0.74, 8);
  const ringGeom = sharedCylinder(0.13, 0.19, 0.16, 8);
  const positions = [[-0.68, 0.28], [0, -0.18], [0.68, 0.28]];
  for (const [x, z] of positions) {
    box(g, 0.52, 0.08, 0.52, MAT_DARK, x, 0.04, z);
    const cone = new THREE.Mesh(coneGeom, MAT_ORANGE);
    cone.position.set(x, 0.41, z);
    g.add(cone);
    const stripe = new THREE.Mesh(ringGeom, MAT_WHITE);
    stripe.position.set(x, 0.48, z);
    g.add(stripe);
  }
  return g;
}

function createBarrels() {
  const g = new THREE.Group();
  const cyl = sharedCylinder(0.36, 0.36, 1.05, 10);
  const band = sharedCylinder(0.375, 0.375, 0.24, 10);
  for (const [x, z] of [[-0.48, 0.06], [0.48, -0.06]]) {
    const drum = new THREE.Mesh(cyl, MAT_ORANGE);
    drum.position.set(x, 0.53, z);
    g.add(drum);
    const w1 = new THREE.Mesh(band, MAT_WHITE);
    w1.position.set(x, 0.72, z);
    g.add(w1);
    const w2 = new THREE.Mesh(band, MAT_WHITE);
    w2.position.set(x, 0.34, z);
    g.add(w2);
  }
  return g;
}

function createCrate() {
  const g = new THREE.Group();
  box(g, 1.38, 1.02, 1.18, MAT_WOOD, 0, 0.52, 0);
  // Dark framing straps
  for (const y of [0.16, 0.88]) {
    box(g, 1.44, 0.1, 1.24, MAT_WOOD_DARK, 0, y, 0);
  }
  for (const s of [-0.62, 0.62]) {
    box(g, 0.12, 1.04, 1.24, MAT_WOOD_DARK, s, 0.52, 0);
  }
  // Diagonal slat
  box(g, 1.4, 0.1, 0.08, MAT_WOOD_DARK, 0, 0.52, 0.61, 0, 0, 0.62);
  box(g, 1.4, 0.1, 0.08, MAT_WOOD_DARK, 0, 0.52, -0.61, 0, 0, -0.62);
  return g;
}

function createManhole() {
  const g = new THREE.Group();
  // Dark open hole disc
  const hole = new THREE.Mesh(sharedCylinder(0.88, 0.88, 0.04, 12), MAT_DARK);
  hole.position.y = 0.02;
  g.add(hole);
  // Open heavy lid leaned beside it
  const lid = new THREE.Mesh(sharedCylinder(0.76, 0.76, 0.08, 10), sharedLambert(0x454e59));
  lid.position.set(0.82, 0.08, 0.15);
  lid.rotation.z = 0.16;
  g.add(lid);
  // Bright yellow caution sign triangle standing behind hole so player spots it clearly!
  const pole = box(g, 0.09, 1.12, 0.09, MAT_DARK, -0.78, 0.56, -0.35);
  pole.castShadow = false;
  const sign = new THREE.Mesh(sharedCone(0.46, 0.78, 3), MAT_YELLOW);
  sign.position.set(-0.78, 1.22, -0.35);
  sign.rotation.x = Math.PI / 2;
  g.add(sign);
  const inner = box(g, 0.08, 0.34, 0.14, MAT_DARK, -0.78, 1.18, -0.27);
  inner.rotation.y = Math.PI / 2;
  return g;
}

const LANES = [-4.15, 0, 4.15];

type ObstacleCallbacks = {
  onHit?: (position: THREE.Vector3, label: string) => void;
  onSmash?: (position: THREE.Vector3) => void;
  onCrush?: (position: THREE.Vector3) => void;
};

type ObstacleEntry = {
  mesh: THREE.Group;
  kind: ObstacleKind;
  lane: number;
  label: string;
  knocked: boolean;
  vx: number;
  vy: number;
  spin: number;
  crushed: boolean;
};

/** Non-vehicle road hazards (barriers, cones, barrels, wooden crates, open manholes). */
export class Obstacles {
  scene: THREE.Scene;
  onHit?: ObstacleCallbacks['onHit'];
  onSmash?: ObstacleCallbacks['onSmash'];
  onCrush?: ObstacleCallbacks['onCrush'];
  items: ObstacleEntry[];
  spawnTimer: number;

  constructor(scene: THREE.Scene, { onHit, onSmash, onCrush }: ObstacleCallbacks = {}) {
    this.scene = scene;
    this.onHit = onHit;
    this.onSmash = onSmash;
    this.onCrush = onCrush;
    this.items = [];
    this.spawnTimer = 3.2;
  }

  buildMesh(kind: ObstacleKind): THREE.Group {
    switch (kind) {
      case 'barrier': return createBarrier();
      case 'cones': return createCones();
      case 'barrels': return createBarrels();
      case 'crate': return createCrate();
      default: return createManhole();
    }
  }

  spawn(lane: number, z = -112): void {
    const kind = OBSTACLE_KINDS[Math.floor(Math.random() * OBSTACLE_KINDS.length)];
    const mesh = this.buildMesh(kind);
    mesh.position.set(LANES[lane], 0, z);
    this.scene.add(mesh);
    this.items.push({
      mesh,
      kind,
      lane,
      label: OBSTACLE_LABELS[kind],
      knocked: false,
      vx: 0,
      vy: 0,
      spin: 0,
      crushed: false,
    });
  }

  update(dt: number, worldSpeed: number, playerX: number, playerZ: number, blockedLanes: Set<number>, powerUp: string | null = null, invulnerable = false): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.items.length < 3) {
      this.spawnTimer = 4.2 + Math.random() * 2.8;
      // Only spawn in a lane that doesn't already have a car near the spawn horizon
      const freeLanes = [0, 1, 2].filter((l) => !blockedLanes.has(l));
      if (freeLanes.length >= 2) {
        this.spawn(freeLanes[Math.floor(Math.random() * freeLanes.length)]);
      }
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      const mesh = item.mesh;

      if (item.crushed) {
        mesh.scale.y = Math.max(0.14, mesh.scale.y - dt * 5);
        mesh.position.z += worldSpeed * dt;
        if (mesh.position.z > 20) {
          this.scene.remove(mesh);
          this.items.splice(i, 1);
        }
        continue;
      }

      if (item.knocked) {
        mesh.position.x += item.vx * dt;
        mesh.position.y = Math.max(0, mesh.position.y + item.vy * dt);
        item.vy -= 14 * dt;
        mesh.position.z += worldSpeed * 0.6 * dt;
        mesh.rotation.y += item.spin * dt;
        mesh.rotation.z += Math.sign(item.vx) * -5 * dt;
        if (mesh.position.z > 22 || Math.abs(mesh.position.x) > 22) {
          this.scene.remove(mesh);
          this.items.splice(i, 1);
        }
        continue;
      }

      // Stationary obstacles scroll toward player at full worldSpeed!
      mesh.position.z += worldSpeed * dt;

      const dz = Math.abs(mesh.position.z - playerZ);
      const dx = Math.abs(mesh.position.x - playerX);
      if (dz < 1.35 && dx < 1.45) {
        if (powerUp === 'umut') {
          item.crushed = true;
          this.onCrush?.(mesh.position);
          continue;
        } else if (powerUp === 'burak') {
          item.knocked = true;
          const dir = mesh.position.x >= playerX ? 1 : -1;
          item.vx = dir * 16;
          item.vy = 5.5;
          item.spin = dir * 9;
          this.onSmash?.(mesh.position);
          continue;
        } else if (powerUp === 'borta' || invulnerable) {
          // Safe pass during Börta power-up, cinematic freeze-frame, or grace window
          continue;
        } else {
          // Scatter obstacle away & notify Game strike handler
          item.knocked = true;
          const dir = mesh.position.x >= playerX ? 1 : -1;
          item.vx = dir * 12;
          item.vy = 4.2;
          item.spin = dir * 7;
          this.onHit?.(mesh.position, item.label);
          if (!this.items.length) return; // The final hit clears the road
          continue;
        }
      }

      if (mesh.position.z > 18) {
        this.scene.remove(mesh);
        this.items.splice(i, 1);
      }
    }
  }

  clear() {
    for (const item of this.items) this.scene.remove(item.mesh);
    this.items.length = 0;
  }
}
