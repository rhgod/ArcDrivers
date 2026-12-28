import * as THREE from 'three';

function puffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  gradient.addColorStop(0, 'rgba(255,255,255,.82)');
  gradient.addColorStop(0.45, 'rgba(235,241,246,.42)');
  gradient.addColorStop(1, 'rgba(180,199,211,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

const SPARK_GEOM = new THREE.BoxGeometry(1, 1, 1);
const CONFETTI_GEOM = new THREE.PlaneGeometry(0.18, 0.1);
const CONFETTI_COLORS = [0xff4b6e, 0xffd34d, 0x56d8ff, 0x7ef29d, 0xff8a3d, 0xf7f7f7];
const MAX_ITEMS = 90;

type ParticleBase = {
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
};
type Particle = (ParticleBase & { kind: 'spark'; mesh: THREE.Mesh; startScale: number })
  | (ParticleBase & { kind: 'confetti'; mesh: THREE.Mesh; spinX: number; spinY: number })
  | (ParticleBase & { kind: 'toss'; mesh: THREE.Object3D })
  | (ParticleBase & { kind: 'smoke'; mesh: THREE.Sprite; startScale: number });

/**
 * Zero-PointLight, shared-geometry particle system for stutter-free 60+ FPS gameplay.
 */
export class Effects {
  scene: THREE.Scene;
  items: Particle[];
  smokeTexture: THREE.CanvasTexture;
  matCache: Map<string, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.items = [];
    this.smokeTexture = puffTexture();
    this.matCache = new Map();
  }

  getBasicMat(color: THREE.ColorRepresentation, doubleSide = false): THREE.MeshBasicMaterial {
    const key = `${color}-${doubleSide ? 1 : 0}`;
    let m = this.matCache.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({
        color,
        side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      });
      this.matCache.set(key, m);
    }
    return m;
  }

  /** One piece of everything with its own shader, for the warm-up: the first confetti must not stall the drive. */
  warmUpModels(): THREE.Object3D[] {
    return [new THREE.Mesh(CONFETTI_GEOM, this.getBasicMat(CONFETTI_COLORS[0], true))];
  }

  enforceCap() {
    while (this.items.length >= MAX_ITEMS) {
      const oldest = this.items.shift();
      if (!oldest) return;
      this.scene.remove(oldest.mesh);
      if (oldest.kind === 'smoke') oldest.mesh.material.dispose();
    }
  }

  burst({ position, count = 12, color = 0xffc36a, speed = 5, size = 0.14, life = 0.65, gravity = 3 }: {
    position: THREE.Vector3;
    count?: number;
    color?: THREE.ColorRepresentation;
    speed?: number;
    size?: number;
    life?: number;
    gravity?: number;
  }): void {
    const actual = Math.min(count, 22);
    const mat = this.getBasicMat(color);
    for (let i = 0; i < actual; i++) {
      this.enforceCap();
      const mesh = new THREE.Mesh(SPARK_GEOM, mat);
      mesh.position.copy(position);
      const s = size * (0.65 + Math.random() * 0.85);
      mesh.scale.setScalar(s);
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * speed,
        Math.random() * speed * 0.85,
        (Math.random() - 0.5) * speed,
      );
      this.scene.add(mesh);
      this.items.push({ mesh, velocity, life, maxLife: life, gravity, kind: 'spark', startScale: s });
    }
  }

  /** Throws a ready-made object that tumbles until its time is up. Its geometry stays with the caller. */
  toss(mesh: THREE.Object3D, velocity: THREE.Vector3, life: number): void {
    this.enforceCap();
    this.scene.add(mesh);
    this.items.push({ mesh, velocity, life, maxLife: life, gravity: 7, kind: 'toss' });
  }

  confetti(position: THREE.Vector3, count = 20, colors: number[] = CONFETTI_COLORS): void {
    const actual = Math.min(count, 24);
    for (let i = 0; i < actual; i++) {
      this.enforceCap();
      const mat = this.getBasicMat(colors[i % colors.length], true);
      const mesh = new THREE.Mesh(CONFETTI_GEOM, mat);
      mesh.position.copy(position);
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 9,
        2.5 + Math.random() * 5,
        (Math.random() - 0.2) * 7,
      );
      this.scene.add(mesh);
      this.items.push({
        mesh,
        velocity,
        spinX: (Math.random() - 0.5) * 11,
        spinY: (Math.random() - 0.5) * 11,
        life: 1.2 + Math.random() * 0.4,
        maxLife: 1.6,
        gravity: 3.4,
        kind: 'confetti',
      });
    }
  }

  smoke(position: THREE.Vector3, { count = 2, color = 0xeef3f7, size = 1.25, life = 1.25, velocity = 1.15 }: {
    count?: number;
    color?: THREE.ColorRepresentation;
    size?: number;
    life?: number;
    velocity?: number;
  } = {}): void {
    const actual = Math.min(count, 4);
    for (let i = 0; i < actual; i++) {
      this.enforceCap();
      const material = new THREE.SpriteMaterial({
        map: this.smokeTexture,
        color,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(position);
      sprite.position.x += (Math.random() - 0.5) * 0.55;
      sprite.position.y += Math.random() * 0.22;
      const scale = size * (0.65 + Math.random() * 0.55);
      sprite.scale.set(scale, scale, 1);
      this.scene.add(sprite);
      this.items.push({
        mesh: sprite,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * velocity,
          velocity * (0.45 + Math.random() * 0.45),
          (Math.random() - 0.5) * velocity,
        ),
        life,
        maxLife: life,
        gravity: -0.14,
        kind: 'smoke',
        startScale: scale,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.life -= dt;
      if (item.life <= 0) {
        this.scene.remove(item.mesh);
        if (item.kind === 'smoke') item.mesh.material.dispose();
        this.items.splice(i, 1);
        continue;
      }
      item.velocity.y -= item.gravity * dt;
      item.mesh.position.addScaledVector(item.velocity, dt);
      const ratio = item.life / item.maxLife;
      if (item.kind === 'spark') {
        item.mesh.scale.setScalar(item.startScale * Math.max(0.05, ratio));
      } else if (item.kind === 'toss') {
        item.mesh.rotation.x += 5 * dt;
        item.mesh.rotation.y += 4 * dt;
      } else if (item.kind === 'confetti') {
        item.mesh.rotation.x += item.spinX * dt;
        item.mesh.rotation.y += item.spinY * dt;
      } else if (item.kind === 'smoke') {
        item.mesh.material.opacity = 0.48 * ratio;
        const s = item.startScale * (1.1 + (1 - ratio) * 1.25);
        item.mesh.scale.set(s, s, 1);
      }
    }
  }

  dispose() {
    this.smokeTexture.dispose();
  }
}
