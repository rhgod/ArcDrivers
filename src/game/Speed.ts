/** How fast a run goes. It depends on driving time alone, so everyone who has driven equally long is equally far. */
export const START_SPEED = 20;
// Speed never stops climbing, but each gain takes longer: ~190 km/h after 10 s, ~300 after 1 min, ~380 after 3, ~475 after 10
const SPEED_GAIN = 14;
const SPEED_RAMP_SECONDS = 6;
export const KMH_PER_SPEED = 5.6;
/** Everything on the road moves in road units; the score and the HUD count metres. */
export const METERS_PER_UNIT = KMH_PER_SPEED / 3.6;
export const POINTS_PER_METER = 0.5;

export const speedAt = (elapsed: number): number => START_SPEED + SPEED_GAIN * Math.log1p(elapsed / SPEED_RAMP_SECONDS);

/** Road units driven after this many seconds: the integral of `speedAt`. */
export const travelAt = (elapsed: number): number => START_SPEED * elapsed
  + SPEED_GAIN * ((elapsed + SPEED_RAMP_SECONDS) * Math.log1p(elapsed / SPEED_RAMP_SECONDS) - elapsed);

/** The inverse of `travelAt`. */
export function elapsedAt(travel: number): number {
  let elapsed = travel / START_SPEED;
  for (let i = 0; i < 12; i++) elapsed = Math.max(0, elapsed - (travelAt(elapsed) - travel) / speedAt(elapsed));
  return elapsed;
}
