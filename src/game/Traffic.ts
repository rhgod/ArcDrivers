import { createTrafficVehicle } from '../models/ProceduralVehicles.ts';
import { createPanicFace, updatePanicFace } from '../models/PanicFace.ts';
import * as THREE from 'three';
import { canPlace } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';
import type { CharacterId } from './Characters.ts';

const LANES = [-4.15, 0, 4.15];
export const TRAFFIC_KINDS = ['taxi', 'van', 'suv', 'sedan', 'coupe', 'truck', 'pickup', 'bus', 'pickup', 'sedan'];
const PANIC_SHARE = 0.4; // Share of traffic that flees from Börta; the rest must still be dodged
const PANIC_DISTANCE = 30; // Road units ahead at which a car takes fright, close enough to be seen doing it

// A car dodged this late, or brushed while changing lanes, is a near miss. Seconds take over from
// distance at speed; otherwise the chance would shrink as the run gets faster.
export const NEAR_MISS_GAP = 7;
const NEAR_MISS_SECONDS = 0.18;

/** Traffic thickens with distance, never score, so a big combo does not flood the road. */
export const TRAFFIC_RAMP_METERS = 18000;
// Measured in road driven, not seconds: otherwise a faster car would meet emptier roads
export const SPAWN_SPACING = { start: 32, end: 20 };
export const LANE_SPACING = { start: 60, end: 40 };
export const TRAFFIC_SPAWN_Z = -115;
export const MAX_VEHICLES = 12;
const DEFAULT_HALF_LENGTH = 2.35;
const HIT_WIDTH = 1.58; // Between the centres of two cars
export const LONGEST_HALF_LENGTH = 3.45; // The bus

type TrafficOptions = {
  getRoadBlocks?: () => RoadBlock[]; // Everything on the road, obstacles included
  onCollision?: (vehicle: THREE.Group) => void;
  onNearMiss?: (vehicle: THREE.Group) => void;
  onSmash?: (position: THREE.Vector3) => void;
  onCrush?: (position: THREE.Vector3) => void;
  onScare?: (position: THREE.Vector3) => void;
};

const ROCK_SECONDS = 0.6;

type TrafficEntry = {
  vehicle: THREE.Group;
  lane: number;
  speed: number;
  close: boolean; // Was in or beside the player's path moments before they drew level
  near: boolean;
  passed: boolean;
  fleeing: boolean;
  panics: boolean | null; // Decided once, when Börta's power-up first reaches this car
  face: THREE.Sprite | null; // Tells the player this car will flee
  faceAge: number;
  alongside: boolean;
  rock: number; // Seconds left of swaying in the wind of a near miss
  fleeDir: number;
  knocked: boolean;
  knockVx: number;
  knockSpin: number;
  crushed: boolean;
  crushT: number;
};

export class Traffic {
  scene: THREE.Scene;
  getRoadBlocks: () => RoadBlock[];
  onCollision?: TrafficOptions['onCollision'];
  onNearMiss?: TrafficOptions['onNearMiss'];
  onSmash?: TrafficOptions['onSmash'];
  onCrush?: TrafficOptions['onCrush'];
  onScare?: TrafficOptions['onScare'];
  vehicles: TrafficEntry[];
  spawnDistance: number; // Road left to drive before the next car
  planned: boolean; // In a race the cars come from the shared RoadPlan
  panicQuota: number;
  nearMissGap = NEAR_MISS_GAP; // Wider for a first-time driver

  constructor(scene: THREE.Scene, { getRoadBlocks, onCollision, onNearMiss, onSmash, onCrush, onScare }: TrafficOptions = {}) {
    this.scene = scene;
    this.getRoadBlocks = getRoadBlocks ?? (() => this.getBlocks());
    this.onCollision = onCollision;
    this.onNearMiss = onNearMiss;
    this.onSmash = onSmash;
    this.onCrush = onCrush;
    this.onScare = onScare;
    this.vehicles = [];
    this.spawnDistance = 12;
    this.planned = false;
    this.panicQuota = Math.random();
  }

  spawn({ lane, z = TRAFFIC_SPAWN_Z, kind = null, speed = 0.85 + Math.random() * 0.24 }: {
    lane?: number;
    z?: number;
    kind?: string | null;
    speed?: number;
  } = {}): TrafficEntry {
    const chosenKind = kind ?? TRAFFIC_KINDS[Math.floor(Math.random() * TRAFFIC_KINDS.length)];
    const gender = Math.random() > 0.5 ? 'female' : 'male';
    const vehicle = createTrafficVehicle(chosenKind, gender);
    vehicle.position.set(LANES[lane ?? Math.floor(Math.random() * 3)], 0, z);
    vehicle.rotation.y = 0;
    this.scene.add(vehicle);
    const entry: TrafficEntry = {
      vehicle,
      lane: lane ?? 1,
      speed,
      close: false,
      near: false,
      passed: false,
      fleeing: false,
      panics: null,
      face: null,
      faceAge: 0,
      alongside: false,
      rock: 0,
      fleeDir: 1,
      knocked: false,
      knockVx: 0,
      knockSpin: 0,
      crushed: false,
      crushT: 0,
    };
    this.vehicles.push(entry);
    return entry;
  }

