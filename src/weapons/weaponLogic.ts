import { WEAPONS } from './weaponDatabase';
import {
  LaserColorMode,
  PlayerInventoryState,
  TargetState,
  WeaponConfig,
  WeaponRuntimeState,
  WeaponType,
} from './types';

export function createWeaponState(weaponId: WeaponType): WeaponRuntimeState {
  const cfg = WEAPONS[weaponId];
  return {
    weaponId,
    currentAmmo: cfg.magazineSize,
    reserveEnergy: cfg.magazineSize * 4,
    nextFireTime: 0,
    isReloading: false,
    reloadEndTime: 0,
    heat: 0,
    isOverheated: false,
    overheatEndTime: 0,
  };
}

export function createDefaultInventory(): PlayerInventoryState {
  return {
    xp: 250,
    level: 2,
    totalHits: 0,
    totalEliminations: 0,
    unlockedWeapons: ['M4', 'UZI', 'AK47'],
    unlockedSkins: {
      M4: ['m4_noor_cobalt', 'm4_titanium_ice'],
      AK47: ['ak_heritage_walnut'],
      Sniper: ['sniper_obsidian_ti'],
      KAR98: ['kar_vintage_walnut'],
      UZI: ['uzi_neon_cyan', 'uzi_cobalt_rush'],
    },
    selectedSkins: {
      M4: 'm4_noor_cobalt',
      AK47: 'ak_heritage_walnut',
      Sniper: 'sniper_obsidian_ti',
      KAR98: 'kar_vintage_walnut',
      UZI: 'uzi_neon_cyan',
    },
    selectedLaser: {
      M4: 'blue',
      AK47: 'blue',
      Sniper: 'cyan',
      KAR98: 'blue',
      UZI: 'cyan',
    },
    loadout: {
      primary: 'M4',
      secondary: 'UZI',
    },
    sandboxUnlockAll: false,
  };
}

export interface FireAttemptResult {
  fired: boolean;
  reason?: 'reloading' | 'overheated' | 'empty' | 'cooldown';
  triggeredOverheat: boolean;
  state: WeaponRuntimeState;
}

export function attemptFire(
  state: WeaponRuntimeState,
  nowSec: number,
  config: WeaponConfig = WEAPONS[state.weaponId],
): FireAttemptResult {
  if (state.isReloading) {
    if (nowSec >= state.reloadEndTime) {
      state = finishReload(state, config);
    } else {
      return { fired: false, reason: 'reloading', triggeredOverheat: false, state };
    }
  }

  if (state.isOverheated) {
    if (nowSec >= state.overheatEndTime) {
      state = { ...state, isOverheated: false, heat: 35 };
    } else {
      return { fired: false, reason: 'overheated', triggeredOverheat: false, state };
    }
  }

  if (nowSec < state.nextFireTime) {
    return { fired: false, reason: 'cooldown', triggeredOverheat: false, state };
  }

  if (state.currentAmmo <= 0) {
    return { fired: false, reason: 'empty', triggeredOverheat: false, state };
  }

  const nextHeat = Math.min(100, state.heat + config.heatPerShot);
  const triggeredOverheat = nextHeat >= 100;

  const nextState: WeaponRuntimeState = {
    ...state,
    currentAmmo: state.currentAmmo - 1,
    nextFireTime: nowSec + 1 / config.fireRate,
    heat: nextHeat,
    isOverheated: triggeredOverheat,
    overheatEndTime: triggeredOverheat ? nowSec + config.overheatLockDuration : 0,
  };

  return {
    fired: true,
    triggeredOverheat,
    state: nextState,
  };
}

export function startReload(
  state: WeaponRuntimeState,
  nowSec: number,
  config: WeaponConfig = WEAPONS[state.weaponId],
): WeaponRuntimeState {
  if (state.isReloading) return state;
  if (state.currentAmmo >= config.magazineSize) return state;
  if (state.reserveEnergy <= 0) return state;

  return {
    ...state,
    isReloading: true,
    reloadEndTime: nowSec + config.reloadTime,
  };
}

export function finishReload(
  state: WeaponRuntimeState,
  config: WeaponConfig = WEAPONS[state.weaponId],
): WeaponRuntimeState {
  const needed = config.magazineSize - state.currentAmmo;
  const loaded = Math.min(needed, state.reserveEnergy);
  return {
    ...state,
    currentAmmo: state.currentAmmo + loaded,
    reserveEnergy: state.reserveEnergy - loaded,
    isReloading: false,
    reloadEndTime: 0,
    heat: Math.max(0, state.heat - 35),
    isOverheated: false,
  };
}

