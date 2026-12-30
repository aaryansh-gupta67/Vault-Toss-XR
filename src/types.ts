export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ProjectileKind = 'coin' | 'ingot' | 'gem' | 'star';

export type VaultId = 'left' | 'center' | 'right';

export type UpgradeId = 'tier' | 'magnet' | 'fever';

export type CollectibleKind = 'gold' | 'emerald' | 'crown';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface ProjectileSpec {
  kind: ProjectileKind;
  label: string;
  baseValue: number;
  radius: number;
  mass: number;
  restitution: number;
  friction: number;
  accentColor: number;
}

export interface CollectibleSpec {
  kind: CollectibleKind;
  label: string;
  baseValue: number;
  radius: number;
  colorHex: number;
}

export interface VaultSpec {
  id: VaultId;
  label: string;
  multiplier: number;
  colorHex: number;
  position: Vec3Like;
  catchRadius: number;
}

export interface PersistentSave {
  totalBank: number;
  bestRun: number;
  bestStreak: number;
  coinsGrabbed: number;
  tierLevel: number; // 0 = Coin, 1 = Ingot, 2 = Gem
  magnetLevel: number; // 0..3
  muted: boolean;
}

export interface LeaderboardEntry {
  displayName: string;
  bestRun: number;
  coinsGrabbed: number;
  totalBank: number;
}

export interface CoinLedgerEvent {
  id: number;
  eventType: string;
  amount: number;
  label: string;
  createdAt: string;
}

export interface RunSnapshot {
  earned: number;
  totalBank: number;
  bestRun: number;
  hits: number;
  throws: number;
  coinsGrabbedInRun: number;
  maxStreak: number;
  bestStreak: number;
  bumperHits: number;
  jackpots: number;
  isNewBest: boolean;
}

export interface HudState {
  phase: GamePhase;
  runEarned: number;
  totalBank: number;
  bestRun: number;
  coinsGrabbed: number;
  timeRemaining: number;
  roundDuration: number;
  streak: number;
  maxStreak: number;
  comboMultiplier: number;
  feverRemaining: number;
  tierLevel: number;
  magnetLevel: number;
  nextTierCost: number | null;
  nextMagnetCost: number | null;
  feverCost: number;
  activeKind: ProjectileKind;
  powerCharge: number;
  muted: boolean;
  vrMode: boolean;
  handTrackingActive: boolean;
  playerName: string | null;
  isSignedIn: boolean;
  authBusy: boolean;
  authError: string;
  leaderboardOpen: boolean;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  lastRewardText: string;
  lastRewardSeq: number;
  runSnapshot: RunSnapshot | null;
}

export interface ScoreEventResult {
  totalAward: number;
  baseValue: number;
  vaultMultiplier: number;
  comboMultiplier: number;
  feverMultiplier: number;
  isJackpot: boolean;
  newStreak: number;
  triggeredFever: boolean;
}
