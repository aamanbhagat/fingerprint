import { createHash, timingSafeEqual } from 'node:crypto';
import { score } from '@prism/scoring';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, scans } from '@/lib/db';
import { getScan } from '@/lib/scans';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const scan = await getScan(id);
  if (!scan) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const report = score(scan.results, { complete: true, now: new Date(scan.createdAt) });
  const includeResults = new URL(req.url).searchParams.get('results') !== '0';
  return NextResponse.json(
    {
      id: scan.id,
      createdAt: scan.createdAt,
      expiresAt: scan.expiresAt,
      score: report.score,
      verdict: report.verdict,
      categories: report.categories,
      findings: report.findings.map(({ why, fix, ...f }) => f),
      signals: report.signals,
      results: includeResults ? scan.results : undefined,
    },
    { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'private, max-age=60' } },
  );
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await getDb();
  if (!db) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const token = req.headers.get('x-delete-token') ?? '';
  const [row] = await db.select({ hash: scans.deleteTokenHash }).from(scans).where(eq(scans.id, id)).limit(1);
  if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const given = Buffer.from(createHash('sha256').update(token).digest('hex'));
  const stored = Buffer.from(row.hash);
  if (given.length !== stored.length || !timingSafeEqual(given, stored)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  await db.delete(scans).where(eq(scans.id, id));
  return new NextResponse(null, { status: 204 });
}
