import type { Probe } from '../types';
import { hash } from '../hash';

export interface DomRectData {
  hash: string;
  /** Two identical elements measured differently: DOMRect noise injection. */
  unstable: boolean;
}

function measure(): string {
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden';
  host.innerHTML = `
    <div style="transform:rotate(13.37deg) scale(1.0337);width:113.3px;font:17.3px serif">Prism ✓ 漢字</div>
    <div style="transform:skewX(23.1deg);width:33.33%;font:11.7px monospace;letter-spacing:.137em">rect probe 🙂</div>
    <span style="font:italic 13.9px sans-serif;transform:perspective(97px) rotateY(11deg);display:inline-block">ﬃ ẞ ǅ</span>`;
  document.body.appendChild(host);
  try {
    const out: number[] = [];
    host.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect();
      out.push(r.x, r.y, r.width, r.height);
      for (const cr of Array.from(el.getClientRects())) out.push(cr.width, cr.height);
    });
    return out.map((n) => n.toFixed(6)).join(',');
  } finally {
    host.remove();
  }
}

export const domRectProbe: Probe<DomRectData> = {
  id: 'domrect',
  title: 'DOMRect / ClientRects',
  async collect() {
    const a = measure();
    const b = measure();
    return { hash: hash(a), unstable: a !== b };
  },
};
