import { tzOffsetMinutes } from '@prism/probes';
import type { ScanContext } from './context';
import type { Signal, SignalCell } from './types';
import { BROWSER_LABEL, OS_LABEL, osFromClientHints, parseUA, type OS } from './ua';
import { languagesForCountry } from './knowledge';
import { primaryLang } from './rules/helpers';

function signal(id: string, label: string, cells: (SignalCell | undefined)[]): Signal | undefined {
  const present = cells.filter((c): c is SignalCell => !!c);
  if (!present.length) return undefined;
  const comparable = present.filter((c) => c.keys?.length);
  let consistent = true;
  if (comparable.length > 1) {
    let common = new Set(comparable[0].keys);
    for (const c of comparable.slice(1)) common = new Set(c.keys!.filter((k) => common.has(k)));
    consistent = common.size > 0;
  }
  return { id, label, cells: present, consistent };
}

const osCell = (source: string, os: OS[] | OS | undefined, value?: string): SignalCell | undefined => {
  if (!os || (Array.isArray(os) && !os.length)) return undefined;
  const list = Array.isArray(os) ? os : [os];
  return { source, value: value ?? list.map((o) => OS_LABEL[o]).join(' / '), keys: list.map((o) => (o === 'ios' ? 'mac' : o)) };
};

const stackOfUA = (ua: string) => {
  const p = parseUA(ua);
  return p.engine === 'webkit' ? 'safari' : p.engine === 'gecko' ? 'firefox' : p.engine === 'blink' ? 'chromium' : undefined;
};

