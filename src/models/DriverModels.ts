import * as THREE from 'three';
import { mergeStatic } from './MergeStatic.ts';
import { sharedIcosahedron, sharedLambert } from './SharedGeometry.ts';
import type { CharacterId } from '../game/Characters.ts';
import { SKIN_SPECS, createBelt, createCup, createFood, createLuckyCat, createScarf, dressDriver } from './SkinModels.ts';
import type { Food } from './SkinModels.ts';

const lambert = sharedLambert;

// Shared cached geometries & materials for ultra-low allocation overhead
const EYE_MAT = new THREE.MeshBasicMaterial({ color: 0x16191f });
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function createHead({ skinColor, hairColor, style = 'short', female = false, neckRadius = 0.055, headScale = 1 }: {
  skinColor: THREE.ColorRepresentation;
  hairColor: THREE.ColorRepresentation;
  style?: string;
  female?: boolean;
  neckRadius?: number;
  headScale?: number;
}): { headPivot: THREE.Group; hairStrands: THREE.Group[]; mouth: THREE.Mesh } {
  const headPivot = new THREE.Group();
  const skinMat = lambert(skinColor);
  const hairMat = lambert(hairColor);
  const lipMat = lambert(female ? 0xc86b74 : 0xd0927f);

  // Neck
  box(headPivot, neckRadius * 1.9, 0.095, neckRadius * 1.9, skinMat, 0, 0.04, 0);

  const cranium = new THREE.Group();
  cranium.position.set(0, 0.095 + 0.115 * headScale, 0.01);
  cranium.scale.setScalar(headScale);
  headPivot.add(cranium);

  // Crisp low-poly head (8-segment stylized sphere)
  const skull = new THREE.Mesh(sharedIcosahedron(0.125, 1), skinMat);
  skull.scale.set(female ? 0.88 : 0.96, 1.06, 0.96);
  cranium.add(skull);

  // Eyes, brows, nose, mouth (+Z front)
  for (const side of [-1, 1]) {
    box(cranium, 0.028, female ? 0.022 : 0.018, 0.016, EYE_MAT, side * 0.042, 0.016, 0.108);
    box(cranium, 0.042, female ? 0.008 : 0.012, 0.014, hairMat, side * 0.042, 0.043, 0.106, 0, 0, side * (female ? -0.14 : -0.06));
  }
  box(cranium, 0.024, 0.042, 0.03, skinMat, 0, -0.008, 0.118);
  const mouth = box(cranium, female ? 0.046 : 0.052, female ? 0.013 : 0.01, 0.014, lipMat, 0, -0.056, 0.104);

  const hairStrands = [];
  if (style === 'bun') {
    // Hair drawn up: a smooth cap, a parting and two loose strands by the face
    box(cranium, 0.236, 0.092, 0.238, hairMat, 0, 0.096, -0.014);
    box(cranium, 0.218, 0.14, 0.085, hairMat, 0, 0.02, -0.09);
    for (const side of [-1, 1]) {
      box(cranium, 0.1, 0.05, 0.05, hairMat, side * 0.055, 0.094, 0.084, -0.2, side * 0.2, side * -0.28);
      box(cranium, 0.022, 0.17, 0.03, hairMat, side * 0.11, -0.005, 0.055, 0, 0, side * 0.05);
    }
  } else if (style === 'capped') {
    // Short hair under a hat: nothing on top or over the brow
    box(cranium, 0.205, 0.135, 0.085, hairMat, 0, 0.01, -0.085);
    for (const side of [-1, 1]) box(cranium, 0.03, 0.085, 0.12, hairMat, side * 0.105, 0.045, -0.03);
    box(cranium, 0.222, 0.04, 0.2, hairMat, 0, 0.085, -0.022);
  } else if (style === 'short') {
    // Alper & Umut: clean short black hair
    box(cranium, 0.228, 0.088, 0.23, hairMat, 0, 0.092, -0.012);
    box(cranium, 0.21, 0.135, 0.085, hairMat, 0, 0.01, -0.085);
    for (const side of [-1, 1]) {
      box(cranium, 0.036, 0.105, 0.15, hairMat, side * 0.106, 0.035, -0.018);
    }
    // Slight front tuft
    box(cranium, 0.16, 0.042, 0.065, hairMat, 0, 0.118, 0.065, -0.25, 0, 0);
  } else if (style === 'wavy') {
    // Burak: short wavy black hair with distinct angled low-poly tufts
    box(cranium, 0.236, 0.092, 0.235, hairMat, 0, 0.095, -0.012);
    box(cranium, 0.225, 0.14, 0.092, hairMat, 0, 0.01, -0.088);
    for (const side of [-1, 1]) {
      box(cranium, 0.046, 0.115, 0.165, hairMat, side * 0.112, 0.038, -0.016, 0, 0, side * -0.1);
    }
    const waves = [
      [-0.068, 0.142, 0.048, 0.3, -0.25, 0.26],
      [-0.018, 0.158, 0.062, -0.22, 0.2, -0.14],
      [0.036, 0.156, 0.056, 0.26, -0.22, -0.2],
      [0.078, 0.138, 0.036, -0.28, 0.28, -0.28],
      [-0.04, 0.158, -0.028, 0.2, 0.15, 0.16],
      [0.042, 0.156, -0.034, -0.24, -0.18, -0.16],
    ];
    for (const [x, y, z, rx, ry, rz] of waves) {
      box(cranium, 0.064, 0.048, 0.088, hairMat, x, y, z, rx, ry, rz);
    }
  } else if (style === 'long-brown') {
    // Börta: long dark brown hair with articulated swaying locks
    box(cranium, 0.245, 0.096, 0.245, hairMat, 0, 0.098, -0.012);
    // Side-parted soft bangs
    box(cranium, 0.115, 0.052, 0.06, hairMat, -0.046, 0.095, 0.082, -0.22, -0.18, 0.2);
    box(cranium, 0.09, 0.046, 0.058, hairMat, 0.056, 0.092, 0.078, -0.2, 0.2, -0.24);

    // Flowing back curtain (3 wide low-poly locks)
    for (let i = -1; i <= 1; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(i * 0.068, 0.03, -0.095);
      box(pivot, 0.082, 0.34, 0.062, hairMat, 0, -0.16, -0.02, 0.18, 0, i * -0.04);
      pivot.userData = { baseRotX: 0.12, baseRotZ: i * -0.05, phase: i * 0.8, side: i };
      cranium.add(pivot);
      hairStrands.push(pivot);
    }
    // Side shoulder-draping locks visible from front too!
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.116, 0.032, 0.012);
      box(pivot, 0.052, 0.34, 0.072, hairMat, side * 0.008, -0.165, 0.008, 0.04, 0, side * 0.06);
      pivot.userData = { baseRotX: 0, baseRotZ: side * 0.04, phase: side > 0 ? 0.5 : 1.7, side };
      cranium.add(pivot);
      hairStrands.push(pivot);
    }
  }

  return { headPivot, hairStrands, mouth };
}

