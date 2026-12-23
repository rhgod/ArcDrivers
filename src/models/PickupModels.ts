import * as THREE from 'three';
import type { Character } from '../game/Characters.ts';
import { sharedBox, sharedCylinder, sharedPlane, sharedTorus } from './SharedGeometry.ts';

const OUTLINE = 0.07;
const BEAM_HEIGHT = 9;
const ITEM_HEIGHT = 1.45;

// Fog is off on every pickup material: the item has to read from the far end of the road
const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false, toneMapped: false });
const paints = new Map<number, THREE.MeshLambertMaterial>();
const glows = new Map<string, THREE.MeshBasicMaterial>();
const beams = new Map<string, THREE.MeshBasicMaterial>();
const labels = new Map<string, THREE.SpriteMaterial>();
let billMat: THREE.MeshBasicMaterial | null = null;
let beamTexture: THREE.CanvasTexture | null = null;

/** Lit from within a little, so night does not swallow the colour. */
function paint(color: number): THREE.MeshLambertMaterial {
  let material = paints.get(color);
  if (!material) {
    material = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.4, fog: false });
    paints.set(color, material);
  }
  return material;
}

function glow(color: string): THREE.MeshBasicMaterial {
  let material = glows.get(color);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false });
    glows.set(color, material);
  }
  return material;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return [canvas, canvas.getContext('2d')!];
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Column of light that fades towards the sky. Only its far wall is drawn, so it never tints the item inside. */
function beam(color: string): THREE.MeshBasicMaterial {
  let material = beams.get(color);
  if (!material) {
    if (!beamTexture) {
      const [canvas, ctx] = makeCanvas(4, 128);
      const fade = ctx.createLinearGradient(0, 0, 0, 128);
      fade.addColorStop(0, 'rgba(255, 255, 255, 0)');
      fade.addColorStop(1, 'rgba(255, 255, 255, .75)');
      ctx.fillStyle = fade;
      ctx.fillRect(0, 0, 4, 128);
      beamTexture = toTexture(canvas);
    }
    material = new THREE.MeshBasicMaterial({
      color, map: beamTexture, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, toneMapped: false,
    });
    beams.set(color, material);
  }
  return material;
}

/** Slanted poster tag, like the ones in the menus. */
function label(text: string, color: string): THREE.SpriteMaterial {
  let material = labels.get(text);
  if (!material) {
    const [canvas, ctx] = makeCanvas(512, 160);
    ctx.fillStyle = '#0a0a0c';
    ctx.beginPath();
    ctx.moveTo(34, 12); ctx.lineTo(506, 4); ctx.lineTo(478, 150); ctx.lineTo(6, 156);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(28, 132, 440, 12);
    ctx.fillStyle = '#f6f4ee';
    ctx.font = "900 112px 'Barlow Condensed', sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 76, 420);
    material = new THREE.SpriteMaterial({ map: toTexture(canvas), transparent: true, depthWrite: false, fog: false, toneMapped: false });
    labels.set(text, material);
  }
  return material;
}

type Placement = { x?: number; y?: number; z?: number; rx?: number; rz?: number };

/** Adds a part and a slightly larger inside-out copy that shows as a white contour. */
function addPart(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  { x = 0, y = 0, z = 0, rx = 0, rz = 0 }: Placement = {},
  outlined = true,
): void {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, 0, rz);
  parent.add(mesh);
  if (!outlined) return;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  const contour = new THREE.Mesh(geometry, OUTLINE_MAT);
  contour.position.copy(mesh.position);
  contour.rotation.copy(mesh.rotation);
  contour.scale.set(1 + 2 * OUTLINE / size.x, 1 + 2 * OUTLINE / size.y, 1 + 2 * OUTLINE / size.z);
  parent.add(contour);
}

function createCamera(): THREE.Group {
  const g = new THREE.Group();
  const facing = { rx: Math.PI / 2 };
  addPart(g, sharedBox(1.75, 1.3, 0.62), paint(0x3a4350));
  addPart(g, sharedBox(0.42, 0.16, 0.34), paint(0xd92b3a), { x: -0.5, y: 0.72 }); // Shutter button
  addPart(g, sharedCylinder(0.5, 0.5, 0.24, 20), paint(0x14181e), { x: 0.3, y: 0.06, z: 0.4, ...facing });
  addPart(g, sharedCylinder(0.36, 0.36, 0.04, 20), glow('#35c8ff'), { x: 0.3, y: 0.06, z: 0.54, ...facing }, false);
  addPart(g, sharedCylinder(0.13, 0.13, 0.04, 12), glow('#ffffff'), { x: 0.18, y: 0.2, z: 0.57, ...facing }, false);
  addPart(g, sharedBox(0.5, 0.36, 0.04), glow('#f6f4ee'), { x: -0.53, y: -0.3, z: 0.32 }, false);
  addPart(g, sharedCylinder(0.12, 0.12, 0.04, 12), glow('#ff2038'), { x: -0.53, y: 0.3, z: 0.32, ...facing }, false);
  return g;
}

