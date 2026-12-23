import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createBike, createHeroCar, createTank } from './ProceduralVehicles.ts';

/** Loads optional public/models/*.glb assets, falling back to the built-in models. */
export class ModelLoader {
  loader: GLTFLoader;
  cache: Map<string, Promise<GLTF>>;

  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
  }

  async loadVehicle(name: string, fallbackFactory: () => THREE.Group): Promise<THREE.Group> {
    const path = `/models/${name}.glb`;
    try {
      let pending = this.cache.get(path);
      if (!pending) {
        pending = new Promise((resolve, reject) => this.loader.load(path, resolve, undefined, reject));
        this.cache.set(path, pending);
      }
      const gltf = await pending;
      const model = gltf.scene.clone(true);
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
      });
      return model;
    } catch {
      this.cache.delete(path);
      return fallbackFactory();
    }
  }

  getBike(name = 'alper') { return this.loadVehicle(name, () => createBike()); }
  getCar(name: string, variant = 'c3') { return this.loadVehicle(name, () => createHeroCar(variant)); }
  getTank(name = 'tank') { return this.loadVehicle(name, () => createTank()); }
}