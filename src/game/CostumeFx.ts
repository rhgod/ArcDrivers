/** What a worn skin does on the road. Looks only, and nothing of it stays over the lanes. */
import * as THREE from 'three';
import { FOODS, createFood } from '../models/SkinModels.ts';
import { mergeStatic } from '../models/MergeStatic.ts';
import type { CharacterId } from './Characters.ts';
import type { Effects } from './Effects.ts';

const ROUND_COMBO = 4; // Burak's fight starts here and a new round every this many more
const THROW_SECONDS: [number, number] = [1.4, 3];
const CLEAN_SECONDS = 7; // Börta is credited for this long without a hit
const FAN_COLORS = [0xffd21f, 0x0a1f5c];
const FAN_SECONDS = 2.6;

type Point = { x: number; y: number };

export class CostumeFx {
  effects: Effects;
  driver: CharacterId | null = null; // Who is wearing a skin on this run
  private layer: HTMLElement;
  private foods: THREE.Group[] | null = null;
  private wait = 0;
  private round = 0;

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

  private pop(className: string, text: string, at?: Point): void {
    const tag = document.createElement('div');
    tag.className = `fx ${className}`;
    tag.textContent = text;
    if (at) {
      tag.style.left = `${at.x}px`;
      tag.style.top = `${at.y}px`;
    }
    tag.addEventListener('animationend', () => tag.remove());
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
      this.pop('credit', '▲ +15 SOSYAL KREDİ');
    } else {
      this.wait = FAN_SECONDS;
      this.effects.confetti(position.clone().add(new THREE.Vector3(0, 1.8, 0.4)), 12, FAN_COLORS);
    }
  }

  nearMiss(at: Point, combo: number): void {
    if (this.driver === 'burak' && combo >= ROUND_COMBO) this.pop('punch', Math.random() < 0.5 ? '🥊' : '💥', at);
  }

  smash(at: Point): void {
    if (this.driver === 'burak') this.pop('ko', 'K.O.!', at);
  }

  combo(combo: number): void {
    if (this.driver !== 'burak') return;
    const round = Math.floor(combo / ROUND_COMBO);
    if (round > this.round) this.pop('round', `ROUND ${round}`);
    this.round = Math.max(this.round, round);
  }

  /** A combo ended: banked cleanly or lost. */
  comboEnd(banked: boolean, position: THREE.Vector3): void {
    if (this.driver === 'burak' && this.round) this.pop('round', banked ? 'KAZANAN!' : 'NAKAVT!');
    if (this.driver === 'umut' && banked) this.effects.confetti(position.clone().add(new THREE.Vector3(0, 2, 0)), 22, FAN_COLORS);
    this.round = 0;
  }

  hit(): void {
    if (this.driver !== 'borta') return;
    this.wait = CLEAN_SECONDS;
    this.pop('credit lost', '▼ −50 SOSYAL KREDİ');
  }
}
