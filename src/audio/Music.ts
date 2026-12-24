/** The drive music: an original tune, composed here and generated while it plays, so there is no file and no licence to carry. */

export const MUSIC_BPM = 132;
/** One step is a sixteenth note. */
export const STEP_SECONDS = 60 / MUSIC_BPM / 4;

type Chord = { root: number; tones: number[] };
type Note = [step: number, midi: number, length: number];
type Section = {
  chords: Chord[];
  bass: 'syncopated' | 'octaves' | 'held';
  drums: 'full' | 'chorus' | 'build';
  lead: Note[] | null;
  stabs: boolean;
  arp: boolean;
};

const Em: Chord = { root: 40, tones: [64, 67, 71] };
const C: Chord = { root: 36, tones: [64, 67, 72] };
const G: Chord = { root: 43, tones: [62, 67, 71] };
const D: Chord = { root: 38, tones: [62, 66, 69] };
const Am: Chord = { root: 45, tones: [64, 69, 72] };
const Bm: Chord = { root: 35, tones: [62, 66, 71] };

// Melodies are two or four bars long; steps count from the start of the phrase
const HOOK: Note[] = [
  [0, 76, 3], [3, 79, 3], [6, 83, 2], [10, 81, 2], [12, 79, 4],
  [16, 76, 3], [19, 79, 3], [22, 81, 2], [26, 79, 2], [28, 74, 4],
];
const CHORUS: Note[] = [
  [0, 84, 4], [6, 83, 2], [8, 81, 2], [10, 79, 4],
  [16, 86, 4], [22, 84, 2], [24, 83, 2], [26, 81, 4],
  [32, 83, 3], [35, 81, 3], [38, 79, 2], [40, 78, 4], [46, 79, 2],
  [48, 76, 8], [58, 71, 2], [60, 74, 2], [62, 79, 2],
];
const BRIDGE: Note[] = [
  [0, 81, 6], [8, 76, 6], [16, 78, 6], [24, 83, 6],
  [32, 84, 4], [36, 83, 4], [40, 79, 6], [48, 81, 4], [52, 83, 4], [56, 86, 8],
];

const VERSE_CHORDS = [Em, C, G, D];
const CHORUS_CHORDS = [C, D, Bm, Em];
const SECTION_BARS = 8;
// The tune opens with drums and the hook, since most runs are short and every run starts from the top
const SONG: Section[] = [
  { chords: VERSE_CHORDS, bass: 'syncopated', drums: 'full', lead: HOOK, stabs: false, arp: false },
  { chords: CHORUS_CHORDS, bass: 'octaves', drums: 'chorus', lead: CHORUS, stabs: true, arp: false },
  { chords: VERSE_CHORDS, bass: 'syncopated', drums: 'full', lead: null, stabs: true, arp: true },
  { chords: CHORUS_CHORDS, bass: 'octaves', drums: 'chorus', lead: CHORUS, stabs: true, arp: true },
  { chords: [Am, Bm, C, D], bass: 'held', drums: 'build', lead: BRIDGE, stabs: false, arp: true },
  { chords: CHORUS_CHORDS, bass: 'octaves', drums: 'chorus', lead: CHORUS, stabs: true, arp: true },
  { chords: [Em, Em, C, D], bass: 'octaves', drums: 'full', lead: HOOK, stabs: true, arp: false },
  { chords: VERSE_CHORDS, bass: 'syncopated', drums: 'full', lead: null, stabs: false, arp: true },
];
/** Semitones each time round, so the two-minute loop does not come back identical. */
const KEY_SHIFTS = [0, 2, -2];

