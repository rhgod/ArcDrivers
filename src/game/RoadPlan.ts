import { LANE_SPACING, LONGEST_HALF_LENGTH, MAX_VEHICLES, SPAWN_SPACING, TRAFFIC_KINDS, TRAFFIC_RAMP_METERS, TRAFFIC_SPAWN_Z } from './Traffic.ts';
import { HIT_REACH, MAX_OBSTACLES, OBSTACLE_KINDS, OBSTACLE_RAMP_METERS, OBSTACLE_SPACING, OBSTACLE_SPAWN_Z } from './Obstacles.ts';
import type { ObstacleKind } from './Obstacles.ts';
import { canPlace, isClear } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';
import { elapsedAt, METERS_PER_UNIT, speedAt, travelAt } from './Speed.ts';

export const PICKUP_SPAWN_Z = -106;
export const PICKUP_SPEED = 0.9; // Share of the player's speed, like traffic
export const PICKUP_HALF_LENGTH = 1.3;
const RETRY = 4; // Road to drive before trying a full spot again
const DESPAWN_Z = 18;
// Seconds between events that a solo run times by what the player does
const ROADWORK_WAIT = { min: 9, max: 15 };
const SOLDIER_WAIT = { min: 7, max: 11 };
const PICKUP_WAIT = { min: 15, max: 26 }; // A solo run waits 6 to 20 s once the last power is gone

export type PlannedItem = { at: number; lane: number } & (
  | { type: 'car'; kind: string; speed: number }
  | { type: 'obstacle'; kind: ObstacleKind; detour?: number } // Roadwork points to the lane that stays open
  | { type: 'soldier' } // Room is kept for everyone, but only Umut meets him
  | { type: 'pickup' }
);
type PlannedBlock = RoadBlock & { at: number; from: number; type: PlannedItem['type'] };
type EventName = 'car' | 'obstacle' | 'roadwork' | 'soldier' | 'pickup';

/** Small seeded generator (mulberry32). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The road of a race. It follows from the seed and the distance driven, never from what a player does, so everyone
 * in the room meets the same cars in the same places. Each item keeps a route open for a driver in any lane.
 */
export class RoadPlan {
  readonly playerZ: number;
  readonly random: () => number;
  readonly next: Record<EventName, number>;
  blocks: PlannedBlock[] = [];
  openLane = 0; // The outer lane the last roadwork left open
  sameLane = 0; // Roadworks in a row that left it open

  constructor(seed: number, playerZ: number) {
    this.random = createRandom(seed);
    this.playerZ = playerZ;
    this.next = {
      car: 12,
      obstacle: 65,
      roadwork: this.later(0, ROADWORK_WAIT),
      soldier: this.later(0, SOLDIER_WAIT),
      pickup: this.later(0, { min: 6, max: 20 }),
    };
  }

  /** Everything due up to this point of the road, in order. */
  take(travel: number): PlannedItem[] {
    const items: PlannedItem[] = [];
    for (;;) {
      const events = Object.entries(this.next) as [EventName, number][];
      const [name, at] = events.reduce((first, event) => (event[1] < first[1] ? event : first));
      if (at > travel) return items;
      this.blocks = this.blocks.filter((block) => block.from + block.speed * (at - block.at) <= DESPAWN_Z);
      for (const block of this.blocks) block.z = block.from + block.speed * (at - block.at);
      items.push(...this.plan(name, at));
    }
  }

