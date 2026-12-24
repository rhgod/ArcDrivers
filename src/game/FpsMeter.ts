const REFRESH_MS = 500;
const STUTTER_MS = 50; // Longer frames than this make the game itself run in slow motion, see rawDt in Game.animate

/** On-screen frame rate for testers, shown only when the address contains `?fps`. Nothing is stored or sent. */
export class FpsMeter {
  readonly el = document.createElement('div');
  frames = 0;
  totalMs = 0;
  stutters = 0;
  recentFrames = 0;
  recentMs = 0;
  skipNext = false;

  static create(root: HTMLElement): FpsMeter | null {
    return new URLSearchParams(window.location.search).has('fps') ? new FpsMeter(root) : null;
  }

  constructor(root: HTMLElement) {
    this.el.className = 'fps-meter';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.textContent = 'FPS: SÜRÜŞE BAŞLA';
    root.append(this.el);
  }

  /** Starts a new run. The last run's numbers stay on screen until then, so they can be photographed. */
  reset(): void {
    this.frames = this.totalMs = this.stutters = this.recentFrames = this.recentMs = 0;
  }

  /** The first frame after a pause also spans the pause, so it is not counted. */
  pause(): void {
    this.skipNext = true;
  }

  addFrame(frameMs: number, pixelRatio: number): void {
    if (this.skipNext) {
      this.skipNext = false;
      return;
    }
    this.frames++;
    this.totalMs += frameMs;
    this.recentFrames++;
    this.recentMs += frameMs;
    if (frameMs > STUTTER_MS) this.stutters++;
    if (this.recentMs < REFRESH_MS) return;
    const now = Math.round(this.recentFrames * 1000 / this.recentMs);
    const average = Math.round(this.frames * 1000 / this.totalMs);
    this.recentFrames = this.recentMs = 0;
    this.el.textContent = [
      `FPS ${now}`,
      `ORTALAMA ${average}`,
      `TAKILMA ${this.stutters}`,
      `NETLİK ${pixelRatio.toLocaleString('tr-TR', { maximumFractionDigits: 2 })}x`,
      `${Math.floor(this.totalMs / 1000)} SN`,
    ].join(' • ');
  }
}
