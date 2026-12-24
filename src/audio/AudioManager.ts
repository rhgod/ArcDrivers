type AudioCategory = 'music' | 'vehicle' | 'voice';
type MusicThemeName = 'night';
type MusicThemeData = {
  bpm: number;
  bass: number[];
  chords: number[][];
  arp: number[];
  lead: (number | null)[][];
};
type VoiceProfile = {
  type: OscillatorType;
  minHz: number;
  maxHz: number;
  step: number;
  noteDuration: number;
  attack: number;
  volume: number;
  filterHz: number;
  glide: number;
  melodic?: boolean;
};

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const VOICE_PROFILES: Record<string, VoiceProfile> = {
  // Börta: kadın ses profili (~320-400 Hz, yumuşak/rahat ve melodik sine dalga)
  borta: {
    type: 'sine',
    minHz: 320,
    maxHz: 400,
    step: 0.092,
    noteDuration: 0.118,
    attack: 0.022,
    volume: 0.115,
    filterHz: 1180,
    glide: 1.04,
    melodic: true,
  },
  alper: {
    type: 'triangle',
    minHz: 185,
    maxHz: 255,
    step: 0.072,
    noteDuration: 0.082,
    attack: 0.012,
    volume: 0.105,
    filterHz: 980,
    glide: 1.06,
  },
  burak: {
    type: 'sawtooth',
    minHz: 122,
    maxHz: 170,
    step: 0.08,
    noteDuration: 0.088,
    attack: 0.014,
    volume: 0.075,
    filterHz: 650,
    glide: 0.96,
  },
  umut: {
    type: 'triangle',
    minHz: 215,
    maxHz: 295,
    step: 0.068,
    noteDuration: 0.076,
    attack: 0.01,
    volume: 0.105,
    filterHz: 1120,
    glide: 1.08,
  },
  female: {
    type: 'sine',
    minHz: 315,
    maxHz: 415,
    step: 0.082,
    noteDuration: 0.095,
    attack: 0.018,
    volume: 0.095,
    filterHz: 1280,
    glide: 1.05,
    melodic: true,
  },
  male: {
    type: 'sawtooth',
    minHz: 145,
    maxHz: 225,
    step: 0.076,
    noteDuration: 0.08,
    attack: 0.012,
    volume: 0.068,
    filterHz: 720,
    glide: 0.98,
  },
};

const MUSIC_THEMES: Record<string, MusicThemeData> = {
  night: {
    bpm: 112,
    bass: [110, 110, 87.31, 87.31, 130.81, 130.81, 98, 98],
    chords: [
      [220, 261.63, 329.63, 392.0], // Am7
      [174.61, 220, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 392.0], // G6
    ],
    arp: [0, 2, 1, 3, 2, 1, 0, 2],
    lead: [
      [440, null, 523.25, null, 659.25, null, 523.25, 493.88],
      [440, null, 523.25, null, 698.46, null, 523.25, 440],
      [392, null, 493.88, null, 587.33, null, 659.25, 587.33],
      [392, null, 493.88, null, 587.33, null, 493.88, 392],
    ],
  },
};

const MUSIC_LOOKAHEAD = 0.12;
const MUSIC_SCHEDULER_INTERVAL = 25;

/** Procedural Web Audio engine for vehicle sounds, adaptive music, speech, SFX, and police sirens. */
export class AudioManager {
  context: AudioContext | null;
  master: GainNode | null;
  vehicleGain: GainNode | null;
  musicGain: GainNode | null;
  voiceGain: GainNode | null;
  engineGain: GainNode | null;
  enabled: boolean;
  engineOscillators: OscillatorNode[];
  noiseBuffer: AudioBuffer | null;
  voiceType: 'bike' | 'car' | 'tank';
  musicTimer: ReturnType<typeof setInterval> | null;
  musicStep: number;
  nextMusicTime: number;
  musicTheme: MusicThemeName;
  pendingMusicTheme: MusicThemeName | null;
  musicBaseGain: number;
  vehicleBaseGain: number;
  voiceBaseGain: number;
  categoryVolumes: Record<AudioCategory, number>;
  gameplayAudioActive: boolean;
  musicIntensity: number;
  duckUntil: number;
  voiceNextTime: number;
  sirenActive: boolean;
  sirenPhase: number;
  sirenOsc: OscillatorNode | null;
  sirenGain: GainNode | null;
  filter: BiquadFilterNode | null;

