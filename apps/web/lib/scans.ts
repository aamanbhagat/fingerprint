import 'server-only';
import type { ScanResults } from '@prism/probes';
import { eq } from 'drizzle-orm';
import { getDb, scans } from './db';

export interface StoredScan {
  id: string;
  createdAt: string;
  expiresAt: string;
  score: number;
  verdict: string;
  results: ScanResults;
}

export async function getScan(id: string): Promise<StoredScan | undefined> {
  if (!/^[A-Za-z0-9_-]{6,32}$/.test(id)) return undefined;
  const db = await getDb();
  if (!db) return undefined;
  const [row] = await db.select().from(scans).where(eq(scans.id, id)).limit(1);
  if (!row || row.expiresAt < new Date()) return undefined;
  return {
    id: row.id,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    score: row.score,
    verdict: row.verdict,
    results: row.results as ScanResults,
  };
}
