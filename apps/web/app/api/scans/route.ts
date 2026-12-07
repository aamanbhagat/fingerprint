import { createHash } from 'node:crypto';
import type { ScanResults } from '@prism/probes';
import { ALL_PROBES } from '@prism/probes';
import { score } from '@prism/scoring';
import { lt } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { NextResponse } from 'next/server';
import { RETENTION_DAYS, getDb, scans } from '@/lib/db';
import { allow, clientIp } from '@/lib/ratelimit';

const MAX_BYTES = 512 * 1024;
const KNOWN = new Set(ALL_PROBES.map((p) => p.id));

function sanitize(input: unknown): ScanResults | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const out: ScanResults = {};
  for (const [id, r] of Object.entries(input as Record<string, any>)) {
    if (!KNOWN.has(id) || !r || typeof r !== 'object') continue;
    if (!['ok', 'error', 'timeout', 'unsupported'].includes(r.status)) continue;
    out[id] = { id, status: r.status, data: r.data, error: typeof r.error === 'string' ? r.error.slice(0, 500) : undefined, durationMs: Number(r.durationMs) || 0 };
  }
  return Object.keys(out).length ? out : undefined;
}

export async function POST(req: Request) {
  const db = await getDb();
  if (!db) return NextResponse.json({ error: 'Sharing is not enabled on this server' }, { status: 503 });
  if (!allow(`save:${clientIp(req.headers)}`, 10)) return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  let body: any;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const results = sanitize(body?.results);
  if (!results) return NextResponse.json({ error: 'No scan results' }, { status: 400 });

  const createdAt = new Date(Math.min(Date.now(), Number(body.createdAt) || Date.now()));
  let report: ReturnType<typeof score>;
  try {
    report = score(results, { complete: true, now: createdAt });
  } catch {
    return NextResponse.json({ error: 'Scan results are malformed' }, { status: 400 });
  }
  const id = nanoid(10);
  const deleteToken = nanoid(24);
  const expiresAt = new Date(Date.now() + RETENTION_DAYS * 86_400_000);
  await db.delete(scans).where(lt(scans.expiresAt, new Date())); // lazy retention sweep
  await db.insert(scans).values({
    id,
    createdAt,
    expiresAt,
    deleteTokenHash: createHash('sha256').update(deleteToken).digest('hex'),
    score: report.score,
    verdict: report.verdict,
    results,
  });
  return NextResponse.json({ id, deleteToken, expiresAt: expiresAt.toISOString(), score: report.score, verdict: report.verdict }, { status: 201 });
}
