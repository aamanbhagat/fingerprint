import type { Probe } from '../types';
import { attempt, attemptAsync } from '../util';

export interface StorageData {
  cookies: boolean;
  localStorage: boolean;
  sessionStorage: boolean;
  indexedDB: boolean;
  serviceWorker: boolean;
  quotaMB?: number;
  usageMB?: number;
  persisted?: boolean;
}

export const storageProbe: Probe<StorageData> = {
  id: 'storage',
  title: 'Storage & cookies',
  timeoutMs: 3000,
  async collect() {
    const cookies =
      attempt(() => {
        document.cookie = 'prism_probe=1; SameSite=Lax; path=/';
        const ok = document.cookie.includes('prism_probe=1');
        document.cookie = 'prism_probe=; Max-Age=0; path=/';
        return ok;
      }) ?? false;
    const store = (s: () => Storage) =>
      attempt(() => {
        s().setItem('__prism', '1');
        s().removeItem('__prism');
        return true;
      }) ?? false;
    const est = await attemptAsync(() => navigator.storage?.estimate?.() ?? Promise.resolve(undefined));
    const persisted = await attemptAsync(() => navigator.storage?.persisted?.() ?? Promise.resolve(undefined));
    return {
      cookies,
      localStorage: store(() => localStorage),
      sessionStorage: store(() => sessionStorage),
      indexedDB: !!attempt(() => window.indexedDB),
      serviceWorker: 'serviceWorker' in navigator,
      quotaMB: est?.quota ? Math.round(est.quota / 1048576) : undefined,
      usageMB: est?.usage !== undefined ? Math.round((est.usage / 1048576) * 100) / 100 : undefined,
      persisted,
    };
  },
};
