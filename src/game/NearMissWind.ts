import * as THREE from 'three';
import { viewport } from './Viewport.ts';

const LIFE = 0.3; // Seconds from the first stroke to the last trace
const SAMPLES = 34;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const HALF_WIDTH = 1.05; // Of a traffic car, in metres
const HALF_LENGTH = 2.35;

/**
 * Brush strokes of air along the flank of the passed car, laid out on the road in metres: `aside` is the distance from
 * its side towards the player, `z` runs back from its middle, whose near bumper is `HALF_LENGTH` away; longer vehicles shift it. One stroke leads and
 * rolls round the car's corner with radius `curl`; the driver's colour joins as the combo grows (`from` is 0..1).
 */
const GUSTS = [
  { z: [-1.2, 1.7], aside: 0.1, wave: 0.12, curl: 0, width: 0.085, cut: [0.04, 0.6, 0.2, -0.1], delay: 0.015, from: 0.25, colour: 'stage' },
  { z: [-2.0, 1.65], aside: 0.36, wave: 0.16, curl: 0.85, width: 0.12, cut: [0, 1, 0, 0], delay: 0, from: 0, colour: 'paper' },
  { z: [0.1, 1.8], aside: 0.88, wave: 0.15, curl: 0, width: 0.07, cut: [0.22, 0.7, -0.4, 0.5], delay: 0.03, from: 0, colour: 'paper' },
  { z: [0.8, 2.5], aside: 1.15, wave: 0.16, curl: 0, width: 0.036, cut: [0.42, 0.8, -0.62, 0.95], delay: 0.045, from: 0.7, colour: 'stage' },
] as const;
/** The path of the lead stroke past a car in the middle lane, from the gap to the front of it; `cut` is each stroke's part of it and its offset. */
const SWEEP = { across: [-1.5, -0.45, -0.6, 1.2], back: [-1.1, -0.7, 2.75, 2.6] };
const bezier = (t: number, [a, b, c, d]: number[]): number => (1 - t) ** 3 * a + 3 * t * (1 - t) ** 2 * b + 3 * t * t * (1 - t) * c + t ** 3 * d;

type Gust = { path: SVGPathElement; line: THREE.Vector3[]; peak: number; width: number; delay: number };
type Blast = { group: SVGSVGElement; gusts: Gust[]; car: THREE.Vector3; startZ: number; hold: number; pace: number; age: number };

const point = new THREE.Vector3();
const ease = (t: number): number => 1 - (1 - THREE.MathUtils.clamp(t, 0, 1)) ** 2.2;

/** The air a near miss tears loose. Drawn as ink-edged shapes over the canvas, but every point is placed on the road. */
export class NearMissWind {
  readonly layerEl = document.querySelector<HTMLElement>('#near-miss')!;
  readonly blasts: Blast[] = [];

