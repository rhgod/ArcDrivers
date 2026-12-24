import * as THREE from 'three';
import type { Character } from '../game/Characters.ts';
import { mergeStatic } from './MergeStatic.ts';
import { sharedBox, sharedCylinder, sharedPlane, sharedTorus } from './SharedGeometry.ts';

const BEAM_HEIGHT = 9;
const BEAM_SETBACK = 1.2; // Keeps the light column behind the contours, so it never tints them
const ITEM_HEIGHT = 1.55;
const PICKUP_SCALE = 0.8;
// The item grows while it is far up the road, where it would otherwise be a few pixels wide
const FAR_BOOST = { from: 10, over: 50, extra: 0.9 };

// Fog is off on every pickup material: the item has to read from the far end of the road
/** Unlit, for lenses, lamps and printed marks. Colours live in the vertices, so a model merges into few draw calls. */
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
/** Lit from within a little, so night does not swallow the colour. */
const PAINT = new THREE.MeshLambertMaterial({ vertexColors: true, fog: false });
PAINT.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vColor.rgb * 0.32;',
  );
};

/**
 * Inside-out copies that show as a contour. Their depth is pushed back, so a contour never draws over another part
 * of the same item: only the outer silhouette stays lined.
 */
function contour(color: number, push: number): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, fog: false, toneMapped: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 pushed = projectionMatrix * (mvPosition - vec4(0.0, 0.0, ${push.toFixed(2)} * length(modelViewMatrix[0].xyz), 0.0));
      gl_Position.z = pushed.z / pushed.w * gl_Position.w;`);
  };
  material.customProgramCacheKey = () => `pickup-contour-${push}`;
  return material;
}

// A white sticker edge inside a dark one: the pair stands out on a bright sky, on the beam and at night
const CONTOURS = [
  { width: 0.06, material: contour(0xffffff, 0.8) },
  { width: 0.1, material: contour(0x14161c, 1.0) },
];

const colored = new Map<string, THREE.BufferGeometry>();
const extrusions = new Map<string, THREE.BufferGeometry>();
const prints = new Map<string, THREE.MeshBasicMaterial>();
const beams = new Map<string, THREE.MeshBasicMaterial>();
const glows = new Map<string, THREE.MeshBasicMaterial>();
let beamTexture: THREE.CanvasTexture | null = null;

/** A cached copy of a shared geometry with one colour written into its vertices. */
function tint(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const key = `${geometry.uuid}:${color}`;
  let result = colored.get(key);
  if (!result) {
    result = geometry.clone();
    const { r, g, b } = new THREE.Color(color);
    const count = result.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    result.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    result.computeBoundingBox();
    colored.set(key, result);
  }
  return result;
}

/** A box with rounded corners seen from the front, centred, with a small bevel towards the faces. */
function slab(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  const key = `${width},${height},${depth},${radius}`;
  let geometry = extrusions.get(key);
  if (!geometry) {
    const bevel = Math.min(0.05, depth / 4, radius / 2);
    const w = width / 2 - bevel;
    const h = height / 2 - bevel;
    const r = Math.max(0.01, radius - bevel);
    const shape = new THREE.Shape()
      .moveTo(-w + r, -h)
      .lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r)
      .lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h)
      .lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r)
      .lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6,
    });
    geometry.translate(0, 0, bevel - depth / 2);
    extrusions.set(key, geometry);
  }
  return geometry;
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A material drawn once on a canvas, for lettering and banknotes. */
function print(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.MeshBasicMaterial {
  let material = prints.get(key);
  if (!material) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d')!);
    material = new THREE.MeshBasicMaterial({ map: toTexture(canvas), alphaTest: 0.5, fog: false, toneMapped: false });
    prints.set(key, material);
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

/** Column of light that fades towards the sky. Only its far wall is drawn, so it never tints the item inside. */
function beam(color: string): THREE.MeshBasicMaterial {
  let material = beams.get(color);
  if (!material) {
    if (!beamTexture) {
      const canvas = document.createElement('canvas');
      canvas.width = 4;
      canvas.height = 128;
      const ctx = canvas.getContext('2d')!;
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

type Placement = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };

function place(mesh: THREE.Mesh, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 }: Placement): THREE.Mesh {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
}

/** A lit part with the contour round it. */
function addPart(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number, at: Placement = {}): void {
  const painted = tint(geometry, color);
  parent.add(place(new THREE.Mesh(painted, PAINT), at));
  const size = painted.boundingBox!.getSize(new THREE.Vector3());
  for (const { width, material } of CONTOURS) {
    const shell = place(new THREE.Mesh(painted, material), at);
    shell.scale.set(1 + 2 * width / size.x, 1 + 2 * width / size.y, 1 + 2 * width / size.z);
    parent.add(shell);
  }
}

/** A small lit part that sits on another one, so it needs no contour of its own. */
function addDetail(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number, at: Placement = {}): void {
  parent.add(place(new THREE.Mesh(tint(geometry, color), PAINT), at));
}

function addGlow(parent: THREE.Group, geometry: THREE.BufferGeometry, color: number, at: Placement = {}): void {
  parent.add(place(new THREE.Mesh(tint(geometry, color), GLOW), at));
}

const FACING = { rx: Math.PI / 2 };

/** A disc that faces the player. */
const disc = (radius: number, depth: number) => sharedCylinder(radius, radius, depth, 24);

/** Alper's action camera: squat black body, front screen, big square-framed lens, red record button, mount fingers. */
function createCamera(): THREE.Group {
  const g = new THREE.Group();
  addPart(g, slab(1.95, 1.4, 0.66, 0.2), 0x30353f);
  addPart(g, slab(0.5, 0.2, 0.36, 0.07), 0xff2a3c, { x: -0.5, y: 0.74 }); // Record button
  for (const x of [-0.2, 0.2]) addPart(g, slab(0.18, 0.34, 0.34, 0.08), 0x30353f, { x, y: -0.8 });

  addDetail(g, slab(0.98, 0.98, 0.2, 0.22), 0x161a22, { x: 0.38, y: 0.02, z: 0.38 });
  addDetail(g, disc(0.42, 0.14), 0xc7ced8, { x: 0.38, y: 0.02, z: 0.5, ...FACING });
  addDetail(g, disc(0.34, 0.16), 0x0b0e14, { x: 0.38, y: 0.02, z: 0.52, ...FACING });
  addGlow(g, disc(0.25, 0.04), 0x2b8fff, { x: 0.38, y: 0.02, z: 0.6, ...FACING });
  addGlow(g, disc(0.13, 0.04), 0x0f2f66, { x: 0.38, y: 0.02, z: 0.62, ...FACING });
  addGlow(g, disc(0.07, 0.04), 0xffffff, { x: 0.29, y: 0.12, z: 0.64, ...FACING });

  addDetail(g, slab(0.66, 0.7, 0.06, 0.08), 0xc7ced8, { x: -0.5, y: 0.06, z: 0.34 });
  addGlow(g, slab(0.56, 0.6, 0.04, 0.05), 0x7fd8ff, { x: -0.5, y: 0.06, z: 0.37 });
  addGlow(g, disc(0.1, 0.02), 0xff2a3c, { x: -0.64, y: 0.22, z: 0.4, ...FACING });
  addGlow(g, sharedBox(0.3, 0.06, 0.02), 0xffffff, { x: -0.47, y: -0.14, z: 0.4 });
  addGlow(g, sharedBox(0.56, 0.08, 0.02), 0xc7ced8, { x: -0.5, y: -0.5, z: 0.34 });
  g.rotation.z = -0.08;
  return g;
}

/** Evenly spaced cream dashes of thread along a straight seam. */
function stitch(g: THREE.Group, x0: number, y0: number, x1: number, y1: number, z: number): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const count = Math.max(1, Math.round(length / 0.14));
  const angle = Math.atan2(y1 - y0, x1 - x0);
  // The groove the thread sits in, so cream still shows on light leather
  addDetail(g, sharedBox(length + 0.06, 0.08, 0.012), 0x9c673a, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: z - 0.008, rz: angle });
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    addGlow(g, sharedBox(0.09, 0.042, 0.02), 0xfff6dc, { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, z, rz: angle });
  }
}

/**
 * Börta's IQOS: an upright device in a tan leather sleeve sewn with cream thread, with a TEREA stick in its top.
 * Proportions follow the real pair (a stick about a quarter as wide as the device), a little thicker to stay visible.
 */
function createHeatStick(): THREE.Group {
  const g = new THREE.Group();
  const leather = 0xdca66c;
  const front = 0.29;

  // Device: the part standing clear of the sleeve
  addPart(g, slab(0.76, 0.8, 0.42, 0.18), 0x49545f, { y: 0.27 });
  addDetail(g, slab(0.78, 0.09, 0.44, 0.04), 0xd8b98c, { y: 0.58 }); // Metal collar
  addDetail(g, sharedCylinder(0.17, 0.17, 0.06, 20), 0x20262e, { y: 0.69 });

  // TEREA: white paper, a teal flavour band and the mouth end
  addPart(g, sharedCylinder(0.125, 0.125, 0.66, 20), 0xf7f4ec, { y: 1.0 });
  addDetail(g, sharedCylinder(0.129, 0.129, 0.17, 20), 0x17a7a0, { y: 0.98 });
  addDetail(g, sharedCylinder(0.128, 0.128, 0.025, 20), 0xd8b98c, { y: 1.1 });
  addDetail(g, sharedCylinder(0.128, 0.128, 0.025, 20), 0xd8b98c, { y: 0.86 });
  addGlow(g, sharedCylinder(0.085, 0.085, 0.01, 16), 0xd9c7a0, { y: 1.335 });

  // Sleeve, a darker welt round its mouth and the seams
  addPart(g, slab(0.96, 1.36, 0.56, 0.22), leather, { y: -0.52 });
  addDetail(g, slab(0.98, 0.11, 0.58, 0.05), 0xaa7040, { y: 0.14 });
  stitch(g, -0.36, -1.05, -0.36, -0.02, front);
  stitch(g, 0.36, -1.05, 0.36, -0.02, front);
  stitch(g, -0.33, -1.07, 0.33, -1.07, front);
  stitch(g, -0.33, 0.02, 0.33, 0.02, front);

  // Strap with a snap, holding the device in
  addDetail(g, slab(0.22, 0.44, 0.09, 0.09), 0xaa7040, { y: 0.14, z: 0.31 });
  addDetail(g, disc(0.075, 0.06), 0xe8cf9c, { y: 0.02, z: 0.36, ...FACING });

  const mark = print('iqos', 256, 96, (ctx) => {
    ctx.fillStyle = '#5e3414';
    ctx.font = '900 84px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IQOS', 128, 52);
  });
  g.add(place(new THREE.Mesh(sharedPlane(0.68, 0.255), mark), { y: -0.56, z: front }));

  g.rotation.z = -0.2;
  g.position.y = -0.1;
  return g;
}

/** Burak's dumbbell: round black plates with a bright rim, collars and a knurled chrome bar. */
function createDumbbell(): THREE.Group {
  const g = new THREE.Group();
  const across = { rz: Math.PI / 2 };
  addPart(g, sharedCylinder(0.13, 0.13, 2.3, 16), 0xd5dde6, across);
  for (const x of [-0.14, 0, 0.14]) addDetail(g, sharedCylinder(0.15, 0.15, 0.08, 16), 0x8d98a6, { x, ...across });
  for (const side of [-1, 1]) {
    addPart(g, sharedCylinder(0.66, 0.66, 0.24, 24), 0x2c313b, { x: side * 0.58, ...across });
    addPart(g, sharedCylinder(0.5, 0.5, 0.2, 24), 0x2c313b, { x: side * 0.83, ...across });
    addDetail(g, sharedCylinder(0.675, 0.675, 0.08, 24), 0xffc928, { x: side * 0.58, ...across });
    addDetail(g, sharedCylinder(0.515, 0.515, 0.07, 24), 0xffc928, { x: side * 0.83, ...across });
    addDetail(g, sharedCylinder(0.24, 0.24, 0.14, 6), 0xd5dde6, { x: side * 0.99, ...across }); // Lock nut
  }
  g.rotation.z = 0.42;
  return g;
}

/** A simple banknote in the colours of the real lira notes, without their portraits. */
function banknote(value: string, paper: string, ink: string): THREE.MeshBasicMaterial {
  return print(`note-${value}`, 256, 128, (ctx) => {
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.strokeRect(9, 9, 238, 110);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(96, 72, 38, 40, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 62px sans-serif';
    ctx.fillText('₺', 96, 75);
    ctx.font = '900 66px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(value, 188, 74);
    // Repeated along the top edge, which is all that shows of the notes behind
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px "Arial Narrow", Arial, sans-serif';
    ctx.fillText(value, 218, 32);
  });
}

/** Umut's money: a fan of lira notes, the 200 in front on its bank band. */
function createMoney(): THREE.Group {
  const g = new THREE.Group();
  const notes = [
    { value: '50', paper: '#f08a3c', ink: '#7a3206', side: 0xb8621f, rz: 0.66, z: -0.26 },
    { value: '100', paper: '#4d8fe0', ink: '#0f2f66', side: 0x2c5fa6, rz: 0.3, z: -0.1 },
    { value: '200', paper: '#b566c4', ink: '#4a1259', side: 0x83398f, rz: -0.08, z: 0.1 },
  ];
  for (const note of notes) {
    const wad = new THREE.Group();
    // Fanned about a point near the lower left corner, like notes held in a hand
    addPart(wad, sharedBox(1.85, 0.94, 0.12), note.side, { x: 0.8 });
    wad.add(place(new THREE.Mesh(sharedPlane(1.85, 0.94), banknote(note.value, note.paper, note.ink)), { x: 0.8, z: 0.066 }));
    wad.position.set(-0.8, -0.2, note.z);
    wad.rotation.z = note.rz;
    g.add(wad);
  }
  addDetail(g, sharedBox(0.24, 1.0, 0.2), 0xf6f1e3, { x: -0.62, y: -0.16, z: 0.1, rz: -0.08 }); // Bank band
  return g;
}

const ITEMS = {
  alper: { create: createCamera, size: 1.05, sway: 0.5 },
  borta: { create: createHeatStick, size: 1.15, sway: 0.45 },
  burak: { create: createDumbbell, size: 1.15, sway: 0.3 }, // Turned further it reads as two rings
  umut: { create: createMoney, size: 1.12, sway: 0.4 },
};

/** A big outlined item over a glowing ring, with a light column for spotting it from afar. */
export function createPickup(char: Character): THREE.Group {
  const g = new THREE.Group();
  const { create, size, sway } = ITEMS[char.id];
  const model = create();
  mergeStatic(model, `pickup-${char.id}`);
  const core = new THREE.Group(); // Sways, while the model keeps its own tilt
  core.add(model);
  g.add(core);

  const ring = new THREE.Mesh(sharedTorus(1.25, 0.1, 8, 32), glow(char.stageColor));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  g.add(ring);

  const column = new THREE.Mesh(sharedCylinder(1.05, 1.25, BEAM_HEIGHT, 24), beam(char.stageColor));
  column.position.set(0, BEAM_HEIGHT / 2, -BEAM_SETBACK);
  g.add(column);

  g.scale.setScalar(PICKUP_SCALE);
  g.userData = { core, ring, size, sway };
  animatePickup(g, 0);
  return g;
}

/** Sways instead of spinning, so the recognisable side always faces the player. */
export function animatePickup(pickup: THREE.Group, time: number): void {
  const { core, ring, size, sway } = pickup.userData as {
    core: THREE.Group; ring: THREE.Mesh; size: number; sway: number;
  };
  const far = THREE.MathUtils.clamp((-pickup.position.z - FAR_BOOST.from) / FAR_BOOST.over, 0, 1);
  core.scale.setScalar(size * (1 + far * FAR_BOOST.extra));
  core.rotation.y = Math.sin(time * 2.6) * sway;
  core.position.y = ITEM_HEIGHT + far * 0.7 + Math.sin(time * 4) * 0.12;
  ring.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
}
