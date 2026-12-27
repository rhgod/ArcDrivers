/**
 * "Süre Avı", the second mode: a countdown that only risky driving refills. A crash costs
 * seconds instead of calling the police, and the run ends at zero.
 * Its record stays on this device: the shared score table has no column for the mode.
 */
export type HuntTrick = 'nearMiss' | 'nearMissLive' | 'scare' | 'smash' | 'crush' | 'crushObstacle';

export const HUNT_START = 30;
const MAX_SECONDS = 45;
const CRASH_SECONDS = 6;
const PICKUP_SECONDS = 4;
const GAIN: Record<HuntTrick, number> = { nearMiss: 1.5, nearMissLive: 0.7, scare: 0.5, smash: 0.7, crush: 0.6, crushObstacle: 0.4 };
const COMBO_BONUS = 0.08; // More per step of the multiplier
// Gains shrink as the run goes on, down to nothing much, so that even the best driver's run ends
const FADE_SECONDS = 200;
const FADE_FLOOR = 0.1;
const WARNING_SECONDS = 8;
const BEST_KEY = 'arcdrivers.timed.v3';

export function huntBest(): number {
  try { return Number(localStorage.getItem(BEST_KEY)) || 0; } catch { return 0; }
}

export function saveHuntBest(score: number): void {
  if (score <= huntBest()) return;
  try { localStorage.setItem(BEST_KEY, String(score)); } catch { /* ignore */ }
}

export class TimeHunt {
  remaining = HUNT_START;
  private shown = '';

  constructor(private readonly root: HTMLElement) {
    this.root.querySelector('small')!.textContent = '';
    this.root.hidden = false;
    this.draw();
  }

  trick(kind: HuntTrick, combo: number, elapsed: number): void {
    this.gain(GAIN[kind] * (1 + COMBO_BONUS * (combo - 1)), elapsed);
  }

  pickup(elapsed: number): void {
    this.gain(PICKUP_SECONDS, elapsed);
  }

  private gain(seconds: number, elapsed: number): void {
    this.add(seconds * (1 - (1 - FADE_FLOOR) * Math.min(1, elapsed / FADE_SECONDS)));
  }

  crash(): void {
    this.add(-CRASH_SECONDS);
  }

  private add(seconds: number): void {
    this.remaining = Math.max(0, Math.min(MAX_SECONDS, this.remaining + seconds));
    const note = this.root.querySelector('small')!;
    note.textContent = `${seconds > 0 ? '+' : '−'}${Math.abs(seconds).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} SN`;
    // `again` swaps in a twin animation: restarting the pop by forcing a layout cost a frame on every trick
    note.className = `${seconds > 0 ? 'gain' : 'loss'}${note.classList.contains('again') ? '' : ' again'}`;
    this.draw();
  }

  /** True once the clock has run out. */
  tick(dt: number): boolean {
    this.remaining = Math.max(0, this.remaining - dt);
    this.draw();
    return this.remaining <= 0;
  }

  private draw(): void {
    const text = String(Math.ceil(this.remaining));
    if (text === this.shown) return;
    this.shown = text;
    this.root.querySelector('strong')!.textContent = text;
    this.root.classList.toggle('low', this.remaining <= WARNING_SECONDS);
  }
}
