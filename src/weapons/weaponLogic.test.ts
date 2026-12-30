import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, WEAPON_ORDER } from './weaponDatabase';
import {
  applyLaserDamage,
  attemptFire,
  awardCombatXp,
  createDefaultInventory,
  createWeaponState,
  startReload,
  stepWeaponCooldown,
  unlockWeaponWithXp,
} from './weaponLogic';

test('all five NOOR WAR AR weapons match the specification table', () => {
  assert.deepEqual(WEAPON_ORDER, ['M4', 'AK47', 'Sniper', 'KAR98', 'UZI']);

  assert.equal(WEAPONS.M4.damage, 25);
  assert.equal(WEAPONS.M4.fireRate, 10);
  assert.equal(WEAPONS.M4.magazineSize, 30);

  assert.equal(WEAPONS.AK47.damage, 32);
  assert.equal(WEAPONS.AK47.fireRate, 8);
  assert.equal(WEAPONS.AK47.magazineSize, 30);

  assert.equal(WEAPONS.Sniper.damage, 90);
  assert.equal(WEAPONS.Sniper.fireRate, 1);
  assert.equal(WEAPONS.Sniper.magazineSize, 5);

  assert.equal(WEAPONS.KAR98.damage, 85);
  assert.equal(WEAPONS.KAR98.fireRate, 1);
  assert.equal(WEAPONS.KAR98.magazineSize, 5);

  assert.equal(WEAPONS.UZI.damage, 18);
  assert.equal(WEAPONS.UZI.fireRate, 14);
  assert.equal(WEAPONS.UZI.magazineSize, 32);
});

test('attemptFire respects fireRate cooldown, consumes ammo, and triggers overheat', () => {
  let state = createWeaponState('Sniper');
  const first = attemptFire(state, 10.0);
  assert.equal(first.fired, true);
  assert.equal(first.state.currentAmmo, 4);

  // Immediately firing 0.2s later should fail because Sniper fireRate = 1 (1s cooldown)
  const tooFast = attemptFire(first.state, 10.2);
  assert.equal(tooFast.fired, false);
  assert.equal(tooFast.reason, 'cooldown');

  // Firing at 11.0s succeeds
  const second = attemptFire(first.state, 11.0);
  assert.equal(second.fired, true);
  assert.equal(second.state.currentAmmo, 3);
});

test('reload restores magazine from reserve energy', () => {
  let state = createWeaponState('M4');
  state = { ...state, currentAmmo: 10, reserveEnergy: 60 };
  state = startReload(state, 5.0);
  assert.equal(state.isReloading, true);

  // Before reload completes, fire is blocked
  const blocked = attemptFire(state, 5.5);
  assert.equal(blocked.fired, false);
  assert.equal(blocked.reason, 'reloading');

  // After reloadTime (1.5s), stepping cooldown finishes reload
  const finished = stepWeaponCooldown(state, 0.1, 6.6);
  assert.equal(finished.isReloading, false);
  assert.equal(finished.currentAmmo, 30);
  assert.equal(finished.reserveEnergy, 40);
});

test('overheat locks firing until cooldown completes', () => {
  let state = createWeaponState('Sniper');
  state = { ...state, heat: 90 };
  const shot = attemptFire(state, 20.0);
  assert.equal(shot.fired, true);
  assert.equal(shot.triggeredOverheat, true);
  assert.equal(shot.state.isOverheated, true);

  const blocked = attemptFire(shot.state, 21.5);
  assert.equal(blocked.fired, false);
  assert.equal(blocked.reason, 'overheated');

  // After overheatLockDuration (2.5s), firing resumes
  const recovered = stepWeaponCooldown(shot.state, 0.1, 22.6);
  assert.equal(recovered.isOverheated, false);
});

test('applyLaserDamage drains shield first then health and eliminates target', () => {
  const target = {
    id: 'drone-1',
    nameEn: 'Shield Drone',
    nameFa: 'پهپاد سپردار',
    maxHealth: 100,
    health: 100,
    maxShield: 50,
    shield: 50,
    active: true,
    respawnAt: 0,
  };

  const hit1 = applyLaserDamage(target, 90, 1.0);
  assert.equal(hit1.shieldDamage, 50);
  assert.equal(hit1.healthDamage, 40);
  assert.equal(hit1.target.shield, 0);
  assert.equal(hit1.target.health, 60);
  assert.equal(hit1.eliminated, false);

  const hit2 = applyLaserDamage(hit1.target, 85, 2.0);
  assert.equal(hit2.eliminated, true);
  assert.equal(hit2.target.health, 0);
  assert.equal(hit2.target.active, false);
});

test('inventory XP progression and weapon unlocking', () => {
  let inv = createDefaultInventory();
  assert.equal(inv.unlockedWeapons.includes('Sniper'), false);

  const failedUnlock = unlockWeaponWithXp(inv, 'Sniper');
  assert.equal(failedUnlock.success, false);

  inv = awardCombatXp(inv, 300, 10, 3);
  assert.equal(inv.xp, 550);
  const successUnlock = unlockWeaponWithXp(inv, 'Sniper');
  assert.equal(successUnlock.success, true);
  assert.equal(successUnlock.inventory.unlockedWeapons.includes('Sniper'), true);
});
