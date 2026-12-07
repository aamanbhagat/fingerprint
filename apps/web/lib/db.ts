import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import postgres from 'postgres';

export const scans = pgTable('scans', {
  id: text('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  deleteTokenHash: text('delete_token_hash').notNull(),
  score: integer('score').notNull(),
  verdict: text('verdict').notNull(),
  results: jsonb('results').notNull(),
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS scans (
  id text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  delete_token_hash text NOT NULL,
  score integer NOT NULL,
  verdict text NOT NULL,
  results jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS scans_expires_at_idx ON scans (expires_at);`;

const g = globalThis as unknown as { __prismDb?: ReturnType<typeof create> };

function create(url: string) {
  // On serverless hosts (Vercel) each instance keeps a single connection, and
  // prepared statements are off so transaction-mode poolers (Neon, Supabase,
  // pgbouncer) work.
  const client = postgres(url, {
    max: process.env.VERCEL ? 1 : 5,
    prepare: false,
    onnotice: () => undefined,
  });
  const ready = client.unsafe(SCHEMA).then(() => undefined);
  return { db: drizzle(client), ready };
}

/** Returns the database, or undefined when DATABASE_URL is not configured. */
export async function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  g.__prismDb ??= create(url);
  await g.__prismDb.ready;
  return g.__prismDb.db;
}

export const RETENTION_DAYS = Number(process.env.RETENTION_DAYS ?? 30);
