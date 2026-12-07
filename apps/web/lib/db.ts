import 'server-only';
import { drizzle } from 'drizzle-orm/postgres-js';
import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import { databaseUrl, onWorkers } from './runtime';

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

const g = globalThis as unknown as {
  __prismDb?: ReturnType<typeof create>;
  __prismSchemaReady?: boolean;
};

function create(url: string) {
  // On serverless hosts each instance keeps a single connection, and prepared
  // statements are off so transaction-mode poolers (Neon, Supabase, pgbouncer,
  // Hyperdrive) work.
  const client = postgres(url, {
    max: process.env.VERCEL || onWorkers() ? 1 : 5,
    prepare: false,
    fetch_types: false,
    onnotice: () => undefined,
  });
  const ready = g.__prismSchemaReady
    ? Promise.resolve()
    : client.unsafe(SCHEMA).then(() => {
        g.__prismSchemaReady = true;
      });
  return { db: drizzle(client), ready };
}

/** Returns the database, or undefined when no database is configured. */
export async function getDb() {
  const url = databaseUrl();
  if (!url) return undefined;
  // Workers cannot reuse a socket opened by another request, so there each
  // request gets its own client (cheap behind Hyperdrive). Elsewhere it is shared.
  const conn = onWorkers() ? create(url) : (g.__prismDb ??= create(url));
  try {
    await conn.ready;
  } catch (err) {
    if (conn === g.__prismDb) g.__prismDb = undefined;
    throw err;
  }
  return conn.db;
}

export const RETENTION_DAYS = Number(process.env.RETENTION_DAYS ?? 30);
