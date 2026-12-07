import { describe, expect, it } from 'vitest';
import { hash, stableStringify, hashObject } from '../hash';
import { parseCandidate, isPrivateIp } from '../modules/webrtc';
import { tzOffsetMinutes } from '../modules/intl';
import { runProbes } from '../runner';
import { UnsupportedError, type Probe } from '../types';

describe('hash', () => {
  it('is deterministic and key-order independent', () => {
    expect(hash('abc')).toBe(hash('abc'));
    expect(hash('abc')).not.toBe(hash('abd'));
    expect(hashObject({ a: 1, b: 2 })).toBe(hashObject({ b: 2, a: 1 }));
    expect(stableStringify({ b: [1, { d: 1, c: 2 }], a: 'x' })).toBe('{"a":"x","b":[1,{"c":2,"d":1}]}');
  });
});

describe('webrtc', () => {
  it('parses ICE candidates', () => {
    expect(
      parseCandidate('candidate:842163049 1 udp 1677729535 203.0.113.7 54321 typ srflx raddr 0.0.0.0 rport 0'),
    ).toEqual({ protocol: 'udp', address: '203.0.113.7', type: 'srflx' });
    expect(parseCandidate('a=candidate:1 1 UDP 2122 abc.local 5000 typ host')?.address).toBe('abc.local');
    expect(parseCandidate('garbage')).toBeUndefined();
  });
  it('classifies private ranges', () => {
    for (const ip of ['10.0.0.1', '192.168.1.1', '172.20.0.1', '100.64.1.1', 'fe80::1', 'fd00::1'])
      expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '2001:db8::1']) expect(isPrivateIp(ip)).toBe(false);
  });
});

describe('intl', () => {
  it('computes zone offsets with getTimezoneOffset sign', () => {
    const jan = new Date('2024-01-15T12:00:00Z');
    const jul = new Date('2024-07-15T12:00:00Z');
    expect(tzOffsetMinutes('UTC', jan)).toBe(0);
    expect(tzOffsetMinutes('America/New_York', jan)).toBe(300);
    expect(tzOffsetMinutes('America/New_York', jul)).toBe(240);
    expect(tzOffsetMinutes('Asia/Kolkata', jan)).toBe(-330);
  });
});

describe('runner', () => {
  it('streams results as they settle and maps failures to statuses', async () => {
    const mk = (id: string, ms: number, fn: () => unknown, timeoutMs?: number): Probe => ({
      id,
      title: id,
      timeoutMs,
      collect: () => new Promise((res, rej) => setTimeout(() => {
        try { res(fn()); } catch (e) { rej(e); }
      }, ms)),
    });
    const probes = [
      mk('slow', 40, () => 1),
      mk('fast', 1, () => 2),
      mk('boom', 5, () => { throw new Error('x'); }),
      mk('nope', 5, () => { throw new UnsupportedError(); }),
      mk('hang', 100, () => 3, 20),
    ];
    const order: string[] = [];
    const statuses: Record<string, string> = {};
    for await (const r of runProbes(probes, { signal: new AbortController().signal })) {
      order.push(r.id);
      statuses[r.id] = r.status;
    }
    expect(order[0]).toBe('fast');
    expect(order.at(-1)).toBe('slow');
    expect(statuses).toEqual({ slow: 'ok', fast: 'ok', boom: 'error', nope: 'unsupported', hang: 'timeout' });
  });
});
