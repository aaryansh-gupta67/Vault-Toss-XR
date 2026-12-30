import type {CoinLedgerEvent, LeaderboardEntry, PersistentSave} from '../types';
import {authFetch} from '../lib/firebase';

export interface ServerPlayerPayload {
  displayName: string;
  totalBank: number;
  bestRun: number;
  bestStreak: number;
  coinsGrabbed: number;
  tierLevel: number;
  magnetLevel: number;
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  const res = await fetch('/api/leaderboard');
  if (!res.ok) throw new Error('Unable to load leaderboard.');
  const data = (await res.json()) as {leaderboard?: LeaderboardEntry[]};
  return Array.isArray(data.leaderboard) ? data.leaderboard : [];
}

export async function fetchPlayerProfile(): Promise<{
  player: ServerPlayerPayload;
  events: CoinLedgerEvent[];
  leaderboard: LeaderboardEntry[];
}> {
  const res = await authFetch('/api/player');
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(errBody.error || 'Unable to load player profile.');
  }
  return res.json();
}

export async function syncPlayerToServer(params: {
  save: PersistentSave;
  eventType?: 'grab' | 'vault' | 'bumper' | 'round_end' | 'upgrade';
  eventAmount?: number;
  eventLabel?: string;
}): Promise<ServerPlayerPayload> {
  const res = await authFetch('/api/player/sync', {
    method: 'POST',
    body: JSON.stringify({
      totalBank: params.save.totalBank,
      bestRun: params.save.bestRun,
      bestStreak: params.save.bestStreak,
      coinsGrabbed: params.save.coinsGrabbed,
      tierLevel: params.save.tierLevel,
      magnetLevel: params.save.magnetLevel,
      eventType: params.eventType,
      eventAmount: params.eventAmount,
      eventLabel: params.eventLabel,
    }),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(errBody.error || 'Unable to save progress.');
  }
  const data = (await res.json()) as {player: ServerPlayerPayload};
  return data.player;
}

export async function resetPlayerOnServer(): Promise<ServerPlayerPayload | null> {
  const res = await authFetch('/api/player/reset', {method: 'POST'});
  if (!res.ok) throw new Error('Unable to reset balance.');
  const data = (await res.json()) as {player: ServerPlayerPayload | null};
  return data.player;
}
