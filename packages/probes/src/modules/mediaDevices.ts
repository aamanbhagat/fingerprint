import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface MediaDevicesData {
  audioinput: number;
  audiooutput: number;
  videoinput: number;
}

export const mediaDevicesProbe: Probe<MediaDevicesData> = {
  id: 'mediaDevices',
  title: 'Media devices',
  timeoutMs: 3000,
  async collect() {
    if (!navigator.mediaDevices?.enumerateDevices) throw new UnsupportedError('enumerateDevices unavailable');
    const devices = await navigator.mediaDevices.enumerateDevices();
    const count = (k: MediaDeviceKind) => devices.filter((d) => d.kind === k).length;
    return { audioinput: count('audioinput'), audiooutput: count('audiooutput'), videoinput: count('videoinput') };
  },
};