  constructor() {
    this.context = null;
    this.master = null;
    this.vehicleGain = null;
    this.musicGain = null;
    this.voiceGain = null;
    this.engineGain = null;
    this.enabled = true;
    this.engineOscillators = [];
    this.noiseBuffer = null;
    this.voiceType = 'car'; // 'bike' | 'car' | 'tank'
    this.musicTimer = null;
    this.musicStep = 0;
    this.nextMusicTime = 0;
    this.musicTheme = 'night';
    this.pendingMusicTheme = null;
    this.musicBaseGain = 0.28;
    this.vehicleBaseGain = 1;
    this.voiceBaseGain = 0.82;
    this.categoryVolumes = { music: 1, vehicle: 1, voice: 1 };
    this.gameplayAudioActive = true;
    this.musicIntensity = 0.18;
    this.duckUntil = 0;
    this.voiceNextTime = 0;
    this.sirenActive = false;
    this.sirenPhase = 0;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.filter = null;
  }

  async start() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.context ??= new AudioContextClass();
    if (this.context.state !== 'running') await this.context.resume();
    if (this.master) {
      this.startMusicLoop();
      return;
    }

    this.master = this.context.createGain();
    this.master.gain.value = this.enabled ? 0.28 : 0;
    this.master.connect(this.context.destination);

    // Prebuild white noise buffer for tire drift, hi-hats & tank explosions
    const length = this.context.sampleRate * 1.2;
    this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    this.vehicleGain = this.context.createGain();
    this.vehicleGain.gain.value = this.vehicleBaseGain * this.categoryVolumes.vehicle ** 2;
    this.vehicleGain.connect(this.master);

