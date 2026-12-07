import type { Probe } from '../types';

export interface CssMediaData {
  [feature: string]: string;
}

const FEATURES: Record<string, string[]> = {
  'prefers-color-scheme': ['dark', 'light'],
  'prefers-reduced-motion': ['reduce', 'no-preference'],
  'prefers-contrast': ['more', 'less', 'custom', 'no-preference'],
  'prefers-reduced-transparency': ['reduce', 'no-preference'],
  'forced-colors': ['active', 'none'],
  'inverted-colors': ['inverted', 'none'],
  'color-gamut': ['rec2020', 'p3', 'srgb'],
  'dynamic-range': ['high', 'standard'],
  pointer: ['fine', 'coarse', 'none'],
  'any-pointer': ['fine', 'coarse', 'none'],
  hover: ['hover', 'none'],
  'any-hover': ['hover', 'none'],
  'display-mode': ['fullscreen', 'standalone', 'minimal-ui', 'browser'],
};

export const cssMediaProbe: Probe<CssMediaData> = {
  id: 'cssMedia',
  title: 'CSS media features',
  async collect() {
    const out: CssMediaData = {};
    for (const [feature, values] of Object.entries(FEATURES)) {
      out[feature] = values.find((v) => matchMedia(`(${feature}: ${v})`).matches) ?? 'unknown';
    }
    return out;
  },
};
