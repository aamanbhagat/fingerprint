import type {
  CollectorData,
  IntlData,
  NavigatorData,
  ScanResults,
  ScreenData,
  WebGLData,
} from '@prism/probes';
import { BROWSER_LABEL, OS_LABEL, parseUA } from '@prism/scoring';
import { Clock, Cpu, Globe2, Languages, Monitor, Network } from 'lucide-react';
import { flag } from '@/lib/format';

const get = <T,>(r: ScanResults, id: string) =>
  r[id]?.status === 'ok' ? (r[id].data as T) : undefined;

export function QuickFacts({ results }: { results: ScanResults }) {
  const col = get<CollectorData>(results, 'collector');
  const nav = get<NavigatorData>(results, 'navigator');
  const intl = get<IntlData>(results, 'intl');
  const scr = get<ScreenData>(results, 'screen');
  const gl = get<WebGLData>(results, 'webgl');
  const ua = nav ? parseUA(nav.userAgent) : undefined;
  const loc = col?.ip ? [col.ip.city, col.ip.country].filter(Boolean).join(', ') : undefined;
  const facts = [
    {
      icon: Network,
      label: 'IP address',
      value: col?.ip.ip,
      sub: col?.ip.org ? `${col.ip.asn ? `AS${col.ip.asn} ` : ''}${col.ip.org}` : undefined,
      mono: true,
      pending: !results.collector,
    },
    {
      icon: Globe2,
      label: 'Location',
      value: loc ? `${flag(col?.ip.countryCode)} ${loc}` : col ? 'Unknown' : undefined,
      sub: col?.ip.timeZone
        ? `${col.ip.timeZone}${col.ip.timeZoneEstimated ? ' (est.)' : ''}`
        : undefined,
      pending: !results.collector,
    },
    {
      icon: Monitor,
      label: 'Browser',
      value: ua ? `${BROWSER_LABEL[ua.browser]} ${ua.major ?? ''}`.trim() : undefined,
      sub: ua?.os ? `${OS_LABEL[ua.os]}${ua.osVersion ? ` ${ua.osVersion}` : ''}` : undefined,
      pending: !results.navigator,
    },
    {
      icon: Clock,
      label: 'Time zone',
      value: intl?.timeZone,
      sub: intl
        ? `UTC${intl.dateOffset <= 0 ? '+' : '−'}${Math.abs(intl.dateOffset) / 60}`
        : undefined,
      pending: !results.intl,
    },
    {
      icon: Languages,
      label: 'Language',
      value: nav?.languages[0] ?? nav?.language,
      sub: nav?.languages.slice(1).join(', ') || undefined,
      pending: !results.navigator,
    },
    {
      icon: Cpu,
      label: 'Hardware',
      value: scr ? `${scr.width}×${scr.height} @${scr.devicePixelRatio}x` : undefined,
      sub: gl?.unmaskedRenderer ?? gl?.renderer,
      pending: !results.screen,
    },
  ];
  return (
    <div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {facts.map((f) => (
          <div key={f.label} className="flex min-w-0 gap-3">
            <f.icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
            <div className="min-w-0">
              <dt className="text-xs text-zinc-500">{f.label}</dt>
              <dd
                className={`truncate font-medium ${f.mono ? 'font-mono text-[15px]' : ''}`}
                title={f.value}
              >
                {f.pending ? (
                  <span className="skeleton inline-block h-4 w-28 align-middle" />
                ) : (
                  (f.value ?? '—')
                )}
              </dd>
              {f.sub && (
                <dd className="truncate text-xs text-zinc-500" title={f.sub}>
                  {f.sub}
                </dd>
              )}
            </div>
          </div>
        ))}
      </dl>
      {col?.ip.provider === 'dbip' && (
        // Required attribution for the free DB-IP Lite databases (CC BY 4.0).
        <p className="mt-4 text-[11px] text-zinc-400">
          <a href="https://db-ip.com" target="_blank" rel="noopener" className="hover:underline">
            IP Geolocation by DB-IP
          </a>
          {col.ip.timeZoneEstimated ? ' · IP time zone estimated from location' : ''}
        </p>
      )}
    </div>
  );
}
