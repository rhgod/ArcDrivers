import { createTrafficVehicle } from '../models/ProceduralVehicles.ts';
import * as THREE from 'three';
import { canPlace } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';
import type { CharacterId } from './Characters.ts';

const LANES = [-4.15, 0, 4.15];
export const TRAFFIC_KINDS = ['taxi', 'van', 'suv', 'sedan', 'coupe', 'truck', 'pickup', 'bus', 'pickup', 'sedan'];
const MALE_LINES = [
  'Bu trafik hiç bitmiyor!',
  'Dikkat et kardeşim, solun boş!',
  'Aynaya baksana be!',
  'Vay be, az daha gidiyorduk.',
  'Şerit senin, bas devam!',
];
const FEMALE_LINES = [
  'Dikkat etsene biraz!',
  'Çok hızlı gidiyorsun!',
  'İyi sıyırdın valla!',
  'Şehir sürüşü bu kadar olur!',
  'Önüne bak, aman!',
];
const KNOCKED_LINES = ['Yoldan çıktık!', 'Nasıl drift bu?!', 'O hareket öyle yapılmaz!'];
const PANIC_SHARE = 0.4; // Share of traffic that flees from Börta; the rest must still be dodged
const CRUSHED_LINES = ['Ezildim!', 'Tank geçti üstümden!', 'Arabam dümdüz oldu!'];

// A car dodged this late, or brushed while changing lanes, is a near miss. Seconds take over from
// distance at speed; otherwise the chance would shrink as the run gets faster.
const NEAR_MISS_GAP = 7;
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
  onCollision?: (vehicle: THREE.Group, gender: string) => void;
  onNearMiss?: (position: THREE.Vector3) => void;
  onBubble?: (
    vehicle: THREE.Group,
    name: string,
    line: string,
    duration: number,
    voice: string | null,
    variant: 'normal' | 'reaction',
  ) => void;
  onSmash?: (position: THREE.Vector3) => void;
  onCrush?: (position: THREE.Vector3) => void;
};

type TrafficEntry = {
  vehicle: THREE.Group;
  lane: number;
  gender: 'female' | 'male';
  speed: number;
  close: boolean; // Was in or beside the player's path moments before they drew level
  near: boolean;
  chatted: boolean;
  passed: boolean;
  fleeing: boolean;
  panics: boolean | null; // Decided once, when Börta's power-up first reaches this car
  alongside: boolean;
  fleeDir: number;
  knocked: boolean;
  knockVx: number;
  knockSpin: number;
  crushed: boolean;
  crushT: number;
  chatter: boolean;
  line: string;
};

export class Traffic {
  scene: THREE.Scene;
  getRoadBlocks: () => RoadBlock[];
  onCollision?: TrafficOptions['onCollision'];
  onNearMiss?: TrafficOptions['onNearMiss'];
  onBubble?: TrafficOptions['onBubble'];
  onSmash?: TrafficOptions['onSmash'];
  onCrush?: TrafficOptions['onCrush'];
  vehicles: TrafficEntry[];
  spawnDistance: number; // Road left to drive before the next car
  planned: boolean; // In a race the cars come from the shared RoadPlan
  lastPanicVoiceAt: number;
  panicQuota: number;
  lastTrafficVoiceAt: number;

  constructor(scene: THREE.Scene, { getRoadBlocks, onCollision, onNearMiss, onBubble, onSmash, onCrush }: TrafficOptions = {}) {
    this.scene = scene;
    this.getRoadBlocks = getRoadBlocks ?? (() => this.getBlocks());
    this.onCollision = onCollision;
    this.onNearMiss = onNearMiss;
    this.onBubble = onBubble;
    this.onSmash = onSmash;
    this.onCrush = onCrush;
    this.vehicles = [];
    this.spawnDistance = 12;
    this.planned = false;
    this.lastPanicVoiceAt = 0;
    this.panicQuota = Math.random();
    this.lastTrafficVoiceAt = -Infinity;
  }

