import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface IpIntel {
  ip: string;
  version?: 4 | 6;
  country?: string;
  countryCode?: string;
  region?: string;
  city?: string;
  postal?: string;
  latitude?: number;
  longitude?: number;
  accuracyRadiusKm?: number;
  timeZone?: string;
  /** Time zone inferred from country + coordinates (the IP database has none, e.g. DB-IP Lite). */
  timeZoneEstimated?: boolean;
  asn?: number;
  org?: string;
  isDatacenter?: boolean;
  isVpn?: boolean;
  isTor?: boolean;
  isProxy?: boolean;
  provider?: string;
}

export interface TlsFingerprint {
  version: string;
  ja3: string;
  ja3Hash: string;
  ja3n: string;
  ja3nHash: string;
  ja4: string;
  ciphers: number[];
  extensions: number[];
  curves: number[];
  signatureAlgorithms: number[];
  alpn: string[];
  sni: string;
  grease: boolean;
  supportedVersions: string[];
  family?: string;
}

export interface Http2Fingerprint {
  akamai: string;
  akamaiHash: string;
  settings: [number, number][];
  windowUpdate: number;
  priorityFrames: number;
  pseudoHeaderOrder: string[];
  family?: string;
}

export interface CollectorData {
  ip: IpIntel;
  protocol: string;
  tls?: TlsFingerprint;
  http2?: Http2Fingerprint;
  headers: [string, string][];
  headerOrder: string[];
  proxyHeaders: string[];
  source: 'collector' | 'echo';
  dnsLeakZone?: string;
}

export const collectorProbe: Probe<CollectorData> = {
  id: 'collector',
  title: 'Network fingerprint',
  timeoutMs: 6000,
  async collect(ctx) {
    if (ctx.collectorUrl) {
      try {
        const r = await fetch(`${ctx.collectorUrl}/v1/fingerprint`, { cache: 'no-store', credentials: 'omit' });
        if (r.ok) return { ...(await r.json()), source: 'collector' };
      } catch {
        /* fall back */
      }
    }
    if (ctx.echoUrl) {
      const r = await fetch(ctx.echoUrl, { cache: 'no-store' });
      if (r.ok) return { ...(await r.json()), source: 'echo' };
    }
    throw new UnsupportedError('Network collector is unreachable');
  },
};