  /** `heat` is 0..1, how high the combo is; `side` is where the passed car is; `car` is its live position. */
  blow(car: THREE.Vector3, halfLength: number, side: number, heat: number): void {
    if (reducedMotion.matches) return;
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    group.setAttribute('class', 'near-wind');
    const bumper = car.z + halfLength - HALF_LENGTH;
    const flank = car.x - side * (HALF_WIDTH + 0.25 * (halfLength - HALF_LENGTH)); // Trucks and buses are wider too
    const size = 1 + 0.3 * heat; // Longer strokes
    // Seen from straight behind, the flank of a car in the middle lane runs straight down the screen. There the strokes
    // cut across the gap to its corner instead, so they sweep over the picture the way they do beside the outer lanes.
    const middle = 1 - Math.min(1, Math.abs(car.x) / 4);
    const small = 1 - Math.min(1, 2.3 * heat); // How far this is from a grown combo
    const gusts = GUSTS.filter(({ from }) => heat >= from).map(({ z, aside, wave, curl, width, cut, delay, colour }) => {
      const line = Array.from({ length: 31 }, (_, i) => {
        const t = i / 30;
        return new THREE.Vector3(flank - side * (aside + wave * Math.sin(Math.PI * 1.7 * t)), 0.7, bumper + THREE.MathUtils.lerp(z[0] * size, z[1], t));
      });
      if (curl) {
        const end = line[30];
        for (let i = 1; i <= 16; i++) {
          // Swings out towards the passed car and flicks up, never closing into a loop
          const angle = (i / 16) * Math.PI * 0.58;
          const up = curl * (1 - Math.cos(angle));
          line.push(new THREE.Vector3(end.x + side * curl * 1.05 * (1 - Math.cos(angle)), end.y + up * 0.3, end.z + curl * 1.7 * Math.sin(angle)));
        }
      }
      line.forEach((spot, i) => {
        const t = THREE.MathUtils.lerp(cut[0], cut[1], i / (line.length - 1));
        spot.lerp(point.set(flank + side * (bezier(t, SWEEP.across) + cut[2]), 0.7, bumper + bezier(t, SWEEP.back) + cut[3] - 0.4 * heat * (1 - t)), middle);
      });
      const smooth = new THREE.CatmullRomCurve3(line.filter((_, i) => i % 5 === 0 || i === line.length - 1)).getSpacedPoints(48);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('class', colour);
      group.append(path);
      return { path, line: smooth, peak: curl ? 1.4 - 0.3 * small : 1.4, width: width * (colour === 'stage' ? 1 + 0.8 * heat : 1.05 - 0.15 * small), delay };
    });
    this.layerEl.append(group);
    this.blasts.push({ group, gusts, car, startZ: car.z, hold: 0.4 + 0.3 * middle, pace: 1 + 0.2 * heat, age: 1 / 60 });
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    for (let b = this.blasts.length - 1; b >= 0; b--) {
      const blast = this.blasts[b];
      blast.age += dt * blast.pace; // The faster the drive, the sooner the car has left the picture
      if (blast.age > LIFE) {
        blast.group.remove();
        this.blasts.splice(b, 1);
        continue;
      }
      const drift = blast.car.z - blast.startZ;
      for (const gust of blast.gusts) {
        const time = blast.age - gust.delay;
        // Strikes at once, rolls round the car's corner, then runs off its own end while it is still full
        const head = time > 0 ? Math.max(0.45, 0.72 * ease(time / 0.075) + 0.28 * THREE.MathUtils.smoothstep(time, 0.04, 0.135)) : 0;
        const tail = THREE.MathUtils.clamp((blast.age - 0.11) / (LIFE - 0.13), 0, 1) ** (gust.delay ? 0.8 : 1.6); // The lead goes last
        const width = gust.width * (0.6 + 0.5 * THREE.MathUtils.smoothstep(blast.age, 0.02, 0.08)) * (1 - 0.6 * tail);
        this.draw(gust, width, tail, head, drift, blast.hold, camera);
      }
    }
  }

  clear(): void {
    for (const { group } of this.blasts) group.remove();
    this.blasts.length = 0;
  }

  /** The visible stretch of a stroke as a shape on the screen, pointed at both ends; `peak` below 1 puts its weight early, above 1 late. */
  draw({ path, line, peak }: Gust, width: number, from: number, to: number, drift: number, hold: number, camera: THREE.PerspectiveCamera): void {
    const { width: innerWidth, height: innerHeight } = viewport;
    const metre = (innerHeight / 2) * camera.projectionMatrix.elements[5]; // Pixels a metre takes one metre away
    const xs: number[] = [];
    const ys: number[] = [];
    const halves: number[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const u = i / SAMPLES;
      const at = (from + (to - from) * u) * (line.length - 1);
      const k = Math.min(line.length - 2, Math.floor(at));
      point.lerpVectors(line[k], line[k + 1], at - k);
      point.z += drift * (hold + (1 - hold) * at / (line.length - 1)); // The front end trails, the back end stays at the car's corner
      const depth = point.applyMatrix4(camera.matrixWorldInverse).z * -1;
      if (depth < 1.5) break;
      point.applyMatrix4(camera.projectionMatrix);
      xs.push((point.x * 0.5 + 0.5) * innerWidth);
      ys.push((-point.y * 0.5 + 0.5) * innerHeight);
      halves.push((width * metre / Math.max(depth, 9)) * Math.sin(Math.PI * u ** peak) ** 0.8);
    }
    const last = xs.length - 1;
    const widest = Math.max(0, ...halves);
    const long = last < 2 ? 0 : Math.hypot(xs[last] - xs[0], ys[last] - ys[0]);
    if (to - from < 0.25 || long <= widest * 7) return path.setAttribute('d', ''); // Anything stubbier looks like a crumb on the road
    let there = '';
    let back = '';
    for (let i = 0; i <= last; i++) {
      const dx = xs[Math.min(last, i + 1)] - xs[Math.max(0, i - 1)];
      const dy = ys[Math.min(last, i + 1)] - ys[Math.max(0, i - 1)];
      const length = Math.hypot(dx, dy) || 1;
      const nx = (-dy / length) * halves[i];
      const ny = (dx / length) * halves[i];
      there += `${i ? 'L' : 'M'}${(xs[i] + nx).toFixed(1)} ${(ys[i] + ny).toFixed(1)}`;
      back = `L${(xs[i] - nx).toFixed(1)} ${(ys[i] - ny).toFixed(1)}${back}`;
    }
    path.setAttribute('d', `${there}${back}Z`);
    path.style.strokeWidth = `min(.34em, ${(widest * 0.9).toFixed(1)}px)`; // The ink thins with the paper, so it is never left on its own
  }
}
