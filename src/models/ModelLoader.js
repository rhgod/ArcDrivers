import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createBike, createHeroCar, createTank } from './ProceduralVehicles.js';

/** Loads optional public/models/*.glb assets, falling back to the built-in models. */
export class ModelLoader {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map();
  }

  async loadVehicle(name, fallbackFactory) {
    const path = `/models/${name}.glb`;
    try {
      if (!this.cache.has(path)) {
        this.cache.set(path, new Promise((resolve, reject) => this.loader.load(path, resolve, undefined, reject)));
      }
      const gltf = await this.cache.get(path);
      const model = gltf.scene.clone(true);
      model.traverse((object) => {
        if (object.isMesh) {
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
  getCar(name, variant = 'c3') { return this.loadVehicle(name, () => createHeroCar(variant)); }
  getTank(name = 'tank') { return this.loadVehicle(name, () => createTank()); }
}