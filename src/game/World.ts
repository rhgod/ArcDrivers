import * as THREE from 'three';

function makeRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich night asphalt base
  ctx.fillStyle = '#242b33';
  ctx.fillRect(0, 0, 512, 512);

  // Fast asphalt grain
  for (let i = 0; i < 4500; i++) {
    const shade = 28 + Math.floor(Math.random() * 28);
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

function makeBuildingTexture(seed: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const bases = ['#1a222e', '#1f2632', '#232934', '#17202b', '#262d38'];
  ctx.fillStyle = bases[seed % bases.length];
  ctx.fillRect(0, 0, 128, 256);

  // Subtle horizontal floor bands
  ctx.fillStyle = 'rgba(8,12,18,0.35)';
  for (let y = 0; y < 256; y += 22) ctx.fillRect(0, y, 128, 3);

  const warm = '#ffcf86';
  const cool = '#7fd4f0';
  const soft = '#ffe3b3';
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 5; col++) {
      const h = (row * 31 + col * 17 + seed * 13) % 10;
      if (h < 3) {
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

const FOG_COLOR = 0x16202c;

/** Poster-like backdrop: flat colour, hard rays behind the character, halftone dots and torn black shapes. */
function makeStageTexture(color: string, shot = false): THREE.CanvasTexture {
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

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);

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
    polygon(color, burst(0.86));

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
 * Ultra-fast night city world:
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
  skyTexture: THREE.CanvasTexture;
  stageTextures: Map<string, THREE.CanvasTexture>;
  roadTexture!: THREE.CanvasTexture;
  cityGroup!: THREE.Group;
  city!: THREE.Mesh[];
  lamps!: THREE.Group[];

  constructor(canvas: HTMLCanvasElement) {
    this.scene = new THREE.Scene();
    this.skyTexture = makeSkyTexture();
    this.scene.background = this.skyTexture;
    this.stageTextures = new Map();
    this.environment = new THREE.Group();
    this.scene.add(this.environment);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0082);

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
    // Cap DPR to 1.5 for blazing performance on Retina / high-DPI displays
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.addLighting();
    this.addRoad();
    this.addCity();

    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
  }

  addLighting() {
    // Only 2 ultra-cheap global lights total in the entire scene!
    this.scene.add(new THREE.HemisphereLight(0xbcd8f0, 0x2a3340, 1.45));
    const sun = new THREE.DirectionalLight(0xffe7cb, 1.55);
    sun.position.set(-10, 18, 12);
    this.scene.add(sun);
    // Subtle opposite rim fill (very cheap directional) so cars & drivers pop cleanly
    const rim = new THREE.DirectionalLight(0x6fa8dc, 0.65);
    rim.position.set(12, 8, -14);
    this.scene.add(rim);
  }

  addRoad() {
    this.roadTexture = makeRoadTexture();
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(13.2, 200),
      new THREE.MeshLambertMaterial({ map: this.roadTexture }),
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, -0.02, -62);
    this.environment.add(asphalt);

    // Curbs & guardrails (shared material & geometry)
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x353f49 });
    const railMat = new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.55 });
    const curbGeom = new THREE.BoxGeometry(1.1, 0.24, 200);
    const railGeom = new THREE.BoxGeometry(0.12, 0.08, 200);

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeom, curbMat);
      curb.position.set(side * 7.1, 0.02, -62);
      this.environment.add(curb);

      const rail = new THREE.Mesh(railGeom, railMat);
      rail.position.set(side * 6.55, 0.24, -62);
      this.environment.add(rail);
    }

    // Flat surrounding night ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 320),
      new THREE.MeshBasicMaterial({ color: 0x0f1620 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.18, -70);
    this.environment.add(ground);
  }

  addCity() {
    this.city = [];
    this.cityGroup = new THREE.Group();
    this.environment.add(this.cityGroup);
    // Only 3 shared procedural building textures!
    const facadeMats = [0, 1, 2].map((seed: number) => new THREE.MeshLambertMaterial({ map: makeBuildingTexture(seed) }));
    const unitBox = new THREE.BoxGeometry(1, 1, 1);

    for (let i = 0; i < 12; i++) {
      const z = 34 - i * 16;
      for (const side of [-1, 1]) {
        const w = 7 + ((i * 5) % 5);
        const d = 10 + ((i * 3) % 4);
        const h = 13 + ((i * 11 + (side > 0 ? 7 : 0)) % 24);
        const building = new THREE.Mesh(unitBox, facadeMats[(i + (side > 0 ? 1 : 0)) % facadeMats.length]);
        building.scale.set(w, h, d);
        building.position.set(side * (13.8 + (i % 3) * 2.5), h / 2 - 0.15, z);
        this.cityGroup.add(building);
        this.city.push(building);
      }
    }

    // Streetlamps with fake additive ground light pools (ZERO PointLights!)
    this.lamps = [];
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x3b444f });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd292 });
    const poolTex = makeLightPoolTexture();
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const poleGeom = new THREE.BoxGeometry(0.14, 5.4, 0.14);
    const armGeom = new THREE.BoxGeometry(1.15, 0.08, 0.1);
    const bulbGeom = new THREE.BoxGeometry(0.45, 0.12, 0.28);
    const poolGeom = new THREE.PlaneGeometry(5.6, 5.6);

    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        const lamp = new THREE.Group();
        const pole = new THREE.Mesh(poleGeom, poleMat);
        pole.position.y = 2.7;
        lamp.add(pole);

        const arm = new THREE.Mesh(armGeom, poleMat);
        arm.position.set(-side * 0.55, 5.32, 0);
        lamp.add(arm);

        const bulb = new THREE.Mesh(bulbGeom, bulbMat);
        bulb.position.set(-side * 1.0, 5.22, 0);
        lamp.add(bulb);

        const pool = new THREE.Mesh(poolGeom, poolMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(-side * 2.4, 0.015, 0);
        lamp.add(pool);

        lamp.position.set(side * 8.1, 0, 26 - i * 26);
        this.cityGroup.add(lamp);
        this.lamps.push(lamp);
      }
    }
  }

  /** Swaps the city for a flat graphic backdrop on the selection screen; `null` brings the city back. */
  setStage(color: string | null): void {
    this.environment.visible = !color;
    this.scene.background = color ? this.getBackdrop(color, false) : this.skyTexture;
  }

  /** Cinematic look: the road stays, the city gives way to a flat sky in the driver's colour. */
  setShot(color: string | null): void {
    this.cityGroup.visible = !color;
    this.scene.background = color ? this.getBackdrop(color, true) : this.skyTexture;
    (this.scene.fog as THREE.FogExp2).color.set(color ?? FOG_COLOR);
  }

  getBackdrop(color: string, shot: boolean): THREE.CanvasTexture {
    const key = `${color}:${shot}`;
    let texture = this.stageTextures.get(key);
    if (!texture) {
      texture = makeStageTexture(color, shot);
      this.stageTextures.set(key, texture);
    }
    return texture;
  }

  update(dt: number, speed: number): void {
    const movement = speed * dt;
    // Scroll road texture smoothly (200m / 10 repeats = 20m per UV cycle)
    this.roadTexture.offset.y += movement / 20;

    for (const building of this.city) {
      building.position.z += movement * 0.7;
      if (building.position.z > 48) building.position.z -= 192;
    }
    for (const lamp of this.lamps) {
      lamp.position.z += movement;
      if (lamp.position.z > 30) lamp.position.z -= 182;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
