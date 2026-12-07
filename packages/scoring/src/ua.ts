export type OS = 'windows' | 'mac' | 'linux' | 'android' | 'ios' | 'chromeos';
export type BrowserFamily = 'chrome' | 'edge' | 'opera' | 'samsung' | 'brave' | 'firefox' | 'safari' | 'unknown';
export type Engine = 'blink' | 'gecko' | 'webkit' | 'unknown';

export interface ParsedUA {
  os?: OS;
  osVersion?: string;
  browser: BrowserFamily;
  version?: string;
  major?: number;
  engine: Engine;
  mobile: boolean;
  headless: boolean;
}

export const OS_LABEL: Record<OS, string> = {
  windows: 'Windows',
  mac: 'macOS',
  linux: 'Linux',
  android: 'Android',
  ios: 'iOS',
  chromeos: 'ChromeOS',
};

export const BROWSER_LABEL: Record<BrowserFamily, string> = {
  chrome: 'Chrome',
  edge: 'Edge',
  opera: 'Opera',
  samsung: 'Samsung Internet',
  brave: 'Brave',
  firefox: 'Firefox',
  safari: 'Safari',
  unknown: 'Unknown',
};

export function parseUA(ua: string): ParsedUA {
  let os: OS | undefined;
  let osVersion: string | undefined;
  let m: RegExpMatchArray | null;
  if ((m = ua.match(/Windows NT ([\d.]+)/))) [os, osVersion] = ['windows', m[1]];
  else if ((m = ua.match(/(?:iPhone|iPad|iPod).*? OS ([\d_]+)/))) [os, osVersion] = ['ios', m[1].replace(/_/g, '.')];
  else if ((m = ua.match(/Android ([\d.]+)/)) || /Android/.test(ua)) [os, osVersion] = ['android', m?.[1]];
  else if (/CrOS/.test(ua)) os = 'chromeos';
  else if ((m = ua.match(/Mac OS X ([\d_.]+)/))) [os, osVersion] = ['mac', m[1].replace(/_/g, '.')];
  else if (/Linux|X11/.test(ua)) os = 'linux';

  let browser: BrowserFamily = 'unknown';
  let version: string | undefined;
  const pick = (re: RegExp, b: BrowserFamily) => {
    const r = ua.match(re);
    if (r && browser === 'unknown') [browser, version] = [b, r[1]];
  };
  pick(/Edg(?:e|A|iOS)?\/([\d.]+)/, 'edge');
  pick(/(?:OPR|Opera)\/([\d.]+)/, 'opera');
  pick(/SamsungBrowser\/([\d.]+)/, 'samsung');
  pick(/(?:Firefox|FxiOS)\/([\d.]+)/, 'firefox');
  pick(/(?:HeadlessChrome|Chrome|CriOS)\/([\d.]+)/, 'chrome');
  pick(/Version\/([\d.]+).*Safari/, 'safari');

  // On iOS every browser is WebKit.
  const b = browser as BrowserFamily;
  const engine: Engine =
    os === 'ios'
      ? 'webkit'
      : b === 'firefox'
        ? 'gecko'
        : b === 'safari'
          ? 'webkit'
          : b === 'unknown'
            ? 'unknown'
            : 'blink';
  const major = version ? parseInt(version, 10) : undefined;
  return {
    os,
    osVersion,
    browser: b,
    version,
    major: Number.isFinite(major) ? major : undefined,
    engine,
    mobile: /Mobi|Android|iPhone|iPad|iPod/.test(ua),
    headless: /HeadlessChrome/.test(ua),
  };
}

export function osFromPlatform(platform: string | undefined): OS[] | undefined {
  if (!platform) return undefined;
  const p = platform.toLowerCase();
  if (p.startsWith('win')) return ['windows'];
  if (p.startsWith('mac')) return ['mac', 'ios']; // iPadOS desktop mode reports MacIntel
  if (/iphone|ipad|ipod/.test(p)) return ['ios'];
  if (p.includes('android')) return ['android'];
  if (p.includes('cros')) return ['chromeos'];
  if (p.includes('linux')) return ['linux', 'android', 'chromeos'];
  return undefined;
}

export function osFromClientHints(platform: string | undefined): OS | undefined {
  switch ((platform ?? '').toLowerCase()) {
    case 'windows':
      return 'windows';
    case 'macos':
      return 'mac';
    case 'linux':
      return 'linux';
    case 'android':
      return 'android';
    case 'chrome os':
    case 'chromeos':
      return 'chromeos';
    case 'ios':
      return 'ios';
    default:
      return undefined;
  }
}

/** Which OSes a WebGL renderer string is plausible on. */
export function osFromGpu(renderer: string | undefined): OS[] | undefined {
  if (!renderer) return undefined;
  const r = renderer.toLowerCase();
  if (/apple (m\d|gpu)|apple a\d/.test(r) || r.includes('metal')) return ['mac', 'ios'];
  if (/direct3d|d3d1[01]|d3d9/.test(r)) return ['windows'];
  if (/adreno|mali|powervr|xclipse|immortalis/.test(r)) return ['android', 'chromeos', 'linux'];
  if (/mesa|llvmpipe|opengl es|vulkan|softpipe/.test(r)) return ['linux', 'chromeos', 'android'];
  return undefined;
}

export const isChromium = (b: BrowserFamily) => ['chrome', 'edge', 'opera', 'samsung', 'brave'].includes(b);
