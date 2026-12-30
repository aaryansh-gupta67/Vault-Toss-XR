import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import {createServer as createViteServer} from 'vite';
import {
  getLeaderboard,
  getOrCreatePlayer,
  getRecentEventsForUid,
  resetPlayerState,
  syncPlayerState,
  type PlayerSyncPayload,
} from './src/db/players.ts';
import {requireAuth, type AuthRequest} from './src/middleware/auth.ts';

const PORT = 3000;
const HOST = '0.0.0.0';

async function startServer() {
  const app = express();
  app.use(express.json({limit: '32kb'}));

  // Public non-PII leaderboard endpoint
  app.get('/api/leaderboard', async (_req, res) => {
    try {
      const leaders = await getLeaderboard(8);
      res.json({leaderboard: leaders});
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to load leaderboard';
      res.status(500).json({error: message});
    }
  });

  // Protected player profile + recent coin event ledger
  app.get('/api/player', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = (req.user!.name as string | undefined) ?? email.split('@')[0] ?? 'Player';
      const player = await getOrCreatePlayer(uid, email, displayName);
      const events = await getRecentEventsForUid(uid, 10);
      const leaderboard = await getLeaderboard(8);
      res.json({
        player: {
          displayName: player.displayName,
          totalBank: player.totalBank,
          bestRun: player.bestRun,
          bestStreak: player.bestStreak,
          coinsGrabbed: player.coinsGrabbed,
          tierLevel: player.tierLevel,
          magnetLevel: player.magnetLevel,
        },
        events,
        leaderboard,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to load player profile';
      res.status(500).json({error: message});
    }
  });

  // Protected balance & progression sync
  app.post('/api/player/sync', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = (req.user!.name as string | undefined) ?? email.split('@')[0] ?? 'Player';
      const body = (req.body ?? {}) as Partial<PlayerSyncPayload>;

      const player = await syncPlayerState(uid, email, displayName, {
        totalBank: typeof body.totalBank === 'number' ? body.totalBank : 0,
        bestRun: typeof body.bestRun === 'number' ? body.bestRun : 0,
        bestStreak: typeof body.bestStreak === 'number' ? body.bestStreak : 0,
        coinsGrabbed: typeof body.coinsGrabbed === 'number' ? body.coinsGrabbed : 0,
        tierLevel: typeof body.tierLevel === 'number' ? body.tierLevel : 0,
        magnetLevel: typeof body.magnetLevel === 'number' ? body.magnetLevel : 0,
        eventType: body.eventType,
        eventAmount: body.eventAmount,
        eventLabel: body.eventLabel,
      });

      const events = await getRecentEventsForUid(uid, 10);
      res.json({
        player: {
          displayName: player.displayName,
          totalBank: player.totalBank,
          bestRun: player.bestRun,
          bestStreak: player.bestStreak,
          coinsGrabbed: player.coinsGrabbed,
          tierLevel: player.tierLevel,
          magnetLevel: player.magnetLevel,
        },
        events,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to save balance';
      res.status(500).json({error: message});
    }
  });

  // Protected balance reset
  app.post('/api/player/reset', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const player = await resetPlayerState(uid);
      res.json({
        player: player
          ? {
              displayName: player.displayName,
              totalBank: player.totalBank,
              bestRun: player.bestRun,
              bestStreak: player.bestStreak,
              coinsGrabbed: player.coinsGrabbed,
              tierLevel: player.tierLevel,
              magnetLevel: player.magnetLevel,
            }
          : null,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unable to reset balance';
      res.status(500).json({error: message});
    }
  });

  const isProduction = process.env['NODE_ENV'] === 'production';
  if (!isProduction) {
    const vite = await createViteServer({
      server: {middlewareMode: true, hmr: false},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Vault Toss XR server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
