export * from './types';
export * from './hash';
export * from './runner';
export { tzOffsetMinutes } from './modules/intl';
export { isPrivateIp, parseCandidate } from './modules/webrtc';
export { OS_FONTS } from './modules/fonts';
export type { FontOS } from './modules/fonts';

export type { NavigatorData } from './modules/navigator';
export type { ScreenData } from './modules/screen';
export type { IntlData } from './modules/intl';
export type { ClientHintsData } from './modules/clientHints';
export type { CanvasData } from './modules/canvas';
export type { WebGLData } from './modules/webgl';
export type { WebGPUData } from './modules/webgpu';
export type { AudioData } from './modules/audio';
export type { FontsData } from './modules/fonts';
export type { DomRectData } from './modules/domrect';
export type { MathData } from './modules/math';
export type { SpeechData } from './modules/speech';
export type { MediaDevicesData } from './modules/mediaDevices';
export type { PermissionsData } from './modules/permissions';
export type { StorageData } from './modules/storage';
export type { CssMediaData } from './modules/cssMedia';
export type { WebRTCData, WebRTCCandidate } from './modules/webrtc';
export type { DnsLeakData, DnsResolver } from './modules/dnsLeak';
export type { LiesData } from './modules/lies';
export type { RealmSnapshot } from './modules/contexts';
export type { AutomationData } from './modules/automation';
export type { CollectorData, IpIntel, TlsFingerprint, Http2Fingerprint } from './modules/collector';

import { navigatorProbe } from './modules/navigator';
import { screenProbe } from './modules/screen';
import { intlProbe } from './modules/intl';
import { clientHintsProbe } from './modules/clientHints';
import { canvasProbe } from './modules/canvas';
import { webglProbe } from './modules/webgl';
import { webgpuProbe } from './modules/webgpu';
import { audioProbe } from './modules/audio';
import { fontsProbe } from './modules/fonts';
import { domRectProbe } from './modules/domrect';
import { mathProbe } from './modules/math';
import { speechProbe } from './modules/speech';
import { mediaDevicesProbe } from './modules/mediaDevices';
import { permissionsProbe } from './modules/permissions';
import { storageProbe } from './modules/storage';
import { cssMediaProbe } from './modules/cssMedia';
import { webrtcProbe } from './modules/webrtc';
import { dnsLeakProbe } from './modules/dnsLeak';
import { liesProbe } from './modules/lies';
import { workerProbe, iframeProbe } from './modules/contexts';
import { automationProbe } from './modules/automation';
import { collectorProbe } from './modules/collector';
import type { Probe } from './types';

/** Every probe, in display order. */
export const ALL_PROBES: Probe[] = [
  collectorProbe,
  navigatorProbe,
  clientHintsProbe,
  intlProbe,
  screenProbe,
  webrtcProbe,
  dnsLeakProbe,
  automationProbe,
  liesProbe,
  workerProbe,
  iframeProbe,
  canvasProbe,
  webglProbe,
  webgpuProbe,
  audioProbe,
  fontsProbe,
  domRectProbe,
  mathProbe,
  speechProbe,
  mediaDevicesProbe,
  permissionsProbe,
  storageProbe,
  cssMediaProbe,
];

export const PROBES_BY_ID: Record<string, Probe> = Object.fromEntries(ALL_PROBES.map((p) => [p.id, p]));

export {
  navigatorProbe, screenProbe, intlProbe, clientHintsProbe, canvasProbe, webglProbe, webgpuProbe,
  audioProbe, fontsProbe, domRectProbe, mathProbe, speechProbe, mediaDevicesProbe, permissionsProbe,
  storageProbe, cssMediaProbe, webrtcProbe, dnsLeakProbe, liesProbe, workerProbe, iframeProbe,
  automationProbe, collectorProbe,
};
