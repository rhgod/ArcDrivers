import * as THREE from 'three';
import { animateDriver, animatePoliceOfficer } from '../models/DriverModels.ts';
import { getLineDuration } from './SpeechBubbles.ts';
import type { Character } from './Characters.ts';
import type { World } from './World.ts';
import type { AudioManager } from '../audio/AudioManager.ts';

const CINEMATIC_DURATION = 2.1;
const TRANSFORM_DURATION = 0.9;
const RETURN_DURATION = 0.55; // Camera swing back behind the vehicle
const TALK_START = 0.7; // The camera settles before anyone speaks
const TALK_PAUSE = 1.25; // From the end of one line to the start of the next
const TALK_GAP = 0.25; // The old bubble is gone before the other one answers
const BRIEF_TALK_START = 0.3;
const BRIEF_TAIL = 0.45;
const HINT_HOLD = 2.4; // The first shot lasts long enough to read what the power does

type PowerUpEvent = {
  type?: undefined;
  profile: Character;
  target: THREE.Group;
  elapsed: number;
  duration: number;
  returnFrom?: THREE.Vector3; // Camera offset from the target when the swing back starts
  returnAt: number; // When the camera starts heading back to the chase view
  transform?: { start: number; end: number; update: (progress: number) => void };
  resolve?: () => void;
};
type PoliceFineEvent = {
  type: 'police-fine';
  target: THREE.Group;
  policeCar: THREE.Group;
  officer: THREE.Group;
  character: THREE.Group;
  lines: { actor: THREE.Group; text: string; start: number; typed: number }[];
  spoken: number; // Lines already started
  tail: number; // Held after the last line
  profile: Character;
  elapsed: number;
  resolve?: () => void;
};
type CinematicEvent = PowerUpEvent | PoliceFineEvent;
type CinematicOptions = {
  onShotStart?: (profile: Character | 'police') => void;
  onShotEnd?: () => void; // The camera heads back to the road, or the scene was cut short
  onSpeech?: (
    actor: THREE.Group,
    name: string,
    line: string,
    duration: number,
    options: {
      role: 'character';
      variant: 'normal';
      accent: string;
      voice: string;
      nearby: true;
    },
  ) => void;
};

/**
 * Power-up and endgame police citation cinematics.
 */
export class Cinematics {
  world: World;
  audio: AudioManager;
  onSpeech?: CinematicOptions['onSpeech'];
  onShotStart?: CinematicOptions['onShotStart'];
  onShotEnd?: CinematicOptions['onShotEnd'];
  inShot = false;
  active: CinematicEvent | null;
  bars: HTMLElement;
  lookTarget: THREE.Vector3;
  tempCamPos: THREE.Vector3;

  constructor(world: World, audio: AudioManager, { onSpeech, onShotStart, onShotEnd }: CinematicOptions = {}) {
    this.world = world;
    this.audio = audio;
    this.onSpeech = onSpeech;
    this.onShotStart = onShotStart;
    this.onShotEnd = onShotEnd;
    this.active = null;
    this.bars = document.querySelector<HTMLElement>('#cinema-bars')!;
    this.lookTarget = new THREE.Vector3();
    this.tempCamPos = new THREE.Vector3();
  }

  start(profile: Character, targetObject: THREE.Group, { brief = false, onTransform }: {
    brief?: boolean;
    onTransform?: (progress: number) => void;
  } = {}): boolean {
    if (!targetObject || !profile) return false;
    // Even a brief shot lets the character finish the line before anything else happens
    const line = profile.powerLines[Math.floor(Math.random() * profile.powerLines.length)];
    const lineEnd = getLineDuration(line);
    let returnAt = brief ? lineEnd + 0.15 : Math.max(CINEMATIC_DURATION - RETURN_DURATION, lineEnd + 0.15, HINT_HOLD);
    let transform: PowerUpEvent['transform'];
    if (onTransform) {
      transform = { start: lineEnd + 0.05, end: lineEnd + 0.05 + TRANSFORM_DURATION, update: onTransform };
      returnAt = brief ? transform.end : Math.max(transform.end + 0.2, HINT_HOLD);
    }
    this.active = {
      profile,
      target: targetObject,
      elapsed: 0,
      duration: returnAt + RETURN_DURATION,
      returnAt,
      transform,
    };

    this.beginShot(profile);

    this.onSpeech?.(targetObject, profile.name, line, 3200, {
      role: 'character',
      variant: 'normal',
      accent: profile.stageColor,
      voice: profile.voice,
      nearby: true,
    });
    return true;
  }

