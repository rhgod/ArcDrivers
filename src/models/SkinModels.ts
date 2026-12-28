/** The four drivers' own skins: what they wear and what they hold in place of their usual item. Looks only. */
import * as THREE from 'three';
import { sharedCylinder, sharedIcosahedron, sharedLambert, sharedTorus, sharedCone } from './SharedGeometry.ts';
import type { CharacterId } from '../game/Characters.ts';

const lambert = sharedLambert;
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

type Size = [number, number, number];

function put(parent: THREE.Object3D, mesh: THREE.Object3D, position: Size, rotation: Size = [0, 0, 0]): THREE.Object3D {
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

function box(parent: THREE.Object3D, size: Size, color: number, position: Size, rotation?: Size): THREE.Object3D {
  const mesh = new THREE.Mesh(UNIT_BOX, lambert(color));
  mesh.scale.set(...size);
  return put(parent, mesh, position, rotation);
}

function tube(parent: THREE.Object3D, top: number, bottom: number, height: number, color: number, position: Size, rotation?: Size, sides = 10): THREE.Object3D {
  return put(parent, new THREE.Mesh(sharedCylinder(top, bottom, height, sides), lambert(color)), position, rotation);
}

function ball(parent: THREE.Object3D, radius: number, color: number, position: Size, scale: Size = [1, 1, 1], detail = 1): THREE.Object3D {
  const mesh = new THREE.Mesh(sharedIcosahedron(radius, detail), lambert(color));
  mesh.scale.set(...scale);
  return put(parent, mesh, position);
}

function ring(parent: THREE.Object3D, radius: number, thickness: number, color: number, position: Size, rotation?: Size, scale: Size = [1, 1, 1]): THREE.Object3D {
  const mesh = new THREE.Mesh(sharedTorus(radius, thickness, 6, 14), lambert(color));
  mesh.scale.set(...scale);
  return put(parent, mesh, position, rotation);
}

// ---------------------------------------------------------------- what they wear

export type SkinParts = {
  torso: THREE.Group;
  head: THREE.Group; // headPivot: the face is at about y 0.21, z 0.12
  hips: THREE.Group; // Feet at y 0 when standing
  arms: { shoulder: THREE.Group; elbow: THREE.Group; hand: THREE.Object3D; side: number }[];
  torsoH: number;
  chestD: number;
  shoulderW: number;
  waistW: number;
  standing: boolean;
};

/** Body colours and build that replace the driver's own. */
export const SKIN_SPECS = {
  alper: { top: 0xf4f1ea, accent: 0xd5322e, pants: 0x2a2d33, shoe: 0x1d1f23, style: 'capped' },
  borta: { top: 0xc4202c, accent: 0xf2c14e, pants: 0xc4202c, shoe: 0xb0151f, style: 'bun' },
  burak: { top: 0xf0cbb0, accent: 0x15171c, pants: 0x15171c, shoe: 0xf0cbb0, style: 'wavy' },
  umut: { top: 0xffd21f, accent: 0x0a1f5c, pants: 0x0a1f5c, shoe: 0xf2f4f7, style: 'short' },
} as const;

const NAVY = 0x0a1f5c;
const YELLOW = 0xffd21f;
const GOLD = 0xf0b429;
const GOLD_DARK = 0xb9791a;

const OUTFITS: Record<CharacterId, (p: SkinParts) => void> = {
  // Let Him Cook: toque, double-breasted jacket, neckerchief, apron
  alper({ torso, head, hips, arms, torsoH, chestD, waistW, standing }) {
    const front = chestD / 2 + 0.012;
    tube(head, 0.128, 0.122, 0.075, 0xffffff, [0, 0.335, -0.005]);
    tube(head, 0.15, 0.125, 0.1, 0xffffff, [0, 0.415, -0.012], [-0.08, 0, 0]);
    for (const [x, z] of [[-0.08, 0.02], [0.08, 0.02], [0, -0.07], [0, 0.07]]) ball(head, 0.085, 0xffffff, [x, 0.465, z - 0.012], [1, 0.72, 1]);
    // Moustache, the cook's
    for (const side of [-1, 1]) box(head, [0.042, 0.018, 0.018], 0x15171a, [side * 0.028, 0.176, 0.118], [0, 0, side * -0.28]);
    ring(torso, 0.066, 0.024, 0xd5322e, [0, torsoH * 0.98, 0.01], [Math.PI / 2, 0, 0]);
    box(torso, [0.075, 0.075, 0.025], 0xd5322e, [0, torsoH * 0.9, front], [0, 0, Math.PI / 4]);
    box(torso, [0.008, torsoH * 0.8, 0.008], 0xc9c4ba, [0.048, torsoH * 0.52, front]);
    for (const x of [-0.012, 0.096]) for (const y of [0.74, 0.58, 0.42]) ball(torso, 0.014, 0x2a2d33, [x, torsoH * y, front + 0.002]);
    // Apron with a pocket and a wooden spoon in it
    box(torso, [waistW + 0.012, 0.035, chestD + 0.02], 0xd5322e, [0, 0.03, 0]);
    if (standing) {
      box(hips, [waistW + 0.04, 0.38, 0.02], 0xd5322e, [0, 0.65, 0.132]);
      box(hips, [0.16, 0.1, 0.014], 0xa8241f, [0, 0.66, 0.146]);
      box(hips, [0.018, 0.14, 0.018], 0xc58f52, [0.045, 0.75, 0.152], [0, 0, -0.18]);
      ball(hips, 0.028, 0xc58f52, [0.062, 0.83, 0.152], [0.8, 1.15, 0.4]);
    }
    for (const { elbow } of arms) box(elbow, [0.1, 0.1, 0.05], 0xe4dfd4, [0, 0, 0.19]);
  },

  // Börta China: red dress with a high collar and gold edging, bun held with two sticks
  borta({ torso, head, hips, arms, torsoH, chestD, waistW, standing }) {
    const front = chestD / 2 + 0.012;
    // Bun and sticks
    ball(head, 0.082, 0x382115, [0, 0.37, -0.06], [1.05, 0.95, 1]);
    ring(head, 0.052, 0.012, 0xc4202c, [0, 0.33, -0.052], [Math.PI / 2 - 0.35, 0, 0]);
    for (const side of [-1, 1]) {
      tube(head, 0.008, 0.008, 0.25, GOLD, [0, 0.385, side * 0.008 - 0.02], [0, 0, side * 0.98], 6);
      ball(head, 0.021, 0xc4202c, [side * -0.108, 0.456, side * 0.008 - 0.02]);
      // Gold drop earrings
      ball(head, 0.014, GOLD, [side * 0.116, 0.15, 0.02], [1, 1.5, 1]);
    }
    // Mandarin collar, the slanted closure and its knots
    tube(torso, 0.053, 0.064, 0.05, 0xc4202c, [0, torsoH * 0.99, 0.012]);
    ring(torso, 0.054, 0.006, GOLD, [0, torsoH * 1.04, 0.012], [Math.PI / 2, 0, 0]);
    box(torso, [0.165, 0.012, 0.01], GOLD, [-0.066, torsoH * 0.82, front], [0, 0, 0.5]);
    for (const [x, y] of [[-0.01, 0.9], [-0.062, 0.83], [-0.115, 0.74]]) box(torso, [0.04, 0.018, 0.016], GOLD, [x, torsoH * y, front + 0.004], [0, 0, 0.5]);
    box(torso, [waistW + 0.02, 0.04, chestD + 0.016], 0x8f0f18, [0, 0.035, 0]);
    // Blossoms on the dress
    for (const [x, y] of [[0.07, 0.5], [0.04, 0.3], [0.09, 0.14]]) {
      for (let i = 0; i < 5; i++) ball(torso, 0.012, 0xffd9a0, [x + Math.cos(i * 1.26) * 0.019, torsoH * y + Math.sin(i * 1.26) * 0.019, front - 0.008], [1, 1, 0.4], 0);
    }
    for (const { shoulder } of arms) box(shoulder, [0.1, 0.012, 0.1], GOLD, [0, -0.2, 0.01]);
    if (!standing) return;
    // Long skirt, slit on one side, gold hem
    tube(hips, waistW * 0.54, 0.168, 0.34, 0xc4202c, [0, 0.67, 0], undefined, 12);
    tube(hips, 0.168, 0.152, 0.36, 0xc4202c, [0, 0.33, 0], undefined, 12);
    ring(hips, 0.152, 0.011, GOLD, [0, 0.152, 0], [Math.PI / 2, 0, 0]);
    box(hips, [0.012, 0.4, 0.012], GOLD, [0.11, 0.36, 0.118], [-0.04, 0, 0.04]);
    for (let i = 0; i < 5; i++) ball(hips, 0.016, 0xffd9a0, [-0.06 + Math.cos(i * 1.26) * 0.027, 0.32 + Math.sin(i * 1.26) * 0.027, 0.152], [1, 1, 0.4], 0);
    ball(hips, 0.011, GOLD, [-0.06, 0.32, 0.158]);
  },

  // Burak Şahinov: bare chest, fight shorts, open gloves
  burak({ torso, head, hips, arms, torsoH, chestD, waistW, shoulderW, standing }) {
    const front = chestD / 2 + 0.008;
    // Chest and abdominals in a shade darker than the skin
    for (const side of [-1, 1]) {
      box(torso, [shoulderW * 0.4, 0.11, 0.03], 0xe8bda0, [side * shoulderW * 0.21, torsoH * 0.76, front], [0, 0, side * 0.08]);
      for (let i = 0; i < 3; i++) box(torso, [0.06, 0.048, 0.02], 0xe8bda0, [side * 0.037, torsoH * (0.46 - i * 0.13), chestD * 0.46 + 0.004]);
    }
    // Black cap-like hair band and short boxed beard
    box(head, [0.14, 0.055, 0.05], 0x2a1f1c, [0, 0.135, 0.082]);
    box(head, [0.07, 0.018, 0.02], 0x2a1f1c, [0, 0.182, 0.115]);
    // Shorts
    box(torso, [waistW + 0.035, 0.07, chestD + 0.03], 0x15171c, [0, 0.025, 0]);
    box(torso, [waistW + 0.04, 0.02, chestD + 0.036], 0xd5202a, [0, 0.062, 0]);
    if (standing) {
      for (const side of [-1, 1]) {
        box(hips, [0.19, 0.24, 0.2], 0x15171c, [side * 0.115, 0.63, 0]);
        box(hips, [0.014, 0.24, 0.07], 0xd5202a, [side * 0.212, 0.63, 0]);
        box(hips, [0.162, 0.1, 0.16], 0xf0cbb0, [side * 0.115, 0.46, 0]);
        box(hips, [0.15, 0.04, 0.15], 0xf2f4f7, [side * 0.115, 0.1, 0]); // Ankle wraps
      }
    }
    for (const { elbow, side } of arms) {
      box(elbow, [0.132, 0.126, 0.07], 0xf2f4f7, [0, 0, 0.17]);
      box(elbow, [0.165, 0.15, 0.12], 0xc81e2a, [0, 0, 0.255]);
      box(elbow, [0.05, 0.07, 0.08], 0xc81e2a, [side * -0.095, -0.02, 0.24]);
      box(elbow, [0.17, 0.035, 0.05], 0x15171c, [0, 0.068, 0.29]);
    }
  },

  // Last Hope Umut: striped yellow and navy shirt, scarf, painted cheeks (club colours, no crest)
  umut({ torso, head, arms, torsoH, chestD, shoulderW, waistW }) {
    const front = chestD / 2 + 0.012;
    for (const x of [-0.087, 0, 0.087]) box(torso, [0.043, torsoH * 0.56 + 0.002, chestD + 0.004], NAVY, [x, torsoH * 0.72, 0.01]);
    for (const x of [-0.087, 0, 0.087]) box(torso, [0.043, torsoH * 0.44, chestD * 0.92 + 0.004], NAVY, [x, torsoH * 0.22, 0]);
    for (const { shoulder } of arms) box(shoulder, [0.1, 0.05, 0.1], NAVY, [0, -0.19, 0.01]);
    // Scarf: round the neck, both ends down the chest, banded
    ring(torso, 0.074, 0.033, YELLOW, [0, torsoH * 0.98, 0.012], [Math.PI / 2, 0, 0]);
    ring(torso, 0.074, 0.018, NAVY, [0, torsoH * 1.035, 0.012], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      // Two stripes of face paint on each cheek
      box(head, [0.045, 0.014, 0.012], NAVY, [side * 0.067, 0.19, 0.11], [0, side * 0.42, side * 0.12]);
      box(head, [0.045, 0.014, 0.012], YELLOW, [side * 0.067, 0.172, 0.11], [0, side * 0.42, side * 0.12]);
    }
    // Terrace headband
    box(head, [0.246, 0.04, 0.246], YELLOW, [0, 0.282, -0.002]);
    box(head, [0.25, 0.014, 0.25], NAVY, [0, 0.282, -0.002]);
    box(torso, [waistW + 0.02, 0.035, chestD + 0.012], NAVY, [0, 0.03, 0]);
    box(torso, [shoulderW + 0.006, 0.02, chestD + 0.006], NAVY, [0, torsoH * 0.99, 0.01]);
  },
};

export function dressDriver(id: CharacterId, parts: SkinParts): void {
  OUTFITS[id](parts);
}

// ---------------------------------------------------------------- what the vehicle carries

/** One ornament behind the roofline or on the tail. Nothing here widens the vehicle or changes what it hits. */
export function dressVehicle(id: CharacterId, vehicle: THREE.Group): void {
  const g = new THREE.Group();
  if (id === 'alper') {
    // Delivery box on the tail
    box(g, [0.5, 0.36, 0.42], 0xd5322e, [0, 0, 0]);
    box(g, [0.52, 0.05, 0.44], 0xf4f1ea, [0, 0.19, 0]);
    const pizza = createFood('pizza');
    pizza.scale.setScalar(1.1);
    put(g, pizza, [0, 0.02, -0.225], [-Math.PI / 2, 0, 0]);
    put(vehicle, g, [0, 1.32, -0.82]);
    return;
  }
  const roof = new THREE.Box3().setFromObject(vehicle).max.y;
  if (id === 'borta') {
    const cat = createLuckyCat();
    cat.scale.setScalar(2.4);
    put(g, cat, [0, 0.29, 0], [0, Math.PI, 0]); // Waves at whoever is behind
  } else if (id === 'burak') {
    const belt = createBelt();
    belt.scale.setScalar(2.9);
    put(g, belt, [0, 0.19, 0], [0, Math.PI, 0]);
  } else {
    const cup = createCup();
    cup.scale.setScalar(2.6);
    put(g, cup, [0, 0.41, 0]);
    for (const side of [-1, 1]) {
      // A scarf streaming out of each window
      for (let i = 0; i < 6; i++) box(g, [0.15, 0.32, 0.05], i % 2 ? NAVY : YELLOW, [side * (0.82 + i * 0.13), -0.27 + Math.sin(i * 1.3) * 0.05, 0.25 - i * 0.05], [0, side * 0.35, side * 0.08]);
    }
  }
  put(vehicle, g, [0, roof, -0.35]);
}

// ---------------------------------------------------------------- what they hold

export type Food = 'pizza' | 'burger' | 'donut' | 'baklava';
export const FOODS: Food[] = ['pizza', 'burger', 'donut', 'baklava'];

export function createFood(kind: Food): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'pizza') {
    tube(g, 0.16, 0.16, 0.022, 0xd99a45, [0, 0, 0], undefined, 16);
    tube(g, 0.135, 0.135, 0.008, 0xffd257, [0, 0.014, 0], undefined, 16);
    for (const [x, z] of [[-0.06, -0.04], [0.06, -0.06], [0.01, 0.02], [-0.05, 0.07], [0.075, 0.05]]) tube(g, 0.028, 0.028, 0.01, 0xc2331f, [x, 0.02, z], undefined, 8);
    ring(g, 0.148, 0.017, 0xc47a2c, [0, 0.008, 0], [Math.PI / 2, 0, 0]);
  } else if (kind === 'burger') {
    ball(g, 0.11, 0xd98c33, [0, 0.058, 0], [1, 0.62, 1]);
    tube(g, 0.122, 0.122, 0.022, 0x6fae2f, [0, 0.035, 0]);
    tube(g, 0.112, 0.112, 0.012, 0xd5322e, [0, 0.018, 0]);
    box(g, [0.19, 0.012, 0.19], 0xffc933, [0, 0.007, 0], [0, 0.6, 0]);
    tube(g, 0.11, 0.11, 0.035, 0x6a3a20, [0, -0.014, 0]);
    tube(g, 0.108, 0.095, 0.042, 0xd98c33, [0, -0.052, 0]);
    for (const [x, z] of [[-0.04, 0.04], [0.04, 0.05], [0, -0.01], [0.055, -0.02], [-0.05, -0.04]]) ball(g, 0.009, 0xfff1c9, [x, 0.123 - (x * x + z * z) * 3, z]);
  } else if (kind === 'donut') {
    ring(g, 0.082, 0.045, 0xd9954c, [0, 0, 0], [Math.PI / 2, 0, 0]);
    ring(g, 0.082, 0.038, 0xff5fa2, [0, 0.016, 0], [Math.PI / 2, 0, 0]);
    const colors = [0xffffff, 0x4ac9ff, 0xffe14a, 0x79e06a];
    for (let i = 0; i < 12; i++) box(g, [0.022, 0.008, 0.008], colors[i % 4], [Math.cos(i * 0.524) * 0.082, 0.056, Math.sin(i * 0.524) * 0.082], [0, i * 1.7, 0]);
  } else {
    // A plate of pistachio baklava
    tube(g, 0.15, 0.13, 0.018, 0xc9ced6, [0, -0.02, 0], undefined, 16);
    for (const [x, z] of [[-0.06, -0.035], [0.05, -0.05], [-0.01, 0.045], [0.075, 0.035]]) {
      for (let layer = 0; layer < 3; layer++) box(g, [0.066, 0.015, 0.066], layer % 2 ? 0x8fae3a : 0xd9952f, [x, -0.002 + layer * 0.016, z], [0, Math.PI / 4, 0]);
      box(g, [0.028, 0.008, 0.028], 0x6f9a2c, [x, 0.043, z], [0, Math.PI / 4, 0]);
    }
  }
  return g;
}

