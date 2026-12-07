import type { Probe } from '../types';
import { attempt } from '../util';

export interface NavigatorData {
  userAgent: string;
  appVersion: string;
  platform: string;
  vendor: string;
  product?: string;
  productSub?: string;
  oscpu?: string;
  buildID?: string;
  language: string;
  languages: string[];
  hardwareConcurrency?: number;
  deviceMemory?: number;
  maxTouchPoints: number;
  cookieEnabled: boolean;
  doNotTrack: string | null;
  globalPrivacyControl?: boolean;
  webdriver?: boolean;
  pdfViewerEnabled?: boolean;
  plugins: string[];
  mimeTypes: number;
  onLine: boolean;
  connection?: { effectiveType?: string; rtt?: number; downlink?: number; saveData?: boolean };
}

export const navigatorProbe: Probe<NavigatorData> = {
  id: 'navigator',
  title: 'Navigator',
  async collect() {
    const n = navigator as Navigator & Record<string, any>;
    const conn = n.connection;
    return {
      userAgent: n.userAgent,
      appVersion: n.appVersion,
      platform: n.platform,
      vendor: n.vendor,
      product: n.product,
      productSub: n.productSub,
      oscpu: n.oscpu,
      buildID: n.buildID,
      language: n.language,
      languages: Array.from(n.languages ?? []),
      hardwareConcurrency: n.hardwareConcurrency,
      deviceMemory: n.deviceMemory,
      maxTouchPoints: n.maxTouchPoints ?? 0,
      cookieEnabled: n.cookieEnabled,
      doNotTrack: n.doNotTrack ?? (window as any).doNotTrack ?? null,
      globalPrivacyControl: n.globalPrivacyControl,
      webdriver: n.webdriver,
      pdfViewerEnabled: n.pdfViewerEnabled,
      plugins: attempt(() => Array.from(n.plugins ?? []).map((p: Plugin) => p.name)) ?? [],
      mimeTypes: attempt(() => n.mimeTypes?.length) ?? 0,
      onLine: n.onLine,
      connection: conn
        ? { effectiveType: conn.effectiveType, rtt: conn.rtt, downlink: conn.downlink, saveData: conn.saveData }
        : undefined,
    };
  },
};
