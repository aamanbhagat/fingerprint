# Competitive analysis: browser fingerprint & anonymity checkers

> Based on product knowledge of each site; they could not be fetched from the build sandbox.

| Site | Strengths | Gaps |
|---|---|---|
| **BrowserScan** | One "authenticity %", wide coverage (IP, WebRTC, DNS leak, canvas/WebGL/audio, TCP OS, ports, bot page) | Deductions are opaque ("−10%" with no *why* or *how to fix*); upsell-driven; no export, history, diff or API; cluttered on mobile; weak UA↔TLS check |
| **Pixelscan** | Clear "consistent / masked" verdict | Very little raw data; no explanations; a binary verdict hides nuance |
| **BrowserLeaks** | The deepest per-test technical pages | No unified score or cross-checks; dated UI; split across ~20 pages |
| **CreepJS** | Best-in-class lie and tamper detection | Developer-only UX; slow; cryptic for normal users |
| **iphey / whoer** | Simple verdicts | Shallow; ads and VPN upsell; outdated |
| **AmIUnique / Cover Your Tracks** | Uniqueness measured against real population data | No proxy, bot or network-layer checks |

## What Prism does differently

| Gap in the market | Prism |
|---|---|
| Opaque scores | Every rule shows **what we observed, why it matters, how to fix it**, plus raw evidence. The ruleset is public (`/scoring`). |
| Network layer ignored or shallow | Go collector terminates TLS itself: **JA3 / JA3n / JA4**, **Akamai HTTP/2**, header order, PROXY-aware, plus a real authoritative **DNS-leak** nameserver. |
| Checks run in isolation | **Consistency matrix**: OS, browser engine, time zone, language, IP, GPU and CPU compared across UA, Client Hints, Worker, iframe, fonts, WebGL, TLS, HTTP/2 and IP geolocation. |
| Spoofing extensions hide easily | Lie detection (native-code, prototype, receiver, Proxy checks), navigator own-props, Worker/iframe realm comparison, and canvas/audio/DOMRect noise detection. |
| Bot detection is a separate page | Built into the main score: webdriver, headless, CDP, framework globals, software GPU, plugin/permission quirks. |
| Wait for everything | Results **stream in** as each probe finishes, so the slowest probe never blocks the page. |
| No history | **Compare** any two scans (local history or shared links): score delta, changed findings, field-level diff. |
| No export / API | JSON, Markdown, print-to-PDF, **shareable permalinks** with 30-day expiry and owner deletion, a JSON API for CI. |
| Ads, trackers, upsells | None. Nothing is stored unless you press *Save & share*. |
| Dated or cluttered UI | Mobile-first, dark/light/system themes, keyboard-navigable tabs, reduced-motion support, print stylesheet. |

## Possible next steps
- **Uniqueness (entropy bits)**: aggregate opt-in hashed values from saved scans into a population table.
- **Passive TCP/IP OS fingerprint (p0f-style)**: needs raw-socket capture (CAP_NET_RAW) in the collector.
- **Port scan / local network probing check**, **extension detection**, **i18n**.
