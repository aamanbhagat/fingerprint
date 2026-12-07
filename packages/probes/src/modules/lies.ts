import type { Probe } from '../types';

export interface LiesData {
  /** API paths whose implementation looks patched by script (spoofing extension / antidetect). */
  lies: { api: string; reasons: string[] }[];
  /** Properties defined directly on the navigator instance instead of Navigator.prototype. */
  navigatorOwnProps: string[];
  checked: number;
}

const TARGETS: [string, () => any, string, 'get' | 'value'][] = [
  ['Navigator.userAgent', () => Navigator.prototype, 'userAgent', 'get'],
  ['Navigator.platform', () => Navigator.prototype, 'platform', 'get'],
  ['Navigator.languages', () => Navigator.prototype, 'languages', 'get'],
  ['Navigator.hardwareConcurrency', () => Navigator.prototype, 'hardwareConcurrency', 'get'],
  ['Navigator.deviceMemory', () => Navigator.prototype, 'deviceMemory', 'get'],
  ['Navigator.webdriver', () => Navigator.prototype, 'webdriver', 'get'],
  ['Navigator.plugins', () => Navigator.prototype, 'plugins', 'get'],
  ['Navigator.maxTouchPoints', () => Navigator.prototype, 'maxTouchPoints', 'get'],
  ['Screen.width', () => Screen.prototype, 'width', 'get'],
  ['Screen.height', () => Screen.prototype, 'height', 'get'],
  ['Screen.colorDepth', () => Screen.prototype, 'colorDepth', 'get'],
  ['HTMLCanvasElement.toDataURL', () => HTMLCanvasElement.prototype, 'toDataURL', 'value'],
  ['HTMLCanvasElement.getContext', () => HTMLCanvasElement.prototype, 'getContext', 'value'],
  ['CanvasRenderingContext2D.getImageData', () => CanvasRenderingContext2D.prototype, 'getImageData', 'value'],
  ['CanvasRenderingContext2D.measureText', () => CanvasRenderingContext2D.prototype, 'measureText', 'value'],
  ['WebGLRenderingContext.getParameter', () => WebGLRenderingContext.prototype, 'getParameter', 'value'],
  ['WebGL2RenderingContext.getParameter', () => (window as any).WebGL2RenderingContext?.prototype, 'getParameter', 'value'],
  ['AudioBuffer.getChannelData', () => AudioBuffer.prototype, 'getChannelData', 'value'],
  ['Date.getTimezoneOffset', () => Date.prototype, 'getTimezoneOffset', 'value'],
  ['Intl.DateTimeFormat.resolvedOptions', () => Intl.DateTimeFormat.prototype, 'resolvedOptions', 'value'],
  ['Element.getBoundingClientRect', () => Element.prototype, 'getBoundingClientRect', 'value'],
  ['Element.getClientRects', () => Element.prototype, 'getClientRects', 'value'],
  ['HTMLElement.offsetWidth', () => HTMLElement.prototype, 'offsetWidth', 'get'],
  ['RTCPeerConnection.createOffer', () => (window as any).RTCPeerConnection?.prototype, 'createOffer', 'value'],
  ['Function.toString', () => Function.prototype, 'toString', 'value'],
];

const NATIVE = /^function [\w$]*\(\) \{\s*\[native code\]\s*\}$/;
const NATIVE_GET = /^function (get )?[\w$]*\(\) \{\s*\[native code\]\s*\}$/;

export function inspectFunction(fn: Function, kind: 'get' | 'value'): string[] {
  const reasons: string[] = [];
  const fts = Function.prototype.toString;
  let src = '';
  try {
    src = fts.call(fn);
  } catch {
    reasons.push('toString throws');
    return reasons;
  }
  if (!(kind === 'get' ? NATIVE_GET : NATIVE).test(src)) reasons.push('source is not native code');
  // Native methods and getters never own a `prototype` property; plain JS functions do.
  if (Object.prototype.hasOwnProperty.call(fn, 'prototype')) reasons.push('has a prototype property');
  // Native functions can't be used as constructors; `class extends` on a Proxy/normal fn behaves differently.
  try {
    new (fn as any)();
    reasons.push('callable as constructor');
  } catch {
    /* expected */
  }
  // toString of toString should itself be native, otherwise toString was patched to hide changes.
  try {
    if (!NATIVE.test(fts.call(fn.toString))) reasons.push('toString override');
  } catch {
    /* ignore */
  }
  // Proxies leak through Object.create(fn).toString(): natives throw an "incompatible receiver" TypeError.
  try {
    Object.create(fn).toString();
    reasons.push('Object.create toString did not throw');
  } catch (e) {
    if (!(e instanceof TypeError)) reasons.push('unexpected error type');
  }
  return reasons;
}

export const liesProbe: Probe<LiesData> = {
  id: 'lies',
  title: 'API tampering',
  async collect() {
    const lies: LiesData['lies'] = [];
    let checked = 0;
    for (const [api, getProto, prop, kind] of TARGETS) {
      let proto: any;
      try {
        proto = getProto();
      } catch {
        continue;
      }
      if (!proto) continue;
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc) continue;
      const fn = kind === 'get' ? desc.get : desc.value;
      if (typeof fn !== 'function') {
        lies.push({ api, reasons: [`${kind === 'get' ? 'getter' : 'method'} replaced with a non-function`] });
        continue;
      }
      checked++;
      const reasons = inspectFunction(fn, kind);
      if (kind === 'get') {
        // A native getter called on the wrong receiver throws "Illegal invocation".
        try {
          fn.call(Object.create(proto));
          if (api.startsWith('Navigator') || api.startsWith('Screen')) reasons.push('getter accepts foreign receiver');
        } catch {
          /* expected */
        }
      }
      if (reasons.length) lies.push({ api, reasons });
    }
    const navigatorOwnProps = Object.getOwnPropertyNames(navigator);
    return { lies, navigatorOwnProps, checked };
  },
};
