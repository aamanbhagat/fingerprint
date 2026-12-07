import type { Probe } from '../types';
import { hash } from '../hash';

export interface MathData {
  hash: string;
  values: Record<string, number>;
}

export const mathProbe: Probe<MathData> = {
  id: 'math',
  title: 'Math engine',
  async collect() {
    const values: Record<string, number> = {
      acos: Math.acos(0.123124234234234242),
      acosh: Math.acosh(1e308),
      asinh: Math.asinh(1),
      atanh: Math.atanh(0.5),
      cbrt: Math.cbrt(100),
      cosh: Math.cosh(1),
      expm1: Math.expm1(1),
      exp: Math.exp(1),
      log1p: Math.log1p(10),
      sinh: Math.sinh(1),
      tan: Math.tan(-1e300),
      tanh: Math.tanh(1),
      pow: Math.pow(Math.PI, -100),
    };
    return { hash: hash(JSON.stringify(values)), values };
  },
};
