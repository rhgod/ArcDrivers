import * as THREE from 'three';
import type { Character } from '../game/Characters.ts';
import { mergeStatic } from './MergeStatic.ts';
import { sharedBox, sharedCylinder, sharedPlane, sharedTorus } from './SharedGeometry.ts';
import { createBelt, createCup, createFood, createLuckyCat } from './SkinModels.ts';
import type { Food } from './SkinModels.ts';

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
 * Börta's IQOS: a slim tan leather case, only as thick as the device inside it, sewn with cream thread, with a TEREA
 * stick coming out of its top.
 */
function createHeatStick(): THREE.Group {
  const g = new THREE.Group();
  const leather = 0xdca66c;
  const trim = 0xaa7040;
  const front = 0.185;

  // TEREA: white paper, a teal flavour band and the mouth end
  addPart(g, sharedCylinder(0.105, 0.105, 0.66, 20), 0xf7f4ec, { y: 0.93 });
  addDetail(g, sharedCylinder(0.109, 0.109, 0.17, 20), 0x17a7a0, { y: 0.97 });
  addDetail(g, sharedCylinder(0.108, 0.108, 0.025, 20), 0xd8b98c, { y: 1.09 });
  addDetail(g, sharedCylinder(0.108, 0.108, 0.025, 20), 0xd8b98c, { y: 0.85 });
  addGlow(g, sharedCylinder(0.07, 0.07, 0.01, 16), 0xd9c7a0, { y: 1.265 });

  // Case, a darker welt round its mouth and the seams
  addPart(g, slab(0.66, 1.7, 0.34, 0.2), leather, { y: -0.23 });
  addDetail(g, slab(0.68, 0.11, 0.36, 0.05), trim, { y: 0.54 });
  addDetail(g, sharedCylinder(0.13, 0.13, 0.04, 20), 0x5e3a1e, { y: 0.63 }); // Opening for the stick
  stitch(g, -0.23, -0.92, -0.23, 0.42, front);
  stitch(g, 0.23, -0.92, 0.23, 0.42, front);
  stitch(g, -0.2, -0.95, 0.2, -0.95, front);
  stitch(g, -0.2, 0.44, 0.2, 0.44, front);

  // Flap with a snap, closing the mouth
  addDetail(g, slab(0.18, 0.36, 0.08, 0.08), trim, { y: 0.47, z: 0.2 });
  addDetail(g, disc(0.065, 0.06), 0xe8cf9c, { y: 0.37, z: 0.245, ...FACING });

  const mark = print('iqos', 256, 96, (ctx) => {
    ctx.fillStyle = '#5e3414';
    ctx.font = '900 84px "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IQOS', 128, 52);
  });
  g.add(place(new THREE.Mesh(sharedPlane(0.62, 0.232), mark), { y: -0.26, z: front, rz: Math.PI / 2 }));

  g.rotation.z = -0.22;
  g.position.y = -0.08;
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

/**
 * The face of a hundred dollar note: pale paper and dark green line work, which stand out on the saturated green of
 * the beam. A rosette stands where the portrait is.
 */
function banknote(): THREE.MeshBasicMaterial {
  return print('note-dollar', 512, 256, (ctx) => {
    const dark = '#14502c';
    ctx.fillStyle = '#cfe6b8';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = dark;
    // Waves of thin lines across the paper
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    for (let y = 24; y < 256; y += 16) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 8) ctx.lineTo(x, y + Math.sin(x / 38 + y / 30) * 9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 496, 240);
    ctx.lineWidth = 3;
    ctx.strokeRect(25, 25, 462, 206);
    // Rosette in its oval frame
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(196, 128, 76, 94, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cfe6b8';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(196, 128, 66, 24, (i * Math.PI) / 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = dark;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 54px Georgia, "Times New Roman", serif';
    ctx.fillText('100', 72, 62);
    ctx.fillText('100', 72, 196);
    ctx.font = '900 150px Georgia, "Times New Roman", serif';
    ctx.fillText('$', 408, 134);
  });
}