function createProp(type: string, large = false): THREE.Group {
  const g = new THREE.Group();
  const s = large ? 1.55 : 1.0;
  if (type === 'iqos') {
    box(g, 0.032, 0.032, 0.24, lambert(0xf5f1e8), 0, 0, 0.09);
    box(g, 0.034, 0.034, 0.045, new THREE.MeshBasicMaterial({ color: 0xffaa55 }), 0, 0, 0.215);
    // Subtle dark charcoal charger tip accent
    box(g, 0.035, 0.035, 0.04, lambert(0x3a4048), 0, 0, -0.02);
  } else if (type === 'dumbbell') {
    box(g, 0.42, 0.04, 0.04, lambert(0xd0d8df));
    for (const side of [-1, 1]) {
      box(g, 0.072, 0.19, 0.19, lambert(0x222830), side * 0.18, 0, 0);
      box(g, 0.04, 0.13, 0.13, lambert(0x4a5562), side * 0.225, 0, 0);
    }
  } else if (type === 'money') {
    const mat = new THREE.MeshBasicMaterial({ color: 0x76eb8f, side: THREE.DoubleSide });
    const darkBand = new THREE.MeshBasicMaterial({ color: 0x2f8f4e, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      box(g, 0.22, 0.018, 0.115, mat, (i - 1) * 0.03, i * 0.02, 0.05, -0.35 + i * 0.12, (i - 1) * 0.28, 0.1 * i);
    }
    box(g, 0.045, 0.045, 0.12, darkBand, 0, 0.02, 0.05, -0.25, 0, 0);
  } else if (type === 'gopro') {
    box(g, 0.14, 0.1, 0.085, lambert(0x1b2028));
    box(g, 0.062, 0.062, 0.04, new THREE.MeshBasicMaterial({ color: 0x5be0ff }), 0, 0, 0.05);
    box(g, 0.024, 0.024, 0.02, new THREE.MeshBasicMaterial({ color: 0xff3048 }), 0.045, 0.03, 0.048);
  }
  g.scale.setScalar(s);
  return g;
}

/**
 * Lightweight, expressive low-poly 3D driver figures tailored to each character's exact physical traits.
 */
export function createDriver(characterId: CharacterId = 'alper', { pose = 'car', tankHatch = false, outfit = false, food = 'pizza' }: {
  pose?: 'car' | 'standing' | 'bike';
  tankHatch?: boolean;
  outfit?: boolean; // The driver's own skin (SkinModels.ts)
  food?: Food; // What the cook holds
} = {}): THREE.Group {
  const root = new THREE.Group();
  const specs = {
    alper: {
      skin: 0xf2d1b8, hair: 0x15171a, style: 'short', female: false,
      top: 0x20262e, accent: 0xff641f, pants: 0x233044,
      shoulderW: 0.42, chestW: 0.34, chestD: 0.22, waistW: 0.28, torsoH: 0.48,
      armW: 0.11, foreW: 0.085, legW: 0.14, neckR: 0.055, sleeveless: false, headScale: 1.0,
    },
    borta: {
      skin: 0xf5d6c2, hair: 0x382115, style: 'long-brown', female: true,
      top: 0x9c4866, accent: 0xeadcd5, pants: 0x2b3342,
      shoulderW: 0.34, chestW: 0.28, chestD: 0.19, waistW: 0.22, torsoH: 0.44,
      armW: 0.088, foreW: 0.072, legW: 0.125, neckR: 0.045, sleeveless: false, headScale: 0.96,
    },
    burak: {
      skin: 0xf0cbb0, hair: 0x141518, style: 'wavy', female: false,
      top: 0x1b2b42, accent: 0xf2f5f8, pants: 0x242830,
      shoulderW: 0.56, chestW: 0.46, chestD: 0.28, waistW: 0.30, torsoH: 0.51,
      armW: 0.165, foreW: 0.12, legW: 0.165, neckR: 0.07, sleeveless: true, headScale: 1.02,
    },
    umut: {
      skin: 0xf3d2ba, hair: 0x17191d, style: 'short', female: false,
      top: 0x4b5a40, accent: 0xdcc995, pants: 0x2b323b,
      shoulderW: 0.35, chestW: 0.28, chestD: 0.185, waistW: 0.23, torsoH: 0.47,
      armW: 0.092, foreW: 0.074, legW: 0.12, neckR: 0.048, sleeveless: false, headScale: 0.98,
    },
  };

  const base = specs[characterId] ?? specs.alper;
  const worn = outfit ? SKIN_SPECS[characterId] : null;
  const s = worn ? { ...base, top: worn.top, accent: worn.accent, pants: worn.pants, style: worn.style } : base;
  const skinMat = lambert(s.skin);
  const topMat = lambert(s.top);
  const accentMat = lambert(s.accent);
  const pantsMat = lambert(s.pants);

  const isStanding = pose === 'standing';
  const hipY = isStanding ? 0.78 : 0.04;
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, hipY, 0);
  root.add(torsoPivot);

  if (!tankHatch) {
    box(root, s.waistW, 0.14, 0.24, pantsMat, 0, hipY, 0);
    if (isStanding) {
      const shoeMat = lambert(worn ? worn.shoe : characterId === 'borta' ? 0xf0e4dd : (characterId === 'alper' ? 0xf2f4f7 : 0x242830));
      const legSpread = characterId === 'burak' ? 0.115 : (characterId === 'borta' ? 0.085 : 0.095);
      for (const side of [-1, 1]) {
        // Thigh
        box(root, s.legW, 0.37, s.legW * 0.98, pantsMat, side * legSpread, 0.56, 0);
        // Shin
        box(root, s.legW * 0.86, 0.36, s.legW * 0.86, pantsMat, side * legSpread, 0.23, 0);
        // Sneaker / boot resting flush at y = 0
        box(root, s.legW * 0.92, 0.09, 0.22, shoeMat, side * legSpread, 0.045, 0.045);
      }
    } else {
      const spread = pose === 'bike' ? 0.18 : 0.105;
      for (const side of [-1, 1]) {
        box(root, s.legW, s.legW * 0.92, 0.34, pantsMat, side * spread, pose === 'bike' ? -0.04 : 0.03, 0.18, pose === 'bike' ? 0.25 : 0, 0, side * (pose === 'bike' ? -0.15 : 0));
        box(root, s.legW * 0.85, 0.3, s.legW * 0.88, pantsMat, side * (spread + (pose === 'bike' ? 0.05 : 0)), -0.18, 0.34, pose === 'bike' ? 0.3 : -0.2, 0, 0);
      }
    }
  }

  // Sculpted tapered low-poly torso
  box(torsoPivot, s.waistW, s.torsoH * 0.48, s.chestD * 0.92, topMat, 0, s.torsoH * 0.24, 0);
  box(torsoPivot, s.shoulderW, s.torsoH * 0.56, s.chestD, topMat, 0, s.torsoH * 0.72, 0.01);

  if (outfit) {
    // Dressed further down, once the arms exist
  } else if (characterId === 'alper') {
    box(torsoPivot, 0.05, s.torsoH * 0.86, s.chestD + 0.02, accentMat, 0, s.torsoH * 0.52, 0.015);
  } else if (characterId === 'burak') {
    // Broad sculpted traps / white athletic shoulder stripes
    for (const side of [-1, 1]) {
      box(torsoPivot, 0.12, 0.08, s.chestD * 0.9, accentMat, side * 0.18, s.torsoH * 0.96, 0.01);
    }
    box(torsoPivot, 0.18, 0.06, 0.04, accentMat, 0, s.torsoH * 0.92, s.chestD * 0.5 + 0.01);
  } else if (characterId === 'umut') {
    box(torsoPivot, 0.08, 0.04, 0.025, accentMat, 0.07, s.torsoH * 0.72, s.chestD * 0.5 + 0.012);
  }

  const { headPivot, hairStrands, mouth } = createHead({
    skinColor: s.skin,
    hairColor: s.hair,
    style: s.style,
    female: s.female,
    neckRadius: s.neckR,
    headScale: s.headScale,
  });
  headPivot.position.set(0, s.torsoH * 0.98, 0.01);
  torsoPivot.add(headPivot);

  const buildArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (s.shoulderW * 0.52 + s.armW * 0.35), s.torsoH * 0.86, 0.01);
    torsoPivot.add(shoulder);

    const upperMat = s.sleeveless ? skinMat : topMat;
    if (s.sleeveless) box(shoulder, s.armW * 1.12, 0.09, s.armW * 1.12, topMat, 0, -0.02, 0);
    box(shoulder, s.armW, 0.25, s.armW, upperMat, 0, -0.12, 0.01);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.22, 0.01);
    shoulder.add(elbow);

    const foreMat = (s.sleeveless || (!(outfit && characterId === 'borta') && (characterId === 'borta' || characterId === 'umut'))) ? skinMat : topMat;
    box(elbow, s.foreW, s.foreW, 0.24, foreMat, 0, 0, 0.11);
    const hand = box(elbow, s.foreW * 1.05, s.foreW * 0.95, 0.08, skinMat, 0, 0, 0.24);
    return { shoulder, elbow, hand };
  };

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  if (pose === 'bike') {
    torsoPivot.rotation.x = 0.34;
    headPivot.rotation.x = -0.26;
    leftArm.shoulder.rotation.set(-0.95, -0.18, 0.14);
    rightArm.shoulder.rotation.set(-0.95, 0.18, -0.14);
  } else if (isStanding) {
    // Relaxed heroic standing showcase pose with signature item clearly held forward!
    torsoPivot.rotation.set(0, 0, 0);
    leftArm.shoulder.rotation.set(-0.18, 0, 0.22);
    leftArm.elbow.rotation.set(0.95, 0, 0);
    rightArm.shoulder.rotation.set(-0.65, -0.18, -0.24);
    rightArm.elbow.rotation.set(-0.85, 0.12, 0);
    if (characterId === 'umut') {
      // Umut proudly holds fan of money up in his left hand
      leftArm.shoulder.rotation.set(-0.82, 0.15, 0.22);
      leftArm.elbow.rotation.set(-0.65, -0.1, 0);
      rightArm.shoulder.rotation.set(-0.15, 0, -0.2);
      rightArm.elbow.rotation.set(0.9, 0, 0);
    }
  } else if (tankHatch) {
    leftArm.shoulder.rotation.set(-2.35, 0, 0.38);
    rightArm.shoulder.rotation.set(-2.2, 0, -0.35);
  } else {
    torsoPivot.rotation.x = -0.05;
    leftArm.shoulder.rotation.set(-0.88, -0.28, 0.16);
    leftArm.elbow.rotation.set(-0.35, -0.18, 0);
    rightArm.shoulder.rotation.set(-0.88, 0.28, -0.16);
    rightArm.elbow.rotation.set(-0.35, 0.18, 0);
  }

  const iqosProp = characterId === 'borta' && !outfit ? createProp('iqos', isStanding) : null;
  if (iqosProp) { iqosProp.visible = isStanding; rightArm.hand.add(iqosProp); }
  const dumbbellProp = characterId === 'burak' && !outfit ? createProp('dumbbell', isStanding) : null;
  if (dumbbellProp) { dumbbellProp.visible = isStanding; rightArm.hand.add(dumbbellProp); }
  const moneyProp = characterId === 'umut' && !outfit ? createProp('money', isStanding) : null;
  if (moneyProp) { moneyProp.visible = isStanding; leftArm.hand.add(moneyProp); }
  const goproProp = characterId === 'alper' && !outfit ? createProp('gopro', isStanding) : null;
  if (goproProp) { goproProp.visible = isStanding; rightArm.hand.add(goproProp); }

  let skinProp: THREE.Group | null = null;
  let scarfProp: THREE.Group | null = null;
  if (outfit) {
    dressDriver(characterId, {
      torso: torsoPivot, head: headPivot, hips: root,
      arms: [{ ...leftArm, side: 1 }, { ...rightArm, side: -1 }],
      torsoH: s.torsoH, chestD: s.chestD, shoulderW: s.shoulderW, waistW: s.waistW, standing: isStanding,
    });
    skinProp = characterId === 'alper' ? createFood(food)
      : characterId === 'borta' ? createLuckyCat() : characterId === 'burak' ? createBelt() : createCup();
    skinProp.visible = isStanding;
    // On the elbow, not the hand: the hand mesh is scaled and would shrink what it holds
    if (characterId === 'burak') {
      skinProp.position.set(0.11, s.torsoH * 0.68, s.chestD / 2 + 0.055);
      skinProp.rotation.set(-0.08, 0.12, 1.12);
      skinProp.scale.setScalar(1.05);
      torsoPivot.add(skinProp);
    } else {
      rightArm.elbow.add(skinProp);
    }
    if (characterId === 'umut' && isStanding) {
      scarfProp = createScarf();
      torsoPivot.add(scarfProp);
    }
  }

  root.userData = {
    skinProp, scarfProp, characterId, pose, tankHatch, torsoPivot, headPivot,
    leftArm, rightArm, hairStrands, mouth,
    iqosProp, dumbbellProp, moneyProp, goproProp,
  };
  // Everything animateDriver moves, scales or hides
  mergeStatic(root, `driver:${characterId}:${pose}:${tankHatch}:${outfit ? food : ''}`, [
    torsoPivot, headPivot, leftArm.shoulder, leftArm.elbow, rightArm.shoulder, rightArm.elbow, ...hairStrands, mouth,
    iqosProp, dumbbellProp, moneyProp, goproProp, skinProp, scarfProp, skinProp?.userData.paw,
  ]);
  return root;
}

