import type {
  CollectibleKind,
  CollectibleSpec,
  GamePhase,
  PersistentSave,
  ProjectileKind,
  ProjectileSpec,
  RunSnapshot,
  ScoreEventResult,
  UpgradeId,
  VaultId,
  VaultSpec,
  Vec3Like,
} from '../types';

export const ROUND_DURATION_SECONDS = 60;
export const FEVER_DURATION_SECONDS = 12;
export const FEVER_COST = 150;
export const BUMPER_BONUS_VALUE = 5;
export const MAX_BUMPER_HITS_PER_THROW = 4;
export const SAVE_STORAGE_KEY = 'vault_toss_xr_save_v1';

export const TIER_UPGRADE_COSTS: readonly number[] = [120, 320]; // 0->1 (Ingot), 1->2 (Gem)
export const MAGNET_UPGRADE_COSTS: readonly number[] = [80, 200, 450]; // 0->1, 1->2, 2->3

export const PROJECTILE_SPECS: Record<ProjectileKind, ProjectileSpec> = {
  coin: {
    kind: 'coin',
    label: 'Brass Coin',
    baseValue: 10,
    radius: 0.042,
    mass: 0.35,
    restitution: 0.45,
    friction: 0.38,
    accentColor: 0xe6b450,
  },
  ingot: {
    kind: 'ingot',
    label: 'Gold Ingot',
    baseValue: 25,
    radius: 0.048,
    mass: 0.65,
    restitution: 0.28,
    friction: 0.46,
    accentColor: 0xf4c95d,
  },
  gem: {
    kind: 'gem',
    label: 'Emerald Gem',
    baseValue: 50,
    radius: 0.044,
    mass: 0.42,
    restitution: 0.58,
    friction: 0.25,
    accentColor: 0x35c98e,
  },
  star: {
    kind: 'star',
    label: 'Jackpot Star',
    baseValue: 100,
    radius: 0.05,
    mass: 0.38,
    restitution: 0.52,
    friction: 0.22,
    accentColor: 0xffd75e,
  },
};

export const VAULT_SPECS: Record<VaultId, VaultSpec> = {
  left: {
    id: 'left',
    label: 'Precision Slot',
    multiplier: 2,
    colorHex: 0x4ea8de,
    position: {x: -0.44, y: 0.08, z: -0.34},
    catchRadius: 0.145,
  },
  center: {
    id: 'center',
    label: 'Crown Jackpot',
    multiplier: 5,
    colorHex: 0xf5c451,
    position: {x: 0, y: 0.24, z: -0.42},
    catchRadius: 0.135,
  },
  right: {
    id: 'right',
    label: 'Vault Hopper',
    multiplier: 3,
    colorHex: 0x35c98e,
    position: {x: 0.44, y: 0.08, z: -0.34},
    catchRadius: 0.155,
  },
};

export const COLLECTIBLE_SPECS: Record<CollectibleKind, CollectibleSpec> = {
  gold: {
    kind: 'gold',
    label: 'Gold Coin',
    baseValue: 15,
    radius: 0.052,
    colorHex: 0xffd25a,
  },
  emerald: {
    kind: 'emerald',
    label: 'Emerald Token',
    baseValue: 35,
    radius: 0.054,
    colorHex: 0x35d694,
  },
  crown: {
    kind: 'crown',
    label: 'Crown Coin',
    baseValue: 75,
    radius: 0.058,
    colorHex: 0xff9f43,
  },
};

