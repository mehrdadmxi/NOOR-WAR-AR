import * as THREE from 'three';
import { LaserColorMode, LodLevel, WeaponSkin, WeaponType } from '../weapons/types';
import { getLaserHexColor } from '../weapons/weaponLogic';
import { ProceduralTextureSet } from './proceduralTextures';
import { M4TextureBundle } from './m4Assets';
import { computeReloadChoreography } from './m4ReloadLogic';

export type RenderWeaponType = WeaponType | 'Pistol';

export interface WeaponAssembly {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  boltPart: THREE.Object3D;
  magazinePart: THREE.Object3D;
  accentMaterials: THREE.MeshStandardMaterial[];
  primaryMaterials: THREE.MeshStandardMaterial[];
  secondaryMaterials: THREE.MeshStandardMaterial[];
  woodMaterials: THREE.MeshStandardMaterial[];
  applyExplode: (factor: number) => void;
  applySkin: (skin: WeaponSkin, laserMode: LaserColorMode) => void;
  setHeatGlow: (heatNormalized: number) => void;
  setReloadProgress: (progress: number) => void;
  setBoltKick: (kick: number) => void;
  dispose: () => void;
}

interface PartRecord {
  obj: THREE.Object3D;
  basePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

function getSegments(lod: LodLevel): number {
  switch (lod) {
    case 'LOD0':
      return 28;
    case 'LOD1':
      return 16;
    case 'LOD2':
      return 8;
  }
}

function makeExtrudedShape(
  shape: THREE.Shape,
  depth: number,
  bevel = 0.003,
  curveSegments = 10,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, -depth / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeExtrudedRect(
  w: number,
  h: number,
  depth: number,
  bevel = 0.0035,
  curveSegments = 8,
): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  return makeExtrudedShape(shape, depth, bevel, curveSegments);
}

/**
 * Chamfered octagonal cross-section rotated along +X axis for sleek CNC-machined receivers & handguards.
 */
function makeChamferedTube(
  length: number,
  halfH: number,
  halfZ: number,
  chamfer = 0.007,
): THREE.ExtrudeGeometry {
  const c = Math.min(chamfer, halfH * 0.45, halfZ * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-halfZ + c, -halfH);
  shape.lineTo(halfZ - c, -halfH);
  shape.lineTo(halfZ, -halfH + c);
  shape.lineTo(halfZ, halfH - c);
  shape.lineTo(halfZ - c, halfH);
  shape.lineTo(-halfZ + c, halfH);
  shape.lineTo(-halfZ, halfH - c);
  shape.lineTo(-halfZ, -halfH + c);
  shape.closePath();
  const geo = makeExtrudedShape(shape, length, 0.002, 6);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Triangular tubular skeleton folding stock (Saiga-12 / modern tactical style).
 */
function makeSkeletonFoldingStockGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.09, 0.032);
  s.lineTo(-0.125, 0.022);
  s.lineTo(-0.132, -0.088);
  s.lineTo(-0.095, -0.088);
  s.lineTo(0.09, -0.014);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(0.055, 0.016);
  hole.lineTo(-0.092, 0.006);
  hole.lineTo(-0.096, -0.056);
  hole.lineTo(0.055, -0.002);
  hole.closePath();
  s.holes.push(hole);

  return makeExtrudedShape(s, 0.026, 0.0035, 10);
}

/**
 * Modern SOPMOD / Magpul-style adjustable carbine buttstock with cutout & angled cheek weld.
 */
function makeTacticalStockGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.09, 0.035);
  s.lineTo(-0.085, 0.035);
  s.lineTo(-0.12, 0.014);
  s.lineTo(-0.12, -0.086);
  s.lineTo(-0.078, -0.086);
  s.lineTo(0.025, -0.028);
  s.lineTo(0.09, -0.014);
  s.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.015, 0.01);
  hole.lineTo(-0.082, 0.01);
  hole.lineTo(-0.082, -0.048);
  hole.lineTo(-0.005, -0.014);
  hole.closePath();
  s.holes.push(hole);

  return makeExtrudedShape(s, 0.03, 0.004, 10);
}

/**
 * Contoured Kar98k Monte-Carlo walnut stock with wrist sweep and forend taper.
 */
function makeKar98StockGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.46, -0.058);
  s.lineTo(-0.46, 0.026);
  s.lineTo(-0.24, 0.024);
  s.lineTo(-0.145, 0.002);
  s.lineTo(-0.075, 0.025);
  s.lineTo(0.37, 0.024);
  s.lineTo(0.39, -0.004);
  s.lineTo(0.35, -0.014);
  s.lineTo(-0.075, -0.024);
  s.lineTo(-0.138, -0.054);
  s.lineTo(-0.21, -0.038);
  s.closePath();
  return makeExtrudedShape(s, 0.036, 0.005, 14);
}

/**
 * Ergonomic tactical pistol grip with beavertail tang & contoured backstrap.
 */
function makeErgonomicPistolGripGeo(w = 0.038, h = 0.115, depth = 0.028): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw - 0.008, hh); // beavertail tang
  shape.lineTo(hw, hh);
  shape.quadraticCurveTo(hw - 0.008, 0.01, hw - 0.022, -hh);
  shape.lineTo(-hw - 0.03, -hh);
  shape.quadraticCurveTo(-hw - 0.015, 0.0, -hw - 0.008, hh);
  shape.closePath();
  return makeExtrudedShape(shape, depth, 0.0035, 10);
}

/**
 * Curved STANAG / AK tactical magazine silhouette.
 */
function makeCurvedMagGeometry(curveStrength = 1.0, height = 0.19): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const topY = height * 0.44;
  const botY = -height * 0.56;
  const sweep = 0.048 * curveStrength;
  shape.moveTo(-0.025, topY);
  shape.lineTo(0.025, topY);
  shape.quadraticCurveTo(0.036, 0, 0.025 + sweep, botY);
  shape.lineTo(-0.024 + sweep, botY - 0.012);
  shape.quadraticCurveTo(-0.012, 0, -0.025, topY);
  shape.closePath();
  return makeExtrudedShape(shape, 0.022, 0.0025, 12);
}

function registerPart(
  parent: THREE.Object3D,
  mesh: THREE.Object3D,
  explodeOffset: [number, number, number],
  parts: PartRecord[],
) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  parts.push({
    obj: mesh,
    basePos: mesh.position.clone(),
    explodeOffset: new THREE.Vector3(...explodeOffset),
  });
}

