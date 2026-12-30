import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUMPER_BONUS_VALUE,
  FEVER_COST,
  MAX_BUMPER_HITS_PER_THROW,
  calculateBumperBonus,
  calculateVaultScore,
  canPurchaseUpgrade,
  canTransitionPhase,
  computeArcVelocity,
  createRunSnapshot,
  formatMoney,
  getActiveProjectileKind,
  getComboMultiplier,
  getMagnetPullStrength,
  getNextMagnetCost,
  getNextTierCost,
  sampleArcPoints,
  sanitizeSave,
} from './rules';

test('combo multiplier scales every 3 hits and caps at 2.5x', () => {
  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(2), 1);
  assert.equal(getComboMultiplier(3), 1.25);
  assert.equal(getComboMultiplier(6), 1.5);
  assert.equal(getComboMultiplier(30), 2.5);
});

test('calculateVaultScore computes multipliers, jackpots, and fever trigger', () => {
  const normal = calculateVaultScore('coin', 'left', 0, 0);
  assert.equal(normal.totalAward, 20); // $10 * 2x * 1 * 1
  assert.equal(normal.isJackpot, false);
  assert.equal(normal.newStreak, 1);
  assert.equal(normal.triggeredFever, false);

  const feverTrigger = calculateVaultScore('coin', 'center', 4, 0);
  assert.equal(feverTrigger.newStreak, 5);
  assert.equal(feverTrigger.comboMultiplier, 1.25);
  assert.equal(feverTrigger.totalAward, Math.round(10 * 5 * 1.25));
  assert.equal(feverTrigger.isJackpot, true);
  assert.equal(feverTrigger.triggeredFever, true);

  const gemFever = calculateVaultScore('gem', 'center', 5, 8);
  assert.equal(gemFever.feverMultiplier, 2);
  assert.equal(gemFever.totalAward, Math.round(50 * 5 * 1.5 * 2));
  assert.equal(gemFever.triggeredFever, false);
});

test('bumper bonus respects per-throw cap and fever doubling', () => {
  assert.equal(calculateBumperBonus(0, 0), BUMPER_BONUS_VALUE);
  assert.equal(calculateBumperBonus(2, 5), BUMPER_BONUS_VALUE * 2);
  assert.equal(calculateBumperBonus(MAX_BUMPER_HITS_PER_THROW, 5), 0);
});

test('projectile progression unlocks ingot, gem, and jackpot star during fever', () => {
  assert.equal(getActiveProjectileKind(0, 0, false, 1), 'coin');
  assert.equal(getActiveProjectileKind(1, 0, false, 1), 'ingot');
  assert.equal(getActiveProjectileKind(2, 0, false, 1), 'gem');
  assert.equal(getActiveProjectileKind(0, 5, false, 3), 'star');
  assert.equal(getActiveProjectileKind(1, 1, true, 6), 'star');
});

test('upgrade availability and magnet pull strength validate cleanly', () => {
  assert.equal(getNextTierCost(0), 120);
  assert.equal(getNextTierCost(1), 320);
  assert.equal(getNextTierCost(2), null);
  assert.equal(getNextMagnetCost(0), 80);
  assert.equal(getNextMagnetCost(3), null);

  assert.equal(canPurchaseUpgrade('tier', 119, 0, 0, 0), false);
  assert.equal(canPurchaseUpgrade('tier', 120, 0, 0, 0), true);
  assert.equal(canPurchaseUpgrade('tier', 999, 2, 0, 0), false);
  assert.equal(canPurchaseUpgrade('fever', FEVER_COST, 0, 0, 0), true);
  assert.equal(canPurchaseUpgrade('fever', FEVER_COST, 0, 0, 6), false);

  assert.equal(getMagnetPullStrength(0), 0);
  assert.ok(getMagnetPullStrength(2) > getMagnetPullStrength(1));
  assert.equal(getMagnetPullStrength(99), getMagnetPullStrength(3));
});

test('arc velocity lands projectile at target after flightTime', () => {
  const origin = {x: 0, y: 0.2, z: 0.4};
  const target = {x: 0.35, y: 0.24, z: -0.42};
  const g = -9.81;
  const t = 0.6;
  const vel = computeArcVelocity(origin, target, t, g);
  const pts = sampleArcPoints(origin, vel, g, 11, t);
  const end = pts[pts.length - 1];
  assert.ok(Math.abs(end.x - target.x) < 1e-6);
  assert.ok(Math.abs(end.y - target.y) < 1e-6);
  assert.ok(Math.abs(end.z - target.z) < 1e-6);
});

test('sanitizeSave rejects invalid or negative fields', () => {
  const clean = sanitizeSave({
    totalBank: -500,
    bestRun: 420.9,
    bestStreak: Number.NaN,
    tierLevel: 99,
    magnetLevel: -2,
    muted: 1,
  });
  assert.equal(clean.totalBank, 0);
  assert.equal(clean.bestRun, 420);
  assert.equal(clean.bestStreak, 0);
  assert.equal(clean.tierLevel, 2);
  assert.equal(clean.magnetLevel, 0);
  assert.equal(clean.muted, true);
});

test('phase transitions and run snapshots enforce rules', () => {
  assert.equal(canTransitionPhase('title', 'playing'), true);
  assert.equal(canTransitionPhase('title', 'paused'), false);
  assert.equal(canTransitionPhase('playing', 'paused'), true);
  assert.equal(canTransitionPhase('paused', 'playing'), true);
  assert.equal(canTransitionPhase('playing', 'gameover'), true);
  assert.equal(canTransitionPhase('gameover', 'playing'), true);

  const snap = createRunSnapshot({
    earned: 350,
    totalBank: 800,
    previousBestRun: 300,
    hits: 9,
    throws: 12,
    maxStreak: 5,
    previousBestStreak: 4,
    bumperHits: 6,
    jackpots: 2,
  });
  assert.equal(snap.isNewBest, true);
  assert.equal(snap.bestRun, 350);
  assert.equal(snap.bestStreak, 5);
  assert.equal(formatMoney(1250.4), '$1,250');
});

test('collectible grab rewards double during fever and pick tiers accurately', async () => {
  const {calculateCollectibleReward, mergePlayerSaves, pickCollectibleKind} =
    await import('./rules');
  assert.equal(calculateCollectibleReward('gold', 0), 15);
  assert.equal(calculateCollectibleReward('emerald', 0), 35);
  assert.equal(calculateCollectibleReward('crown', 0), 75);
  assert.equal(calculateCollectibleReward('gold', 5), 30);
  assert.equal(calculateCollectibleReward('crown', 8), 150);

  assert.equal(pickCollectibleKind(0.1), 'gold');
  assert.equal(pickCollectibleKind(0.65), 'emerald');
  assert.equal(pickCollectibleKind(0.95), 'crown');

  const merged = mergePlayerSaves(
    {
      totalBank: 200,
      bestRun: 120,
      bestStreak: 4,
      coinsGrabbed: 5,
      tierLevel: 1,
      magnetLevel: 0,
      muted: true,
    },
    {
      totalBank: 150,
      bestRun: 400,
      bestStreak: 2,
      coinsGrabbed: 12,
      tierLevel: 0,
      magnetLevel: 2,
    },
  );
  assert.equal(merged.totalBank, 200);
  assert.equal(merged.bestRun, 400);
  assert.equal(merged.coinsGrabbed, 12);
  assert.equal(merged.tierLevel, 1);
  assert.equal(merged.magnetLevel, 2);
  assert.equal(merged.muted, true);
});