export const DEFAULT_SAVE: PersistentSave = {
  totalBank: 0,
  bestRun: 0,
  bestStreak: 0,
  coinsGrabbed: 0,
  tierLevel: 0,
  magnetLevel: 0,
  muted: false,
};

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function sanitizeSave(raw: unknown): PersistentSave {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_SAVE};
  const data = raw as Partial<PersistentSave>;
  const safeInt = (val: unknown, min: number, max: number, fallback: number) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return clamp(Math.floor(val), min, max);
  };
  return {
    totalBank: safeInt(data.totalBank, 0, 999_999_999, 0),
    bestRun: safeInt(data.bestRun, 0, 999_999_999, 0),
    bestStreak: safeInt(data.bestStreak, 0, 999_999, 0),
    coinsGrabbed: safeInt(data.coinsGrabbed, 0, 999_999_999, 0),
    tierLevel: safeInt(data.tierLevel, 0, TIER_UPGRADE_COSTS.length, 0),
    magnetLevel: safeInt(data.magnetLevel, 0, MAGNET_UPGRADE_COSTS.length, 0),
    muted: Boolean(data.muted),
  };
}

export function calculateCollectibleReward(
  kind: CollectibleKind,
  feverRemaining: number,
): number {
  const base = COLLECTIBLE_SPECS[kind].baseValue;
  return feverRemaining > 0 ? base * 2 : base;
}

export function pickCollectibleKind(roll: number): CollectibleKind {
  if (roll >= 0.86) return 'crown';
  if (roll >= 0.54) return 'emerald';
  return 'gold';
}

export function mergePlayerSaves(
  local: PersistentSave,
  remote: Partial<PersistentSave>,
): PersistentSave {
  const cleanRemote = sanitizeSave(remote);
  return {
    totalBank: Math.max(local.totalBank, cleanRemote.totalBank),
    bestRun: Math.max(local.bestRun, cleanRemote.bestRun),
    bestStreak: Math.max(local.bestStreak, cleanRemote.bestStreak),
    coinsGrabbed: Math.max(local.coinsGrabbed, cleanRemote.coinsGrabbed),
    tierLevel: Math.max(local.tierLevel, cleanRemote.tierLevel),
    magnetLevel: Math.max(local.magnetLevel, cleanRemote.magnetLevel),
    muted: local.muted,
  };
}

export function getComboMultiplier(streak: number): number {
  const safeStreak = Math.max(0, Math.floor(streak));
  const steps = Math.floor(safeStreak / 3);
  return Math.min(2.5, 1 + steps * 0.25);
}

export function getActiveProjectileKind(
  tierLevel: number,
  streak: number,
  feverActive: boolean,
  throwIndex: number,
): ProjectileKind {
  // Reward hot streaks & Golden Fever with occasional Jackpot Stars!
  if ((feverActive || streak >= 5) && throwIndex > 0 && throwIndex % 3 === 0) {
    return 'star';
  }
  if (tierLevel >= 2) return 'gem';
  if (tierLevel === 1) return 'ingot';
  return 'coin';
}

export function getNextTierCost(tierLevel: number): number | null {
  if (tierLevel < 0 || tierLevel >= TIER_UPGRADE_COSTS.length) return null;
  return TIER_UPGRADE_COSTS[tierLevel];
}

export function getNextMagnetCost(magnetLevel: number): number | null {
  if (magnetLevel < 0 || magnetLevel >= MAGNET_UPGRADE_COSTS.length) return null;
  return MAGNET_UPGRADE_COSTS[magnetLevel];
}

export function getUpgradeCost(
  id: UpgradeId,
  tierLevel: number,
  magnetLevel: number,
  feverRemaining: number,
): number | null {
  if (id === 'tier') return getNextTierCost(tierLevel);
  if (id === 'magnet') return getNextMagnetCost(magnetLevel);
  if (id === 'fever') return feverRemaining > 0.5 ? null : FEVER_COST;
  return null;
}

export function canPurchaseUpgrade(
  id: UpgradeId,
  bank: number,
  tierLevel: number,
  magnetLevel: number,
  feverRemaining: number,
): boolean {
  const cost = getUpgradeCost(id, tierLevel, magnetLevel, feverRemaining);
  if (cost === null) return false;
  return bank >= cost;
}