/** Gold maneki-neko; the paw in `userData.paw` waves. */
export function createLuckyCat(): THREE.Group {
  const g = new THREE.Group();
  box(g, [0.19, 0.035, 0.15], 0xb0151f, [0, -0.11, 0]);
  ball(g, 0.075, GOLD, [0, -0.04, 0], [1, 1.12, 0.9]);
  ball(g, 0.072, GOLD, [0, 0.07, 0.008], [1.08, 0.95, 0.95]);
  for (const side of [-1, 1]) {
    put(g, new THREE.Mesh(sharedCone(0.03, 0.055, 4), lambert(GOLD)), [side * 0.048, 0.14, 0.005], [0, 0, side * -0.3]);
    put(g, new THREE.Mesh(sharedCone(0.015, 0.03, 4), lambert(0xc4202c)), [side * 0.047, 0.136, 0.022], [0, 0, side * -0.3]);
    box(g, [0.024, 0.009, 0.008], 0x2a1a10, [side * 0.028, 0.082, 0.078], [0, 0, side * 0.25]);
    box(g, [0.03, 0.005, 0.005], 0x6a3a10, [side * 0.055, 0.052, 0.072], [0, 0, side * 0.12]);
    ball(g, 0.026, GOLD_DARK, [side * 0.04, -0.09, 0.05], [1, 0.7, 1.2]);
  }
  ball(g, 0.009, 0xc4202c, [0, 0.055, 0.082]);
  ring(g, 0.052, 0.012, 0xc4202c, [0, 0.012, 0.006], [Math.PI / 2, 0, 0]);
  ball(g, 0.019, 0xffe07a, [0, -0.004, 0.066]);
  tube(g, 0.032, 0.032, 0.012, GOLD_DARK, [-0.012, -0.05, 0.074], [Math.PI / 2, 0, 0]);
  const paw = new THREE.Group();
  paw.position.set(0.068, -0.005, 0.02);
  box(paw, [0.038, 0.11, 0.038], GOLD, [0.012, 0.05, 0], [0, 0, -0.18]);
  ball(paw, 0.028, GOLD, [0.022, 0.11, 0.004]);
  g.add(paw);
  g.userData.paw = paw;
  return g;
}

