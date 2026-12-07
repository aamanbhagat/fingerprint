import { describe, expect, it } from 'vitest';
import { score } from '../engine';
import { parseUA } from '../ua';
import { tlsFamilyFromJa4, h2FamilyFromPseudo } from '../knowledge';
import { cleanChrome, patch } from './fixtures';

const NOW = new Date('2025-01-15T12:00:00Z');
const run = (r: ReturnType<typeof cleanChrome>) => score(r, { complete: true, now: NOW });
const statusOf = (rep: ReturnType<typeof run>, id: string) => rep.findings.find((f) => f.id === id)?.status;

describe('ua parser', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', 'windows', 'edge', 'blink'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0', 'mac', 'firefox', 'gecko'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1', 'ios', 'chrome', 'webkit'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', 'mac', 'safari', 'webkit'],
    ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', 'android', 'chrome', 'blink'],
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36', 'linux', 'chrome', 'blink'],
  ])('%s', (ua, os, browser, engine) => {
    const p = parseUA(ua);
    expect([p.os, p.browser, p.engine]).toEqual([os, browser, engine]);
  });
});

describe('knowledge', () => {
  it('maps TLS and HTTP/2 fingerprints to families', () => {
    expect(tlsFamilyFromJa4('t13d1516h2_8daaf6152771_02713d6af862')).toBe('chromium');
    expect(tlsFamilyFromJa4('t13d1715h2_5b57614c22b0_3d5424432f57')).toBe('firefox');
    expect(tlsFamilyFromJa4('t13d0000_000000000000_000000000000')).toBeUndefined();
    expect(h2FamilyFromPseudo([':method', ':path', ':authority', ':scheme'])).toBe('firefox');
  });
});

describe('scoring', () => {
  it('rates a genuine browser as trustworthy with no issues', () => {
    const rep = run(cleanChrome());
    const issues = rep.findings.filter((f) => f.status === 'fail' || f.status === 'warn');
    expect(issues.map((f) => `${f.id}: ${f.detail}`)).toEqual([]);
    expect(rep.score).toBe(100);
    expect(rep.verdict).toBe('trustworthy');
    expect(rep.signals.every((s) => s.consistent)).toBe(true);
  });

  it('flags a VPN with mismatched time zone and WebRTC leak', () => {
    let r = cleanChrome();
    r = patch(r, 'collector', {
      ip: { ip: '185.1.2.3', countryCode: 'DE', country: 'Germany', timeZone: 'Europe/Berlin', asn: 9009, org: 'M247', isDatacenter: true, isVpn: true, isTor: false },
    });
    const rep = run(r);
    expect(statusOf(rep, 'loc.timezone')).toBe('fail');
    expect(statusOf(rep, 'net.datacenter')).toBe('fail');
    expect(statusOf(rep, 'net.vpn')).toBe('fail');
    expect(statusOf(rep, 'net.webrtcLeak')).toBe('fail');
    expect(statusOf(rep, 'net.dnsLeak')).toBe('warn');
    expect(rep.verdict).toBe('masked');
    expect(rep.signals.find((s) => s.id === 'timezone')?.consistent).toBe(false);
    expect(rep.signals.find((s) => s.id === 'ip')?.consistent).toBe(false);
  });

  it('catches a Firefox pretending to be Chrome', () => {
    let r = cleanChrome();
    r = patch(r, 'navigator', { vendor: '', productSub: '20100101', buildID: '20181001000000' });
    r = patch(r, 'collector', {
      tls: { ja4: 't13d1715h2_5b57614c22b0_3d5424432f57' },
      http2: { akamai: 'x', pseudoHeaderOrder: [':method', ':path', ':authority', ':scheme'] },
    });
    delete (r as Record<string, unknown>).clientHints;
    const rep = run(r);
    expect(statusOf(rep, 'cons.engine')).toBe('fail');
    expect(statusOf(rep, 'cons.tls')).toBe('fail');
    expect(statusOf(rep, 'cons.http2')).toBe('fail');
    expect(rep.signals.find((s) => s.id === 'browser')?.consistent).toBe(false);
  });

  it('detects script-level spoofing through worker and API lies', () => {
    let r = cleanChrome();
    r = patch(r, 'navigator', { platform: 'MacIntel' });
    r = patch(r, 'lies', { lies: [{ api: 'Navigator.platform', reasons: ['source is not native code'] }] });
    const rep = run(r);
    expect(statusOf(rep, 'cons.uaPlatform')).toBe('fail');
    expect(statusOf(rep, 'cons.worker')).toBe('fail');
    expect(statusOf(rep, 'tamp.lies')).toBe('fail');
  });

  it('labels automated browsers as bots', () => {
    let r = cleanChrome();
    r = patch(r, 'navigator', { webdriver: true, userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36', platform: 'Linux x86_64' });
    r = patch(r, 'webgl', { software: true, unmaskedRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' });
    const rep = run(r);
    expect(statusOf(rep, 'bot.webdriver')).toBe('fail');
    expect(statusOf(rep, 'bot.headless')).toBe('fail');
    expect(statusOf(rep, 'bot.software')).toBe('warn');
    expect(rep.verdict).toBe('bot');
    expect(rep.score).toBeLessThan(30);
  });

  it('waits for probe inputs while a scan is still running', () => {
    const r = cleanChrome();
    delete (r as Record<string, unknown>).collector;
    const rep = score(r, { complete: false, now: NOW });
    const tz = rep.findings.find((f) => f.id === 'loc.timezone');
    expect(tz?.status).toBe('skip');
    expect(tz?.detail).toMatch(/Waiting/);
    expect(rep.complete).toBe(false);
  });
});

describe('rule names', () => {
  it('every rule has a neutral pass name', async () => {
    const { RULES } = await import('../rules');
    const { PASS_NAMES } = await import('../names');
    expect(RULES.filter((r) => !PASS_NAMES[r.id]).map((r) => r.id)).toEqual([]);
  });
});

describe('estimated IP time zones', () => {
  const withIp = (timeZone: string) =>
    patch(cleanChrome(), 'collector', {
      ip: { ip: '203.0.113.10', countryCode: 'US', timeZone, timeZoneEstimated: true, asn: 7922, org: 'Comcast', isDatacenter: false, isVpn: false, isTor: false },
    });
  it('only warns when an estimated zone is one hour off', () => {
    // Browser is America/New_York (UTC-5 in January); Chicago is UTC-6.
    const f = run(withIp('America/Chicago')).findings.find((x) => x.id === 'loc.timezone')!;
    expect(f.status).toBe('warn');
    expect(f.detail).toMatch(/estimated/);
  });
  it('still fails when an estimated zone is far off', () => {
    expect(statusOf(run(withIp('America/Los_Angeles')), 'loc.timezone')).toBe('fail');
  });
});
