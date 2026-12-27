/**
 * The driver's engine: two loops cut from a recording of a real car, revved through a gearbox of its own.
 * Recording: "racing car engine sound loops" by domasx2, CC0 (public domain), https://opengameart.org/content/racing-car-engine-sound-loops
 */

import highUrl from './engine-high.wav';
import lowUrl from './engine-low.wav';

export type VehicleType = 'bike' | 'car' | 'tank';

/** Strongest tone of each loop as recorded, in Hz; playback is pitched from these. `seconds` is how long it is stretched to. */
const LOOPS = [{ url: lowUrl, hz: 43.5, seconds: 11 }, { url: highUrl, hz: 70, seconds: 13 }];
/** Engine tone at full revs, in Hz. */
const TOP_HZ = 108;
const VOLUME = 0.008;
const PASS_VOLUME = 0.1;
const PITCH = { car: 1, bike: 1.6, tank: 0.6 };
/**
 * Seconds spent pulling in each gear, shortest first. The revs climb on the clock and not on road speed, which barely
 * moves after the first minute and would leave the engine stuck on one note.
 */
const PULLS = [1.7, 2.4, 3.2, 4.2];

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * The recordings are well under a second long, and played round and round they are heard repeating. This lays short
 * pieces from random places end to end, each shifted to line up with the one before, into a long loop with no rhythm.
 */
function stretch(context: BaseAudioContext, recording: AudioBuffer, seconds: number): AudioBuffer {
  const rate = recording.sampleRate;
  const from = recording.getChannelData(0);
  const fade = Math.floor(rate * 0.045);
  const length = Math.floor(rate * seconds);
  const out = new Float32Array(length + fade);
  const at = (index: number): number => from[index % from.length];
  let written = 0;
  let next = 0;
  while (written < out.length) {
    const grain = Math.floor(rate * (0.16 + Math.random() * 0.22));
    let start = next;
    if (written > 0) {
      const guess = Math.floor(Math.random() * from.length);
      let best = -Infinity;
      for (let offset = 0; offset < rate / 40; offset += 3) {
        let match = 0;
        for (let i = 0; i < fade; i += 6) match += at(guess + offset + i) * at(next + i);
        if (match > best) {
          best = match;
          start = guess + offset;
        }
      }
    }
    const level = 0.88 + Math.random() * 0.24;
    for (let i = 0; i < grain + fade && written + i < out.length; i++) {
      const edge = written > 0 && i < fade ? i / fade : i >= grain ? 1 - (i - grain) / fade : 1;
      out[written + i] += at(start + i) * level * edge;
    }
    written += grain;
    next = start + grain;
  }
  // The tail fades into the head, so the long loop has no seam either
  for (let i = 0; i < fade; i++) out[i] = out[i] * (i / fade) + out[length + i] * (1 - i / fade);
  const buffer = context.createBuffer(1, length, rate);
  buffer.getChannelData(0).set(out.subarray(0, length));
  return buffer;
}

const driveCurve = (amount: number): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(257);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 128 - 1) * amount) / Math.tanh(amount);
  return curve;
};

export class Engine {
  /** Settles when the recording has been loaded; until then, and if that fails, the engine is silent. */
  readonly ready: Promise<void>;
  private context: BaseAudioContext;
  private loops: { source: AudioBufferSourceNode; gain: GainNode; hz: number }[] = [];
  private input: GainNode;
  private filter: BiquadFilterNode;
  private output: GainNode;

  private gear = 0;
  /** Seconds of pulling in this gear. */
  private pull = 0;
  private pullLength = PULLS[0];
  /** Seconds left of the dip after a gear change. */
  private shiftTime = 0;
  /** Seconds left with the foot off the throttle. */
  private liftTime = 0;
  /** A short blip of the throttle, from a lane change or a change down; fades from 1 to 0. */
  private revs = 0;
  /** The revs as they sound, which take a moment to follow the throttle. */
  private rpm = 0.55;
  private clock = 0;

  constructor(context: BaseAudioContext, destination: AudioNode) {
    this.context = context;
    this.input = context.createGain();
    const shaper = context.createWaveShaper();
    shaper.curve = driveCurve(2.5);
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 1800;
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.input.connect(shaper).connect(this.filter).connect(this.output).connect(destination);
    this.ready = this.load().catch((error: unknown) => console.warn('Engine sound could not be loaded', error));
  }