export function createPoliceOfficer() {
  const root = new THREE.Group();
  const uniformMat = lambert(0x183b61);
  const pantsMat = lambert(0x202d3b);
  const skinMat = lambert(0xe9c5a9);
  const bootMat = lambert(0x151b22);
  const paperMat = new THREE.MeshBasicMaterial({ color: 0xf3ecd9, side: THREE.DoubleSide });
  const metalMat = lambert(0xb9c6cf);

  for (const side of [-1, 1]) {
    box(root, 0.15, 0.72, 0.16, pantsMat, side * 0.1, 0.42, 0);
    box(root, 0.18, 0.1, 0.27, bootMat, side * 0.1, 0.05, 0.045);
  }
  box(root, 0.44, 0.53, 0.25, uniformMat, 0, 1.08, 0);
  box(root, 0.45, 0.08, 0.27, bootMat, 0, 0.82, 0);
  box(root, 0.12, 0.1, 0.025, metalMat, 0.12, 1.2, 0.135);

  const { headPivot } = createHead({
    skinColor: 0xe9c5a9,
    hairColor: 0x20252c,
    style: 'short',
  });
  headPivot.position.set(0, 1.38, 0.01);
  root.add(headPivot);
  box(root, 0.3, 0.045, 0.28, uniformMat, 0, 1.66, 0.02);
  box(root, 0.23, 0.1, 0.2, uniformMat, 0, 1.71, -0.015);
  box(root, 0.08, 0.06, 0.025, metalMat, 0, 1.71, 0.095);

  const buildArm = (side: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 1.3, 0.02);
    root.add(shoulder);
    box(shoulder, 0.13, 0.25, 0.14, uniformMat, 0, -0.1, 0);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0.03);
    shoulder.add(elbow);
    box(elbow, 0.11, 0.23, 0.12, uniformMat, 0, -0.1, 0.03);
    const hand = box(elbow, 0.085, 0.085, 0.09, skinMat, 0, -0.22, 0.08);
    return { shoulder, elbow, hand };
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const clipboard = new THREE.Group();
  clipboard.position.set(0.02, 1.03, 0.23);
  clipboard.rotation.x = -0.08;
  box(clipboard, 0.31, 0.39, 0.035, bootMat);
  box(clipboard, 0.27, 0.34, 0.008, paperMat, 0, 0, 0.022);
  box(clipboard, 0.12, 0.025, 0.012, metalMat, 0, 0.16, 0.03);
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x43505c });
  box(clipboard, 0.18, 0.018, 0.006, inkMat, 0, 0.12, 0.028);
  for (let i = 0; i < 4; i++) {
    box(clipboard, 0.19, 0.008, 0.006, inkMat, 0, 0.08 - i * 0.055, 0.028);
  }
  root.add(clipboard);

  const pen = box(rightArm.hand, 0.018, 0.018, 0.22, bootMat, 0, 0.02, 0.12, -0.5, 0, 0.16);
  root.userData = { headPivot, leftArm, rightArm, clipboard, pen };
  mergeStatic(root, 'officer', [headPivot, leftArm.shoulder, leftArm.elbow, rightArm.shoulder, rightArm.elbow]);
  return root;
}

