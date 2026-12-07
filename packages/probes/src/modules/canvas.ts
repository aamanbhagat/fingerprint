import type { Probe } from '../types';
import { UnsupportedError } from '../types';
import { hash } from '../hash';

export interface CanvasData {
  hash: string;
  textHash: string;
  /** Rendering the same image twice produced different pixels: noise is being injected. */
  unstable: boolean;
  /** A solid-colour fill read back with altered pixel values. */
  pixelTampering: boolean;
  /** toDataURL output is suspiciously short / blank (blocked). */
  blocked: boolean;
  dataUrlLength: number;
}

function draw(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new UnsupportedError('2D canvas unavailable');
  canvas.width = 280;
  canvas.height = 60;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f60';
  ctx.fillRect(100, 1, 62, 20);
  ctx.fillStyle = '#069';
  ctx.font = '15px "Arial"';
  ctx.fillText('Prism fp, 😃 <canvas> 1.0', 2, 15);
  ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
  ctx.font = '18px "Times New Roman"';
  ctx.fillText('Cwm fjordbank glyphs vext quiz', 4, 45);
  ctx.globalCompositeOperation = 'multiply';
  for (const [color, x] of [['#f2f', 40], ['#2ff', 80], ['#ff2', 60]] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, 40, 40, 0, Math.PI * 2, true);
    ctx.closePath();
    ctx.fill();
  }
  return canvas.toDataURL();
}

function textOnly() {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 30;
  const ctx = c.getContext('2d')!;
  ctx.font = '16px sans-serif';
  ctx.fillText('Hello, world!', 2, 20);
  return c.toDataURL();
}

function pixelTampered(): boolean {
  const c = document.createElement('canvas');
  c.width = c.height = 8;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgb(10, 20, 30)';
  ctx.fillRect(0, 0, 8, 8);
  const { data } = ctx.getImageData(0, 0, 8, 8);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] !== 10 || data[i + 1] !== 20 || data[i + 2] !== 30 || data[i + 3] !== 255) return true;
  }
  return false;
}

export const canvasProbe: Probe<CanvasData> = {
  id: 'canvas',
  title: 'Canvas fingerprint',
  async collect() {
    const a = draw(document.createElement('canvas'));
    const b = draw(document.createElement('canvas'));
    return {
      hash: hash(a),
      textHash: hash(textOnly()),
      unstable: a !== b,
      pixelTampering: pixelTampered(),
      blocked: a.length < 1000,
      dataUrlLength: a.length,
    };
  },
};
