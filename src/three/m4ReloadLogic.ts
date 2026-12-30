export type M4MeshCategory = 'glove' | 'hand' | 'bullet' | 'm4' | 'unknown';

export type ReloadPhase = 'idle' | 'detach' | 'swap' | 'insert' | 'chamber';

export interface ReloadChoreographyState {
  active: boolean;
  phase: ReloadPhase;
  weaponTiltZ: number;
  weaponRollX: number;
  magDropY: number;
  magSlideX: number;
  magTiltZ: number;
  roundsExposed: number;
  boltPull: number;
  handRigOpacity: number;
  leftHandPos: [number, number, number];
  leftHandRot: [number, number, number];
  rightHandPos: [number, number, number];
  rightHandRot: [number, number, number];
}

export function classifyM4FbxMeshName(meshName: string, materialName = ''): M4MeshCategory {
  const combined = `${meshName} ${materialName}`.toLowerCase().replace(/[_-]+/g, ' ');

  if (/\b(glove|gloves|knuckle|gauntlet)\b|glove/.test(combined)) {
    return 'glove';
  }
  if (/\b(hand|hands|arm|forearm|wrist|finger|skin|palm)\b/.test(combined)) {
    return 'hand';
  }
  if (/\b(bullet\d*|bullets|ammo|cartridge|round|rounds|casing|shell)\b|5[\s.]?56|556/.test(combined)) {
    return 'bullet';
  }
  if (
    /\b(m4|rifle|receiver|upper|lower|barrel|handguard|rail|picatinny|stock|buttstock|mag|magazine|grip|optic|sight|trigger|bolt|charging|flash|muzzle|suppressor)\b/.test(
      combined,
    )
  ) {
    return 'm4';
  }
  return 'unknown';
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpTuple(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

const HANDGUARD_POS: [number, number, number] = [0.22, -0.012, 0.036];
const HANDGUARD_ROT: [number, number, number] = [0.15, 0.18, 0.08];

const MAGWELL_POS: [number, number, number] = [0.056, -0.105, 0.032];
const MAGWELL_ROT: [number, number, number] = [0.18, 0.48, -0.12];

const MAG_EJECT_POS: [number, number, number] = [0.035, -0.235, 0.055];
const MAG_EJECT_ROT: [number, number, number] = [0.25, 0.58, -0.28];

const CHARGING_POS: [number, number, number] = [-0.068, 0.052, 0.045];
const CHARGING_ROT: [number, number, number] = [-0.1, 0.38, 0.25];

const RIGHT_GRIP_POS: [number, number, number] = [-0.095, -0.084, 0.024];
const RIGHT_GRIP_ROT: [number, number, number] = [0.04, 0.08, -0.22];

export function computeReloadChoreography(rawProgress: number): ReloadChoreographyState {
  const p = clamp01(rawProgress);

  if (p <= 0 || p >= 1) {
    return {
      active: false,
      phase: 'idle',
      weaponTiltZ: 0,
      weaponRollX: 0,
      magDropY: 0,
      magSlideX: 0,
      magTiltZ: 0,
      roundsExposed: 0,
      boltPull: 0,
      handRigOpacity: 0,
      leftHandPos: [...HANDGUARD_POS],
      leftHandRot: [...HANDGUARD_ROT],
      rightHandPos: [...RIGHT_GRIP_POS],
      rightHandRot: [...RIGHT_GRIP_ROT],
    };
  }

  let phase: ReloadPhase = 'detach';
  if (p >= 0.25 && p < 0.58) phase = 'swap';
  else if (p >= 0.58 && p < 0.8) phase = 'insert';
  else if (p >= 0.8) phase = 'chamber';

  // Entry/exit hand fade for Armory showcase
  const entry = smoothstep(0.0, 0.12, p);
  const exit = 1 - smoothstep(0.9, 1.0, p);
  const handRigOpacity = Math.min(entry, exit);

  // Rifle cants smoothly toward operator view so magazine & 5.56x45mm rounds are clearly visible
  const tiltEnvelope = Math.sin(p * Math.PI);
  const weaponTiltZ = tiltEnvelope * 0.22;
  const weaponRollX = Math.sin(clamp01((p - 0.06) / 0.84) * Math.PI) * 0.38;

  // Magazine extraction & re-insertion curve
  let magDropY = 0;
  let magSlideX = 0;
  let magTiltZ = 0;
  let roundsExposed = 0;

  if (p >= 0.18 && p < 0.42) {
    const t = smoothstep(0.18, 0.42, p);
    magDropY = lerp(0, -0.155, t);
    magSlideX = lerp(0, -0.022, t);
    magTiltZ = lerp(0, -0.32, t);
    roundsExposed = smoothstep(0.22, 0.34, p);
  } else if (p >= 0.42 && p < 0.58) {
    const t = smoothstep(0.42, 0.58, p);
    magDropY = lerp(-0.155, -0.14, t);
    magSlideX = lerp(-0.022, 0.012, t);
    magTiltZ = lerp(-0.32, -0.22, t);
    roundsExposed = 1;
  } else if (p >= 0.58 && p < 0.78) {
    const t = smoothstep(0.58, 0.78, p);
    magDropY = lerp(-0.14, 0, t);
    magSlideX = lerp(0.012, 0, t);
    magTiltZ = lerp(-0.22, 0, t);
    roundsExposed = 1 - smoothstep(0.66, 0.76, p);
  }

  // Charging handle / bolt pull during chambering phase
  let boltPull = 0;
  if (p >= 0.8 && p <= 0.94) {
    boltPull = Math.sin(((p - 0.8) / 0.14) * Math.PI);
  }

  // Left gloved hand choreography across the 4 phases
  let leftHandPos: [number, number, number] = [...HANDGUARD_POS];
  let leftHandRot: [number, number, number] = [...HANDGUARD_ROT];

  if (p < 0.18) {
    const t = smoothstep(0.0, 0.18, p);
    leftHandPos = lerpTuple(HANDGUARD_POS, MAGWELL_POS, t);
    leftHandRot = lerpTuple(HANDGUARD_ROT, MAGWELL_ROT, t);
  } else if (p < 0.42) {
    const t = smoothstep(0.18, 0.42, p);
    leftHandPos = lerpTuple(MAGWELL_POS, MAG_EJECT_POS, t);
    leftHandRot = lerpTuple(MAGWELL_ROT, MAG_EJECT_ROT, t);
  } else if (p < 0.58) {
    const t = smoothstep(0.42, 0.58, p);
    leftHandPos = lerpTuple(MAG_EJECT_POS, [0.035, -0.22, 0.04], t);
    leftHandRot = lerpTuple(MAG_EJECT_ROT, MAGWELL_ROT, t);
  } else if (p < 0.78) {
    const t = smoothstep(0.58, 0.78, p);
    leftHandPos = lerpTuple([0.035, -0.22, 0.04], MAGWELL_POS, t);
    leftHandRot = [...MAGWELL_ROT];
  } else if (p < 0.88) {
    const t = smoothstep(0.78, 0.88, p);
    leftHandPos = lerpTuple(MAGWELL_POS, CHARGING_POS, t);
    leftHandRot = lerpTuple(MAGWELL_ROT, CHARGING_ROT, t);
  } else {
    const t = smoothstep(0.88, 1.0, p);
    leftHandPos = lerpTuple(CHARGING_POS, HANDGUARD_POS, t);
    leftHandRot = lerpTuple(CHARGING_ROT, HANDGUARD_ROT, t);
  }

  return {
    active: true,
    phase,
    weaponTiltZ,
    weaponRollX,
    magDropY,
    magSlideX,
    magTiltZ,
    roundsExposed,
    boltPull,
    handRigOpacity,
    leftHandPos,
    leftHandRot,
    rightHandPos: [
      RIGHT_GRIP_POS[0],
      RIGHT_GRIP_POS[1] + Math.sin(p * Math.PI) * 0.008,
      RIGHT_GRIP_POS[2],
    ],
    rightHandRot: [...RIGHT_GRIP_ROT],
  };
}

export interface MagCandidatePart {
  index: number;
  name: string;
  materialName: string;
  centerX: number;
  isBullet: boolean;
}

export function isMagMeshName(meshName: string, materialName = ''): boolean {
  const combined = `${meshName} ${materialName}`.toLowerCase().replace(/[_-]+/g, ' ');
  return /\b(mag|mags|magazine|magazines|stanag|pmag|clip)\b|mag\d+/.test(combined);
}

export function isExplicitSecondaryMagName(meshName: string, materialName = ''): boolean {
  const combined = `${meshName} ${materialName}`.toLowerCase().replace(/[_-]+/g, ' ');
  return /\b(spare|rear|back|second|extra|reload|old|empty|alt|backup|reserve)\b|\b(mag|clip)\s*0?[2-9]\b|mag0?[2-9]|clip0?[2-9]/.test(
    combined,
  );
}

/**
 * Identifies duplicate or rear/spare magazines in an M4 FBX hierarchy so only
 * the single primary forward magazine seated inside the magwell stays visible.
 * Also hides orphaned bullet meshes located adjacent to a hidden rear magazine.
 */
export function selectHiddenRearMagIndices(
  parts: readonly MagCandidatePart[],
  rifleLength: number,
): number[] {
  const magParts = parts.filter((p) => isMagMeshName(p.name, p.materialName));
  if (magParts.length === 0) return [];

  const hidden = new Set<number>();

  // If there is only one mag mesh, keep it unless explicitly tagged as a spare/backup.
  if (magParts.length === 1) {
    if (isExplicitSecondaryMagName(magParts[0].name, magParts[0].materialName)) {
      hidden.add(magParts[0].index);
    }
  } else {
    // Pick the single primary front magazine: prefer non-secondary names, then forward-most X.
    const sorted = [...magParts].sort((a, b) => {
      const aSec = isExplicitSecondaryMagName(a.name, a.materialName) ? 1 : 0;
      const bSec = isExplicitSecondaryMagName(b.name, b.materialName) ? 1 : 0;
      if (aSec !== bSec) return aSec - bSec;
      return b.centerX - a.centerX;
    });

    const primary = sorted[0];
    const rearThreshold = primary.centerX - Math.max(0.03, rifleLength * 0.06);

    for (let i = 1; i < sorted.length; i++) {
      const cand = sorted[i];
      const explicitSec = isExplicitSecondaryMagName(cand.name, cand.materialName);
      if (explicitSec || cand.centerX < rearThreshold) {
        hidden.add(cand.index);
      }
    }
  }

  // Hide any bullet meshes parked near a hidden rear magazine.
  const hiddenMags = magParts.filter((m) => hidden.has(m.index));
  if (hiddenMags.length > 0) {
    const bulletRadius = Math.max(0.08, rifleLength * 0.14);
    for (const part of parts) {
      if (!part.isBullet || hidden.has(part.index)) continue;
      if (hiddenMags.some((hm) => Math.abs(part.centerX - hm.centerX) <= bulletRadius)) {
        hidden.add(part.index);
      }
    }
  }

  return Array.from(hidden).sort((a, b) => a - b);
}

/**
 * Computes the exact muzzle bore tip from weapon-only vertices aligned along +X,
 * preventing operator arms/hands below the receiver from pulling Y downward.
 */
export function computeBarrelTipFromPoints(
  points: ReadonlyArray<{ x: number; y: number; z: number }>,
  fallback: [number, number, number] = [0.48, 0.028, 0],
): [number, number, number] {
  if (points.length === 0) return [...fallback];

  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const px = points[i].x;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
  }

  const length = Math.max(0.01, maxX - minX);
  const tipWindowMinX = maxX - length * 0.05;

  let sumY = 0;
  let sumZ = 0;
  let count = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x >= tipWindowMinX) {
      sumY += p.y;
      sumZ += p.z;
      count += 1;
    }
  }

  if (count === 0) return [maxX + 0.008, fallback[1], fallback[2]];
  return [maxX + 0.008, sumY / count, sumZ / count];
}

