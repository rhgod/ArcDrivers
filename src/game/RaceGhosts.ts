import * as THREE from 'three';
import { createCharacterVehicle } from '../models/ProceduralVehicles.ts';
import { getCharacter } from './Characters.ts';
import type { Character } from './Characters.ts';
import type { Racer, RaceRoom } from './RaceRoom.ts';

const LANE_X = [-4.15, 0, 4.15];
const OPACITY = 0.5;
const NEAR_OPACITY = 0.16; // On top of the player's own car, where it must not hide the road
// Ghosts stand on the road by score, not by distance driven: the leader is up the road. The gap is squeezed so that
// thousands of points still fit on screen; behind the player there is only room for a short stretch.
const MAX_AHEAD = 80;
const MAX_BEHIND = 5; // Any further and it would sit in front of the camera
const roadOffset = (gap: number): number => gap > 0 ? MAX_AHEAD * gap / (gap + 1500) : MAX_BEHIND * gap / (600 - gap);

type Ghost = {
  group: THREE.Group;
  material: THREE.MeshLambertMaterial;
  label: THREE.Sprite;
  offset: number | null; // Road units ahead of the player
};

function createLabel(name: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.font = "900 44px 'Barlow Condensed', sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = Math.min(380, ctx.measureText(name).width + 34);
  ctx.fillStyle = color;
  ctx.fillRect(192 - width / 2, 4, width, 56);
  ctx.fillStyle = '#f6f4ee';
  ctx.fillText(name, 192, 35, 346);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  label.scale.set(4.2, 0.7, 1);
  label.position.y = 3.3;
  return label;
}

/** The driver's own vehicle as a see-through shape in their colour. */
export function createGhost(char: Character, name: string): Omit<Ghost, 'offset'> {
  const material = new THREE.MeshLambertMaterial({ color: char.stageColor, transparent: true, opacity: OPACITY });
  const group = createCharacterVehicle(char.id);
  group.rotation.y = Math.PI;
  group.traverse((part) => {
    if (part.name === 'headlight-beam') part.visible = false;
    if (!(part instanceof THREE.Mesh)) return;
    if ((part.material as THREE.Material).transparent) part.visible = false; // Shadows and glows
    else part.material = material;
  });
  const holder = new THREE.Group();
  const label = createLabel(name, char.stageColor);
  holder.add(group, label);
  return { group: holder, material, label };
}

/** The other racers. They never touch anything: each player's traffic only reacts to that player. */
export class RaceGhosts {
  readonly scene: THREE.Scene;
  readonly playerZ: number;
  readonly ghosts = new Map<string, Ghost>();

  constructor(scene: THREE.Scene, playerZ: number) {
    this.scene = scene;
    this.playerZ = playerZ;
  }

  /** Built during the countdown, so nothing is created while driving. */
  build(racers: Iterable<Racer>): void {
    this.clear();
    for (const racer of racers) {
      const ghost = createGhost(getCharacter(racer.character), racer.name);
      ghost.group.visible = false;
      this.scene.add(ghost.group);
      this.ghosts.set(racer.id, { ...ghost, offset: null });
    }
  }

  update(dt: number, playerX: number, race: number, room: RaceRoom): void {
    for (const [id, ghost] of this.ghosts) {
      const racer = room.racers.get(id);
      const state = racer?.state;
      const { group, material, label } = ghost;
      if (!racer || racer.left || !state || state.race !== race || state.over || room.isStale(racer)) {
        group.visible = false;
        ghost.offset = null;
        continue;
      }
      const offset = roadOffset(room.liveScore(racer) - room.liveScore(room.me));
      const x = LANE_X[state.lane];
      if (ghost.offset === null) {
        ghost.offset = offset;
        group.position.x = x;
      }
      ghost.offset += (offset - ghost.offset) * (1 - Math.exp(-dt * 3));
      group.position.x += (x - group.position.x) * (1 - Math.exp(-dt * 10.8)); // As fast as the player's car
      group.position.z = this.playerZ - ghost.offset;
      group.visible = true;
      const near = Math.abs(ghost.offset) < 6 && Math.abs(group.position.x - playerX) < 2;
      material.opacity += ((near ? NEAR_OPACITY : OPACITY) - material.opacity) * (1 - Math.exp(-dt * 8));
      label.visible = ghost.offset > -2; // Behind the player a name tag would cover the road; the standings have it
      label.material.opacity = near ? 0.55 : 1;
    }
  }

  clear(): void {
    for (const { group, material, label } of this.ghosts.values()) {
      this.scene.remove(group);
      material.dispose();
      label.material.map?.dispose();
      label.material.dispose();
    }
    this.ghosts.clear();
  }
}
