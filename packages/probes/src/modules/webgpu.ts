import type { Probe } from '../types';
import { UnsupportedError } from '../types';

export interface WebGPUData {
  vendor?: string;
  architecture?: string;
  device?: string;
  description?: string;
  features: string[];
  isFallbackAdapter?: boolean;
}

export const webgpuProbe: Probe<WebGPUData> = {
  id: 'webgpu',
  title: 'WebGPU',
  timeoutMs: 4000,
  async collect() {
    const gpu = (navigator as any).gpu;
    if (!gpu) throw new UnsupportedError('WebGPU is not available');
    const adapter = await gpu.requestAdapter();
    if (!adapter) throw new UnsupportedError('No WebGPU adapter');
    const info = adapter.info ?? (await adapter.requestAdapterInfo?.()) ?? {};
    return {
      vendor: info.vendor,
      architecture: info.architecture,
      device: info.device,
      description: info.description,
      features: Array.from(adapter.features ?? []) as string[],
      isFallbackAdapter: adapter.isFallbackAdapter,
    };
  },
};
