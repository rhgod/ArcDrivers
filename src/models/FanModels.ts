/** What Umut's skin brings to the road: the team coach he turns into and the rival supporters who come for him. */
import * as THREE from 'three';
import { createDriver } from './DriverModels.ts';
import { mergeStatic } from './MergeStatic.ts';
import { sharedCylinder, sharedIcosahedron, sharedLambert, sharedPlane, sharedTorus } from './SharedGeometry.ts';

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const NAVY = 0x0a1f5c;
const YELLOW = 0xffd21f;

type Size = [number, number, number];

function add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: number, position: Size, rotation: Size = [0, 0, 0], scale: Size = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, sharedLambert(color));
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  parent.add(mesh);
  return mesh;
}

const box = (parent: THREE.Object3D, size: Size, color: number, position: Size, rotation?: Size) => add(parent, UNIT_BOX, color, position, rotation, size);

const banners = new Map<string, THREE.MeshBasicMaterial>();

/** Lettering painted once on a canvas. */
function banner(text: string, ink: string, paper: string): THREE.MeshBasicMaterial {
  const key = `${text}:${ink}:${paper}`;
  let material = banners.get(key);
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 512, 96);
    ctx.fillStyle = ink;
    ctx.font = 'italic 900 68px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 52, 484);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    material = new THREE.MeshBasicMaterial({ map });
    banners.set(key, material);
  }
  return material;
}

function sign(parent: THREE.Object3D, width: number, height: number, material: THREE.Material, position: Size, yaw = 0): void {
  const mesh = new THREE.Mesh(sharedPlane(width, height), material);
  mesh.position.set(...position);
  mesh.rotation.y = yaw;
  parent.add(mesh);
}

/**
 * The team coach, on the tank's footprint and no taller than it needs to be, so the road stays in view behind it.
 * Faces +Z. `userData.turret` is the roof hatch Umut waves from, turned by the same code that turns the turret.
 */
export function createFanBus(): THREE.Group {
  const root = new THREE.Group();
  const glass = 0x9fd4ee;
  add(root, sharedPlane(2.9, 4.6), 0x07090d, [0, 0.02, 0], [-Math.PI / 2, 0, 0]);
  box(root, [2.3, 1.55, 4.1], NAVY, [0, 1.12, 0]);
  box(root, [2.2, 0.14, 3.96], YELLOW, [0, 1.96, 0]);
  box(root, [2.34, 0.16, 4.14], YELLOW, [0, 0.66, 0]);
  box(root, [2.34, 0.08, 4.14], YELLOW, [0, 0.86, 0]);
  // Windows: a row down each side, the windscreen and the rear one
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) box(root, [0.04, 0.5, 0.6], glass, [side * 1.16, 1.45, -1.4 + i * 0.7]);
    sign(root, 3.2, 0.34, banner('SARI LACİVERT', '#0a1f5c', '#ffd21f'), [side * 1.185, 1.06, 0], side * Math.PI / 2);
    for (const z of [-1.35, 1.35]) {
      add(root, sharedCylinder(0.4, 0.4, 0.3, 14), 0x14161a, [side * 1.08, 0.4, z], [0, 0, Math.PI / 2]);
      add(root, sharedCylinder(0.2, 0.2, 0.32, 10), 0xc9ced6, [side * 1.09, 0.4, z], [0, 0, Math.PI / 2]);
    }
    box(root, [0.34, 0.14, 0.04], 0xfff1c9, [side * 0.75, 0.82, 2.07]);
    box(root, [0.34, 0.16, 0.04], 0xff2a3c, [side * 0.8, 0.9, -2.07]);
    box(root, [0.1, 0.28, 0.16], 0x14161a, [side * 1.28, 1.5, 1.9]); // Mirrors
  }
  box(root, [1.96, 0.62, 0.04], glass, [0, 1.45, 2.06]);
  box(root, [1.8, 0.44, 0.04], glass, [0, 1.52, -2.06]);
  sign(root, 1.8, 0.34, banner('ŞAMPİYON', '#0a1f5c', '#ffd21f'), [0, 1.08, -2.085], Math.PI);
  sign(root, 1.8, 0.3, banner('ŞAMPİYON', '#ffd21f', '#0a1f5c'), [0, 1.9, 2.075]);
  box(root, [0.6, 0.18, 0.04], 0xf4f1ea, [0, 0.66, -2.09]); // Plate
  add(root, sharedTorus(0.34, 0.06, 5, 14), YELLOW, [0, 2.05, 0], [Math.PI / 2, 0, 0]);

  const hatch = new THREE.Group();
  hatch.position.set(0, 2.03, 0);
  const driver = createDriver('umut', { pose: 'car', tankHatch: true, outfit: true });
  driver.position.set(0, -0.08, 0);
  hatch.add(driver);
  root.add(hatch);
  root.userData.turret = hatch;
  root.userData.driver = driver;
  mergeStatic(root, 'fan-bus', [hatch, driver]);
  return root;
}

// ---------------------------------------------------------------- rival supporters

const TEAMS = [
  { main: 0xa90432, trim: 0xfdb912 }, // Galatasaray
  { main: 0x17181c, trim: 0xf4f4f4 }, // Beşiktaş
  { main: 0x7a1738, trim: 0x63c3ea }, // Trabzonspor
];
type Prop = 'flag' | 'scarf' | 'megaphone' | 'drum' | 'flare';
const PROPS: Prop[] = ['flag', 'scarf', 'megaphone', 'drum', 'flare'];

