import type { WeaponType } from '../weapons/types.ts';
import { WEAPONS } from '../weapons/weaponDatabase.ts';
import { MAX_PLAYER_HP, SIDEARM_PISTOL_CONFIG } from '../weapons/arBattleLogic.ts';

export type RenderWeaponType = WeaponType | 'Pistol';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface NetworkPlayerState {
  id: string;
  name: string;
  weapon: RenderWeaponType;
  hp: number;
  maxHp: number;
  pos: Vec3;
  yaw: number;
  pitch: number;
  isAiming: boolean;
  kills: number;
  deaths: number;
  alive: boolean;
  respawnAtMs: number;
  colorHex: string;
  lastFireMs: number;
}

export type SharedZombieKind = 'shambler' | 'runner' | 'brute' | 'boss';

export interface SharedZombieState {
  id: string;
  kind: SharedZombieKind;
  hp: number;
  maxHp: number;
  pos: Vec3; // Grounded shared anchor-relative coords (y = 0 on calibrated floor)
  speed: number;
  alive: boolean;
}

export interface ArOriginCalibration {
  offset: Vec3;
  yawRad: number;
  calibrated: boolean;
}

export interface NetworkRoomState {
  roomId: string;
  players: Record<string, NetworkPlayerState>;
  zombies: Record<string, SharedZombieState>;
  wave: number;
  anchorLabel: string;
  createdAtMs: number;
}

export const MAX_ROOM_PLAYERS = 4;

export const ROOM_SPAWN_POINTS: Vec3[] = [
  { x: 0, y: 1.65, z: 3.5 },
  { x: 0, y: 1.65, z: -7.5 },
  { x: -6.0, y: 1.65, z: -2.0 },
  { x: 6.0, y: 1.65, z: -2.0 },
];

export const PLAYER_COLORS = [
  '#38BDF8',
  '#F97316',
  '#A855F7',
  '#10B981',
  '#EC4899',
  '#FACC15',
];

const VALID_WEAPONS = new Set<RenderWeaponType>(['M4', 'AK47', 'Sniper', 'KAR98', 'UZI', 'Pistol']);