const VEST_MAT = new THREE.MeshBasicMaterial({ color: 0xd8f24a });
const PAPER_MAT = new THREE.MeshBasicMaterial({ color: 0xfff6dc });

/** Recruiting soldier who waves Umut's draft papers in the middle of the road. */
export function createSoldier(): THREE.Group {
  const root = new THREE.Group();
  const uniform = lambert(0x6f7d4c);
  const uniformDark = lambert(0x4a5633);
  const boot = lambert(0x1b1d18);
  const skin = lambert(0xe2b997);

  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.11, 0.82, 0);
    box(hip, 0.17, 0.66, 0.18, uniformDark, 0, -0.36, 0);
    box(hip, 0.18, 0.18, 0.29, boot, 0, -0.73, 0.05);
    root.add(hip);
    return hip;
  });
  box(root, 0.47, 0.56, 0.27, uniform, 0, 1.09, 0);
  box(root, 0.48, 0.08, 0.29, boot, 0, 0.83, 0);
  // Reflective bands keep him readable from far away at night
  box(root, 0.485, 0.06, 0.285, VEST_MAT, 0, 1.0, 0);
  for (const side of [-1, 1]) box(root, 0.06, 0.4, 0.285, VEST_MAT, side * 0.13, 1.18, 0);

  const { headPivot } = createHead({ skinColor: 0xe2b997, hairColor: 0x2a2620, style: 'short' });
  headPivot.position.set(0, 1.38, 0.01);
  root.add(headPivot);
  // Helmet
  box(headPivot, 0.31, 0.12, 0.32, uniformDark, 0, 0.32, 0);
  box(headPivot, 0.24, 0.07, 0.25, uniformDark, 0, 0.41, 0);

  const [leftArm, rightArm] = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 1.3, 0);
    box(shoulder, 0.13, 0.5, 0.14, uniform, 0, -0.22, 0);
    box(shoulder, 0.1, 0.1, 0.11, skin, 0, -0.5, 0);
    root.add(shoulder);
    return shoulder;
  });
  box(rightArm, 0.34, 0.44, 0.02, PAPER_MAT, 0, -0.7, 0);

  root.scale.setScalar(1.3);
  root.userData = { headPivot, legs, leftArm, rightArm, time: 0 };
  mergeStatic(root, 'soldier', [headPivot, ...legs, leftArm, rightArm]);
  return root;
}

