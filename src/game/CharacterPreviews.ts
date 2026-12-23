import * as THREE from 'three';
import { createCharacterVehicle } from '../models/ProceduralVehicles.ts';
import { createDriver, animateDriver } from '../models/DriverModels.ts';
import { CHARACTERS } from './Characters.ts';
import type { Character } from './Characters.ts';

type PreviewEntry = {
  char: Character;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  turntable: THREE.Group;
  vehicle: THREE.Group;
  standingDriver: THREE.Group;
  phase: number;
};

/**
 * Lightweight live rotating 3D previews for all 4 character cards:
 * Shows each character STANDING beside their vehicle holding their signature special item!
 */
export class CharacterPreviews {
  width: number;
  height: number;
  entries: PreviewEntry[];
  active: boolean;
  lastRenderAt: number;
  renderer: THREE.WebGLRenderer | null;

  constructor() {
    this.width = 240;
    this.height = 144;
    this.entries = [];
    this.active = true;
    this.lastRenderAt = 0;
    this.renderer = null;
    this.init();
  }

  init() {
    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'default' });
      this.renderer.setSize(this.width, this.height, false);
      this.renderer.setPixelRatio(1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch {
      this.renderer = null;
      return;
    }

    CHARACTERS.forEach((char, idx) => {
      const canvas = document.querySelector<HTMLCanvasElement>(`canvas[data-preview="${char.id}"]`);
      if (!canvas) return;
      canvas.width = this.width;
      canvas.height = this.height;
      const ctx = canvas.getContext('2d')!;

      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xf0f6ff, 0x2c3642, 1.55));
      const key = new THREE.DirectionalLight(0xfff2dc, 1.65);
      key.position.set(3.5, 5.5, 5);
      scene.add(key);
      const rim = new THREE.DirectionalLight(new THREE.Color(char.accent), 1.15);
      rim.position.set(-4, 2.5, -3);
      scene.add(rim);

      const turntable = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.55, 0.04, 6, 28),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(char.accent) }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.02;
      turntable.add(ring);

      // Vehicle WITHOUT seated driver (no duplicate!)
      const vehicle = createCharacterVehicle(char.id, { withDriver: false });
      vehicle.position.set(char.id === 'alper' ? -0.55 : -0.45, 0, -0.05);
      turntable.add(vehicle);

      // Driver STANDING beside vehicle holding their signature special item!
      const standingDriver = createDriver(char.id, { pose: 'standing' });
      standingDriver.position.set(char.id === 'alper' ? 0.92 : 1.38, 0, 0.55);
      standingDriver.rotation.y = -0.22;
      turntable.add(standingDriver);

      scene.add(turntable);

      const camera = new THREE.PerspectiveCamera(35, this.width / this.height, 0.2, 30);
      camera.position.set(0.25, 2.1, char.id === 'alper' ? 5.15 : 6.05);
      camera.lookAt(0.18, 0.92, 0.15);

      this.entries.push({ char, canvas, ctx, scene, camera, turntable, vehicle, standingDriver, phase: idx * 0.85 });
    });
  }

  setActive(active: boolean): void {
    this.active = active;
  }

  render(timeSec: number): void {
    if (!this.active || !this.renderer || !this.entries.length) return;
    if (timeSec - this.lastRenderAt < 0.042) return;
    this.lastRenderAt = timeSec;

    for (const entry of this.entries) {
      entry.turntable.rotation.y = -0.18 + Math.sin(timeSec * 0.65 + entry.phase) * 0.55;
      animateDriver(entry.standingDriver, timeSec + entry.phase, {
        mode: 'showcase',
        wind: entry.char.id === 'borta' ? 0.65 : 0.25,
      });
      this.renderer.render(entry.scene, entry.camera);
      entry.ctx.clearRect(0, 0, this.width, this.height);
      entry.ctx.drawImage(this.renderer.domElement, 0, 0, this.width, this.height);
    }
  }

  dispose() {
    this.renderer?.dispose();
  }
}
