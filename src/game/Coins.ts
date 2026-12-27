/** Coins lying on the road in short rows. They only fill the wallet: no score, and nothing is blocked by them. */
import * as THREE from 'three';
import { sharedCylinder, sharedLambert, sharedTorus } from '../models/SharedGeometry.ts';
import { mergeStatic } from '../models/MergeStatic.ts';
import { isClear } from './RoadPath.ts';
import type { RoadBlock } from './RoadPath.ts';

const ROW = 5;
const STEP = 3; // Road between coins of a row
const SPEED = 0.9; // Share of the player's speed, like traffic
const SPAWN_Z = -108;
const WAIT = { min: 80, max: 150 }; // Road driven between rows
const REACH = { z: 1.8, x: 1.8 };

function createCoin(): THREE.Group {
  const coin = new THREE.Group();
  const gold = sharedLambert(0xffc93c);
  const face = new THREE.Mesh(sharedCylinder(0.46, 0.46, 0.12, 20), gold);
  face.rotation.x = Math.PI / 2;
  const rim = new THREE.Mesh(sharedTorus(0.46, 0.065, 8, 24), sharedLambert(0xd39a12));
  const stamp = new THREE.Mesh(sharedCylinder(0.22, 0.22, 0.16, 6), sharedLambert(0xffe58a));
  stamp.rotation.x = Math.PI / 2;
  gold.emissive.set(0x6b4a00); // Reads on the night road
  coin.add(face, rim, stamp);
  mergeStatic(coin, 'coin');
  return coin;
}

export class Coins {
  scene: THREE.Scene;
  laneX: number[];
  coins: THREE.Group[] = [];
  wait = WAIT.min;

  constructor(scene: THREE.Scene, laneX: number[]) {
    this.scene = scene;
    this.laneX = laneX;
  }

  /** For warming up the materials before the first row appears. */
  model(): THREE.Group {
    return createCoin();
  }

  clear(): void {
    for (const coin of this.coins) this.scene.remove(coin);
    this.coins.length = 0;
    this.wait = WAIT.min / 2;
  }

  spawn(blocks: RoadBlock[]): boolean {
    const half = (ROW * STEP) / 2;
    const lanes = [0, 1, 2].filter((lane) => isClear({ lane, z: SPAWN_Z, speed: SPEED, half, passable: true }, blocks));
    if (!lanes.length) return false;
    const x = this.laneX[lanes[Math.floor(Math.random() * lanes.length)]];
    for (let i = 0; i < ROW; i++) {
      const coin = createCoin();
      coin.position.set(x, 1, SPAWN_Z + (i - (ROW - 1) / 2) * STEP);
      this.scene.add(coin);
      this.coins.push(coin);
    }
    return true;
  }

  /** Moves the coins and returns where the player picked one up, if they did. */
  update(dt: number, speed: number, time: number, player: THREE.Vector3, blocks: () => RoadBlock[]): THREE.Vector3[] {
    this.wait -= speed * dt;
    if (this.wait <= 0) this.wait = this.spawn(blocks()) ? THREE.MathUtils.randFloat(WAIT.min, WAIT.max) : 8;
    const picked: THREE.Vector3[] = [];
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      coin.position.z += speed * SPEED * dt;
      coin.rotation.y = time * 3 + coin.position.z * 0.3;
      const hit = Math.abs(coin.position.z - player.z) < REACH.z && Math.abs(coin.position.x - player.x) < REACH.x;
      if (!hit && coin.position.z < 16) continue;
      if (hit) picked.push(coin.position.clone());
      this.scene.remove(coin);
      this.coins.splice(i, 1);
    }
    return picked;
  }
}
