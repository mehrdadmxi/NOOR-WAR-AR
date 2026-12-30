import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlayerDamage,
  collectMagazinePickup,
  consumeGadget,
  createInitialGadgets,
  formatMatchTimer,
  MAX_PLAYER_HP,
  projectToRadar,
} from './arBattleLogic';

test('gadget stock decrements accurately and prevents negative counts', () => {
  let g = createInitialGadgets();
  assert.equal(g.frag, 3);
  for (let i = 0; i < 3; i++) {
    const res = consumeGadget(g, 'frag');
    assert.equal(res.ok, true);
    g = res.stocks;
  }
  assert.equal(g.frag, 0);
  const emptyRes = consumeGadget(g, 'frag');
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.stocks.frag, 0);
});

test('player damage reaches reachable zero defeat without hidden floor', () => {
  const hit1 = applyPlayerDamage(MAX_PLAYER_HP, 26);
  assert.equal(hit1.hp, 674);
  assert.equal(hit1.defeated, false);

  const lethal = applyPlayerDamage(20, 45);
  assert.equal(lethal.hp, 0);
  assert.equal(lethal.defeated, true);
});

test('magazine pickup adds exactly one magazine up to cap and timer formats MM:SS', () => {
  assert.equal(collectMagazinePickup(30, 30, 6), 60);
  assert.equal(collectMagazinePickup(170, 30, 6), 180);
  assert.equal(formatMatchTimer(8.9), '00:08');
  assert.equal(formatMatchTimer(76), '01:16');
});

test('projectToRadar maps target ahead at yaw=0 to +Y and rotates with yaw', () => {
  const ahead = projectToRadar(0, 0, -14, 28);
  assert.ok(Math.abs(ahead.x) < 0.001);
  assert.ok(Math.abs(ahead.y - 0.5) < 0.001);

  const right = projectToRadar(0, 14, 0, 28);
  assert.ok(Math.abs(right.x - 0.5) < 0.001);
  assert.ok(Math.abs(right.y) < 0.001);
});
