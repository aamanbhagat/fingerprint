import type { Probe } from '../types';
import { UnsupportedError } from '../types';
import { sleep } from '../util';

export interface DnsResolver {
  ip: string;
  country?: string;
  countryCode?: string;
  asn?: number;
  org?: string;
  ecs?: string;
}

export interface DnsLeakData {
  resolvers: DnsResolver[];
  tokens: number;
}

const token = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 16);

export const dnsLeakProbe: Probe<DnsLeakData> = {
  id: 'dnsLeak',
  title: 'DNS leak',
  timeoutMs: 9000,
  async collect(ctx) {
    if (!ctx.collectorUrl || !ctx.dnsLeakZone) throw new UnsupportedError('DNS leak test is not configured on this server');
    const tokens = Array.from({ length: 4 }, token);
    // Each unique hostname forces a fresh lookup through the visitor's resolver chain.
    // We don't care whether the fetch succeeds, only that DNS resolution happens.
    await Promise.all(
      tokens.map((t) =>
        fetch(`https://${t}.${ctx.dnsLeakZone}/`, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(4000) }).catch(() => undefined),
      ),
    );
    await sleep(500);
    const results = await Promise.all(
      tokens.map((t) =>
        fetch(`${ctx.collectorUrl}/v1/dns/${t}`, { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : { resolvers: [] }))
          .catch(() => ({ resolvers: [] })),
      ),
    );
    const byIp = new Map<string, DnsResolver>();
    for (const r of results) for (const res of r.resolvers ?? []) byIp.set(res.ip, res);
    return { resolvers: [...byIp.values()], tokens: tokens.length };
  },
};
