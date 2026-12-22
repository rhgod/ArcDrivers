import * as THREE from 'three';
import { animateDriver, animatePoliceOfficer } from '../models/DriverModels.js';

const CINEMATIC_DURATION = 2.1;
const POLICE_FINE_DURATION = 5;

/**
 * Power-up and endgame police citation cinematics.
 */
export class Cinematics {
  constructor(world, audio, { onSpeech } = {}) {
    this.world = world;
    this.audio = audio;
    this.onSpeech = onSpeech;
    this.active = null;
    this.bars = document.querySelector('#cinema-bars');
    this.caption = document.querySelector('#cinema-caption');
    this.captionName = this.caption.querySelector('.caption-name');
    this.captionLine = this.caption.querySelector('.caption-line');
    this.lookTarget = new THREE.Vector3();
    this.tempCamPos = new THREE.Vector3();
  }

  start(profile, targetObject) {
    if (!targetObject || !profile) return false;
    this.active = {
      profile,
      target: targetObject,
      elapsed: 0,
      captionChars: Array.from(`“${profile.line}”`),
    };

    this.bars.classList.add('active');
    this.captionName.textContent = `${profile.name} • ${profile.item.toLocaleUpperCase('tr-TR')}`;
    this.caption.style.setProperty('--cinema-accent', profile.accent);
    this.captionLine.textContent = '';
    this.caption.classList.add('active');

    this.onSpeech?.(targetObject, profile.name, profile.line, 3200, {
      role: 'cinematic',
      variant: 'cinematic',
      accent: profile.accent,
      voice: profile.voice,
    });
    return true;
  }

  startPoliceFine(target, policeCar, officer, character) {
    this.finish();
    this.active = {
      type: 'police-fine',
      target,
      policeCar,
      officer,
      character,
      elapsed: 0,
      captionChars: Array.from('“Polis cezanı yazıyor. Bu gece sürüş sona erdi.”'),
    };

    this.bars.classList.add('active');
    this.captionName.textContent = 'POLİS • CEZA TUTANAĞI';
    this.caption.style.setProperty('--cinema-accent', '#ef5264');
    this.captionLine.textContent = '';
    this.caption.classList.add('active');
    this.onSpeech?.(officer, 'POLİS', 'Bu gece cezan kesildi!', POLICE_FINE_DURATION, {
      role: 'cinematic',
      variant: 'cinematic',
      accent: '#ef5264',
      voice: 'male',
    });

    return new Promise((resolve) => {
      this.active.resolve = resolve;
    });
  }

  setTarget(targetObject) {
    if (this.active && targetObject) this.active.target = targetObject;
  }

  update(dt) {
    const event = this.active;
    if (!event || !event.target) return;

    if (event.type === 'police-fine') {
      this.updatePoliceFine(event, dt);
      return;
    }

    event.elapsed += dt;
    this.updateCaption(event);
    const t = event.elapsed;
    const progress = THREE.MathUtils.clamp(t / CINEMATIC_DURATION, 0, 1);
    const { profile, target } = event;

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
      // Elevated 3/4 angle showcasing Polo's open glass sunroof & Burak's muscular wavy-haired silhouette drifting!
      offset = new THREE.Vector3(side * 3.25, 3.0, -4.35);
      lookOffset.set(0, 1.1, 0);
      targetFov = 49;
    } else {
      // Hero 3/4 angle showcasing Fiesta -> Tank transform & Umut cheering out of the commander hatch!
      offset = new THREE.Vector3(side * 4.2, 2.55, -5.2);
      lookOffset.set(0, 1.45, 0);
      targetFov = 52 + Math.sin(progress * Math.PI) * 6;
    }

    // Smoothly swoop in, hold briefly, then sweep back toward the normal rear chase camera
    const easeOut = THREE.MathUtils.smoothstep(progress, 0.72, 1.0);
    this.tempCamPos.copy(target.position).add(offset);
    if (easeOut > 0) {
      this.tempCamPos.lerp(new THREE.Vector3(target.position.x * 0.16, 4.9, 12.2), easeOut);
    }

    this.world.camera.position.lerp(this.tempCamPos, Math.min(1, dt * 4.6));
    this.lookTarget.copy(target.position).add(lookOffset);
    if (easeOut > 0) {
      this.lookTarget.lerp(new THREE.Vector3(target.position.x * 0.08, 0.9, -9), easeOut);
    }
    this.world.camera.lookAt(this.lookTarget);
    this.world.camera.fov += (targetFov + (57 - targetFov) * easeOut - this.world.camera.fov) * Math.min(1, dt * 5);
    this.world.camera.updateProjectionMatrix();

    if (t >= CINEMATIC_DURATION) this.finish();
  }

  updatePoliceFine(event, dt) {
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
    animateDriver(character, event.elapsed, { mode: 'sad' });
    animatePoliceOfficer(officer, event.elapsed);
    this.updateCaption(event);
    if (event.elapsed >= POLICE_FINE_DURATION) this.finish();
  }

  updateCaption(event) {
    const visible = Math.min(event.captionChars.length, Math.max(0, Math.floor((event.elapsed - 0.24) / 0.032)));
    this.captionLine.textContent = event.captionChars.slice(0, visible).join('');
  }

  finish() {
    if (!this.active) return;
    const event = this.active;
    this.active = null;
    this.bars.classList.remove('active');
    this.caption.classList.remove('active');
    this.world.camera.fov = 57;
    this.world.camera.rotation.z = 0;
    this.world.camera.updateProjectionMatrix();
    event.resolve?.();
  }
}