/**
 * A supporter in one of the rival colours, in a soldier's place and with a soldier's moving parts, so the same code
 * walks, waves and knocks them aside. No crests.
 */
export function createRival(team = Math.floor(Math.random() * TEAMS.length), prop: Prop = PROPS[Math.floor(Math.random() * PROPS.length)]): THREE.Group {
  const { main, trim } = TEAMS[team];
  const root = new THREE.Group();
  const skin = 0xe2b997;

  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.82, 0);
    box(hip, [0.17, 0.66, 0.18], 0x27303f, [0, -0.36, 0]);
    box(hip, [0.18, 0.14, 0.29], 0xe8e8e8, [0, -0.75, 0.05]);
    root.add(hip);
    return hip;
  });
  box(root, [0.47, 0.56, 0.27], main, [0, 1.09, 0]);
  for (const x of [-0.14, 0, 0.14]) box(root, [0.07, 0.562, 0.274], trim, [x, 1.09, 0]);
  box(root, [0.48, 0.07, 0.29], main, [0, 0.83, 0]);

  const head = new THREE.Group();
  head.position.set(0, 1.38, 0.01);
  add(head, sharedIcosahedron(0.155, 1), skin, [0, 0.17, 0], [0, 0, 0], [0.95, 1.05, 0.95]);
  for (const side of [-1, 1]) {
    box(head, [0.034, 0.024, 0.02], 0x16191f, [side * 0.052, 0.19, 0.138]);
    box(head, [0.06, 0.016, 0.02], 0x2a1a10, [side * 0.052, 0.228, 0.138], [0, 0, side * 0.3]); // Frown
    box(head, [0.05, 0.028, 0.012], main, [side * 0.085, 0.13, 0.126], [0, side * 0.4, 0]);
  }
  box(head, [0.09, 0.04, 0.02], 0x3a1418, [0, 0.09, 0.136]); // Shouting
  // Bobble hat and neck scarf
  box(head, [0.29, 0.11, 0.29], main, [0, 0.31, -0.01]);
  box(head, [0.3, 0.035, 0.3], trim, [0, 0.265, -0.01]);
  add(head, sharedIcosahedron(0.05, 1), trim, [0, 0.4, -0.01]);
  add(head, sharedTorus(0.11, 0.05, 5, 12), trim, [0, 0.01, 0], [Math.PI / 2, 0, 0]);
  root.add(head);

  const [leftArm, rightArm] = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 1.3, 0);
    box(shoulder, [0.13, 0.5, 0.14], main, [0, -0.22, 0]);
    box(shoulder, [0.134, 0.06, 0.144], trim, [0, -0.3, 0]);
    box(shoulder, [0.1, 0.1, 0.11], skin, [0, -0.5, 0]);
    root.add(shoulder);
    return shoulder;
  });

  // The right arm is raised, so whatever hangs "below" its hand is seen above the head
  if (prop === 'flag') {
    add(rightArm, sharedCylinder(0.018, 0.018, 1.1, 6), 0xc9ced6, [0, -0.95, 0]);
    for (let i = 0; i < 4; i++) box(rightArm, [0.56, 0.1, 0.02], i % 2 ? trim : main, [0.29, -1.14 - i * 0.1, 0]);
  } else if (prop === 'scarf') {
    for (let i = 0; i < 8; i++) box(rightArm, [0.17, 0.11, 0.04], i % 2 ? trim : main, [(i - 3.5) * 0.11, -0.6, 0]);
  } else if (prop === 'flare') {
    add(rightArm, sharedCylinder(0.035, 0.035, 0.24, 8), 0xd5322e, [0, -0.66, 0]);
    for (const [r, y, colour] of [[0.1, -0.82, 0xff6a2a], [0.07, -0.93, 0xffc233]] as const) add(rightArm, sharedIcosahedron(r, 0), colour, [0, y, 0]);
    add(rightArm, sharedIcosahedron(0.16, 0), 0x8f959e, [0.05, -1.14, 0]);
  } else if (prop === 'megaphone') {
    add(leftArm, sharedCylinder(0.16, 0.05, 0.32, 10), 0xf4f1ea, [0, -0.66, 0]);
    add(leftArm, sharedTorus(0.16, 0.02, 4, 12), main, [0, -0.82, 0], [Math.PI / 2, 0, 0]);
  } else {
    add(root, sharedCylinder(0.24, 0.24, 0.24, 14), main, [0, 0.95, 0.28], [Math.PI / 2, 0, 0]);
    add(root, sharedCylinder(0.21, 0.21, 0.25, 14), 0xf4f1ea, [0, 0.95, 0.285], [Math.PI / 2, 0, 0]);
    add(rightArm, sharedCylinder(0.014, 0.014, 0.3, 6), 0xc58f52, [0, -0.66, 0]);
    add(rightArm, sharedIcosahedron(0.045, 0), 0xf4f1ea, [0, -0.82, 0]);
  }

  root.scale.setScalar(1.3);
  root.userData = { headPivot: head, legs, leftArm, rightArm, time: 0 };
  mergeStatic(root, `rival:${team}:${prop}`, [head, ...legs, leftArm, rightArm]);
  return root;
}

export function warmUpRivals(): THREE.Object3D[] {
  return TEAMS.flatMap((_, team) => PROPS.map((prop) => createRival(team, prop)));
}
