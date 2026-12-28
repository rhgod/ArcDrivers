import * as THREE from 'three';
import { createDriver, animateDriver } from '../models/DriverModels.ts';
import { CHARACTERS } from './Characters.ts';
import type { CharacterId } from './Characters.ts';

const FRAME_SECONDS = 0.042; // Portraits run at 24 FPS

type PreviewEntry = {
  id: CharacterId;
  ctx: CanvasRenderingContext2D;
  scene: THREE.Scene;
  driver: THREE.Group;
  headHeight: number;
  phase: number;
};

/** A skin's object and scarf would cover the face in a close-up. */
function hideHeld(driver: THREE.Group): void {
  for (const part of [driver.userData.skinProp, driver.userData.scarfProp] as (THREE.Object3D | null | undefined)[]) {
    if (part) part.visible = false;
  }
}

/** Live face close-ups for the roster strips on the character selection screen. */
export class CharacterPreviews {
  width = 300;
  height = 110;
  entries: PreviewEntry[] = [];
  active = false;
  lastRenderAt = 0;
  lastCutInAt = -1;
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
    if (timeSec - this.lastRenderAt < FRAME_SECONDS) return;
    this.lastRenderAt = timeSec;
    this.fit(this.width, this.height);

    for (const { id, ctx, scene, driver, headHeight, phase } of this.entries) {
      driver.rotation.y = 0.3 + Math.sin(timeSec * 0.7 + phase) * 0.18;
      animateDriver(driver, timeSec + phase, {
        mode: 'showcase',
        speaking: id === speakingId,
        wind: id === 'borta' ? 0.65 : 0.25,
      });
      hideHeld(driver);
      this.camera.position.y = headHeight;
      this.renderer.render(scene, this.camera);
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.drawImage(this.renderer.domElement, 0, 0);
    }
  }

  /** Setting a size clears and reallocates the canvas even when nothing changed. */
  fit(width: number, height: number): void {
    const canvas = this.renderer?.domElement;
    if (canvas && (canvas.width !== width || canvas.height !== height)) this.renderer!.setSize(width, height, false);
  }

  /** Draws every close-up once while loading; the first one is slow and would stall the first cinematic. */
  warmUp(canvas: HTMLCanvasElement): void {
    for (const { id } of this.entries) {
      this.lastCutInAt = -1;
      this.renderCutIn(id, 0, canvas);
      this.face(id);
    }
    this.lastCutInAt = -1;
  }

  faces = new Map<CharacterId, string>();

  dressedAs = new Set<CharacterId>();

  /** Puts a driver's skin on their close-ups, or takes it off. */
  wear(id: CharacterId, outfit: boolean): void {
    const entry = this.entries.find((candidate) => candidate.id === id);
    if (!entry || outfit === this.dressedAs.has(id)) return;
    if (outfit) this.dressedAs.add(id);
    else this.dressedAs.delete(id);
    entry.scene.remove(entry.driver);
    entry.driver = createDriver(id, { pose: 'standing', outfit });
    entry.scene.add(entry.driver);
    this.faces.delete(id);
    this.lastRenderAt = 0;
  }

  /** A still head shot for the radio box, drawn once per driver. */
  face(id: CharacterId): string | null {
    const cached = this.faces.get(id);
    if (cached) return cached;
    const entry = this.entries.find((candidate) => candidate.id === id);
    if (!entry || !this.renderer) return null;
    entry.driver.rotation.y = 0.3;
    animateDriver(entry.driver, 0, { mode: 'showcase', wind: 0.25 });
    hideHeld(entry.driver);
    this.fit(128, 128);
    this.camera.aspect = 1;
    const hat = this.dressedAs.has(id); // Hats and buns need a step back
    this.camera.position.set(0, entry.headHeight + (hat ? 0.05 : 0), hat ? 1.6 : 1.2);
    this.camera.updateProjectionMatrix();
    this.renderer.render(entry.scene, this.camera);
    const url = this.renderer.domElement.toDataURL();
    this.faces.set(id, url);
    this.camera.aspect = this.width / this.height;
    this.camera.position.z = 1.25;
    this.camera.updateProjectionMatrix();
    return url;
  }

  /** Eyes-only close-up for the cinematic cut-in. */
  renderCutIn(id: CharacterId, timeSec: number, canvas: HTMLCanvasElement, fresh = false): void {
    const entry = this.entries.find((candidate) => candidate.id === id);
    const ctx = canvas.getContext('2d');
    if (!entry || !ctx || !this.renderer) return;
    if (fresh) this.lastCutInAt = -1;
    // The clock restarts with every shot
    if (timeSec >= this.lastCutInAt && timeSec - this.lastCutInAt < FRAME_SECONDS) return;
    this.lastCutInAt = timeSec;
    entry.driver.rotation.y = 0.22 - Math.min(0.2, timeSec * 0.1);
    animateDriver(entry.driver, timeSec, { mode: 'showcase', speaking: true, wind: 0.9 });
    hideHeld(entry.driver);
    this.fit(canvas.width, canvas.height);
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
