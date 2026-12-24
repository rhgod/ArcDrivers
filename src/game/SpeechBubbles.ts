import * as THREE from 'three';
import type { Mood } from './Traffic.ts';

const MAX_TRAFFIC_BUBBLES = 3;
const TYPEWRITER_DELAY = 280;
const TYPEWRITER_INTERVAL = 28;
const FADE_DURATION = 200;
const CINEMA_BAR_RATIO = 0.1; // Matches .cinema-bars in style.css
const NEARBY_MARGIN = 34; // Room for the name tag
const TAIL_LENGTH = 27; // The bubble's pointer hangs below its box
const CROWN_HEIGHT = 0.38; // From the neck to the top of the hair
const TRAFFIC_EDGE_LINGER = 3500;
const MOOD_FACES: Record<Mood, string> = { angry: '😠', scared: '😱', surprised: '😮' };
const VOWELS = /[aeıioöuü]/i;
const RADIO_MAX_SIDE = 600; // Windows with a shorter side than this have no room for bubbles over the road

type BubbleOptions = {
  role?: 'traffic' | 'character' | 'cinematic';
  variant?: 'normal' | 'reaction' | 'cinematic';
  accent?: string;
  voice?: string | null;
  nearby?: boolean;
};

type BubbleEntry = {
  object: THREE.Object3D;
  element: HTMLDivElement;
  line: HTMLSpanElement;
  chars: string[];
  visibleChars: number;
  nextCharAt: number;
  expires: number;
  removeAt: number;
  head: THREE.Object3D | null;
  roof: number; // Lowest height that clears the bodywork
  role: 'traffic' | 'character' | 'cinematic';
  variant: 'normal' | 'reaction' | 'cinematic';
  voice?: string | null;
  nearby: boolean;
  lastPosition: { x: number; y: number } | null;
  lastScale: number;
  lastOpacity: number;
  pinned: boolean;
  lingerUntil: number;
  removing: boolean;
};

/** Seconds until a line has been fully typed out. */
export function getLineDuration(text: string): number {
  return (TYPEWRITER_DELAY + Array.from(text).length * TYPEWRITER_INTERVAL) / 1000;
}

/** Bubbles hang over the speaker's head, or over the roof when the head is inside a car. */
function findAnchor(object: THREE.Object3D): { head: THREE.Object3D | null; roof: number } {
  const driver = object.userData.driver as THREE.Object3D | null | undefined;
  const head = (driver ?? object).userData.headPivot as THREE.Object3D | undefined ?? null;
  const inTheOpen = head && (!driver || driver.userData.pose === 'bike' || driver.userData.tankHatch);
  const roof = inTheOpen ? 0 : new THREE.Box3().setFromObject(object).max.y - object.getWorldPosition(new THREE.Vector3()).y;
  return { head, roof };
}

export class SpeechBubbles {
  layer: HTMLElement;
  camera: THREE.Camera;
  speakAnimalese?: (text: string, voice: string) => void;
  entries: Set<BubbleEntry>;
  projected: THREE.Vector3;
  worldPosition: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  w: number;
  h: number;

  inShot = false; // Cinematic bars are covering the top and bottom
  // On small screens driving chatter is read off a fixed "radio" box, with only a mark over the speaker
  readonly radioEl = document.createElement('div');
  readonly radioNameEl = document.createElement('strong');
  readonly radioTextEl = document.createElement('span');
  readonly markEl = document.createElement('div');
  onAir: BubbleEntry | null = null;
  readonly moods = new Map<THREE.Object3D, { element: HTMLDivElement; lift: number }>();

  constructor(layer: HTMLElement, camera: THREE.Camera, { speakAnimalese }: {
    speakAnimalese?: (text: string, voice: string) => void;
  } = {}) {
    this.layer = layer;
    this.camera = camera;
    this.speakAnimalese = speakAnimalese;
    this.entries = new Set();
    this.projected = new THREE.Vector3();
    this.worldPosition = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3();
    this.radioEl.className = 'radio';
    this.radioEl.append(this.radioNameEl, this.radioTextEl);
    this.markEl.className = 'speech-mark';
    this.markEl.textContent = '…';
    this.radioEl.hidden = this.markEl.hidden = true;
    this.layer.append(this.radioEl, this.markEl);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    window.addEventListener('resize', () => {
      this.w = window.innerWidth;
      this.h = window.innerHeight;
    });
  }

