import { SCORING } from './Scoring.ts';
import { viewport } from './Viewport.ts';

/** What a traffic driver feels when the player squeezes past. */
export type Mood = 'angry' | 'scared' | 'surprised';

const INK = '#0a0a0c';
const PAPER = '#f6f4ee';

// Flat cut-paper faces on a torn burst, like the rest of the poster look: hard corners, ink outlines, one loud colour
const FACES: Record<Mood, { burst: string; color: string; features: string }> = {
  angry: {
    burst: '50,2 62,17 84,9 82,31 99,42 85,55 95,78 71,77 63,97 48,83 27,95 25,73 3,69 15,51 2,31 22,28 21,7 39,18',
    color: '#d90429',
    features: `<path fill="${INK}" d="M20 30 47 42 45 50 18 39ZM80 30 53 42 55 50 82 39ZM29 46 43 51 40 59 29 57ZM71 46 57 51 60 59 71 57Z"/>
      <path fill="${PAPER}" stroke="${INK}" stroke-width="4" d="M29 76 36 64H64L71 76 62 73 56 79 50 72 44 79 38 73Z"/>`,
  },
  scared: {
    burst: '50,4 59,14 71,6 75,19 90,17 87,32 98,42 88,52 97,66 83,70 85,87 69,83 60,97 50,85 39,96 32,82 16,88 17,71 3,66 13,53 2,40 14,32 9,17 25,19 29,5 41,15',
    color: '#1f66ff',
    features: `<path fill="${PAPER}" stroke="${INK}" stroke-width="4" d="M22 31 36 26 47 35 45 52 30 55 21 45ZM78 31 64 26 53 35 55 52 70 55 79 45Z"/>
      <path fill="${INK}" d="M32 38H38V45H32ZM62 38H68V45H62Z"/>
      <path fill="${INK}" d="M33 64 44 60 50 66 57 60 68 65 65 80 55 76 49 83 42 76 34 79Z"/>`,
  },
  surprised: {
    burst: '48,3 66,11 87,8 89,29 98,48 90,66 92,89 70,88 52,98 33,90 9,92 11,70 2,52 10,33 8,11 30,12',
    color: PAPER,
    features: `<path fill="${INK}" d="M21 27 41 18 44 25 24 34ZM79 27 59 18 56 25 76 34ZM30 38 40 40 39 52 29 50ZM70 38 60 40 61 52 71 50ZM40 62 60 60 66 74 57 86 42 85 34 73Z"/>`,
  },
};

export function drawMood(mood: Mood): string {
  const { burst, color, features } = FACES[mood];
  return `<svg viewBox="-6 -6 112 112" aria-hidden="true">
    <polygon points="${burst}" fill="${INK}" stroke="${INK}" stroke-width="11"/>
    <polygon points="${burst}" fill="${color}" stroke="${PAPER}" stroke-width="3.5"/>
    ${features}
  </svg>`;
}

const parsed = new Map<Mood, Element>();

/** A copy of the drawing, parsed once: reading the markup again on every near miss costs part of a frame. */
function moodFace(mood: Mood): Node {
  let face = parsed.get(mood);
  if (!face) {
    const holder = document.createElement('div');
    holder.innerHTML = drawMood(mood); // Our own markup, nothing from players
    parsed.set(mood, face = holder.firstElementChild!);
  }
  return face.cloneNode(true);
}

// Chance of each on a near miss; the rest of the time the driver keeps a straight face
const CHANCES: [Mood, number][] = [['surprised', 0.3], ['scared', 0.2], ['angry', 0.1]];
const LEAVE_MS = 240;
const FLY_MS = 280;
// What a sticker is worth when its combo is banked: the rarer the face, the more (100, 150, 300)
const points = (mood: Mood): number => Math.round(SCORING.moodRarity / CHANCES.find(([name]) => name === mood)![1]);

export function rollMood(roll = Math.random()): Mood | null {
  for (const [mood, chance] of CHANCES) {
    if (roll < chance) return mood;
    roll -= chance;
  }
  return null;
}

type Point = { x: number; y: number };

/** Sizes and places the flight needs from the page, read once per window size: each read lays the whole page out. */
type Measured = { size: string; unit: number; face: number; slot: Point };