  private async load(): Promise<void> {
    const buffers = await Promise.all(LOOPS.map(async ({ url, seconds }) => {
      const response = await fetch(url);
      return stretch(this.context, await this.context.decodeAudioData(await response.arrayBuffer()), seconds);
    }));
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
  }

  /** Another car going by: the same recording, its tone dropping as it falls behind. `side` is -1 for left, 1 for right. */
  passBy(closeness: number, side: number, output: AudioNode): void {
    const buffer = this.loops[1]?.source.buffer;
    if (!buffer) return;
    const now = this.context.currentTime;
    const peak = now + 0.07;
    const end = now + 0.42;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const pitch = 1.9 + Math.random() * 0.4;
    source.playbackRate.setValueAtTime(pitch, now);
    source.playbackRate.setValueAtTime(pitch, peak - 0.03);
    source.playbackRate.exponentialRampToValueAtTime(pitch * 0.62, peak + 0.13);
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(5200, peak);
    filter.frequency.exponentialRampToValueAtTime(700, end);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(PASS_VOLUME * (0.55 + 0.45 * closeness), peak);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    const pan = this.context.createStereoPanner();
    pan.pan.value = side * 0.55;
    source.connect(filter).connect(gain).connect(pan).connect(output);
    source.start(now, Math.random() * (buffer.duration - 1.5));
    source.stop(end + 0.02);
  }

  /** Silences the engine at once and forgets the last run. */
  stop(): void {
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setValueAtTime(0, now);
    this.gear = 0;
    this.pull = this.shiftTime = this.liftTime = this.revs = 0;
    this.pullLength = PULLS[0];
    this.rpm = 0.55;
  }

  update(speed: number, dt: number, vehicle: VehicleType, enabled: boolean): void {
    const now = this.context.currentTime;
    const step = clamp(dt, 0, 0.1);
    const tank = vehicle === 'tank';
    this.clock += step;
    this.revs *= Math.exp(-step * 3.5);
    this.shiftTime = Math.max(0, this.shiftTime - step);

    if (this.liftTime > 0) {
      this.liftTime -= step;
      // Off the throttle long enough: drop two gears and pull again
      if (this.liftTime <= 0) {
        this.gear = 1;
        this.pull = 0;
        this.revs = 0.8;
      }
    } else if (!tank) {
      this.pull += step;
      if (this.pull >= this.pullLength) {
        if (this.gear < PULLS.length - 1) {
          this.gear++;
          this.pull = 0;
          this.shiftTime = 0.2;
        } else {
          this.liftTime = 0.7 + Math.random() * 0.8;
        }
        this.pullLength = PULLS[this.gear] * (0.8 + Math.random() * 0.4);
      }
    }

    const through = clamp(this.pull / this.pullLength, 0, 1);
    const off = this.shiftTime > 0 || this.liftTime > 0;
    let target = tank ? 0.7 : 0.56 + 0.05 * this.gear + (0.42 - 0.05 * this.gear) * (1 - (1 - through) ** 1.7);
    if (off) target *= this.shiftTime > 0 ? 0.72 : 0.66;
    target *= 1 + 0.16 * this.revs;
    // Falls faster than it climbs, as a change of gear does
    this.rpm += (target - this.rpm) * (1 - Math.exp(-step * (target < this.rpm ? 14 : 9)));
    const flutter = 1 + 0.012 * Math.sin(this.clock * 7.1) + 0.009 * Math.sin(this.clock * 2.3) + (Math.random() - 0.5) * 0.012;

    const fast = clamp((speed - 110) / 350, 0, 1);
    const pitch = TOP_HZ * this.rpm * flutter * (1 + 0.12 * fast) * PITCH[vehicle];
    // The low loop carries the bottom of the revs and hands over to the high one as they climb
    const climb = clamp((this.rpm - 0.6) / 0.35, 0, 1);
    this.loops.forEach(({ source, gain, hz }, index) => {
      source.playbackRate.setTargetAtTime(pitch / hz, now, 0.025);
      gain.gain.setTargetAtTime(index === 0 ? 1 - 0.65 * climb : 0.15 + 0.7 * climb, now, 0.06);
    });
    // Brighter and louder under load, muffled off the throttle: the difference is most of what sounds like a car
    this.filter.frequency.setTargetAtTime(off ? 900 : 1500 + 1500 * through + 600 * this.revs, now, 0.05);
    const volume = VOLUME * (off ? 0.5 : 0.8 + 0.3 * through + 0.3 * this.revs);
    this.output.gain.setTargetAtTime(enabled ? volume : 0, now, 0.04);
  }
}
