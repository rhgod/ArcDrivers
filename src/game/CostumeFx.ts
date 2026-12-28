/** What a worn skin does on the road. Looks only, and nothing of it stays over the lanes. */
import * as THREE from 'three';
import { FOODS, createFood } from '../models/SkinModels.ts';
import { mergeStatic } from '../models/MergeStatic.ts';
import type { CharacterId } from './Characters.ts';
import type { Effects } from './Effects.ts';

const THROW_SECONDS: [number, number] = [1.4, 3];
const CLEAN_SECONDS = 7; // Börta is credited for this long without a hit
const FAN_COLORS = [0xffd21f, 0x0a1f5c];
const FAN_SECONDS = 2.6;

type Point = { x: number; y: number };

// Emoji drawn the way the game is: hard edges, flat two-tone faces and a thick ink line
const svg = (body: string): string => `<svg viewBox="0 0 100 100" stroke="#14161a" stroke-width="4" stroke-linejoin="miter">${body}</svg>`;
const HEAD = '<polygon points="30,8 70,8 92,30 92,70 70,92 30,92 8,70 8,30" fill="#ffc51f"/><polygon points="70,8 92,30 92,70 70,92 58,92 80,66 80,34 58,8" fill="#f29a12" stroke="none"/>';
const EMOJI = {
  // Börta's good citizen: shut eyes, wide grin, thumb up
  happy: svg(`${HEAD}<path d="M24 40l10-9 10 9M54 40l10-9 10 9" fill="none" stroke-width="6"/><polygon points="24,54 76,54 66,76 34,76" fill="#7a1420"/><polygon points="29,57 71,57 68,63 32,63" fill="#fff" stroke="none"/><polygon points="68,96 68,70 76,70 80,54 90,54 88,70 98,70 98,96" fill="#ffd94a"/>`),
  // And the shocked one: eyes out of the head, jaw dropped
  shocked: svg(`${HEAD}<polygon points="10,26 28,14 48,28 44,46 22,46" fill="#fff"/><polygon points="52,28 72,14 90,26 80,46 56,46" fill="#fff"/><path d="M29 29h9v9h-9zM63 29h9v9h-9z" fill="#14161a" stroke="none"/><polygon points="38,54 62,54 70,84 50,94 30,84" fill="#7a1420"/><polygon points="42,80 58,80 50,90" fill="#ff5c6c" stroke="none"/>`),
  // Knocked out: crossed eyes, tongue, stars going round
  dizzy: svg(`${HEAD}<path d="M24 32l16 16M40 32l-16 16M60 32l16 16M76 32l-16 16" fill="none" stroke-width="7"/><polygon points="30,66 70,62 66,76 34,78" fill="#7a1420"/><polygon points="50,72 66,70 64,92 54,92" fill="#ff5c6c"/><polygon points="14,2 18,10 27,11 20,17 22,26 14,21 6,26 8,17 1,11 10,10" fill="#fff" stroke-width="3"/><polygon points="86,0 89,7 97,8 91,13 93,21 86,17 79,21 81,13 75,8 83,7" fill="#fff" stroke-width="3"/>`),
  // Black eye and a plaster
  beaten: svg(`${HEAD}<polygon points="18,30 46,28 48,48 34,56 18,46" fill="#6b3a8c"/><path d="M26 40h14" fill="none" stroke-width="6"/><path d="M60 38h16" fill="none" stroke-width="6"/><polygon points="34,74 44,66 52,74 62,66 70,74 68,80 62,74 52,82 44,74 38,80" fill="#14161a" stroke="none"/><polygon points="58,12 84,30 78,40 52,22" fill="#f4e6d0"/>`),
  // A red glove coming through
  glove: svg('<g transform="translate(50 50) scale(1.3) translate(-44 -52)"><polygon points="30,30 58,22 74,36 74,56 58,66 34,66 24,52" fill="#d5202a"/><polygon points="34,44 52,42 56,54 40,58" fill="#a5141d"/><polygon points="24,52 34,66 22,80 8,66" fill="#f4f1ea"/></g>'),
};
// The card's own pieces: a thick arrow with a shaded side, a five-point star and the knock-out burst
const ARROW = '<svg class="arrow" viewBox="0 0 64 100" stroke="#14161a" stroke-width="5" stroke-linejoin="miter"><polygon points="32,3 61,44 45,44 45,97 19,97 19,44 3,44" fill="currentColor"/><polygon points="32,3 61,44 45,44 45,97 33,97 33,6" fill="#000" opacity=".22" stroke="none"/></svg>';
const STAR = '<svg class="star" viewBox="0 0 100 100"><polygon points="50,4 61,37 96,37 68,58 79,93 50,72 21,93 32,58 4,37 39,37" fill="#ffd21f" stroke="#14161a" stroke-width="7"/></svg>';
const BURST = '<svg class="burst" viewBox="0 0 200 160"><polygon points="100,2 116,34 150,8 146,44 194,34 164,66 198,86 160,98 184,134 138,122 138,156 112,130 92,158 78,126 44,150 52,116 6,124 36,94 2,74 42,64 14,30 58,44 56,10 86,36" fill="#fff" stroke="#14161a" stroke-width="5"/><polygon points="100,26 112,50 136,34 134,60 168,58 146,76 166,90 138,96 148,118 120,108 116,134 100,112 82,132 76,106 52,118 62,94 34,88 58,76 40,54 68,60 68,36 90,52" fill="#d5202a"/></svg>';
const KO_FACES = [EMOJI.dizzy, EMOJI.beaten, EMOJI.glove];

