import {desc, eq} from 'drizzle-orm';
import {db} from './index.ts';
import {coinEvents, players} from './schema.ts';

export type PlayerRecord = typeof players.$inferSelect;

export interface PlayerSyncPayload {
  totalBank: number;
  bestRun: number;
  bestStreak: number;
  coinsGrabbed: number;
  tierLevel: number;
  magnetLevel: number;
  eventType?: 'grab' | 'vault' | 'bumper' | 'round_end' | 'upgrade';
  eventAmount?: number;
  eventLabel?: string;
}

const VALID_EVENT_TYPES = new Set([
  'grab',
  'vault',
  'bumper',
  'round_end',
  'upgrade',
]);

function safeInt(value: unknown, min: number, max: number, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const n = Math.floor(value);
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

export async function getOrCreatePlayer(
  uid: string,
  email: string,
  displayName?: string,
): Promise<PlayerRecord> {
  const cleanName =
    (displayName || email.split('@')[0] || 'Player').trim().slice(0, 32) || 'Player';
  try {
    const result = await db
      .insert(players)
      .values({uid, email, displayName: cleanName})
      .onConflictDoUpdate({
        target: players.uid,
        set: {email, displayName: cleanName, updatedAt: new Date()},
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database player upsert failed:', error);
    throw new Error('Unable to load player profile right now.', {cause: error});
  }
}

export async function getRecentEventsForUid(uid: string, limit = 10) {
  try {
    return await db
      .select({
        id: coinEvents.id,
        eventType: coinEvents.eventType,
        amount: coinEvents.amount,
        label: coinEvents.label,
        createdAt: coinEvents.createdAt,
      })
      .from(coinEvents)
      .innerJoin(players, eq(coinEvents.playerId, players.id))
      .where(eq(players.uid, uid))
      .orderBy(desc(coinEvents.createdAt))
      .limit(safeInt(limit, 1, 25, 10));
  } catch (error) {
    console.error('Database recent events query failed:', error);
    throw new Error('Unable to load recent coin history.', {cause: error});
  }
}

export async function syncPlayerState(
  uid: string,
  email: string,
  displayName: string,
  payload: PlayerSyncPayload,
): Promise<PlayerRecord> {
  const player = await getOrCreatePlayer(uid, email, displayName);
  const nextBank = safeInt(payload.totalBank, 0, 999_999_999, player.totalBank);
  const nextBestRun = Math.max(
    player.bestRun,
    safeInt(payload.bestRun, 0, 999_999_999, 0),
  );
  const nextBestStreak = Math.max(
    player.bestStreak,
    safeInt(payload.bestStreak, 0, 999_999, 0),
  );
  const nextGrabbed = Math.max(
    player.coinsGrabbed,
    safeInt(payload.coinsGrabbed, 0, 999_999_999, 0),
  );
  const nextTier = Math.max(player.tierLevel, safeInt(payload.tierLevel, 0, 2, 0));
  const nextMagnet = Math.max(
    player.magnetLevel,
    safeInt(payload.magnetLevel, 0, 3, 0),
  );

  try {
    const updated = await db
      .update(players)
      .set({
        totalBank: nextBank,
        bestRun: nextBestRun,
        bestStreak: nextBestStreak,
        coinsGrabbed: nextGrabbed,
        tierLevel: nextTier,
        magnetLevel: nextMagnet,
        updatedAt: new Date(),
      })
      .where(eq(players.id, player.id))
      .returning();

    if (payload.eventType && VALID_EVENT_TYPES.has(payload.eventType)) {
      const amount = safeInt(payload.eventAmount, -100_000, 100_000, 0);
      const label = (payload.eventLabel ?? '').toString().slice(0, 64);
      await db.insert(coinEvents).values({
        playerId: player.id,
        eventType: payload.eventType,
        amount,
        label,
      });
    }

    return updated[0] ?? player;
  } catch (error) {
    console.error('Database player sync failed:', error);
    throw new Error('Unable to save progress right now.', {cause: error});
  }
}

export async function resetPlayerState(uid: string): Promise<PlayerRecord | null> {
  try {
    const updated = await db
      .update(players)
      .set({
        totalBank: 0,
        tierLevel: 0,
        magnetLevel: 0,
        updatedAt: new Date(),
      })
      .where(eq(players.uid, uid))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database player reset failed:', error);
    throw new Error('Unable to reset balance right now.', {cause: error});
  }
}

export async function getLeaderboard(limit = 8) {
  try {
    return await db
      .select({
        displayName: players.displayName,
        bestRun: players.bestRun,
        coinsGrabbed: players.coinsGrabbed,
        totalBank: players.totalBank,
      })
      .from(players)
      .orderBy(desc(players.bestRun), desc(players.totalBank))
      .limit(safeInt(limit, 1, 20, 8));
  } catch (error) {
    console.error('Database leaderboard query failed:', error);
    throw new Error('Unable to load leaderboard right now.', {cause: error});
  }
}
