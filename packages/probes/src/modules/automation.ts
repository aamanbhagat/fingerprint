import type { Probe } from '../types';
import { attempt } from '../util';

export interface AutomationData {
  webdriver: boolean;
  /** Chrome DevTools Protocol Runtime domain is active (automation frameworks, or open DevTools). */
  cdp: boolean;
  headlessUA: boolean;
  /** Global variables injected by known automation frameworks. */
  globals: string[];
  /** documentElement attributes set by Selenium/WebDriver. */
  domAttributes: string[];
  windowChrome: boolean;
  pluginsLength: number;
  languagesEmpty: boolean;
  outerZero: boolean;
  /** Notification.permission says denied while Permissions API says prompt: classic headless Chrome. */
  permissionMismatch: boolean;
  hasFocus: boolean;
  visibilityState: string;
  /** Function.prototype.bind / sourceURL artifacts left by injected scripts. */
  stackTraceArtifacts: string[];
}

const KNOWN_GLOBALS = [
  '__playwright__binding__', '__pwInitScripts', '__playwright_evaluation_script__', 'playwright',
  '_phantom', 'callPhantom', '__nightmare', 'domAutomation', 'domAutomationController', '_Selenium_IDE_Recorder',
  '_selenium', 'calledSelenium', '__selenium_unwrapped', '__webdriver_evaluate', '__driver_evaluate',
  '__webdriver_script_fn', '__fxdriver_unwrapped', '__lastWatirAlert', 'Buffer', 'emit', 'spawn',
  '__puppeteer_evaluation_script__', 'cdc_adoQpoasnfa76pfcZLmcfl_Array', 'awesomium', 'geb', 'wdioElectron',
];

function detectCdp(): boolean {
  // When a CDP client has Runtime.enable'd, console.* serialises its arguments,
  // which reads the Error's `stack` property. Normal pages never read it.
  let hit = false;
  const e = new Error('prism');
  Object.defineProperty(e, 'stack', {
    configurable: true,
    get() {
      hit = true;
      return '';
    },
  });
  // eslint-disable-next-line no-console
  console.debug(e);
  return hit;
}

export const automationProbe: Probe<AutomationData> = {
  id: 'automation',
  title: 'Automation & bot signals',
  timeoutMs: 3000,
  async collect() {
    const w = window as any;
    const n = navigator as any;
    const globals = KNOWN_GLOBALS.filter((k) => attempt(() => k in w));
    // ChromeDriver injects `$cdc_…` / `cdc_…` keys onto document/window.
    for (const k of Object.keys(w)) if (/^\$?cdc_|^\$wdc_/.test(k)) globals.push(k);
    for (const k of Object.keys(document)) if (/^\$?cdc_|^\$wdc_/.test(k)) globals.push(`document.${k}`);
    const domAttributes = ['webdriver', 'selenium', 'driver'].filter((a) =>
      document.documentElement.hasAttribute(a),
    );
    let permissionMismatch = false;
    try {
      const st = await navigator.permissions.query({ name: 'notifications' as PermissionName });
      permissionMismatch = w.Notification?.permission === 'denied' && st.state === 'prompt';
    } catch {
      /* ignore */
    }
    const stackTraceArtifacts: string[] = [];
    try {
      (null as any)[0];
    } catch (e) {
      const s = String((e as Error).stack ?? '');
      if (/puppeteer|playwright|pptr:|__puppeteer|selenium/i.test(s)) stackTraceArtifacts.push(s.split('\n')[1] ?? s);
    }
    return {
      webdriver: n.webdriver === true,
      cdp: attempt(detectCdp) ?? false,
      headlessUA: /HeadlessChrome|PhantomJS|Headless/i.test(n.userAgent),
      globals: [...new Set(globals)],
      domAttributes,
      windowChrome: !!w.chrome,
      pluginsLength: n.plugins?.length ?? 0,
      languagesEmpty: !n.languages || n.languages.length === 0,
      outerZero: window.outerWidth === 0 && window.outerHeight === 0,
      permissionMismatch,
      hasFocus: document.hasFocus(),
      visibilityState: document.visibilityState,
      stackTraceArtifacts,
    };
  },
};
