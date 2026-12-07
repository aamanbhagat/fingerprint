import type { Probe } from '../types';
import { UnsupportedError } from '../types';
import { hash } from '../hash';

export interface SpeechData {
  count: number;
  localCount: number;
  voices: { name: string; lang: string; local: boolean; default: boolean }[];
  hash: string;
}

export const speechProbe: Probe<SpeechData> = {
  id: 'speech',
  title: 'Speech voices',
  timeoutMs: 3000,
  async collect() {
    const synth = window.speechSynthesis;
    if (!synth) throw new UnsupportedError('speechSynthesis unavailable');
    let voices = synth.getVoices();
    if (!voices.length) {
      voices = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
        const done = () => resolve(synth.getVoices());
        synth.addEventListener('voiceschanged', done, { once: true });
        setTimeout(done, 1500);
      });
    }
    const list = voices.map((v) => ({ name: v.name, lang: v.lang, local: v.localService, default: v.default }));
    return {
      count: list.length,
      localCount: list.filter((v) => v.local).length,
      voices: list,
      hash: hash(list.map((v) => `${v.name}|${v.lang}`).join(',')),
    };
  },
};