  /** The officer and the caught driver trade three lines, one at a time. */
  startPoliceFine(target: THREE.Group, policeCar: THREE.Group, officer: THREE.Group, character: THREE.Group, profile: Character, brief = false): Promise<void> {
    this.finish();
    const talk = profile.bustTalks[Math.floor(Math.random() * profile.bustTalks.length)];
    let start = brief ? BRIEF_TALK_START : TALK_START;
    // A repeat visit only gets the officer's opening line, so the next run is not far away
    const lines = (brief ? talk.slice(0, 1) : talk).map((text, index) => {
      const line = { actor: index === 1 ? character : officer, text, start, typed: start + getLineDuration(text) };
      start = line.typed + TALK_PAUSE;
      return line;
    });
    const event: PoliceFineEvent = {
      type: 'police-fine',
      target,
      policeCar,
      officer,
      character,
      lines,
      spoken: 0,
      tail: brief ? BRIEF_TAIL : TALK_PAUSE,
      profile,
      elapsed: 0,
    };
    this.active = event;

    this.beginShot('police');
    return new Promise((resolve) => {
      event.resolve = resolve;
    });
  }

  beginShot(profile: Character | 'police'): void {
    this.inShot = true;
    this.bars.classList.add('active');
    this.bars.closest('#game-root')!.classList.add('in-shot');
    this.onShotStart?.(profile);
  }

  endShot(): void {
    if (!this.inShot) return;
    this.inShot = false;
    this.bars.classList.remove('active');
    this.bars.closest('#game-root')!.classList.remove('in-shot');
    this.onShotEnd?.();
  }

  setTarget(targetObject: THREE.Group): void {
    if (this.active && targetObject) this.active.target = targetObject;
  }

  update(dt: number): void {
    const event = this.active;
    if (!event || !event.target) return;

    if (event.type === 'police-fine') {
      this.updatePoliceFine(event, dt);
      return;
    }

    event.elapsed += dt;
    const t = event.elapsed;
    const progress = THREE.MathUtils.clamp(t / event.duration, 0, 1);
    if (event.transform && t >= event.transform.start) {
      const { start, end, update } = event.transform;
      update(Math.min(1, (t - start) / (end - start)));
    }
    const { profile, target } = event; // The transform may have swapped the target

    // Player drives toward -Z (front is -Z, rear is +Z).
    // Place cinematic camera slightly ahead & to the side for crisp 3/4 front hero shots of driver + action!
    const side = target.position.x > 0.5 ? -1 : 1;
    let offset;
    let lookOffset = new THREE.Vector3(0, 1.15, -0.2);
    let targetFov = 50;

    if (profile.id === 'alper') {
      // Dramatic low 3/4 angle showcasing KTM wheelie & Alper leaning back with GoPro
      offset = new THREE.Vector3(side * 3.85, 1.65, -3.9);
      lookOffset.set(0, 1.25, 0);
      targetFov = 52 + Math.sin(progress * Math.PI) * 10;
    } else if (profile.id === 'borta') {
      // Close 3/4 front-side angle showcasing windows rolling down, white smoke & Börta's flowing brown hair
      offset = new THREE.Vector3(side * 3.3, 1.78, -4.1);
      lookOffset.set(0, 1.18, 0);
      targetFov = 48;
    } else if (profile.id === 'burak') {
      // 3/4 angle low enough to keep the coloured sky behind the drifting Polo
      offset = new THREE.Vector3(side * 3.5, 1.95, -4.5);
      lookOffset.set(0, 1.1, 0);
      targetFov = 49;
    } else {
      // Hero 3/4 angle showcasing Fiesta -> Tank transform & Umut cheering out of the commander hatch!
      offset = new THREE.Vector3(side * 4.2, 2.55, -5.2);
      lookOffset.set(0, 1.45, 0);
      targetFov = 52 + Math.sin(progress * Math.PI) * 6;
    }

    // Smoothly swoop in, hold briefly, then sweep back toward the normal rear chase camera
    const easeOut = THREE.MathUtils.smoothstep(t, event.returnAt, event.duration);
    this.tempCamPos.copy(target.position).add(offset);
    if (easeOut > 0) {
      this.endShot();
      // Orbit around the vehicle instead of cutting past it, so it never leaves the frame
      const from = event.returnFrom ??= this.world.camera.position.clone().sub(target.position);
      const to = new THREE.Vector3(target.position.x * 0.16, 4.9, 12.2).sub(target.position);
      const angle = THREE.MathUtils.lerp(Math.atan2(from.x, from.z), Math.atan2(to.x, to.z), easeOut);
      const radius = THREE.MathUtils.lerp(Math.hypot(from.x, from.z), Math.hypot(to.x, to.z), easeOut);
      this.world.camera.position.set(
        target.position.x + Math.sin(angle) * radius,
        target.position.y + THREE.MathUtils.lerp(from.y, to.y, easeOut),
        target.position.z + Math.cos(angle) * radius,
      );
    } else {
      this.world.camera.position.lerp(this.tempCamPos, Math.min(1, dt * 4.6));
    }
    this.lookTarget.copy(target.position).add(lookOffset);
    if (easeOut > 0) {
      this.lookTarget.lerp(new THREE.Vector3(target.position.x * 0.08, 0.9, -9), easeOut ** 3);
    }
    this.world.camera.lookAt(this.lookTarget);
    this.world.camera.fov += (targetFov + (57 - targetFov) * easeOut - this.world.camera.fov) * Math.min(1, dt * 5);
    this.world.camera.updateProjectionMatrix();

    if (t >= event.duration) this.finish();
  }

