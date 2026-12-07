import type {
  AutomationData, CanvasData, ClientHintsData, CollectorData, CssMediaData, DomRectData, FontsData,
  IntlData, LiesData, NavigatorData, RealmSnapshot, ScanResults, ScreenData, WebGLData, WebGPUData,
  WebRTCData, DnsLeakData, AudioData, StorageData,
} from '@prism/probes';
import { OS_FONTS } from '@prism/probes';
import { type OS, type ParsedUA, osFromClientHints, osFromGpu, osFromPlatform, parseUA } from './ua';
import { h2FamilyFromPseudo, tlsFamilyFromJa4 } from './knowledge';

interface ProbeDataMap {
  navigator: NavigatorData;
  screen: ScreenData;
  intl: IntlData;
  clientHints: ClientHintsData;
  canvas: CanvasData;
  webgl: WebGLData;
  webgpu: WebGPUData;
  audio: AudioData;
  fonts: FontsData;
  domrect: DomRectData;
  webrtc: WebRTCData;
  dnsLeak: DnsLeakData;
  lies: LiesData;
  worker: RealmSnapshot;
  iframe: RealmSnapshot;
  automation: AutomationData;
  collector: CollectorData;
  cssMedia: CssMediaData;
  storage: StorageData;
}

export class ScanContext {
  readonly ua?: ParsedUA;
  readonly now: Date;

  constructor(
    readonly results: ScanResults,
    now?: Date,
  ) {
    this.now = now ?? new Date();
    const n = this.get('navigator');
    if (n) this.ua = parseUA(n.userAgent);
  }

  /** Data of a probe that finished successfully. */
  get<K extends keyof ProbeDataMap>(id: K): ProbeDataMap[K] | undefined {
    const r = this.results[id];
    return r && r.status === 'ok' ? (r.data as ProbeDataMap[K]) : undefined;
  }

  /** True once the probe settled (any status). */
  settled(id: string): boolean {
    return id in this.results;
  }

  header(name: string): string | undefined {
    const c = this.get('collector');
    const h = c?.headers?.find(([k]) => k.toLowerCase() === name.toLowerCase());
    return h?.[1];
  }

  get clientHintsOS(): OS | undefined {
    return osFromClientHints(this.get('clientHints')?.platform);
  }

  get platformOS(): OS[] | undefined {
    return osFromPlatform(this.get('navigator')?.platform);
  }

  get gpuRenderer(): string | undefined {
    const w = this.get('webgl');
    return w?.unmaskedRenderer ?? w?.renderer;
  }

  get gpuOS(): OS[] | undefined {
    const w = this.get('webgl');
    if (!w || w.software) return undefined;
    return osFromGpu(this.gpuRenderer);
  }

  /** OS inferred from installed system fonts, if the signal is strong enough. */
  get fontsOS(): OS | undefined {
    const f = this.get('fonts');
    if (!f) return undefined;
    const ranked = (['windows', 'mac', 'linux'] as const)
      .map((os) => ({ os, n: f.byOS[os], ratio: f.byOS[os] / OS_FONTS[os].length }))
      .sort((a, b) => b.ratio - a.ratio);
    const [top, next] = ranked;
    if (top.n >= 5 && top.ratio >= 2 * next.ratio) return top.os;
    return undefined;
  }

  get tlsFamily(): string | undefined {
    const tls = this.get('collector')?.tls;
    return tls?.family || tlsFamilyFromJa4(tls?.ja4);
  }

  get h2Family(): string | undefined {
    const h2 = this.get('collector')?.http2;
    return h2?.family || h2FamilyFromPseudo(h2?.pseudoHeaderOrder, h2?.windowUpdate);
  }

  /** Family the UA claims, in TLS-stack terms. */
  get uaStack(): string | undefined {
    const ua = this.ua;
    if (!ua || ua.browser === 'unknown') return undefined;
    if (ua.engine === 'webkit') return 'safari';
    if (ua.engine === 'gecko') return 'firefox';
    return 'chromium';
  }
}