/** `run` is the sideways effort from -1 to 1; at 0 he stands his ground and waves. */
export function animateSoldier(soldier: THREE.Group, time: number, run: number): void {
  const { legs, leftArm, rightArm } = soldier.userData;
  const effort = Math.abs(run);
  soldier.rotation.y = run * 0.9;
  soldier.position.y = effort * Math.abs(Math.sin(time * 13)) * 0.09;
  legs[0].rotation.x = Math.sin(time * 13) * 0.75 * effort;
  legs[1].rotation.x = -legs[0].rotation.x;
  leftArm.rotation.set(-1.45, 0, 0.12);
  rightArm.rotation.set(0, 0, 2.75 + Math.sin(time * 9) * 0.3);
}

export function animatePoliceOfficer(officer: THREE.Group | null, time: number, speaking = false): void {
  if (!officer?.userData?.leftArm) return;
  const { headPivot, leftArm, rightArm } = officer.userData;
  // Looks up from the ticket book to talk
  headPivot.rotation.set(speaking ? 0.02 + Math.sin(time * 16) * 0.07 : 0.24 + Math.sin(time * 2.2) * 0.025, 0, 0);
  leftArm.shoulder.rotation.set(-0.92, 0, 0.32);
  leftArm.elbow.rotation.set(-0.42, 0, 0);
  rightArm.shoulder.rotation.set(-0.96, 0, -0.28);
  rightArm.elbow.rotation.set(-0.38 + Math.sin(time * 11) * 0.12, 0, 0);
}

