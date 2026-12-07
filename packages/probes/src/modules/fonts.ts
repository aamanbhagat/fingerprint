import type { Probe } from '../types';
import { hash } from '../hash';

/** Fonts that ship with each OS by default; used to infer the real OS. */
export const OS_FONTS = {
  windows: [
    'Segoe UI', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Calibri', 'Cambria', 'Consolas', 'Candara',
    'Constantia', 'Corbel', 'Ebrima', 'Gadugi', 'Leelawadee UI', 'Malgun Gothic', 'Microsoft YaHei',
    'MS Gothic', 'Nirmala UI', 'Segoe Print', 'Segoe Script', 'Sitka Text', 'Yu Gothic', 'Bahnschrift',
    'Marlett', 'MV Boli', 'Javanese Text',
  ],
  mac: [
    'Helvetica Neue', 'Menlo', 'Monaco', 'Avenir', 'Avenir Next', 'Geneva', 'Lucida Grande', 'Optima',
    'Futura', 'Gill Sans', 'Hoefler Text', 'Apple Chancery', 'Apple SD Gothic Neo', 'PingFang SC',
    'Hiragino Sans', 'Didot', 'American Typewriter', 'Baskerville', 'Chalkboard SE', 'Copperplate',
    'Marker Felt', 'Noteworthy', 'Papyrus', 'Skia', 'SF Mono', 'Charter',
  ],
  linux: [
    'DejaVu Sans', 'DejaVu Serif', 'DejaVu Sans Mono', 'Liberation Sans', 'Liberation Serif',
    'Liberation Mono', 'Ubuntu', 'Ubuntu Mono', 'Noto Sans', 'Noto Serif', 'Cantarell', 'FreeSans',
    'FreeSerif', 'Nimbus Sans', 'Nimbus Roman', 'URW Gothic', 'Bitstream Vera Sans', 'Droid Sans',
    'Noto Color Emoji', 'Oxygen',
  ],
  android: ['Roboto', 'Noto Sans', 'Droid Sans', 'Droid Serif', 'Cutive Mono', 'Coming Soon', 'Dancing Script'],
  common: [
    'Arial', 'Arial Black', 'Courier New', 'Georgia', 'Times New Roman', 'Trebuchet MS', 'Verdana',
    'Comic Sans MS', 'Impact', 'Tahoma', 'Palatino', 'Garamond', 'Bookman', 'Wingdings',
    'Century Gothic', 'Franklin Gothic Medium', 'Lucida Console', 'Book Antiqua', 'Arial Narrow',
    'Microsoft Sans Serif', 'Helvetica',
  ],
} as const;

export type FontOS = keyof typeof OS_FONTS;

export interface FontsData {
  detected: string[];
  tested: number;
  byOS: Record<FontOS, number>;
  hash: string;
}

const BASES = ['monospace', 'sans-serif', 'serif'] as const;
const SAMPLE = 'mmMwWLliI0O&1@#ăšŽ漢字';

export const fontsProbe: Probe<FontsData> = {
  id: 'fonts',
  title: 'Installed fonts',
  async collect() {
    const all = Array.from(new Set(Object.values(OS_FONTS).flat()));
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;font-size:72px;line-height:normal';
    const span = document.createElement('span');
    span.textContent = SAMPLE;
    host.appendChild(span);
    document.body.appendChild(host);
    try {
      const base: Record<string, [number, number]> = {};
      for (const b of BASES) {
        span.style.fontFamily = b;
        base[b] = [span.offsetWidth, span.offsetHeight];
      }
      const detected: string[] = [];
      for (const font of all) {
        for (const b of BASES) {
          span.style.fontFamily = `"${font}", ${b}`;
          if (span.offsetWidth !== base[b][0] || span.offsetHeight !== base[b][1]) {
            detected.push(font);
            break;
          }
        }
      }
      const set = new Set(detected);
      const byOS = Object.fromEntries(
        (Object.keys(OS_FONTS) as FontOS[]).map((os) => [os, OS_FONTS[os].filter((f) => set.has(f)).length]),
      ) as Record<FontOS, number>;
      return { detected, tested: all.length, byOS, hash: hash(detected.join(',')) };
    } finally {
      host.remove();
    }
  },
};