  updatePoliceFine(event: PoliceFineEvent, dt: number): void {
    event.elapsed += dt;
    const { target, officer, character } = event;
    const midpointX = (target.position.x + officer.position.x + character.position.x) / 3;
    const midpointZ = (target.position.z + officer.position.z + character.position.z) / 3;
    const side = Math.sign(officer.position.x - target.position.x) || 1;

    this.tempCamPos.set(midpointX - side * 4.6, 3.2, midpointZ - 8.5);
    this.lookTarget.set(midpointX, 1.05, midpointZ + 0.15);
    this.world.camera.position.lerp(this.tempCamPos, Math.min(1, dt * 3.8));
    this.world.camera.lookAt(this.lookTarget);
    this.world.camera.fov += (49 - this.world.camera.fov) * Math.min(1, dt * 4);
    this.world.camera.updateProjectionMatrix();

    animateDriver(target.userData.driver, event.elapsed, { mode: 'sad' });
    const { lines, profile, elapsed } = event;
    const next = lines[event.spoken];
    if (next && elapsed >= next.start) {
      event.spoken++;
      const driverTalks = next.actor === character;
      this.onSpeech?.(next.actor, driverTalks ? profile.name : 'POLİS', next.text, (next.typed - next.start + TALK_PAUSE - TALK_GAP) * 1000, {
        role: 'character',
        variant: 'normal',
        accent: driverTalks ? profile.stageColor : '#d90429',
        voice: driverTalks ? profile.voice : 'male',
        nearby: true,
      });
    }
    const current = lines[event.spoken - 1];
    const speaker = current && elapsed < current.typed ? current.actor : null;
    animateDriver(character, elapsed, { mode: 'sad', speaking: speaker === character });
    animatePoliceOfficer(officer, elapsed, speaker === officer);
    if (elapsed >= lines[lines.length - 1].typed + event.tail) this.finish();
  }

  finish(): void {
    if (!this.active) return;
    const event = this.active;
    this.active = null;
    this.endShot();
    this.world.camera.fov = 57;
    this.world.camera.rotation.z = 0;
    this.world.camera.updateProjectionMatrix();
    event.resolve?.();
  }
}