/** A bank bundle: many paper edges between two printed faces, held by a paper band. */
function bundle(): THREE.Group {
  const wad = new THREE.Group();
  addPart(wad, sharedBox(2.0, 1.02, 0.34), 0xdcebc9);
  for (const z of [-0.11, -0.04, 0.03, 0.1]) addDetail(wad, sharedBox(2.01, 1.03, 0.022), 0x4e8a55, { z });
  addDetail(wad, sharedBox(2.01, 1.03, 0.04), 0x4e8a55, { z: 0.155 });
  wad.add(place(new THREE.Mesh(sharedPlane(2.0, 1.02), banknote()), { z: 0.177 }));
  addDetail(wad, sharedBox(0.3, 1.07, 0.4), 0xfbf7ea, { x: 0.06 }); // Bank band
  addGlow(wad, sharedBox(0.045, 1.07, 0.01), 0xd9a827, { x: -0.03, z: 0.205 });
  addGlow(wad, sharedBox(0.045, 1.07, 0.01), 0xd9a827, { x: 0.15, z: 0.205 });
  return wad;
}

/** Umut's money: two bundles of dollars, one leaning on the other. */
function createMoney(): THREE.Group {
  const g = new THREE.Group();
  const back = bundle();
  back.position.set(0.14, 0.34, -0.36);
  back.rotation.z = 0.2;
  const top = bundle();
  top.position.set(-0.06, -0.1, 0.08);
  top.rotation.z = -0.07;
  g.add(back, top);
  g.rotation.set(0.1, -0.22, 0.05);
  return g;
}

const ITEMS = {
  alper: { create: createCamera, size: 1.05, sway: 0.5 },
  borta: { create: createHeatStick, size: 1.2, sway: 0.45 },
  burak: { create: createDumbbell, size: 1.15, sway: 0.3 }, // Turned further it reads as two rings
  umut: { create: createMoney, size: 1.12, sway: 0.4 },
};

/** A skin's object, repainted and outlined like the other pickups and blown up to their size. */
function skinItem(source: THREE.Group, span: number, tilt: number): THREE.Group {
  source.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(source);
  const middle = bounds.getCenter(new THREE.Vector3());
  const extent = bounds.getSize(new THREE.Vector3());
  const scale = span / Math.max(extent.x, extent.y, extent.z);
  const g = new THREE.Group();
  source.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const colour = (part.material as THREE.MeshLambertMaterial).color.getHex();
    const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
    geometry.translate(-middle.x, -middle.y, -middle.z).scale(scale, scale, scale);
    geometry.computeBoundingBox();
    const own = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    geometry.translate(-own.x, -own.y, -own.z);
    const at = { x: own.x, y: own.y, z: own.z };
    // Only the big parts are outlined; lines round sprinkles and rivets would be all there is to see
    if (Math.max(size.x, size.y, size.z) > 0.6) addPart(g, geometry, colour, at);
    else addDetail(g, geometry, colour, at);
  });
  g.rotation.x = tilt; // Flat things lean towards the player
  return g;
}

const SKIN_ITEMS = {
  alper: { create: (food: Food) => skinItem(createFood(food), 2.0, food === 'burger' ? 0.25 : 0.8), size: 1.1, sway: 0.5 },
  borta: { create: () => skinItem(createLuckyCat(), 2.0, 0), size: 1.15, sway: 0.45 },
  burak: { create: () => skinItem(createBelt(), 2.8, 0.1), size: 1.1, sway: 0.3 },
  umut: { create: () => skinItem(createCup(), 2.0, 0.1), size: 1.15, sway: 0.4 },
};

/**
 * A big outlined item over a glowing ring, with a light column for spotting it from afar. With `outfit` it is the
 * skin's object instead of the driver's own; `food` picks which one the cook collects.
 */
export function createPickup(char: Character, { outfit = false, food = 'pizza' }: { outfit?: boolean; food?: Food } = {}): THREE.Group {
  const g = new THREE.Group();
  const { create, size, sway } = outfit ? SKIN_ITEMS[char.id] : ITEMS[char.id];
  const model = create(food);
  mergeStatic(model, outfit ? `pickup-skin-${char.id}${char.id === 'alper' ? `-${food}` : ''}` : `pickup-${char.id}`);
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
