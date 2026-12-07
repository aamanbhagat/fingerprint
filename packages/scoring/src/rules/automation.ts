import { isChromium } from '../ua';
import { defineRules, fail, pass, skip, warn } from './helpers';

export const automationRules = defineRules([
  {
    id: 'bot.webdriver',
    category: 'automation',
    severity: 'critical',
    weight: 40,
    title: 'navigator.webdriver is true',
    why: 'Browsers set this flag when a WebDriver client (Selenium, Playwright, Puppeteer) controls them. Every bot-detection vendor checks it first.',
    fix: 'Launch Chromium with --disable-blink-features=AutomationControlled, or use a stealth/undetected driver.',
    probes: ['navigator'],
    evaluate(ctx) {
      const n = ctx.get('navigator');
      if (!n) return skip();
      return n.webdriver ? fail('webdriver flag set') : pass('false');
    },
  },
  {
    id: 'bot.headless',
    category: 'automation',
    severity: 'critical',
    weight: 40,
    title: 'Headless browser',
    why: 'The User-Agent identifies a headless browser, which essentially never belongs to a real visitor.',
    fix: 'Override the User-Agent, or run a headed browser (with xvfb on servers).',
    probes: ['navigator'],
    evaluate(ctx) {
      const a = ctx.get('automation');
      const ua = ctx.ua;
      if (!ua) return skip();
      return ua.headless || a?.headlessUA ? fail('UA contains a headless token') : pass('No headless token');
    },
  },
  {
    id: 'bot.globals',
    category: 'automation',
    severity: 'critical',
    weight: 40,
    title: 'Automation framework artifacts',
    why: 'Variables or attributes injected by Selenium, ChromeDriver, PhantomJS, Playwright or Puppeteer are present on the page.',
    fix: 'Use a patched driver (for example undetected-chromedriver) that removes these artifacts.',
    probes: ['automation'],
    evaluate(ctx) {
      const a = ctx.get('automation');
      if (!a) return skip();
      const found = [...a.globals, ...a.domAttributes.map((x) => `<html ${x}>`), ...a.stackTraceArtifacts];
      return found.length ? fail(found.slice(0, 5).join(', '), { found }) : pass('None found');
    },
  },
  {
    id: 'bot.cdp',
    category: 'automation',
    severity: 'high',
    weight: 15,
    title: 'Chrome DevTools Protocol detected',
    why: 'The page detected an active CDP Runtime session. Puppeteer and Playwright use one, and so does an open DevTools panel.',
    fix: 'If DevTools is open, close it and rescan. For automation, use a framework that avoids Runtime.enable (for example rebrowser-patches or nodriver).',
    probes: ['automation'],
    evaluate(ctx) {
      const a = ctx.get('automation');
      if (!a) return skip();
      return a.cdp ? warn('console serialisation triggered (CDP client or DevTools open)') : pass('Not detected');
    },
  },
  {
    id: 'bot.software',
    category: 'automation',
    severity: 'medium',
    weight: 10,
    title: 'Software GPU rendering',
    why: 'WebGL is rendered on the CPU (SwiftShader, llvmpipe). That is typical of virtual machines, cloud servers and headless browsers, and rare on real consumer devices.',
    fix: 'Run on a machine with a real GPU, or enable GPU passthrough in the VM.',
    probes: ['webgl'],
    evaluate(ctx) {
      const w = ctx.get('webgl');
      if (!w) return skip();
      return w.software ? warn(`Renderer: ${w.unmaskedRenderer ?? w.renderer}`) : pass('Hardware accelerated');
    },
  },
  {
    id: 'bot.plugins',
    category: 'automation',
    severity: 'medium',
    weight: 8,
    title: 'No plugins in desktop Chromium',
    why: 'Desktop Chrome, Edge and Opera always expose 5 built-in PDF plugins. An empty list points to headless mode or an automation harness.',
    fix: 'Use headed Chrome or the new headless mode (--headless=new).',
    probes: ['navigator', 'automation'],
    evaluate(ctx) {
      const ua = ctx.ua;
      const a = ctx.get('automation');
      if (!ua || !a || ua.mobile || !isChromium(ua.browser)) return skip();
      return a.pluginsLength === 0 ? warn('navigator.plugins is empty') : pass(`${a.pluginsLength} plugins`);
    },
  },
  {
    id: 'bot.permissions',
    category: 'automation',
    severity: 'high',
    weight: 15,
    title: 'Notification permission inconsistency',
    why: 'Notification.permission is "denied" while the Permissions API says "prompt". Real browsers never disagree like this, but old headless Chrome does.',
    fix: 'Upgrade to new headless mode, or patch Notification.permission.',
    probes: ['automation'],
    evaluate(ctx) {
      const a = ctx.get('automation');
      if (!a) return skip();
      return a.permissionMismatch ? fail('denied vs prompt') : pass('Consistent');
    },
  },
  {
    id: 'bot.window',
    category: 'automation',
    severity: 'high',
    weight: 15,
    title: 'Missing window or language data',
    why: 'outerWidth/outerHeight of 0, or an empty navigator.languages, only happen in headless or embedded browsers.',
    fix: 'Run a headed browser with a real window size and language list.',
    probes: ['automation'],
    evaluate(ctx) {
      const a = ctx.get('automation');
      if (!a) return skip();
      const p = [a.outerZero && 'window outer size is 0×0', a.languagesEmpty && 'navigator.languages is empty'].filter(Boolean);
      return p.length ? fail(p.join('; ')) : pass('Normal');
    },
  },
]);