export class CostumeFx {
  effects: Effects;
  driver: CharacterId | null = null; // Who is wearing a skin on this run
  private layer: HTMLElement;
  private foods: THREE.Group[] | null = null;
  private wait = 0;
  private round = 0; // Burak's power-ups this run, each one a round

  constructor(effects: Effects, root: HTMLElement) {
    this.effects = effects;
    this.layer = document.createElement('div');
    this.layer.className = 'costume-fx';
    this.layer.setAttribute('aria-hidden', 'true');
    root.append(this.layer);
  }

  start(driver: CharacterId | null): void {
    this.driver = driver;
    this.wait = 2;
    this.round = 0;
    this.layer.replaceChildren();
  }

  private pop(className: string, html: string, at?: Point): void {
    const tag = document.createElement('div');
    tag.className = `fx ${className}`;
    tag.innerHTML = html; // Only ever this file's own markup
    if (at) {
      tag.style.left = `${at.x}px`;
      tag.style.top = `${at.y}px`;
    }
    tag.addEventListener('animationend', (event) => { if (event.target === tag) tag.remove(); });
    this.layer.append(tag);
  }

  update(dt: number, position: THREE.Vector3, speed: number): void {
    if (this.driver !== 'alper' && this.driver !== 'borta' && this.driver !== 'umut') return;
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.driver === 'alper') {
      this.wait = THREE.MathUtils.randFloat(...THROW_SECONDS);
      this.foods ??= FOODS.map((kind) => {
        const food = createFood(kind);
        mergeStatic(food, `food:${kind}`);
        food.scale.setScalar(2.2);
        return food;
      });
      const side = Math.random() < 0.5 ? -1 : 1;
      const food = this.foods[Math.floor(Math.random() * this.foods.length)].clone();
      food.position.set(position.x + side * 0.5, 1.6, position.z + 0.6);
      food.rotation.set(0.9, 0, side * 0.3);
      // Out to the side and back past the camera, never ahead where the road is read
      this.effects.toss(food, new THREE.Vector3(side * (4 + Math.random() * 2), 3.2, speed * 0.2), 1);
    } else if (this.driver === 'borta') {
      this.wait = CLEAN_SECONDS;
      this.credit(true);
    } else {
      this.wait = FAN_SECONDS;
      this.effects.confetti(position.clone().add(new THREE.Vector3(0, 1.8, 0.4)), 12, FAN_COLORS);
    }
  }

  /** The meme's poster: a red plate in a gold frame, rays and stars, a fat arrow, the number and a face that says how it went. */
  private credit(good: boolean): void {
    this.layer.querySelector('.credit')?.remove();
    this.pop(`credit ${good ? 'good' : 'bad'}`, `<div class="plate"><i class="rays"></i>${ARROW}<span><em>${good ? '太好了！' : '很不好！'}</em><strong>${good ? '+15' : '−30.000.000'}</strong><small>SOSYAL KREDİ</small></span></div>${good ? EMOJI.happy : EMOJI.shocked}${STAR}${STAR}${STAR}`);
  }

  power(): void {
    if (this.driver === 'burak') this.pop('round', `<b>ROUND ${++this.round}</b>`);
  }

  /** Burak's power knocked a car off the road. */
  smash(at: Point): void {
    if (this.driver !== 'burak') return;
    this.pop('ko', `${BURST}${KO_FACES[Math.floor(Math.random() * KO_FACES.length)]}<b>K.O.!</b>`, at);
  }

  banked(position: THREE.Vector3): void {
    if (this.driver === 'umut') this.effects.confetti(position.clone().add(new THREE.Vector3(0, 2, 0)), 22, FAN_COLORS);
  }

  hit(): void {
    if (this.driver !== 'borta') return;
    this.wait = CLEAN_SECONDS;
    this.credit(false);
  }
}
