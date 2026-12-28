import * as THREE from 'three';

const MAX_TRAFFIC_BUBBLES = 3;
const TYPEWRITER_DELAY = 280;
const MEASURE_EVERY_CHARS = 6;
const TYPEWRITER_INTERVAL = 28;
const FADE_DURATION = 200;
const CINEMA_BAR_RATIO = 0.1; // Matches .cinema-bars in style.css
const NEARBY_MARGIN = 34; // Room for the name tag
const TAIL_LENGTH = 27; // The bubble's pointer hangs below its box
const CROWN_HEIGHT = 0.38; // From the neck to the top of the hair
const TRAFFIC_EDGE_LINGER = 3500;
const VOWELS = /[aeıioöuü]/i;
const CHAT_LINES = 2; // Any taller and the chat reaches the player's vehicle
const CHAT_LINGER = 3000; // A message stays in the chat this long after its line is over
const CHAT_FADE = 300; // Matches .chat-line's transition
/** Windows with a shorter side than this get the compact HUD, and chatter leaves the road. */
export const COMPACT_MAX_SIDE = 600;

type BubbleOptions = {
  role?: 'traffic' | 'character' | 'cinematic';
  variant?: 'normal' | 'reaction' | 'cinematic';
  accent?: string;
  voice?: string | null;
  nearby?: boolean;
};

