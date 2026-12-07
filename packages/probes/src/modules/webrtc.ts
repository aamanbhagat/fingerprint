import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface WebRTCCandidate {
  type: string;
  protocol: string;
  address: string;
}

export interface WebRTCData {
  candidates: WebRTCCandidate[];
  /** Private/LAN addresses exposed in host candidates. */
  localIps: string[];
  /** Public addresses discovered via STUN (server-reflexive). */
  publicIps: string[];
  /** Host candidates are hidden behind mDNS (.local) names, which is the privacy-safe default. */
  mdns: boolean;
  stun: string;
}

const PRIVATE_V4 = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/;

export const isPrivateIp = (ip: string) =>
  PRIVATE_V4.test(ip) || /^(fe80:|fc|fd|::1$)/i.test(ip);

export function parseCandidate(line: string): WebRTCCandidate | undefined {
  // candidate:<foundation> <component> <protocol> <priority> <address> <port> typ <type> ...
  const parts = line.replace(/^a=/, '').split(' ');
  const typIdx = parts.indexOf('typ');
  if (parts.length < 8 || typIdx < 0) return undefined;
  return { protocol: parts[2].toLowerCase(), address: parts[4], type: parts[typIdx + 1] };
}

export const webrtcProbe: Probe<WebRTCData> = {
  id: 'webrtc',
  title: 'WebRTC leak',
  timeoutMs: 7000,
  async collect(ctx) {
    const PC = (window as any).RTCPeerConnection || (window as any).webkitRTCPeerConnection;
    if (!PC) throw new UnsupportedError('WebRTC is disabled or unavailable');
    const stun = ctx.stunUrl ?? 'stun:stun.l.google.com:19302';
    const pc: RTCPeerConnection = new PC({ iceServers: [{ urls: stun }] });
    const candidates: WebRTCCandidate[] = [];
    const seen = new Set<string>();
    const add = (line?: string) => {
      if (!line) return;
      const c = parseCandidate(line);
      if (!c) return;
      const key = `${c.type}|${c.protocol}|${c.address}`;
      if (!seen.has(key)) {
        seen.add(key);
        candidates.push(c);
      }
    };
    try {
      pc.createDataChannel('prism');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 5000);
        pc.onicecandidate = (e) => {
          if (!e.candidate) {
            clearTimeout(timer);
            resolve();
          } else add(e.candidate.candidate);
        };
        pc.createOffer()
          .then((o) => pc.setLocalDescription(o))
          .catch(() => resolve());
      });
      // Some browsers only surface candidates in the SDP.
      pc.localDescription?.sdp
        .split('\n')
        .filter((l) => l.startsWith('a=candidate'))
        .forEach((l) => add(l.trim()));
    } finally {
      pc.close();
    }
    const host = candidates.filter((c) => c.type === 'host');
    return {
      candidates,
      localIps: [...new Set(host.map((c) => c.address).filter((a) => !a.endsWith('.local')))],
      publicIps: [
        ...new Set(
          candidates.filter((c) => c.type === 'srflx' || c.type === 'prflx').map((c) => c.address).filter((a) => !isPrivateIp(a)),
        ),
      ],
      mdns: host.some((c) => c.address.endsWith('.local')),
      stun,
    };
  },
};
