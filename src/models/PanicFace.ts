import * as THREE from 'three';
import { getCharacter } from '../game/Characters.ts';

const INK = '#0a0a0c';
const PAPER = '#f6f4ee';
const ROOF_GAP = 0.2;
const SIZE = 1.95;
const GROWTH_PER_UNIT = 0.022; // Bigger further away, so it still reads at the far end of the road
const POP_SECONDS = 0.22;

const TONGUE = '#ff9cc9';
const SWEAT = '#8fd8ff';
const EDGE = 12; // Room around the 0-100 drawing for the outline

// Same cut-paper language as the near-miss faces in Moods.ts. Shapes: fill, path, outline width if any
type Shape = [fill: string | null, path: string, outline?: number];
const FACES: { burst: string; shapes: Shape[] }[] = [
  { // Scream
    burst: 'M49 2 60 15 76 5 79 22 96 21 88 38 99 52 86 62 93 80 75 80 68 97 52 87 36 98 28 82 9 84 14 65 1 54 13 41 4 24 22 23 25 6 39 16Z',
    shapes: [
      [INK, 'M17 29 39 17 42 24 21 36ZM83 29 61 17 58 24 79 36Z'],
      [PAPER, 'M22 40 35 32 47 39 45 55 32 59 21 52ZM78 40 65 32 53 39 55 55 68 59 79 52Z', 4],
      [INK, 'M33 42H40V50H33ZM60 42H67V50H60ZM39 62 61 62 68 78 59 87 41 87 32 78Z'],
      [PAPER, 'M42 65H58L60 70H40Z'],
      [TONGUE, 'M41 82 49 77 59 82 57 84H43Z'],
    ],
  },
  { // Clenched teeth, eyeing the way out
    burst: 'M50 3 63 14 80 6 84 24 98 33 89 47 98 62 86 71 87 90 68 86 51 98 34 86 14 91 15 71 2 61 11 47 2 32 17 24 20 6 38 14Z',
    shapes: [
      [INK, 'M20 26 42 21 43 28 21 34ZM80 26 58 21 57 28 79 34Z'],
      [PAPER, 'M21 38 45 34 46 53 24 56ZM79 38 55 34 54 53 76 56Z', 4],
      [INK, 'M36 41H43V49H36ZM66 41H73V49H66Z'],
      [PAPER, 'M25 64 75 62 71 80 29 82Z', 4],
      [null, 'M27 73 34 69 41 76 48 69 55 76 62 69 68 75 73 70M37 64V81M50 63V81M63 63V80', 3.5],
      [SWEAT, 'M88 14 97 31 90 39 81 33Z', 3.5],
    ],
  },
  { // Hands on cheeks
    burst: 'M48 2 58 13 72 4 78 18 93 17 90 34 99 46 90 58 95 75 80 79 73 95 57 88 43 98 32 86 14 90 13 73 2 63 10 50 1 35 14 28 14 10 32 14Z',
    shapes: [
      [INK, 'M26 23 42 15 45 21 29 30ZM74 23 58 15 55 21 71 30Z'],
      [PAPER, 'M27 36 38 29 47 36 45 50 34 53 27 46ZM73 36 62 29 53 36 55 50 66 53 73 46Z', 4],
      [INK, 'M36 38H42V45H36ZM58 38H64V45H58ZM43 57 57 57 62 71 56 85 44 85 38 71Z'],
      [TONGUE, 'M44 79 50 74 56 79 54 82H46Z'],
      [PAPER, 'M9 52 15 49 19 60 21 46 27 46 28 60 34 53 38 57 33 72 31 94 14 94 14 74ZM91 52 85 49 81 60 79 46 73 46 72 60 66 53 62 57 67 72 69 94 86 94 86 74Z', 4],
    ],
  },
];

let materials: THREE.SpriteMaterial[] | null = null;

/** A terrified poster face in Börta's pink. */
function drawFace({ burst, shapes }: (typeof FACES)[number]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(256 / (100 + EDGE * 2), 256 / (100 + EDGE * 2));
  ctx.translate(EDGE, EDGE);
  ctx.miterLimit = 4;
  const draw = (fill: string | null, path: string, outline = 0, color = INK): void => {
    const shape = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(shape);
    }
    if (outline) {
      ctx.strokeStyle = color;
      ctx.lineWidth = outline;
      ctx.stroke(shape);
    }
  };
  draw(INK, burst, 11);
  draw(getCharacter('borta').stageColor, burst, 3.5, PAPER);
  for (const [fill, path, outline] of shapes) draw(fill, path, outline);
  return canvas;
}

/** One per face, shared by every car: never dispose them. */
function faceMaterials(): THREE.SpriteMaterial[] {
  materials ??= FACES.map((face) => {
    const map = new THREE.CanvasTexture(drawFace(face));
    map.colorSpace = THREE.SRGBColorSpace;
    // No fog or depth test: a car hidden behind a truck has to show up too
    return new THREE.SpriteMaterial({ map, transparent: true, fog: false, depthTest: false, depthWrite: false, toneMapped: false });
  });
  return materials;
}

/** Every face once, for the warm-up. */
export function allPanicFaces(): THREE.Sprite[] {
  return faceMaterials().map((material) => new THREE.Sprite(material));
}

/** A random face to hang over a car that will flee from Börta. */
export function createPanicFace(vehicle: THREE.Group): THREE.Sprite {
  const choices = faceMaterials();
  const face = new THREE.Sprite(choices[Math.floor(Math.random() * choices.length)]);
  face.center.set(0.5, 0);
  face.renderOrder = 10;
  face.position.y = new THREE.Box3().setFromObject(vehicle).max.y - vehicle.position.y + ROOF_GAP;
  vehicle.add(face);
  return face;
}

/** Pops in with a small overshoot, then trembles. */
export function updatePanicFace(face: THREE.Sprite, age: number, distance: number): void {
  const pop = Math.min(1, age / POP_SECONDS) - 1;
  face.scale.setScalar(SIZE * (1 + distance * GROWTH_PER_UNIT) * Math.max(0.01, 1 + 2.7 * pop ** 3 + 1.7 * pop ** 2));
  face.position.x = Math.sin(age * 34) * 0.05;
}