function buildTacticalHandMesh(
  isLeft: boolean,
  gloveMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  sleeveMat: THREE.MeshStandardMaterial,
  armorMat: THREE.MeshStandardMaterial,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const handGroup = new THREE.Group();
  handGroup.name = isLeft ? 'LeftTacticalHand' : 'RightTacticalHand';

  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.027, 0.038, 0.23, 12));
  sleeveGeo.rotateX(Math.PI / 2);
  const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeve.position.set(isLeft ? 0.022 : -0.022, -0.018, 0.135);
  sleeve.rotation.y = isLeft ? 0.26 : -0.26;
  sleeve.rotation.x = 0.18;
  handGroup.add(sleeve);

  // Armored tactical forearm gauntlet plate (inspired by Light Wars AR forearm armor)
  const plateGeo = trackGeo(makeExtrudedRect(0.052, 0.028, 0.175, 0.005, 6));
  const armorPlate = new THREE.Mesh(plateGeo, armorMat);
  armorPlate.position.set(isLeft ? 0.018 : -0.018, 0.009, 0.125);
  armorPlate.rotation.y = isLeft ? 0.26 : -0.26;
  armorPlate.rotation.x = 0.18;
  handGroup.add(armorPlate);

  const wristGeo = trackGeo(new THREE.CylinderGeometry(0.023, 0.024, 0.026, 12));
  wristGeo.rotateX(Math.PI / 2);
  const wrist = new THREE.Mesh(wristGeo, skinMat);
  wrist.position.set(0, -0.004, 0.042);
  handGroup.add(wrist);

  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.027, 0.026, 0.03, 12));
  cuffGeo.rotateX(Math.PI / 2);
  const cuff = new THREE.Mesh(cuffGeo, gloveMat);
  cuff.position.set(0, -0.001, 0.028);
  handGroup.add(cuff);

  const palmGeo = trackGeo(makeExtrudedRect(0.056, 0.032, 0.064, 0.006, 8));
  const palm = new THREE.Mesh(palmGeo, gloveMat);
  handGroup.add(palm);

  const knuckleGeo = trackGeo(makeExtrudedRect(0.058, 0.014, 0.022, 0.004, 6));
  const knucklePlate = new THREE.Mesh(knuckleGeo, gloveMat);
  knucklePlate.position.set(0, 0.015, -0.02);
  handGroup.add(knucklePlate);

  const fingerProxGeo = trackGeo(new THREE.CylinderGeometry(0.0072, 0.0082, 0.028, 8));
  const fingerTipGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.007, 0.022, 8));
  for (let i = 0; i < 4; i++) {
    const fWrap = new THREE.Group();
    const xOff = -0.02 + i * 0.0135;
    fWrap.position.set(xOff, 0.006, -0.03);
    fWrap.rotation.x = 0.85;

    const prox = new THREE.Mesh(fingerProxGeo, gloveMat);
    prox.position.set(0, 0.013, 0);
    fWrap.add(prox);

    const tip = new THREE.Mesh(fingerTipGeo, skinMat);
    tip.position.set(0, 0.033, -0.01);
    tip.rotation.x = 0.72;
    fWrap.add(tip);

    handGroup.add(fWrap);
  }

  const thumbProx = new THREE.Mesh(fingerProxGeo, gloveMat);
  thumbProx.position.set(isLeft ? 0.03 : -0.03, 0.012, -0.012);
  thumbProx.rotation.z = isLeft ? -0.55 : 0.55;
  thumbProx.rotation.x = 0.45;
  handGroup.add(thumbProx);

  const thumbTip = new THREE.Mesh(fingerTipGeo, skinMat);
  thumbTip.position.set(isLeft ? 0.042 : -0.042, 0.024, -0.026);
  thumbTip.rotation.z = isLeft ? -0.45 : 0.45;
  thumbTip.rotation.x = 0.65;
  handGroup.add(thumbTip);

  return handGroup;
}

function buildCartridge556(
  brassMat: THREE.MeshStandardMaterial,
  copperMat: THREE.MeshStandardMaterial,
  headstampMat: THREE.MeshStandardMaterial,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const round = new THREE.Group();
  const casePoints = [
    new THREE.Vector2(0.0048, 0),
    new THREE.Vector2(0.0048, 0.034),
    new THREE.Vector2(0.0033, 0.04),
    new THREE.Vector2(0.0033, 0.045),
  ];
  const caseGeo = trackGeo(new THREE.LatheGeometry(casePoints, 12));
  caseGeo.rotateZ(-Math.PI / 2);
  const casing = new THREE.Mesh(caseGeo, brassMat);
  round.add(casing);

  const headGeo = trackGeo(new THREE.CircleGeometry(0.0048, 12));
  headGeo.rotateY(-Math.PI / 2);
  const head = new THREE.Mesh(headGeo, headstampMat);
  head.position.set(-0.0002, 0, 0);
  round.add(head);

  const tipPoints = [
    new THREE.Vector2(0.0032, 0),
    new THREE.Vector2(0.0031, 0.006),
    new THREE.Vector2(0.0014, 0.015),
    new THREE.Vector2(0.0002, 0.019),
  ];
  const tipGeo = trackGeo(new THREE.LatheGeometry(tipPoints, 12));
  tipGeo.rotateZ(-Math.PI / 2);
  const bulletTip = new THREE.Mesh(tipGeo, copperMat);
  bulletTip.position.set(0.0445, 0, 0);
  round.add(bulletTip);

  return round;
}

