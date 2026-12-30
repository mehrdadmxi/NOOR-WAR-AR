import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlayerToRoom,
  applyServerWeaponHit,
  applyServerZombieHit,
  createRoom,
  localToSharedPos,
  localToSharedYaw,
  MAX_ROOM_PLAYERS,
  processRoomRespawns,
  sanitizeRoomId,
  sanitizeWeapon,
  sharedToLocalPos,
  sharedToLocalYaw,
  spawnSharedZombieWave,
} from './roomLogic.ts';

test('sanitizeRoomId and sanitizeWeapon enforce safe identifiers and fallback', () => {
  assert.equal(sanitizeRoomId('  noor-99!@# '), 'NOOR-99');
  assert.equal(sanitizeRoomId(''), 'NOOR1');
  assert.equal(sanitizeWeapon('AK47'), 'AK47');
  assert.equal(sanitizeWeapon('InvalidGun'), 'M4');
});

test('addPlayerToRoom is idempotent and assigns distinct spawn slots', () => {
  const room = createRoom('AB12', 1000);
  const p1 = addPlayerToRoom(room, 'p1', 'Ali', 'M4', 1000);
  const p1Dup = addPlayerToRoom(room, 'p1', 'AliUpdated', 'Sniper', 1100);
  const p2 = addPlayerToRoom(room, 'p2', 'Reza', 'AK47', 1200);

  assert.ok(p1 && p2);
  assert.equal(p1, p1Dup);
  assert.equal(p1.weapon, 'Sniper');
  assert.equal(Object.keys(room.players).length, 2);
  assert.notDeepEqual(p1.pos, p2.pos);
});

test('room strictly enforces maximum 4 players', () => {
  const room = createRoom('AR4P', 1000);
  assert.equal(MAX_ROOM_PLAYERS, 4);
  for (let i = 1; i <= 4; i++) {
    assert.ok(addPlayerToRoom(room, `p${i}`, `Player${i}`, 'M4', 1000 + i));
  }
  const fifth = addPlayerToRoom(room, 'p5', 'Overflow', 'M4', 2000);
  assert.equal(fifth, null);
  assert.equal(Object.keys(room.players).length, 4);
});

test('Shared AR origin calibration converts local <-> shared coordinates accurately', () => {
  const cal = {
    offset: { x: 2.0, y: 1.5, z: -3.0 },
    yawRad: Math.PI / 2,
    calibrated: true,
  };
  const local = { x: 5.0, y: 1.5, z: -3.0 };
  const shared = localToSharedPos(local, cal);
  assert.ok(Math.abs(shared.x - 0) < 1e-6);
  assert.ok(Math.abs(shared.z - -3) < 1e-6);

  const back = sharedToLocalPos(shared, cal);
  assert.ok(Math.abs(back.x - local.x) < 1e-6);
  assert.ok(Math.abs(back.y - local.y) < 1e-6);
  assert.ok(Math.abs(back.z - local.z) < 1e-6);

  const sYaw = localToSharedYaw(Math.PI, cal);
  assert.ok(Math.abs(sharedToLocalYaw(sYaw, cal) - Math.PI) < 1e-6);
});

test('shared zombie/boss wave sync spawns grounded boss on wave 2 and detects wave clear', () => {
  const room = createRoom('ZOMB', 1000);
  room.wave = 2;
  room.zombies = spawnSharedZombieWave(2);
  const all = Object.values(room.zombies);
  const boss = all.find((z) => z.kind === 'boss');
  assert.ok(boss, 'Wave 2 must include a shared boss');
  assert.equal(boss.pos.y, 0);

  let cleared = false;
  for (const z of all) {
    while (z.alive) {
      const res = applyServerZombieHit(room, z.id, 'Sniper', true);
      if (res.waveCleared) cleared = true;
    }
  }
  assert.equal(cleared, true);
});

test('applyServerWeaponHit enforces fire rate throttle, reduces HP to 0, increments kills/deaths, and respawns after 3s', () => {
  const room = createRoom('WAR1', 1000);
  addPlayerToRoom(room, 'p1', 'P1', 'Sniper', 1000);
  const p2 = addPlayerToRoom(room, 'p2', 'P2', 'UZI', 1000);

  assert.ok(p2);
  // Sniper base dmg = 90, crit = Math.round(90 * 1.45) = 131
  const hit1 = applyServerWeaponHit(room, 'p1', 'p2', 'Sniper', true, 2000);
  assert.equal(hit1.applied, true);
  assert.equal(hit1.damage, 131);
  assert.equal(hit1.targetHp, 700 - 131);

  // Immediate spam within fire rate cooldown is rejected
  const spam = applyServerWeaponHit(room, 'p1', 'p2', 'Sniper', true, 2100);
  assert.equal(spam.applied, false);

  // Repeated valid hits bring HP to exact 0 and mark dead
  let t = 3500;
  let elim = false;
  while (p2.alive) {
    const r = applyServerWeaponHit(room, 'p1', 'p2', 'Sniper', true, t);
    if (r.eliminated) elim = true;
    t += 1500;
  }
  assert.equal(elim, true);
  assert.equal(p2.hp, 0);
  assert.equal(p2.deaths, 1);
  assert.equal(room.players['p1'].kills, 1);

  // Respawn occurs cleanly at >= 3000ms after elimination
  const before = processRoomRespawns(room, t - 500);
  assert.equal(before.length, 0);
  const after = processRoomRespawns(room, p2.respawnAtMs);
  assert.equal(after.length, 1);
  assert.equal(p2.alive, true);
  assert.equal(p2.hp, 700);
});