function createHeatStick(): THREE.Group {
  const g = new THREE.Group();
  addPart(g, sharedCylinder(0.34, 0.3, 1.25, 18), paint(0x2f7f9c), { y: -0.42 });
  addPart(g, sharedCylinder(0.355, 0.355, 0.16, 18), paint(0xe0a75a), { y: 0.26 }, false);
  addPart(g, sharedBox(0.12, 0.34, 0.05), glow('#ffffff'), { y: -0.35, z: 0.32 }, false); // Charge light
  addPart(g, sharedCylinder(0.19, 0.19, 0.62, 14), paint(0xf6f2ea), { y: 0.62 });
  addPart(g, sharedCylinder(0.2, 0.2, 0.26, 14), glow('#ff8a2a'), { y: 1.04 });
  g.rotation.z = -0.35;
  return g;
}

function createDumbbell(): THREE.Group {
  const g = new THREE.Group();
  const across = { rz: Math.PI / 2 };
  addPart(g, sharedCylinder(0.13, 0.13, 2.1, 12), paint(0xdfe6ec), across);
  for (const side of [-1, 1]) {
    addPart(g, sharedCylinder(0.68, 0.68, 0.28, 8), paint(0x1f66ff), { x: side * 0.52, ...across });
    addPart(g, sharedCylinder(0.48, 0.48, 0.24, 8), paint(0xffc928), { x: side * 0.8, ...across });
  }
  g.rotation.z = 0.24;
  return g;
}

function createMoney(): THREE.Group {
  const g = new THREE.Group();
  if (!billMat) {
    const [canvas, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#2fae4e';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d9ffd6';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, 232, 104);
    ctx.fillStyle = '#d9ffd6';
    ctx.beginPath();
    ctx.arc(128, 64, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#12602a';
    ctx.font = '900 76px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₺', 128, 68);
    billMat = new THREE.MeshBasicMaterial({ map: toTexture(canvas), fog: false, toneMapped: false });
  }
  for (const [x, y, z, rz] of [[-0.12, 0.2, -0.28, 0.3], [0, 0, 0.12, -0.06]]) {
    const wad = new THREE.Group();
    addPart(wad, sharedBox(1.95, 1.0, 0.26), paint(0x2fae4e));
    addPart(wad, sharedPlane(1.95, 1.0), billMat, { z: 0.135 }, false);
    wad.position.set(x, y, z);
    wad.rotation.z = rz;
    g.add(wad);
  }
  return g;
}

/** A big outlined item over a glowing ring, with a light column and a name tag for reading it from afar. */
export function createPickup(char: Character): THREE.Group {
  const g = new THREE.Group();
  const create = { alper: createCamera, borta: createHeatStick, burak: createDumbbell, umut: createMoney }[char.id];
  const core = new THREE.Group(); // Sways, while the model keeps its own tilt
  core.add(create());
  g.add(core);

  const ring = new THREE.Mesh(sharedTorus(1.25, 0.1, 8, 32), glow(char.stageColor));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  g.add(ring);

  const column = new THREE.Mesh(sharedCylinder(1.05, 1.25, BEAM_HEIGHT, 24), beam(char.stageColor));
  column.position.y = BEAM_HEIGHT / 2;
  g.add(column);

  const tag = new THREE.Sprite(label(char.itemKey.toLocaleUpperCase('en-US'), char.stageColor));
  tag.scale.set(2.7, 0.84, 1);
  tag.position.y = ITEM_HEIGHT + 1.75;
  tag.renderOrder = 1; // In front of the light column
  g.add(tag);

  g.userData = { core, ring };
  animatePickup(g, 0);
  return g;
}

/** Sways instead of spinning, so the recognisable side always faces the player. */
export function animatePickup(pickup: THREE.Group, time: number): void {
  const { core, ring } = pickup.userData as { core: THREE.Group; ring: THREE.Mesh };
  core.rotation.y = Math.sin(time * 2.6) * 0.55;
  core.position.y = ITEM_HEIGHT + Math.sin(time * 4) * 0.12;
  ring.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
}
