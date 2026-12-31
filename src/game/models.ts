import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  CAGE_POS,
  CAR_POS,
  FLOOR_PLAN_POSTER,
  FURNITURE_COLLIDERS,
  NESTS,
  ROOMS,
  SABOTAGE_SPOTS,
  WALL_HEIGHT,
  WALL_SEGMENTS,
  WALL_THICKNESS,
} from './houseData';
import { groundHeightAt, sampleMudField } from './noise';
import {
  GuardedReflector,
  guardReflectors,
  MirrorReflectorShader,
  PuddleReflectorShader,
  WetTileReflectorShader,
  WoodGlossReflectorShader,
} from './reflections';
import {
  createBrickStoneTextures,
  createBrushedMetalTextures,
  createCarMudTextures,
  createCrateTextures,
  createDirectionSignTexture,
  createEdgeAOTexture,
  createFloorPlanPosterTexture,
  createFurnitureWoodTextures,
  createLightConeTexture,
  createMarbleTextures,
  createMenuBoardTexture,
  createMoonSurfaceTexture,
  createMudGroundTextures,
  createNameBadgeSprite,
  createNightSkyTexture,
  createPuddleMaskTexture,
  createRectAOTexture,
  createRugTexture,
  createSoftGlowTexture,
  createStoneFloorTextures,
  createTableclothTextures,
  createTileFloorTextures,
  createWainscotWallTexture,
  createWoodFloorTextures,
} from './textures';
import { RatProfile } from './types';

export interface RatRig {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  tailSegments: THREE.Mesh[];
  feet: THREE.Mesh[];
  headGroup: THREE.Group;
  badge: THREE.Sprite;
  emote: THREE.Sprite;
  shadow: THREE.Mesh;
}

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  netGroup: THREE.Group;
  trapHoldGroup: THREE.Group;
  broomGroup: THREE.Group;
  shadow: THREE.Mesh;
  netHoopWorld: THREE.Object3D;
}

export interface TrapRig {
  group: THREE.Group;
  springBar: THREE.Group;
  cheese: THREE.Mesh;
  ring: THREE.Mesh;
  aromaGroup: THREE.Group;
}

export interface SabotageRig {
  group: THREE.Group;
  messGroup: THREE.Group;
  alertRing: THREE.Mesh;
  beacon: THREE.Mesh;
}

export interface HouseBuildResult {
  group: THREE.Group;
  fireMeshes: THREE.Mesh[];
  fireLight: THREE.PointLight;
  clockMinuteHand: THREE.Object3D;
  clockHourHand: THREE.Object3D;
  sabotageRigs: Map<string, SabotageRig>;
  cageInteriorCenter: THREE.Vector3;
  reflectors: GuardedReflector[];
  puddleTimeUniform: { value: number };
  ambientDust: THREE.Points;
  steamPuffs: THREE.Sprite[];
  rainLines: THREE.LineSegments;
  candleLights: THREE.PointLight[];
  porchLanternLight: THREE.PointLight;
  disposables: {
    geometries: THREE.BufferGeometry[];
    materials: THREE.Material[];
    textures: THREE.Texture[];
  };
}

function makeMat(
  color: number,
  roughness = 0.72,
  metalness = 0.04,
  flatShading = true,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading,
    ...extra,
  });
}

// Composite faceted low-poly rat matching the attached screenshot (Lisa & Tom!)
export function createRatModel(
  profile: RatProfile,
  shadowTex: THREE.CanvasTexture,
  furTex?: { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
): RatRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const furMat = makeMat(
    profile.furColor,
    furTex ? 1.0 : 0.88,
    0.0,
    true,
    furTex
      ? {
          bumpMap: furTex.bumpMap,
          bumpScale: 0.025,
          roughnessMap: furTex.roughnessMap,
        }
      : undefined,
  );
  const bellyMat = makeMat(
    profile.bellyColor,
    furTex ? 1.0 : 0.92,
    0.0,
    true,
    furTex
      ? {
          bumpMap: furTex.bumpMap,
          bumpScale: 0.018,
          roughnessMap: furTex.roughnessMap,
        }
      : undefined,
  );
  const pinkMat = makeMat(0xf092a6, 0.48, 0.02, true);
  const innerEarMat = makeMat(profile.earColor, 0.65, 0.0, true);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0c,
    roughness: 0.12,
    metalness: 0.15,
  });
  const whiskerMat = new THREE.MeshBasicMaterial({ color: 0xf4efe6 });

  // Ground contact shadow
  const shadowGeo = new THREE.PlaneGeometry(0.95, 1.15);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Chubby faceted body (primary silhouette)
  const torsoGeo = new THREE.IcosahedronGeometry(0.32, 1);
  torsoGeo.scale(0.84, 0.74, 1.28);
  const torso = new THREE.Mesh(torsoGeo, furMat);
  torso.position.set(0, 0.28, -0.05);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Plump haunch/rump
  const rumpGeo = new THREE.DodecahedronGeometry(0.27, 0);
  rumpGeo.scale(0.95, 0.82, 0.95);
  const rump = new THREE.Mesh(rumpGeo, furMat);
  rump.position.set(0, 0.27, -0.24);
  rump.castShadow = true;
  bodyGroup.add(rump);

  // Belly patch
  const bellyGeo = new THREE.IcosahedronGeometry(0.24, 1);
  bellyGeo.scale(0.75, 0.52, 1.15);
  const belly = new THREE.Mesh(bellyGeo, bellyMat);
  belly.position.set(0, 0.17, -0.02);
  bodyGroup.add(belly);

  // Head group (+Z is forward)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.3, 0.27);
  bodyGroup.add(headGroup);

  const snoutGeo = new THREE.ConeGeometry(0.18, 0.38, 14);
  snoutGeo.rotateX(Math.PI / 2);
  snoutGeo.scale(1.0, 0.82, 1.0);
  const snout = new THREE.Mesh(snoutGeo, furMat);
  snout.position.set(0, -0.02, 0.12);
  snout.castShadow = true;
  headGroup.add(snout);

  // Round glossy pink nose bulb
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), pinkMat);
  nose.position.set(0, -0.015, 0.31);
  headGroup.add(nose);

  // Glossy bead eyes
  const eyeGeo = new THREE.SphereGeometry(0.032, 14, 14);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(0.105, 0.055, 0.09);
  const rightEye = leftEye.clone();
  rightEye.position.x = -0.105;
  headGroup.add(leftEye, rightEye);

  // Rounded cupped ears
  const earGeo = new THREE.CylinderGeometry(0.088, 0.078, 0.034, 18);
  const innerEarGeo = new THREE.CylinderGeometry(0.058, 0.052, 0.036, 18);
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(side * 0.135, 0.155, -0.06);
    ear.rotation.set(0.25, side * -0.45, Math.PI / 2 + side * -0.5);
    ear.castShadow = true;
    const inner = new THREE.Mesh(innerEarGeo, innerEarMat);
    inner.position.set(0, 0.008, 0);
    ear.add(inner);
    headGroup.add(ear);
  });

  // Whiskers
  const whiskerGeo = new THREE.CylinderGeometry(0.004, 0.002, 0.22, 4);
  whiskerGeo.rotateZ(Math.PI / 2);
  [-1, 1].forEach((side) => {
    [-0.18, 0, 0.18].forEach((tilt) => {
      const w = new THREE.Mesh(whiskerGeo, whiskerMat);
      w.position.set(side * 0.11, -0.025 + tilt * 0.05, 0.23);
      w.rotation.y = side * (-0.35 + tilt * 0.5);
      w.rotation.z = tilt * 0.6;
      headGroup.add(w);
    });
  });

  // Unique accessories (Tom wears the iconic brown fedora from the screenshot!)
  if (profile.accessory === 'fedora') {
    const hatGroup = new THREE.Group();
    const hatMat = makeMat(0x6e472b, 0.85, 0.02, true);
    const bandMat = makeMat(0x3a2212, 0.72, 0.05, true);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 20), hatMat);
    brim.scale.set(0.92, 1, 1.12);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.16, 18), hatMat);
    crown.position.y = 0.085;
    crown.scale.set(0.92, 1, 1.1);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.148, 0.036, 18), bandMat);
    band.position.y = 0.035;
    band.scale.set(0.93, 1, 1.11);
    hatGroup.add(brim, crown, band);
    hatGroup.position.set(0.01, 0.15, -0.04);
    hatGroup.rotation.set(-0.18, 0.1, -0.16);
    hatGroup.castShadow = true;
    headGroup.add(hatGroup);
  } else if (profile.accessory === 'chef') {
    const toqueMat = makeMat(0xf5f1e8, 0.82, 0, true);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.1, 0.09, 8), toqueMat);
    base.position.set(0, 0.17, -0.04);
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.135, 0), toqueMat);
    puff.position.set(0, 0.27, -0.04);
    puff.scale.set(1.05, 0.78, 1.05);
    headGroup.add(base, puff);
  } else if (profile.accessory === 'bandana') {
    const redMat = makeMat(0xdc3228, 0.75, 0, true);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.042, 6, 9), redMat);
    collar.rotation.x = Math.PI / 2 - 0.12;
    collar.position.set(0, 0.28, 0.18);
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), redMat);
    knot.position.set(0, 0.18, 0.27);
    knot.rotation.x = -2.2;
    bodyGroup.add(collar, knot);
  } else if (profile.accessory === 'bowtie') {
    const bowMat = makeMat(0x2674b8, 0.55, 0.05, true);
    const left = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 4), bowMat);
    left.rotation.z = -Math.PI / 2;
    left.position.set(0.055, 0.16, 0.25);
    const right = left.clone();
    right.rotation.z = Math.PI / 2;
    right.position.x = -0.055;
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), bowMat);
    mid.position.set(0, 0.16, 0.26);
    bodyGroup.add(left, right, mid);
  } else if (profile.accessory === 'glasses') {
    const brassMat = makeMat(0xd1a23f, 0.28, 0.85, false);
    [-1, 1].forEach((side) => {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 12, 24), brassMat);
      rim.position.set(side * 0.088, 0.055, 0.13);
      rim.rotation.y = side * 0.45;
      headGroup.add(rim);
    });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), brassMat);
    bridge.position.set(0, 0.058, 0.155);
    headGroup.add(bridge);
  }

  // Four cute splayed pink feet
  const footGeo = new THREE.BoxGeometry(0.095, 0.045, 0.16);
  const footPositions: [number, number, number][] = [
    [0.145, 0.025, 0.14],
    [-0.145, 0.025, 0.14],
    [0.155, 0.025, -0.22],
    [-0.155, 0.025, -0.22],
  ];
  const feet = footPositions.map(([fx, fy, fz]) => {
    const f = new THREE.Mesh(footGeo, pinkMat);
    f.position.set(fx, fy, fz);
    f.castShadow = true;
    bodyGroup.add(f);
    return f;
  });

  // Segmented animated pink tail
  const tailSegments: THREE.Mesh[] = [];
  const segCount = 5;
  for (let i = 0; i < segCount; i++) {
    const r1 = 0.048 - i * 0.008;
    const r2 = 0.04 - i * 0.007;
    const segGeo = new THREE.CylinderGeometry(Math.max(0.01, r2), Math.max(0.014, r1), 0.16, 12);
    segGeo.rotateX(Math.PI / 2);
    const seg = new THREE.Mesh(segGeo, pinkMat);
    seg.position.set(0, 0.2 - i * 0.028, -0.46 - i * 0.14);
    seg.castShadow = true;
    bodyGroup.add(seg);
    tailSegments.push(seg);
  }

  // Comic outlined name badge floating above (just like Lisa / Tom!)
  const badge = createNameBadgeSprite(profile.name);
  badge.position.set(0, 0.92, 0);
  group.add(badge);

  // Floating state emote sprite (alert !, cheese aroma, stunned stars, nibble ~)
  const emoteMat = new THREE.SpriteMaterial({ transparent: true, depthTest: false, opacity: 0 });
  const emote = new THREE.Sprite(emoteMat);
  emote.position.set(0, 1.28, 0);
  emote.scale.set(0.46, 0.46, 1);
  emote.renderOrder = 21;
  group.add(emote);

  return { group, bodyGroup, tailSegments, feet, headGroup, badge, emote, shadow };
}

