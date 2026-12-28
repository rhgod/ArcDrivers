import * as THREE from 'three';
import { animateSoldier, createSoldier } from '../models/DriverModels.ts';
import { createRival } from '../models/FanModels.ts';
import { mergeStatic } from '../models/MergeStatic.ts';
import { canPlace } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';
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
  soldier: 'ASKERE ALINIYORDUN!',
};
export type ObstacleKind = keyof typeof OBSTACLE_LABELS;
export const OBSTACLE_KINDS: ObstacleKind[] = ['barrier', 'cones', 'barrels', 'crate', 'manhole'];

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

/** Arrow board on a barrier, pointing at the lane that stays open. */
function addDetourArrow(barrier: THREE.Group, direction: number): void {
  box(barrier, 2.1, 1.1, 0.1, MAT_DARK, 0, 1.75, 0);
  box(barrier, 1.3, 0.2, 0.06, MAT_BEACON, -direction * 0.12, 1.75, 0.08);
  for (const s of [-1, 1]) box(barrier, 0.68, 0.2, 0.06, MAT_BEACON, direction * 0.5, 1.75 + s * 0.2, 0.08, 0, 0, -direction * s * Math.PI / 4);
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

export const OBSTACLE_RAMP_METERS = 18000;
export const OBSTACLE_SPACING = { start: 210, end: 140 }; // Road driven between two obstacles
export const MAX_OBSTACLES = 5;
export const OBSTACLE_SPAWN_Z = -112;
export const HIT_REACH = 1.35;
const HIT_WIDTH = 1.45;
const SOLDIER_LINES = ['Umut! Celbin geldi!', 'Kaçma asker!', 'Vatan görevi seni bekler!', 'Postalların hazır Umut!'];
const RIVAL_LINES = ['Umut! Kupa nerede?', 'Atkını ver!', 'Bu sene de olmaz!', 'Deplasmana hoş geldin!', 'Otobüsü durdurun!'];
const RIVAL_LABEL = 'RAKİP TARAFTARA YAKALANDIN!';
const SOLDIER_CHASE_SPEED = 3.6;
const SOLDIER_COMMIT_DISTANCE = 28; // Stops tracking here, leaving the player room to dodge

const LANES = [-4.15, 0, 4.15];

type ObstacleCallbacks = {
  getRoadBlocks?: () => RoadBlock[]; // Everything on the road, traffic included
  onHit?: (position: THREE.Vector3, label: string) => void;
  onCrush?: (position: THREE.Vector3) => void;
  onShout?: (soldier: THREE.Group, line: string) => void;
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
  shouted: boolean;
};

// Staying out of an outer lane this long, give or take a fifth, brings roadwork across the other two
const ROADWORK_AFTER_SECONDS = 10;
const ROADWORK_PAUSE_SECONDS = 4;
const rollRoadworkDelay = (): number => ROADWORK_AFTER_SECONDS * (0.8 + Math.random() * 0.4);

/** Non-vehicle road hazards (barriers, cones, barrels, crates, manholes) and the soldiers out to draft Umut. */
export class Obstacles {
  scene: THREE.Scene;
  getRoadBlocks: () => RoadBlock[];
  onHit?: ObstacleCallbacks['onHit'];
  onCrush?: ObstacleCallbacks['onCrush'];
  onShout?: ObstacleCallbacks['onShout'];
  soldiersEnabled: boolean;
  rivals = false; // Umut's skin: supporters of the other clubs stand where the soldiers would
  planned: boolean; // In a race everything but the soldiers chasing a tank comes from the shared RoadPlan
  soldierTimer: number;
  items: ObstacleEntry[];
  spawnDistance: number; // Road left to drive before the next obstacle
  turnsTaken: number; // Ordinary obstacles to leave out, because a soldier stood in for them
  unusedSeconds: number[]; // Per lane, time since the player last drove in it
  roadworkAfter: number; // Unused seconds that bring roadwork
  roadworkDistance: number; // Road left to drive before roadwork may be tried again

  constructor(scene: THREE.Scene, { getRoadBlocks, onHit, onCrush, onShout }: ObstacleCallbacks = {}) {
    this.scene = scene;
    this.getRoadBlocks = getRoadBlocks ?? (() => this.getBlocks());
    this.onHit = onHit;
    this.onCrush = onCrush;
    this.onShout = onShout;
    this.soldiersEnabled = false;
    this.planned = false;
    this.soldierTimer = 6;
    this.items = [];
    this.spawnDistance = 65;
    this.turnsTaken = 0;
    this.unusedSeconds = [0, 0, 0];
    this.roadworkAfter = rollRoadworkDelay();
    this.roadworkDistance = 0;
  }

  buildMesh(kind: ObstacleKind): THREE.Group {
    const mesh = this.buildParts(kind);
    mergeStatic(mesh, `obstacle:${kind}`);
    return mesh;
  }

  buildParts(kind: ObstacleKind): THREE.Group {
    switch (kind) {
      case 'barrier': return createBarrier();
      case 'cones': return createCones();
      case 'barrels': return createBarrels();
      case 'crate': return createCrate();
      case 'soldier': return this.rivals ? createRival() : createSoldier();
      default: return createManhole();
    }
  }

  spawn(lane: number, z = OBSTACLE_SPAWN_Z, kind = OBSTACLE_KINDS[Math.floor(Math.random() * OBSTACLE_KINDS.length)]): THREE.Group {
    const mesh = this.buildMesh(kind);
    mesh.position.set(LANES[lane], 0, z);
    this.scene.add(mesh);
    this.items.push({
      mesh,
      kind,
      lane,
      label: kind === 'soldier' && this.rivals ? RIVAL_LABEL : OBSTACLE_LABELS[kind],
      knocked: false,
      vx: 0,
      vy: 0,
      spin: 0,
      crushed: false,
      shouted: false,
    });
    return mesh;
  }

  /** A soldier takes an ordinary obstacle's turn, so Umut meets no more hazards than the other drivers. */
  spawnSoldier(lane: number, z = OBSTACLE_SPAWN_Z): void {
    this.turnsTaken++;
    this.spawn(lane, z, 'soldier');
  }

  /** Is this obstacle's turn already used up by a soldier? */
  giveUpTurn(): boolean {
    if (!this.turnsTaken) return false;
    this.turnsTaken--;
    return true;
  }

  /** A barrier with an arrow towards the open lane: -1 left, 1 right. */
  spawnRoadwork(lane: number, direction: number, z = OBSTACLE_SPAWN_Z): void {
    addDetourArrow(this.spawn(lane, z, 'barrier'), direction);
  }

  getBlocks(): RoadBlock[] {
    return this.items
      .filter((item) => !item.knocked && !item.crushed)
      .map(({ mesh }) => ({ lane: this.laneAt(mesh.position.x), z: mesh.position.z, speed: 1, half: HIT_REACH }));
  }

  /** Is the player on an obstacle that could still hit them? */
  isTouching(playerX: number, playerZ: number): boolean {
    return this.items.some(({ mesh, knocked, crushed }) => !knocked && !crushed
      && Math.abs(mesh.position.z - playerZ) < HIT_REACH && Math.abs(mesh.position.x - playerX) < HIT_WIDTH);
  }

  laneAt(x: number): number {
    return THREE.MathUtils.clamp(Math.round(x / LANES[2]) + 1, 0, 2);
  }

  /** Lanes where something new still leaves the player a way through. */
  findSafeLanes(z: number, worldSpeed: number, playerX: number, playerZ: number): number[] {
    const blocks = this.getRoadBlocks();
    const playerLane = this.laneAt(playerX);
    return [0, 1, 2].filter((lane) => canPlace({ lane, z, speed: 1, half: HIT_REACH }, blocks, playerLane, playerZ, worldSpeed));
  }

  /** Closes the other two lanes once the player has ignored an outer lane for too long, so two lanes are never enough. */
  updateRoadwork(dt: number, worldSpeed: number, playerX: number, playerZ: number): void {
    const playerLane = this.laneAt(playerX);
    this.unusedSeconds = this.unusedSeconds.map((seconds, lane) => (lane === playerLane ? 0 : seconds + dt));
    this.roadworkDistance -= worldSpeed * dt;
    const openLane = this.unusedSeconds[0] > this.unusedSeconds[2] ? 0 : 2;
    if (this.unusedSeconds[openLane] < this.roadworkAfter || this.roadworkDistance > 0) return;

    this.roadworkDistance = 4; // Traffic in the way: try again a little further on
    const blocks = this.getRoadBlocks();
    const middle: RoadBlock = { lane: 1, z: OBSTACLE_SPAWN_Z, speed: 1, half: HIT_REACH };
    const outer: RoadBlock = { ...middle, lane: 2 - openLane };
    if (!canPlace(middle, blocks, playerLane, playerZ, worldSpeed)) return;
    if (!canPlace(outer, [...blocks, middle], playerLane, playerZ, worldSpeed)) return;
    for (const { lane } of [middle, outer]) this.spawnRoadwork(lane, openLane - 1);
    this.roadworkAfter = rollRoadworkDelay();
    this.roadworkDistance = worldSpeed * ROADWORK_PAUSE_SECONDS;
  }

  /** Soldiers turn up now and then, and keep coming while Umut is in the tank that nothing else can stop. */
  updateSoldierSpawns(dt: number, worldSpeed: number, playerX: number, playerZ: number, tank: boolean): void {
    if (!this.soldiersEnabled || (this.planned && !tank)) return;
    if (tank) this.soldierTimer = Math.min(this.soldierTimer, 2.2);
    this.soldierTimer -= dt;
    if (this.soldierTimer > 0 || this.items.filter((item) => item.kind === 'soldier').length >= 2) return;
    if (tank) {
      this.soldierTimer = 1.5 + Math.random() * 0.7;
      this.spawn(this.laneAt(playerX), -88, 'soldier'); // The tank crushes everything else, so one lane is all he can close
      return;
    }
    const freeLanes = this.findSafeLanes(OBSTACLE_SPAWN_Z, worldSpeed, playerX, playerZ);
    if (!freeLanes.length) {
      this.soldierTimer = 0.25; // Dense traffic: wait for a gap instead of skipping the turn
      return;
    }
    this.soldierTimer = 7 + Math.random() * 4;
    this.spawnSoldier(freeLanes[Math.floor(Math.random() * freeLanes.length)]);
  }

  updateSoldier(item: ObstacleEntry, dt: number, playerX: number, playerZ: number, tank: boolean): void {
    const { mesh } = item;
    const distance = playerZ - mesh.position.z;
    // Only the tank is worth chasing across lanes: on the open road that could close the last free lane
    const chasing = tank && distance > SOLDIER_COMMIT_DISTANCE;
    let step = 0;
    if (chasing) {
      const reach = SOLDIER_CHASE_SPEED * dt;
      step = THREE.MathUtils.clamp(playerX - mesh.position.x, -reach, reach);
      mesh.position.x += step;
    }
    mesh.userData.time += dt;
    animateSoldier(mesh, mesh.userData.time, dt > 0 ? step / (SOLDIER_CHASE_SPEED * dt) : 0);
    if (!item.shouted && distance < 70) {
      item.shouted = true;
      const lines = this.rivals ? RIVAL_LINES : SOLDIER_LINES;
      this.onShout?.(mesh, lines[Math.floor(Math.random() * lines.length)]);
    }
  }

  update(dt: number, worldSpeed: number, playerX: number, playerZ: number, distance: number, powerUp: string | null = null, invulnerable = false): void {
    this.spawnDistance -= worldSpeed * dt;
    if (!this.planned && this.spawnDistance <= 0 && this.items.filter((item) => item.kind !== 'soldier').length < MAX_OBSTACLES) {
      const freeLanes = this.findSafeLanes(OBSTACLE_SPAWN_Z, worldSpeed, playerX, playerZ);
      if (freeLanes.length) {
        if (!this.giveUpTurn()) this.spawn(freeLanes[Math.floor(Math.random() * freeLanes.length)]);
        const density = 1 - Math.exp(-distance / OBSTACLE_RAMP_METERS);
        this.spawnDistance = THREE.MathUtils.lerp(OBSTACLE_SPACING.start, OBSTACLE_SPACING.end, density) * (0.75 + Math.random() * 0.5);
      } else {
        this.spawnDistance = 4; // Wait for a gap instead of losing the turn
      }
    }

    const tank = powerUp === 'umut';
    if (!tank && !this.planned) this.updateRoadwork(dt, worldSpeed, playerX, playerZ); // The tank would just drive over it
    this.updateSoldierSpawns(dt, worldSpeed, playerX, playerZ, tank);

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
        // Soldiers dive aside instead of tumbling like cones
        if (item.kind !== 'soldier') mesh.rotation.z += Math.sign(item.vx) * -5 * dt;
        else mesh.rotation.z = Math.max(-1.3, Math.min(1.3, mesh.rotation.z - Math.sign(item.vx) * 3 * dt));
        if (mesh.position.z > 22 || Math.abs(mesh.position.x) > 22) {
          this.scene.remove(mesh);
          this.items.splice(i, 1);
        }
        continue;
      }

      // Stationary obstacles scroll toward player at full worldSpeed!
      mesh.position.z += worldSpeed * dt;

      if (item.kind === 'soldier') this.updateSoldier(item, dt, playerX, playerZ, tank);

      // At top speed one slow frame can carry an obstacle clean over the car, so count that as contact too
      const ahead = playerZ - mesh.position.z;
      const skipped = ahead < -HIT_REACH && ahead + worldSpeed * dt > HIT_REACH;
      const dx = Math.abs(mesh.position.x - playerX);
      if ((Math.abs(ahead) < HIT_REACH || skipped) && dx < HIT_WIDTH) {
        if (tank && item.kind !== 'soldier') {
          item.crushed = true;
          this.onCrush?.(mesh.position);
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
          item.spin = item.kind === 'soldier' ? 0 : dir * 7;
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
    this.soldierTimer = 6;
    this.spawnDistance = 65;
    this.turnsTaken = 0;
    this.unusedSeconds.fill(0);
    this.roadworkAfter = rollRoadworkDelay();
    this.roadworkDistance = 0;
  }
}