  show(object: THREE.Object3D, name: string, text: string, duration = 3200, options: BubbleOptions = {}): BubbleEntry {
    const role = options.role ?? 'traffic';
    const variant = options.variant ?? 'normal';
    if (variant === 'cinematic' || options.nearby) {
      this.dismissTraffic();
    }

    if (role === 'traffic') {
      const trafficEntries = [...this.entries].filter((entry) => entry.role === 'traffic' && !entry.removing);
      if (trafficEntries.length >= MAX_TRAFFIC_BUBBLES) this.fadeOut(trafficEntries[0]);
    }

    const element = document.createElement('div');
    element.className = `speech-bubble ${variant}`;
    if (options.nearby) element.classList.add('nearby');
    element.classList.add('is-hidden');
    element.style.left = '0px';
    element.style.top = '0px';
    element.style.willChange = 'transform, opacity';
    if (options.accent) element.style.setProperty('--bubble-accent', options.accent);

    const inner = document.createElement('div');
    inner.className = 'speech-bubble-inner';
    const title = document.createElement('strong');
    title.textContent = name;
    const line = document.createElement('span');
    line.className = 'speech-bubble-text';
    inner.append(title, line);
    element.append(inner);
    this.layer.append(element);

    const chars = Array.from(String(text));
    const now = performance.now();
    const entry = {
      object,
      element,
      line,
      chars,
      visibleChars: 0,
      nextCharAt: now + TYPEWRITER_DELAY,
      expires: now + duration,
      removeAt: 0,
      ...findAnchor(object),
      role,
      variant,
      voice: options.voice,
      nearby: options.nearby ?? false,
      lastPosition: null,
      lastScale: 1,
      lastOpacity: 1,
      pinned: false,
      lingerUntil: 0,
      removing: false,
    };
    this.entries.add(entry);
    return entry;
  }

  /** A face pops up over a traffic driver and fades away on its own. */
  react(object: THREE.Object3D, mood: Mood): void {
    this.dropMood(object);
    const element = document.createElement('div');
    element.className = 'mood';
    const face = document.createElement('span');
    face.textContent = MOOD_FACES[mood];
    face.addEventListener('animationend', () => this.dropMood(object, element));
    element.append(face);
    this.layer.append(element);
    this.moods.set(object, { element, lift: findAnchor(object).roof + 0.5 });
    this.placeMoods();
  }

  dropMood(object: THREE.Object3D, only?: HTMLDivElement): void {
    const mood = this.moods.get(object);
    if (!mood || (only && mood.element !== only)) return;
    mood.element.remove();
    this.moods.delete(object);
  }

  placeMoods(): void {
    for (const [object, { element, lift }] of this.moods) {
      object.getWorldPosition(this.worldPosition);
      this.projected.copy(this.worldPosition);
      this.projected.y += lift;
      this.projected.project(this.camera);
      element.hidden = Math.abs(this.projected.x) > 1 || Math.abs(this.projected.y) > 1 || Math.abs(this.projected.z) > 1;
      element.style.left = `${((this.projected.x * 0.5 + 0.5) * this.w).toFixed(1)}px`;
      element.style.top = `${((-this.projected.y * 0.5 + 0.5) * this.h).toFixed(1)}px`;
    }
  }

  /** Clears a speaker's earlier line so two never stack up. */
  dismiss(object: THREE.Object3D): void {
    for (const entry of this.entries) if (entry.object === object && !entry.removing) this.fadeOut(entry);
  }

  /** Keeps a bubble on its speaker when the speaker's model is swapped. */
  retarget(from: THREE.Object3D, to: THREE.Object3D): void {
    for (const entry of this.entries) {
      if (entry.object !== from) continue;
      Object.assign(entry, { object: to }, findAnchor(to));
    }
  }

  /** Pushes every pending deadline back after the game stood still for `ms`. */
  delay(ms: number): void {
    for (const entry of this.entries) {
      entry.nextCharAt += ms;
      entry.expires += ms;
      entry.removeAt += ms;
      entry.lingerUntil += ms;
    }
  }

  /** Cinematic and menu lines stay in bubbles; everything said while driving goes to the radio when space is short. */
  usesRadio(entry: BubbleEntry): boolean {
    return !this.inShot && !entry.nearby && Math.min(this.w, this.h) <= RADIO_MAX_SIDE;
  }

