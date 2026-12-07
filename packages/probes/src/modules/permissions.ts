import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface PermissionsData {
  states: Record<string, string>;
  notificationPermission?: string;
}

const NAMES = [
  'geolocation', 'notifications', 'camera', 'microphone', 'clipboard-read', 'clipboard-write',
  'persistent-storage', 'push', 'midi', 'background-sync', 'accelerometer', 'gyroscope',
];

export const permissionsProbe: Probe<PermissionsData> = {
  id: 'permissions',
  title: 'Permissions',
  timeoutMs: 3000,
  async collect() {
    if (!navigator.permissions?.query) throw new UnsupportedError('Permissions API unavailable');
    const states: Record<string, string> = {};
    await Promise.all(
      NAMES.map(async (name) => {
        try {
          const s = await navigator.permissions.query({ name: name as PermissionName, userVisibleOnly: true } as any);
          states[name] = s.state;
        } catch {
          states[name] = 'unsupported';
        }
      }),
    );
    return { states, notificationPermission: (window as any).Notification?.permission };
  },
};
