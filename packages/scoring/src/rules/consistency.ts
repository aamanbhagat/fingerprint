import type { RealmSnapshot } from '@prism/probes';
import { BROWSER_LABEL, OS_LABEL, type OS, isChromium } from '../ua';
import { defineRules, fail, pass, skip, warn } from './helpers';

const label = (os: OS | undefined) => (os ? OS_LABEL[os] : 'unknown');
const labels = (list: OS[]) => list.map((o) => OS_LABEL[o]).join(' / ');

function compareRealm(main: Record<string, unknown>, other: RealmSnapshot) {
  const fields: (keyof RealmSnapshot)[] = [
    'userAgent', 'platform', 'language', 'hardwareConcurrency', 'deviceMemory', 'timeZone', 'uaDataPlatform', 'webglRenderer',
  ];
  const diffs: { field: string; main: unknown; other: unknown }[] = [];
  for (const f of fields) {
    const a = main[f];
    const b = other[f];
    if (a === undefined || b === undefined) continue;
    if (String(a) !== String(b)) diffs.push({ field: f, main: a, other: b });
  }
  return diffs;
}

export const consistencyRules = defineRules([
  {
    id: 'cons.uaPlatform',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'User-Agent OS ≠ navigator.platform',
    why: 'The OS named in the User-Agent does not match navigator.platform. Real browsers keep them in sync; UA switchers usually forget the second one.',
    fix: 'Spoof the platform together with the User-Agent, or stop spoofing the UA.',
    probes: ['navigator'],
    evaluate(ctx) {
      const os = ctx.ua?.os;
      const plat = ctx.platformOS;
      const platform = ctx.get('navigator')?.platform;
      if (!os || !plat) return skip();
      return plat.includes(os)
        ? pass(`${label(os)} / "${platform}"`)
        : fail(`UA says ${label(os)}, platform is "${platform}"`, { uaOS: os, platform });
    },
  },
  {
    id: 'cons.uaClientHints',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'User-Agent OS ≠ Client Hints platform',
    why: 'Chromium browsers report the OS twice, in the UA string and in User-Agent Client Hints. Spoofing one without the other is easy to detect.',
    fix: 'Use a tool that also overrides navigator.userAgentData and the Sec-CH-UA-* headers.',
    probes: ['navigator', 'clientHints'],
    evaluate(ctx) {
      const os = ctx.ua?.os;
      const ch = ctx.clientHintsOS;
      if (!os || !ch) return skip();
      // Chromium on iPadOS/macOS can legitimately disagree on mobile vs desktop; treat mac/ios as one family.
      const norm = (o: OS) => (o === 'ios' ? 'mac' : o);
      return norm(os) === norm(ch) ? pass(label(os)) : fail(`UA says ${label(os)}, Client Hints say ${label(ch)}`, { uaOS: os, clientHints: ch });
    },
  },
  {
    id: 'cons.uaVersion',
    category: 'consistency',
    severity: 'medium',
    weight: 10,
    title: 'Browser version ≠ Client Hints brand version',
    why: 'The major version in the User-Agent string differs from the version in navigator.userAgentData.brands.',
    fix: 'Keep the UA string and the Client Hints brands on the same version.',
    probes: ['navigator', 'clientHints'],
    evaluate(ctx) {
      const ua = ctx.ua;
      const ch = ctx.get('clientHints');
      if (!ua?.major || !ch?.brands?.length || !isChromium(ua.browser)) return skip();
      const real = ch.brands.filter((b) => !/not.?a.?brand/i.test(b.brand));
      const versions = new Set(real.map((b) => parseInt(b.version, 10)));
      if (!versions.size) return skip();
      return versions.has(ua.major)
        ? pass(`v${ua.major}`)
        : fail(`UA v${ua.major}, Client Hints ${[...versions].map((v) => `v${v}`).join('/')}`, { brands: ch.brands });
    },
  },
  {
    id: 'cons.engine',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'Browser engine ≠ claimed browser',
    why: 'Engine-specific JavaScript features (vendor string, productSub, userAgentData, window.chrome) do not match the browser the User-Agent claims to be. For example, Firefox claiming to be Chrome.',
    fix: 'Pretend to be a browser built on the engine you actually use. Changing the UA string cannot change the engine underneath.',
    probes: ['navigator', 'automation'],
    evaluate(ctx) {
      const ua = ctx.ua;
      const n = ctx.get('navigator');
      const auto = ctx.get('automation');
      if (!ua || !n || ua.engine === 'unknown') return skip();
      const problems: string[] = [];
      if (ua.engine === 'blink') {
        if (n.vendor !== 'Google Inc.') problems.push(`vendor is "${n.vendor}" (expected "Google Inc.")`);
        if (n.productSub && n.productSub !== '20030107') problems.push(`productSub ${n.productSub}`);
        if (auto && !auto.windowChrome && ua.browser !== 'samsung') problems.push('window.chrome missing');
        if (n.buildID) problems.push('has Firefox-only buildID');
      } else if (ua.engine === 'gecko') {
        if (n.vendor !== '') problems.push(`vendor is "${n.vendor}" (expected empty)`);
        if (n.productSub && n.productSub !== '20100101') problems.push(`productSub ${n.productSub}`);
        if (ctx.get('clientHints')) problems.push('exposes Chromium-only userAgentData');
      } else if (ua.engine === 'webkit') {
        if (!/^Apple/.test(n.vendor)) problems.push(`vendor is "${n.vendor}" (expected Apple)`);
        if (ctx.get('clientHints')) problems.push('exposes Chromium-only userAgentData');
      }
      return problems.length
        ? fail(`${BROWSER_LABEL[ua.browser]} UA, but ${problems.join('; ')}`, { problems })
        : pass(`Engine features match ${BROWSER_LABEL[ua.browser]}`);
    },
  },
  {
    id: 'cons.tls',
    category: 'consistency',
    severity: 'critical',
    weight: 20,
    title: 'TLS fingerprint ≠ claimed browser',
    why: 'Every browser opens HTTPS connections with a characteristic TLS ClientHello (the JA4 fingerprint). Yours does not match the browser your User-Agent claims, the signature of bots and of HTTP libraries that fake a UA.',
    fix: 'Use a real browser engine (or a TLS-impersonating client such as curl-impersonate) for the browser you claim to be.',
    probes: ['navigator', 'collector'],
    evaluate(ctx) {
      const c = ctx.get('collector');
      if (!c?.tls) return skip('TLS fingerprint unavailable');
      const claimed = ctx.uaStack;
      const actual = ctx.tlsFamily;
      if (!claimed) return skip('Unknown browser');
      if (!actual) return warn(`Unrecognised TLS stack (${c.tls.ja4})`, { ja4: c.tls.ja4 });
      return actual === claimed
        ? pass(`${c.tls.ja4} → ${actual}`)
        : fail(`UA claims ${claimed}, TLS looks like ${actual}`, { ja4: c.tls.ja4, claimed, actual });
    },
  },
  {
    id: 'cons.http2',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'HTTP/2 fingerprint ≠ claimed browser',
    why: 'Browsers send HTTP/2 SETTINGS frames and pseudo-headers in a fixed, characteristic order. Yours does not match the claimed browser.',
    fix: 'Use the real browser you claim to be, or an HTTP client that impersonates its HTTP/2 behaviour.',
    probes: ['navigator', 'collector'],
    evaluate(ctx) {
      const h2 = ctx.get('collector')?.http2;
      if (!h2) return skip('Connection did not use HTTP/2');
      const claimed = ctx.uaStack;
      const actual = ctx.h2Family;
      if (!claimed) return skip();
      if (!actual) return warn(`Unrecognised HTTP/2 fingerprint ${h2.akamai}`);
      return actual === claimed ? pass(`${h2.pseudoHeaderOrder.join(',')} → ${actual}`) : fail(`UA claims ${claimed}, HTTP/2 looks like ${actual}`, { akamai: h2.akamai });
    },
  },
  {
    id: 'cons.gpu',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'GPU impossible for claimed OS',
    why: 'The WebGL renderer names graphics hardware or a driver that does not exist on the OS you claim (for example a Direct3D renderer on a Mac).',
    fix: 'Spoof WebGL vendor/renderer to a GPU that exists on the claimed OS, or keep your real OS.',
    probes: ['navigator', 'webgl'],
    evaluate(ctx) {
      const os = ctx.ua?.os;
      const gpu = ctx.gpuOS;
      if (!os || !gpu) return skip();
      return gpu.includes(os) ? pass(`${ctx.gpuRenderer}`) : fail(`"${ctx.gpuRenderer}" implies ${labels(gpu)}, UA says ${label(os)}`, { renderer: ctx.gpuRenderer });
    },
  },
  {
    id: 'cons.fonts',
    category: 'consistency',
    severity: 'medium',
    weight: 10,
    title: 'Installed fonts point to a different OS',
    why: 'Each OS ships its own system fonts. The fonts we detected belong to a different OS than the one you claim.',
    fix: 'Antidetect tools should mask the font list to match the claimed OS.',
    probes: ['navigator', 'fonts'],
    evaluate(ctx) {
      const os = ctx.ua?.os;
      const fos = ctx.fontsOS;
      if (!os || !fos) return skip('Font signal inconclusive');
      if (os === 'ios' || os === 'android' || os === 'chromeos') return skip();
      return fos === os ? pass(`Fonts look like ${label(fos)}`) : fail(`Fonts look like ${label(fos)}, UA says ${label(os)}`, { byOS: ctx.get('fonts')?.byOS });
    },
  },
  {
    id: 'cons.worker',
    category: 'consistency',
    severity: 'critical',
    weight: 20,
    title: 'Web Worker reveals different values',
    why: 'A Web Worker is a separate JavaScript environment. Spoofing extensions often patch only the main page, so the worker shows your real values.',
    fix: 'Use a tool that spoofs at the engine level (it covers workers too) instead of script injection.',
    probes: ['navigator', 'intl', 'worker', 'webgl'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      const w = ctx.get('worker');
      if (!n || !w) return skip();
      const main = {
        userAgent: n.userAgent,
        platform: n.platform,
        language: n.language,
        hardwareConcurrency: n.hardwareConcurrency,
        deviceMemory: n.deviceMemory,
        timeZone: ctx.get('intl')?.timeZone,
        uaDataPlatform: ctx.get('clientHints')?.platform,
        webglRenderer: ctx.get('webgl')?.unmaskedRenderer,
      };
      const diffs = compareRealm(main, w);
      return diffs.length ? fail(`Differs in ${diffs.map((d) => d.field).join(', ')}`, { diffs }) : pass('Worker values match the page');
    },
  },
  {
    id: 'cons.iframe',
    category: 'consistency',
    severity: 'high',
    weight: 15,
    title: 'Iframe reveals different values',
    why: 'A fresh iframe has its own copies of browser objects. If they report different values, the main page was patched by script.',
    fix: 'Use engine-level spoofing that applies to every frame.',
    probes: ['navigator', 'intl', 'iframe'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      const f = ctx.get('iframe');
      if (!n || !f) return skip();
      const diffs = compareRealm(
        {
          userAgent: n.userAgent,
          platform: n.platform,
          language: n.language,
          hardwareConcurrency: n.hardwareConcurrency,
          deviceMemory: n.deviceMemory,
          timeZone: ctx.get('intl')?.timeZone,
          uaDataPlatform: ctx.get('clientHints')?.platform,
          webglRenderer: ctx.get('webgl')?.unmaskedRenderer,
        },
        f,
      );
      return diffs.length ? fail(`Differs in ${diffs.map((d) => d.field).join(', ')}`, { diffs }) : pass('Iframe values match the page');
    },
  },
  {
    id: 'cons.screen',
    category: 'consistency',
    severity: 'medium',
    weight: 10,
    title: 'Screen size is inconsistent',
    why: 'screen.width/height disagree with CSS media queries or with the window size. That happens when the screen resolution is spoofed through JavaScript only.',
    fix: 'Spoof the resolution at the browser level, or leave it untouched.',
    probes: ['screen'],
    evaluate(ctx) {
      const s = ctx.get('screen');
      if (!s) return skip();
      const problems: string[] = [];
      if (s.mediaDeviceWidth && Math.abs(s.mediaDeviceWidth - s.width) > 1)
        problems.push(`media device-width ${s.mediaDeviceWidth} ≠ screen.width ${s.width}`);
      if (s.mediaDeviceHeight && Math.abs(s.mediaDeviceHeight - s.height) > 1)
        problems.push(`media device-height ${s.mediaDeviceHeight} ≠ screen.height ${s.height}`);
      if (s.availWidth > s.width || s.availHeight > s.height) problems.push('available area larger than the screen');
      if (s.outerWidth > s.width * 1.05 + 20 && s.outerWidth > 0) problems.push(`window (${s.outerWidth}px) wider than screen (${s.width}px)`);
      return problems.length ? fail(problems.join('; '), { screen: s }) : pass(`${s.width}×${s.height} @${s.devicePixelRatio}x`);
    },
  },
  {
    id: 'cons.touch',
    category: 'consistency',
    severity: 'medium',
    weight: 10,
    title: 'Mobile device without touch support',
    why: 'Your User-Agent claims a phone or tablet, but the browser reports no touch points and a fine pointer, like a desktop running a mobile UA.',
    fix: 'Use real device emulation (it sets touch support), not just a UA string.',
    probes: ['navigator', 'cssMedia'],
    evaluate(ctx) {
      const ua = ctx.ua;
      const n = ctx.get('navigator');
      if (!ua || !n) return skip();
      if (!ua.mobile) return pass('Desktop UA');
      const pointer = ctx.get('cssMedia')?.pointer;
      return n.maxTouchPoints === 0 ? fail(`Mobile UA, maxTouchPoints = 0, pointer: ${pointer ?? '?'}`) : pass(`${n.maxTouchPoints} touch points`);
    },
  },
  {
    id: 'cons.hardware',
    category: 'consistency',
    severity: 'low',
    weight: 5,
    title: 'Implausible hardware values',
    why: 'CPU core count or device memory has a value real hardware does not report.',
    fix: 'Choose realistic values (deviceMemory is one of 0.25, 0.5, 1, 2, 4 or 8; core counts rarely exceed 64 on consumer hardware).',
    probes: ['navigator'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      if (!n) return skip();
      const problems: string[] = [];
      const c = n.hardwareConcurrency;
      if (c !== undefined && (c < 1 || c > 256)) problems.push(`hardwareConcurrency = ${c}`);
      const m = n.deviceMemory;
      if (m !== undefined && ![0.25, 0.5, 1, 2, 4, 8, 16, 32].includes(m)) problems.push(`deviceMemory = ${m}`);
      return problems.length ? warn(problems.join('; ')) : pass(`${c ?? '?'} cores, ${m ?? '?'} GB`);
    },
  },
  {
    id: 'cons.webgpu',
    category: 'consistency',
    severity: 'medium',
    weight: 8,
    title: 'WebGPU and WebGL name different GPUs',
    why: 'WebGPU and WebGL both expose the graphics adapter. If only WebGL was spoofed, the WebGPU vendor gives the real GPU away.',
    fix: 'Spoof or disable WebGPU along with WebGL.',
    probes: ['webgl', 'webgpu'],
    evaluate(ctx) {
      const gpu = ctx.get('webgpu');
      const gl = ctx.get('webgl');
      if (!gpu?.vendor || !gl?.unmaskedRenderer) return skip();
      const vendor = gpu.vendor.toLowerCase();
      const r = `${gl.unmaskedVendor ?? ''} ${gl.unmaskedRenderer}`.toLowerCase();
      const aliases: Record<string, string[]> = {
        nvidia: ['nvidia', 'geforce', 'quadro', 'rtx'],
        amd: ['amd', 'radeon', 'ati'],
        intel: ['intel'],
        apple: ['apple'],
        qualcomm: ['qualcomm', 'adreno'],
        arm: ['arm', 'mali'],
      };
      const keys = aliases[vendor] ?? [vendor];
      return keys.some((k) => r.includes(k)) || gl.software
        ? pass(`${gpu.vendor} ↔ ${gl.unmaskedRenderer}`)
        : fail(`WebGPU vendor "${gpu.vendor}" vs WebGL "${gl.unmaskedRenderer}"`);
    },
  },
]);