/** Title belt, held up by its middle. */
export function createBelt(): THREE.Group {
  const g = new THREE.Group();
  box(g, [0.5, 0.11, 0.02], 0x15171c, [0, 0, -0.012]);
  tube(g, 0.105, 0.105, 0.028, GOLD_DARK, [0, 0, 0], [Math.PI / 2, 0, 0], 8);
  tube(g, 0.085, 0.085, 0.036, GOLD, [0, 0, 0], [Math.PI / 2, 0, 0], 8);
  box(g, [0.05, 0.05, 0.02], 0xc81e2a, [0, 0, 0.024], [0, 0, Math.PI / 4]);
  for (const side of [-1, 1]) {
    tube(g, 0.05, 0.05, 0.028, GOLD, [side * 0.148, 0, 0], [Math.PI / 2, 0, 0], 8);
    box(g, [0.035, 0.085, 0.026], GOLD_DARK, [side * 0.22, 0, 0]);
    for (const y of [-0.028, 0.028]) ball(g, 0.009, 0xfff1c9, [side * 0.055, y, 0.02]);
  }
  return g;
}

/** The scarf stretched between two hands: bands, then fringes. `userData` is not needed, it swings as one piece. */
export function createScarf(): THREE.Group {
  const g = new THREE.Group();
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    const x = (i - (bands - 1) / 2) * 0.078;
    box(g, [0.079, 0.14, 0.018], i % 2 ? YELLOW : NAVY, [x, 0, 0]);
    box(g, [0.079, 0.026, 0.02], i % 2 ? NAVY : YELLOW, [x, 0, 0]);
  }
  for (const side of [-1, 1]) for (const y of [-0.05, -0.017, 0.017, 0.05]) box(g, [0.05, 0.014, 0.01], YELLOW, [side * 0.375, y, 0]);
  return g;
}

export function createCup(): THREE.Group {
  const g = new THREE.Group();
  box(g, [0.12, 0.045, 0.12], NAVY, [0, -0.135, 0]);
  box(g, [0.07, 0.016, 0.008], YELLOW, [0, -0.135, 0.064]);
  tube(g, 0.03, 0.048, 0.02, GOLD_DARK, [0, -0.103, 0]);
  tube(g, 0.016, 0.016, 0.06, GOLD, [0, -0.065, 0]);
  tube(g, 0.095, 0.032, 0.13, GOLD, [0, 0.028, 0], undefined, 14);
  ring(g, 0.095, 0.008, GOLD_DARK, [0, 0.093, 0], [Math.PI / 2, 0, 0]);
  for (const side of [-1, 1]) ring(g, 0.043, 0.01, GOLD, [side * 0.098, 0.035, 0]);
  // Ribbons in the club's colours
  for (const [x, color] of [[-0.085, YELLOW], [0.085, NAVY]]) box(g, [0.022, 0.11, 0.006], color, [x, -0.04, 0.02], [0, 0, x * 2]);
  return g;
}