type ChatRow = {
  entry: BubbleEntry;
  name: string;
  element: HTMLDivElement;
  typed: HTMLSpanElement;
  rest: HTMLSpanElement; // Still to be typed: unseen, but it holds the width so a centred line does not slide
  shown: number;
  until: number;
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
  size: { width: number; height: number } | null; // Measured again only after the text or the window changes
  posted: boolean; // Already has its message in the chat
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
  portrait: (name: string) => string | null;
  onRadioOpen?: () => void;
  entries: Set<BubbleEntry>;
  projected: THREE.Vector3;
  worldPosition: THREE.Vector3;
  cameraPosition: THREE.Vector3;
  w: number;
  h: number;

  inShot = false; // Cinematic bars are covering the top and bottom
  // Driving chatter is read in a chat above the speed counter; phones only get its newest line
  readonly chatEl = document.createElement('div');
  rows: ChatRow[] = [];
  onAir: BubbleEntry | null = null;

  constructor(layer: HTMLElement, camera: THREE.Camera, { speakAnimalese, portrait, onRadioOpen }: {
    speakAnimalese?: (text: string, voice: string) => void;
    portrait?: (name: string) => string | null;
    onRadioOpen?: () => void;
  } = {}) {
    this.layer = layer;
    this.camera = camera;
    this.speakAnimalese = speakAnimalese;
    this.portrait = portrait ?? (() => null);
    this.onRadioOpen = onRadioOpen;
    this.entries = new Set();
    this.projected = new THREE.Vector3();
    this.worldPosition = new THREE.Vector3();
    this.cameraPosition = new THREE.Vector3();
    this.chatEl.className = 'chat';
    this.chatEl.hidden = true;
    this.layer.append(this.chatEl);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    window.addEventListener('resize', () => {
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      for (const entry of this.entries) entry.size = null;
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
      size: null,
      posted: false,
    };
    this.entries.add(entry);
    return entry;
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
    for (const row of this.rows) row.until += ms;
  }

  /** Cinematic and menu lines stay in bubbles; everything said while driving goes to the chat. */
  usesRadio(entry: BubbleEntry): boolean {
    return !this.inShot && !entry.nearby;
  }

  update(now = performance.now()): void {
    this.updateRadio(now);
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
      const { width, height } = this.measure(entry);
      const halfWidth = width / 2;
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

  /** One voice at a time: police and soldiers beat the player's own driver. */
  updateRadio(now: number): void {
    const rank = (entry: BubbleEntry): number => entry.variant === 'reaction' ? 1 : 0;
    let next = this.onAir && this.entries.has(this.onAir) && !this.onAir.removing ? this.onAir : null;
    for (const entry of this.entries) {
      if (entry.removing || now >= entry.expires || !this.usesRadio(entry)) continue;
      if (!next || rank(entry) > rank(next)) next = entry;
    }
    if (next && !this.usesRadio(next)) next = null;
    this.onAir = next;
    // Unlike the voice, the chat takes every line, also one said while another is still talking
    for (const entry of this.entries) {
      if (entry.posted || entry.removing || now >= entry.expires || !this.usesRadio(entry)) continue;
      this.post(entry);
      this.onRadioOpen?.();
    }
    // This runs every frame: the page is only written to when something changes, or it is restyled each time
    for (let i = this.rows.length - 1; i >= 0; i--) {
      const row = this.rows[i];
      const leaving = now >= row.until - CHAT_FADE;
      if (leaving !== row.element.classList.contains('is-leaving')) row.element.classList.toggle('is-leaving', leaving);
      if (now >= row.until) {
        row.element.remove();
        this.rows.splice(i, 1);
        continue;
      }
      // A speaker cut short by their next line still leaves a whole message behind
      const shown = row.entry.removing ? row.entry.chars.length : row.entry.visibleChars;
      if (shown === row.shown) continue;
      row.shown = shown;
      row.typed.textContent = row.entry.chars.slice(0, shown).join('');
      row.rest.textContent = row.entry.chars.slice(shown).join('');
    }
    if (this.chatEl.hidden === Boolean(this.rows.length)) this.chatEl.hidden = !this.rows.length;
  }

  /** Adds a message under the earlier ones: who, then what they are typing. */
  post(entry: BubbleEntry): void {
    entry.posted = true;
    const element = document.createElement('div');
    element.className = `chat-line${entry.variant === 'reaction' ? ' reaction' : ''}`;
    element.style.setProperty('--bubble-accent', entry.element.style.getPropertyValue('--bubble-accent') || 'var(--ink)');
    const name = entry.element.querySelector('strong')!.textContent!;
    element.classList.toggle('police', name === 'POLİS');
    // Police, soldiers and fans keep shouting: only their latest shout stays, so it does not push the driver out
    if (entry.variant === 'reaction') {
      for (let i = this.rows.length - 1; i >= 0; i--) {
        if (this.rows[i].name !== name) continue;
        this.rows[i].element.remove();
        this.rows.splice(i, 1);
      }
    }
    const face = this.portrait(name);
    if (face) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = face;
      element.append(img);
    }
    const title = document.createElement('strong');
    title.textContent = name;
    const line = document.createElement('span');
    const typed = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'chat-rest';
    line.append(typed, rest);
    element.append(title, line);
    this.chatEl.append(element);
    this.rows.push({ entry, name, element, typed, rest, shown: -1, until: entry.expires + CHAT_LINGER });
    if (this.rows.length > CHAT_LINES) this.rows.shift()!.element.remove();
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
      const { width, height } = this.measure(entry);
      const minX = width * entry.lastScale / 2 + 4;
      const maxX = Math.max(minX, this.w - minX);
      const minY = height * entry.lastScale + 4;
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
    const { width, height } = this.measure(entry);
    const minX = width * scale / 2 + 4;
    const maxX = Math.max(minX, this.w - minX);
    const minY = height * scale + 4;
    const maxY = Math.max(minY, this.h - 4);
    entry.lastPosition.x = THREE.MathUtils.clamp(entry.lastPosition.x, minX, maxX);
    entry.lastPosition.y = THREE.MathUtils.clamp(entry.lastPosition.y, minY, maxY);
    entry.element.style.opacity = (entry.lastOpacity * fade).toFixed(2);
    entry.element.style.transform = `translate3d(${entry.lastPosition.x.toFixed(1)}px, ${entry.lastPosition.y.toFixed(1)}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
  }

  /** The bubble's box. Asking the page for it every frame lays the whole page out each time. */
  measure(entry: BubbleEntry): { width: number; height: number } {
    if (entry.size) return entry.size;
    const size = { width: entry.element.offsetWidth, height: entry.element.offsetHeight };
    if (size.width) entry.size = size; // Zero means it is not on screen yet
    return size;
  }

  updateTypewriter(entry: BubbleEntry, now: number): void {
    if (entry.visibleChars >= entry.chars.length || now < entry.nextCharAt) return;
    const previousLength = entry.visibleChars;
    const steps = Math.min(entry.chars.length - entry.visibleChars, Math.floor((now - entry.nextCharAt) / TYPEWRITER_INTERVAL) + 1);
    entry.visibleChars += steps;
    entry.nextCharAt += steps * TYPEWRITER_INTERVAL;
    entry.line.textContent = entry.chars.slice(0, entry.visibleChars).join('');
    // The box only steers edge clamping, so it is measured every few letters and once the line is complete
    const measureAgain = entry.visibleChars === entry.chars.length
      || Math.floor(entry.visibleChars / MEASURE_EVERY_CHARS) !== Math.floor(previousLength / MEASURE_EVERY_CHARS);
    if (measureAgain) entry.size = null;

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
    this.onAir = null;
    for (const row of this.rows) row.element.remove();
    this.rows.length = 0;
    this.chatEl.hidden = true;
  }
}