// The Man / Chef Rat Catcher player character
export function createPlayerModel(
  shadowTex: THREE.CanvasTexture,
  clothNormalMap?: THREE.CanvasTexture,
  woodTex?: { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture },
): PlayerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const fabricExtra = clothNormalMap
    ? { normalMap: clothNormalMap, normalScale: new THREE.Vector2(0.55, 0.55) }
    : undefined;
  const skinMat = makeMat(0xe8be98, 0.72, 0.0, true);
  const shirtMat = makeMat(0xf4efe3, 0.85, 0.0, true, fabricExtra);
  const apronMat = makeMat(0xd94b34, 0.86, 0.0, true, fabricExtra);
  const pantsMat = makeMat(0x324763, 0.86, 0.02, true, fabricExtra);
  const bootMat = makeMat(0x3a2417, 0.55, 0.08, true);
  const hatMat = makeMat(0xf8f5ee, 0.78, 0.0, true, fabricExtra);
  const hairMat = makeMat(0x4b2f1b, 0.9, 0.0, true);
  const woodMat = makeMat(
    woodTex ? 0xffffff : 0x8e5d33,
    woodTex ? 1.0 : 0.74,
    0.04,
    true,
    woodTex
      ? {
          map: woodTex.map,
          normalMap: woodTex.normalMap,
          normalScale: new THREE.Vector2(0.8, 0.8),
          roughnessMap: woodTex.roughnessMap,
        }
      : undefined,
  );
  const brassMat = makeMat(0xd4a442, 0.28, 0.82, false);

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  // Legs
  const makeLeg = (x: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(x, 0.72, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.52, 14), pantsMat);
    thigh.position.y = -0.26;
    thigh.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.18, 0.3), bootMat);
    boot.position.set(0, -0.62, 0.05);
    boot.castShadow = true;
    legPivot.add(thigh, boot);
    bodyGroup.add(legPivot);
    return legPivot;
  };
  const leftLeg = makeLeg(0.16);
  const rightLeg = makeLeg(-0.16);

  // Torso (slightly stout charming chef silhouette)
  const torsoGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.78, 18);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Red chef apron front
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.12), apronMat);
  apron.position.set(0, 1.0, 0.27);
  apron.castShadow = true;
  bodyGroup.add(apron);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.365, 0.365, 0.09, 18), bootMat);
  belt.position.y = 0.85;
  bodyGroup.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.06), brassMat);
  buckle.position.set(0, 0.85, 0.36);
  bodyGroup.add(buckle);

  // Head
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 2), skinMat);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  // Nose & expressive mustache
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 14), makeMat(0xdf9e7e, 0.65, 0, true));
  nose.position.set(0, 1.7, 0.24);
  bodyGroup.add(nose);

  const stacheL = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.12, 6, 12), hairMat);
  stacheL.position.set(0.085, 1.64, 0.23);
  stacheL.rotation.z = Math.PI / 2 - 0.25;
  const stacheR = stacheL.clone();
  stacheR.position.x = -0.085;
  stacheR.rotation.z = Math.PI / 2 + 0.25;
  bodyGroup.add(stacheL, stacheR);

  // Eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.2 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 12), eyeMat);
  eyeL.position.set(0.095, 1.77, 0.22);
  const eyeR = eyeL.clone();
  eyeR.position.x = -0.095;
  bodyGroup.add(eyeL, eyeR);

  // Puffy chef toque hat
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.22, 20), hatMat);
  hatBand.position.set(0, 1.98, 0);
  hatBand.castShadow = true;
  const hatTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 2), hatMat);
  hatTop.position.set(0, 2.2, 0);
  hatTop.scale.set(1.06, 0.72, 1.06);
  hatTop.castShadow = true;
  bodyGroup.add(hatBand, hatTop);

  // Left arm
  const leftArm = new THREE.Group();
  leftArm.position.set(0.38, 1.38, 0);
  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.48, 14), shirtMat);
  lSleeve.position.y = -0.22;
  lSleeve.castShadow = true;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), skinMat);
  lHand.position.y = -0.49;
  leftArm.add(lSleeve, lHand);
  bodyGroup.add(leftArm);

  // Right arm (tool holder)
  const rightArm = new THREE.Group();
  rightArm.position.set(-0.38, 1.38, 0);
  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.48, 14), shirtMat);
  rSleeve.position.y = -0.22;
  rSleeve.castShadow = true;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), skinMat);
  rHand.position.y = -0.49;
  rightArm.add(rSleeve, rHand);
  bodyGroup.add(rightArm);

  // Tool 1: Rat-Catching Butterfly Net
  const netGroup = new THREE.Group();
  netGroup.position.set(0, -0.48, 0.08);
  netGroup.rotation.x = Math.PI / 2 - 0.35;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.38, 14), woodMat);
  handle.position.y = 0.52;
  handle.castShadow = true;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.12, 16), brassMat);
  collar.position.y = 1.2;
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.032, 14, 32), brassMat);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(0, 1.62, 0);
  hoop.castShadow = true;
  const netBagGeo = new THREE.ConeGeometry(0.41, 0.72, 24, 1, true);
  netBagGeo.rotateX(Math.PI);
  const netBagMat = new THREE.MeshStandardMaterial({
    color: 0xf4ecd9,
    roughness: 0.9,
    metalness: 0,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    wireframe: false,
  });
  const netBag = new THREE.Mesh(netBagGeo, netBagMat);
  netBag.position.set(0, 1.62, -0.35);
  netBag.rotation.x = Math.PI / 2;
  const netWire = new THREE.Mesh(
    new THREE.ConeGeometry(0.412, 0.72, 8, 2, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.48 }),
  );
  netWire.position.copy(netBag.position);
  netWire.rotation.copy(netBag.rotation);

  const netHoopWorld = new THREE.Object3D();
  netHoopWorld.position.set(0, 1.62, 0);
  netGroup.add(handle, collar, hoop, netBag, netWire, netHoopWorld);
  rightArm.add(netGroup);

  // Tool 2: Held Cheese Trap preview
  const trapHoldGroup = new THREE.Group();
  trapHoldGroup.position.set(0, -0.52, 0.25);
  const thBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.52), woodMat);
  const thCheese = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 3), makeMat(0xf5bd32, 0.65, 0, true));
  thCheese.rotation.x = -Math.PI / 2;
  thCheese.position.set(0, 0.1, 0.1);
  const thSpring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 5, 10, Math.PI), brassMat);
  thSpring.position.set(0, 0.06, -0.02);
  trapHoldGroup.add(thBase, thCheese, thSpring);
  trapHoldGroup.visible = false;
  rightArm.add(trapHoldGroup);

  // Tool 3: Wooden Broom
  const broomGroup = new THREE.Group();
  broomGroup.position.set(0, -0.48, 0.08);
  broomGroup.rotation.x = Math.PI / 2 - 0.28;
  const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 1.48, 14), woodMat);
  bHandle.position.y = 0.56;
  bHandle.castShadow = true;
  const bBand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.065, 0.14, 16), brassMat);
  bBand.position.y = 1.28;
  const bristles = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.28, 0.44, 18),
    makeMat(0xd1ab4e, 0.94, 0, true),
  );
  bristles.scale.set(1.35, 1, 0.55);
  bristles.position.y = 1.54;
  bristles.castShadow = true;
  broomGroup.add(bHandle, bBand, bristles);
  broomGroup.visible = false;
  rightArm.add(broomGroup);

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    netGroup,
    trapHoldGroup,
    broomGroup,
    shadow,
    netHoopWorld,
  };
}

// Shared immutable resources for dynamically spawned cheese traps (zero leak, fewer shader binds)
let _trapCache: {
  baseGeo: THREE.BoxGeometry;
  plateGeo: THREE.BoxGeometry;
  cheeseGeo: THREE.ConeGeometry;
  barGeo: THREE.TorusGeometry;
  ringGeo: THREE.RingGeometry;
  puffGeos: THREE.SphereGeometry[];
  baseMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  cheeseMat: THREE.MeshStandardMaterial;
  puffMat: THREE.MeshBasicMaterial;
} | null = null;

function getTrapCache() {
  if (_trapCache) return _trapCache;
  const cheeseGeo = new THREE.ConeGeometry(0.18, 0.26, 3);
  cheeseGeo.rotateX(Math.PI / 2);
  cheeseGeo.scale(1, 0.65, 1);
  _trapCache = {
    baseGeo: new THREE.BoxGeometry(0.56, 0.08, 0.72),
    plateGeo: new THREE.BoxGeometry(0.28, 0.03, 0.24),
    cheeseGeo,
    barGeo: new THREE.TorusGeometry(0.2, 0.022, 6, 12, Math.PI),
    ringGeo: new THREE.RingGeometry(0.46, 0.54, 24),
    puffGeos: [
      new THREE.SphereGeometry(0.055, 6, 6),
      new THREE.SphereGeometry(0.045, 6, 6),
      new THREE.SphereGeometry(0.035, 6, 6),
    ],
    baseMat: makeMat(0xa6713c, 0.82, 0.02, true),
    brassMat: makeMat(0xd4a442, 0.25, 0.85, false),
    cheeseMat: makeMat(0xf7c531, 0.62, 0.0, true),
    puffMat: new THREE.MeshBasicMaterial({ color: 0xffe07d, transparent: true, opacity: 0.7 }),
  };
  return _trapCache;
}

