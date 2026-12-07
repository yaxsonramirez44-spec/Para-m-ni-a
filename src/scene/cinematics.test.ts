import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BANNER_MESSAGES,
  LETTER_CONTENT,
  canTriggerGiftOpen,
  clamp01,
  computeButterflyFlight,
  computeCarryPosition,
  computeCubitoDancePose,
  computeCubitoDanceTarget,
  computeCubitoWalkPose,
  damp,
  easeInOutCubic,
  easeOutBack,
  easeOutBounce,
  easeOutCubic,
  easeOutElastic,
  getPhaseHintText,
  lerp,
} from './cinematics';

test('easing functions start at 0 and settle at 1', () => {
  const easings = [easeOutCubic, easeInOutCubic, easeOutBack, easeOutBounce, easeOutElastic];
  for (const fn of easings) {
    assert.ok(Math.abs(fn(0)) < 1e-6, `${fn.name}(0) should be 0`);
    assert.ok(Math.abs(fn(1) - 1) < 1e-6, `${fn.name}(1) should be 1`);
  }
});

test('clamp01 and lerp behave deterministically', () => {
  assert.equal(clamp01(-0.4), 0);
  assert.equal(clamp01(1.6), 1);
  assert.equal(clamp01(0.35), 0.35);
  assert.equal(lerp(10, 20, 0.25), 12.5);
});

test('exponential damp approaches target monotonically without overshoot', () => {
  let value = 0;
  for (let i = 0; i < 60; i++) {
    value = damp(value, 10, 6, 1 / 60);
    assert.ok(value > 0 && value <= 10);
  }
  assert.ok(value > 9.9, `Expected damped value close to 10, got ${value}`);
});

test('cubito carry positions form 2 symmetric rows of 3', () => {
  const positions = Array.from({ length: 6 }, (_, i) => computeCarryPosition(i, 0));
  assert.equal(positions[0].z, -positions[3].z);
  assert.equal(positions[1].x, 0);
  assert.equal(positions[4].x, 0);
  assert.ok(positions[0].x < 0 && positions[2].x > 0);
});

test('cubito dance targets form a symmetric semicircle facing the viewer', () => {
  const targets = Array.from({ length: 6 }, (_, i) => computeCubitoDanceTarget(i, 6, 5));
  // Leftmost and rightmost cubitos should mirror X and Yaw
  assert.ok(Math.abs(targets[0].x + targets[5].x) < 1e-6);
  assert.ok(Math.abs(targets[0].z - targets[5].z) < 1e-6);
  assert.ok(Math.abs(targets[0].yaw + targets[5].yaw) < 1e-6);
  // Center pair should sit behind the gift box (negative Z) while clearing the box silhouette horizontally
  assert.ok(targets[2].z < 0 && targets[3].z < 0);
  assert.ok(Math.abs(targets[2].x) > 2.0 && Math.abs(targets[3].x) > 2.0);
});

test('phase transitions guard gift opening and preserve all 6 banners & 3 letter paragraphs', () => {
  assert.equal(canTriggerGiftOpen('idle'), true);
  assert.equal(canTriggerGiftOpen('dancing'), true);
  assert.equal(canTriggerGiftOpen('carrying'), false);
  assert.equal(canTriggerGiftOpen('opening'), false);
  assert.equal(canTriggerGiftOpen('letter'), false);

  assert.equal(BANNER_MESSAGES.length, 6);
  assert.equal(LETTER_CONTENT.paragraphs.length, 3);
  assert.ok(getPhaseHintText('idle', false).length > 10);
});

test('cubito walk pose alternates left/right legs and preserves positive bob', () => {
  const pose = computeCubitoWalkPose(0.4, 0);
  assert.ok(Math.abs(pose.leftLegPitch + pose.rightLegPitch) < 1e-6);
  assert.ok(pose.bodyBob >= 0 && pose.bodyBob <= 0.2);
});

test('cubito dance pose varies across the 3 choreography styles with volume-preserving squash', () => {
  const d0 = computeCubitoDancePose(1.2, 0);
  const d1 = computeCubitoDancePose(1.2, 1);
  const d2 = computeCubitoDancePose(1.2, 2);
  assert.ok(d0.bodyY >= 0 && d1.bodyY >= 0 && d2.bodyY >= 0);
  assert.ok(Math.abs(d0.squashY * d0.squashXZ * d0.squashXZ - 1) < 1e-5);
  assert.notEqual(d0.leftArmZ, d1.leftArmZ);
});

test('butterfly flight produces finite 3D coordinates and bounded flap angle', () => {
  const sample = computeButterflyFlight(2.5, 0.5, 6, 0.4, 2, 1.1);
  assert.ok(Number.isFinite(sample.x) && Number.isFinite(sample.y) && Number.isFinite(sample.z));
  assert.ok(Math.abs(sample.wingFlap) <= 1.0);
});