const SYNCOPATED: (number | null)[] = [0, null, 0, 12, null, 0, null, 0, 0, null, 12, null, 0, null, 7, 10];

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export class Music {
  private context: BaseAudioContext;
  private noise: AudioBuffer;
  private drums: GainNode;
  /** Everything tuned; dips on each kick so the beat pushes through. */
  private tuned: GainNode;
  private echo: GainNode;

  constructor(context: BaseAudioContext, output: AudioNode, noise: AudioBuffer) {
    this.context = context;
    this.noise = noise;
    this.drums = context.createGain();
    this.drums.connect(output);
    this.tuned = context.createGain();
    this.tuned.connect(output);
    this.echo = context.createGain();
    this.echo.gain.value = 0.32;
    const delay = context.createDelay(1);
    delay.delayTime.value = STEP_SECONDS * 3;
    const feedback = context.createGain();
    feedback.gain.value = 0.34;
    this.echo.connect(delay);
    delay.connect(feedback).connect(delay);
    delay.connect(this.tuned);
  }

  /** Schedules one sixteenth. `intensity` runs from 0 to 1 with the speed of the run. */
  play(time: number, step: number, intensity: number): void {
    const bar = Math.floor(step / 16);
    const sectionIndex = Math.floor(bar / SECTION_BARS);
    const section = SONG[sectionIndex % SONG.length];
    const shift = KEY_SHIFTS[Math.floor(sectionIndex / SONG.length) % KEY_SHIFTS.length];
    const barInSection = bar % SECTION_BARS;
    const beat = step % 16;
    const chord = section.chords[barInSection % section.chords.length];
    const fill = barInSection === SECTION_BARS - 1 && beat >= 12;

    // Drums
    if (beat === 0 && barInSection === 0) this.hiss(time, 'highpass', 4500, 0.9, 0.16);
    if (section.drums === 'build') {
      if (beat % 8 === 0) this.kick(time);
      // A snare roll that doubles twice on the way back to the chorus
      const every = barInSection < 4 ? 8 : barInSection < 6 ? 4 : barInSection < 7 ? 2 : 1;
      if (beat % every === every - 1) this.snare(time, 0.1 + barInSection * 0.018);
      if (beat % 2 === 0) this.hiss(time, 'highpass', 7800, 0.035, 0.07);
    } else {
      if (beat % 4 === 0 || (section.drums === 'full' && beat === 10)) this.kick(time);
      if (beat === 4 || beat === 12 || (fill && beat % 2 === 1)) this.snare(time, 0.24);
      if (section.drums === 'chorus' && beat % 4 === 2) this.hiss(time, 'highpass', 6800, 0.14, 0.11);
      else if (beat % 2 === 0) this.hiss(time, 'highpass', 7800, 0.04, beat % 4 === 2 ? 0.12 : 0.07);
      else if (intensity > 0.35) this.hiss(time, 'highpass', 9000, 0.025, 0.03 + intensity * 0.035);
    }

    // Bass
    if (section.bass === 'held') {
      if (beat === 0 || beat === 8) this.tone(time, 'sawtooth', chord.root + shift, STEP_SECONDS * 7, 0.2, 320 + barInSection * 110);
    } else if (section.bass === 'octaves') {
      if (beat % 2 === 0) this.tone(time, 'sawtooth', chord.root + shift + (beat % 4 === 2 ? 12 : 0), STEP_SECONDS * 1.8, 0.2, 520 + intensity * 420);
    } else {
      const offset = SYNCOPATED[beat];
      if (offset !== null) this.tone(time, 'sawtooth', chord.root + shift + offset, STEP_SECONDS * 1.5, 0.2, 480 + intensity * 420);
    }

    // Chords on the off-beats
    if (section.stabs && (beat === 2 || beat === 7 || beat === 10)) {
      for (const tone of chord.tones) {
        this.tone(time, 'sawtooth', tone + shift - 0.08, STEP_SECONDS * 1.6, 0.032, 2600);
        this.tone(time, 'sawtooth', tone + shift + 0.08, STEP_SECONDS * 1.6, 0.032, 2600);
      }
    }
    if (section.arp) {
      const tone = chord.tones[[0, 1, 2, 1][beat % 4]] + (beat >= 8 ? 12 : 0);
      this.tone(time, 'square', tone + shift, STEP_SECONDS * 0.9, 0.028, 1800 + intensity * 2200);
    }

    // Lead
    if (!section.lead) return;
    const last = section.lead[section.lead.length - 1][0];
    const phrase = (last < 32 ? 2 : 4) * 16;
    const at = (barInSection * 16 + beat) % phrase;
    for (const [start, midi, length] of section.lead) {
      if (start !== at) continue;
      const seconds = STEP_SECONDS * length;
      this.tone(time, 'square', midi + shift - 0.06, seconds, 0.055, 3400, true);
      this.tone(time, 'sawtooth', midi + shift + 0.06, seconds, 0.045, 3000, true);
    }
  }

  private tone(time: number, type: OscillatorType, midi: number, seconds: number, volume: number, cutoff: number, echo = false): void {
    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = hz(midi);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, time);
    filter.frequency.exponentialRampToValueAtTime(cutoff * 0.55, time + seconds);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.setTargetAtTime(volume * 0.6, time + 0.02, seconds * 0.4);
    gain.gain.setTargetAtTime(0.0001, time + seconds, 0.025);
    oscillator.connect(filter).connect(gain).connect(this.tuned);
    if (echo) gain.connect(this.echo);
    oscillator.start(time);
    oscillator.stop(time + seconds + 0.18);
  }

  private kick(time: number): void {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.setValueAtTime(160, time);
    oscillator.frequency.exponentialRampToValueAtTime(46, time + 0.11);
    gain.gain.setValueAtTime(0.55, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);
    oscillator.connect(gain).connect(this.drums);
    oscillator.start(time);
    oscillator.stop(time + 0.25);
    this.tuned.gain.setValueAtTime(0.5, time);
    this.tuned.gain.linearRampToValueAtTime(1, time + 0.2);
  }

  private snare(time: number, volume: number): void {
    this.hiss(time, 'bandpass', 1900, 0.16, volume);
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(230, time);
    oscillator.frequency.exponentialRampToValueAtTime(140, time + 0.08);
    gain.gain.setValueAtTime(volume * 0.9, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    oscillator.connect(gain).connect(this.drums);
    oscillator.start(time);
    oscillator.stop(time + 0.11);
  }

  private hiss(time: number, type: BiquadFilterType, frequency: number, seconds: number, volume: number): void {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    const filter = this.context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.7;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + seconds);
    source.connect(filter).connect(gain).connect(this.drums);
    source.start(time, Math.random() * Math.max(0, this.noise.duration - seconds - 0.02));
    source.stop(time + seconds + 0.02);
  }
}
