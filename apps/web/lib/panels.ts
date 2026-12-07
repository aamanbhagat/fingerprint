import type {
  AudioData,
  AutomationData,
  CanvasData,
  ClientHintsData,
  CollectorData,
  CssMediaData,
  DnsLeakData,
  DomRectData,
  FontsData,
  IntlData,
  LiesData,
  MathData,
  MediaDevicesData,
  NavigatorData,
  PermissionsData,
  RealmSnapshot,
  ScreenData,
  SpeechData,
  StorageData,
  WebGLData,
  WebGPUData,
  WebRTCData,
} from '@prism/probes';
import { flag } from './format';

export type Row = { label: string; value: unknown; mono?: boolean; tone?: 'good' | 'bad' | 'warn' };
export type PanelGroup = 'network' | 'browser' | 'fingerprint' | 'integrity';

export interface PanelDef<T = any> {
  title: string;
  group: PanelGroup;
  description: string;
  /** Probe whose data this panel renders (defaults to the panel id). */
  source?: string;
  rows: (d: T) => Row[];
}

const PROVIDERS: Record<string, string> = {
  dbip: 'DB-IP Lite (CC BY 4.0)',
  maxmind: 'MaxMind GeoLite2',
  ipinfo: 'IPinfo',
  cloudflare: 'Cloudflare edge',
};
export const providerLabel = (p?: string) => (p ? (PROVIDERS[p] ?? p) : undefined);

const yesBad = (v: boolean | undefined): Row['tone'] => (v ? 'bad' : 'good');

export const PANEL_GROUPS: { id: PanelGroup; label: string }[] = [
  { id: 'network', label: 'Network' },
  { id: 'browser', label: 'Browser' },
  { id: 'fingerprint', label: 'Fingerprints' },
  { id: 'integrity', label: 'Integrity' },
];