export function stepWeaponCooldown(
  state: WeaponRuntimeState,
  dt: number,
  nowSec: number,
  config: WeaponConfig = WEAPONS[state.weaponId],
): WeaponRuntimeState {
  let next = state;

  if (next.isReloading && nowSec >= next.reloadEndTime) {
    next = finishReload(next, config);
  }

  if (next.isOverheated && nowSec >= next.overheatEndTime) {
    next = {
      ...next,
      isOverheated: false,
      overheatEndTime: 0,
      heat: 30,
    };
  }

  if (!next.isOverheated && next.heat > 0) {
    const cooled = Math.max(0, next.heat - config.coolRatePerSec * dt);
    if (cooled !== next.heat) {
      next = { ...next, heat: cooled };
    }
  }

  return next;
}

export interface TargetHitResult {
  target: TargetState;
  shieldDamage: number;
  healthDamage: number;
  eliminated: boolean;
}

export function applyLaserDamage(
  target: TargetState,
  damage: number,
  nowSec: number,
  respawnDelaySec = 3.5,
): TargetHitResult {
  if (!target.active) {
    return { target, shieldDamage: 0, healthDamage: 0, eliminated: false };
  }

  let remaining = damage;
  let shieldDamage = 0;
  let healthDamage = 0;
  let nextShield = target.shield;
  let nextHealth = target.health;

  if (nextShield > 0) {
    shieldDamage = Math.min(nextShield, remaining);
    nextShield -= shieldDamage;
    remaining -= shieldDamage;
  }

  if (remaining > 0) {
    healthDamage = Math.min(nextHealth, remaining);
    nextHealth = Math.max(0, nextHealth - healthDamage);
  }

  const eliminated = nextHealth <= 0;

  return {
    target: {
      ...target,
      shield: nextShield,
      health: nextHealth,
      active: !eliminated,
      respawnAt: eliminated ? nowSec + respawnDelaySec : 0,
    },
    shieldDamage,
    healthDamage,
    eliminated,
  };
}

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / 250) + 1);
}

export function awardCombatXp(
  inv: PlayerInventoryState,
  xpGain: number,
  hits: number,
  eliminations: number,
): PlayerInventoryState {
  const nextXp = inv.xp + xpGain;
  return {
    ...inv,
    xp: nextXp,
    level: computeLevelFromXp(nextXp),
    totalHits: inv.totalHits + hits,
    totalEliminations: inv.totalEliminations + eliminations,
  };
}

export function isWeaponUnlocked(inv: PlayerInventoryState, weaponId: WeaponType): boolean {
  return inv.sandboxUnlockAll || inv.unlockedWeapons.includes(weaponId);
}

export function unlockWeaponWithXp(
  inv: PlayerInventoryState,
  weaponId: WeaponType,
): { success: boolean; inventory: PlayerInventoryState } {
  if (inv.unlockedWeapons.includes(weaponId)) {
    return { success: true, inventory: inv };
  }
  const cost = WEAPONS[weaponId].unlockCostXp;
  if (inv.xp < cost) {
    return { success: false, inventory: inv };
  }
  return {
    success: true,
    inventory: {
      ...inv,
      unlockedWeapons: [...inv.unlockedWeapons, weaponId],
    },
  };
}

export function setWeaponSkin(
  inv: PlayerInventoryState,
  weaponId: WeaponType,
  skinId: string,
): PlayerInventoryState {
  const cfg = WEAPONS[weaponId];
  const skin = cfg.skins.find((s) => s.id === skinId);
  if (!skin) return inv;

  return {
    ...inv,
    selectedSkins: {
      ...inv.selectedSkins,
      [weaponId]: skinId,
    },
    selectedLaser: {
      ...inv.selectedLaser,
      [weaponId]: skin.laserDefault,
    },
  };
}

export function setWeaponLaser(
  inv: PlayerInventoryState,
  weaponId: WeaponType,
  laser: LaserColorMode,
): PlayerInventoryState {
  return {
    ...inv,
    selectedLaser: {
      ...inv.selectedLaser,
      [weaponId]: laser,
    },
  };
}

export function getLaserHexColor(mode: LaserColorMode): number {
  switch (mode) {
    case 'blue':
      return 0x3b82f6;
    case 'red':
      return 0xef4444;
    case 'cyan':
      return 0x06b6d4;
  }
}
