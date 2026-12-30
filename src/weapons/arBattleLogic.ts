import type { WeaponConfig } from './types.ts';

export type GadgetType = 'frag' | 'emp' | 'cryo';

export interface GadgetStocks {
  frag: number;
  emp: number;
  cryo: number;
}

export interface RadarBlip {
  x: number; // -1..1 (right/left)
  y: number; // -1..1 (up/down on vertical capsule; +1 = ahead)
  inRange: boolean;
}

export const SIDEARM_PISTOL_CONFIG: Omit<WeaponConfig, 'id' | 'skins' | 'lod' | 'unlockCostXp'> & {
  id: 'Pistol';
} = {
  id: 'Pistol',
  codeName: 'NW-PX9 TACTICAL',
  nameEn: 'PX-9 Reflex Sidearm',
  nameFa: 'تپانچه تاکتیکی PX-9 رفلکس',
  category: 'SMG',
  categoryEn: 'Automatic Reflex Sidearm',
  categoryFa: 'تپانچه تمام‌خودکار رفلکس',
  rarity: 'Rare',
  descriptionEn: 'Rapid tactical pistol with micro-reflex red dot optic.',
  descriptionFa: 'تپانچه تاکتیکی سریع با دوربین مینی رفلکس.',
  damage: 24,
  fireRate: 7,
  range: 65,
  magazineSize: 20,
  reloadTime: 1.15,
  automatic: true,
  heatPerShot: 3.5,
  coolRatePerSec: 24,
  overheatLockDuration: 1.5,
  recoilKick: 0.025,
  adsFov: 52,
};

export const MAX_PLAYER_HP = 700;

export function createInitialGadgets(): GadgetStocks {
  return { frag: 3, emp: 3, cryo: 3 };
}

export function consumeGadget(
  stocks: GadgetStocks,
  type: GadgetType,
): { ok: boolean; stocks: GadgetStocks } {
  if (stocks[type] <= 0) {
    return { ok: false, stocks };
  }
  return {
    ok: true,
    stocks: {
      ...stocks,
      [type]: stocks[type] - 1,
    },
  };
}

export function applyPlayerDamage(
  currentHp: number,
  damage: number,
): { hp: number; defeated: boolean } {
  const next = Math.max(0, Math.round(currentHp - Math.max(0, damage)));
  return {
    hp: next,
    defeated: next <= 0,
  };
}

export function collectMagazinePickup(
  currentReserve: number,
  magazineSize: number,
  maxMagazines = 8,
): number {
  const cap = magazineSize * maxMagazines;
  return Math.min(cap, currentReserve + magazineSize);
}

/**
 * Projects a world offset (dxWorld, dzWorld) relative to player camera yaw (Three.js +Y rotation,
 * where yaw = 0 faces -Z) onto normalized radar coordinates:
 * x in [-1, 1] (+ right), y in [-1, 1] (+ ahead).
 */
export function projectToRadar(
  playerYaw: number,
  dxWorld: number,
  dzWorld: number,
  maxRange = 28,
): RadarBlip {
  // Forward vector in Three.js for camera.rotation.y = yaw (YXZ): (-sin(yaw), 0, -cos(yaw))
  // Right vector: (cos(yaw), 0, -sin(yaw))
  const cosY = Math.cos(playerYaw);
  const sinY = Math.sin(playerYaw);

  const forward = -dxWorld * sinY - dzWorld * cosY;
  const right = dxWorld * cosY - dzWorld * sinY;

  const dist = Math.hypot(right, forward);
  const normDist = Math.min(1, dist / Math.max(1, maxRange));
  const angle = Math.atan2(right, forward);

  return {
    x: Math.sin(angle) * normDist,
    y: Math.cos(angle) * normDist,
    inRange: dist <= maxRange,
  };
}

export function formatMatchTimer(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