  update(now = performance.now()): void {
    this.updateRadio(now);
    this.placeMoods();
    if (!this.entries.size) return;
    for (const entry of this.entries) {
      if (entry.removing) {
        if (now >= entry.removeAt) this.remove(entry);
      }
      if (!this.entries.has(entry)) continue;

      if (!entry.removing) this.updateTypewriter(entry, now);
      if (this.usesRadio(entry)) {
        this.setHidden(entry, true);
        if (!entry.removing && now >= entry.expires) this.fadeOut(entry, now);
        continue;
      }
      if (entry.pinned) {
        if (!entry.removing && now >= entry.lingerUntil) this.fadeOut(entry, now);
        this.renderPinned(entry, now);
        continue;
      }

      if (!entry.object.parent) {
        if (entry.role === 'traffic' && entry.lastPosition) {
          this.pinAtEdge(entry, now);
          this.renderPinned(entry, now);
        } else {
          if (now >= entry.expires) this.fadeOut(entry, now);
          this.setHidden(entry, true);
        }
        continue;
      }

      entry.object.getWorldPosition(this.worldPosition);
      if (entry.head) entry.head.localToWorld(this.projected.set(0, CROWN_HEIGHT, 0));
      else this.projected.copy(this.worldPosition);
      this.projected.y = Math.max(this.projected.y, this.worldPosition.y + entry.roof);
      this.projected.project(this.camera);
      let x = (this.projected.x * 0.5 + 0.5) * this.w;
      let y = (-this.projected.y * 0.5 + 0.5) * this.h;
      this.camera.getWorldPosition(this.cameraPosition);
      const distance = this.cameraPosition.distanceTo(this.worldPosition);
      const depth = THREE.MathUtils.clamp(1 - (distance - 14) / 88 * 0.45, 0.55, 1);
      y -= TAIL_LENGTH * depth;
      const halfWidth = entry.element.offsetWidth / 2;
      const height = entry.element.offsetHeight;
      const outsideDepth = !Number.isFinite(x)
        || !Number.isFinite(y)
        || this.projected.z > 1
        || this.projected.z < -1;
      const outsideScreen = Math.abs(this.projected.x) > 1
        || Math.abs(this.projected.y) > 1
        || x < halfWidth + 4
        || x > this.w - halfWidth - 4
        || y < height + 4
        || y > this.h - 4;
      if (entry.nearby && !outsideDepth) {
        const horizontalInset = halfWidth + 8;
        const verticalInset = (this.inShot ? this.h * CINEMA_BAR_RATIO : 0) + NEARBY_MARGIN;
        const minY = Math.min(height + verticalInset, this.h - 4);
        const maxY = Math.max(minY, this.h - verticalInset);
        x = THREE.MathUtils.clamp(x, horizontalInset, Math.max(horizontalInset, this.w - horizontalInset));
        y = THREE.MathUtils.clamp(y, minY, maxY);
      }
      const outside = outsideDepth || (!entry.nearby && outsideScreen);
      if (outside) {
        if (entry.role === 'traffic' && entry.lastPosition) {
          this.pinAtEdge(entry, now, x, y);
          this.renderPinned(entry, now);
        } else {
          if (now >= entry.expires) this.fadeOut(entry, now);
          this.setHidden(entry, true);
        }
        continue;
      }

      this.setHidden(entry, false);
      const opacity = THREE.MathUtils.clamp(1 - Math.max(0, distance - 38) / 100 * 0.48, 0.52, 1);
      entry.lastPosition = { x, y };
      entry.lastScale = depth;
      entry.lastOpacity = opacity;
      const fade = entry.removing ? THREE.MathUtils.clamp((entry.removeAt - now) / FADE_DURATION, 0, 1) : 1;
      const scale = depth * (entry.removing ? 0.76 + fade * 0.24 : 1);
      entry.element.style.opacity = (opacity * fade).toFixed(2);
      entry.element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
      if (!entry.removing && now >= entry.expires) this.fadeOut(entry, now);
    }
  }

  /** One line at a time: police and soldiers beat the player's own driver. */
  updateRadio(now: number): void {
    const rank = (entry: BubbleEntry): number => entry.variant === 'reaction' ? 1 : 0;
    let next = this.onAir && this.entries.has(this.onAir) && !this.onAir.removing ? this.onAir : null;
    for (const entry of this.entries) {
      if (entry.removing || now >= entry.expires || !this.usesRadio(entry)) continue;
      if (!next || rank(entry) > rank(next)) next = entry;
    }
    if (next && !this.usesRadio(next)) next = null;
    this.onAir = next;
    this.radioEl.hidden = !next;
    this.markEl.hidden = true;
    if (!next) return;
    this.radioEl.classList.toggle('reaction', next.variant === 'reaction');
    this.radioEl.style.setProperty('--bubble-accent', next.element.style.getPropertyValue('--bubble-accent') || 'var(--ink)');
    this.radioNameEl.textContent = next.element.querySelector('strong')!.textContent;
    this.radioTextEl.textContent = next.chars.slice(0, next.visibleChars).join('');
    this.radioEl.style.top = `${this.radioTop()}px`;
    this.markSpeaker(next);
  }

  /** Under the score and, in a race, the standings; on tall windows also under the power bar. */
  radioTop(): number {
    const tall = this.h > this.w;
    const above = document.querySelectorAll<HTMLElement>(`.hud-score, #race-hud:not([hidden])${tall ? ', #powerup-hud:not(.hidden)' : ''}`);
    return Math.max(0, ...Array.from(above, (element) => element.getBoundingClientRect().bottom)) + 10;
  }

