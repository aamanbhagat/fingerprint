export type ProbeStatus = 'ok' | 'error' | 'timeout' | 'unsupported';

export interface ProbeContext {
  /** Base URL of the Go collector, e.g. https://fp.example.com */
  collectorUrl?: string;
  /** Zone the collector serves for DNS-leak tests, e.g. dns.example.com */
  dnsLeakZone?: string;
  /** STUN server for the WebRTC leak test. */
  stunUrl?: string;
  /** Fallback echo endpoint on the web app (headers + IP, no TLS data). */
  echoUrl?: string;
  signal: AbortSignal;
}

export interface Probe<T = unknown> {
  id: string;
  title: string;
  timeoutMs?: number;
  collect(ctx: ProbeContext): Promise<T>;
}

export interface ProbeResult<T = unknown> {
  id: string;
  status: ProbeStatus;
  data?: T;
  error?: string;
  durationMs: number;
}

export type ScanResults = Record<string, ProbeResult>;

/** Thrown by a probe when the API it needs is missing. */
export class UnsupportedError extends Error {
  constructor(message = 'Not supported by this browser') {
    super(message);
    this.name = 'UnsupportedError';
  }
}