export function createTrapModel(): TrapRig {
  const c = getTrapCache();
  const group = new THREE.Group();

  const base = new THREE.Mesh(c.baseGeo, c.baseMat);
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const plate = new THREE.Mesh(c.plateGeo, c.brassMat);
  plate.position.set(0, 0.09, 0.16);
  group.add(plate);

  // Wedge of bright Swiss cheese
  const cheese = new THREE.Mesh(c.cheeseGeo, c.cheeseMat);
  cheese.position.set(0, 0.16, 0.16);
  cheese.castShadow = true;
  group.add(cheese);

  // Spring bar pivot (snaps from -PI/2 back to +PI/2 front)
  const springBar = new THREE.Group();
  springBar.position.set(0, 0.09, -0.02);
  const bar = new THREE.Mesh(c.barGeo, c.brassMat);
  bar.rotation.y = Math.PI / 2;
  bar.scale.set(1.25, 1.0, 1.0);
  springBar.add(bar);
  springBar.rotation.x = -0.25;
  group.add(springBar);

  // Subtle floor ring indicator (per-trap material so sprung traps turn red independently)
  const ring = new THREE.Mesh(
    c.ringGeo,
    new THREE.MeshBasicMaterial({
      color: 0xf4c542,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  group.add(ring);

  // Floating cheese aroma dots
  const aromaGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(c.puffGeos[i], c.puffMat);
    p.position.set(Math.sin(i * 2.1) * 0.14, 0.35 + i * 0.22, 0.15 + Math.cos(i * 2.1) * 0.1);
    aromaGroup.add(p);
  }
  group.add(aromaGroup);

  return { group, springBar, cheese, ring, aromaGroup };
}

function createTableAndChairs(
  x: number,
  z: number,
  woodMat: THREE.Material,
  clothMat: THREE.Material,
  chairMat: THREE.Material,
  glowTex: THREE.Texture,
): { group: THREE.Group; candleLight: THREE.PointLight } {
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.76, 20);
  [[-0.78, -0.56], [0.78, -0.56], [-0.78, 0.56], [0.78, 0.56]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, 0.38, lz);
    leg.castShadow = true;
    g.add(leg);
  });

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.1, 1.44), woodMat);
  top.position.y = 0.78;
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.12, 1.24), clothMat);
  cloth.position.y = 0.8;
  cloth.receiveShadow = true;
  g.add(cloth);

  // Brass candle holder, wax pillar, flame, soft glow halo & real flickering candle PointLight
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.06, 24), makeMat(0xd4a442, 0.22, 0.9, false));
  holder.position.y = 0.89;
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 24), makeMat(0xfaf2e2, 0.72, 0, false));
  candle.position.y = 1.0;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 16), new THREE.MeshBasicMaterial({ color: 0xffd066 }));
  flame.position.y = 1.13;
  const flameHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffc668,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  flameHalo.position.y = 1.14;
  flameHalo.scale.set(0.46, 0.46, 1);
  const candleLight = new THREE.PointLight(0xffa748, 3.6, 5.2, 2.0);
  candleLight.position.set(0, 1.28, 0);
  g.add(holder, candle, flame, flameHalo, candleLight);

  // Crisp porcelain dinner plates, folded linen napkins & stemmed wine glasses facing each chair
  const plateMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f1e6,
    roughness: 0.14,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const wineGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcebf4,
    roughness: 0.05,
    metalness: 0.12,
    transparent: true,
    opacity: 0.72,
    clearcoat: 1.0,
  });
  const wineFillMat = new THREE.MeshBasicMaterial({ color: 0x8f1d28 });
  const plateGeo = new THREE.CylinderGeometry(0.18, 0.14, 0.025, 24);
  const napkinGeo = new THREE.BoxGeometry(0.14, 0.02, 0.22);
  [-0.58, 0.58].forEach((px) => {
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.set(px, 0.875, 0);
    plate.castShadow = true;
    plate.receiveShadow = true;
    const napkin = new THREE.Mesh(napkinGeo, chairMat);
    napkin.position.set(px, 0.892, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.028, 0.11, 12), wineGlassMat);
    stem.position.set(px * 0.76, 0.915, px < 0 ? 0.24 : -0.24);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.024, 0.09, 16), wineGlassMat);
    cup.position.set(px * 0.76, 0.995, px < 0 ? 0.24 : -0.24);
    const wine = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.022, 0.045, 14), wineFillMat);
    wine.position.set(px * 0.76, 0.985, px < 0 ? 0.24 : -0.24);
    g.add(plate, napkin, stem, cup, wine);
  });

  // 2 tucked-in chairs on left/right
  [-1.08, 1.08].forEach((cx) => {
    const c = new THREE.Group();
    c.position.set(cx, 0, 0);
    c.rotation.y = cx < 0 ? Math.PI / 2 : -Math.PI / 2;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.48), chairMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.56, 0.07), chairMat);
    back.position.set(0, 0.78, -0.2);
    back.castShadow = true;
    back.receiveShadow = true;
    [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]].forEach(([clx, clz]) => {
      const cl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), woodMat);
      cl.position.set(clx, 0.23, clz);
      cl.castShadow = true;
      c.add(cl);
    });
    c.add(seat, back);
    g.add(c);
  });

  return { group: g, candleLight };
}

