import { NextResponse } from 'next/server';
import { cloudflareRequestCf } from '@/lib/runtime';

export const dynamic = 'force-dynamic';

const HIDDEN = new Set(['forwarded', 'via', 'cookie', 'true-client-ip']);

/**
 * Fallback when the Go collector is unreachable: returns the request headers
 * and client IP as seen by the web app (no TLS or HTTP/2 fingerprint). On
 * Cloudflare Workers it also returns Cloudflare's own IP geolocation.
 */
function countryName(code: unknown): string | undefined {
  if (typeof code !== 'string' || code.length !== 2) return undefined;
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
  } catch {
    return code;
  }
}

export function GET(req: Request) {
  const headers: [string, string][] = [];
  req.headers.forEach((v, k) => {
    if (!k.startsWith('x-') && !k.startsWith('cf-') && !HIDDEN.has(k)) headers.push([k, v]);
  });
  const ip =
    req.headers.get('cf-connecting-ip') ||
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1';
  const cf = cloudflareRequestCf();
  const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
  const num = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v));
  const geo = cf
    ? {
        countryCode: str(cf.country),
        country: countryName(cf.country),
        region: str(cf.region),
        city: str(cf.city),
        postal: str(cf.postalCode),
        latitude: num(cf.latitude),
        longitude: num(cf.longitude),
        timeZone: str(cf.timezone),
        asn: num(cf.asn),
        org: str(cf.asOrganization),
        provider: 'cloudflare',
      }
    : {};
  return NextResponse.json(
    {
      ip: { ip, version: ip.includes(':') ? 6 : 4, ...geo },
      protocol: typeof cf?.httpProtocol === 'string' ? cf.httpProtocol : 'unknown',
      headers,
      headerOrder: headers.map(([k]) => k),
      proxyHeaders: [],
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
