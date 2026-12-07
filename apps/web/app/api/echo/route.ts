import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Fallback when the Go collector is unreachable: returns the request headers
 * and client IP as seen by the web app (no TLS or HTTP/2 fingerprint).
 */
export function GET(req: Request) {
  const headers: [string, string][] = [];
  req.headers.forEach((v, k) => {
    if (!k.startsWith('x-') && k !== 'forwarded' && k !== 'via' && k !== 'cookie') headers.push([k, v]);
  });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || '127.0.0.1';
  return NextResponse.json(
    { ip: { ip, version: ip.includes(':') ? 6 : 4 }, protocol: 'unknown', headers, headerOrder: headers.map(([k]) => k), proxyHeaders: [] },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