  /** Spreads panic evenly, so any handful of cars holds close to PANIC_SHARE instead of streaks. */
  rollPanic(): boolean {
    this.panicQuota += PANIC_SHARE;
    if (this.panicQuota < 1) return false;
    this.panicQuota -= 1;
    return true;
  }

  /** Adds a car wherever a route stays open. Returns the road to drive before the next attempt. */
  spawnSafely(worldSpeed: number, playerX: number, playerZ: number, distance: number): number {
    const density = 1 - Math.exp(-distance / TRAFFIC_RAMP_METERS);
    const laneSpacing = THREE.MathUtils.lerp(LANE_SPACING.start, LANE_SPACING.end, density);
    const blocks = this.getRoadBlocks();
    const playerLane = THREE.MathUtils.clamp(Math.round(playerX / LANES[2]) + 1, 0, 2);
    const speed = 0.85 + Math.random() * 0.24;
    const lanes = [0, 1, 2].filter((lane) => (
      !blocks.some((block) => block.lane === lane && block.z < TRAFFIC_SPAWN_Z + laneSpacing)
      && canPlace({ lane, z: TRAFFIC_SPAWN_Z, speed, half: LONGEST_HALF_LENGTH }, blocks, playerLane, playerZ, worldSpeed)
    ));
    if (!lanes.length) return 4;
    this.spawn({ lane: lanes[Math.floor(Math.random() * lanes.length)], speed });
    return THREE.MathUtils.lerp(SPAWN_SPACING.start, SPAWN_SPACING.end, density) * (0.8 + Math.random() * 0.4);
  }