/** Faces stuck onto the combo counter, one sticker per mood with how many the running combo has collected. */
export class MoodStickers {
  readonly layerEl = document.querySelector<HTMLElement>('#near-miss')!;
  readonly listEl = document.querySelector<HTMLElement>('#combo-moods')!;
  readonly counts = new Map<Mood, number>();
  private measured: Measured | null = null;

  /** The face pops up over the car just passed, on its outer side, and flies to its sticker by way of `target`, the points. */
  add(mood: Mood, car: Point, side: number, target: Element): void {
    const count = (this.counts.get(mood) ?? 0) + 1;
    this.counts.set(mood, count);
    let sticker = this.listEl.querySelector<HTMLElement>(`.${mood}`);
    if (!sticker) {
      sticker = document.createElement('div'); // Not a span: the combo styles those
      sticker.className = `mood-sticker ${mood}`;
      sticker.append(moodFace(mood), document.createElement('b'));
      this.listEl.append(sticker);
    }
    const landed = sticker;
    const land = (): void => {
      landed.querySelector('b')!.textContent = `×${this.counts.get(mood) ?? count}`;
      landed.classList.add('stuck');
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return land();

    const face = document.createElement('div');
    face.className = 'near-face';
    face.append(moodFace(mood));
    this.layerEl.append(face);
    const { width, unit, face: faceWidth, slot: end } = this.measure(face, target);
    const half = faceWidth / 2 + 26 * unit;
    const rest = { x: Math.min(width - half, Math.max(half, car.x + side * 28 * unit)), y: car.y };
    const at = ({ x, y }: Point, scale: number): string => `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${10 - side * 5}deg) scale(${scale})`;
    // Flies up along the edge of the picture, not across the road
    const curve = (t: number): Point => ({
      x: (1 - t) ** 2 * rest.x + 2 * t * (1 - t) * (width + 95 * unit) + t * t * end.x,
      y: (1 - t) ** 2 * rest.y + 2 * t * (1 - t) * (rest.y - 20) + t * t * end.y,
    });
    const total = LEAVE_MS + FLY_MS;
    face.animate([
      { transform: at(car, 0), offset: 0 },
      { transform: at(car, 0.05), offset: 40 / total, easing: 'ease-out' },
      { transform: at(rest, 1.14), offset: 170 / total },
      { transform: at(rest, 1), offset: LEAVE_MS / total, easing: 'ease-in' },
      ...[0.25, 0.5, 0.75].map((t) => ({ transform: at(curve(t), 1 - 0.65 * t), offset: (LEAVE_MS + FLY_MS * Math.sqrt(t)) / total })),
      { transform: at(end, 0.35), offset: 1 },
    ], { duration: total, fill: 'forwards' }).onfinish = () => {
      face.remove();
      land();
      landed.animate([{ scale: 1.5 }, { scale: 1 }], { duration: 220, easing: 'ease-out' });
    };
  }

  private measure(face: HTMLElement, target: Element): Measured & { width: number } {
    const size = `${viewport.width}x${viewport.height}`;
    if (this.measured?.size !== size) {
      const slot = target.getBoundingClientRect();
      this.measured = {
        size,
        unit: parseFloat(getComputedStyle(this.layerEl).fontSize) / 16, // Its size follows the screen in style.css
        face: face.offsetWidth,
        slot: { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 },
      };
    }
    return { ...this.measured, width: viewport.width };
  }

  /** Puts any face still in the air straight onto its sticker. */
  land(): void {
    for (const face of this.layerEl.querySelectorAll('.near-face')) for (const flight of face.getAnimations()) flight.finish();
  }

  /** For a combo that ends well: every sticker turns into its points, and the total is returned. */
  cashIn(): number {
    this.ground();
    let total = 0;
    for (const [mood, count] of this.counts) {
      const sticker = this.listEl.querySelector(`.${mood}`)!;
      sticker.querySelector('b')!.textContent = `+${points(mood) * count}`;
      sticker.classList.add('stuck');
      total += points(mood) * count;
    }
    return total;
  }

  /** Drops the faces still in the air; they must not land after this. */
  ground(): void {
    for (const face of this.layerEl.querySelectorAll('.near-face')) {
      for (const flight of face.getAnimations()) flight.cancel();
      face.remove();
    }
  }

  clear(): void {
    this.ground();
    this.listEl.replaceChildren();
    this.counts.clear();
  }
}
