import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyM4FbxMeshName,
  computeBarrelTipFromPoints,
  computeReloadChoreography,
  selectHiddenRearMagIndices,
} from './m4ReloadLogic';

test('classifyM4FbxMeshName accurately maps known mesh and material categories without mis-mapping unknown parts', () => {
  assert.equal(classifyM4FbxMeshName('FPS_Glove_L', 'Mat_Gloves'), 'glove');
  assert.equal(classifyM4FbxMeshName('Operator_Forearm', 'Hand_Mat'), 'hand');
  assert.equal(classifyM4FbxMeshName('Cartridge_5.56x45mm_01', 'Brass'), 'bullet');
  assert.equal(classifyM4FbxMeshName('Bullet5_56x45mm', 'Bullet5_56x45mm_D'), 'bullet');
  assert.equal(classifyM4FbxMeshName('Upper_Receiver_Geo', 'M4_Gunmetal'), 'm4');
  assert.equal(classifyM4FbxMeshName('STANAG_Magazine', 'Default'), 'm4');
  assert.equal(classifyM4FbxMeshName('Node_CustomProp_99', 'Material_01'), 'unknown');
});

test('selectHiddenRearMagIndices hides duplicate rear magazines and nearby orphaned bullets while keeping primary mag', () => {
  const hidden = selectHiddenRearMagIndices(
    [
      { index: 0, name: 'M4_Receiver', materialName: 'M4_D', centerX: 0.0, isBullet: false },
      { index: 1, name: 'STANAG_Mag_Front', materialName: 'M4_D', centerX: 0.08, isBullet: false },
      { index: 2, name: 'STANAG_Mag_2', materialName: 'M4_D', centerX: -0.18, isBullet: false },
      { index: 3, name: 'Bullet5_56x45mm_Rear', materialName: 'Bullet5_56x45mm_D', centerX: -0.17, isBullet: true },
      { index: 4, name: 'Bullet5_56x45mm_Front', materialName: 'Bullet5_56x45mm_D', centerX: 0.08, isBullet: true },
    ],
    0.96,
  );
  assert.deepEqual(hidden, [2, 3]);
});

test('computeBarrelTipFromPoints centers muzzle vertically on the barrel bore rather than full body box', () => {
  const tip = computeBarrelTipFromPoints([
    { x: -0.35, y: -0.18, z: 0.0 }, // buttstock / rear receiver
    { x: 0.0, y: 0.02, z: 0.0 },
    { x: 0.45, y: 0.14, z: 0.01 }, // barrel tip top
    { x: 0.46, y: 0.12, z: -0.01 }, // barrel tip bottom
  ]);
  assert.ok(Math.abs(tip[0] - 0.468) < 0.002);
  assert.ok(Math.abs(tip[1] - 0.13) < 0.002);
  assert.ok(Math.abs(tip[2] - 0.0) < 0.002);
});

test('computeReloadChoreography returns resting stance at bounds and full mag swap + 5.56x45mm exposure mid-reload', () => {
  const start = computeReloadChoreography(0);
  assert.equal(start.active, false);
  assert.equal(start.phase, 'idle');
  assert.equal(start.magDropY, 0);
  assert.equal(start.roundsExposed, 0);

  const midSwap = computeReloadChoreography(0.45);
  assert.equal(midSwap.active, true);
  assert.equal(midSwap.phase, 'swap');
  assert.ok(midSwap.magDropY < -0.14, 'Magazine must drop clear of magwell during swap');
  assert.equal(midSwap.roundsExposed, 1, '5.56x45mm rounds must be exposed during swap');
  assert.ok(midSwap.weaponRollX > 0.15, 'Weapon should cant slightly toward viewer');

  const chamber = computeReloadChoreography(0.87);
  assert.equal(chamber.phase, 'chamber');
  assert.ok(chamber.boltPull > 0.5, 'Bolt / charging handle must cycle during chamber phase');
  assert.equal(chamber.magDropY, 0, 'Magazine must be seated again before bolt cycle');

  const end = computeReloadChoreography(1);
  assert.equal(end.active, false);
  assert.equal(end.phase, 'idle');
  assert.equal(end.boltPull, 0);
});