export function buildHouseScene(maxAniso: number, isSoftwareGl = false): HouseBuildResult {
  const group = new THREE.Group();
  const candleLights: THREE.PointLight[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const fireMeshes: THREE.Mesh[] = [];
  const sabotageRigs = new Map<string, SabotageRig>();
  const reflectors: GuardedReflector[] = [];
  const reflRes = isSoftwareGl ? 256 : 512;
  const woodSize = isSoftwareGl ? 512 : 1024;
  const floorTexSize = isSoftwareGl ? 256 : 1024;
  const propTexSize = isSoftwareGl ? 256 : 512;
  const marbleSize = isSoftwareGl ? 256 : 1024;
  const mudTexSize = isSoftwareGl ? 512 : 1024;
  const carTexW = isSoftwareGl ? 512 : 1024;
  const carTexH = isSoftwareGl ? 256 : 512;

  const woodTex = createWoodFloorTextures(maxAniso, woodSize);
  const tileTex = createTileFloorTextures(maxAniso, floorTexSize);
  const stoneTex = createStoneFloorTextures(maxAniso, floorTexSize);
  const wallTex = createWainscotWallTexture(maxAniso, floorTexSize, floorTexSize * 2);
  const darkWoodTex = createFurnitureWoodTextures(maxAniso, [104, 58, 30], propTexSize);
  const warmWoodTex = createFurnitureWoodTextures(maxAniso, [168, 106, 52], propTexSize);
  const steelTex = createBrushedMetalTextures(maxAniso, [192, 202, 210], propTexSize);
  const copperTex = createBrushedMetalTextures(maxAniso, [224, 126, 68], propTexSize);
  const clothTex = createTableclothTextures(maxAniso, propTexSize);
  const brickStoneTex = createBrickStoneTextures(maxAniso, propTexSize);
  const marbleTex = createMarbleTextures(maxAniso, marbleSize);
  const crateTex = createCrateTextures(maxAniso, propTexSize);
  const rugTex = createRugTexture(maxAniso);
  const posterTex = createFloorPlanPosterTexture(maxAniso);
  const menuTex = createMenuBoardTexture(maxAniso);
  const edgeAOTex = createEdgeAOTexture();
  const rectAOTex = createRectAOTexture();
  const glowTex = createSoftGlowTexture();
  const coneTex = createLightConeTexture();
  const skyTex = createNightSkyTexture(maxAniso);
  const moonTex = createMoonSurfaceTexture(maxAniso);
  textures.push(
    woodTex.map,
    woodTex.bumpMap,
    woodTex.normalMap,
    woodTex.roughnessMap,
    tileTex.map,
    tileTex.bumpMap,
    tileTex.normalMap,
    tileTex.roughnessMap,
    stoneTex.map,
    stoneTex.bumpMap,
    stoneTex.normalMap,
    stoneTex.roughnessMap,
    wallTex.map,
    wallTex.normalMap,
    darkWoodTex.map,
    darkWoodTex.normalMap,
    darkWoodTex.roughnessMap,
    warmWoodTex.map,
    warmWoodTex.normalMap,
    warmWoodTex.roughnessMap,
    steelTex.map,
    steelTex.normalMap,
    steelTex.roughnessMap,
    copperTex.map,
    copperTex.normalMap,
    copperTex.roughnessMap,
    clothTex.map,
    clothTex.normalMap,
    brickStoneTex.map,
    brickStoneTex.normalMap,
    brickStoneTex.roughnessMap,
    marbleTex.map,
    marbleTex.normalMap,
    marbleTex.roughnessMap,
    crateTex.map,
    crateTex.normalMap,
    rugTex,
    posterTex,
    menuTex,
    edgeAOTex,
    rectAOTex,
    glowTex,
    coneTex,
    skyTex,
    moonTex,
  );

  // Starry twilight-to-midnight sky dome reflected crisply in Muddy Yard puddles!
  const skyGeo = new THREE.SphereGeometry(56, 48, 32);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  geometries.push(skyGeo);
  materials.push(skyMat);
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.position.set(2, 0, -4);
  group.add(skyDome);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    normalMap: wallTex.normalMap,
    normalScale: new THREE.Vector2(1.22, 1.22),
    roughness: 0.8,
    metalness: 0.02,
    envMapIntensity: 0.85,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: darkWoodTex.map,
    normalMap: darkWoodTex.normalMap,
    normalScale: new THREE.Vector2(1.08, 1.08),
    roughnessMap: darkWoodTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
    envMapIntensity: 0.9,
  });
  const warmWoodMat = new THREE.MeshStandardMaterial({
    map: warmWoodTex.map,
    normalMap: warmWoodTex.normalMap,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughnessMap: warmWoodTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: 0.95,
  });
  const metalMat = new THREE.MeshPhysicalMaterial({
    map: steelTex.map,
    normalMap: steelTex.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: steelTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.94,
    clearcoat: 0.35,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.35,
  });
  const copperMat = new THREE.MeshPhysicalMaterial({
    map: copperTex.map,
    normalMap: copperTex.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: copperTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.94,
    clearcoat: 0.4,
    clearcoatRoughness: 0.15,
    envMapIntensity: 1.35,
  });
  const clothMat = new THREE.MeshPhysicalMaterial({
    map: clothTex.map,
    normalMap: clothTex.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.9,
    metalness: 0,
    sheen: 0.45,
    sheenRoughness: 0.65,
    sheenColor: new THREE.Color(0xfff4de),
  });
  const chairMat = new THREE.MeshStandardMaterial({
    color: 0xb6422e,
    normalMap: darkWoodTex.normalMap,
    normalScale: new THREE.Vector2(0.82, 0.82),
    roughnessMap: darkWoodTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: brickStoneTex.map,
    normalMap: brickStoneTex.normalMap,
    normalScale: new THREE.Vector2(1.38, 1.38),
    roughnessMap: brickStoneTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: crateTex.map,
    normalMap: crateTex.normalMap,
    normalScale: new THREE.Vector2(1.28, 1.28),
    roughness: 0.86,
    metalness: 0.02,
  });
  materials.push(wallMat, darkWoodMat, warmWoodMat, metalMat, copperMat, clothMat, chairMat, stoneMat, crateMat);

  // Build room floors with true normal & roughness maps
  ROOMS.forEach((r) => {
    const w = r.x2 - r.x1;
    const d = r.z2 - r.z1;
    const geo = new THREE.PlaneGeometry(w, d);
    geometries.push(geo);
    let mat: THREE.MeshStandardMaterial;
    if (r.floorType === 'tile') {
      mat = new THREE.MeshStandardMaterial({
        map: tileTex.map,
        normalMap: tileTex.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: tileTex.roughnessMap,
        roughness: 1.0,
        metalness: 0.08,
      });
    } else if (r.floorType === 'stone') {
      mat = new THREE.MeshStandardMaterial({
        map: stoneTex.map,
        normalMap: stoneTex.normalMap,
        normalScale: new THREE.Vector2(1.0, 1.0),
        roughnessMap: stoneTex.roughnessMap,
        roughness: 1.0,
        metalness: 0.03,
      });
    } else {
      mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(r.floorColor).lerp(new THREE.Color(0xfff1dc), 0.42),
        map: woodTex.map,
        normalMap: woodTex.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: woodTex.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      });
    }
    materials.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((r.x1 + r.x2) / 2, 0, (r.z1 + r.z2) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  // === UNEVEN PROCEDURAL MUD GROUND (height + wet/dry colour + normal + AO maps!) ===
  const mudWorldSize = 110;
  const mudTex = createMudGroundTextures(maxAniso, mudWorldSize, mudTexSize);
  mudTex.aoMap.channel = 0;
  textures.push(mudTex.map, mudTex.normalMap, mudTex.roughnessMap, mudTex.aoMap);

  const groundSegs = isSoftwareGl ? 72 : 128;
  const groundGeo = new THREE.PlaneGeometry(mudWorldSize, mudWorldSize, groundSegs, groundSegs);
  groundGeo.rotateX(-Math.PI / 2);
  const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const wx = posAttr.getX(i);
    const wz = posAttr.getZ(i);
    const hy = groundHeightAt(wx, wz);
    posAttr.setY(i, hy);
    // Subtle vertex tint reinforcing dry dusty peaks vs dark damp mud hollows
    const m = sampleMudField(wx, wz);
    const tint = 0.88 + (1 - m.wetness) * 0.22;
    colors[i * 3] = Math.min(1, tint * 1.02);
    colors[i * 3 + 1] = Math.min(1, tint * 0.98);
    colors[i * 3 + 2] = Math.min(1, tint * 0.94);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();
  groundGeo.computeTangents();
  geometries.push(groundGeo);

  const mudMat = new THREE.MeshStandardMaterial({
    map: mudTex.map,
    normalMap: mudTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: mudTex.roughnessMap,
    aoMap: mudTex.aoMap,
    aoMapIntensity: 1.0,
    roughness: 1.0,
    metalness: 0.04,
    vertexColors: true,
  });
  materials.push(mudMat);
  const outerGround = new THREE.Mesh(groundGeo, mudMat);
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // === MUD-SPLASHED VINTAGE DELIVERY CAR parked outside the Entrance ===
  const carPaintTex = createCarMudTextures(maxAniso, [226, 188, 122], 0.24, carTexW, carTexH);
  const carTrimTex = createCarMudTextures(maxAniso, [178, 56, 40], 0.34, carTexW, carTexH);
  const carTireTex = createCarMudTextures(maxAniso, [34, 32, 32], 0.86, carTexW, carTexH);
  carPaintTex.aoMap.channel = 0;
  carTrimTex.aoMap.channel = 0;
  carTireTex.aoMap.channel = 0;
  textures.push(
    carPaintTex.map, carPaintTex.normalMap, carPaintTex.roughnessMap, carPaintTex.aoMap,
    carTrimTex.map, carTrimTex.normalMap, carTrimTex.roughnessMap, carTrimTex.aoMap,
    carTireTex.map, carTireTex.normalMap, carTireTex.roughnessMap, carTireTex.aoMap,
  );

  const carBodyMat = new THREE.MeshPhysicalMaterial({
    map: carPaintTex.map,
    normalMap: carPaintTex.normalMap,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: carPaintTex.roughnessMap,
    aoMap: carPaintTex.aoMap,
    aoMapIntensity: 0.95,
    roughness: 1.0,
    metalness: 0.38,
    clearcoat: 0.95,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.28,
  });
  const carAccentMat = new THREE.MeshPhysicalMaterial({
    map: carTrimTex.map,
    normalMap: carTrimTex.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: carTrimTex.roughnessMap,
    aoMap: carTrimTex.aoMap,
    aoMapIntensity: 0.95,
    roughness: 1.0,
    metalness: 0.28,
    clearcoat: 0.72,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.15,
  });
  const carTireMat = new THREE.MeshStandardMaterial({
    map: carTireTex.map,
    normalMap: carTireTex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: carTireTex.roughnessMap,
    aoMap: carTireTex.aoMap,
    aoMapIntensity: 1.0,
    roughness: 1.0,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b4d5a,
    roughness: 0.06,
    metalness: 0.18,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.48,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xffecc0 });
  materials.push(carBodyMat, carAccentMat, carTireMat, glassMat, headlightMat);

  const carGroup = new THREE.Group();
  const carGroundY = groundHeightAt(CAR_POS.x, CAR_POS.z);
  carGroup.position.set(CAR_POS.x, carGroundY - 0.02, CAR_POS.z);
  carGroup.rotation.y = CAR_POS.yaw;

  // Lower muddy chassis hull
  const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.72, 1.86), carBodyMat);
  lowerHull.position.y = 0.66;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  carGroup.add(lowerHull);

  // Two-tone muddy stripe / skirt accent
  const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 1.9), carAccentMat);
  lowerSkirt.position.y = 0.42;
  lowerSkirt.castShadow = true;
  lowerSkirt.receiveShadow = true;
  carGroup.add(lowerSkirt);

  // Upper cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.68, 1.66), carBodyMat);
  cabin.position.set(-0.22, 1.32, 0);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  carGroup.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.1, 1.72), carAccentMat);
  roof.position.set(-0.22, 1.68, 0);
  roof.castShadow = true;
  roof.receiveShadow = true;
  carGroup.add(roof);

  // Windshield & rear window + side windows
  const windF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 1.46), glassMat);
  windF.position.set(0.84, 1.32, 0);
  windF.rotation.z = -0.16;
  const windR = windF.clone();
  windR.position.set(-1.28, 1.32, 0);
  windR.rotation.z = 0.14;
  const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.42, 0.06), glassMat);
  sideWinL.position.set(-0.22, 1.34, 0.84);
  const sideWinR = sideWinL.clone();
  sideWinR.position.z = -0.84;
  carGroup.add(windF, windR, sideWinL, sideWinR);

  // Fenders, muddy chrome bumpers & front grille
  const bumpF = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 2.02), metalMat);
  bumpF.position.set(1.92, 0.38, 0);
  bumpF.castShadow = true;
  bumpF.receiveShadow = true;
  const bumpR = bumpF.clone();
  bumpR.position.x = -1.92;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.36, 0.92), darkWoodMat);
  grille.position.set(1.88, 0.68, 0);
  grille.castShadow = true;
  carGroup.add(bumpF, bumpR, grille);

  // Warm headlights & red tail lights
  [-0.64, 0.64].forEach((lz) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.1, 24), headlightMat);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(1.89, 0.72, lz);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.24), makeMat(0xc93524, 0.35, 0.1, false));
    tl.position.set(-1.89, 0.72, lz);
    carGroup.add(hl, tl);
  });

  // Roof rack + wooden Rat Trap Crate strapped on top!
  const rackRailL = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 0.06), metalMat);
  rackRailL.position.set(-0.25, 1.82, 0.62);
  rackRailL.castShadow = true;
  const rackRailR = rackRailL.clone();
  rackRailR.position.z = -0.62;
  const carCrate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.85), crateMat);
  carCrate.position.set(-0.25, 1.98, 0);
  carCrate.castShadow = true;
  carCrate.receiveShadow = true;
  carGroup.add(rackRailL, rackRailR, carCrate);

  // 4 Mud-splashed wheels resting firmly in the yard tire ruts
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 40);
  wheelGeo.rotateX(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.3, 28);
  hubGeo.rotateX(Math.PI / 2);
  const wheelPositions: [number, number][] = [
    [1.18, 0.92],
    [1.18, -0.92],
    [-1.18, 0.92],
    [-1.18, -0.92],
  ];
  wheelPositions.forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, carTireMat);
    w.position.set(wx, 0.36, wz);
    w.castShadow = true;
    w.receiveShadow = true;
    const hub = new THREE.Mesh(hubGeo, metalMat);
    hub.position.set(wx, 0.36, wz);
    carGroup.add(w, hub);
  });

  // Shared AO decal materials (wall-to-floor crease skirts & soft contact AO pads)
  const edgeAOMat = new THREE.MeshBasicMaterial({
    map: edgeAOTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const rectAOMat = new THREE.MeshBasicMaterial({
    map: rectAOTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const carAOMat = new THREE.MeshBasicMaterial({
    map: rectAOTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  materials.push(edgeAOMat, rectAOMat, carAOMat);

  // Under-car contact AO shadow conformed to the uneven mud heightfield
  const carAOGeo = new THREE.PlaneGeometry(4.65, 2.6, 8, 5);
  carAOGeo.rotateX(-Math.PI / 2);
  const carAOPos = carAOGeo.attributes.position as THREE.BufferAttribute;
  const cosYaw = Math.cos(CAR_POS.yaw);
  const sinYaw = Math.sin(CAR_POS.yaw);
  for (let i = 0; i < carAOPos.count; i++) {
    const lx = carAOPos.getX(i);
    const lz = carAOPos.getZ(i);
    const wx = CAR_POS.x + lx * cosYaw + lz * sinYaw;
    const wz = CAR_POS.z - lx * sinYaw + lz * cosYaw;
    carAOPos.setY(i, groundHeightAt(wx, wz) - carGroundY + 0.045);
  }
  carAOGeo.computeVertexNormals();
  geometries.push(carAOGeo);
  const carAOMesh = new THREE.Mesh(carAOGeo, carAOMat);
  carGroup.add(carAOMesh);

  // === PLANAR REFLECTION: MUDDY YARD RAIN PUDDLES (shared single pass!) ===
  const puddleCX = 9.8;
  const puddleCZ = -15.8;
  const puddleW = 14.6;
  const puddleD = 9.8;
  const puddleLevel = -0.11;
  const puddleMaskTex = createPuddleMaskTexture(puddleCX, puddleCZ, puddleW, puddleD, puddleLevel, isSoftwareGl ? 192 : 384);
  textures.push(puddleMaskTex);

  const puddleGeo = new THREE.PlaneGeometry(puddleW, puddleD);
  geometries.push(puddleGeo);
  const puddleReflector = new Reflector(puddleGeo, {
    clipBias: 0.004,
    textureWidth: reflRes,
    textureHeight: reflRes,
    color: 0x241c14,
    shader: PuddleReflectorShader,
    multisample: 0,
  });
  puddleReflector.rotation.x = -Math.PI / 2;
  puddleReflector.position.set(puddleCX, puddleLevel, puddleCZ);
  const puddleMat = puddleReflector.material as THREE.ShaderMaterial;
  puddleMat.transparent = true;
  puddleMat.depthWrite = false;
  puddleMat.uniforms['tMask'].value = puddleMaskTex;
  const puddleTimeUniform = puddleMat.uniforms['uTime'] as { value: number };
  puddleReflector.renderOrder = 2;
  group.add(puddleReflector);
  reflectors.push({
    reflector: puddleReflector,
    anchor: new THREE.Vector3(puddleCX, puddleLevel, puddleCZ),
    maxDistance: 22,
  });

  // Glowing harvest moon with procedural lunar craters hovering above the Muddy Yard (reflected in puddles!)
  const moonGeo = new THREE.SphereGeometry(1.65, 48, 48);
  const moonMat = new THREE.MeshBasicMaterial({ map: moonTex, color: 0xfff4d6, fog: false });
  geometries.push(moonGeo);
  materials.push(moonMat);
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(13.2, 13.5, -28.0);
  group.add(moonMesh);

  const moonGlowGeo = new THREE.CircleGeometry(3.4, 36);
  const moonGlowMat = new THREE.MeshBasicMaterial({
    color: 0xffdfb0,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    fog: false,
  });
  geometries.push(moonGlowGeo);
  materials.push(moonGlowMat);
  const moonGlow = new THREE.Mesh(moonGlowGeo, moonGlowMat);
  moonGlow.position.set(13.2, 13.5, -27.8);
  group.add(moonGlow);

  // Soft volumetric headlight beam cones projecting onto the wet mud & puddles
  const beamGeo = new THREE.ConeGeometry(0.95, 4.4, 28, 1, true);
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(2.2, 0, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: 0xffe4a6,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  geometries.push(beamGeo);
  materials.push(beamMat);
  // Real dual headlight SpotLights physically illuminating the uneven wet mud & puddles ahead!
  const beamTargets: THREE.Object3D[] = [];
  [-0.64, 0.64].forEach((lz) => {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(1.9, 0.68, lz);
    beam.rotation.z = -0.09;
    carGroup.add(beam);

    const hlSpot = new THREE.SpotLight(0xffe1a6, 28, 16, Math.PI * 0.22, 0.68, 2.0);
    hlSpot.position.set(1.92, 0.72, lz);
    const hlTarget = new THREE.Object3D();
    hlTarget.position.set(7.6, -0.35, lz * 1.4);
    carGroup.add(hlTarget);
    hlSpot.target = hlTarget;
    carGroup.add(hlSpot);
    beamTargets.push(hlTarget);
  });

  // Hanging brass porch lantern right over the front Entrance double doors!
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(9.8, 2.95, -10.55);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 20), copperMat);
  lanternCap.position.y = 0.22;
  const lanternGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.12, 0.28, 20),
    new THREE.MeshBasicMaterial({ color: 0xffdf94 }),
  );
  const lanternHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffce74,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  lanternHalo.scale.set(1.4, 1.4, 1);
  lanternGroup.add(lanternCap, lanternGlass, lanternHalo);
  const porchLanternLight = new THREE.PointLight(0xffcf7e, 24, 22, 1.7);
  porchLanternLight.position.set(9.8, 3.0, -11.4);
  group.add(carGroup, lanternGroup, porchLanternLight);

  // Cozy warm exterior glowing windows flanking the front double doors
  const winGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd788 });
  const winPaneGeo = new THREE.PlaneGeometry(1.15, 1.35);
  const winFrameGeo = new THREE.BoxGeometry(1.32, 1.52, 0.1);
  const winBarVGeo = new THREE.BoxGeometry(0.08, 1.38, 0.12);
  const winBarHGeo = new THREE.BoxGeometry(1.22, 0.08, 0.12);
  geometries.push(winPaneGeo, winFrameGeo, winBarVGeo, winBarHGeo);
  materials.push(winGlowMat);
  [7.0, 12.6].forEach((wx) => {
    const pane = new THREE.Mesh(winPaneGeo, winGlowMat);
    pane.position.set(wx, 2.25, -10.25);
    pane.rotation.y = Math.PI;
    const frame = new THREE.Mesh(winFrameGeo, darkWoodMat);
    frame.position.set(wx, 2.25, -10.21);
    const barV = new THREE.Mesh(winBarVGeo, darkWoodMat);
    barV.position.set(wx, 2.25, -10.23);
    const barH = new THREE.Mesh(winBarHGeo, darkWoodMat);
    barH.position.set(wx, 2.25, -10.23);
    group.add(frame, pane, barV, barH);
  });

  // Instanced outdoor grass tufts & weeds along fence posts & raised dry mud ridges
  const tuftGeo = new THREE.ConeGeometry(0.11, 0.42, 4);
  tuftGeo.translate(0, 0.2, 0);
  const tuftMat = makeMat(0x5e8c36, 0.9, 0, true);
  geometries.push(tuftGeo);
  materials.push(tuftMat);
  const tuftPositions: Array<[number, number, number, number]> = [];
  for (let i = 0; i < 140; i++) {
    const wx = 2.6 + ((i * 73) % 140) / 10;
    const wz = -20.8 + ((i * 47) % 102) / 10;
    // Skip right on top of porch entrance & parked car hull
    if (Math.abs(wx - 9.8) < 2.2 && wz > -12.6) continue;
    if (Math.hypot(wx - CAR_POS.x, wz - CAR_POS.z) < 2.2) continue;
    const gy = groundHeightAt(wx, wz);
    if (gy < -0.095) continue; // keep weeds out of standing puddles!
    const nearEdge = wx < 3.4 || wx > 16.0 || wz < -19.8;
    if (!nearEdge && i % 2 !== 0) continue;
    tuftPositions.push([wx, gy, wz, 0.65 + (i % 5) * 0.16]);
  }
  const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftPositions.length);
  const tdummy = new THREE.Object3D();
  tuftPositions.forEach(([tx, ty, tz, s], idx) => {
    tdummy.position.set(tx, ty - 0.02, tz);
    tdummy.rotation.set(((idx % 3) - 1) * 0.14, idx * 1.1, ((idx % 5) - 2) * 0.1);
    tdummy.scale.set(s, s * (0.8 + (idx % 3) * 0.22), s);
    tdummy.updateMatrix();
    tufts.setMatrixAt(idx, tdummy.matrix);
    tufts.setColorAt(idx, new THREE.Color(idx % 3 === 0 ? 0x739c3e : idx % 2 === 0 ? 0x4a762b : 0x85983e));
  });
  tufts.instanceMatrix.needsUpdate = true;
  if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  group.add(tufts);

  // Rustic wooden courtyard fence posts & rails around the muddy yard
  const fenceLines: Array<[number, number, number, number]> = [
    [2.3, -21.1, 17.2, -21.1],
    [2.3, -21.1, 2.3, -10.1],
    [17.2, -21.1, 17.2, -10.1],
    [14.0, -10.0, 17.2, -10.0],
  ];
  fenceLines.forEach(([x1, z1, x2, z2]) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const steps = Math.max(2, Math.round(len / 2.4));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const gy = groundHeightAt(px, pz);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), darkWoodMat);
      post.position.set(px, gy + 0.55, pz);
      post.castShadow = true;
      group.add(post);
    }
    const midY = groundHeightAt((x1 + x2) / 2, (z1 + z2) / 2);
    [0.45, 0.92].forEach((ry) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.08), warmWoodMat);
      rail.position.set((x1 + x2) / 2, midY + ry, (z1 + z2) / 2);
      rail.rotation.y = -angle;
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
    });
  });

  // Wooden muddy porch mat bridging Entrance doorway out to the mud yard
  const porchStep = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.6), darkWoodMat);
  porchStep.position.set(9.8, -0.02, -10.8);
  porchStep.castShadow = true;
  porchStep.receiveShadow = true;
  group.add(porchStep);

  // === REALISTIC COURTYARD ENVIRONMENT: TREES, SHRUBS, WET STONES, PATH, BARRELS & DRIZZLE ===
  // Wet river stepping-stone walkway leading from the front porch out toward the parked car
  const wetStoneMat = new THREE.MeshPhysicalMaterial({
    color: 0x62605d,
    normalMap: brickStoneTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
    envMapIntensity: 1.15,
  });
  const mossRockMat = new THREE.MeshStandardMaterial({
    color: 0x5c6654,
    normalMap: brickStoneTex.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.72,
    metalness: 0.02,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x593d28,
    normalMap: darkWoodTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.92,
    metalness: 0.0,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x2f5e36,
    roughness: 0.88,
    metalness: 0.0,
  });
  const shrubMat = new THREE.MeshStandardMaterial({
    color: 0x3f7534,
    roughness: 0.86,
    metalness: 0.0,
  });
  materials.push(wetStoneMat, mossRockMat, barkMat, pineMat, shrubMat);

  const stepCoords: Array<[number, number, number, number]> = [
    [9.6, -12.05, 0.56, 0.2],
    [10.05, -12.75, 0.48, -0.35],
    [9.45, -13.45, 0.52, 0.45],
    [9.9, -14.1, 0.46, -0.15],
  ];
  stepCoords.forEach(([sx, sz, rad, rot]) => {
    const sy = groundHeightAt(sx, sz);
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 1.08, 0.09, 14), wetStoneMat);
    stone.scale.set(1.18, 1, 0.82);
    stone.position.set(sx, sy + 0.02, sz);
    stone.rotation.y = rot;
    stone.castShadow = true;
    stone.receiveShadow = true;
    group.add(stone);
  });

  // Rustic wooden oak barrels flanking the front porch doors
  [
    [7.45, -10.85, 1.0],
    [12.15, -10.95, 0.94],
    [12.68, -10.55, 0.78],
  ].forEach(([bx, bz, bs]) => {
    const by = groundHeightAt(bx, bz);
    const bg = new THREE.Group();
    bg.position.set(bx, by, bz);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * bs, 0.28 * bs, 0.82 * bs, 20), warmWoodMat);
    barrel.position.y = 0.41 * bs;
    barrel.castShadow = true;
    barrel.receiveShadow = true;
    bg.add(barrel);
    [0.18, 0.64].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.315 * bs, 0.018 * bs, 8, 24), metalMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy * bs;
      bg.add(hoop);
    });
    group.add(bg);
  });

  // Layered pine trees framing the house & yard perimeter (outside fence/walkway so camera stays clear!)
  const treeDefs: Array<[number, number, number]> = [
    [-1.2, -13.8, 1.25],
    [-4.8, -15.6, 1.48],
    [0.6, -21.8, 1.35],
    [4.4, -24.0, 1.58],
    [15.6, -24.2, 1.42],
    [19.2, -18.5, 1.55],
    [19.6, -12.6, 1.32],
    [-16.8, -7.8, 1.5],
    [-17.5, 2.2, 1.4],
    [-9.5, 12.8, 1.38],
  ];
  treeDefs.forEach(([tx, tz, s]) => {
    const ty = groundHeightAt(tx, tz);
    const tg = new THREE.Group();
    tg.position.set(tx, ty - 0.08, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * s, 0.3 * s, 2.4 * s, 12), barkMat);
    trunk.position.y = 1.2 * s;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    tg.add(trunk);
    [
      [1.75, 2.7, 2.75],
      [1.35, 2.5, 4.1],
      [0.92, 2.1, 5.25],
    ].forEach(([r, h, y]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r * s, h * s, 14), pineMat);
      cone.position.y = y * s;
      cone.castShadow = true;
      cone.receiveShadow = true;
      tg.add(cone);
    });
    group.add(tg);
  });

  // Rounded mossy shrubs tucked along the courtyard fence corners
  const shrubDefs: Array<[number, number, number]> = [
    [3.1, -20.2, 0.72],
    [4.2, -20.5, 0.56],
    [16.3, -20.2, 0.78],
    [15.2, -20.5, 0.52],
    [3.1, -11.4, 0.62],
    [16.3, -11.8, 0.66],
    [16.4, -15.6, 0.58],
    [3.2, -16.2, 0.64],
  ];
  shrubDefs.forEach(([sx, sz, s], i) => {
    const sy = groundHeightAt(sx, sz);
    const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), shrubMat);
    bush.scale.set(1.22, 0.78 + (i % 2) * 0.16, 1.15);
    bush.position.set(sx, sy + s * 0.42, sz);
    bush.castShadow = true;
    bush.receiveShadow = true;
    group.add(bush);
  });

  // Scattered wet mossy yard rocks & river pebbles near fence posts & puddle banks
  const rockDefs: Array<[number, number, number]> = [
    [3.8, -13.1, 0.34],
    [4.4, -13.4, 0.2],
    [15.6, -13.8, 0.38],
    [14.8, -18.2, 0.3],
    [6.1, -19.6, 0.42],
    [6.8, -19.3, 0.22],
    [11.9, -12.6, 0.26],
    [5.2, -17.1, 0.24],
    [13.8, -15.1, 0.28],
  ];
  rockDefs.forEach(([rx, rz, rs], i) => {
    const ry = groundHeightAt(rx, rz);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), i % 2 === 0 ? mossRockMat : wetStoneMat);
    rock.scale.set(1.25, 0.64, 0.95);
    rock.rotation.set(i * 0.4, i * 1.1, i * 0.2);
    rock.position.set(rx, ry + rs * 0.26, rz);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  });

  // Subtle glistening night rain drizzle streaking across the courtyard headlights & porch lantern
  const rainCount = isSoftwareGl ? 90 : 240;
  const rainPos = new Float32Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const rx = 2.0 + Math.random() * 16.0;
    const ry = Math.random() * 9.5;
    const rz = -22.5 + Math.random() * 13.5;
    const len = 0.48 + Math.random() * 0.36;
    rainPos[i * 6] = rx;
    rainPos[i * 6 + 1] = ry;
    rainPos[i * 6 + 2] = rz;
    rainPos[i * 6 + 3] = rx - 0.08;
    rainPos[i * 6 + 4] = ry - len;
    rainPos[i * 6 + 5] = rz + 0.06;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({
    color: 0xcfe2ff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  geometries.push(rainGeo);
  materials.push(rainMat);
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  group.add(rainLines);

  // Shared wall-to-floor AO crease skirt geometry (dark edge at local z=0, fades outward to +skirtDepth)
  const aoSkirtDepth = 0.78;
  const aoSkirtGeo = new THREE.PlaneGeometry(1, aoSkirtDepth);
  aoSkirtGeo.rotateX(-Math.PI / 2);
  aoSkirtGeo.translate(0, 0, aoSkirtDepth / 2);
  geometries.push(aoSkirtGeo);

  const isInsideRoom = (px: number, pz: number): boolean =>
    ROOMS.some((r) => px >= r.x1 - 0.05 && px <= r.x2 + 0.05 && pz >= r.z1 - 0.05 && pz <= r.z2 + 0.05);

  // Build walls + timber corner posts + interior floor-crease AO skirts
  WALL_SEGMENTS.forEach((s) => {
    const dx = s.x2 - s.x1;
    const dz = s.z2 - s.z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return;
    const angle = Math.atan2(dz, dx);
    const midX = (s.x1 + s.x2) / 2;
    const midZ = (s.z1 + s.z2) / 2;
    const geo = new THREE.BoxGeometry(len, WALL_HEIGHT, WALL_THICKNESS);
    // Tile wall texture along width
    const uvAttr = geo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      const u = uvAttr.getX(i);
      uvAttr.setX(i, u * Math.max(1, Math.round(len / 3.2)));
    }
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, wallMat);
    mesh.position.set(midX, WALL_HEIGHT / 2, midZ);
    mesh.rotation.y = -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Ceiling crown beam along wall top
    const trim = new THREE.Mesh(new THREE.BoxGeometry(len + 0.2, 0.24, WALL_THICKNESS + 0.14), darkWoodMat);
    trim.position.set(midX, WALL_HEIGHT + 0.05, midZ);
    trim.rotation.y = -angle;
    group.add(trim);

    // Wall-to-floor AO crease skirts on room-facing sides only (avoids floating outside in the muddy yard)
    const normX = -dz / len;
    const normZ = dx / len;
    const sampleDist = WALL_THICKNESS / 2 + 0.35;
    if (isInsideRoom(midX + normX * sampleDist, midZ + normZ * sampleDist)) {
      const skirtPos = new THREE.Mesh(aoSkirtGeo, edgeAOMat);
      skirtPos.position.set(midX + normX * (WALL_THICKNESS / 2), 0.012, midZ + normZ * (WALL_THICKNESS / 2));
      skirtPos.rotation.y = -angle;
      skirtPos.scale.x = len;
      group.add(skirtPos);
    }
    if (isInsideRoom(midX - normX * sampleDist, midZ - normZ * sampleDist)) {
      const skirtNeg = new THREE.Mesh(aoSkirtGeo, edgeAOMat);
      skirtNeg.position.set(midX - normX * (WALL_THICKNESS / 2), 0.012, midZ - normZ * (WALL_THICKNESS / 2));
      skirtNeg.rotation.y = -angle + Math.PI;
      skirtNeg.scale.x = len;
      group.add(skirtNeg);
    }
  });

  // Soft rounded-rect contact AO decals under interior furniture (skips yard fence & muddy car)
  const furnAOGeo = new THREE.PlaneGeometry(1, 1);
  furnAOGeo.rotateX(-Math.PI / 2);
  geometries.push(furnAOGeo);
  FURNITURE_COLLIDERS.forEach((b) => {
    if (b.label === 'Yard Fence' || b.label === 'Muddy Car') return;
    const cx = (b.x1 + b.x2) / 2;
    const cz = (b.z1 + b.z2) / 2;
    const onRug = cx > 7.3 && cx < 11.9 && cz > -3.7 && cz < 3.9;
    const pad = b.label === 'Dining Table' ? 0.85 : 0.55;
    const decal = new THREE.Mesh(furnAOGeo, rectAOMat);
    decal.position.set(cx, onRug ? 0.022 : 0.011, cz);
    decal.scale.set(b.x2 - b.x1 + pad, 1, b.z2 - b.z1 + pad);
    group.add(decal);
  });

  // Cozy ceiling beams overhead (high enough never to obstruct camera!)
  const beamPositionsZ = [-9.5, -4.5, 0.5, 5.5, 11.5];
  beamPositionsZ.forEach((bz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(28.5, 0.28, 0.35), darkWoodMat);
    beam.position.set(0, WALL_HEIGHT + 0.15, bz);
    group.add(beam);
  });

  // === FLOOR PLAN POSTER ON OFFICE WEST WALL (homage to attached screenshot!) ===
  const posterGroup = new THREE.Group();
  posterGroup.position.set(FLOOR_PLAN_POSTER.x, FLOOR_PLAN_POSTER.y, FLOOR_PLAN_POSTER.z);
  posterGroup.rotation.y = Math.PI / 2;
  const boardMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.08),
    new THREE.MeshStandardMaterial({ map: posterTex, roughness: 0.9, metalness: 0 }),
  );
  boardMesh.rotation.z = -0.02;
  const pinMatRed = makeMat(0xc83528, 0.35, 0.05, false);
  const pinMatOrg = makeMat(0xd96b20, 0.35, 0.05, false);
  const pinL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pinMatRed);
  pinL.position.set(-1.26, 0.92, 0.06);
  const pinR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pinMatOrg);
  pinR.position.set(1.25, 0.95, 0.06);
  posterGroup.add(boardMesh, pinL, pinR);
  group.add(posterGroup);

  // === RAT NEST TUNNELS (matching screenshot blue-grey pipe + yellow sign!) ===
  const pipeMat = makeMat(0x6d7782, 0.65, 0.2, true);
  NESTS.forEach((nest) => {
    const ng = new THREE.Group();
    ng.position.set(nest.x, 0, nest.z);
    ng.rotation.y = nest.facingAngle;

    // Outer vaulted arch ring
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.14, 20, 40, Math.PI), pipeMat);
    arch.position.set(0, 0.05, 0.02);
    arch.castShadow = true;
    // Deep black tunnel mouth
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x090706 }),
    );
    hole.position.set(0, 0.05, 0.04);
    // Warm subtle peeking floor pad
    const matPad = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 24),
      makeMat(0x3a2617, 0.95, 0, true),
    );
    matPad.rotation.x = -Math.PI / 2;
    matPad.position.set(0, 0.015, 0.4);

    // Yellow taped direction sign beside hole (just like "To Restaurant ←"!)
    const signTex = createDirectionSignTexture(nest.signText, maxAniso);
    textures.push(signTex);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.56),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.82 }),
    );
    signMesh.position.set(-0.9, 1.05, 0.06);
    signMesh.rotation.z = 0.08;

    ng.add(arch, hole, matPad, signMesh);
    group.add(ng);
  });

  // Subtle varnished hardwood planar reflection across the Restaurant / Bar / Entrance floor!
  const woodReflGeo = new THREE.PlaneGeometry(8.0, 15.8);
  geometries.push(woodReflGeo);
  const woodReflector = new Reflector(woodReflGeo, {
    clipBias: 0.004,
    textureWidth: isSoftwareGl ? 256 : 512,
    textureHeight: isSoftwareGl ? 256 : 512,
    color: 0xf4dcba,
    shader: WoodGlossReflectorShader,
    multisample: 0,
  });
  woodReflector.rotation.x = -Math.PI / 2;
  woodReflector.position.set(9.8, 0.007, -2.0);
  const woodReflMat = woodReflector.material as THREE.ShaderMaterial;
  woodReflMat.transparent = true;
  woodReflMat.depthWrite = false;
  woodReflMat.polygonOffset = true;
  woodReflMat.polygonOffsetFactor = -1;
  woodReflMat.polygonOffsetUnits = -1;
  woodReflector.renderOrder = 1;
  reflectors.push({
    reflector: woodReflector,
    anchor: new THREE.Vector3(9.8, 0.2, -1.5),
    maxDistance: 18,
  });
  group.add(woodReflector);

  // === RESTAURANT RUG & TABLES ===
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 7.6),
    new THREE.MeshPhysicalMaterial({
      map: rugTex,
      roughness: 0.92,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(0xc87b5a),
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(9.6, 0.018, 0.1);
  rug.receiveShadow = true;
  group.add(rug);

  const table1 = createTableAndChairs(9.6, -2.0, darkWoodMat, clothMat, chairMat, glowTex);
  const table2 = createTableAndChairs(9.6, 2.2, darkWoodMat, clothMat, chairMat, glowTex);
  group.add(table1.group, table2.group);
  candleLights.push(table1.candleLight, table2.candleLight);

  // Menu board on Restaurant north-east wall
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 2.0),
    new THREE.MeshStandardMaterial({ map: menuTex, roughness: 0.85 }),
  );
  menuBoard.position.set(13.72, 2.2, -1.8);
  menuBoard.rotation.y = -Math.PI / 2;
  group.add(menuBoard);

  // Coat table at Entrance
  const coatTable = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.85, 1.3), warmWoodMat);
  coatTable.position.set(12.7, 0.425, -7.65);
  coatTable.castShadow = true;
  coatTable.receiveShadow = true;
  const welcomeMat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.03, 1.2), makeMat(0x7c5432, 0.96, 0, true));
  welcomeMat.position.set(9.8, 0.02, -9.15);
  welcomeMat.receiveShadow = true;
  // Open double front doors swinging outward onto the muddy yard & car!
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 0.14), darkWoodMat);
  doorL.position.set(7.95, 1.4, -10.45);
  doorL.rotation.y = 0.85;
  doorL.castShadow = true;
  doorL.receiveShadow = true;
  const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), copperMat);
  knobL.position.set(0.38, -0.05, -0.11);
  doorL.add(knobL);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 0.14), darkWoodMat);
  doorR.position.set(11.65, 1.4, -10.45);
  doorR.rotation.y = -0.85;
  doorR.castShadow = true;
  doorR.receiveShadow = true;
  const knobR = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 16), copperMat);
  knobR.position.set(-0.38, -0.05, -0.11);
  doorR.add(knobR);
  // Sloped timber entrance porch awning with carved brackets over the double doors & lantern
  const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.55), darkWoodMat);
  porchAwning.position.set(9.8, 3.42, -10.85);
  porchAwning.rotation.x = 0.22;
  porchAwning.castShadow = true;
  porchAwning.receiveShadow = true;
  [7.75, 11.85].forEach((bx) => {
    const brk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.92), warmWoodMat);
    brk.position.set(bx, 3.06, -10.65);
    brk.rotation.x = -0.58;
    brk.castShadow = true;
    group.add(brk);
  });
  const signOutTex = createDirectionSignTexture('YARD & CAR ↑', maxAniso);
  textures.push(signOutTex);
  const yardSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.42),
    new THREE.MeshStandardMaterial({ map: signOutTex, roughness: 0.78 }),
  );
  yardSign.position.set(9.8, 3.25, -9.72);
  group.add(coatTable, welcomeMat, doorL, doorR, porchAwning, yardSign);

  // === KITCHEN FURNITURE ===
  // Prep island
  const islandBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 2.3), darkWoodMat);
  islandBase.position.set(-2.5, 0.44, -2.4);
  islandBase.castShadow = true;
  islandBase.receiveShadow = true;
  const islandTopMat = new THREE.MeshPhysicalMaterial({
    map: marbleTex.map,
    normalMap: marbleTex.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: marbleTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.04,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
  });
  materials.push(islandTopMat);
  const islandTop = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.1, 2.48), islandTopMat);
  islandTop.position.set(-2.5, 0.93, -2.4);
  islandTop.castShadow = true;
  islandTop.receiveShadow = true;
  // Cutting board & cheese wheel on island
  const cutBoard = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.5), warmWoodMat);
  cutBoard.position.set(-2.5, 1.0, -2.2);
  cutBoard.castShadow = true;
  cutBoard.receiveShadow = true;
  const bigCheese = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 32), makeMat(0xffc628, 0.56, 0, false));
  bigCheese.position.set(-2.5, 1.11, -2.2);
  bigCheese.castShadow = true;
  bigCheese.receiveShadow = true;
  // Chef's knife resting beside the cheddar wheel on the cutting board
  const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.012, 0.055), metalMat);
  knifeBlade.position.set(-2.22, 1.035, -2.06);
  knifeBlade.rotation.y = 0.36;
  knifeBlade.castShadow = true;
  const knifeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.032), darkWoodMat);
  knifeHandle.position.set(-2.02, 1.04, -2.14);
  knifeHandle.rotation.y = 0.36;
  knifeHandle.castShadow = true;
  group.add(islandBase, islandTop, cutBoard, bigCheese, knifeBlade, knifeHandle);

  // North kitchen counter & stove
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.96, 1.35), darkWoodMat);
  counter.position.set(-3.05, 0.48, -8.85);
  counter.castShadow = true;
  counter.receiveShadow = true;
  const stoveTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 1.38), metalMat);
  stoveTop.position.set(-2.2, 0.99, -8.85);
  stoveTop.castShadow = true;
  stoveTop.receiveShadow = true;
  const copperPot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.23, 0.28, 36), copperMat);
  copperPot.position.set(-2.2, 1.19, -8.85);
  copperPot.castShadow = true;
  copperPot.receiveShadow = true;
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.85, 1.1, 4), metalMat);
  hood.rotation.y = Math.PI / 4;
  hood.position.set(-2.2, 3.05, -8.9);
  hood.castShadow = true;
  hood.receiveShadow = true;
  // Spice jar trio on the kitchen counter
  [0xd94b34, 0x3f8f42, 0xe8b62e].forEach((sc, si) => {
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.16, 18), makeMat(sc, 0.35, 0.06, false));
    jar.position.set(-4.1 + si * 0.18, 1.04, -8.9);
    jar.castShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.03, 18), copperMat);
    lid.position.set(-4.1 + si * 0.18, 1.135, -8.9);
    group.add(jar, lid);
  });
  const stoveGlow = new THREE.PointLight(0xffb45c, 6.5, 6.5, 2.0);
  stoveGlow.position.set(-2.2, 2.15, -8.45);
  group.add(counter, stoveTop, copperPot, hood, stoveGlow);

  // Vintage enameled Fridge (glossy clearcoat reflecting kitchen light!)
  const fridgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfe6d8,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.3,
  });
  materials.push(fridgeMat);
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 1.3), fridgeMat);
  fridge.position.set(-4.95, 1.175, -6.5);
  fridge.castShadow = true;
  fridge.receiveShadow = true;
  const fHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 16), metalMat);
  fHandle.position.set(-4.28, 1.45, -6.12);
  fHandle.castShadow = true;
  group.add(fridge, fHandle);

  // Hanging copper pans rack over island
  const potRack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.75), metalMat);
  potRack.position.set(-2.5, 3.35, -2.4);
  potRack.castShadow = true;
  for (let i = -1; i <= 1; i++) {
    const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.08, 24), copperMat);
    pan.position.set(-2.5 + i * 0.48, 2.95, -2.4);
    pan.rotation.x = Math.PI / 2;
    pan.castShadow = true;
    pan.receiveShadow = true;
    group.add(pan);
  }
  group.add(potRack);

  // === HEARTH FIREPLACE (warm crackling focal light!) ===
  const hearth = new THREE.Group();
  hearth.position.set(3.5, 0, -9.15);
  const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 1.25), stoneMat);
  mantle.position.y = 1.05;
  mantle.castShadow = true;
  mantle.receiveShadow = true;
  const firebox = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 0.8), new THREE.MeshBasicMaterial({ color: 0x160d09 }));
  firebox.position.set(0, 0.56, 0.32);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.18, 1.4), darkWoodMat);
  shelf.position.y = 2.14;
  shelf.castShadow = true;
  shelf.receiveShadow = true;
  // Logs
  const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.85, 16), darkWoodMat);
  log1.rotation.z = Math.PI / 2;
  log1.position.set(0, 0.18, 0.38);
  log1.castShadow = true;
  const log2 = log1.clone();
  log2.rotation.y = 0.7;
  log2.position.y = 0.25;
  hearth.add(mantle, firebox, shelf, log1, log2);
  // Cast-iron fireplace grate bars & brass poker tool stand
  for (let gi = -2; gi <= 2; gi++) {
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.56), metalMat);
    gBar.position.set(gi * 0.22, 0.12, 0.4);
    hearth.add(gBar);
  }
  const pokerStand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.04, 18), copperMat);
  pokerStand.position.set(-1.12, 0.02, 0.72);
  const pokerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.78, 12), metalMat);
  pokerRod.position.set(-1.12, 0.41, 0.72);
  pokerRod.castShadow = true;
  hearth.add(pokerStand, pokerRod);

  // Animated stylized flames
  const flameColors = [0xff5b1c, 0xff9a28, 0xffdc5e];
  flameColors.forEach((col, i) => {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.24 - i * 0.055, 0.75 - i * 0.12, 16),
      new THREE.MeshBasicMaterial({ color: col }),
    );
    f.position.set((i - 1) * 0.16, 0.52 + i * 0.06, 0.42);
    hearth.add(f);
    fireMeshes.push(f);
  });
  group.add(hearth);

  const fireLight = new THREE.PointLight(0xff8a32, 20, 14, 1.75);
  fireLight.position.set(3.5, 1.3, -7.8);
  group.add(fireLight);

  // Wall clock above hearth with animated hands
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 48), makeMat(0xf4e8c9, 0.65, 0, false));
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(3.5, 3.05, -9.55);
  clockFace.receiveShadow = true;
  const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 20, 48), darkWoodMat);
  clockRim.position.set(3.5, 3.05, -9.52);
  clockRim.castShadow = true;
  const clockHourHand = new THREE.Group();
  clockHourHand.position.set(3.5, 3.05, -9.47);
  const hh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.03), makeMat(0x1f140d, 0.5, 0.3));
  hh.position.y = 0.09;
  clockHourHand.add(hh);
  const clockMinuteHand = new THREE.Group();
  clockMinuteHand.position.set(3.5, 3.05, -9.46);
  const mh = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.33, 0.03), makeMat(0x1f140d, 0.5, 0.3));
  mh.position.y = 0.14;
  clockMinuteHand.add(mh);
  group.add(clockFace, clockRim, clockHourHand, clockMinuteHand);

  // === BAR AREA ===
  const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.05, 4.6), darkWoodMat);
  barBase.position.set(3.2, 0.525, 0.05);
  barBase.castShadow = true;
  barBase.receiveShadow = true;
  const barTopMat = new THREE.MeshPhysicalMaterial({
    map: warmWoodTex.map,
    normalMap: warmWoodTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: warmWoodTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.06,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.25,
  });
  materials.push(barTopMat);
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 4.85), barTopMat);
  barTop.position.set(3.2, 1.1, 0.05);
  barTop.castShadow = true;
  barTop.receiveShadow = true;
  // Tinted glass bottles on bar (shared geometry, clearcoat glass reflecting warm lamps!)
  const bottleColors = [0x2ea054, 0xe07b24, 0xbe2b2e, 0x2e76c4, 0xe6bf2e];
  const bottleGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.42, 20);
  geometries.push(bottleGeo);
  for (let i = 0; i < 6; i++) {
    const bMat = new THREE.MeshPhysicalMaterial({
      color: bottleColors[i % bottleColors.length],
      roughness: 0.08,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    });
    materials.push(bMat);
    const bottle = new THREE.Mesh(bottleGeo, bMat);
    bottle.position.set(3.0 + (i % 2) * 0.25, 1.37, -1.6 + i * 0.62);
    bottle.castShadow = true;
    group.add(bottle);
  }
  // Bar stools (decorative outside narrow collider)
  [-1.2, 0.1, 1.4].forEach((sz) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.08, 0.72, 24), metalMat);
    post.position.set(4.32, 0.36, sz);
    post.castShadow = true;
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 32), makeMat(0xb82e26, 0.58, 0, false));
    cushion.position.set(4.32, 0.75, sz);
    cushion.castShadow = true;
    cushion.receiveShadow = true;
    group.add(post, cushion);
  });
  group.add(barBase, barTop);

  // === OFFICE FURNITURE ===
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 1.4), warmWoodMat);
  deskTop.position.set(-11.15, 0.82, -1.65);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  const deskLegL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 1.25), darkWoodMat);
  deskLegL.position.set(-12.08, 0.4, -1.65);
  deskLegL.castShadow = true;
  deskLegL.receiveShadow = true;
  const deskLegR = deskLegL.clone();
  deskLegR.position.x = -10.22;
  // Warm green banker's desk lamp with real focused practical light pool!
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.06, 28), copperMat);
  lampBase.position.set(-11.7, 0.91, -1.9);
  lampBase.castShadow = true;
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 20), copperMat);
  lampStem.position.set(-11.7, 1.15, -1.9);
  lampStem.castShadow = true;
  const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.22, 32), makeMat(0x1f824a, 0.34, 0.15, false));
  lampShade.position.set(-11.7, 1.38, -1.9);
  lampShade.castShadow = true;
  const deskBulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffe8a8 }));
  deskBulb.position.set(-11.7, 1.26, -1.9);
  const deskSpot = new THREE.PointLight(0xffd28a, 8.5, 6.2, 2.0);
  deskSpot.position.set(-11.65, 1.32, -1.85);
  // Stack of ledger papers, brass inkwell & quill pen under the banker's lamp glow
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf4ebd3, roughness: 0.92 });
  const sheet1 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.018, 0.34), paperMat);
  sheet1.position.set(-10.85, 0.89, -1.55);
  sheet1.rotation.y = -0.14;
  sheet1.receiveShadow = true;
  const sheet2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.014, 0.31), paperMat);
  sheet2.position.set(-10.82, 0.906, -1.52);
  sheet2.rotation.y = 0.08;
  sheet2.receiveShadow = true;
  const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.075, 18), copperMat);
  inkwell.position.set(-10.42, 0.918, -1.78);
  inkwell.castShadow = true;
  const quill = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.24, 10), paperMat);
  quill.position.set(-10.38, 1.03, -1.78);
  quill.rotation.z = -0.28;
  group.add(deskTop, deskLegL, deskLegR, lampBase, lampStem, lampShade, deskBulb, deskSpot, sheet1, sheet2, inkwell, quill);

  // Tall Office Bookshelf + InstancedMesh books (> 20 repeated spines!)
  const shelfFrame = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.45, 1.85), darkWoodMat);
  shelfFrame.position.set(-13.1, 1.225, 2.7);
  shelfFrame.castShadow = true;
  shelfFrame.receiveShadow = true;
  group.add(shelfFrame);

  const bookGeo = new THREE.BoxGeometry(0.32, 0.28, 0.075);
  const bookMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02, flatShading: true });
  const bookCount = 28;
  const books = new THREE.InstancedMesh(bookGeo, bookMat, bookCount);
  books.castShadow = true;
  books.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const palette = [0xb03028, 0x2b68a0, 0x3b8546, 0xdca428, 0x824486, 0xdc6828];
  let idx = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 7; col++) {
      if (idx >= bookCount) break;
      dummy.position.set(-12.66, 0.55 + row * 0.5, 2.02 + col * 0.22);
      dummy.rotation.set(0, 0, (Math.random() - 0.5) * 0.08);
      dummy.scale.set(1, 0.8 + Math.random() * 0.35, 0.85 + Math.random() * 0.3);
      dummy.updateMatrix();
      books.setMatrixAt(idx, dummy.matrix);
      books.setColorAt(idx, new THREE.Color(palette[(idx * 3 + row) % palette.length]));
      idx++;
    }
  }
  books.instanceMatrix.needsUpdate = true;
  if (books.instanceColor) books.instanceColor.needsUpdate = true;
  books.computeBoundingSphere();
  group.add(books);

  // === STORAGE: CRATES, SHELF & HERO WIRE RAT CAGE ===
  [[ -4.8, 0.48, 9.2, 0.96 ], [ -4.8, 0.48, 10.6, 0.96 ], [ -4.8, 1.38, 9.9, 0.82 ]].forEach(([cx, cy, cz, s]) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    crate.position.set(cx, cy, cz);
    crate.castShadow = true;
    crate.receiveShadow = true;
    group.add(crate);
  });

  const pantryShelf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.1, 3.0), darkWoodMat);
  pantryShelf.position.set(0.1, 1.05, 9.8);
  pantryShelf.castShadow = true;
  pantryShelf.receiveShadow = true;
  group.add(pantryShelf);

  // Giant Wire Rat Cage in Storage (where caught rats hang out!)
  const cageGroup = new THREE.Group();
  cageGroup.position.set(CAGE_POS.x, 0, CAGE_POS.z);
  const cageBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.5), darkWoodMat);
  cageBase.position.y = 0.08;
  cageBase.castShadow = true;
  cageBase.receiveShadow = true;
  const strawBed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.06, 1.25), makeMat(0xdcb858, 0.96, 0, true));
  strawBed.position.y = 0.18;
  strawBed.receiveShadow = true;
  const cageRoof = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.09, 1.52), metalMat);
  cageRoof.position.y = 1.18;
  cageRoof.castShadow = true;
  cageRoof.receiveShadow = true;
  cageGroup.add(cageBase, strawBed, cageRoof);

  // Vertical bars around cage perimeter (cast crisp prison-bar shadows across straw & rats!)
  const barGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.06, 16);
  for (let i = -4; i <= 4; i++) {
    const fBar = new THREE.Mesh(barGeo, metalMat);
    fBar.position.set(i * 0.21, 0.65, 0.72);
    fBar.castShadow = true;
    const bBar = fBar.clone();
    bBar.position.z = -0.72;
    cageGroup.add(fBar, bBar);
  }
  for (let j = -3; j <= 3; j++) {
    const lBar = new THREE.Mesh(barGeo, metalMat);
    lBar.position.set(-0.92, 0.65, j * 0.22);
    lBar.castShadow = true;
    const rBar = lBar.clone();
    rBar.position.x = 0.92;
    cageGroup.add(lBar, rBar);
  }
  // Tiny sign on cage top
  const cageSignTex = createDirectionSignTexture('RAT CAGE', maxAniso);
  textures.push(cageSignTex);
  const cageSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.36),
    new THREE.MeshStandardMaterial({ map: cageSignTex, roughness: 0.68 }),
  );
  cageSign.position.set(0, 1.38, 0.72);
  cageGroup.add(cageSign);
  group.add(cageGroup);

  // === TOILET ===
  const porcelain = new THREE.MeshPhysicalMaterial({
    color: 0xf4f0e8,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.25,
  });
  materials.push(porcelain);
  const toiletBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.44, 36), porcelain);
  toiletBase.position.set(11.1, 0.22, 10.4);
  toiletBase.castShadow = true;
  toiletBase.receiveShadow = true;
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.68, 0.34), porcelain);
  toiletTank.position.set(11.45, 0.62, 10.4);
  toiletTank.castShadow = true;
  toiletTank.receiveShadow = true;
  const sinkPed = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.72, 32), porcelain);
  sinkPed.position.set(7.2, 0.36, 11.1);
  sinkPed.castShadow = true;
  sinkPed.receiveShadow = true;
  const sinkBowl = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.65), porcelain);
  sinkBowl.position.set(7.2, 0.82, 11.1);
  sinkBowl.castShadow = true;
  sinkBowl.receiveShadow = true;

  // Planar reflection wall mirror with dark walnut frame (reflects chef, sink, tiles & rats!)
  const mirrorW = 1.12;
  const mirrorH = 1.24;
  const mirrorGeo = new THREE.PlaneGeometry(mirrorW, mirrorH);
  geometries.push(mirrorGeo);
  const mirrorReflector = new Reflector(mirrorGeo, {
    clipBias: 0.003,
    textureWidth: reflRes,
    textureHeight: reflRes,
    color: 0xeef5f8,
    shader: MirrorReflectorShader,
    multisample: 0,
  });
  mirrorReflector.position.set(7.2, 1.72, 11.7);
  mirrorReflector.rotation.y = Math.PI;
  reflectors.push({
    reflector: mirrorReflector,
    anchor: new THREE.Vector3(7.2, 1.72, 11.7),
    maxDistance: 12,
  });

  const mirrorFrameGeo = new THREE.BoxGeometry(mirrorW + 0.16, mirrorH + 0.16, 0.08);
  geometries.push(mirrorFrameGeo);
  const mirrorFrame = new THREE.Mesh(mirrorFrameGeo, darkWoodMat);
  mirrorFrame.position.set(7.2, 1.72, 11.745);
  mirrorFrame.castShadow = true;
  mirrorFrame.receiveShadow = true;

  // Lit brass vanity sconce above the bathroom mirror (reflected cleanly in mirror & wet tiles!)
  const sconceBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.14), copperMat);
  sconceBar.position.set(7.2, 2.46, 11.7);
  sconceBar.castShadow = true;
  const sconceGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.58, 0.09, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xf4f0dd }),
  );
  sconceGlow.position.set(7.2, 2.42, 11.64);
  const vanityLight = new THREE.PointLight(0xeef4ff, 6.2, 6.0, 2.0);
  vanityLight.position.set(7.2, 2.34, 11.2);
  group.add(sconceBar, sconceGlow, vanityLight);

  // Chrome sink faucet arch & twin knobs + folded towel beside the mirror
  const faucetStem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.22, 16), metalMat);
  faucetStem.position.set(7.2, 1.03, 11.34);
  faucetStem.castShadow = true;
  const faucetArch = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 12, 24, Math.PI), metalMat);
  faucetArch.position.set(7.2, 1.13, 11.24);
  faucetArch.rotation.y = Math.PI / 2;
  [-0.14, 0.14].forEach((kx) => {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.05, 14), metalMat);
    knob.position.set(7.2 + kx, 0.955, 11.34);
    group.add(knob);
  });
  const towelBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.56, 12), copperMat);
  towelBar.rotation.z = Math.PI / 2;
  towelBar.position.set(8.22, 1.48, 11.66);
  const towelCloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.05), clothMat);
  towelCloth.position.set(8.22, 1.24, 11.64);
  towelCloth.castShadow = true;
  towelCloth.receiveShadow = true;
  group.add(faucetStem, faucetArch, towelBar, towelCloth);

  // Subtle glossy Fresnel planar reflection overlay on the checkered Toilet tile floor
  const tileReflGeo = new THREE.PlaneGeometry(5.9, 5.9);
  geometries.push(tileReflGeo);
  const tileReflector = new Reflector(tileReflGeo, {
    clipBias: 0.004,
    textureWidth: isSoftwareGl ? 192 : 512,
    textureHeight: isSoftwareGl ? 192 : 512,
    color: 0xdce8f0,
    shader: WetTileReflectorShader,
    multisample: 0,
  });
  tileReflector.rotation.x = -Math.PI / 2;
  tileReflector.position.set(9.0, 0.008, 9.0);
  const tileReflMat = tileReflector.material as THREE.ShaderMaterial;
  tileReflMat.transparent = true;
  tileReflMat.depthWrite = false;
  tileReflMat.polygonOffset = true;
  tileReflMat.polygonOffsetFactor = -1;
  tileReflMat.polygonOffsetUnits = -1;
  tileReflector.renderOrder = 1;
  reflectors.push({
    reflector: tileReflector,
    anchor: new THREE.Vector3(9.0, 0.2, 9.0),
    maxDistance: 12,
  });

  group.add(toiletBase, toiletTank, sinkPed, sinkBowl, mirrorFrame, mirrorReflector, tileReflector);

  // === PENDANT LAMPS WITH SOFT LIGHT CONES & HALOS ===
  const pendantPositions: [number, number][] = [
    [-10.0, -0.5],
    [-2.5, -2.5],
    [3.5, 0.0],
    [9.6, -2.0],
    [9.6, 2.2],
    [-2.5, 8.8],
    [9.0, 9.0],
  ];
  const cordMat = makeMat(0x261d17, 0.9, 0.1);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffefc2 });
  const coneGeo = new THREE.ConeGeometry(1.65, 2.75, 32, 1, true);
  const coneMat = new THREE.MeshBasicMaterial({
    map: coneTex,
    color: 0xffd791,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd788,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pendantCordGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.05, 10);
  const pendantShadeGeo = new THREE.ConeGeometry(0.42, 0.3, 24, 1, true);
  const pendantShadeMat = makeMat(0x3a281d, 0.42, 0.48, false, { side: THREE.DoubleSide });
  const pendantBulbGeo = new THREE.SphereGeometry(0.11, 16, 16);
  geometries.push(coneGeo, pendantCordGeo, pendantShadeGeo, pendantBulbGeo);
  materials.push(cordMat, bulbMat, coneMat, haloMat, pendantShadeMat);

  pendantPositions.forEach(([px, pz]) => {
    const cord = new THREE.Mesh(pendantCordGeo, cordMat);
    cord.position.set(px, WALL_HEIGHT - 0.5, pz);
    const shade = new THREE.Mesh(pendantShadeGeo, pendantShadeMat);
    shade.position.set(px, WALL_HEIGHT - 1.05, pz);
    const bulb = new THREE.Mesh(pendantBulbGeo, bulbMat);
    bulb.position.set(px, WALL_HEIGHT - 1.14, pz);

    const halo = new THREE.Sprite(haloMat);
    halo.position.set(px, WALL_HEIGHT - 1.18, pz);
    halo.scale.set(1.25, 1.25, 1);

    const lightCone = new THREE.Mesh(coneGeo, coneMat);
    lightCone.position.set(px, WALL_HEIGHT - 2.52, pz);

    group.add(cord, shade, bulb, halo, lightCone);
  });

  // Rising steam wisps above the Kitchen simmering copper pot!
  const steamMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xf4eee6,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  materials.push(steamMat);
  const steamPuffs: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(steamMat);
    sp.position.set(-2.2 + (i - 1.5) * 0.06, 1.45 + i * 0.35, -8.85);
    sp.scale.setScalar(0.32 + i * 0.14);
    group.add(sp);
    steamPuffs.push(sp);
  }

  // Floating warm interior dust motes + cool yard fireflies
  const dustCount = 96;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    if (i < 68) {
      // Warm interior dust motes across house rooms
      dustPositions[i * 3] = -13.2 + Math.random() * 26.4;
      dustPositions[i * 3 + 1] = 0.6 + Math.random() * 2.9;
      dustPositions[i * 3 + 2] = -9.0 + Math.random() * 20.0;
    } else {
      // Outdoor yard mist/fireflies hovering near the rain puddles & car
      dustPositions[i * 3] = 3.2 + Math.random() * 13.0;
      dustPositions[i * 3 + 1] = 0.35 + Math.random() * 2.4;
      dustPositions[i * 3 + 2] = -20.2 + Math.random() * 9.5;
    }
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffe4a8,
    size: 0.22,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  geometries.push(dustGeo);
  materials.push(dustMat);
  const ambientDust = new THREE.Points(dustGeo, dustMat);
  group.add(ambientDust);

  // === SABOTAGE SPOT VISUALS ===
  SABOTAGE_SPOTS.forEach((spot) => {
    const sg = new THREE.Group();
    sg.position.set(spot.x, 0, spot.z);

    // Mess cluster shown when sabotaged
    const messGroup = new THREE.Group();
    const crumbColor = spot.kind === 'cheese' ? 0xf5bf2c : spot.kind === 'wires' ? 0x3b3a3a : 0xd8b47c;
    const crumbMat = makeMat(crumbColor, 0.85, 0, true);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dist = 0.28 + (i % 2) * 0.22;
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09 + (i % 3) * 0.03, 0), crumbMat);
      chunk.position.set(Math.cos(a) * dist, 0.08, Math.sin(a) * dist);
      messGroup.add(chunk);
    }
    messGroup.visible = false;

    // Ground alert ring when active
    const alertRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe6532c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    );
    alertRing.rotation.x = -Math.PI / 2;
    alertRing.position.y = 0.03;
    alertRing.visible = false;

    // Vertical soft beacon above sabotaged spot so player spots it from across rooms
    const beacon = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.45, 6),
      new THREE.MeshBasicMaterial({ color: 0xff6b35 }),
    );
    beacon.rotation.x = Math.PI;
    beacon.position.y = 1.65;
    beacon.visible = false;

    sg.add(messGroup, alertRing, beacon);
    group.add(sg);
    sabotageRigs.set(spot.id, { group: sg, messGroup, alertRing, beacon });
  });

  // Protect all planar reflectors against recursion & wasted distant passes
  guardReflectors(reflectors);

  return {
    group,
    fireMeshes,
    fireLight,
    clockMinuteHand,
    clockHourHand,
    sabotageRigs,
    cageInteriorCenter: new THREE.Vector3(CAGE_POS.x, 0.22, CAGE_POS.z),
    reflectors,
    puddleTimeUniform,
    ambientDust,
    steamPuffs,
    rainLines,
    candleLights,
    porchLanternLight,
    disposables: { geometries, materials, textures },
  };
}