  update(dt: number, worldSpeed: number, playerX: number, playerZ: number, distance: number, powerUp: CharacterId | null = null, invulnerable = false): void {
    this.spawnDistance -= worldSpeed * dt;
    if (!this.planned && this.spawnDistance <= 0 && this.vehicles.length < MAX_VEHICLES) {
      this.spawnDistance = this.spawnSafely(worldSpeed, playerX, playerZ, distance);
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const item = this.vehicles[i];
      const vehicle = item.vehicle;

      // Crushed flat by Umut's tank!
      if (item.crushed) {
        item.crushT = Math.min(1, item.crushT + dt * 6);
        vehicle.scale.y = 1 - item.crushT * 0.84;
        vehicle.scale.x = 1 + item.crushT * 0.28;
        vehicle.scale.z = 1 + item.crushT * 0.08;
        vehicle.position.z += worldSpeed * 0.96 * dt;
        if (vehicle.position.z > 20) {
          this.scene.remove(vehicle);
          this.vehicles.splice(i, 1);
        }
        continue;
      }

      // Knocked violently off the road by Burak's drifting VW Polo!
      if (item.knocked) {
        vehicle.position.x += item.knockVx * dt;
        vehicle.position.z += worldSpeed * 0.65 * dt;
        vehicle.rotation.y += item.knockSpin * dt;
        vehicle.rotation.z += Math.sign(item.knockVx) * -1.8 * dt;
        if (vehicle.position.z > 22 || Math.abs(vehicle.position.x) > 22) {
          this.scene.remove(vehicle);
          this.vehicles.splice(i, 1);
        }
        continue;
      }

      vehicle.position.z += worldSpeed * item.speed * dt;
      const wheels = vehicle.userData.wheels;
      if (wheels) {
        for (let w = 0; w < wheels.length; w++) wheels[w].rotation.x += dt * 9;
      }

      const distanceAhead = playerZ - vehicle.position.z;
      // BÖRTA POWER-UP: part of the traffic panics, takes fright and flees away from her!
      if (powerUp === 'borta') item.panics ??= this.rollPanic();
      this.updateFace(item, dt, distanceAhead, powerUp === 'borta');
      if (powerUp === 'borta' && item.panics && distanceAhead < PANIC_DISTANCE && distanceAhead > -4) {
        if (!item.fleeing) {
          item.fleeing = true;
          if (distanceAhead > 0) this.onScare?.(vehicle.position);
          // Choose flee direction away from Börta's lane (push out toward road shoulders)
          const diff = vehicle.position.x - playerX;
          if (Math.abs(diff) > 0.6) item.fleeDir = Math.sign(diff);
          else item.fleeDir = vehicle.position.x >= 0 ? 1 : -1;
        }
        vehicle.position.x += item.fleeDir * 10.5 * dt;
        vehicle.rotation.y = item.fleeDir * 0.35;
        vehicle.rotation.z = item.fleeDir * -0.1;
      } else if (item.fleeing) {
        // Keep swerved out gently after fleeing
        vehicle.position.x += item.fleeDir * 3.5 * dt;
        vehicle.rotation.y *= 0.96;
        vehicle.rotation.z *= 0.95;
      }

      if (item.rock > 0 && !item.fleeing) {
        item.rock = Math.max(0, item.rock - dt);
        // Looks only: it leans away and settles, but keeps its place on the road
        const age = ROCK_SECONDS - item.rock;
        vehicle.rotation.z = Math.sign(playerX - vehicle.position.x) * 0.13 * Math.sin(age * 19) * (item.rock / ROCK_SECONDS) ** 2;
      }

      const dz = Math.abs(vehicle.position.z - playerZ);
      const dx = Math.abs(vehicle.position.x - playerX);
      const hitZ = vehicle.userData.halfLength ?? DEFAULT_HALF_LENGTH;

      // Collision handling depends on active character power-up!
      if (dz < hitZ && dx < HIT_WIDTH) {
        // Already beside the car, or clipping it mid lane change: a side hit. Square on means Burak drove into it.
        const sideHit = item.alongside || dx > 0.8;
        if (powerUp === 'burak' && sideHit) {
          // Burak knocks the car off the road with his drift!
          item.knocked = true;
          const dir = vehicle.position.x >= playerX ? 1 : -1;
          item.knockVx = dir * 19;
          item.knockSpin = dir * 7.5;
          this.onSmash?.(vehicle.position);
          continue;
        } else if (powerUp === 'umut') {
          // Umut crushes the car flat with his tank!
          item.crushed = true;
          item.crushT = 0.25;
          this.onCrush?.(vehicle.position);
          continue;
        } else if (powerUp === 'borta' && item.fleeing) {
          // Never crash while cars are actively fleeing from Börta
          item.fleeing = true;
          item.fleeDir = vehicle.position.x >= playerX ? 1 : -1;
          vehicle.position.x += item.fleeDir * 2.2;
          continue;
        } else if (invulnerable) {
          // Briefly invulnerable during cinematic slow-mo or post-hit grace window
          continue;
        } else {
          // Notify Game with the specific hit vehicle, which swerves aside
          item.fleeing = true;
          item.fleeDir = vehicle.position.x >= playerX ? 1 : -1;
          vehicle.position.x += item.fleeDir * 1.4;
          this.onCollision?.(vehicle);
          return;
        }
      }

      item.alongside = dz < hitZ && dx >= HIT_WIDTH;

      const gap = playerZ - hitZ - vehicle.position.z;
      if (dx < 2.9 && gap < Math.max(this.nearMissGap, worldSpeed * item.speed * NEAR_MISS_SECONDS) && vehicle.position.z < playerZ + hitZ) item.close = true;
      if (item.close && !item.near && !item.fleeing && gap <= 0 && dx >= HIT_WIDTH) {
        item.near = true;
        item.rock = ROCK_SECONDS;
        this.onNearMiss?.(vehicle);
      }
      if (!item.passed && vehicle.position.z > playerZ + 4) {
        item.passed = true;
      }
      if (vehicle.position.z > 18 || Math.abs(vehicle.position.x) > 22) {
        this.scene.remove(vehicle);
        this.vehicles.splice(i, 1);
      }
    }
  }

  /** Shows which cars will flee from the moment the power-up starts, well before they do. */
  updateFace(item: TrafficEntry, dt: number, distanceAhead: number, active: boolean): void {
    // Once the power-up is over, a car that has not fled yet stays in its lane and can be hit
    if (!item.panics || distanceAhead <= 0 || (!active && !item.fleeing)) {
      item.face?.removeFromParent();
      item.face = null;
      return;
    }
    if (!item.face) {
      if (!active) return;
      item.face = createPanicFace(item.vehicle);
      item.faceAge = 0;
    }
    item.faceAge += dt;
    updatePanicFace(item.face, item.faceAge, distanceAhead);
  }

  /** Is the player inside a car that could still hit them? */
  isTouching(playerX: number, playerZ: number): boolean {
    return this.vehicles.some(({ vehicle, knocked, crushed }) => !knocked && !crushed
      && Math.abs(vehicle.position.z - playerZ) < (vehicle.userData.halfLength ?? DEFAULT_HALF_LENGTH)
      && Math.abs(vehicle.position.x - playerX) < HIT_WIDTH);
  }

  getBlocks(): RoadBlock[] {
    return this.vehicles
      .filter((item) => !item.knocked && !item.crushed && !item.fleeing)
      .map(({ vehicle, lane, speed }) => ({
        lane,
        z: vehicle.position.z,
        speed,
        half: vehicle.userData.halfLength ?? DEFAULT_HALF_LENGTH,
      }));
  }

  clear() {
    for (const item of this.vehicles) this.scene.remove(item.vehicle);
    this.vehicles.length = 0;
    this.spawnDistance = 12;
  }
}
