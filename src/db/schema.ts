import {relations} from 'drizzle-orm';
import {integer, pgTable, serial, text, timestamp} from 'drizzle-orm/pg-core';

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Player'),
  totalBank: integer('total_bank').notNull().default(0),
  bestRun: integer('best_run').notNull().default(0),
  bestStreak: integer('best_streak').notNull().default(0),
  coinsGrabbed: integer('coins_grabbed').notNull().default(0),
  tierLevel: integer('tier_level').notNull().default(0),
  magnetLevel: integer('magnet_level').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const coinEvents = pgTable('coin_events', {
  id: serial('id').primaryKey(),
  playerId: integer('player_id')
    .references(() => players.id, {onDelete: 'cascade'})
    .notNull(),
  eventType: text('event_type').notNull(),
  amount: integer('amount').notNull(),
  label: text('label').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const playersRelations = relations(players, ({many}) => ({
  coinEvents: many(coinEvents),
}));

export const coinEventsRelations = relations(coinEvents, ({one}) => ({
  player: one(players, {
    fields: [coinEvents.playerId],
    references: [players.id],
  }),
}));
