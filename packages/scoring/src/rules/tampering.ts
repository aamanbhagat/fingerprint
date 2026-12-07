import { defineRules, fail, pass, skip, warn } from './helpers';

export const tamperingRules = defineRules([
  {
    id: 'tamp.lies',
    category: 'tampering',
    severity: 'critical',
    weight: 25,
    title: 'Browser APIs patched by script',
    why: 'Native browser functions were replaced with JavaScript. Detection scripts can tell, and patched APIs are a stronger red flag than whatever value they were hiding.',
    fix: 'Spoofing extensions cannot hide this. Use engine-level antidetect browsers, or no spoofing at all.',
    probes: ['lies'],
    evaluate(ctx) {
      const l = ctx.get('lies');
      if (!l) return skip();
      if (!l.lies.length) return pass(`${l.checked} APIs verified native`);
      return fail(`${l.lies.length} patched: ${l.lies.slice(0, 4).map((x) => x.api).join(', ')}${l.lies.length > 4 ? '…' : ''}`, { lies: l.lies });
    },
  },
  {
    id: 'tamp.navigatorOwn',
    category: 'tampering',
    severity: 'high',
    weight: 15,
    title: 'Properties overridden on navigator',
    why: 'Normally every navigator property lives on Navigator.prototype. Properties defined directly on the navigator object show that a script overrode them.',
    fix: 'Remove the extension or user script that overrides navigator properties.',
    probes: ['lies'],
    evaluate(ctx) {
      const l = ctx.get('lies');
      if (!l) return skip();
      return l.navigatorOwnProps.length ? fail(`Own properties: ${l.navigatorOwnProps.join(', ')}`) : pass('None');
    },
  },
  {
    id: 'tamp.canvas',
    category: 'tampering',
    severity: 'high',
    weight: 12,
    title: 'Canvas noise injection',
    why: 'Drawing the same image twice gave different pixels, or a solid colour came back altered. Randomised canvas output defeats tracking, but it is itself a rare and detectable trait.',
    fix: 'If you want to avoid tracking, a consistent per-site noise (as in Brave) or blocking with a prompt (Firefox resistFingerprinting) looks more natural than random noise on every call.',
    probes: ['canvas'],
    evaluate(ctx) {
      const c = ctx.get('canvas');
      if (!c) return skip();
      if (c.unstable || c.pixelTampering)
        return fail([c.unstable && 'output changes between renders', c.pixelTampering && 'solid-colour pixels altered'].filter(Boolean).join('; '));
      if (c.blocked) return warn('Canvas readback is blocked or blank');
      return pass(`Stable · ${c.hash}`);
    },
  },
  {
    id: 'tamp.audio',
    category: 'tampering',
    severity: 'medium',
    weight: 8,
    title: 'Audio fingerprint noise',
    why: 'Rendering the same audio twice produced different samples, which means audio fingerprint randomisation is active.',
    fix: 'Same trade-off as canvas noise: it blocks tracking but stands out.',
    probes: ['audio'],
    evaluate(ctx) {
      const a = ctx.get('audio');
      if (!a) return skip();
      return a.unstable ? fail('Audio output differs between identical renders') : pass(`Stable · ${a.sum.toFixed(6)}`);
    },
  },
  {
    id: 'tamp.domrect',
    category: 'tampering',
    severity: 'medium',
    weight: 8,
    title: 'DOMRect noise',
    why: 'Measuring identical elements gave different sizes, so element geometry is being randomised.',
    fix: 'Disable ClientRects randomisation, or accept that it is detectable.',
    probes: ['domrect'],
    evaluate(ctx) {
      const d = ctx.get('domrect');
      if (!d) return skip();
      return d.unstable ? fail('Identical elements measured differently') : pass('Stable');
    },
  },
  {
    id: 'tamp.timezoneOffset',
    category: 'tampering',
    severity: 'high',
    weight: 15,
    title: 'Date offset ≠ Intl time zone',
    why: 'Date.getTimezoneOffset() disagrees with the offset of the time zone Intl reports. One of the two was overridden by a time-zone spoofer.',
    fix: 'Change the time zone at the OS or engine level (for example the TZ environment variable) instead of patching Date.',
    probes: ['intl'],
    evaluate(ctx) {
      const i = ctx.get('intl');
      if (!i || i.intlOffset === undefined) return skip();
      return i.dateOffset === i.intlOffset
        ? pass(`${i.timeZone}, offset ${-i.dateOffset} min`)
        : fail(`Date says ${-i.dateOffset} min, ${i.timeZone} is ${-i.intlOffset} min`, { dateOffset: i.dateOffset, intlOffset: i.intlOffset });
    },
  },
  {
    id: 'tamp.webglMasked',
    category: 'tampering',
    severity: 'low',
    weight: 4,
    title: 'WebGL renderer hidden',
    why: 'The real GPU name is blocked or generic. That is normal in Firefox with resistFingerprinting and in Tor, but unusual for a stock browser.',
    fix: 'Nothing to fix if this is intentional.',
    probes: ['webgl', 'navigator'],
    evaluate(ctx) {
      const w = ctx.get('webgl');
      if (!w) return skip();
      if (!w.unmaskedRenderer && ctx.ua?.engine === 'blink') return warn('WEBGL_debug_renderer_info unavailable in a Chromium browser');
      return pass(w.unmaskedRenderer ?? w.renderer);
    },
  },
]);
