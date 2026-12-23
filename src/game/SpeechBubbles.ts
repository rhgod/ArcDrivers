import * as THREE from 'three';

const MAX_TRAFFIC_BUBBLES = 3;
const TYPEWRITER_DELAY = 280;
const TYPEWRITER_INTERVAL = 28;
const FADE_DURATION = 200;
const CINEMA_BAR_RATIO = 0.1; // Matches .cinema-bars in style.css
const NEARBY_MARGIN = 34; // Room for the name tag
const TRAFFIC_EDGE_LINGER = 3500;
const VOWELS = /[aeıioöuü]/i;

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
  offsetY: number;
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
    } else if (variant === 'reaction') {
      this.dismissNormalTraffic();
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
      offsetY: options.nearby ? 2.1 : 2.75,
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

  /** Keeps a bubble on its speaker when the speaker's model is swapped. */
  retarget(from: THREE.Object3D, to: THREE.Object3D, nearbyOffsetY: number): void {
    for (const entry of this.entries) {
      if (entry.object !== from) continue;
      entry.object = to;
      if (entry.nearby) entry.offsetY = nearbyOffsetY;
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

  update(now = performance.now()): void {
    if (!this.entries.size) return;
    for (const entry of this.entries) {
      if (entry.removing) {
        if (now >= entry.removeAt) this.remove(entry);
      }
      if (!this.entries.has(entry)) continue;

      if (!entry.removing) this.updateTypewriter(entry, now);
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
      this.projected.copy(this.worldPosition);
      this.projected.y += entry.offsetY;
      this.projected.project(this.camera);
      let x = (this.projected.x * 0.5 + 0.5) * this.w;
      let y = (-this.projected.y * 0.5 + 0.5) * this.h;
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
      this.camera.getWorldPosition(this.cameraPosition);
      const distance = this.cameraPosition.distanceTo(this.worldPosition);
      const depth = THREE.MathUtils.clamp(1 - (distance - 14) / 88 * 0.45, 0.55, 1);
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

    if (entry.voice) {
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

  dismissNormalTraffic() {
    for (const entry of this.entries) {
      if (entry.role === 'traffic' && entry.variant === 'normal') this.fadeOut(entry);
    }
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
  }
}