  between(min: number, max: number): number {
    return min + (max - min) * this.random();
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)];
  }

  /** The point of the road reached this many seconds after `at`. */
  later(at: number, { min, max }: { min: number; max: number }): number {
    return travelAt(elapsedAt(at) + this.between(min, max));
  }

  fits(candidate: RoadBlock, at: number, extra: RoadBlock[] = []): boolean {
    const blocks = [...this.blocks, ...extra];
    const speed = speedAt(elapsedAt(at));
    return [0, 1, 2].every((lane) => canPlace(candidate, blocks, lane, this.playerZ, speed));
  }

  add(type: PlannedItem['type'], block: RoadBlock, at: number): void {
    this.blocks.push({ ...block, type, at, from: block.z });
  }

  count(...types: PlannedItem['type'][]): number {
    return this.blocks.filter((block) => types.includes(block.type)).length;
  }

  plan(name: EventName, at: number): PlannedItem[] {
    this.next[name] = at + RETRY;
    switch (name) {
      case 'car': return this.planCar(at);
      case 'obstacle': return this.planObstacle(at);
      case 'roadwork': return this.planRoadwork(at);
      case 'soldier': return this.planSoldier(at);
      case 'pickup': return this.planPickup(at);
    }
  }

  planCar(at: number): PlannedItem[] {
    if (this.count('car') >= MAX_VEHICLES) return [];
    const density = 1 - Math.exp(-at * METERS_PER_UNIT / TRAFFIC_RAMP_METERS);
    const ramp = ({ start, end }: { start: number; end: number }) => start + (end - start) * density;
    const speed = this.between(0.85, 1.09);
    const block = { z: TRAFFIC_SPAWN_Z, speed, half: LONGEST_HALF_LENGTH };
    const lanes = [0, 1, 2].filter((lane) => (
      !this.blocks.some((other) => other.lane === lane && other.z < TRAFFIC_SPAWN_Z + ramp(LANE_SPACING))
      && this.fits({ ...block, lane }, at)
    ));
    if (!lanes.length) return [];
    const lane = this.pick(lanes);
    this.add('car', { ...block, lane }, at);
    this.next.car = at + ramp(SPAWN_SPACING) * this.between(0.8, 1.2);
    return [{ type: 'car', at, lane, speed, kind: this.pick(TRAFFIC_KINDS) }];
  }

  /** The lanes where something that stands still leaves every driver a way through. */
  safeLanes(at: number): number[] {
    return [0, 1, 2].filter((lane) => this.fits({ lane, z: OBSTACLE_SPAWN_Z, speed: 1, half: HIT_REACH }, at));
  }

  planObstacle(at: number): PlannedItem[] {
    const lanes = this.count('obstacle') < MAX_OBSTACLES ? this.safeLanes(at) : [];
    if (!lanes.length) return [];
    const lane = this.pick(lanes);
    this.add('obstacle', { lane, z: OBSTACLE_SPAWN_Z, speed: 1, half: HIT_REACH }, at);
    const density = 1 - Math.exp(-at * METERS_PER_UNIT / OBSTACLE_RAMP_METERS);
    this.next.obstacle = at + (OBSTACLE_SPACING.start + (OBSTACLE_SPACING.end - OBSTACLE_SPACING.start) * density) * this.between(0.75, 1.25);
    return [{ type: 'obstacle', at, lane, kind: this.pick(OBSTACLE_KINDS) }];
  }

  /** Closes two lanes. Both outer lanes get their turn, so driving in only two lanes is never enough. */
  planRoadwork(at: number): PlannedItem[] {
    const openLane = this.sameLane >= 2 ? 2 - this.openLane : this.pick([0, 2]);
    const middle: RoadBlock = { lane: 1, z: OBSTACLE_SPAWN_Z, speed: 1, half: HIT_REACH };
    const outer: RoadBlock = { ...middle, lane: 2 - openLane };
    if (!this.fits(middle, at) || !this.fits(outer, at, [middle])) return [];
    this.sameLane = openLane === this.openLane ? this.sameLane + 1 : 1;
    this.openLane = openLane;
    this.next.roadwork = this.later(at, ROADWORK_WAIT);
    return [middle, outer].map((block) => {
      this.add('obstacle', block, at);
      return { type: 'obstacle', at, lane: block.lane, kind: 'barrier', detour: openLane - 1 };
    });
  }

  planSoldier(at: number): PlannedItem[] {
    const lanes = this.safeLanes(at);
    if (!lanes.length) return [];
    const lane = this.pick(lanes);
    this.add('soldier', { lane, z: OBSTACLE_SPAWN_Z, speed: 1, half: HIT_REACH }, at);
    this.next.soldier = this.later(at, SOLDIER_WAIT);
    return [{ type: 'soldier', at, lane }];
  }

  planPickup(at: number): PlannedItem[] {
    const block = { z: PICKUP_SPAWN_Z, speed: PICKUP_SPEED, half: PICKUP_HALF_LENGTH, passable: true };
    const lanes = [0, 1, 2].filter((lane) => isClear({ ...block, lane }, this.blocks));
    if (!lanes.length) return [];
    const lane = this.pick(lanes);
    this.add('pickup', { ...block, lane }, at);
    this.next.pickup = this.later(at, PICKUP_WAIT);
    return [{ type: 'pickup', at, lane }];
  }
}
