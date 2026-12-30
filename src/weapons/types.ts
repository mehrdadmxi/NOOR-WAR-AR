export type WeaponType = 'M4' | 'AK47' | 'Sniper' | 'KAR98' | 'UZI';

export type WeaponCategory = 'Assault' | 'Precision' | 'BoltAction' | 'SMG';

export type WeaponRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Mythic';

export type LaserColorMode = 'blue' | 'red' | 'cyan';

export type LodLevel = 'LOD0' | 'LOD1' | 'LOD2';

export type Language = 'fa' | 'en';

export interface WeaponSkin {
  id: string;
  nameEn: string;
  nameFa: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  woodTint?: string;
  metalness: number;
  roughness: number;
  laserDefault: LaserColorMode;
  unlockXp: number;
}

export interface WeaponLodProfile {
  lod0Triangles: number;
  lod1Triangles: number;
  lod2Triangles: number;
  textureResolution: '2K' | '4K';
}

export interface WeaponConfig {
  id: WeaponType;
  codeName: string;
  nameEn: string;
  nameFa: string;
  category: WeaponCategory;
  categoryEn: string;
  categoryFa: string;
  rarity: WeaponRarity;
  descriptionEn: string;
  descriptionFa: string;
  damage: number;
  fireRate: number; // shots per second
  range: number; // meters
  magazineSize: number;
  reloadTime: number; // seconds
  automatic: boolean;
  heatPerShot: number; // 0..100 scale
  coolRatePerSec: number;
  overheatLockDuration: number; // seconds
  recoilKick: number;
  adsFov: number;
  unlockCostXp: number;
  lod: WeaponLodProfile;
  skins: WeaponSkin[];
}

export interface WeaponRuntimeState {
  weaponId: WeaponType;
  currentAmmo: number;
  reserveEnergy: number;
  nextFireTime: number;
  isReloading: boolean;
  reloadEndTime: number;
  heat: number; // 0..100
  isOverheated: boolean;
  overheatEndTime: number;
}

export interface TargetState {
  id: string;
  nameEn: string;
  nameFa: string;
  maxHealth: number;
  health: number;
  maxShield: number;
  shield: number;
  active: boolean;
  respawnAt: number;
}

export interface PlayerInventoryState {
  xp: number;
  level: number;
  totalHits: number;
  totalEliminations: number;
  unlockedWeapons: WeaponType[];
  unlockedSkins: Record<WeaponType, string[]>;
  selectedSkins: Record<WeaponType, string>;
  selectedLaser: Record<WeaponType, LaserColorMode>;
  loadout: {
    primary: WeaponType;
    secondary: WeaponType;
  };
  sandboxUnlockAll: boolean;
}
