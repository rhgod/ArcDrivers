import { createTrafficVehicle } from '../models/ProceduralVehicles.ts';
import * as THREE from 'three';
import type { CharacterId } from './Characters.ts';

const LANES = [-4.15, 0, 4.15];
const TRAFFIC_KINDS = ['taxi', 'van', 'suv', 'sedan', 'coupe', 'truck', 'pickup', 'bus', 'pickup', 'sedan'];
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

/** Traffic thickens with distance, never score, so a big combo does not flood the road. */
const TRAFFIC_RAMP_METERS = 2800;

type TrafficOptions = {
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
  onCollision?: TrafficOptions['onCollision'];
  onNearMiss?: TrafficOptions['onNearMiss'];
  onBubble?: TrafficOptions['onBubble'];
  onSmash?: TrafficOptions['onSmash'];
  onCrush?: TrafficOptions['onCrush'];
  vehicles: TrafficEntry[];
  spawnTimer: number;
  lastPanicVoiceAt: number;
  panicQuota: number;
  lastTrafficVoiceAt: number;

  constructor(scene: THREE.Scene, { onCollision, onNearMiss, onBubble, onSmash, onCrush }: TrafficOptions = {}) {
    this.scene = scene;
    this.onCollision = onCollision;
    this.onNearMiss = onNearMiss;
    this.onBubble = onBubble;
    this.onSmash = onSmash;
    this.onCrush = onCrush;
    this.vehicles = [];
    this.spawnTimer = 0.6;
    this.lastPanicVoiceAt = 0;
    this.panicQuota = Math.random();
    this.lastTrafficVoiceAt = -Infinity;
  }

  spawn({ lane, z = -115, kind = null, chatter = true }: {
    lane?: number;
    z?: number;
    kind?: string | null;
    chatter?: boolean;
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
      speed: 0.85 + Math.random() * 0.24,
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

  update(dt: number, worldSpeed: number, playerX: number, playerZ: number, distance: number, powerUp: CharacterId | null = null, invulnerable = false): void {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.vehicles.length < 9) {
      this.spawnTimer = Math.max(0.42, 1.38 - distance / TRAFFIC_RAMP_METERS) + Math.random() * 0.25;
      const occupied = new Set();
      for (const item of this.vehicles) {
        if (item.vehicle.position.z < -55) occupied.add(item.lane);
      }
      const available = [0, 1, 2].filter((lane) => !occupied.has(lane));
      if (available.length) {
        this.spawn({ lane: available[Math.floor(Math.random() * available.length)] });
      }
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
      const hitZ = vehicle.userData.halfLength ?? 2.35;

      // Collision handling depends on active character power-up!
      if (dz < hitZ && dx < 1.58) {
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

      item.alongside = dz < hitZ && dx >= 1.58;

      if (!item.near && !item.fleeing && vehicle.position.z > playerZ - 7 && vehicle.position.z < playerZ + 1.5 && dx < 2.9 && dx >= 1.58) {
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

  getFarBlockedLanes(): Set<number> {
    const blocked = new Set<number>();
    for (const item of this.vehicles) {
      if (item.vehicle.position.z < -62) blocked.add(item.lane);
    }
    return blocked;
  }

  clear() {
    for (const item of this.vehicles) this.scene.remove(item.vehicle);
    this.vehicles.length = 0;
  }
}
