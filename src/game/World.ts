import * as THREE from 'three';
import { setHeadlightBeams } from '../models/ProceduralVehicles.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SLOW_FRAME_MS = 20; // Under 50 FPS
const RESOLUTION_SAMPLE_MS = 2000;
const LATE_FRAME_MS = 25; // A 60 Hz screen that missed a beat takes 33
const LATE_SHARE = 0.15; // Stutter shows long before the average gets slow
const ROAD_HALF_VIEW = 5.3; // Three lanes and a kerb, in road units from the middle

export type MapId = 'night' | 'day';

type Building = { x: number; z: number; w: number; h: number; d: number; facade: number };

type MapLook = {
  sky: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  facades: THREE.CanvasTexture[];
  fog: number;
  fogDensity: number;
  ground: number;
  curb: number;
  hemi: [sky: number, ground: number, intensity: number];
  sun: [color: number, intensity: number];
};

function makeRoadTexture(day = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich night asphalt base
  ctx.fillStyle = day ? '#6d7278' : '#242b33';
  ctx.fillRect(0, 0, 512, 512);

  // Fast asphalt grain
  for (let i = 0; i < 4500; i++) {
    const shade = (day ? 94 : 28) + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 6})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // Subtle tire wear bands per lane
  ctx.fillStyle = 'rgba(12,16,22,0.22)';
  for (const x of [92, 256, 420]) {
    ctx.fillRect(x - 42, 0, 22, 512);
    ctx.fillRect(x + 20, 0, 22, 512);
  }

  // Edge solid white lines
  ctx.fillStyle = 'rgba(225,232,238,0.85)';
  ctx.fillRect(10, 0, 6, 512);
  ctx.fillRect(496, 0, 6, 512);

  // Dashed lane divider lines (3 lanes across 13.2m => 1/3 and 2/3)
  ctx.fillStyle = 'rgba(218,226,232,0.78)';
  for (const lx of [171, 341]) {
    for (let y = 20; y < 512; y += 128) {
      ctx.fillRect(lx - 3, y, 6, 72);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  tex.anisotropy = 4;
  return tex;
}

function makeBuildingTexture(seed: number, day = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bases = day ? ['#e9b872', '#d98b73', '#efe3c8'] : ['#1a222e', '#1f2632', '#232934'];
  ctx.fillStyle = bases[seed % bases.length];
  ctx.fillRect(0, 0, 128, 256);

  // Subtle horizontal floor bands
  ctx.fillStyle = day ? 'rgba(255,255,255,0.4)' : 'rgba(8,12,18,0.35)';
  for (let y = 0; y < 256; y += 22) ctx.fillRect(0, y, 128, 3);

  const warm = '#ffcf86';
  const cool = '#7fd4f0';
  const soft = '#ffe3b3';
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 5; col++) {
      const h = (row * 31 + col * 17 + seed * 13) % 10;
      if (day) {
        // Shutters around plain glass, a few of them open
        ctx.fillStyle = h < 4 ? '#f7f2e4' : '#5d7f86';
        ctx.fillRect(7 + col * 23, 8 + row * 22, 19, 12);
        ctx.fillStyle = h % 3 ? '#4f7187' : '#8fb8c9';
      } else if (h < 3) {
        ctx.fillStyle = '#0f151e';
      } else if (h === 9) {
        ctx.fillStyle = cool;
      } else if (h % 2 === 0) {
        ctx.fillStyle = warm;
      } else {
        ctx.fillStyle = soft;
      }
      ctx.fillRect(10 + col * 23, 8 + row * 22, 13, 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLightPoolTexture(color = 'rgba(255,176,96,0.34)') {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, color);
  g.addColorStop(0.55, 'rgba(255,160,80,0.10)');
  g.addColorStop(1, 'rgba(255,160,80,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#0b1420');
  g.addColorStop(0.48, '#142334');
  g.addColorStop(0.76, '#262f42');
  g.addColorStop(0.92, '#3d2f3c');
  g.addColorStop(1, '#1a202c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDaySkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, '#2f93d8');
  g.addColorStop(1, '#bfe4ee');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);

  ctx.fillStyle = '#fff6d2';
  ctx.beginPath();
  ctx.arc(630, 70, 34, 0, Math.PI * 2);
  ctx.fill();
  // Flat, hard-edged clouds to match the low-poly city
  for (const [x, y, size] of [[380, 60, 1], [505, 128, 0.7], [760, 110, 0.9], [170, 100, 1.1], [900, 50, 0.8]]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const [dx, dy, r] of [[-34, 0, 17], [-8, -12, 25], [24, -4, 19], [44, 4, 11]]) {
      ctx.moveTo(x + (dx + r) * size, y + dy * size);
      ctx.arc(x + dx * size, y + dy * size, r * size, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.fillStyle = '#d9ecf3';
    ctx.fillRect(x - 46 * size, y + 8 * size, 98 * size, 7 * size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


/** Poster-like backdrop: flat colour, hard rays behind the character, halftone dots and torn black shapes. */
function makeStageTexture(colors: string[], shot = false): THREE.CanvasTexture {
  const w = 1280;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const polygon = (fill: string, points: number[][]): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };

  // One slanted band per colour, spread across the part the characters stand in
  const paintBands = (): void => {
    colors.forEach((color, i) => {
      const left = i ? 520 + i * 185 : -h;
      polygon(color, [[left + 90, 0], [w + h, 0], [w + h, h], [left - 90, h]]);
    });
  };
  paintBands();

  // Uneven rays from behind the character
  const cx = shot ? 640 : 860;
  const cy = shot ? 300 : 400;
  for (let i = 0; i < 18; i++) {
    const angle = i * (Math.PI / 9) + Math.sin(i * 7.3) * 0.06;
    const spread = 0.05 + (i % 3) * 0.022;
    polygon('rgba(0,0,0,0.2)', [
      [cx, cy],
      [cx + Math.cos(angle - spread) * 1500, cy + Math.sin(angle - spread) * 1500],
      [cx + Math.cos(angle + spread) * 1500, cy + Math.sin(angle + spread) * 1500],
    ]);
  }

  // Halftone, growing toward the top right corner
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  for (let row = 0; row < 24; row++) {
    for (let col = 0; col < 40; col++) {
      const x = 660 + col * 17 + (row % 2) * 8.5;
      const y = row * 15;
      const radius = ((x - 660) / 620) * 8 - (y / 340) * 8;
      if (radius <= 0.6) continue;
      ctx.beginPath();
      ctx.arc(x, y, Math.min(radius, 8), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Cinematic shots keep the road, so they only need the sky
  if (!shot) {
    // Jagged burst framing the character
    const burst = (scale: number): number[][] => Array.from({ length: 26 }, (_, i) => {
      const angle = (i / 26) * Math.PI * 2;
      const reach = (i % 2 ? 0.7 : 1 + Math.sin(i * 5.1) * 0.14) * scale;
      return [cx + Math.cos(angle) * 390 * reach, cy + Math.sin(angle) * 300 * reach];
    });
    polygon('#0a0a0c', burst(1.1));
    polygon('#f6f4ee', burst(1));
    ctx.save();
    ctx.beginPath();
    burst(0.86).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.clip();
    paintBands();
    ctx.restore();

    // Torn black slab behind the roster and a floor wedge
    polygon('#f6f4ee', [[0, 0], [566, 0], [418, 330], [472, 344], [300, 720], [0, 720]]);
    polygon('#0a0a0c', [[0, 0], [546, 0], [396, 338], [450, 352], [282, 720], [0, 720]]);
    polygon('#0a0a0c', [[420, 720], [1280, 560], [1280, 720]]);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ultra-fast city world with a night and a day look (same geometry, swapped textures and colours):
 * - Zero dynamic PointLights (no shader recompilation stutter, 10-30x faster shading)
 * - Zero post-processing BloomPass / ShadowMap (direct renderer.render + baked decals)
 * - Procedural building facade textures (1 draw call per building instead of 40+)
 * - Scrolling road texture (1 draw call for asphalt + all lane lines)
 */
export class World {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  environment: THREE.Group;
  map: MapId = 'night';
  looks: Record<MapId, MapLook>;
  hemi!: THREE.HemisphereLight;
  sun!: THREE.DirectionalLight;
  roadMat!: THREE.MeshLambertMaterial;
  curbMat!: THREE.MeshLambertMaterial;
  groundMat!: THREE.MeshBasicMaterial;
  facadeMats!: THREE.MeshLambertMaterial[];
  nightProps: THREE.Object3D[] = [];
  dayProps: THREE.Object3D[] = [];
  stageTextures: Map<string, THREE.CanvasTexture>;
  cityGroup!: THREE.Group;
  city!: Building[];
  facades!: THREE.InstancedMesh[];
  roofs!: THREE.InstancedMesh;
  lamps!: { side: number; z: number; tone: number }[];
  posts!: THREE.InstancedMesh[]; // Poles, bulbs and light pools share their places
  trunks!: THREE.InstancedMesh;
  crowns!: THREE.InstancedMesh[];
  pullback = 1; // How much further back the driving camera sits on tall windows
  maxPixelRatio = 1.5; // High-DPI screens gain little beyond this
  sampledFrames = 0;
  sampledMs = 0;
  lateFrames = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.looks = {
      night: {
        sky: makeSkyTexture(),
        road: makeRoadTexture(),
        facades: [0, 1, 2].map((seed) => makeBuildingTexture(seed)),
        fog: 0x16202c,
        fogDensity: 0.0082,
        ground: 0x0f1620,
        curb: 0x353f49,
        hemi: [0xbcd8f0, 0x2a3340, 1.45],
        sun: [0xffe7cb, 1.55],
      },
      day: {
        sky: makeDaySkyTexture(),
        road: makeRoadTexture(true),
        facades: [0, 1, 2].map((seed) => makeBuildingTexture(seed, true)),
        fog: 0xbfe4ee,
        fogDensity: 0.0055,
        ground: 0x7fa653,
        curb: 0xc9c4b6,
        hemi: [0xe6f5ff, 0x8a8f76, 2.1],
        sun: [0xfff0cf, 2.7],
      },
    };
    this.stageTextures = new Map();
    this.environment = new THREE.Group();
    this.scene.add(this.environment);
    this.scene.fog = new THREE.FogExp2(0, 0);

    this.camera = new THREE.PerspectiveCamera(57, window.innerWidth / window.innerHeight, 0.2, 210);
    this.camera.position.set(0, 5.2, 11.5);
    this.camera.lookAt(0, 1.1, -12);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(this.getPixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.addLighting();
    this.addRoad();
    this.addCity();
    this.setMap('night');

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
  }

  addLighting() {
    // Only 2 ultra-cheap global lights total in the entire scene!
    this.hemi = new THREE.HemisphereLight();
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight();
    this.sun.position.set(-10, 18, 12);
    this.scene.add(this.sun);
    // Subtle opposite rim fill (very cheap directional) so cars & drivers pop cleanly
    const rim = new THREE.DirectionalLight(0x6fa8dc, 0.65);
    rim.position.set(12, 8, -14);
    this.scene.add(rim);
  }

  addRoad() {
    this.roadMat = new THREE.MeshLambertMaterial({ map: this.looks.night.road });
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(13.2, 200),
      this.roadMat,
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, -0.02, -62);
    this.environment.add(asphalt);

    // Curbs & guardrails (shared material & geometry)
    this.curbMat = new THREE.MeshLambertMaterial();
    const railMat = new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.55 });
    const curbGeom = new THREE.BoxGeometry(1.1, 0.24, 200);
    const railGeom = new THREE.BoxGeometry(0.12, 0.08, 200);

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeom, this.curbMat);
      curb.position.set(side * 7.1, 0.02, -62);
      this.environment.add(curb);

      const rail = new THREE.Mesh(railGeom, railMat);
      rail.position.set(side * 6.55, 0.24, -62);
      this.environment.add(rail);
    }

    // Flat surrounding ground
    this.groundMat = new THREE.MeshBasicMaterial();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 320),
      this.groundMat,
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.18, -70);
    this.environment.add(ground);
  }

  addCity() {
    this.cityGroup = new THREE.Group();
    this.environment.add(this.cityGroup);
    this.addBuildings();
    this.addStreet();
  }

  /** One instanced mesh per facade and one for the roofs: 24 buildings for four draw calls. */
  addBuildings(): void {
    // Only 3 shared procedural building textures!
    this.facadeMats = this.looks.night.facades.map((map) => new THREE.MeshLambertMaterial({ map }));
    const { facadeMats } = this;
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const roofGeom = new THREE.ConeGeometry(Math.SQRT1_2 * 1.12, 1, 4);
    roofGeom.rotateY(Math.PI / 4);
    const roofMat = new THREE.MeshLambertMaterial({ color: 0xc4553a, flatShading: true });

    this.city = [];
    for (let i = 0; i < 12; i++) {
      for (const side of [-1, 1]) {
        this.city.push({
          x: side * (13.8 + (i % 3) * 2.5),
          z: 34 - i * 16,
          w: 7 + ((i * 5) % 5),
          h: 13 + ((i * 11 + (side > 0 ? 7 : 0)) % 24),
          d: 10 + ((i * 3) % 4),
          facade: (i + (side > 0 ? 1 : 0)) % facadeMats.length,
        });
      }
    }
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; // Its bounds would be those of where the buildings first stood
      this.cityGroup.add(mesh);
      return mesh;
    };
    this.facades = facadeMats.map((material, facade) => instanced(unitBox, material, this.city.filter((b) => b.facade === facade).length));
    this.roofs = instanced(roofGeom, roofMat, this.city.length);
    this.dayProps.push(this.roofs);
    this.placeBuildings();
  }

  /** Nearest first, so the graphics chip can skip the pixels of the buildings behind. */
  placeBuildings(): void {
    this.city.sort((a, b) => b.z - a.z);
    const matrix = new THREE.Matrix4();
    const used = this.facades.map(() => 0);
    this.city.forEach(({ x, z, w, h, d, facade }, i) => {
      matrix.makeScale(w, h, d).setPosition(x, h / 2 - 0.15, z);
      this.facades[facade].setMatrixAt(used[facade]++, matrix);
      matrix.makeScale(w, 3, d).setPosition(x, h + 1.35, z);
      this.roofs.setMatrixAt(i, matrix);
    });
    for (const mesh of [...this.facades, this.roofs]) mesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Streetlamps with fake additive ground light pools (ZERO PointLights!) and, by day, a tree beside each.
   * Each part is one instanced mesh, so the whole street costs a handful of draw calls.
   */
  addStreet(): void {
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x3b444f });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd292 });
    const poolMat = new THREE.MeshBasicMaterial({
      map: makeLightPoolTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x7a5236 });
    const leafMats = [0x5f9c3f, 0x7fb04a].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true }));

    // Shaped for a lamp on the left of the road; the ones on the right are turned about
    const post = mergeGeometries([
      new THREE.BoxGeometry(0.14, 5.4, 0.14).translate(0, 2.7, 0),
      new THREE.BoxGeometry(1.15, 0.08, 0.1).translate(0.55, 5.32, 0),
    ]);
    const bulb = new THREE.BoxGeometry(0.45, 0.12, 0.28).translate(1.0, 5.22, 0);
    const pool = new THREE.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2).translate(2.4, 0.015, 0);
    const trunk = new THREE.BoxGeometry(0.14, 5.4, 0.14).scale(2.2, 0.4, 2.2).translate(0, 1.08, 0);
    const crown = mergeGeometries([[2.7, 1.35], [3.9, 0.95]].map(([y, size]) => (
      new THREE.IcosahedronGeometry(1, 0).scale(size, size, size).translate(0, y, 0)
    )));

    this.lamps = [];
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) this.lamps.push({ side, z: 26 - i * 26, tone: (i + (side > 0 ? 1 : 0)) % 2 });
    }
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, count = this.lamps.length): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      this.cityGroup.add(mesh);
      return mesh;
    };
    this.posts = [instanced(post, poleMat), instanced(bulb, bulbMat)];
    const pools = instanced(pool, poolMat);
    this.posts.push(pools);
    this.trunks = instanced(trunk, trunkMat);
    this.crowns = leafMats.map((material, tone) => instanced(crown, material, this.lamps.filter((lamp) => lamp.tone === tone).length));
    this.nightProps.push(pools);
    this.dayProps.push(this.trunks, ...this.crowns);
    this.placeLamps();
  }

  placeLamps(): void {
    const matrix = new THREE.Matrix4();
    const used = [0, 0];
    this.lamps.forEach(({ side, z, tone }, i) => {
      matrix.makeRotationY(side < 0 ? 0 : Math.PI).setPosition(side * 8.1, 0, z);
      for (const mesh of this.posts) mesh.setMatrixAt(i, matrix);
      matrix.makeTranslation(side * 9, 0, z + 9); // The tree stands just outside its lamp
      this.trunks.setMatrixAt(i, matrix);
      this.crowns[tone].setMatrixAt(used[tone]++, matrix);
    });
    for (const mesh of [...this.posts, this.trunks, ...this.crowns]) mesh.instanceMatrix.needsUpdate = true;
  }

  setMap(map: MapId): void {
    this.map = map;
    const look = this.looks[map];
    this.roadMat.map = look.road;
    this.facadeMats.forEach((material, i) => { material.map = look.facades[i]; });
    this.groundMat.color.set(look.ground);
    this.curbMat.color.set(look.curb);
    for (const prop of this.nightProps) prop.visible = map === 'night';
    for (const prop of this.dayProps) prop.visible = map === 'day';
    setHeadlightBeams(map === 'night');
    this.setStage();
  }

  /** Paints the empty road of a map onto a card; the next frame redraws the main view. */
  drawPreview(map: MapId, target: HTMLCanvasElement): void {
    const { camera, scene } = this;
    const { aspect, fov } = camera;
    const current = this.map;
    const hidden = scene.children.filter((child) => child !== this.environment && !(child instanceof THREE.Light) && child.visible);
    hidden.forEach((child) => { child.visible = false; });
    this.setMap(map);
    camera.aspect = target.width / target.height;
    camera.fov = 50;
    camera.position.set(0, 4.9, 12.2);
    camera.lookAt(0, 3, -9);
    camera.updateProjectionMatrix();
    this.render();
    target.getContext('2d')?.drawImage(this.renderer.domElement, 0, 0, target.width, target.height);

    camera.aspect = aspect;
    camera.fov = fov;
    camera.updateProjectionMatrix();
    hidden.forEach((child) => { child.visible = true; });
    this.setMap(current);
  }

  setLights(map: MapId): void {
    const { hemi, sun } = this.looks[map];
    this.hemi.color.set(hemi[0]);
    this.hemi.groundColor.set(hemi[1]);
    this.hemi.intensity = hemi[2];
    this.sun.color.set(sun[0]);
    this.sun.intensity = sun[1];
  }

  setFog(color: string | null): void {
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.set(color ?? this.looks[this.map].fog);
    fog.density = this.looks[this.map].fogDensity;
  }

  /** Swaps the city for a flat graphic backdrop in the menus; no colours brings the city back. */
  setStage(...colors: string[]): void {
    const staged = colors.length > 0;
    this.environment.visible = !staged;
    this.scene.background = staged ? this.getBackdrop(colors, false) : this.looks[this.map].sky;
    this.setLights(staged ? 'night' : this.map); // The poster stage keeps one light on both maps
    this.setFog(null);
  }

  /** Cinematic look: the road stays, the city gives way to a flat sky in the driver's colour. */
  setShot(color: string | null): void {
    this.cityGroup.visible = !color;
    this.scene.background = color ? this.getBackdrop([color], true) : this.looks[this.map].sky;
    this.setFog(color);
  }

  getBackdrop(colors: string[], shot: boolean): THREE.CanvasTexture {
    const key = `${colors.join()}:${shot}`;
    let texture = this.stageTextures.get(key);
    if (!texture) {
      texture = makeStageTexture(colors, shot);
      this.stageTextures.set(key, texture);
    }
    return texture;
  }

  update(dt: number, speed: number): void {
    const movement = speed * dt;
    // Scroll road texture smoothly (200m / 10 repeats = 20m per UV cycle)
    this.roadMat.map!.offset.y += movement / 20;

    for (const building of this.city) {
      building.z += movement * 0.7;
      if (building.z > 48) building.z -= 192;
    }
    this.placeBuildings();
    for (const lamp of this.lamps) {
      lamp.z += movement;
      if (lamp.z > 30) lamp.z -= 182;
    }
    this.placeLamps();
  }

  /**
   * Keeps all three lanes in view. A tall window shows too little to the sides, so there the driving camera moves
   * back (`pullback`) and zooms out until the road fits; wide windows are left as they are.
   */
  fitRoad(driving: boolean): void {
    const { aspect } = this.camera;
    this.pullback = 1 + 0.35 * THREE.MathUtils.clamp((0.9 - aspect) / 0.45, 0, 1);
    const seen = Math.tan(THREE.MathUtils.degToRad(57 / 2)) * aspect * 11 * this.pullback; // Half width beside the player
    this.camera.zoom = driving ? Math.min(1, seen / ROAD_HALF_VIEW) : 1;
    this.camera.updateProjectionMatrix();
  }

  getPixelRatio(): number {
    return Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
  }

  /** Trades sharpness for speed when frames keep coming late, even only some of them. Never goes back up, so the picture does not flicker. */
  adaptResolution(frameMs: number): void {
    if (this.getPixelRatio() <= 1) return;
    this.sampledFrames++;
    this.sampledMs += frameMs;
    if (frameMs > LATE_FRAME_MS) this.lateFrames++;
    if (this.sampledMs < RESOLUTION_SAMPLE_MS) return;
    const average = this.sampledMs / this.sampledFrames;
    const late = this.lateFrames / this.sampledFrames;
    this.sampledFrames = 0;
    this.sampledMs = 0;
    this.lateFrames = 0;
    if (average < SLOW_FRAME_MS && late < LATE_SHARE) return;
    this.maxPixelRatio = Math.max(1, this.getPixelRatio() - 0.25);
    this.renderer.setPixelRatio(this.maxPixelRatio);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix(); // Game.fitScreen follows with the road framing
    this.renderer.setPixelRatio(this.getPixelRatio());
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