    // Engine bus
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0.0001;
    const engineTones: [OscillatorType, number, number][] = [
      ['sawtooth', 42, 0.22],
      ['triangle', 84, 0.16],
      ['sine', 126, 0.07],
    ];
    for (const [type, frequency, volume] of engineTones) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.value = volume;
      oscillator.connect(gain).connect(this.engineGain);
      oscillator.start();
      this.engineOscillators.push(oscillator);
    }
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    this.engineGain.connect(filter);
    filter.connect(this.vehicleGain);
    this.filter = filter;

    // Keep music and speech separate so dialogue can sit clearly in the mix.
    this.musicGain = this.context.createGain();
    this.musicGain.gain.value = this.gameplayAudioActive
      ? this.musicBaseGain * this.categoryVolumes.music ** 2
      : 0;
    const musicFilter = this.context.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 3200;
    this.musicGain.connect(musicFilter).connect(this.master);

    this.voiceGain = this.context.createGain();
    this.voiceGain.gain.value = this.voiceBaseGain * this.categoryVolumes.voice ** 2;
    this.voiceGain.connect(this.master);

    // Police siren oscillators (muted until 2nd crash)
    this.sirenGain = this.context.createGain();
    this.sirenGain.gain.value = 0.0001;
    this.sirenOsc = this.context.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    const sirenFilter = this.context.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1400;
    this.sirenOsc.connect(sirenFilter).connect(this.sirenGain).connect(this.vehicleGain);
    this.sirenOsc.start();

    this.startMusicLoop();
  }

  /** Freezes all sound, including already scheduled notes, while the game is paused or hidden. */
  suspend(): void {
    void this.context?.suspend().catch(() => {});
  }

  resume(): void {
    void this.context?.resume().catch(() => {});
  }

  startMusicLoop(): void {
    if (this.musicTimer || !this.context) return;
    this.nextMusicTime = this.context.currentTime + 0.05;
    this.musicTimer = setInterval(() => this.scheduleMusic(), MUSIC_SCHEDULER_INTERVAL);
  }

  scheduleMusic(): void {
    if (!this.context || !this.musicGain) return;
    if (this.context.state !== 'running') {
      this.nextMusicTime = this.context.currentTime + 0.05;
      return;
    }
    if (!this.gameplayAudioActive) {
      this.nextMusicTime = this.context.currentTime + 0.05;
      return;
    }

    let theme = MUSIC_THEMES[this.musicTheme];
    const stepDuration = 60 / theme.bpm / 2;
    if (this.nextMusicTime < this.context.currentTime - stepDuration) {
      const missedSteps = Math.floor((this.context.currentTime - this.nextMusicTime) / stepDuration);
      this.musicStep += missedSteps;
      this.nextMusicTime += missedSteps * stepDuration;
    }

    while (this.nextMusicTime < this.context.currentTime + MUSIC_LOOKAHEAD) {
      if (this.pendingMusicTheme && this.musicStep % 8 === 0) {
        this.musicTheme = this.pendingMusicTheme;
        this.pendingMusicTheme = null;
        theme = MUSIC_THEMES[this.musicTheme];
      }

      if (this.enabled) this.playMusicStep(this.nextMusicTime, this.musicStep, theme);
      this.nextMusicTime += 60 / theme.bpm / 2;
      this.musicStep++;
    }
  }

  setMusicTheme(theme: MusicThemeName): void {
    if (!Object.hasOwn(MUSIC_THEMES, theme)) {
      throw new RangeError(`Unknown music theme: ${theme}`);
    }
    this.pendingMusicTheme = theme === this.musicTheme ? null : theme;
  }

  setCategoryVolume(category: AudioCategory, value: number): number {
    if (!Object.hasOwn(this.categoryVolumes, category)) {
      throw new RangeError(`Unknown audio category: ${category}`);
    }
    if (!Number.isFinite(value)) {
      throw new TypeError('Audio volume must be a finite number.');
    }

    const volume = clamp(value, 0, 1);
    this.categoryVolumes[category] = volume;
    const gain = volume ** 2;
    const now = this.context?.currentTime ?? 0;
    const targets: Record<AudioCategory, number> = {
      music: this.gameplayAudioActive ? this.musicBaseGain * gain : 0,
      vehicle: this.vehicleBaseGain * gain,
      voice: this.voiceBaseGain * gain,
    };
    const gainNode = {
      music: this.musicGain,
      vehicle: this.vehicleGain,
      voice: this.voiceGain,
    }[category];
    if (gainNode && this.context) {
      if (category === 'music' && this.duckUntil > now) {
        this.duckMusic(this.duckUntil);
      } else {
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setTargetAtTime(targets[category], now, 0.06);
      }
    }
    return volume;
  }

  startGameplayAudio(): void {
    this.gameplayAudioActive = true;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.musicStep = 0;
    this.nextMusicTime = now + 0.05;
    this.duckUntil = 0;
    this.musicGain?.gain.cancelScheduledValues(now);
    this.musicGain?.gain.setTargetAtTime(this.musicBaseGain * this.categoryVolumes.music ** 2, now, 0.12);
    this.engineGain?.gain.cancelScheduledValues(now);
    this.engineGain?.gain.setValueAtTime(0, now);
    this.sirenActive = false;
    this.sirenGain?.gain.setTargetAtTime(0.0001, now, 0.06);
  }

  stopGameplayAudio(): void {
    this.gameplayAudioActive = false;
    if (!this.context) return;
    const now = this.context.currentTime;
    this.musicGain?.gain.cancelScheduledValues(now);
    this.musicGain?.gain.setTargetAtTime(0, now, 0.08);
    this.engineGain?.gain.cancelScheduledValues(now);
    this.engineGain?.gain.setValueAtTime(0, now);
    this.sirenActive = false;
    this.sirenGain?.gain.setTargetAtTime(0.0001, now, 0.06);
  }

  playMusicStep(now: number, step: number, theme: MusicThemeData): void {
    const context = this.context;
    const musicGain = this.musicGain;
    if (!context || !musicGain) return;
    const barIdx = Math.floor(step / 8) % theme.chords.length;
    const beatInBar = step % 8;
    const intensity = this.musicIntensity;

    // 1) Soft warm lo-fi kick on beats 0 and 4
    if (beatInBar === 0 || beatInBar === 4) {
      const kick = context.createOscillator();
      const kg = context.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.12);
      kg.gain.setValueAtTime(0.28 + intensity * 0.08, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      kick.connect(kg).connect(musicGain);
      kick.start(now);
      kick.stop(now + 0.2);
    }

    // 2) Crisp gentle closed hi-hat on off-beats
    if (beatInBar % 2 === 1 && this.noiseBuffer) {
      const hat = context.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hf = context.createBiquadFilter();
      hf.type = 'highpass';
      hf.frequency.value = 5200;
      const hg = context.createGain();
      hg.gain.setValueAtTime(0.025 + intensity * 0.025, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      hat.connect(hf).connect(hg).connect(musicGain);
      hat.start(now);
      hat.stop(now + 0.065);
    }

    // Add a light backbeat as the drive gets faster.
    if (intensity > 0.42 && (beatInBar === 2 || beatInBar === 6) && this.noiseBuffer) {
      const snare = context.createBufferSource();
      snare.buffer = this.noiseBuffer;
      const sf = context.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.value = 2100;
      sf.Q.value = 0.8;
      const sg = context.createGain();
      sg.gain.setValueAtTime(0.025 + intensity * 0.025, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      snare.connect(sf).connect(sg).connect(musicGain);
      snare.start(now);
      snare.stop(now + 0.12);
    }

    // 3) Pulsing warm synthwave bassline
    const bassFreq = theme.bass[barIdx * 2 + (beatInBar >= 4 ? 1 : 0)];
    if (beatInBar % 2 === 0) {
      const bass = context.createOscillator();
      const bf = context.createBiquadFilter();
      const bg = context.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(bassFreq, now);
      bf.type = 'lowpass';
      bf.frequency.value = 280 + intensity * 100;
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(0.16 + intensity * 0.07, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      bass.connect(bf).connect(bg).connect(musicGain);
      bass.start(now);
      bass.stop(now + 0.45);
    }

    // 4) Addictive dreamy night-drive arpeggio melody
    const chord = theme.chords[barIdx];
    const arpFreq = chord[theme.arp[beatInBar]];
    const arp = context.createOscillator();
    const ag = context.createGain();
    arp.type = 'sine';
    arp.frequency.setValueAtTime(arpFreq * (beatInBar === 6 ? 2 : 1), now);
    ag.gain.setValueAtTime(0.001, now);
    ag.gain.linearRampToValueAtTime(0.045 + intensity * 0.035, now + 0.015);
    ag.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    arp.connect(ag).connect(musicGain);
    arp.start(now);
    arp.stop(now + 0.26);

    // 5) A short recurring hook makes the progression easier to remember.
    const leadFreq = theme.lead[barIdx][beatInBar];
    if (leadFreq) {
      const lead = context.createOscillator();
      const lf = context.createBiquadFilter();
      const lg = context.createGain();
      lead.type = 'triangle';
      lead.frequency.setValueAtTime(leadFreq, now);
      lf.type = 'lowpass';
      lf.frequency.value = 2400;
      lg.gain.setValueAtTime(0.001, now);
      lg.gain.linearRampToValueAtTime(0.035 + intensity * 0.025, now + 0.025);
      lg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      lead.connect(lf).connect(lg).connect(musicGain);
      lead.start(now);
      lead.stop(now + 0.21);
    }

    // 6) Soft Rhodes pad chord on downbeat of each bar
    if (beatInBar === 0) {
      chord.slice(0, 3).forEach((freq) => {
        const pad = context.createOscillator();
        const pg = context.createGain();
        pad.type = 'sine';
        pad.frequency.setValueAtTime(freq, now);
        pg.gain.setValueAtTime(0.001, now);
        pg.gain.linearRampToValueAtTime(0.028 + (1 - intensity) * 0.012, now + 0.22);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
        pad.connect(pg).connect(musicGain);
        pad.start(now);
        pad.stop(now + 1.9);
      });
    }
  }

  setVehicleType(type: 'bike' | 'car' | 'tank' = 'car'): void {
    this.voiceType = type; // 'bike' | 'car' | 'tank'
  }

  setPoliceSiren(active: boolean): void {
    this.sirenActive = active;
    if (!active && this.sirenGain && this.context) {
      this.sirenGain.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.08);
    }
  }

  update(speed: number, dt: number): void {
    if (!this.gameplayAudioActive) return;
    const context = this.context;
    const engineGain = this.engineGain;
    const filter = this.filter;
    if (!context || !this.master || !engineGain || !filter) return;
    const now = context.currentTime;
    const normalized = clamp((speed - 70) / 140, 0, 1);
    const targetIntensity = clamp((normalized - 0.08) / 0.78, 0, 1);
    this.musicIntensity += (targetIntensity - this.musicIntensity) * (1 - Math.exp(-Math.max(0, dt) * 1.8));

    const baseHz = this.voiceType === 'bike' ? 62 : (this.voiceType === 'tank' ? 28 : 38);
    const spanHz = this.voiceType === 'bike' ? 112 : (this.voiceType === 'tank' ? 38 : 66);
    const frequency = baseHz + normalized * spanHz;

    this.engineOscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(frequency * (index + 1), now, 0.08);
    });
    const engineVol = this.voiceType === 'tank' ? 0.12 : 0.07 + normalized * 0.08;
    engineGain.gain.setTargetAtTime(this.enabled ? engineVol : 0, now, 0.12);
    filter.frequency.setTargetAtTime(
      (this.voiceType === 'bike' ? 340 : 210) + normalized * 680,
      now,
      0.1,
    );

    // Police two-tone siren wail when chasing
    if (this.sirenActive && this.sirenOsc && this.sirenGain) {
      this.sirenPhase += dt * 2.8;
      const hi = Math.sin(this.sirenPhase * Math.PI) > 0;
      this.sirenOsc.frequency.setTargetAtTime(hi ? 820 : 620, now, 0.055);
      this.sirenGain.gain.setTargetAtTime(this.enabled ? 0.065 : 0.0001, now, 0.08);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(enabled ? 0.28 : 0, this.context.currentTime, 0.06);
    }
  }

  gameOver(): void {
    const context = this.context;
    const vehicleGain = this.vehicleGain;
    if (!context || !this.enabled || !vehicleGain) return;
    const now = context.currentTime;
    const notes = [
      { frequency: 392, start: 0, duration: 0.18 },
      { frequency: 293.66, start: 0.2, duration: 0.2 },
      { frequency: 196, start: 0.44, duration: 0.58 },
    ];

    for (const note of notes) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = now + note.start;
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(note.frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(note.frequency * 0.88, start + note.duration);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.duration);
      oscillator.connect(gain).connect(vehicleGain);
      oscillator.start(start);
      oscillator.stop(start + note.duration + 0.02);
    }
  }

  blip({ frequency = 420, duration = 0.12, type = 'sine', volume = 0.12, slide = 0 }: {
    frequency?: number;
    duration?: number;
    type?: OscillatorType;
    volume?: number;
    slide?: number;
  } = {}): void {
    const context = this.context;
    const vehicleGain = this.vehicleGain;
    if (!context || !this.enabled || !vehicleGain) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(vehicleGain);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  noiseBurst({ duration = 0.4, filterType = 'bandpass', frequency = 900, q = 2.5, volume = 0.12, endFreq = null }: {
    duration?: number;
    filterType?: BiquadFilterType;
    frequency?: number;
    q?: number;
    volume?: number;
    endFreq?: number | null;
  } = {}): void {
    const context = this.context;
    const vehicleGain = this.vehicleGain;
    if (!context || !this.enabled || !this.noiseBuffer || !vehicleGain) return;
    const now = context.currentTime;
    const src = context.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, now);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter).connect(gain).connect(vehicleGain);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  laneChange(direction: number): void {
    this.blip({ frequency: 280, slide: direction * 340, duration: 0.15, type: 'triangle', volume: 0.09 });
  }

  /** The rush of a car going by: louder and higher the closer it was, from 0 to 1. */
  whoosh(closeness: number): void {
    this.noiseBurst({ duration: 0.34, filterType: 'bandpass', frequency: 420, endFreq: 1100 + 1500 * closeness, q: 1.1, volume: 0.04 + 0.14 * closeness });
  }

  drift() {
    this.blip({ frequency: 112, slide: -50, duration: 0.42, type: 'sawtooth', volume: 0.045 });
    this.noiseBurst({ duration: 0.52, filterType: 'bandpass', frequency: 1350, endFreq: 950, q: 4.2, volume: 0.085 });
  }

  crash() {
    this.blip({ frequency: 140, slide: -95, duration: 0.34, type: 'sawtooth', volume: 0.2 });
    this.noiseBurst({ duration: 0.38, filterType: 'lowpass', frequency: 1100, endFreq: 180, q: 1.0, volume: 0.22 });
  }

  wheelie() {
    this.blip({ frequency: 98, slide: 215, duration: 0.52, type: 'sawtooth', volume: 0.085 });
    this.blip({ frequency: 196, slide: 290, duration: 0.4, type: 'triangle', volume: 0.055 });
  }

  smokePuff() {
    this.noiseBurst({ duration: 0.5, filterType: 'lowpass', frequency: 650, endFreq: 240, q: 1.0, volume: 0.075 });
  }

  pickup() {
    this.blip({ frequency: 520, slide: 260, duration: 0.12, type: 'sine', volume: 0.11 });
    setTimeout(() => this.blip({ frequency: 780, slide: 220, duration: 0.16, type: 'triangle', volume: 0.1 }), 65);
  }

  coin() {
    this.blip({ frequency: 1180, slide: 420, duration: 0.09, type: 'triangle', volume: 0.07 });
  }

  tankBlast() {
    this.blip({ frequency: 110, slide: -78, duration: 0.78, type: 'sawtooth', volume: 0.22 });
    this.blip({ frequency: 64, slide: -38, duration: 0.88, type: 'sine', volume: 0.26 });
    this.blip({ frequency: 760, slide: -610, duration: 0.26, type: 'triangle', volume: 0.1 });
    this.noiseBurst({ duration: 0.82, filterType: 'lowpass', frequency: 1600, endFreq: 140, q: 0.9, volume: 0.2 });
  }

  /** Climbs a pentatonic scale, so a growing combo sounds like it is going somewhere. */
  comboStep(step: number) {
    const semitones = [0, 2, 4, 7, 9, 12, 14, 16];
    const frequency = 440 * 2 ** (semitones[Math.min(step, semitones.length) - 1] / 12);
    this.blip({ frequency, slide: 40, duration: 0.16, type: 'triangle', volume: 0.1 });
    this.blip({ frequency: frequency * 1.5, slide: 60, duration: 0.24, type: 'sine', volume: 0.06 });
    if (step >= 5) this.noiseBurst({ duration: 0.3, filterType: 'bandpass', frequency: 700, endFreq: 2400, q: 0.8, volume: 0.05 });
  }

  /** A longer run-up for a bigger combo. */
  comboBank(step: number) {
    const notes = [523, 659, 784, 1047, 1319].slice(0, 2 + Math.ceil(step / 3));
    notes.forEach((frequency, i) => setTimeout(() => this.blip({ frequency, slide: 20, duration: 0.18, type: 'triangle', volume: 0.1 }), i * 70));
  }

  comboBurn() {
    this.blip({ frequency: 420, slide: -330, duration: 0.55, type: 'sawtooth', volume: 0.07 });
  }

  speakAnimalese(text: string, voice = 'random'): void {
    if (/[aeıioöuü]/i.test(String(text)) || /[\s,.!?;:…]/.test(String(text))) {
      this.animalese(text, voice);
    }
  }

  animalese(text: string, voice = 'random'): void {
    const context = this.context;
    const voiceGain = this.voiceGain;
    if (!context || !this.enabled || !voiceGain) return;
    const normalized = String(voice || 'random')
      .toLocaleLowerCase('tr-TR')
      .replace('ö', 'o')
      .replace('ü', 'u');
    const chosenKey = normalized === 'random'
      ? (Math.random() > 0.5 ? 'male' : 'female')
      : (VOICE_PROFILES[normalized] ? normalized : 'male');
    const profile = VOICE_PROFILES[chosenKey];

    const characters = [...String(text).toLocaleLowerCase('tr-TR')];
    const notes = [];
    const now = context.currentTime;
    const baseTime = Math.max(now + 0.01, this.voiceNextTime);
    let offset = 0;
    for (const char of characters) {
      if ('aeıioöuü'.includes(char)) {
        notes.push({ vowel: char, offset });
        offset += profile.step;
      } else if (/\s/.test(char)) {
        offset += profile.step * 0.35;
      } else if (/[,.!?;:…]/.test(char)) {
        offset += profile.step * (/[.!?…]/.test(char) ? 1.4 : 0.6);
      }
      if (notes.length >= 24) break;
    }
    if (!notes.length) {
      if (offset > 0) {
        this.voiceNextTime = baseTime + offset;
        this.duckMusic(this.voiceNextTime + 0.18);
      }
      return;
    }

    const vowelScale = 'aeıioöuü';
    this.voiceNextTime = baseTime + offset;
    this.duckMusic(this.voiceNextTime + 0.18);

    notes.forEach(({ vowel, offset: noteOffset }, index) => {
      const time = baseTime + noteOffset;
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();

      const formant = Math.max(0, vowelScale.indexOf(vowel));
      const t = formant / (vowelScale.length - 1);
      const contour = profile.melodic ? Math.sin(index * 0.72) * 0.14 : (Math.random() - 0.5) * 0.12;
      const rawFreq = profile.minHz + (profile.maxHz - profile.minHz) * clamp(t * 0.8 + 0.1 + contour, 0, 1);
      const startFreq = clamp(rawFreq, profile.minHz, profile.maxHz);
      const endFreq = clamp(startFreq * profile.glide, profile.minHz * 0.96, profile.maxHz * 1.03);

      oscillator.type = profile.type;
      oscillator.frequency.setValueAtTime(startFreq, time);
      oscillator.frequency.linearRampToValueAtTime(endFreq, time + profile.noteDuration * 0.85);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(profile.filterHz * (0.82 + t * 0.36), time);
      filter.Q.value = profile.melodic ? 1.0 : 0.7;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(profile.volume, time + profile.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + profile.noteDuration);

      oscillator.connect(filter).connect(gain).connect(voiceGain);
      oscillator.start(time);
      oscillator.stop(time + profile.noteDuration + 0.02);
    });
  }

  duckMusic(until: number): void {
    if (!this.musicGain || !this.context) return;
    this.duckUntil = Math.max(this.duckUntil, until);
    const now = this.context.currentTime;
    const gain = this.musicGain.gain;
    const target = this.gameplayAudioActive ? this.musicBaseGain * this.categoryVolumes.music ** 2 : 0;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(target * 0.55, now, 0.055);
    gain.setTargetAtTime(target, Math.max(now + 0.12, this.duckUntil), 0.22);
  }
}
