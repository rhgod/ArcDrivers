const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const VOICE_PROFILES = {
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

// Catchy light night-drive synthwave / lo-fi progression: Am - F - C - G (112 BPM)
const BASS_SEQ = [110, 110, 87.31, 87.31, 130.81, 130.81, 98, 98];
const ARP_CHORDS = [
  [220, 261.63, 329.63, 392.0], // Am7
  [174.61, 220, 261.63, 329.63], // Fmaj7
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [196.0, 246.94, 293.66, 392.0], // G6
];
const ARP_PATTERN = [0, 2, 1, 3, 2, 1, 0, 2];

/** Procedural Web Audio engine: vehicle-tuned engine, SFX, Animalese voices, police siren & light addictive music. */
export class AudioManager {
  constructor() {
    this.context = null;
    this.master = null;
    this.musicGain = null;
    this.engineGain = null;
    this.enabled = true;
    this.engineOscillators = [];
    this.noiseBuffer = null;
    this.voiceType = 'car'; // 'bike' | 'car' | 'tank'
    this.musicTimer = null;
    this.musicStep = 0;
    this.duckUntil = 0;
    this.sirenActive = false;
    this.sirenPhase = 0;
    this.sirenOsc = null;
    this.sirenGain = null;
  }

  async start() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.context ??= new AudioContextClass();
    if (this.context.state === 'suspended') await this.context.resume();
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

    // Engine bus
    this.engineGain = this.context.createGain();
    this.engineGain.gain.value = 0.0001;
    for (const [type, frequency, volume] of [['sawtooth', 42, 0.22], ['triangle', 84, 0.16], ['sine', 126, 0.07]]) {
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
    filter.connect(this.master);
    this.filter = filter;

    // Dedicated music bus (subtle & addictive, ducks slightly when characters talk!)
    this.musicGain = this.context.createGain();
    this.musicGain.gain.value = 0.22;
    const musicFilter = this.context.createBiquadFilter();
    musicFilter.type = 'lowpass';
    musicFilter.frequency.value = 2200;
    this.musicGain.connect(musicFilter).connect(this.master);

    // Police siren oscillators (muted until 2nd crash)
    this.sirenGain = this.context.createGain();
    this.sirenGain.gain.value = 0.0001;
    this.sirenOsc = this.context.createOscillator();
    this.sirenOsc.type = 'triangle';
    this.sirenOsc.frequency.value = 660;
    const sirenFilter = this.context.createBiquadFilter();
    sirenFilter.type = 'lowpass';
    sirenFilter.frequency.value = 1400;
    this.sirenOsc.connect(sirenFilter).connect(this.sirenGain).connect(this.master);
    this.sirenOsc.start();

    this.startMusicLoop();
  }

  startMusicLoop() {
    if (this.musicTimer || !this.context) return;
    // 112 BPM eighth-note step = ~268 ms
    this.musicTimer = setInterval(() => this.playMusicStep(), 268);
  }

  playMusicStep() {
    if (!this.context || !this.enabled || !this.musicGain || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const step = this.musicStep++;
    const barIdx = Math.floor(step / 8) % 4;
    const beatInBar = step % 8;

    // Smooth ducking when characters speak in Animalese / cinematics
    const duckTarget = now < this.duckUntil ? 0.11 : 0.24;
    this.musicGain.gain.setTargetAtTime(duckTarget, now, 0.08);

    // 1) Soft warm lo-fi kick on beats 0 and 4
    if (beatInBar === 0 || beatInBar === 4) {
      const kick = this.context.createOscillator();
      const kg = this.context.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(118, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.12);
      kg.gain.setValueAtTime(0.34, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      kick.connect(kg).connect(this.musicGain);
      kick.start(now);
      kick.stop(now + 0.2);
    }

    // 2) Crisp gentle closed hi-hat on off-beats
    if (beatInBar % 2 === 1 && this.noiseBuffer) {
      const hat = this.context.createBufferSource();
      hat.buffer = this.noiseBuffer;
      const hf = this.context.createBiquadFilter();
      hf.type = 'highpass';
      hf.frequency.value = 5200;
      const hg = this.context.createGain();
      hg.gain.setValueAtTime(0.045, now);
      hg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      hat.connect(hf).connect(hg).connect(this.musicGain);
      hat.start(now);
      hat.stop(now + 0.065);
    }

    // 3) Pulsing warm synthwave bassline
    const bassFreq = BASS_SEQ[barIdx * 2 + (beatInBar >= 4 ? 1 : 0)];
    if (beatInBar % 2 === 0) {
      const bass = this.context.createOscillator();
      const bf = this.context.createBiquadFilter();
      const bg = this.context.createGain();
      bass.type = 'triangle';
      bass.frequency.setValueAtTime(bassFreq, now);
      bf.type = 'lowpass';
      bf.frequency.value = 340;
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(0.22, now + 0.02);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      bass.connect(bf).connect(bg).connect(this.musicGain);
      bass.start(now);
      bass.stop(now + 0.45);
    }

    // 4) Addictive dreamy night-drive arpeggio melody
    const chord = ARP_CHORDS[barIdx];
    const arpFreq = chord[ARP_PATTERN[beatInBar]];
    const arp = this.context.createOscillator();
    const ag = this.context.createGain();
    arp.type = 'sine';
    arp.frequency.setValueAtTime(arpFreq * (beatInBar === 6 ? 2 : 1), now);
    ag.gain.setValueAtTime(0.001, now);
    ag.gain.linearRampToValueAtTime(0.09, now + 0.015);
    ag.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    arp.connect(ag).connect(this.musicGain);
    arp.start(now);
    arp.stop(now + 0.26);

    // 5) Soft Rhodes pad chord on downbeat of each bar
    if (beatInBar === 0) {
      chord.slice(0, 3).forEach((freq) => {
        const pad = this.context.createOscillator();
        const pg = this.context.createGain();
        pad.type = 'sine';
        pad.frequency.setValueAtTime(freq, now);
        pg.gain.setValueAtTime(0.001, now);
        pg.gain.linearRampToValueAtTime(0.032, now + 0.22);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
        pad.connect(pg).connect(this.musicGain);
        pad.start(now);
        pad.stop(now + 1.9);
      });
    }
  }

  setVehicleType(type = 'car') {
    this.voiceType = type; // 'bike' | 'car' | 'tank'
  }

  setPoliceSiren(active) {
    this.sirenActive = active;
    if (!active && this.sirenGain && this.context) {
      this.sirenGain.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.08);
    }
  }

  update(speed, dt) {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    const normalized = clamp((speed - 70) / 140, 0, 1);

    const baseHz = this.voiceType === 'bike' ? 62 : (this.voiceType === 'tank' ? 28 : 38);
    const spanHz = this.voiceType === 'bike' ? 112 : (this.voiceType === 'tank' ? 38 : 66);
    const frequency = baseHz + normalized * spanHz;

    this.engineOscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(frequency * (index + 1), now, 0.08);
    });
    const engineVol = this.voiceType === 'tank' ? 0.16 : 0.095 + normalized * 0.11;
    this.engineGain.gain.setTargetAtTime(this.enabled ? engineVol : 0, now, 0.12);
    this.filter.frequency.setTargetAtTime(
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

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(enabled ? 0.28 : 0, this.context.currentTime, 0.06);
    }
  }

  blip({ frequency = 420, duration = 0.12, type = 'sine', volume = 0.12, slide = 0 } = {}) {
    if (!this.context || !this.enabled) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  noiseBurst({ duration = 0.4, filterType = 'bandpass', frequency = 900, q = 2.5, volume = 0.12, endFreq = null } = {}) {
    if (!this.context || !this.enabled || !this.noiseBuffer) return;
    const now = this.context.currentTime;
    const src = this.context.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, now);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    filter.Q.value = q;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  laneChange(direction) {
    this.blip({ frequency: 280, slide: direction * 340, duration: 0.15, type: 'triangle', volume: 0.09 });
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

  tankBlast() {
    this.blip({ frequency: 110, slide: -78, duration: 0.78, type: 'sawtooth', volume: 0.22 });
    this.blip({ frequency: 64, slide: -38, duration: 0.88, type: 'sine', volume: 0.26 });
    this.blip({ frequency: 760, slide: -610, duration: 0.26, type: 'triangle', volume: 0.1 });
    this.noiseBurst({ duration: 0.82, filterType: 'lowpass', frequency: 1600, endFreq: 140, q: 0.9, volume: 0.2 });
  }

  nearMiss() {
    this.blip({ frequency: 570, slide: 360, duration: 0.2, type: 'sine', volume: 0.085 });
  }

  speakAnimalese(text, voice = 'random') {
    if (/[aeıioöuü]/i.test(String(text))) this.animalese(text, voice);
  }

  animalese(text, voice = 'random') {
    if (!this.context || !this.enabled) return;
    const normalized = String(voice || 'random')
      .toLocaleLowerCase('tr-TR')
      .replace('ö', 'o')
      .replace('ü', 'u');
    const chosenKey = normalized === 'random'
      ? (Math.random() > 0.5 ? 'male' : 'female')
      : (VOICE_PROFILES[normalized] ? normalized : 'male');
    const profile = VOICE_PROFILES[chosenKey];

    const vowels = [...String(text).toLocaleLowerCase('tr-TR')].filter((char) => 'aeıioöuü'.includes(char));
    const notes = vowels.length ? vowels.slice(0, 14) : ['a', 'ı', 'e', 'o'];
    const vowelScale = 'aeıioöuü';
    const baseTime = this.context.currentTime + 0.01;
    this.duckUntil = baseTime + notes.length * profile.step + 0.3;

    notes.forEach((vowel, index) => {
      const time = baseTime + index * profile.step;
      const oscillator = this.context.createOscillator();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();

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
      filter.frequency.setValueAtTime(profile.filterHz, time);
      filter.Q.value = profile.melodic ? 1.0 : 0.7;

      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(profile.volume, time + profile.attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + profile.noteDuration);

      oscillator.connect(filter).connect(gain).connect(this.master);
      oscillator.start(time);
      oscillator.stop(time + profile.noteDuration + 0.02);
    });
  }
}
