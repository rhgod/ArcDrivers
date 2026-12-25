/**
 * The driver's engine, generated while it plays. There are three characters to choose between while the sound is
 * being tested: exhaust pulses, an electric whine, and wind with only a short growl when something happens.
 */

export const ENGINE_STYLES = ['rumble', 'electric', 'wind'] as const;
export type EngineStyle = (typeof ENGINE_STYLES)[number];
export type VehicleType = 'bike' | 'car' | 'tank';

/** Road speed at which each simulated gear starts, in km/h. */
const GEARS = [0, 150, 190, 235, 285, 340, 400, 470, 560];
/** Firing rate of the recorded-in-code loop at a playback rate of 1, in Hz. */
const LOOP_FIRING_HZ = 36;
const PITCH = { car: 1, bike: 1.5, tank: 0.62 };

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** A few seconds of exhaust pulses, no two alike, so the loop does not turn into one flat tone. */
function exhaustLoop(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, rate * 3, rate);
  const data = buffer.getChannelData(0);
  const pulses = LOOP_FIRING_HZ * 3;
  // Uneven strokes are what make it lope like an engine
  const strokes = [1, 0.55, 0.8, 0.45];
  for (let pulse = 0; pulse < pulses; pulse++) {
    const start = Math.floor(((pulse + (Math.random() - 0.5) * 0.09) / LOOP_FIRING_HZ) * rate);
    const strength = strokes[pulse % strokes.length] * (0.82 + Math.random() * 0.36);
    const body = 88 + Math.random() * 14;
    for (let i = 0; i < rate * 0.07; i++) {
      const t = i / rate;
      const value = Math.exp(-t / 0.014) * (Math.sin(2 * Math.PI * body * t) + 0.45 * Math.sin(2 * Math.PI * body * 2.3 * t))
        + Math.exp(-t / 0.004) * (Math.random() * 2 - 1) * 0.5;
      // Pulses near the end carry over to the start, so the loop has no seam
      data[(start + i + data.length) % data.length] += value * strength * Math.min(1, i / 40) * 0.45;
    }
  }
  return buffer;
}

export class Engine {
  style: EngineStyle = 'rumble';
  private context: BaseAudioContext;
  private exhaust: AudioBufferSourceNode;
  private exhaustGain: GainNode;
  private exhaustFilter: BiquadFilterNode;
  private whine: { oscillator: OscillatorNode; ratio: number }[] = [];
  private whineGain: GainNode;
  private roadFilter: BiquadFilterNode;
  private roadGain: GainNode;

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
  /** In the wind character, how much of the growl is still sounding, from 1 to 0. */
  private growl = 0;
  private clock = 0;

  constructor(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.context = context;

    this.exhaust = context.createBufferSource();
    this.exhaust.buffer = exhaustLoop(context);
    this.exhaust.loop = true;
    this.exhaustFilter = context.createBiquadFilter();
    this.exhaustFilter.type = 'lowpass';
    this.exhaustFilter.frequency.value = 900;
    this.exhaustGain = context.createGain();
    this.exhaustGain.gain.value = 0;
    this.exhaust.connect(this.exhaustFilter).connect(this.exhaustGain).connect(output);
    this.exhaust.start();

    // A soft fifth and octave over the root, slightly out of tune so it shimmers
    this.whineGain = context.createGain();
    this.whineGain.gain.value = 0;
    this.whineGain.connect(output);
    for (const [ratio, volume, type] of [[1, 0.6, 'sine'], [1.503, 0.3, 'sine'], [2.01, 0.14, 'triangle']] as const) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = 220 * ratio;
      gain.gain.value = volume;
      oscillator.connect(gain).connect(this.whineGain);
      oscillator.start();
      this.whine.push({ oscillator, ratio });
    }

    // Tyres and wind
    const road = context.createBufferSource();
    road.buffer = noise;
    road.loop = true;
    this.roadFilter = context.createBiquadFilter();
    this.roadFilter.type = 'bandpass';
    this.roadFilter.frequency.value = 750;
    this.roadFilter.Q.value = 0.5;
    this.roadGain = context.createGain();
    this.roadGain.gain.value = 0;
    road.connect(this.roadFilter).connect(this.roadGain).connect(output);
    road.start();
  }

  rev(): void {
    this.revs = 1;
    this.growl = 1;
    this.cruise = 0;
  }

  /** Silences the engine at once and forgets the last run. */
  stop(): void {
    const now = this.context.currentTime;
    for (const { gain } of [this.exhaustGain, this.whineGain, this.roadGain]) {
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(0, now);
    }
    this.gear = 0;
    this.shiftTime = this.revs = this.cruise = this.liftTime = this.growl = 0;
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
    this.growl *= Math.exp(-step * 2.2);

    let gear = 0;
    while (gear < GEARS.length - 2 && speed >= GEARS[gear + 1]) gear++;
    if (gear !== this.gear) {
      if (gear > this.gear && !tank) {
        this.shiftTime = 0.16;
        this.growl = 1;
      }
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
    const fast = clamp((speed - 90) / 300, 0, 1);
    const settled = clamp((this.cruise - 1.5) / 3, 0, 1);
    const eased = this.shiftTime > 0 || this.liftTime > 0;
    let rpm = 0.66 + 0.34 * through;
    if (this.shiftTime > 0) rpm *= 0.8;
    if (this.liftTime > 0) rpm *= 0.84;
    rpm *= 1 + 0.14 * this.revs + 0.012 * Math.sin(this.clock * 5.3) + 0.01 * Math.sin(this.clock * 2.1);

    let exhaust = 0;
    let whine = 0;
    let road = 0.012 + 0.028 * fast;
    let roadTone = 750;
    if (this.style === 'rumble') {
      exhaust = 0.055 * (1 - 0.35 * settled) * (eased ? 0.55 : 1) * (1 + 0.35 * this.revs);
    } else if (this.style === 'electric') {
      // Follows the speed smoothly: no gears and no lifts, only the lane-change swell
      whine = (tank ? 0.032 : 0.014) * (1 - 0.4 * settled) * (1 + 0.8 * this.revs);
    } else {
      exhaust = 0.07 * this.growl + (tank ? 0.03 : 0);
      road = 0.033 + 0.05 * fast + 0.008 * Math.sin(this.clock * 0.9);
      roadTone = 500 + 700 * fast + 200 * Math.sin(this.clock * 0.57);
    }
    if (!enabled) exhaust = whine = road = 0;

    this.exhaust.playbackRate.setTargetAtTime(((68 * rpm) / LOOP_FIRING_HZ) * PITCH[vehicle], now, 0.07);
    this.exhaustFilter.frequency.setTargetAtTime((700 + through * 600 + this.revs * 700) * (eased ? 0.65 : 1), now, 0.08);
    this.exhaustGain.gain.setTargetAtTime(exhaust, now, 0.05);
    const root = (170 + 330 * fast) * PITCH[vehicle] * (1 + 0.06 * this.revs);
    for (const { oscillator, ratio } of this.whine) oscillator.frequency.setTargetAtTime(root * ratio, now, 0.15);
    this.whineGain.gain.setTargetAtTime(whine, now, 0.1);
    this.roadFilter.frequency.setTargetAtTime(roadTone, now, 0.2);
    this.roadGain.gain.setTargetAtTime(road, now, 0.2);
  }
}