  spawn({ lane, z = TRAFFIC_SPAWN_Z, kind = null, chatter = true, speed = 0.85 + Math.random() * 0.24 }: {
    lane?: number;
    z?: number;
    kind?: string | null;
    chatter?: boolean;
    speed?: number;
  } = {}): TrafficEntry {
    const chosenKind = kind ?? TRAFFIC_KINDS[Math.floor(Math.random() * TRAFFIC_KINDS.length)];
    const gender: TrafficEntry['gender'] = Math.random() > 0.5 ? 'female' : 'male';
    const pool = gender === 'female' ? FEMALE_LINES : MALE_LINES;
    const vehicle = createTrafficVehicle(chosenKind, gender);
    vehicle.position.set(LANES[lane ?? Math.floor(Math.random() * 3)], 0, z);
    vehicle.rotation.y = 0;
    this.scene.add(vehicle);
    const entry: TrafficEntry = {
      vehicle,
      lane: lane ?? 1,
      gender,
      speed,
      close: false,
      near: false,
      chatted: false,
      passed: false,
      fleeing: false,
      panics: null,
      alongside: false,
      fleeDir: 1,
      knocked: false,
      knockVx: 0,
      knockSpin: 0,
      crushed: false,
      crushT: 0,
      chatter,
      line: pool[Math.floor(Math.random() * pool.length)],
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

    const now = performance.now();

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
      if (item.chatter && !item.chatted && distanceAhead >= 15 && distanceAhead <= 50 && now - this.lastTrafficVoiceAt >= 2600) {
        item.chatted = true;
        this.lastTrafficVoiceAt = now;
        this.onBubble?.(
          vehicle,
          item.gender === 'female' ? 'SÜRÜCÜ ♀' : 'SÜRÜCÜ ♂',
          item.line,
          3500,
          item.gender,
          'normal',
        );
      }

      // BÖRTA POWER-UP: part of the traffic panics, yells "Eyvah kadın sürücü!", and flees away from her!
      if (powerUp === 'borta') item.panics ??= this.rollPanic();
      if (powerUp === 'borta' && item.panics && vehicle.position.z < playerZ + 4) {
        if (!item.fleeing) {
          item.fleeing = true;
          // Choose flee direction away from Börta's lane (push out toward road shoulders)
          const diff = vehicle.position.x - playerX;
          if (Math.abs(diff) > 0.6) item.fleeDir = Math.sign(diff);
          else item.fleeDir = vehicle.position.x >= 0 ? 1 : -1;

          const playVoice = now - this.lastPanicVoiceAt > 650;
          if (playVoice) this.lastPanicVoiceAt = now;
          this.onBubble?.(
            vehicle,
            item.gender === 'female' ? 'SÜRÜCÜ ♀' : 'SÜRÜCÜ ♂',
            'Eyvah kadın sürücü!',
            3200,
            playVoice ? item.gender : null,
            'reaction',
          );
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
          const line = KNOCKED_LINES[Math.floor(Math.random() * KNOCKED_LINES.length)];
          this.onBubble?.(vehicle, item.gender === 'female' ? 'SÜRÜCÜ ♀' : 'SÜRÜCÜ ♂', line, 3200, item.gender, 'reaction');
          continue;
        } else if (powerUp === 'umut') {
          // Umut crushes the car flat with his tank!
          item.crushed = true;
          item.crushT = 0.25;
          this.onCrush?.(vehicle.position);
          const line = CRUSHED_LINES[Math.floor(Math.random() * CRUSHED_LINES.length)];
          this.onBubble?.(vehicle, item.gender === 'female' ? 'SÜRÜCÜ ♀' : 'SÜRÜCÜ ♂', line, 3200, item.gender, 'reaction');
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
          // Notify Game with the specific hit vehicle so it can shout an angry line & swerve aside
          item.fleeing = true;
          item.fleeDir = vehicle.position.x >= playerX ? 1 : -1;
          vehicle.position.x += item.fleeDir * 1.4;
          this.onCollision?.(vehicle, item.gender);
          return;
        }
      }

      item.alongside = dz < hitZ && dx >= HIT_WIDTH;

      const gap = playerZ - hitZ - vehicle.position.z;
      if (dx < 2.9 && gap < Math.max(NEAR_MISS_GAP, worldSpeed * item.speed * NEAR_MISS_SECONDS) && vehicle.position.z < playerZ + hitZ) item.close = true;
      if (item.close && !item.near && !item.fleeing && gap <= 0 && dx >= HIT_WIDTH) {
        item.near = true;
        this.onNearMiss?.(vehicle.position);
        if (item.chatter && Math.random() > 0.4) {
          this.onBubble?.(vehicle, item.gender === 'female' ? 'SÜRÜCÜ ♀' : 'SÜRÜCÜ ♂', item.line, 3200, item.gender, 'reaction');
        }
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
