import type { Probe } from '../types';

export interface ScreenData {
  width: number;
  height: number;
  availWidth: number;
  availHeight: number;
  availLeft?: number;
  availTop?: number;
  colorDepth: number;
  pixelDepth: number;
  devicePixelRatio: number;
  innerWidth: number;
  innerHeight: number;
  outerWidth: number;
  outerHeight: number;
  screenX: number;
  screenY: number;
  orientation?: string;
  /** Screen size as reported by CSS media queries — should equal screen.width/height. */
  mediaDeviceWidth?: number;
  mediaDeviceHeight?: number;
}

/** Binary-search the largest device-width that matches a media query. */
function mediaDimension(feature: 'device-width' | 'device-height'): number | undefined {
  if (!window.matchMedia) return undefined;
  let lo = 0;
  let hi = 20000;
  if (!matchMedia(`(min-${feature}: 1px)`).matches) return undefined;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (matchMedia(`(min-${feature}: ${mid}px)`).matches) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export const screenProbe: Probe<ScreenData> = {
  id: 'screen',
  title: 'Screen & window',
  async collect() {
    const s = screen as Screen & { availLeft?: number; availTop?: number };
    return {
      width: s.width,
      height: s.height,
      availWidth: s.availWidth,
      availHeight: s.availHeight,
      availLeft: s.availLeft,
      availTop: s.availTop,
      colorDepth: s.colorDepth,
      pixelDepth: s.pixelDepth,
      devicePixelRatio: window.devicePixelRatio,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      outerWidth: window.outerWidth,
      outerHeight: window.outerHeight,
      screenX: window.screenX,
      screenY: window.screenY,
      orientation: s.orientation?.type,
      mediaDeviceWidth: mediaDimension('device-width'),
      mediaDeviceHeight: mediaDimension('device-height'),
    };
  },
};
