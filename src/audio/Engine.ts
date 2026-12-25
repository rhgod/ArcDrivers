/**
 * The driver's engine: two loops cut from a recording of a real car, pitched by simulated gears.
 * Recording: "racing car engine sound loops" by domasx2, CC0 (public domain), https://opengameart.org/content/racing-car-engine-sound-loops
 * There are three voicings of it to choose between while the sound is being tested.
 */

import highUrl from './engine-high.wav';
import lowUrl from './engine-low.wav';

export const ENGINE_STYLES = ['natural', 'deep', 'sport'] as const;
export type EngineStyle = (typeof ENGINE_STYLES)[number];
export type VehicleType = 'bike' | 'car' | 'tank';

/** Road speed at which each simulated gear starts, in km/h. */
const GEARS = [0, 150, 190, 235, 285, 340, 400, 470, 560];
/** Strongest tone of each loop as recorded, in Hz; playback is pitched from these. */
const LOOPS = [{ url: lowUrl, hz: 43.5 }, { url: highUrl, hz: 70 }];
/** `hz` is the pitch at the top of a gear, `cutoff` how bright, `drive` how much the peaks are squashed for bite. */
const VOICINGS: Record<EngineStyle, { hz: number; cutoff: number; drive: number; volume: number }> = {
  natural: { hz: 82, cutoff: 1700, drive: 0, volume: 0.024 },
  deep: { hz: 58, cutoff: 800, drive: 0, volume: 0.026 },
  sport: { hz: 116, cutoff: 2600, drive: 2.5, volume: 0.014 },
};
const PITCH = { car: 1, bike: 1.6, tank: 0.65 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const driveCurve = (amount: number): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 128 - 1) * amount) / Math.tanh(amount);
  return curve;
};

export class Engine {
  style: EngineStyle = 'natural';
  /** Settles when the recording has been loaded; until then, and if that fails, the engine is silent. */
  readonly ready: Promise<void>;
  private context: BaseAudioContext;
  private loops: { source: AudioBufferSourceNode; gain: GainNode; hz: number }[] = [];
  private input: GainNode;
  private shaper: WaveShaperNode;
  private filter: BiquadFilterNode;
  private output: GainNode;
  private shaped: EngineStyle | null = null;

  private gear = 0;
  /** Seconds left of the dip after a gear change. */
  private shiftTime = 0;
  /** A short rise in revs, from a lane change; fades from 1 to 0. */
  private revs = 0;
  /** Seconds since the engine note last did something; a long steady run is turned down. */
  private cruise = 0;
  /** Seconds left with the foot off the throttle. */
  private liftTime = 0;
  private nextLift = 6;
  private clock = 0;

  constructor(context: BaseAudioContext, destination: AudioNode) {
    this.context = context;
    this.input = context.createGain();
    this.shaper = context.createWaveShaper();
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1200;
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.input.connect(this.shaper).connect(this.filter).connect(this.output).connect(destination);
    this.ready = this.load().catch((error: unknown) => console.warn('Engine sound could not be loaded', error));
  }

  private async load(): Promise<void> {
    const buffers = await Promise.all(LOOPS.map(async ({ url }) => {
      const response = await fetch(url);
      return this.context.decodeAudioData(await response.arrayBuffer());
    }));
    // Both loops always run; their lengths differ, so the repeat is hard to pick out
    this.loops = buffers.map((buffer, index) => {
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = this.context.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(this.input);
      source.start();
      return { source, gain, hz: LOOPS[index].hz };
    });
  }

  rev(): void {
    this.revs = 1;
    this.cruise = 0;
  }

  /** Silences the engine at once and forgets the last run. */
  stop(): void {
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(0, now);
    this.gear = 0;
    this.shiftTime = this.revs = this.cruise = this.liftTime = 0;
  }

  update(speed: number, dt: number, vehicle: VehicleType, enabled: boolean): void {
    const now = this.context.currentTime;
    const step = clamp(dt, 0, 0.1);
    const tank = vehicle === 'tank';
    this.clock += step;
    this.cruise += step;
    this.shiftTime = Math.max(0, this.shiftTime - step);
    this.liftTime = Math.max(0, this.liftTime - step);
    this.revs *= Math.exp(-step * 3.5);

    let gear = 0;
    while (gear < GEARS.length - 2 && speed >= GEARS[gear + 1]) gear++;
    if (gear !== this.gear) {
      if (gear > this.gear && !tank) this.shiftTime = 0.16;
      this.gear = gear;
      this.cruise = 0;
    }
    // Now and then the driver eases off for a moment, so a long steady stretch does not drone
    if (this.cruise > this.nextLift && !tank) {
      this.liftTime = 0.5 + Math.random() * 0.6;
      this.nextLift = 4 + Math.random() * 5;
      this.cruise = 0;
    }

    const through = clamp((speed - GEARS[gear]) / (GEARS[gear + 1] - GEARS[gear]), 0, 1);
    const settled = clamp((this.cruise - 1.5) / 3, 0, 1);
    const eased = this.shiftTime > 0 || this.liftTime > 0;
    let rpm = 0.66 + 0.34 * through;
    if (this.shiftTime > 0) rpm *= 0.8;
    if (this.liftTime > 0) rpm *= 0.84;
    rpm *= 1 + 0.14 * this.revs + 0.012 * Math.sin(this.clock * 5.3) + 0.01 * Math.sin(this.clock * 2.1);


    const voicing = VOICINGS[this.style];
    if (this.shaped !== this.style) {
      this.shaped = this.style;
      this.shaper.curve = voicing.drive ? driveCurve(voicing.drive) : null;
    }
    const pitch = voicing.hz * rpm * PITCH[vehicle];
    // The low loop carries the bottom of each gear and hands over to the high one as the revs climb
    const climb = clamp((through - 0.2) / 0.7, 0, 1);
    this.loops.forEach(({ source, gain, hz }, index) => {
      source.playbackRate.setTargetAtTime(pitch / hz, now, 0.07);
      gain.gain.setTargetAtTime(index === 0 ? 1 - 0.6 * climb : 0.25 + 0.55 * climb, now, 0.1);
    });
    this.filter.frequency.setTargetAtTime(voicing.cutoff * (0.75 + 0.25 * through + 0.3 * this.revs) * (eased ? 0.65 : 1), now, 0.08);
    const volume = voicing.volume * (1 - 0.3 * settled) * (eased ? 0.55 : 1) * (1 + 0.3 * this.revs);
    this.output.gain.setTargetAtTime(enabled ? volume : 0, now, 0.05);
  }
}
