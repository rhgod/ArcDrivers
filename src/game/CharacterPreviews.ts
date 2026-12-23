import * as THREE from 'three';
import { createDriver, animateDriver } from '../models/DriverModels.ts';
import { CHARACTERS } from './Characters.ts';
import type { CharacterId } from './Characters.ts';

type PreviewEntry = {
  id: CharacterId;
  ctx: CanvasRenderingContext2D;
  scene: THREE.Scene;
  driver: THREE.Group;
  headHeight: number;
  phase: number;
};

/** Live face close-ups for the roster strips on the character selection screen. */
export class CharacterPreviews {
  width = 300;
  height = 110;
  entries: PreviewEntry[] = [];
  active = false;
  lastRenderAt = 0;
  renderer: THREE.WebGLRenderer | null = null;
  camera: THREE.PerspectiveCamera;

  constructor() {
    this.camera = new THREE.PerspectiveCamera(20, this.width / this.height, 0.1, 10);
    this.camera.position.set(0, 0, 1.25);
    this.init();
  }

  init(): void {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
    } catch {
      return;
    }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);

    CHARACTERS.forEach((char, index) => {
      const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-preview="${char.id}"]`);
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      canvas.width = this.width;
      canvas.height = this.height;

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3f4a, 1.7));
      const key = new THREE.DirectionalLight(0xfff2dc, 2.1);
      key.position.set(3, 3, 4);
      scene.add(key);

      const driver = createDriver(char.id, { pose: 'standing' });
      scene.add(driver);
      const head = driver.userData.headPivot as THREE.Group;
      const headHeight = head.getWorldPosition(new THREE.Vector3()).y + 0.19;
      this.entries.push({ id: char.id, ctx, scene, driver, headHeight, phase: index * 0.85 });
    });
  }

  setActive(active: boolean): void {
    this.active = active;
  }

  render(timeSec: number, speakingId: CharacterId | null = null): void {
    if (!this.active || !this.renderer) return;
    if (timeSec - this.lastRenderAt < 0.042) return;
    this.lastRenderAt = timeSec;
    if (this.renderer.domElement.width !== this.width) this.renderer.setSize(this.width, this.height, false);

    for (const { id, ctx, scene, driver, headHeight, phase } of this.entries) {
      driver.rotation.y = 0.3 + Math.sin(timeSec * 0.7 + phase) * 0.18;
      animateDriver(driver, timeSec + phase, {
        mode: 'showcase',
        speaking: id === speakingId,
        wind: id === 'borta' ? 0.65 : 0.25,
      });
      this.camera.position.y = headHeight;
      this.renderer.render(scene, this.camera);
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.drawImage(this.renderer.domElement, 0, 0);
    }
  }

  /** Eyes-only close-up for the cinematic cut-in. */
  renderCutIn(id: CharacterId, timeSec: number, canvas: HTMLCanvasElement): void {
    const entry = this.entries.find((candidate) => candidate.id === id);
    const ctx = canvas.getContext('2d');
    if (!entry || !ctx || !this.renderer) return;
    entry.driver.rotation.y = 0.22 - Math.min(0.2, timeSec * 0.1);
    animateDriver(entry.driver, timeSec, { mode: 'showcase', speaking: true, wind: 0.9 });
    this.renderer.setSize(canvas.width, canvas.height, false);
    this.camera.aspect = canvas.width / canvas.height;
    this.camera.position.set(0, entry.headHeight + 0.01, 0.86);
    this.camera.updateProjectionMatrix();
    this.renderer.render(entry.scene, this.camera);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(this.renderer.domElement, 0, 0);
    this.camera.aspect = this.width / this.height;
    this.camera.position.z = 1.25;
    this.camera.updateProjectionMatrix();
  }
}