export function buildSignals(ctx: ScanContext): Signal[] {
  const n = ctx.get('navigator');
  const ch = ctx.get('clientHints');
  const intl = ctx.get('intl');
  const worker = ctx.get('worker');
  const iframe = ctx.get('iframe');
  const col = ctx.get('collector');
  const rtc = ctx.get('webrtc');
  const gl = ctx.get('webgl');
  const gpu = ctx.get('webgpu');
  const dns = ctx.get('dnsLeak');

  const signals = [
    signal('os', 'Operating system', [
      ctx.ua?.os && osCell('User-Agent', ctx.ua.os),
      n && osCell('navigator.platform', ctx.platformOS, n.platform),
      osCell('Client Hints', ctx.clientHintsOS),
      osCell('WebGL GPU', ctx.gpuOS),
      osCell('System fonts', ctx.fontsOS),
      worker && osCell('Worker User-Agent', parseUA(worker.userAgent).os),
      worker?.uaDataPlatform ? osCell('Worker Client Hints', osFromClientHints(worker.uaDataPlatform)) : undefined,
    ]),
    signal('browser', 'Browser engine', [
      n && { source: 'User-Agent', value: ctx.ua ? `${BROWSER_LABEL[ctx.ua.browser]} ${ctx.ua.version ?? ''}`.trim() : n.userAgent, keys: ctx.uaStack ? [ctx.uaStack] : undefined },
      ch && { source: 'Client Hints', value: ch.brands.map((b) => `${b.brand} ${b.version}`).join(', '), keys: ['chromium'] },
      n && { source: 'navigator.vendor', value: n.vendor || '(empty)', keys: [n.vendor === 'Google Inc.' ? 'chromium' : n.vendor === '' ? 'firefox' : /Apple/.test(n.vendor) ? 'safari' : n.vendor] },
      col?.tls && { source: 'TLS (JA4)', value: col.tls.ja4, keys: ctx.tlsFamily ? [ctx.tlsFamily] : undefined },
      col?.http2 && { source: 'HTTP/2', value: col.http2.akamai, keys: ctx.h2Family ? [ctx.h2Family] : undefined },
      worker && { source: 'Worker User-Agent', value: worker.userAgent === n?.userAgent ? 'same as page' : worker.userAgent, keys: stackOfUA(worker.userAgent) ? [stackOfUA(worker.userAgent)!] : undefined },
    ]),
    signal('timezone', 'Time zone', [
      intl && { source: 'Intl time zone', value: intl.timeZone, keys: [String(tzOffsetMinutes(intl.timeZone, ctx.now))] },
      intl && { source: 'Date offset', value: `UTC${intl.dateOffset <= 0 ? '+' : '-'}${Math.abs(intl.dateOffset) / 60}`, keys: [String(intl.dateOffset)] },
      col?.ip?.timeZone ? { source: 'IP location', value: col.ip.timeZone, keys: [String(tzOffsetMinutes(col.ip.timeZone, ctx.now))] } : undefined,
      worker && { source: 'Worker', value: worker.timeZone, keys: [String(tzOffsetMinutes(worker.timeZone, ctx.now))] },
    ]),
    signal('language', 'Language', [
      n && { source: 'navigator.languages', value: n.languages.join(', ') || n.language, keys: [primaryLang(n.languages[0] ?? n.language)!] },
      ctx.header('accept-language') ? { source: 'Accept-Language', value: ctx.header('accept-language')!, keys: [primaryLang(ctx.header('accept-language'))!] } : undefined,
      intl && { source: 'Intl locale', value: intl.locale, keys: [primaryLang(intl.locale)!] },
      worker && { source: 'Worker', value: worker.language, keys: [primaryLang(worker.language)!] },
      col?.ip?.countryCode
        ? { source: `IP country (${col.ip.countryCode})`, value: (languagesForCountry(col.ip.countryCode) ?? []).join(', ') || '—', keys: languagesForCountry(col.ip.countryCode) ? ['en', ...languagesForCountry(col.ip.countryCode)!] : undefined }
        : undefined,
    ]),
    signal('ip', 'Public IP', [
      col?.ip && { source: 'HTTP connection', value: col.ip.ip, keys: [col.ip.ip] },
      ...(rtc?.publicIps ?? []).filter((ip) => !col?.ip || ip.includes(':') === col.ip.ip.includes(':')).map((ip) => ({ source: 'WebRTC (STUN)', value: ip, keys: [ip] })),
    ]),
    signal('country', 'Country', [
      col?.ip?.countryCode ? { source: 'IP geolocation', value: `${col.ip.country ?? ''} (${col.ip.countryCode})`, keys: [col.ip.countryCode] } : undefined,
      ...(dns?.resolvers ?? []).filter((r) => r.countryCode).map((r) => ({ source: `DNS resolver ${r.ip}`, value: r.countryCode!, keys: [r.countryCode!] })),
    ]),
    signal('gpu', 'Graphics', [
      gl && { source: 'WebGL', value: gl.unmaskedRenderer ?? gl.renderer },
      gpu?.vendor ? { source: 'WebGPU', value: [gpu.vendor, gpu.architecture].filter(Boolean).join(' · ') } : undefined,
      worker?.webglRenderer ? { source: 'Worker WebGL', value: worker.webglRenderer, keys: [worker.webglRenderer] } : undefined,
      iframe?.webglRenderer ? { source: 'Iframe WebGL', value: iframe.webglRenderer, keys: [iframe.webglRenderer] } : undefined,
    ].map((c, i) => (c && i === 0 && gl?.unmaskedRenderer && (worker?.webglRenderer || iframe?.webglRenderer) ? { ...c, keys: [gl.unmaskedRenderer] } : c))),
    signal('cpu', 'CPU cores / memory', [
      n && { source: 'Page', value: `${n.hardwareConcurrency ?? '?'} cores · ${n.deviceMemory ?? '?'} GB`, keys: [`${n.hardwareConcurrency}|${n.deviceMemory}`] },
      worker && { source: 'Worker', value: `${worker.hardwareConcurrency ?? '?'} cores · ${worker.deviceMemory ?? '?'} GB`, keys: [`${worker.hardwareConcurrency}|${worker.deviceMemory}`] },
      iframe && { source: 'Iframe', value: `${iframe.hardwareConcurrency ?? '?'} cores · ${iframe.deviceMemory ?? '?'} GB`, keys: [`${iframe.hardwareConcurrency}|${iframe.deviceMemory}`] },
    ]),
  ];
  return signals.filter((s): s is Signal => !!s);
}