export function animateDriver(driver: THREE.Group | null, time: number, {
  mode = 'drive',
  steer = 0,
  speaking = false,
  wind = 0.25,
}: {
  mode?: string;
  steer?: number;
  speaking?: boolean;
  wind?: number;
} = {}): void {
  if (!driver?.userData?.torsoPivot) return;
  const { characterId, pose, torsoPivot, headPivot, leftArm, rightArm, hairStrands, mouth, iqosProp, dumbbellProp, moneyProp, goproProp } = driver.userData;

  const { skinProp, scarfProp } = driver.userData;
  if (skinProp) skinProp.visible = mode === 'showcase';
  if (scarfProp) scarfProp.visible = mode === 'showcase';
  if (skinProp && mode === 'showcase') {
    const talk = speaking ? Math.sin(time * 22) * 0.06 : 0;
    if (mouth) mouth.scale.y = speaking ? 0.014 + Math.abs(Math.sin(time * 20)) * 0.025 : 0.012;
    for (const strand of hairStrands ?? []) strand.rotation.set(strand.userData.baseRotX, 0, strand.userData.baseRotZ);
    poseSkin(driver, time, talk);
    return;
  }

  if (iqosProp) iqosProp.visible = mode === 'smoke' || mode === 'showcase';
  if (dumbbellProp) dumbbellProp.visible = mode === 'drift' || mode === 'showcase';
  if (moneyProp) moneyProp.visible = mode === 'tank' || mode === 'money' || mode === 'showcase';
  if (goproProp) goproProp.visible = mode === 'wheelie' || mode === 'showcase';

  const talkBob = speaking ? Math.sin(time * 22) * 0.06 : 0;
  if (mouth) mouth.scale.y = speaking ? 0.014 + Math.abs(Math.sin(time * 20)) * 0.025 : 0.012;

  if (hairStrands?.length) {
    const strength = mode === 'smoke' ? 1.0 : Math.max(0.2, wind);
    for (const strand of hairStrands) {
      const { baseRotX, baseRotZ, phase, side } = strand.userData;
      strand.rotation.x = baseRotX - (0.14 + Math.sin(time * 5.2 + phase) * 0.14) * strength;
      strand.rotation.z = baseRotZ + (Math.cos(time * 4.1 + phase) * 0.08 + (side || 0) * 0.05) * strength;
    }
  }

  if (mode === 'sad') {
    const sigh = Math.sin(time * 1.8);
    torsoPivot.rotation.set(0.12 + Math.max(0, sigh) * 0.07, 0, 0.035);
    headPivot.rotation.set(speaking ? 0.08 + talkBob : 0.42 + Math.max(0, sigh) * 0.12, -0.1, 0.04);
    if (pose === 'standing') {
      leftArm.shoulder.rotation.set(-0.12, 0.08, 0.32);
      leftArm.elbow.rotation.set(0.2, 0, 0);
      rightArm.shoulder.rotation.set(0.1, -0.12, 2.05 + Math.sin(time * 2.4) * 0.08);
      rightArm.elbow.rotation.set(-1.25 + Math.sin(time * 2.4) * 0.12, 0.1, 0);
    } else {
      leftArm.shoulder.rotation.set(-0.58, -0.08, 0.12);
      leftArm.elbow.rotation.set(-0.2, 0, 0);
      rightArm.shoulder.rotation.set(-0.58, 0.08, -0.12);
      rightArm.elbow.rotation.set(-0.2, 0, 0);
    }
    return;
  }

  if (mode === 'wheelie' && characterId === 'alper') {
    torsoPivot.rotation.x = 0.16 + Math.sin(time * 6) * 0.04;
    headPivot.rotation.set(-0.14 + talkBob, Math.sin(time * 2.8) * 0.18, 0);
    leftArm.shoulder.rotation.set(-1.12, -0.15, 0.12);
    rightArm.shoulder.rotation.set(-1.75 + Math.sin(time * 7) * 0.18, -0.18, -0.45);
    return;
  }

  if (mode === 'smoke' && characterId === 'borta') {
    torsoPivot.rotation.set(-0.04, Math.sin(time * 1.8) * 0.1, 0);
    headPivot.rotation.set(0.02 + talkBob * 0.6, 0.22 + Math.sin(time * 2.1) * 0.15, 0.04);
    leftArm.shoulder.rotation.set(-0.88, -0.25, 0.18);
    const puff = 0.5 + 0.5 * Math.sin(time * 3.1);
    rightArm.shoulder.rotation.set(-1.25 - puff * 0.35, -0.15, -0.22);
    rightArm.elbow.rotation.set(-0.85 - puff * 0.3, 0.25, 0);
    return;
  }

  if (mode === 'drift' && characterId === 'burak') {
    torsoPivot.rotation.set(-0.08, -steer * 0.22 + Math.sin(time * 3.2) * 0.08, steer * 0.08);
    headPivot.rotation.set(talkBob, Math.sin(time * 3.2) * 0.24 - steer * 0.2, 0);
    leftArm.shoulder.rotation.set(-0.92, -0.3 + steer * 0.25, 0.22);
    const curl = Math.sin(time * 9.5) * 0.42;
    rightArm.shoulder.rotation.set(-1.62 + curl * 0.25, -0.1, -0.58);
    rightArm.elbow.rotation.set(-0.95 + curl, 0.1, 0);
    return;
  }

  if (mode === 'tank') {
    torsoPivot.rotation.set(Math.sin(time * 9) * 0.09, Math.sin(time * 4.5) * 0.22, Math.sin(time * 7) * 0.06);
    headPivot.rotation.set(-0.08 + talkBob, Math.sin(time * 5.2) * 0.26, 0);
    const wave = Math.sin(time * 13) * 0.34;
    leftArm.shoulder.rotation.set(-2.45 + wave * 0.45, 0.1, 0.42 + Math.abs(wave) * 0.18);
    rightArm.shoulder.rotation.set(-2.35 - wave * 0.45, -0.1, -0.42 - Math.abs(wave) * 0.18);
    return;
  }

  if (mode === 'showcase') {
    const breathe = Math.sin(time * 2.1) * 0.025;
    torsoPivot.rotation.set(breathe, Math.sin(time * 0.8) * 0.08, 0);
    headPivot.rotation.set(talkBob, Math.sin(time * 1.1) * 0.16, 0);
    const flex = Math.sin(time * 2.6) * 0.16;
    if (characterId === 'burak') {
      // Burak gently curls his dumbbell showing off his muscular arms!
      leftArm.shoulder.rotation.set(-0.22, 0, 0.28);
      leftArm.elbow.rotation.set(0.85, 0, 0);
      rightArm.shoulder.rotation.set(-0.78, -0.15, -0.32);
      rightArm.elbow.rotation.set(-1.15 + flex, 0.15, 0);
    } else if (characterId === 'umut') {
      // Umut waves fan of money excitedly
      leftArm.shoulder.rotation.set(-1.05 + flex * 0.4, 0.18, 0.26);
      leftArm.elbow.rotation.set(-0.65, -0.12, 0);
      rightArm.shoulder.rotation.set(-0.18, 0, -0.2);
      rightArm.elbow.rotation.set(0.85, 0, 0);
    } else if (characterId === 'borta') {
      // Börta holds IQOS casually with flowing hair gently swaying in breeze
      leftArm.shoulder.rotation.set(-0.18, 0, 0.22);
      leftArm.elbow.rotation.set(0.92, 0, 0);
      rightArm.shoulder.rotation.set(-0.85 + flex * 0.35, -0.12, -0.24);
      rightArm.elbow.rotation.set(-0.92 + flex * 0.25, 0.15, 0);
    } else {
      // Alper holds GoPro kamera up toward camera
      leftArm.shoulder.rotation.set(-0.2, 0, 0.22);
      leftArm.elbow.rotation.set(0.9, 0, 0);
      rightArm.shoulder.rotation.set(-1.02 + flex * 0.3, -0.15, -0.26);
      rightArm.elbow.rotation.set(-0.55, 0.1, 0);
    }
    return;
  }

  const breathe = Math.sin(time * 2.2) * 0.025;
  if (pose === 'bike') {
    torsoPivot.rotation.set(0.32 + breathe, 0, steer * 0.16);
    headPivot.rotation.set(-0.24 + talkBob, steer * 0.22 + Math.sin(time * 1.6) * 0.08, -steer * 0.08);
    leftArm.shoulder.rotation.set(-0.95, -0.18, 0.14);
    rightArm.shoulder.rotation.set(-0.95, 0.18, -0.14);
  } else {
    torsoPivot.rotation.set(-0.05 + breathe, steer * 0.08, steer * 0.06);
    headPivot.rotation.set(talkBob, steer * 0.26 + Math.sin(time * 1.4) * 0.09, 0);
    leftArm.shoulder.rotation.set(-0.88, -0.28 + steer * 0.2, 0.16);
    leftArm.elbow.rotation.set(-0.35, -0.18, 0);
    rightArm.shoulder.rotation.set(-0.88, 0.28 + steer * 0.2, -0.16);
    rightArm.elbow.rotation.set(-0.35, 0.18, 0);
  }
}

