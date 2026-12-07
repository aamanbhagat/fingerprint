import 'server-only';
import { databaseUrl } from './runtime';

/** Runtime configuration exposed to the browser (read per request, not baked in at build). */
export interface PublicConfig {
  collectorUrl?: string;
  dnsLeakZone?: string;
  stunUrl?: string;
  sharingEnabled: boolean;
  siteUrl: string;
}

export function getPublicConfig(): PublicConfig {
  return {
    collectorUrl: process.env.COLLECTOR_URL?.replace(/\/$/, '') || undefined,
    dnsLeakZone: process.env.DNS_LEAK_ZONE || undefined,
    stunUrl: process.env.STUN_URL || undefined,
    sharingEnabled: !!databaseUrl(),
    siteUrl: process.env.SITE_URL?.replace(/\/$/, '') || 'http://localhost:3000',
  };
}
