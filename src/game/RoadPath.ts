/**
 * Something that closes a lane. Everything on the road closes in at a fixed share of the player's speed, so its
 * place depends only on how far the player has driven. The route check below works in that distance.
 */
export type RoadBlock = {
  lane: number;
  z: number;
  speed: number; // Share of the player's speed at which it closes in
  half: number; // Half its length, plus the reach of the hit test
  passable?: boolean; // Needs its own space but does not close the lane, like a pickup
};

const LANE_COUNT = 3;
/** Time a lane change must have both lanes open. The car itself needs about 0.1 s; the rest is for the driver. */
const LANE_CHANGE_SECONDS = 0.24;
const DESPAWN_Z = 18;
const BUMPER_GAP = 1.5;

type Gap = { lane: number; from: number; to: number; entry: number };

/** Free stretches of every lane, in distance still to drive. */
function findGaps(blocks: RoadBlock[], playerZ: number): Gap[] {
  const gaps: Gap[] = [];
  for (let lane = 0; lane < LANE_COUNT; lane++) {
    const closed = blocks
      .filter((block) => block.lane === lane && !block.passable)
      .map(({ z, speed, half }) => [(playerZ - half - z) / speed, (playerZ + half - z) / speed])
      .sort((a, b) => a[0] - b[0]);
    let from = 0;
    for (const [start, end] of closed) {
      if (start > from) gaps.push({ lane, from, to: start, entry: Infinity });
      from = Math.max(from, end);
    }
    gaps.push({ lane, from, to: Infinity, entry: Infinity });
  }
  return gaps;
}

/** Can a driver starting in one of these lanes get past every block without a hit? */
function hasRoute(blocks: RoadBlock[], startLanes: number[], playerZ: number, worldSpeed: number): boolean {
  const gaps = findGaps(blocks, playerZ);
  const change = worldSpeed * LANE_CHANGE_SECONDS;
  const open = gaps.filter((gap) => gap.from === 0 && startLanes.includes(gap.lane));
  for (const gap of open) gap.entry = 0;
  while (open.length) {
    const gap = open.pop()!;
    if (gap.to === Infinity) return true;
    for (const next of gaps) {
      if (Math.abs(next.lane - gap.lane) !== 1) continue;
      const start = Math.max(gap.entry, next.from);
      const arrival = start + change;
      if (arrival > Math.min(gap.to, next.to) || arrival >= next.entry) continue;
      next.entry = arrival;
      open.push(next);
    }
  }
  return false;
}

/** Would these two drive through each other before they leave the road? */
function willOverlap(a: RoadBlock, b: RoadBlock): boolean {
  if (a.lane !== b.lane) return false;
  const [front, back] = a.z > b.z ? [a, b] : [b, a];
  const room = front.half + back.half + BUMPER_GAP;
  if (front.z - back.z < room) return true;
  const travel = Math.max(0, (DESPAWN_Z - front.z) / front.speed);
  return front.z + front.speed * travel - (back.z + back.speed * travel) < room;
}

/** Is this spot in the lane free, and does it stay free until it reaches the player? */
export function isClear(candidate: RoadBlock, blocks: RoadBlock[]): boolean {
  return !blocks.some((block) => willOverlap(candidate, block));
}

/** The road must never become impossible: a newcomer is only allowed if a drivable route remains. */
export function canPlace(candidate: RoadBlock, blocks: RoadBlock[], playerLane: number, playerZ: number, worldSpeed: number): boolean {
  if (!isClear(candidate, blocks)) return false;
  // A driver who already boxed themselves in must not decide what the road ahead looks like
  const start = hasRoute(blocks, [playerLane], playerZ, worldSpeed) ? [playerLane] : [0, 1, 2];
  return hasRoute([...blocks, candidate], start, playerZ, worldSpeed);
}