type Arm = { shoulder: THREE.Group; elbow: THREE.Group };
type Angles = [number, number, number];

/** How each skin stands to show itself and what it holds. */
function poseSkin(driver: THREE.Group, time: number, talk: number): void {
  const { characterId, torsoPivot, headPivot, leftArm, rightArm, skinProp, scarfProp } = driver.userData;
  const sway = Math.sin(time * 2.6);
  const set = (arm: Arm, shoulder: Angles, elbow: Angles): void => {
    arm.shoulder.rotation.set(...shoulder);
    arm.elbow.rotation.set(...elbow);
  };
  torsoPivot.rotation.set(Math.sin(time * 2.1) * 0.02, Math.sin(time * 0.8) * 0.06, 0);
  headPivot.rotation.set(talk, Math.sin(time * 1.1) * 0.12, 0);

  if (characterId === 'burak') {
    // Fists up, bouncing on the guard
    set(leftArm, [-0.7 + sway * 0.05, 0, 0.22], [-0.75, -0.5, 0]);
    set(rightArm, [-0.85 - sway * 0.05, 0, -0.2], [-0.7, 0.55, 0]);
    return;
  }
  const hold: Record<string, [Angles, Angles, THREE.Vector3Tuple, number]> = {
    // shoulder, elbow, where the object sits from the hand, its size
    alper: [[0, 0, -0.52], [-0.45 + sway * 0.04, -0.15, 0], [-0.07, 0.08, 0.07], 1.15],
    borta: [[0, 0, -0.55], [-0.35 + sway * 0.04, -0.2, 0], [-0.08, 0.13, 0.03], 1.15],
    umut: [[0, 0, -0.75], [-0.6, -0.3, 0], [-0.08, 0.16, 0.02], 1.2],
  };
  const [shoulder, elbow, offset, size] = hold[characterId];
  set(rightArm, shoulder, elbow);
  if (characterId === 'umut') set(leftArm, [-2.6 + sway * 0.1, 0, 0.42], [1.15, 0, 0]);
  else set(leftArm, [-0.1, 0, 0.26], [0.95, 0, 0]);

  // Kept upright whatever the arm does
  const chain = new THREE.Quaternion().setFromEuler(rightArm.shoulder.rotation)
    .multiply(new THREE.Quaternion().setFromEuler(rightArm.elbow.rotation));
  const upright = chain.clone().invert();
  skinProp.quaternion.copy(upright).multiply(new THREE.Quaternion().setFromEuler(
    new THREE.Euler(characterId === 'alper' ? 0.7 : 0, 0, 0)));
  skinProp.position.set(...offset).applyQuaternion(upright).add(new THREE.Vector3(0, 0, 0.24));
  skinProp.scale.setScalar(size);
  const paw = skinProp.userData.paw as THREE.Group | undefined;
  if (paw) paw.rotation.x = Math.sin(time * 5) * 0.5;
  if (scarfProp) {
    // Held by one end in the raised fist, the rest flying over his head
    torsoPivot.updateMatrixWorld(true);
    const fist = torsoPivot.worldToLocal(leftArm.elbow.localToWorld(new THREE.Vector3(0, 0, 0.24)));
    const angle = -0.12 + sway * 0.14;
    scarfProp.position.set(fist.x - Math.cos(angle) * 0.33, fist.y - Math.sin(angle) * 0.33, fist.z);
    scarfProp.rotation.set(0, 0, angle);
  }
}

export function createTrafficDriver(gender: 'male' | 'female' = 'male'): THREE.Group {
  const g = new THREE.Group();
  const skinMat = lambert(0xe8c4a8);
  const shirtMat = lambert(gender === 'female' ? 0x865067 : 0x364656);
  const hairMat = lambert(gender === 'female' ? 0x3e2719 : 0x1c1e22);
  box(g, gender === 'female' ? 0.3 : 0.36, 0.4, 0.2, shirtMat, 0, 0.2, 0);
  box(g, 0.22, 0.24, 0.22, skinMat, 0, 0.54, 0.01);
  box(g, 0.24, 0.1, 0.24, hairMat, 0, 0.65, -0.01);
  if (gender === 'female') box(g, 0.24, 0.26, 0.08, hairMat, 0, 0.47, -0.1);
  return g;
}
