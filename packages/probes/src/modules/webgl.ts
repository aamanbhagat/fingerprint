import type { Probe } from '../types';
import { UnsupportedError } from '../types';
import { hash, hashObject } from '../hash';
import { attempt } from '../util';

export interface WebGLData {
  version: string;
  shadingLanguage: string;
  vendor: string;
  renderer: string;
  unmaskedVendor?: string;
  unmaskedRenderer?: string;
  webgl2: boolean;
  extensions: string[];
  params: Record<string, unknown>;
  paramsHash: string;
  imageHash?: string;
  /** Renderer looks like a software rasteriser (VMs, headless browsers, servers). */
  software: boolean;
}

const PARAMS = [
  'MAX_TEXTURE_SIZE',
  'MAX_RENDERBUFFER_SIZE',
  'MAX_VIEWPORT_DIMS',
  'MAX_VERTEX_ATTRIBS',
  'MAX_VERTEX_UNIFORM_VECTORS',
  'MAX_FRAGMENT_UNIFORM_VECTORS',
  'MAX_VARYING_VECTORS',
  'MAX_COMBINED_TEXTURE_IMAGE_UNITS',
  'MAX_TEXTURE_IMAGE_UNITS',
  'MAX_VERTEX_TEXTURE_IMAGE_UNITS',
  'MAX_CUBE_MAP_TEXTURE_SIZE',
  'ALIASED_LINE_WIDTH_RANGE',
  'ALIASED_POINT_SIZE_RANGE',
  'STENCIL_BITS',
  'DEPTH_BITS',
] as const;

function renderHash(gl: WebGLRenderingContext): string | undefined {
  return attempt(() => {
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(vs, 'attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0,1);}');
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(
      fs,
      'precision mediump float;varying vec2 v;void main(){gl_FragColor=vec4(sin(v.x*12.3)*.5+.5,cos(v.y*7.1)*.5+.5,fract(v.x*v.y*91.7),1);}',
    );
    gl.compileShader(fs);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 0, 1, -0.6, 0.9, 0.9, 0.4, -1, 0.2]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    const px = new Uint8Array(64 * 64 * 4);
    gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let s = '';
    for (let i = 0; i < px.length; i += 7) s += px[i].toString(36);
    return hash(s);
  });
}

export const webglProbe: Probe<WebGLData> = {
  id: 'webgl',
  title: 'WebGL',
  async collect() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const gl2 = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
    const gl = (gl2 ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) throw new UnsupportedError('WebGL is disabled or unavailable');
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const params: Record<string, unknown> = {};
    for (const p of PARAMS) {
      const v = gl.getParameter((gl as any)[p]);
      params[p] = v && typeof v === 'object' && 'length' in v ? Array.from(v as ArrayLike<number>) : v;
    }
    const unmaskedRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : undefined;
    const renderer = String(gl.getParameter(gl.RENDERER));
    const r = (unmaskedRenderer ?? renderer).toLowerCase();
    return {
      version: String(gl.getParameter(gl.VERSION)),
      shadingLanguage: String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION)),
      vendor: String(gl.getParameter(gl.VENDOR)),
      renderer,
      unmaskedVendor: dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : undefined,
      unmaskedRenderer,
      webgl2: !!gl2,
      extensions: gl.getSupportedExtensions() ?? [],
      params,
      paramsHash: hashObject(params),
      imageHash: renderHash(gl),
      software: /swiftshader|llvmpipe|softpipe|software|mesa offscreen|microsoft basic render/.test(r),
    };
  },
};