  /** A small "…" over whoever is talking. The player's own driver needs none. */
  markSpeaker(entry: BubbleEntry): void {
    if (entry.role === 'character' || !entry.object.parent) return;
    entry.object.getWorldPosition(this.worldPosition);
    this.projected.copy(this.worldPosition);
    this.projected.y += entry.roof + 0.4;
    this.projected.project(this.camera);
    if (Math.abs(this.projected.x) > 1 || Math.abs(this.projected.y) > 1 || Math.abs(this.projected.z) > 1) return;
    this.markEl.hidden = false;
    this.markEl.style.left = `${((this.projected.x * 0.5 + 0.5) * this.w).toFixed(1)}px`;
    this.markEl.style.top = `${((-this.projected.y * 0.5 + 0.5) * this.h).toFixed(1)}px`;
  }

  pinAtEdge(entry: BubbleEntry, now: number, x = Number.NaN, y = Number.NaN): void {
    if (entry.pinned) return;
    entry.pinned = true;
    if (!entry.removing) {
      entry.lingerUntil = now + TRAFFIC_EDGE_LINGER;
      entry.expires = entry.lingerUntil;
      entry.lastScale = Math.min(1.2, Math.max(entry.lastScale, 0.95) * 1.15);
      entry.lastOpacity = 1;
    }
    if (this.projected.z <= 1 && this.projected.z >= -1 && Number.isFinite(x) && Number.isFinite(y)) {
      const minX = entry.element.offsetWidth * entry.lastScale / 2 + 4;
      const maxX = Math.max(minX, this.w - minX);
      const minY = entry.element.offsetHeight * entry.lastScale + 4;
      const maxY = Math.max(minY, this.h - 4);
      entry.lastPosition = {
        x: THREE.MathUtils.clamp(x, minX, maxX),
        y: THREE.MathUtils.clamp(y, minY, maxY),
      };
    }
  }

  renderPinned(entry: BubbleEntry, now: number): void {
    if (!entry.lastPosition) return;
    this.setHidden(entry, false);
    const fade = entry.removing ? THREE.MathUtils.clamp((entry.removeAt - now) / FADE_DURATION, 0, 1) : 1;
    const scale = entry.lastScale * (entry.removing ? 0.76 + fade * 0.24 : 1);
    const minX = entry.element.offsetWidth * scale / 2 + 4;
    const maxX = Math.max(minX, this.w - minX);
    const minY = entry.element.offsetHeight * scale + 4;
    const maxY = Math.max(minY, this.h - 4);
    entry.lastPosition.x = THREE.MathUtils.clamp(entry.lastPosition.x, minX, maxX);
    entry.lastPosition.y = THREE.MathUtils.clamp(entry.lastPosition.y, minY, maxY);
    entry.element.style.opacity = (entry.lastOpacity * fade).toFixed(2);
    entry.element.style.transform = `translate3d(${entry.lastPosition.x.toFixed(1)}px, ${entry.lastPosition.y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
  }

  updateTypewriter(entry: BubbleEntry, now: number): void {
    if (entry.visibleChars >= entry.chars.length || now < entry.nextCharAt) return;
    const previousLength = entry.visibleChars;
    const steps = Math.min(entry.chars.length - entry.visibleChars, Math.floor((now - entry.nextCharAt) / TYPEWRITER_INTERVAL) + 1);
    entry.visibleChars += steps;
    entry.nextCharAt += steps * TYPEWRITER_INTERVAL;
    entry.line.textContent = entry.chars.slice(0, entry.visibleChars).join('');

    if (entry.voice && (!this.usesRadio(entry) || entry === this.onAir)) {
      const newText = entry.chars.slice(previousLength, entry.visibleChars).join('');
      if (VOWELS.test(newText) || /[\s,.!?;:…]/.test(newText)) {
        this.speakAnimalese?.(newText, entry.voice);
      }
    }
  }

  setHidden(entry: BubbleEntry, hidden: boolean): void {
    entry.element.classList.toggle('is-hidden', hidden);
  }

  fadeOut(entry: BubbleEntry, now = performance.now()): void {
    if (entry.removing) return;
    entry.removing = true;
    entry.removeAt = now + FADE_DURATION;
    entry.element.classList.add('is-leaving');
  }

  dismissTraffic() {
    for (const entry of this.entries) {
      if (entry.role === 'traffic') this.fadeOut(entry);
    }
  }

  remove(entry: BubbleEntry): void {
    entry.element.remove();
    this.entries.delete(entry);
  }

  clear() {
    for (const entry of this.entries) entry.element.remove();
    this.entries.clear();
    for (const { element } of this.moods.values()) element.remove();
    this.moods.clear();
    this.onAir = null;
    this.radioEl.hidden = this.markEl.hidden = true;
  }
}
