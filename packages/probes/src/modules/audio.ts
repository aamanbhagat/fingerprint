import type { Probe } from '../types';
import { UnsupportedError } from '../types';
import { attempt } from '../util';

export interface AudioData {
  sum: number;
  hash: string;
  /** Two identical renders differed: audio noise injection. */
  unstable: boolean;
  sampleRate?: number;
  baseLatency?: number;
  maxChannelCount?: number;
}

async function render(): Promise<number> {
  const Ctx = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (!Ctx) throw new UnsupportedError('OfflineAudioContext unavailable');
  const ctx: OfflineAudioContext = new Ctx(1, 5000, 44100);
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.value = 10000;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -50;
  comp.knee.value = 40;
  comp.ratio.value = 12;
  comp.attack.value = 0;
  comp.release.value = 0.25;
  osc.connect(comp);
  comp.connect(ctx.destination);
  osc.start(0);
  const buffer = await ctx.startRendering();
  const data = buffer.getChannelData(0);
  let sum = 0;
  for (let i = 4500; i < 5000; i++) sum += Math.abs(data[i]);
  return sum;
}

export const audioProbe: Probe<AudioData> = {
  id: 'audio',
  title: 'Audio fingerprint',
  timeoutMs: 5000,
  async collect() {
    const a = await render();
    const b = await render();
    const live = attempt(() => {
      const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!AC) return undefined;
      const c: AudioContext = new AC();
      const r = { sampleRate: c.sampleRate, baseLatency: c.baseLatency, maxChannelCount: c.destination.maxChannelCount };
      void c.close();
      return r;
    });
    return {
      sum: a,
      hash: a.toFixed(10).replace('.', '').slice(0, 14),
      unstable: a !== b,
      ...live,
    };
  },
};
