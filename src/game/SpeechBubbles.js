import * as THREE from 'three';

const MAX_TRAFFIC_BUBBLES = 3;
const TYPEWRITER_INTERVAL = 28;
const FADE_DURATION = 200;
const TRAFFIC_EDGE_LINGER = 3500;
const VOWELS = /[aeıioöuü]/i;

export class SpeechBubbles {
  constructor(layer, camera, { speakAnimalese } = {}) {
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

  show(object, name, text, duration = 3200, options = {}) {
    const role = options.role ?? 'traffic';
    const variant = options.variant ?? 'normal';
    if (variant === 'cinematic') {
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
      nextCharAt: now + 280,
      expires: now + duration,
      removeAt: 0,
      offsetY: 2.75,
      role,
      variant,
      voice: options.voice,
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

  update(now = performance.now()) {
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
      const x = (this.projected.x * 0.5 + 0.5) * this.w;
      const y = (-this.projected.y * 0.5 + 0.5) * this.h;
      const halfWidth = entry.element.offsetWidth / 2;
      const height = entry.element.offsetHeight;
      const outside = !Number.isFinite(x)
        || !Number.isFinite(y)
        || this.projected.z > 1
        || this.projected.z < -1
        || Math.abs(this.projected.x) > 1
        || Math.abs(this.projected.y) > 1
        || x < halfWidth + 4
        || x > this.w - halfWidth - 4
        || y < height + 4
        || y > this.h - 4;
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

  pinAtEdge(entry, now, x, y) {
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

  renderPinned(entry, now) {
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

  updateTypewriter(entry, now) {
    if (entry.visibleChars >= entry.chars.length || now < entry.nextCharAt) return;
    const previousLength = entry.visibleChars;
    const steps = Math.min(entry.chars.length - entry.visibleChars, Math.floor((now - entry.nextCharAt) / TYPEWRITER_INTERVAL) + 1);
    entry.visibleChars += steps;
    entry.nextCharAt += steps * TYPEWRITER_INTERVAL;
    entry.line.textContent = entry.chars.slice(0, entry.visibleChars).join('');

    if (entry.voice) {
      for (let index = previousLength; index < entry.visibleChars; index += 2) {
        const chunk = entry.chars.slice(index, Math.min(index + 2, entry.visibleChars)).join('');
        if (VOWELS.test(chunk)) this.speakAnimalese?.(chunk, entry.voice);
      }
    }
  }

  setHidden(entry, hidden) {
    entry.element.classList.toggle('is-hidden', hidden);
  }

  fadeOut(entry, now = performance.now()) {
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

  remove(entry) {
    entry.element.remove();
    this.entries.delete(entry);
  }

  clear() {
    for (const entry of this.entries) entry.element.remove();
    this.entries.clear();
  }
}
