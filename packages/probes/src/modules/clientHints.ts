import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface ClientHintsData {
  brands: { brand: string; version: string }[];
  mobile: boolean;
  platform: string;
  platformVersion?: string;
  architecture?: string;
  bitness?: string;
  model?: string;
  uaFullVersion?: string;
  fullVersionList?: { brand: string; version: string }[];
  wow64?: boolean;
  formFactors?: string[];
}

export const clientHintsProbe: Probe<ClientHintsData> = {
  id: 'clientHints',
  title: 'User-Agent Client Hints',
  timeoutMs: 3000,
  async collect() {
    const uad = (navigator as any).userAgentData;
    if (!uad) throw new UnsupportedError('navigator.userAgentData is not available (non-Chromium browser)');
    const high = await uad
      .getHighEntropyValues([
        'architecture',
        'bitness',
        'model',
        'platformVersion',
        'uaFullVersion',
        'fullVersionList',
        'wow64',
        'formFactors',
      ])
      .catch(() => ({}));
    return {
      brands: uad.brands ?? [],
      mobile: !!uad.mobile,
      platform: uad.platform ?? '',
      ...high,
    };
  },
};