export function calculateVaultScore(
  kind: ProjectileKind,
  vaultId: VaultId,
  previousStreak: number,
  feverRemaining: number,
): ScoreEventResult {
  const spec = PROJECTILE_SPECS[kind];
  const vault = VAULT_SPECS[vaultId];
  const newStreak = Math.max(0, previousStreak) + 1;
  const comboMultiplier = getComboMultiplier(newStreak);
  const feverMultiplier = feverRemaining > 0 ? 2 : 1;
  const totalAward = Math.round(
    spec.baseValue * vault.multiplier * comboMultiplier * feverMultiplier,
  );
  const isJackpot = vaultId === 'center' || kind === 'star';
  const triggeredFever = feverRemaining <= 0 && newStreak > 0 && newStreak % 5 === 0;

  return {
    totalAward,
    baseValue: spec.baseValue,
    vaultMultiplier: vault.multiplier,
    comboMultiplier,
    feverMultiplier,
    isJackpot,
    newStreak,
    triggeredFever,
  };
}

export function calculateBumperBonus(
  hitCountOnThrow: number,
  feverRemaining: number,
): number {
  if (hitCountOnThrow >= MAX_BUMPER_HITS_PER_THROW) return 0;
  return feverRemaining > 0 ? BUMPER_BONUS_VALUE * 2 : BUMPER_BONUS_VALUE;
}

export function getMagnetPullStrength(magnetLevel: number): number {
  const level = clamp(Math.floor(magnetLevel), 0, MAGNET_UPGRADE_COSTS.length);
  return level * 1.15; // N / kg acceleration scale toward target
}

/**
 * Computes an initial ballistic launch velocity so a projectile tossed from
 * `origin` reaches `target` with a pleasing arcade arc under `gravity`.
 */
export function computeArcVelocity(
  origin: Vec3Like,
  target: Vec3Like,
  flightTime: number,
  gravityY: number,
): Vec3Like {
  const t = clamp(flightTime, 0.28, 1.35);
  return {
    x: (target.x - origin.x) / t,
    y: (target.y - origin.y - 0.5 * gravityY * t * t) / t,
    z: (target.z - origin.z) / t,
  };
}

export function sampleArcPoints(
  origin: Vec3Like,
  velocity: Vec3Like,
  gravityY: number,
  steps: number,
  totalTime: number,
): Vec3Like[] {
  const count = Math.max(2, Math.floor(steps));
  const points: Vec3Like[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / (count - 1)) * totalTime;
    points.push({
      x: origin.x + velocity.x * t,
      y: origin.y + velocity.y * t + 0.5 * gravityY * t * t,
      z: origin.z + velocity.z * t,
    });
  }
  return points;
}

export function createRunSnapshot(params: {
  earned: number;
  totalBank: number;
  previousBestRun: number;
  hits: number;
  throws: number;
  coinsGrabbedInRun?: number;
  maxStreak: number;
  previousBestStreak: number;
  bumperHits: number;
  jackpots: number;
}): RunSnapshot {
  const isNewBest = params.earned > params.previousBestRun;
  return {
    earned: Math.round(params.earned),
    totalBank: Math.round(params.totalBank),
    bestRun: Math.round(Math.max(params.previousBestRun, params.earned)),
    hits: params.hits,
    throws: params.throws,
    coinsGrabbedInRun: params.coinsGrabbedInRun ?? 0,
    maxStreak: params.maxStreak,
    bestStreak: Math.max(params.previousBestStreak, params.maxStreak),
    bumperHits: params.bumperHits,
    jackpots: params.jackpots,
    isNewBest,
  };
}

export function canTransitionPhase(from: GamePhase, to: GamePhase): boolean {
  if (from === to) return false;
  if (from === 'title') return to === 'playing';
  if (from === 'playing') return to === 'paused' || to === 'gameover' || to === 'title';
  if (from === 'paused') return to === 'playing' || to === 'title';
  if (from === 'gameover') return to === 'playing' || to === 'title';
  return false;
}

export function formatMoney(amount: number): string {
  const value = Math.round(Number.isFinite(amount) ? amount : 0);
  return `$${value.toLocaleString('en-US')}`;
}
