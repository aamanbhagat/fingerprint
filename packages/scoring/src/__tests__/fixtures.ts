import type { ScanResults } from '@prism/probes';

const ok = (id: string, data: unknown) => ({ id, status: 'ok' as const, data, durationMs: 1 });

export const CHROME_WIN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/** A genuine Chrome 131 on Windows, on a residential US connection. */
export function cleanChrome(): ScanResults {
  const nav = {
    userAgent: CHROME_WIN_UA,
    appVersion: '5.0',
    platform: 'Win32',
    vendor: 'Google Inc.',
    productSub: '20030107',
    language: 'en-US',
    languages: ['en-US', 'en'],
    hardwareConcurrency: 8,
    deviceMemory: 8,
    maxTouchPoints: 0,
    cookieEnabled: true,
    doNotTrack: null,
    webdriver: false,
    plugins: ['PDF Viewer', 'Chrome PDF Viewer', 'Chromium PDF Viewer', 'Microsoft Edge PDF Viewer', 'WebKit built-in PDF'],
    mimeTypes: 2,
    onLine: true,
  };
  const realm = {
    userAgent: CHROME_WIN_UA,
    platform: 'Win32',
    language: 'en-US',
    languages: ['en-US', 'en'],
    hardwareConcurrency: 8,
    deviceMemory: 8,
    timeZone: 'America/New_York',
    uaDataPlatform: 'Windows',
    webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)',
  };
  return {
    navigator: ok('navigator', nav),
    clientHints: ok('clientHints', {
      brands: [
        { brand: 'Google Chrome', version: '131' },
        { brand: 'Chromium', version: '131' },
        { brand: 'Not_A Brand', version: '24' },
      ],
      mobile: false,
      platform: 'Windows',
    }),
    intl: ok('intl', {
      timeZone: 'America/New_York',
      locale: 'en-US',
      calendar: 'gregory',
      numberingSystem: 'latn',
      dateOffset: 300,
      intlOffset: 300,
      dateString: '',
      numberFormat: '1,234,567.891',
    }),
    screen: ok('screen', {
      width: 1920, height: 1080, availWidth: 1920, availHeight: 1040, colorDepth: 24, pixelDepth: 24,
      devicePixelRatio: 1, innerWidth: 1900, innerHeight: 950, outerWidth: 1920, outerHeight: 1040,
      screenX: 0, screenY: 0, mediaDeviceWidth: 1920, mediaDeviceHeight: 1080,
    }),
    webgl: ok('webgl', {
      version: 'WebGL 2.0', shadingLanguage: '', vendor: 'WebKit', renderer: 'WebKit WebGL',
      unmaskedVendor: 'Google Inc. (NVIDIA)', unmaskedRenderer: realm.webglRenderer, webgl2: true,
      extensions: [], params: {}, paramsHash: 'x', software: false,
    }),
    webgpu: ok('webgpu', { vendor: 'nvidia', architecture: 'ampere', features: [] }),
    fonts: ok('fonts', { detected: [], tested: 100, byOS: { windows: 20, mac: 0, linux: 0, android: 0, common: 18 }, hash: 'x' }),
    canvas: ok('canvas', { hash: 'abc', textHash: 'def', unstable: false, pixelTampering: false, blocked: false, dataUrlLength: 9000 }),
    audio: ok('audio', { sum: 124.04347527516074, hash: 'x', unstable: false }),
    domrect: ok('domrect', { hash: 'x', unstable: false }),
    lies: ok('lies', { lies: [], navigatorOwnProps: [], checked: 24 }),
    worker: ok('worker', realm),
    iframe: ok('iframe', realm),
    automation: ok('automation', {
      webdriver: false, cdp: false, headlessUA: false, globals: [], domAttributes: [], windowChrome: true,
      pluginsLength: 5, languagesEmpty: false, outerZero: false, permissionMismatch: false, hasFocus: true,
      visibilityState: 'visible', stackTraceArtifacts: [],
    }),
    cssMedia: ok('cssMedia', { pointer: 'fine' }),
    webrtc: ok('webrtc', { candidates: [], localIps: [], publicIps: ['203.0.113.10'], mdns: true, stun: 'stun:x' }),
    dnsLeak: ok('dnsLeak', { resolvers: [{ ip: '198.51.100.1', countryCode: 'US' }], tokens: 4 }),
    collector: ok('collector', {
      source: 'collector',
      protocol: 'h2',
      ip: { ip: '203.0.113.10', countryCode: 'US', country: 'United States', timeZone: 'America/New_York', asn: 7922, org: 'Comcast', isDatacenter: false, isVpn: false, isTor: false, isProxy: false },
      tls: { ja4: 't13d1516h2_8daaf6152771_02713d6af862' },
      http2: { akamai: '1:65536;2:0;4:6291456;6:262144|15663105|0|m,a,s,p', pseudoHeaderOrder: [':method', ':authority', ':scheme', ':path'] },
      headers: [
        ['user-agent', CHROME_WIN_UA],
        ['accept-language', 'en-US,en;q=0.9'],
      ],
      headerOrder: [],
      proxyHeaders: [],
    }),
  } as ScanResults;
}

export function patch(results: ScanResults, id: string, data: Record<string, unknown>): ScanResults {
  const r = results[id];
  return { ...results, [id]: { ...r, data: { ...(r.data as object), ...data } } };
}