export const PANELS: Record<string, PanelDef> = {
  collector: {
    title: 'IP & network',
    group: 'network',
    description:
      'What the server sees: your IP, its owner and reputation, and the TLS and HTTP/2 fingerprints of the connection.',
    rows: (d: CollectorData) => [
      { label: 'IP address', value: d.ip.ip, mono: true },
      {
        label: 'Location',
        value: [d.ip.city, d.ip.region, d.ip.country].filter(Boolean).join(', ')
          ? `${flag(d.ip.countryCode)} ${[d.ip.city, d.ip.region, d.ip.country].filter(Boolean).join(', ')}`
          : undefined,
      },
      {
        label: 'Time zone',
        value:
          d.ip.timeZone &&
          (d.ip.timeZoneEstimated ? `${d.ip.timeZone} (estimated)` : d.ip.timeZone),
      },
      { label: 'ISP / ASN', value: d.ip.asn ? `AS${d.ip.asn} ${d.ip.org ?? ''}` : d.ip.org },
      { label: 'Datacenter', value: d.ip.isDatacenter, tone: yesBad(d.ip.isDatacenter) },
      { label: 'VPN / proxy network', value: d.ip.isVpn, tone: yesBad(d.ip.isVpn) },
      { label: 'Tor exit', value: d.ip.isTor, tone: yesBad(d.ip.isTor) },
      { label: 'Protocol', value: d.protocol },
      { label: 'TLS', value: d.tls?.version },
      { label: 'JA4', value: d.tls?.ja4, mono: true },
      { label: 'JA3 hash', value: d.tls?.ja3Hash, mono: true },
      { label: 'JA3n hash', value: d.tls?.ja3nHash, mono: true },
      { label: 'TLS stack', value: d.tls?.family },
      { label: 'HTTP/2 (Akamai)', value: d.http2?.akamai, mono: true },
      {
        label: 'Proxy headers',
        value: d.proxyHeaders,
        tone: d.proxyHeaders?.length ? 'bad' : 'good',
      },
      { label: 'IP database', value: providerLabel(d.ip.provider) },
      {
        label: 'Data source',
        value: d.source === 'collector' ? 'Direct collector' : 'Fallback (no TLS data)',
      },
    ],
  },
  headers: {
    title: 'HTTP headers',
    group: 'network',
    source: 'collector',
    description: 'Request headers exactly as received, in wire order.',
    rows: (d: CollectorData) => d.headers.map(([k, v]) => ({ label: k, value: v, mono: true })),
  },
  webrtc: {
    title: 'WebRTC',
    group: 'network',
    description: 'ICE candidates your browser gathers. Public addresses here can bypass a proxy.',
    rows: (d: WebRTCData) => [
      { label: 'Public IPs (STUN)', value: d.publicIps, mono: true },
      {
        label: 'Local IPs',
        value: d.localIps,
        mono: true,
        tone: d.localIps.length ? 'warn' : 'good',
      },
      { label: 'mDNS protection', value: d.mdns },
      { label: 'Candidates', value: d.candidates.length },
      { label: 'STUN server', value: d.stun, mono: true },
    ],
  },
  dnsLeak: {
    title: 'DNS resolvers',
    group: 'network',
    description: 'The recursive resolvers that looked up our random test hostnames for you.',
    rows: (d: DnsLeakData) =>
      d.resolvers.length
        ? d.resolvers.map((r) => ({
            label: `${flag(r.countryCode)} ${r.countryCode ?? '??'}`,
            value: `${r.ip}${r.org ? ` · ${r.org}` : ''}`,
            mono: true,
          }))
        : [{ label: 'Resolvers', value: 'None observed' }],
  },
  navigator: {
    title: 'Navigator',
    group: 'browser',
    description: 'Core browser identity exposed to every script.',
    rows: (d: NavigatorData) => [
      { label: 'User-Agent', value: d.userAgent, mono: true },
      { label: 'Platform', value: d.platform },
      { label: 'Vendor', value: d.vendor },
      { label: 'Languages', value: d.languages },
      { label: 'CPU cores', value: d.hardwareConcurrency },
      { label: 'Device memory', value: d.deviceMemory ? `${d.deviceMemory} GB` : undefined },
      { label: 'Touch points', value: d.maxTouchPoints },
      { label: 'Do Not Track', value: d.doNotTrack },
      { label: 'Global Privacy Control', value: d.globalPrivacyControl },
      { label: 'Cookies enabled', value: d.cookieEnabled },
      { label: 'PDF viewer', value: d.pdfViewerEnabled },
      { label: 'Plugins', value: d.plugins.length },
      {
        label: 'Connection',
        value: d.connection
          ? `${d.connection.effectiveType ?? '?'} · ${d.connection.rtt ?? '?'} ms RTT`
          : undefined,
      },
    ],
  },
  clientHints: {
    title: 'Client Hints',
    group: 'browser',
    description: "Chromium's structured replacement for the User-Agent string.",
    rows: (d: ClientHintsData) => [
      { label: 'Brands', value: d.brands.map((b) => `${b.brand} ${b.version}`) },
      { label: 'Platform', value: [d.platform, d.platformVersion].filter(Boolean).join(' ') },
      {
        label: 'Architecture',
        value: [d.architecture, d.bitness && `${d.bitness}-bit`].filter(Boolean).join(' '),
      },
      { label: 'Mobile', value: d.mobile },
      { label: 'Model', value: d.model },
      { label: 'Full version', value: d.uaFullVersion },
      { label: 'Form factors', value: d.formFactors },
    ],
  },
  intl: {
    title: 'Time & locale',
    group: 'browser',
    description: 'Time zone and regional formatting preferences.',
    rows: (d: IntlData) => [
      { label: 'Time zone', value: d.timeZone },
      {
        label: 'UTC offset',
        value: `${d.dateOffset <= 0 ? '+' : '−'}${Math.abs(d.dateOffset / 60)} h`,
      },
      { label: 'Locale', value: d.locale },
      { label: 'Calendar', value: d.calendar },
      { label: 'Numbering', value: d.numberingSystem },
      { label: 'Hour cycle', value: d.hourCycle },
      { label: 'Number format', value: d.numberFormat, mono: true },
      { label: 'Local time', value: d.dateString },
    ],
  },
  screen: {
    title: 'Screen & window',
    group: 'browser',
    description: 'Display geometry. Unusual sizes are highly identifying.',
    rows: (d: ScreenData) => [
      { label: 'Screen', value: `${d.width} × ${d.height}` },
      { label: 'Available', value: `${d.availWidth} × ${d.availHeight}` },
      { label: 'Window (outer)', value: `${d.outerWidth} × ${d.outerHeight}` },
      { label: 'Viewport', value: `${d.innerWidth} × ${d.innerHeight}` },
      { label: 'Pixel ratio', value: d.devicePixelRatio },
      { label: 'Color depth', value: `${d.colorDepth}-bit` },
      { label: 'Orientation', value: d.orientation },
    ],
  },
  storage: {
    title: 'Storage',
    group: 'browser',
    description:
      'Which storage mechanisms trackers can use, and your quota (small quotas suggest private mode).',
    rows: (d: StorageData) => [
      { label: 'Cookies', value: d.cookies },
      { label: 'localStorage', value: d.localStorage },
      { label: 'sessionStorage', value: d.sessionStorage },
      { label: 'IndexedDB', value: d.indexedDB },
      { label: 'Service workers', value: d.serviceWorker },
      {
        label: 'Quota',
        value: d.quotaMB !== undefined ? `${d.quotaMB.toLocaleString()} MB` : undefined,
      },
    ],
  },
  permissions: {
    title: 'Permissions',
    group: 'browser',
    description: 'Current permission states (reading them never prompts you).',
    rows: (d: PermissionsData) =>
      Object.entries(d.states).map(([k, v]) => ({ label: k, value: v })),
  },
  cssMedia: {
    title: 'CSS media features',
    group: 'browser',
    description: 'Accessibility and display preferences visible to stylesheets.',
    rows: (d: CssMediaData) => Object.entries(d).map(([k, v]) => ({ label: k, value: v })),
  },
  mediaDevices: {
    title: 'Media devices',
    group: 'browser',
    description: 'Counts of cameras, microphones and speakers (labels need permission).',
    rows: (d: MediaDevicesData) => [
      { label: 'Microphones', value: d.audioinput },
      { label: 'Speakers', value: d.audiooutput },
      { label: 'Cameras', value: d.videoinput },
    ],
  },
  speech: {
    title: 'Speech voices',
    group: 'browser',
    description: 'Installed text-to-speech voices, which vary by OS and language packs.',
    rows: (d: SpeechData) => [
      { label: 'Voices', value: d.count },
      { label: 'Local voices', value: d.localCount },
      { label: 'Hash', value: d.hash, mono: true },
      { label: 'Examples', value: d.voices.slice(0, 4).map((v) => v.name) },
    ],
  },
  canvas: {
    title: 'Canvas',
    group: 'fingerprint',
    description: 'Text and shapes rendered differently by every GPU/driver/font stack.',
    rows: (d: CanvasData) => [
      { label: 'Hash', value: d.hash, mono: true },
      { label: 'Text hash', value: d.textHash, mono: true },
      {
        label: 'Noise detected',
        value: d.unstable || d.pixelTampering,
        tone: yesBad(d.unstable || d.pixelTampering),
      },
      { label: 'Blocked', value: d.blocked, tone: d.blocked ? 'warn' : undefined },
    ],
  },
  webgl: {
    title: 'WebGL',
    group: 'fingerprint',
    description: 'Your graphics card and driver, plus hundreds of capability values.',
    rows: (d: WebGLData) => [
      { label: 'Vendor', value: d.unmaskedVendor ?? d.vendor },
      { label: 'Renderer', value: d.unmaskedRenderer ?? d.renderer },
      { label: 'Version', value: d.version },
      { label: 'WebGL 2', value: d.webgl2 },
      { label: 'Software rendering', value: d.software, tone: d.software ? 'warn' : undefined },
      { label: 'Extensions', value: d.extensions.length },
      { label: 'Params hash', value: d.paramsHash, mono: true },
      { label: 'Image hash', value: d.imageHash, mono: true },
    ],
  },
  webgpu: {
    title: 'WebGPU',
    group: 'fingerprint',
    description: 'Adapter information from the newer WebGPU API.',
    rows: (d: WebGPUData) => [
      { label: 'Vendor', value: d.vendor },
      { label: 'Architecture', value: d.architecture },
      { label: 'Description', value: d.description },
      { label: 'Features', value: d.features.length },
      { label: 'Fallback adapter', value: d.isFallbackAdapter },
    ],
  },
  audio: {
    title: 'Audio',
    group: 'fingerprint',
    description: 'Tiny floating-point differences in how your audio stack processes a signal.',
    rows: (d: AudioData) => [
      { label: 'Fingerprint', value: d.sum.toFixed(12), mono: true },
      { label: 'Noise detected', value: d.unstable, tone: yesBad(d.unstable) },
      { label: 'Sample rate', value: d.sampleRate ? `${d.sampleRate} Hz` : undefined },
      { label: 'Channels', value: d.maxChannelCount },
    ],
  },
  fonts: {
    title: 'Fonts',
    group: 'fingerprint',
    description:
      'Installed fonts, detected by measuring text. They reveal your OS and installed software.',
    rows: (d: FontsData) => [
      { label: 'Detected', value: `${d.detected.length} of ${d.tested}` },
      { label: 'Windows fonts', value: d.byOS.windows },
      { label: 'macOS fonts', value: d.byOS.mac },
      { label: 'Linux fonts', value: d.byOS.linux },
      { label: 'Hash', value: d.hash, mono: true },
      {
        label: 'List',
        value: d.detected.slice(0, 12).join(', ') + (d.detected.length > 12 ? '…' : ''),
      },
    ],
  },
  domrect: {
    title: 'DOMRect',
    group: 'fingerprint',
    description: 'Sub-pixel layout measurements of transformed text.',
    rows: (d: DomRectData) => [
      { label: 'Hash', value: d.hash, mono: true },
      { label: 'Noise detected', value: d.unstable, tone: yesBad(d.unstable) },
    ],
  },
  math: {
    title: 'Math engine',
    group: 'fingerprint',
    description: 'Floating-point results that differ between JavaScript engines and CPUs.',
    rows: (d: MathData) => [
      { label: 'Hash', value: d.hash, mono: true },
      { label: 'tan(-1e300)', value: d.values.tan, mono: true },
    ],
  },
  automation: {
    title: 'Automation',
    group: 'integrity',
    description: 'Signals left by Selenium, Puppeteer, Playwright and headless browsers.',
    rows: (d: AutomationData) => [
      { label: 'navigator.webdriver', value: d.webdriver, tone: yesBad(d.webdriver) },
      { label: 'CDP / DevTools', value: d.cdp, tone: d.cdp ? 'warn' : 'good' },
      { label: 'Headless UA', value: d.headlessUA, tone: yesBad(d.headlessUA) },
      {
        label: 'Framework globals',
        value: d.globals.length ? d.globals : 'None',
        tone: d.globals.length ? 'bad' : 'good',
      },
      { label: 'window.chrome', value: d.windowChrome },
      { label: 'Plugins', value: d.pluginsLength },
      {
        label: 'Permission mismatch',
        value: d.permissionMismatch,
        tone: yesBad(d.permissionMismatch),
      },
      { label: 'Page focused', value: d.hasFocus },
    ],
  },
  lies: {
    title: 'API integrity',
    group: 'integrity',
    description: 'Checks that native browser functions have not been replaced by JavaScript.',
    rows: (d: LiesData) => [
      { label: 'APIs checked', value: d.checked },
      {
        label: 'Patched APIs',
        value: d.lies.length ? d.lies.map((l) => l.api) : 'None',
        tone: d.lies.length ? 'bad' : 'good',
      },
      {
        label: 'Own navigator props',
        value: d.navigatorOwnProps.length ? d.navigatorOwnProps : 'None',
        tone: d.navigatorOwnProps.length ? 'bad' : 'good',
      },
    ],
  },
  worker: {
    title: 'Web Worker',
    group: 'integrity',
    description:
      'Values read from a separate worker thread, which script-based spoofers often miss.',
    rows: realmRows,
  },
  iframe: {
    title: 'Iframe',
    group: 'integrity',
    description: 'Values read from a fresh same-origin iframe.',
    rows: realmRows,
  },
};

function realmRows(d: RealmSnapshot): Row[] {
  return [
    { label: 'User-Agent', value: d.userAgent, mono: true },
    { label: 'Platform', value: d.platform },
    { label: 'Language', value: d.language },
    { label: 'CPU cores', value: d.hardwareConcurrency },
    { label: 'Time zone', value: d.timeZone },
    { label: 'GPU', value: d.webglRenderer },
  ];
}