export function sanitizeRoomId(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return cleaned.slice(0, 12) || 'NOOR1';
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'NR';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function sanitizePlayerName(raw: string, fallbackIndex = 1): string {
  const trimmed = raw.trim().slice(0, 18);
  return trimmed || `Ranger-${fallbackIndex}`;
}

export function sanitizeWeapon(raw: string): RenderWeaponType {
  if (VALID_WEAPONS.has(raw as RenderWeaponType)) {
    return raw as RenderWeaponType;
  }
  return 'M4';
}

export function getWeaponAuthoritativeDamage(weapon: RenderWeaponType, isCrit: boolean): number {
  const base =
    weapon === 'Pistol'
      ? SIDEARM_PISTOL_CONFIG.damage
      : WEAPONS[weapon as WeaponType]?.damage ?? 25;
  return isCrit ? Math.round(base * 1.45) : base;
}

export function getWeaponMinFireIntervalMs(weapon: RenderWeaponType): number {
  const rate =
    weapon === 'Pistol'
      ? SIDEARM_PISTOL_CONFIG.fireRate
      : WEAPONS[weapon as WeaponType]?.fireRate ?? 8;
  // Allow slight 25% network jitter tolerance below theoretical fire interval
  return Math.max(55, Math.floor((1000 / Math.max(0.5, rate)) * 0.75));
}

export function clampWorldPos(pos: Partial<Vec3> | undefined, fallback: Vec3): Vec3 {
  const x = typeof pos?.x === 'number' && Number.isFinite(pos.x) ? Math.max(-24, Math.min(24, pos.x)) : fallback.x;
  const y = typeof pos?.y === 'number' && Number.isFinite(pos.y) ? Math.max(0.6, Math.min(6, pos.y)) : fallback.y;
  const z = typeof pos?.z === 'number' && Number.isFinite(pos.z) ? Math.max(-24, Math.min(24, pos.z)) : fallback.z;
  return { x, y, z };
}

export function localToSharedPos(local: Vec3, cal: ArOriginCalibration): Vec3 {
  if (!cal.calibrated) return { ...local };
  const dx = local.x - cal.offset.x;
  const dy = local.y - cal.offset.y;
  const dz = local.z - cal.offset.z;
  const cos = Math.cos(-cal.yawRad);
  const sin = Math.sin(-cal.yawRad);
  return {
    x: dx * cos - dz * sin,
    y: dy,
    z: dx * sin + dz * cos,
  };
}

export function sharedToLocalPos(shared: Vec3, cal: ArOriginCalibration): Vec3 {
  if (!cal.calibrated) return { ...shared };
  const cos = Math.cos(cal.yawRad);
  const sin = Math.sin(cal.yawRad);
  return {
    x: shared.x * cos - shared.z * sin + cal.offset.x,
    y: shared.y + cal.offset.y,
    z: shared.x * sin + shared.z * cos + cal.offset.z,
  };
}

export function localToSharedYaw(localYaw: number, cal: ArOriginCalibration): number {
  return cal.calibrated ? localYaw - cal.yawRad : localYaw;
}

export function sharedToLocalYaw(sharedYaw: number, cal: ArOriginCalibration): number {
  return cal.calibrated ? sharedYaw + cal.yawRad : sharedYaw;
}

export function spawnSharedZombieWave(wave: number): Record<string, SharedZombieState> {
  const safeWave = Math.max(1, Math.floor(wave));
  const zombies: Record<string, SharedZombieState> = {};
  const baseCount = Math.min(8, 3 + safeWave);
  const hasBoss = safeWave >= 2 || safeWave % 2 === 0;

  for (let i = 0; i < baseCount; i++) {
    const angle = (i / baseCount) * Math.PI * 2 + safeWave * 0.4;
    const dist = 5.5 + (i % 3) * 2.1;
    const kind: SharedZombieKind = i % 3 === 0 ? 'runner' : i % 4 === 0 ? 'brute' : 'shambler';
    const maxHp = kind === 'brute' ? 190 + safeWave * 25 : kind === 'runner' ? 85 + safeWave * 12 : 120 + safeWave * 18;
    const speed = kind === 'runner' ? 1.55 : kind === 'brute' ? 0.68 : 0.96;
    const id = `w${safeWave}-z${i + 1}`;
    zombies[id] = {
      id,
      kind,
      hp: maxHp,
      maxHp,
      pos: { x: Math.cos(angle) * dist, y: 0, z: Math.sin(angle) * dist },
      speed,
      alive: true,
    };
  }

  if (hasBoss) {
    const bossHp = 750 + safeWave * 220;
    const id = `w${safeWave}-boss`;
    zombies[id] = {
      id,
      kind: 'boss',
      hp: bossHp,
      maxHp: bossHp,
      pos: { x: 0, y: 0, z: -8.8 },
      speed: 0.56,
      alive: true,
    };
  }

  return zombies;
}

export function applyServerZombieHit(
  room: NetworkRoomState,
  zombieId: string,
  weapon: RenderWeaponType,
  isCrit: boolean,
): { applied: boolean; damage: number; eliminated: boolean; hp: number; waveCleared: boolean } {
  const z = room.zombies[zombieId];
  if (!z || !z.alive) {
    return { applied: false, damage: 0, eliminated: false, hp: z?.hp ?? 0, waveCleared: false };
  }
  const damage = getWeaponAuthoritativeDamage(weapon, isCrit);
  z.hp = Math.max(0, z.hp - damage);
  let eliminated = false;
  if (z.hp === 0) {
    z.alive = false;
    eliminated = true;
  }
  const waveCleared = Object.values(room.zombies).every((entry) => !entry.alive);
  return { applied: true, damage, eliminated, hp: z.hp, waveCleared };
}

export function createRoom(roomId: string, nowMs = Date.now()): NetworkRoomState {
  return {
    roomId: sanitizeRoomId(roomId),
    players: {},
    zombies: spawnSharedZombieWave(1),
    wave: 1,
    anchorLabel: 'CENTER',
    createdAtMs: nowMs,
  };
}

export function canJoinRoom(room: NetworkRoomState, playerId: string): boolean {
  if (room.players[playerId]) return true;
  return Object.keys(room.players).length < MAX_ROOM_PLAYERS;
}

export function addPlayerToRoom(
  room: NetworkRoomState,
  playerId: string,
  playerName: string,
  weapon: RenderWeaponType,
  nowMs = Date.now(),
): NetworkPlayerState | null {
  const existing = room.players[playerId];
  if (existing) {
    existing.name = sanitizePlayerName(playerName);
    existing.weapon = sanitizeWeapon(weapon);
    return existing;
  }

  if (!canJoinRoom(room, playerId)) {
    return null;
  }

  const count = Object.keys(room.players).length;
  const spawn = ROOM_SPAWN_POINTS[count % ROOM_SPAWN_POINTS.length];
  // Face center/opponents depending on spawn side
  const yaw = spawn.z < 0 ? Math.PI : 0;

  const player: NetworkPlayerState = {
    id: playerId,
    name: sanitizePlayerName(playerName, count + 1),
    weapon: sanitizeWeapon(weapon),
    hp: MAX_PLAYER_HP,
    maxHp: MAX_PLAYER_HP,
    pos: { ...spawn },
    yaw,
    pitch: 0,
    isAiming: false,
    kills: 0,
    deaths: 0,
    alive: true,
    respawnAtMs: 0,
    colorHex: PLAYER_COLORS[count % PLAYER_COLORS.length],
    lastFireMs: 0,
  };

  room.players[playerId] = player;
  return player;
}

export function applyServerWeaponHit(
  room: NetworkRoomState,
  attackerId: string,
  targetId: string,
  weapon: RenderWeaponType,
  isCrit: boolean,
  nowMs: number,
): {
  applied: boolean;
  damage: number;
  eliminated: boolean;
  targetHp: number;
} {
  if (attackerId === targetId) {
    return { applied: false, damage: 0, eliminated: false, targetHp: 0 };
  }
  const attacker = room.players[attackerId];
  const target = room.players[targetId];
  if (!attacker || !target || !attacker.alive || !target.alive) {
    return { applied: false, damage: 0, eliminated: false, targetHp: target?.hp ?? 0 };
  }

  const minInterval = getWeaponMinFireIntervalMs(weapon);
  if (nowMs - attacker.lastFireMs < minInterval) {
    return { applied: false, damage: 0, eliminated: false, targetHp: target.hp };
  }
  attacker.lastFireMs = nowMs;

  const damage = getWeaponAuthoritativeDamage(weapon, isCrit);
  const nextHp = Math.max(0, target.hp - damage);
  target.hp = nextHp;

  let eliminated = false;
  if (nextHp === 0) {
    target.alive = false;
    target.deaths += 1;
    target.respawnAtMs = nowMs + 3000;
    attacker.kills += 1;
    eliminated = true;
  }

  return {
    applied: true,
    damage,
    eliminated,
    targetHp: target.hp,
  };
}

export function processRoomRespawns(room: NetworkRoomState, nowMs: number): NetworkPlayerState[] {
  const respawned: NetworkPlayerState[] = [];
  const list = Object.values(room.players);
  list.forEach((p, idx) => {
    if (!p.alive && nowMs >= p.respawnAtMs) {
      const spawn = ROOM_SPAWN_POINTS[(idx + p.deaths) % ROOM_SPAWN_POINTS.length];
      p.alive = true;
      p.hp = p.maxHp;
      p.pos = { ...spawn };
      p.yaw = spawn.z < 0 ? Math.PI : 0;
      p.pitch = 0;
      p.respawnAtMs = 0;
      respawned.push(p);
    }
  });
  return respawned;
}
