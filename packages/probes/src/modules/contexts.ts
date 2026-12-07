import type { Probe } from '../types';
import { UnsupportedError } from '../types';

/** The same high-signal values read from a different JS realm. */
export interface RealmSnapshot {
  userAgent: string;
  platform: string;
  language: string;
  languages: string[];
  hardwareConcurrency?: number;
  deviceMemory?: number;
  timeZone: string;
  uaDataPlatform?: string;
  webglRenderer?: string;
}

// Runs inside a dedicated Web Worker. Spoofing extensions often patch only the
// page's main window, so the worker reveals the browser's real values.
const WORKER_SRC = `
self.onmessage = () => {
  const n = self.navigator;
  let webglRenderer;
  try {
    const c = new OffscreenCanvas(1, 1);
    const gl = c.getContext('webgl');
    const d = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (d) webglRenderer = String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL));
  } catch (e) {}
  postMessage({
    userAgent: n.userAgent,
    platform: n.platform,
    language: n.language,
    languages: Array.from(n.languages || []),
    hardwareConcurrency: n.hardwareConcurrency,
    deviceMemory: n.deviceMemory,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    uaDataPlatform: n.userAgentData ? n.userAgentData.platform : undefined,
    webglRenderer,
  });
};`;

export const workerProbe: Probe<RealmSnapshot> = {
  id: 'worker',
  title: 'Web Worker values',
  timeoutMs: 4000,
  async collect() {
    if (typeof Worker === 'undefined') throw new UnsupportedError('Web Workers unavailable');
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'application/javascript' }));
    try {
      const worker = new Worker(url);
      const data = await new Promise<RealmSnapshot>((resolve, reject) => {
        worker.onmessage = (e) => resolve(e.data);
        worker.onerror = (e) => reject(new Error(e.message || 'Worker failed'));
        worker.postMessage(0);
      });
      worker.terminate();
      return data;
    } finally {
      URL.revokeObjectURL(url);
    }
  },
};

export const iframeProbe: Probe<RealmSnapshot> = {
  id: 'iframe',
  title: 'Iframe values',
  timeoutMs: 3000,
  async collect() {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'display:none';
    frame.setAttribute('aria-hidden', 'true');
    frame.srcdoc = '<!doctype html><title>p</title>';
    document.body.appendChild(frame);
    try {
      await new Promise<void>((r) => {
        frame.onload = () => r();
        setTimeout(r, 1000);
      });
      const w = frame.contentWindow as (Window & typeof globalThis) | null;
      if (!w) throw new UnsupportedError('iframe window unavailable');
      const n = w.navigator as Navigator & Record<string, any>;
      let webglRenderer: string | undefined;
      try {
        const gl = w.document.createElement('canvas').getContext('webgl');
        const d = gl?.getExtension('WEBGL_debug_renderer_info');
        if (gl && d) webglRenderer = String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL));
      } catch {
        /* ignore */
      }
      return {
        userAgent: n.userAgent,
        platform: n.platform,
        language: n.language,
        languages: Array.from(n.languages ?? []),
        hardwareConcurrency: n.hardwareConcurrency,
        deviceMemory: n.deviceMemory,
        timeZone: new w.Intl.DateTimeFormat().resolvedOptions().timeZone,
        uaDataPlatform: n.userAgentData?.platform,
        webglRenderer,
      };
    } finally {
      frame.remove();
    }
  },
};