export function buildWeaponAssembly(
  type: RenderWeaponType,
  skin: WeaponSkin,
  laserMode: LaserColorMode,
  textures: ProceduralTextureSet,
  lod: LodLevel = 'LOD0',
  isSoftwareGl = false,
  m4Bundle?: M4TextureBundle,
  showHandsAlways = false,
): WeaponAssembly {
  const segs = getSegments(lod);
  const root = new THREE.Group();
  root.name = `Weapon_${type}`;

  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const useM4Bundle = type === 'M4' && !!m4Bundle;
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(useM4Bundle ? '#6a7485' : skin.primaryColor),
    map: useM4Bundle ? m4Bundle.swatchMaps.m4MetalColor : null,
    normalMap: useM4Bundle ? m4Bundle.swatchMaps.m4MetalNormal : null,
    normalScale: useM4Bundle ? new THREE.Vector2(0.45, 0.45) : new THREE.Vector2(0.25, 0.25),
    bumpMap: useM4Bundle ? null : textures.metalBump,
    bumpScale: 0.0008,
    metalness: Math.min(0.68, useM4Bundle ? 0.65 : skin.metalness),
    roughness: Math.max(0.38, useM4Bundle ? 0.42 : skin.roughness),
    roughnessMap: textures.metalRoughness,
    envMapIntensity: 0.55,
    anisotropy: isSoftwareGl ? 0 : 0.4,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(useM4Bundle ? '#8e9bab' : skin.secondaryColor),
    map: useM4Bundle ? m4Bundle.swatchMaps.m4MetalColor : null,
    normalMap: useM4Bundle ? m4Bundle.swatchMaps.m4MetalNormal : null,
    metalness: Math.min(0.74, skin.metalness),
    roughness: Math.max(0.32, skin.roughness),
    roughnessMap: textures.metalRoughness,
    envMapIntensity: 0.6,
  });

  const steelBoltMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.78,
    roughness: 0.28,
    roughnessMap: textures.metalRoughness,
    envMapIntensity: 0.65,
  });

  const polymerMat = new THREE.MeshStandardMaterial({
    color: 0x171d26,
    metalness: 0.12,
    roughness: 0.72,
    bumpMap: textures.polymerBump,
    bumpScale: 0.0028,
  });

  const darkRecessMat = new THREE.MeshStandardMaterial({
    color: 0x0b0f16,
    metalness: 0.2,
    roughness: 0.85,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: m4Bundle?.swatchMaps.gloveLeatherColor ?? null,
    normalMap: m4Bundle?.swatchMaps.gloveLeatherNormal ?? null,
    roughness: 0.76,
    metalness: 0.08,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: m4Bundle?.swatchMaps.handSkinColor ?? null,
    normalMap: m4Bundle?.swatchMaps.handSkinNormal ?? null,
    roughness: 0.62,
    metalness: 0.02,
  });

  const armArmorMat = new THREE.MeshStandardMaterial({
    color: 0x3b4e6b,
    metalness: 0.48,
    roughness: 0.36,
    envMapIntensity: 0.6,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: m4Bundle?.swatchMaps.bulletBrassColor ?? null,
    roughness: 0.24,
    metalness: 0.88,
  });

  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: m4Bundle?.swatchMaps.bulletCopperColor ?? null,
    roughness: 0.28,
    metalness: 0.85,
  });

  const headstampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: m4Bundle?.swatchMaps.bulletHeadstampColor ?? null,
    roughness: 0.28,
    metalness: 0.85,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.woodTint ?? '#7C4A2D'),
    map: textures.woodColor,
    bumpMap: textures.woodBump,
    bumpScale: 0.0032,
    metalness: 0.04,
    roughness: 0.46,
  });

  const laserHex = getLaserHexColor(laserMode);
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.accentColor),
    emissive: new THREE.Color(laserHex),
    emissiveIntensity: 2.0,
    metalness: 0.25,
    roughness: 0.16,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: isSoftwareGl ? 0.48 : 0.58,
    clearcoat: 1.0,
  });

  const parts: PartRecord[] = [];
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.name = 'MuzzlePoint';

  let boltPart: THREE.Object3D = new THREE.Group();
  let magazinePart: THREE.Object3D = new THREE.Group();
  let bulletsGroup: THREE.Group | null = null;
  let handsRig: THREE.Group | null = null;
  let leftHand: THREE.Group | null = null;
  let rightHand: THREE.Group | null = null;

  // Shared helpers for crisp hard-surface firearm details
  const addRailNotches = (
    startX: number,
    count: number,
    spacing: number,
    yPos: number,
    explode: [number, number, number],
    width = 0.022,
  ) => {
    const railBase = new THREE.Mesh(
      trackGeo(makeExtrudedRect(count * spacing, 0.005, width * 0.9, 0.001)),
      secondaryMat,
    );
    railBase.position.set(startX + ((count - 1) * spacing) / 2, yPos - 0.0035, 0);
    registerPart(root, railBase, explode, parts);

    const railGeo = trackGeo(new THREE.BoxGeometry(spacing * 0.48, 0.006, width));
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(railGeo, primaryMat);
      m.position.set(startX + i * spacing, yPos + 0.001, 0);
      registerPart(root, m, explode, parts);
    }
  };

  const addTriggerAssembly = (x: number, y: number, explode: [number, number, number]) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x - 0.032, y + 0.015, 0),
      new THREE.Vector3(x - 0.025, y - 0.018, 0),
      new THREE.Vector3(x + 0.022, y - 0.018, 0),
      new THREE.Vector3(x + 0.032, y + 0.015, 0),
    ]);
    const guard = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 12, 0.0034, 8, false)), secondaryMat);
    registerPart(root, guard, explode, parts);

    const trigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x + 0.002, y + 0.012, 0),
      new THREE.Vector3(x - 0.002, y - 0.002, 0),
      new THREE.Vector3(x - 0.009, y - 0.01, 0),
    ]);
    const trigger = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(trigCurve, 8, 0.0025, 6, false)), steelBoltMat);
    registerPart(root, trigger, explode, parts);
  };

  const addMilledMuzzleBrake = (
    x: number,
    y: number,
    explode: [number, number, number],
    heavy = false,
  ) => {
    const radius = heavy ? 0.021 : 0.017;
    const len = heavy ? 0.088 : 0.072;
    const body = new THREE.Mesh(
      trackGeo(makeChamferedTube(len, radius, radius * 0.92, 0.005)),
      primaryMat,
    );
    body.position.set(x + len * 0.5, y, 0);
    registerPart(root, body, explode, parts);

    // 3 Machined port cutouts (dark inner baffles)
    const portGeo = trackGeo(new THREE.BoxGeometry(0.012, radius * 1.15, radius * 1.95));
    for (let i = 0; i < 3; i++) {
      const port = new THREE.Mesh(portGeo, darkRecessMat);
      port.position.set(x + 0.018 + i * (heavy ? 0.022 : 0.018), y, 0);
      registerPart(root, port, explode, parts);
    }

    // Subtle recessed photonic collar ring
    const ringGeo = trackGeo(new THREE.TorusGeometry(radius * 0.85, 0.0024, 8, segs));
    ringGeo.rotateY(Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, accentMat);
    ring.position.set(x + len - 0.006, y, 0);
    registerPart(root, ring, explode, parts);
  };

  const addVentedHandguard = (
    centerX: number,
    y: number,
    length: number,
    halfH: number,
    halfZ: number,
    explode: [number, number, number],
    withForegrip = false,
    woodOverlay = false,
  ) => {
    const shroud = new THREE.Mesh(
      trackGeo(makeChamferedTube(length, halfH, halfZ, 0.008)),
      woodOverlay ? woodMat : primaryMat,
    );
    shroud.position.set(centerX, y, 0);
    registerPart(root, shroud, explode, parts);

    // M-LOK / Cooling vent slots along both sides
    const slotCount = Math.max(3, Math.floor(length / 0.048));
    const slotGeo = trackGeo(new THREE.BoxGeometry(0.026, 0.01, halfZ * 2 + 0.002));
    for (let i = 0; i < slotCount; i++) {
      const sx = centerX - length * 0.38 + i * (length * 0.76 / Math.max(1, slotCount - 1));
      const slot = new THREE.Mesh(slotGeo, darkRecessMat);
      slot.position.set(sx, y + 0.003, 0);
      registerPart(root, slot, explode, parts);
    }

    // Slim recessed side photonic conduit strips (sleek, subtle accent)
    const stripGeo = trackGeo(new THREE.BoxGeometry(length * 0.78, 0.004, halfZ * 2 + 0.0025));
    const strip = new THREE.Mesh(stripGeo, accentMat);
    strip.position.set(centerX, y - halfH * 0.42, 0);
    registerPart(root, strip, [explode[0], explode[1] + 0.02, explode[2] + 0.05], parts);

    // Vertical tactical knurled foregrip (inspired by reference)
    if (withForegrip) {
      const fgX = centerX + length * 0.14;
      const clamp = new THREE.Mesh(
        trackGeo(makeExtrudedRect(0.036, 0.012, 0.028, 0.002)),
        secondaryMat,
      );
      clamp.position.set(fgX, y - halfH - 0.005, 0);
      registerPart(root, clamp, [explode[0], explode[1] - 0.08, 0], parts);

      const fgShaft = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.013, 0.0145, 0.082, segs)),
        polymerMat,
      );
      fgShaft.position.set(fgX, y - halfH - 0.05, 0);
      registerPart(root, fgShaft, [explode[0], explode[1] - 0.1, 0], parts);

      // Ribbed rubber rings on foregrip
      const ribGeo = trackGeo(new THREE.TorusGeometry(0.0145, 0.002, 8, segs));
      ribGeo.rotateX(Math.PI / 2);
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(ribGeo, darkRecessMat);
        rib.position.set(fgX, y - halfH - 0.032 - r * 0.018, 0);
        registerPart(root, rib, [explode[0], explode[1] - 0.1, 0], parts);
      }
    }
  };

  const addMicroReflexOptic = (x: number, y: number, explode: [number, number, number]) => {
    const base = new THREE.Mesh(trackGeo(makeExtrudedRect(0.068, 0.012, 0.03, 0.002)), secondaryMat);
    base.position.set(x, y, 0);
    registerPart(root, base, explode, parts);

    // Sculpted arched optic hood (two vertical walls + top bridge so it's open & see-through!)
    const wallGeo = trackGeo(makeExtrudedRect(0.056, 0.026, 0.004, 0.001));
    [-0.014, 0.014].forEach((zOff) => {
      const w = new THREE.Mesh(wallGeo, primaryMat);
      w.position.set(x, y + 0.018, zOff);
      registerPart(root, w, explode, parts);
    });
    const topBridge = new THREE.Mesh(trackGeo(makeExtrudedRect(0.056, 0.005, 0.032, 0.002)), primaryMat);
    topBridge.position.set(x, y + 0.031, 0);
    registerPart(root, topBridge, explode, parts);

    const lens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.004, 0.022, 0.024)), glassMat);
    lens.position.set(x + 0.018, y + 0.018, 0);
    registerPart(root, lens, explode, parts);

    const dot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0022, 8, 8)), accentMat);
    dot.position.set(x + 0.016, y + 0.018, 0);
    registerPart(root, dot, explode, parts);
  };

  // Boxy Armored EOTech-Style Holographic Sight (matches Light Wars AR M4 optic)
  const addHoloSight = (x: number, y: number, explode: [number, number, number]) => {
    const riser = new THREE.Mesh(trackGeo(makeExtrudedRect(0.095, 0.012, 0.036, 0.002)), secondaryMat);
    riser.position.set(x, y, 0);
    registerPart(root, riser, explode, parts);

    const wallGeo = trackGeo(makeExtrudedRect(0.078, 0.038, 0.005, 0.002));
    [-0.017, 0.017].forEach((zOff) => {
      const side = new THREE.Mesh(wallGeo, primaryMat);
      side.position.set(x, y + 0.024, zOff);
      registerPart(root, side, explode, parts);
    });

    const hoodTop = new THREE.Mesh(trackGeo(makeExtrudedRect(0.078, 0.006, 0.04, 0.002)), primaryMat);
    hoodTop.position.set(x, y + 0.043, 0);
    registerPart(root, hoodTop, explode, parts);

    const glass = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.004, 0.031, 0.029)), glassMat);
    glass.position.set(x + 0.022, y + 0.024, 0);
    registerPart(root, glass, explode, parts);

    const holoRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.0065, 0.001, 8, 16)), accentMat);
    holoRing.rotation.y = Math.PI / 2;
    holoRing.position.set(x + 0.02, y + 0.024, 0);
    registerPart(root, holoRing, explode, parts);

    const holoDot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0018, 8, 8)), accentMat);
    holoDot.position.set(x + 0.02, y + 0.024, 0);
    registerPart(root, holoDot, explode, parts);
  };

  const addMagRibsAndBaseplate = (
    magGroup: THREE.Object3D,
    width: number,
    height: number,
    sweep: number,
    tilt = 0.24,
  ) => {
    const ribGeo = trackGeo(new THREE.BoxGeometry(width + 0.004, 0.006, 0.025));
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(ribGeo, darkRecessMat);
      rib.position.set(sweep * (0.2 + r * 0.25), -height * 0.1 - r * 0.028, 0);
      rib.rotation.z = tilt;
      magGroup.add(rib);
    }
    const basepad = new THREE.Mesh(trackGeo(makeExtrudedRect(width + 0.01, 0.016, 0.026, 0.002)), secondaryMat);
    basepad.position.set(sweep * 0.92, -height * 0.56, 0);
    basepad.rotation.z = tilt;
    magGroup.add(basepad);
  };

  if (type === 'M4') {
    // Sculpted chamfered billet Upper Receiver + Lower Receiver + Flared Magwell
    const upper = new THREE.Mesh(trackGeo(makeChamferedTube(0.24, 0.026, 0.022, 0.006)), primaryMat);
    upper.position.set(-0.02, 0.028, 0);
    registerPart(root, upper, [0, 0.03, 0], parts);

    const lower = new THREE.Mesh(trackGeo(makeChamferedTube(0.20, 0.022, 0.021, 0.005)), secondaryMat);
    lower.position.set(-0.025, -0.014, 0);
    registerPart(root, lower, [0, -0.03, 0], parts);

    // Flared tactical magwell collar
    const magwell = new THREE.Mesh(trackGeo(makeChamferedTube(0.072, 0.018, 0.024, 0.004)), primaryMat);
    magwell.position.set(0.045, -0.036, 0);
    registerPart(root, magwell, [0.02, -0.05, 0], parts);

    // Brass deflector & forward assist detail
    const deflector = new THREE.Mesh(trackGeo(makeExtrudedRect(0.026, 0.02, 0.014, 0.002)), secondaryMat);
    deflector.position.set(-0.05, 0.028, 0.022);
    registerPart(root, deflector, [0, 0.03, 0.05], parts);

    // Charging handle T-latch
    const chHandle = new THREE.Mesh(trackGeo(makeExtrudedRect(0.022, 0.012, 0.038, 0.002)), steelBoltMat);
    chHandle.position.set(-0.142, 0.044, 0);
    registerPart(root, chHandle, [-0.08, 0.04, 0], parts);

    // Recessed dark ejection port + steel bolt carrier
    const portRecess = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.082, 0.02, 0.006)), darkRecessMat);
    portRecess.position.set(0.01, 0.028, 0.02);
    registerPart(root, portRecess, [0, 0.03, 0.04], parts);

    boltPart = new THREE.Mesh(trackGeo(makeExtrudedRect(0.076, 0.016, 0.01, 0.002)), steelBoltMat);
    boltPart.position.set(0.01, 0.028, 0.022);
    registerPart(root, boltPart, [0, 0.03, 0.09], parts);

    // Vented Octagonal M-LOK Handguard + Vertical Tactical Foregrip
    addVentedHandguard(0.245, 0.026, 0.27, 0.026, 0.025, [0.16, 0.03, 0], true, false);
    addRailNotches(-0.11, 15, 0.032, 0.058, [0, 0.1, 0]);
    addTriggerAssembly(-0.025, -0.044, [0, -0.05, 0]);

    // Fluted Steel Barrel + Low-Profile Gas Block + Milled 3-Port Muzzle Brake
    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.0105, 0.012, 0.44, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, secondaryMat);
    barrel.position.set(0.32, 0.028, 0);
    registerPart(root, barrel, [0.24, 0, 0], parts);

    const gasBlock = new THREE.Mesh(trackGeo(makeExtrudedRect(0.026, 0.038, 0.018, 0.002)), primaryMat);
    gasBlock.position.set(0.41, 0.036, 0);
    registerPart(root, gasBlock, [0.28, 0.04, 0], parts);

    addMilledMuzzleBrake(0.515, 0.028, [0.36, 0, 0], false);

    // Buffer Tube + Castle Nut + Tactical Cutout Stock + Rubber Buttpad
    const bufferGeo = trackGeo(new THREE.CylinderGeometry(0.0155, 0.0155, 0.22, segs));
    bufferGeo.rotateZ(Math.PI / 2);
    const buffer = new THREE.Mesh(bufferGeo, secondaryMat);
    buffer.position.set(-0.235, 0.024, 0);
    registerPart(root, buffer, [-0.14, 0, 0], parts);

    const castleNut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.019, 0.019, 0.014, segs)), steelBoltMat);
    castleNut.rotation.z = Math.PI / 2;
    castleNut.position.set(-0.14, 0.024, 0);
    registerPart(root, castleNut, [-0.08, 0, 0], parts);

    const stock = new THREE.Mesh(trackGeo(makeTacticalStockGeo()), polymerMat);
    stock.position.set(-0.27, 0.006, 0);
    registerPart(root, stock, [-0.24, -0.02, 0], parts);

    const buttpad = new THREE.Mesh(trackGeo(makeExtrudedRect(0.014, 0.102, 0.034, 0.003)), darkRecessMat);
    buttpad.position.set(-0.394, -0.035, 0);
    registerPart(root, buttpad, [-0.28, -0.02, 0], parts);

    const grip = new THREE.Mesh(trackGeo(makeErgonomicPistolGripGeo()), polymerMat);
    grip.position.set(-0.085, -0.082, 0);
    registerPart(root, grip, [-0.05, -0.1, 0], parts);

    // Curved Ribbed STANAG 5.56x45mm Magazine + Exposed Brass Cartridges
    magazinePart = new THREE.Group();
    magazinePart.position.set(0.052, -0.095, 0);
    const curvedStanag = new THREE.Mesh(trackGeo(makeCurvedMagGeometry(0.95, 0.195)), secondaryMat);
    magazinePart.add(curvedStanag);
    addMagRibsAndBaseplate(magazinePart, 0.05, 0.195, 0.044, 0.24);
    const magGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.008, 0.026)), accentMat);
    magGlow.position.set(0.036, -0.072, 0);
    magGlow.rotation.z = 0.24;
    magazinePart.add(magGlow);

    bulletsGroup = new THREE.Group();
    bulletsGroup.position.set(-0.024, 0.072, 0);
    bulletsGroup.scale.set(0.82, 0.9, 0.9);
    bulletsGroup.visible = false;
    for (let b = 0; b < 3; b++) {
      const cartridge = buildCartridge556(brassMat, copperMat, headstampMat, trackGeo);
      cartridge.position.set(0.002 * b, -b * 0.006, (b % 2 === 0 ? 1 : -1) * 0.0038);
      bulletsGroup.add(cartridge);
    }
    magazinePart.add(bulletsGroup);
    registerPart(root, magazinePart, [0.02, -0.19, 0], parts);

    // Boxy Armored Holographic Optic + Side PEQ Tactical Laser Module + Flip Front Sight
    addHoloSight(-0.01, 0.066, [0, 0.15, 0]);

    const peqBox = new THREE.Mesh(trackGeo(makeExtrudedRect(0.064, 0.02, 0.022, 0.002)), polymerMat);
    peqBox.position.set(0.32, 0.034, 0.028);
    registerPart(root, peqBox, [0.18, 0.04, 0.06], parts);

    const peqEmitter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.008, 10)), accentMat);
    peqEmitter.rotation.z = Math.PI / 2;
    peqEmitter.position.set(0.354, 0.034, 0.028);
    registerPart(root, peqEmitter, [0.18, 0.04, 0.06], parts);

    // Articulated Tactical Gloved Hands & Armored Combat Sleeves Rig
    handsRig = new THREE.Group();
    handsRig.name = 'M4TacticalHandsRig';
    leftHand = buildTacticalHandMesh(true, gloveMat, skinMat, polymerMat, armArmorMat, trackGeo);
    rightHand = buildTacticalHandMesh(false, gloveMat, skinMat, polymerMat, armArmorMat, trackGeo);
    leftHand.position.set(0.24, -0.024, 0.046);
    leftHand.rotation.set(0.18, 0.34, 0.14);
    rightHand.position.set(-0.095, -0.084, 0.024);
    rightHand.rotation.set(0.04, 0.08, -0.22);
    handsRig.add(leftHand);
    handsRig.add(rightHand);
    handsRig.visible = showHandsAlways;
    root.add(handsRig);

    muzzlePoint.position.set(0.59, 0.028, 0);
    root.add(muzzlePoint);
  } else if (type === 'AK47') {
    // Modernized Saiga-12 / Tactical AK Custom Silhouette matching reference image
    const receiver = new THREE.Mesh(trackGeo(makeChamferedTube(0.275, 0.028, 0.022, 0.006)), primaryMat);
    receiver.position.set(-0.02, 0.016, 0);
    registerPart(root, receiver, [0, 0.02, 0], parts);

    // Stepped Ribbed Dust Cover + Top Optic Rail
    const dustCover = new THREE.Mesh(trackGeo(makeChamferedTube(0.235, 0.014, 0.019, 0.006)), secondaryMat);
    dustCover.position.set(-0.02, 0.048, 0);
    registerPart(root, dustCover, [0, 0.11, 0], parts);

    addRailNotches(-0.11, 7, 0.028, 0.064, [0, 0.14, 0], 0.018);
    addMicroReflexOptic(-0.03, 0.072, [0, 0.17, 0]);

    // Vented Octagonal Tactical AK Handguard + Vertical Foregrip
    addVentedHandguard(0.235, 0.022, 0.24, 0.026, 0.025, [0.15, 0.02, 0], true, skin.id === 'ak_heritage_walnut');
    addRailNotches(0.13, 6, 0.032, 0.052, [0.15, 0.09, 0], 0.02);

    // Exposed Gas Piston Tube & Heavy Barrel
    const gasTubeGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.22, segs));
    gasTubeGeo.rotateZ(Math.PI / 2);
    const gasTube = new THREE.Mesh(gasTubeGeo, secondaryMat);
    gasTube.position.set(0.23, 0.048, 0);
    registerPart(root, gasTube, [0.15, 0.07, 0], parts);

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.0125, 0.0135, 0.45, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, secondaryMat);
    barrel.position.set(0.365, 0.022, 0);
    registerPart(root, barrel, [0.26, 0, 0], parts);

    // Heavy 3-Port Tactical Muzzle Brake (signature Saiga/AK custom silhouette)
    addMilledMuzzleBrake(0.55, 0.022, [0.38, 0, 0], true);

    // Tubular Triangular Skeleton Folding Stock + Hinge Block + Rubber Buttpad
    const hinge = new THREE.Mesh(trackGeo(makeExtrudedRect(0.026, 0.052, 0.034, 0.003)), secondaryMat);
    hinge.position.set(-0.165, 0.012, 0);
    registerPart(root, hinge, [-0.14, 0, 0], parts);

    const skeletonStock = new THREE.Mesh(trackGeo(makeSkeletonFoldingStockGeo()), primaryMat);
    skeletonStock.position.set(-0.265, 0.006, 0);
    registerPart(root, skeletonStock, [-0.22, -0.02, 0], parts);

    const rubberPad = new THREE.Mesh(trackGeo(makeExtrudedRect(0.016, 0.114, 0.032, 0.003)), darkRecessMat);
    rubberPad.position.set(-0.402, -0.027, 0);
    registerPart(root, rubberPad, [-0.26, -0.02, 0], parts);

    // Ergonomic Contoured Grip & Trigger
    const grip = new THREE.Mesh(trackGeo(makeErgonomicPistolGripGeo()), polymerMat);
    grip.position.set(-0.088, -0.078, 0);
    registerPart(root, grip, [-0.04, -0.09, 0], parts);
    addTriggerAssembly(-0.02, -0.034, [0, -0.05, 0]);

    // Deep Curved Ribbed Tactical AK Magazine + Bumper Pad
    magazinePart = new THREE.Group();
    magazinePart.position.set(0.068, -0.098, 0);
    const curvedMag = new THREE.Mesh(trackGeo(makeCurvedMagGeometry(1.35, 0.22)), polymerMat);
    magazinePart.add(curvedMag);
    addMagRibsAndBaseplate(magazinePart, 0.052, 0.22, 0.062, 0.3);
    const akCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.042, 0.026)), accentMat);
    akCore.position.set(0.024, -0.02, 0);
    akCore.rotation.z = 0.28;
    magazinePart.add(akCore);
    registerPart(root, magazinePart, [0.05, -0.19, 0], parts);

    // Steel Hooked Charging Handle + Fluted Bolt Carrier
    boltPart = new THREE.Group();
    boltPart.position.set(0.03, 0.032, 0.024);
    const akBoltBody = new THREE.Mesh(trackGeo(makeExtrudedRect(0.072, 0.015, 0.012, 0.002)), steelBoltMat);
    boltPart.add(akBoltBody);
    const akHandle = new THREE.Mesh(trackGeo(makeExtrudedRect(0.014, 0.009, 0.022, 0.002)), steelBoltMat);
    akHandle.position.set(-0.024, -0.004, 0.012);
    boltPart.add(akHandle);
    registerPart(root, boltPart, [0, 0.03, 0.09], parts);

    muzzlePoint.position.set(0.64, 0.022, 0);
    root.add(muzzlePoint);
  } else if (type === 'Sniper') {
    // Precision Monolithic Chassis + Fluted Long-Range Barrel
    const chassis = new THREE.Mesh(trackGeo(makeChamferedTube(0.36, 0.03, 0.024, 0.006)), primaryMat);
    chassis.position.set(-0.02, 0.016, 0);
    registerPart(root, chassis, [0, 0.02, 0], parts);

    // Octagonal Vented Precision Forend
    addVentedHandguard(0.31, 0.022, 0.3, 0.024, 0.022, [0.18, 0.02, 0], false, false);
    addRailNotches(-0.12, 16, 0.032, 0.052, [0, 0.1, 0]);

    // Folded Tactical Bipod Legs under Forend
    [-0.022, 0.022].forEach((bz) => {
      const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0065, 0.0065, 0.15, 10)), secondaryMat);
      leg.rotation.z = Math.PI / 2;
      leg.position.set(0.36, -0.014, bz);
      registerPart(root, leg, [0.22, -0.08, bz * 2], parts);
    });

    // Heavy Free-Floating Precision Barrel + Dual-Chamber Tank Muzzle Brake
    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.0155, 0.68, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, secondaryMat);
    barrel.position.set(0.5, 0.032, 0);
    registerPart(root, barrel, [0.32, 0, 0], parts);

    addMilledMuzzleBrake(0.81, 0.032, [0.44, 0, 0], true);

    // Twin Heavy Scope Rings + Variable Precision Scope with Turrets & Sunshade
    const ringGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.018, segs));
    ringGeo.rotateZ(Math.PI / 2);
    [-0.06, 0.065].forEach((rx) => {
      const mount = new THREE.Mesh(ringGeo, secondaryMat);
      mount.position.set(rx, 0.07, 0);
      registerPart(root, mount, [0, 0.14, 0], parts);
    });

    const scopePoints = [
      new THREE.Vector2(0.021, 0),
      new THREE.Vector2(0.021, 0.062),
      new THREE.Vector2(0.0155, 0.084),
      new THREE.Vector2(0.0155, 0.19),
      new THREE.Vector2(0.027, 0.225),
      new THREE.Vector2(0.027, 0.31),
    ];
    const scopeGeo = trackGeo(new THREE.LatheGeometry(scopePoints, segs));
    scopeGeo.rotateZ(-Math.PI / 2);
    const scope = new THREE.Mesh(scopeGeo, primaryMat);
    scope.position.set(-0.115, 0.09, 0);
    registerPart(root, scope, [0, 0.16, 0], parts);

    // Scope Elevation & Windage Turret Knobs
    const elevTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 12)), steelBoltMat);
    elevTurret.position.set(0.02, 0.11, 0);
    registerPart(root, elevTurret, [0, 0.18, 0], parts);

    const windTurret = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.02, 12)), steelBoltMat);
    windTurret.rotation.x = Math.PI / 2;
    windTurret.position.set(0.02, 0.09, 0.02);
    registerPart(root, windTurret, [0, 0.16, 0.05], parts);

    const lensGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.008, segs));
    lensGeo.rotateZ(Math.PI / 2);
    const frontLens = new THREE.Mesh(lensGeo, glassMat);
    frontLens.position.set(0.195, 0.09, 0);
    registerPart(root, frontLens, [0, 0.16, 0], parts);

    const scopeRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.026, 0.003, 10, segs)), accentMat);
    scopeRing.rotation.y = Math.PI / 2;
    scopeRing.position.set(0.18, 0.09, 0);
    registerPart(root, scopeRing, [0, 0.16, 0], parts);

    // Adjustable Precision Stock + Cheek Riser + Rubber Buttpad
    const stock = new THREE.Mesh(trackGeo(makeTacticalStockGeo()), polymerMat);
    stock.scale.set(1.36, 1.06, 1.05);
    stock.position.set(-0.305, 0.004, 0);
    registerPart(root, stock, [-0.25, -0.02, 0], parts);

    const cheekRiser = new THREE.Mesh(trackGeo(makeExtrudedRect(0.11, 0.016, 0.036, 0.004)), darkRecessMat);
    cheekRiser.position.set(-0.32, 0.048, 0);
    registerPart(root, cheekRiser, [-0.25, 0.06, 0], parts);

    const grip = new THREE.Mesh(trackGeo(makeErgonomicPistolGripGeo()), polymerMat);
    grip.position.set(-0.11, -0.076, 0);
    registerPart(root, grip, [-0.05, -0.09, 0], parts);
    addTriggerAssembly(-0.04, -0.038, [0, -0.05, 0]);

    magazinePart = new THREE.Group();
    magazinePart.position.set(0.07, -0.056, 0);
    const sMag = new THREE.Mesh(trackGeo(makeExtrudedRect(0.074, 0.086, 0.026, 0.003)), secondaryMat);
    magazinePart.add(sMag);
    const sMagPad = new THREE.Mesh(trackGeo(makeExtrudedRect(0.08, 0.014, 0.028, 0.002)), darkRecessMat);
    sMagPad.position.set(0, -0.044, 0);
    magazinePart.add(sMagPad);
    const sMagCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.058, 0.008, 0.028)), accentMat);
    sMagCore.position.set(0, -0.02, 0);
    magazinePart.add(sMagCore);
    registerPart(root, magazinePart, [0.02, -0.16, 0], parts);

    boltPart = new THREE.Group();
    boltPart.position.set(-0.04, 0.03, 0.026);
    const sBolt = new THREE.Mesh(trackGeo(makeExtrudedRect(0.085, 0.015, 0.012, 0.002)), steelBoltMat);
    boltPart.add(sBolt);
    const sKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 12, 12)), steelBoltMat);
    sKnob.position.set(-0.032, -0.01, 0.018);
    boltPart.add(sKnob);
    registerPart(root, boltPart, [0, 0.03, 0.09], parts);

    muzzlePoint.position.set(0.91, 0.032, 0);
    root.add(muzzlePoint);
  } else if (type === 'KAR98') {
    // Classic Heritage Marksman Rifle: Monte-Carlo Walnut Stock + Steel Action + Vintage Optic
    const walnutStock = new THREE.Mesh(trackGeo(makeKar98StockGeo()), woodMat);
    registerPart(root, walnutStock, [-0.08, -0.06, 0], parts);

    // Upper handguard wood insert
    const upperWood = new THREE.Mesh(trackGeo(makeExtrudedRect(0.28, 0.016, 0.026, 0.005)), woodMat);
    upperWood.position.set(0.22, 0.038, 0);
    registerPart(root, upperWood, [0.12, 0.05, 0], parts);

    // Curved Steel Buttplate + Twin Barrel Bands
    const buttPlate = new THREE.Mesh(trackGeo(makeExtrudedRect(0.012, 0.086, 0.038, 0.002)), secondaryMat);
    buttPlate.position.set(-0.465, -0.016, 0);
    registerPart(root, buttPlate, [-0.24, -0.06, 0], parts);

    [0.14, 0.34].forEach((bx) => {
      const band = new THREE.Mesh(trackGeo(makeExtrudedRect(0.016, 0.044, 0.04, 0.002)), steelBoltMat);
      band.position.set(bx, 0.012, 0);
      registerPart(root, band, [bx * 0.6, 0.03, 0], parts);
    });

    // Blued Steel Mauser Receiver & Stepped Barrel
    const recGeo = trackGeo(new THREE.CylinderGeometry(0.0195, 0.0195, 0.24, segs));
    recGeo.rotateZ(Math.PI / 2);
    const rec = new THREE.Mesh(recGeo, primaryMat);
    rec.position.set(-0.02, 0.034, 0);
    registerPart(root, rec, [0, 0.06, 0], parts);

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.013, 0.56, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, secondaryMat);
    barrel.position.set(0.38, 0.034, 0);
    registerPart(root, barrel, [0.24, 0.04, 0], parts);

    // Hooded Front Sight + Photon Conversion Emitter Fin Collar
    const hoodSight = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.011, 0.002, 8, 16)), secondaryMat);
    hoodSight.rotation.y = Math.PI / 2;
    hoodSight.position.set(0.61, 0.052, 0);
    registerPart(root, hoodSight, [0.36, 0.06, 0], parts);

    const coilCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.088, segs)), accentMat);
    coilCore.rotation.z = Math.PI / 2;
    coilCore.position.set(0.54, 0.034, 0);
    registerPart(root, coilCore, [0.34, 0.04, 0], parts);

    [0.505, 0.54, 0.575].forEach((cx) => {
      const fin = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.017, 0.003, 10, segs)), primaryMat);
      fin.rotation.y = Math.PI / 2;
      fin.position.set(cx, 0.034, 0);
      registerPart(root, fin, [0.34, 0.04, 0], parts);
    });

    // Vintage Slim Rifle Scope + Twin Bridge Mounts
    [-0.04, 0.08].forEach((mx) => {
      const mount = new THREE.Mesh(trackGeo(makeExtrudedRect(0.016, 0.034, 0.022, 0.002)), secondaryMat);
      mount.position.set(mx, 0.058, 0);
      registerPart(root, mount, [0, 0.12, 0], parts);
    });

    const vScopeGeo = trackGeo(new THREE.CylinderGeometry(0.0175, 0.015, 0.24, segs));
    vScopeGeo.rotateZ(Math.PI / 2);
    const vScope = new THREE.Mesh(vScopeGeo, primaryMat);
    vScope.position.set(0.02, 0.078, 0);
    registerPart(root, vScope, [0, 0.15, 0], parts);

    const vLens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.008, segs)), glassMat);
    vLens.rotation.z = Math.PI / 2;
    vLens.position.set(0.14, 0.078, 0);
    registerPart(root, vLens, [0, 0.15, 0], parts);

    addTriggerAssembly(-0.1, -0.025, [-0.04, -0.06, 0]);

    magazinePart = new THREE.Group();
    magazinePart.position.set(0.03, -0.028, 0);
    const kMag = new THREE.Mesh(trackGeo(makeExtrudedRect(0.064, 0.048, 0.024, 0.003)), secondaryMat);
    magazinePart.add(kMag);
    const kGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.008, 0.026)), accentMat);
    kGlow.position.set(0, -0.014, 0);
    magazinePart.add(kGlow);
    registerPart(root, magazinePart, [0.02, -0.14, 0], parts);

    boltPart = new THREE.Group();
    boltPart.position.set(-0.04, 0.036, 0.024);
    const boltBody = new THREE.Mesh(trackGeo(makeExtrudedRect(0.058, 0.014, 0.012, 0.002)), steelBoltMat);
    boltPart.add(boltBody);
    const boltStem = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0045, 0.0045, 0.04, 12)), steelBoltMat);
    boltStem.rotation.x = Math.PI / 2;
    boltStem.position.set(-0.015, -0.004, 0.016);
    boltPart.add(boltStem);
    const boltKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 14, 14)), steelBoltMat);
    boltKnob.position.set(-0.015, -0.014, 0.034);
    boltPart.add(boltKnob);
    registerPart(root, boltPart, [-0.04, 0.04, 0.1], parts);

    muzzlePoint.position.set(0.67, 0.034, 0);
    root.add(muzzlePoint);
  } else if (type === 'UZI') {
    // Sleek Tactical UZI / Modern Micro-PDW
    const receiver = new THREE.Mesh(trackGeo(makeChamferedTube(0.245, 0.032, 0.022, 0.007)), primaryMat);
    receiver.position.set(0.01, 0.024, 0);
    registerPart(root, receiver, [0, 0.02, 0], parts);

    // Top Ribbed Dust Cover + Micro Reflex Sight
    addRailNotches(-0.06, 6, 0.024, 0.058, [0, 0.11, 0], 0.018);
    addMicroReflexOptic(-0.01, 0.065, [0, 0.14, 0]);

    // Vented Barrel Shroud + Ported Compact Compensator
    addVentedHandguard(0.165, 0.024, 0.12, 0.024, 0.021, [0.14, 0.02, 0], false, false);

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.16, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, secondaryMat);
    barrel.position.set(0.25, 0.026, 0);
    registerPart(root, barrel, [0.22, 0, 0], parts);

    addMilledMuzzleBrake(0.28, 0.026, [0.28, 0, 0], false);

    // Ergonomic UZI Magwell Grip + Trigger Guard
    const grip = new THREE.Mesh(trackGeo(makeErgonomicPistolGripGeo(0.046, 0.118, 0.032)), polymerMat);
    grip.position.set(-0.01, -0.064, 0);
    registerPart(root, grip, [0, -0.08, 0], parts);
    addTriggerAssembly(0.036, -0.03, [0.02, -0.05, 0]);

    // Extended Stick Magazine with Ribbed Bumper
    magazinePart = new THREE.Group();
    magazinePart.position.set(-0.015, -0.155, 0);
    const uziMag = new THREE.Mesh(trackGeo(makeExtrudedRect(0.036, 0.15, 0.024, 0.002)), secondaryMat);
    uziMag.rotation.z = 0.08;
    magazinePart.add(uziMag);
    addMagRibsAndBaseplate(magazinePart, 0.036, 0.15, 0.01, 0.08);
    const uziGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.009, 0.026)), accentMat);
    uziGlow.position.set(0.004, -0.048, 0);
    uziGlow.rotation.z = 0.08;
    magazinePart.add(uziGlow);
    registerPart(root, magazinePart, [0, -0.19, 0], parts);

    // Side-Folding Skeleton Wire Stock + Buttplate
    const stockStrutTop = new THREE.Mesh(trackGeo(makeExtrudedRect(0.2, 0.01, 0.02, 0.002)), secondaryMat);
    stockStrutTop.position.set(-0.2, 0.032, 0);
    registerPart(root, stockStrutTop, [-0.18, 0.01, 0], parts);

    const stockStrutBot = new THREE.Mesh(trackGeo(makeExtrudedRect(0.2, 0.009, 0.02, 0.002)), secondaryMat);
    stockStrutBot.position.set(-0.2, 0.002, 0);
    stockStrutBot.rotation.z = 0.08;
    registerPart(root, stockStrutBot, [-0.18, -0.01, 0], parts);

    const uziButt = new THREE.Mesh(trackGeo(makeExtrudedRect(0.014, 0.082, 0.03, 0.003)), darkRecessMat);
    uziButt.position.set(-0.305, 0.004, 0);
    registerPart(root, uziButt, [-0.22, 0, 0], parts);

    // Top Cocking Knob Bolt
    boltPart = new THREE.Mesh(trackGeo(makeExtrudedRect(0.04, 0.016, 0.016, 0.003)), steelBoltMat);
    boltPart.position.set(0.055, 0.062, 0);
    registerPart(root, boltPart, [0, 0.11, 0], parts);

    muzzlePoint.position.set(0.355, 0.026, 0);
    root.add(muzzlePoint);
  } else {
    // Sleek Tactical PX-9 Sidearm with Reciprocating Slide & Micro-Reflex Optic (matches AR Battle video)
    const lowerFrame = new THREE.Mesh(trackGeo(makeChamferedTube(0.205, 0.016, 0.015, 0.004)), polymerMat);
    lowerFrame.position.set(0.02, 0.008, 0);
    registerPart(root, lowerFrame, [0, -0.02, 0], parts);

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.19, segs));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, steelBoltMat);
    barrel.position.set(0.045, 0.028, 0);
    registerPart(root, barrel, [0.1, 0.02, 0], parts);

    // Reciprocating Slide + Slide-Mounted Red-Dot Reflex Sight
    boltPart = new THREE.Group();
    boltPart.position.set(0.025, 0.032, 0);
    const slide = new THREE.Mesh(trackGeo(makeChamferedTube(0.215, 0.018, 0.0155, 0.0045)), primaryMat);
    boltPart.add(slide);

    const opticBase = new THREE.Mesh(trackGeo(makeExtrudedRect(0.048, 0.008, 0.024, 0.0015)), secondaryMat);
    opticBase.position.set(-0.042, 0.02, 0);
    boltPart.add(opticBase);
    [-0.011, 0.011].forEach((zOff) => {
      const w = new THREE.Mesh(trackGeo(makeExtrudedRect(0.042, 0.02, 0.0035, 0.001)), primaryMat);
      w.position.set(-0.042, 0.032, zOff);
      boltPart.add(w);
    });
    const topHood = new THREE.Mesh(trackGeo(makeExtrudedRect(0.042, 0.004, 0.026, 0.0015)), primaryMat);
    topHood.position.set(-0.042, 0.042, 0);
    boltPart.add(topHood);
    const lens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.003, 0.016, 0.02)), glassMat);
    lens.position.set(-0.028, 0.032, 0);
    boltPart.add(lens);
    const dot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.0018, 8, 8)), accentMat);
    dot.position.set(-0.03, 0.032, 0);
    boltPart.add(dot);
    registerPart(root, boltPart, [0, 0.08, 0], parts);

    const grip = new THREE.Mesh(trackGeo(makeErgonomicPistolGripGeo(0.042, 0.118, 0.028)), polymerMat);
    grip.position.set(-0.052, -0.056, 0);
    registerPart(root, grip, [-0.04, -0.08, 0], parts);
    addTriggerAssembly(0.006, -0.014, [0, -0.04, 0]);

    magazinePart = new THREE.Group();
    magazinePart.position.set(-0.058, -0.072, 0);
    const pMag = new THREE.Mesh(trackGeo(makeExtrudedRect(0.032, 0.11, 0.022, 0.002)), secondaryMat);
    pMag.rotation.z = 0.22;
    magazinePart.add(pMag);
    const pad = new THREE.Mesh(trackGeo(makeExtrudedRect(0.038, 0.014, 0.026, 0.002)), darkRecessMat);
    pad.position.set(0.012, -0.055, 0);
    pad.rotation.z = 0.22;
    magazinePart.add(pad);
    registerPart(root, magazinePart, [-0.04, -0.15, 0], parts);

    handsRig = new THREE.Group();
    handsRig.name = 'PistolTacticalHandsRig';
    leftHand = buildTacticalHandMesh(true, gloveMat, skinMat, polymerMat, armArmorMat, trackGeo);
    rightHand = buildTacticalHandMesh(false, gloveMat, skinMat, polymerMat, armArmorMat, trackGeo);
    leftHand.position.set(-0.045, -0.055, 0.028);
    leftHand.rotation.set(0.18, 0.24, 0.12);
    rightHand.position.set(-0.068, -0.065, -0.012);
    rightHand.rotation.set(0.06, -0.1, -0.18);
    handsRig.add(leftHand);
    handsRig.add(rightHand);
    handsRig.visible = showHandsAlways;
    root.add(handsRig);

    muzzlePoint.position.set(0.145, 0.028, 0);
    root.add(muzzlePoint);
  }

  const tmpPos = new THREE.Vector3();
  let boltKickVal = 0;
  let reloadProgVal = 0;
  const boltBase = boltPart.position.clone();
  const magBase = magazinePart.position.clone();

  return {
    root,
    muzzlePoint,
    boltPart,
    magazinePart,
    accentMaterials: [accentMat],
    primaryMaterials: [primaryMat],
    secondaryMaterials: [secondaryMat],
    woodMaterials: [woodMat],
    applyExplode: (factor: number) => {
      for (const p of parts) {
        tmpPos.copy(p.basePos).addScaledVector(p.explodeOffset, factor);
        p.obj.position.copy(tmpPos);
      }
    },
    applySkin: (nextSkin: WeaponSkin, nextLaser: LaserColorMode) => {
      if (!useM4Bundle) {
        primaryMat.color.set(nextSkin.primaryColor);
        secondaryMat.color.set(nextSkin.secondaryColor);
      } else {
        primaryMat.color.set(nextSkin.id === 'm4_noor_cobalt' ? '#c6d1e0' : nextSkin.primaryColor);
        secondaryMat.color.set(nextSkin.id === 'm4_noor_cobalt' ? '#8e9bab' : nextSkin.secondaryColor);
      }
      primaryMat.metalness = Math.min(0.68, nextSkin.metalness);
      primaryMat.roughness = Math.max(0.38, nextSkin.roughness);
      accentMat.color.set(nextSkin.accentColor);
      accentMat.emissive.setHex(getLaserHexColor(nextLaser));
      if (nextSkin.woodTint) {
        woodMat.color.set(nextSkin.woodTint);
      }
    },
    setHeatGlow: (heatNormalized: number) => {
      accentMat.emissiveIntensity = 1.8 + heatNormalized * 3.5;
    },
    setReloadProgress: (progress: number) => {
      reloadProgVal = progress;
      if (type === 'M4') {
        const choreo = computeReloadChoreography(progress);
        if (!choreo.active) {
          root.rotation.z = 0;
          root.rotation.x = 0;
          magazinePart.position.copy(magBase);
          magazinePart.rotation.z = 0;
          boltPart.position.copy(boltBase);
          if (bulletsGroup) {
            bulletsGroup.visible = false;
            bulletsGroup.position.y = 0.072;
          }
          if (handsRig && leftHand && rightHand) {
            handsRig.visible = showHandsAlways;
            leftHand.position.set(...choreo.leftHandPos);
            leftHand.rotation.set(...choreo.leftHandRot);
            rightHand.position.set(...choreo.rightHandPos);
            rightHand.rotation.set(...choreo.rightHandRot);
          }
        } else {
          root.rotation.z = choreo.weaponTiltZ;
          root.rotation.x = choreo.weaponRollX;
          magazinePart.position.set(
            magBase.x + choreo.magSlideX,
            magBase.y + choreo.magDropY,
            magBase.z,
          );
          magazinePart.rotation.z = choreo.magTiltZ;
          boltPart.position.set(
            boltBase.x - choreo.boltPull * 0.056,
            boltBase.y,
            boltBase.z,
          );
          if (bulletsGroup) {
            bulletsGroup.visible = choreo.roundsExposed > 0.08;
            bulletsGroup.position.y = 0.068 + choreo.roundsExposed * 0.022;
          }
          if (handsRig && leftHand && rightHand) {
            handsRig.visible = true;
            leftHand.position.set(...choreo.leftHandPos);
            leftHand.rotation.set(...choreo.leftHandRot);
            rightHand.position.set(...choreo.rightHandPos);
            rightHand.rotation.set(...choreo.rightHandRot);
          }
        }
        return;
      }

      if (progress <= 0 || progress >= 1) {
        magazinePart.position.copy(magBase);
        magazinePart.rotation.z = 0;
      } else {
        const drop = Math.sin(progress * Math.PI);
        magazinePart.position.set(magBase.x, magBase.y - drop * 0.16, magBase.z);
        magazinePart.rotation.z = drop * 0.22;
      }
    },
    setBoltKick: (kick: number) => {
      boltKickVal = kick;
      if (reloadProgVal <= 0 || reloadProgVal >= 1) {
        boltPart.position.set(boltBase.x - boltKickVal * 0.048, boltBase.y, boltBase.z);
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      primaryMat.dispose();
      secondaryMat.dispose();
      steelBoltMat.dispose();
      polymerMat.dispose();
      darkRecessMat.dispose();
      gloveMat.dispose();
      skinMat.dispose();
      armArmorMat.dispose();
      brassMat.dispose();
      copperMat.dispose();
      headstampMat.dispose();
      woodMat.dispose();
      accentMat.dispose();
      glassMat.dispose();
    },
  };
}
