# Prism: browser fingerprint & anonymity scanner

Prism shows what any website can learn about your browser and connection, then explains every problem it finds, why it matters and how to fix it. It is a BrowserScan / Pixelscan / CreepJS-style checker built to go further: it fingerprints the network layer (TLS JA4, HTTP/2), cross-checks every signal against the others, and lets you share, export and compare scans. See [docs/COMPETITIVE_ANALYSIS.md](docs/COMPETITIVE_ANALYSIS.md) for how it compares with existing checkers.

## Features
- **One score with explanations.** 41 public rules in 5 categories (Network, Location, Consistency, Tampering, Automation). Every deduction comes with evidence, the reason it matters and how to fix it.
- **Network fingerprinting.** A Go collector that terminates TLS itself:
  - JA3, JA3n and JA4 from the raw ClientHello
  - the Akamai HTTP/2 fingerprint
  - headers in wire order, plus proxy-header detection
  - IP intelligence: MaxMind, datacenter/VPN ASNs, the live Tor exit list
  - an authoritative DNS server for **DNS-leak** tests
- **23 browser probes.**
  - Navigator, Client Hints, Intl and time zone, screen
  - WebRTC leak, DNS leak
  - Canvas, WebGL, WebGPU, audio, fonts, DOMRect, math
  - Speech voices, media devices, permissions, storage, CSS media features
  - Lie detection, Web Worker and iframe realm comparison
  - Automation: webdriver, CDP, headless, Selenium/Playwright/Puppeteer artifacts
- **Consistency matrix.** Each fact is compared across independent sources (UA string, Client Hints, Worker, iframe, fonts, GPU, TLS, HTTP/2, IP).
- **Streaming UI.** Results appear as each probe finishes. Dark/light/system themes, mobile-first, accessible.
- **Share, export and compare.**
  - Permalinks that expire after 30 days and can be deleted by their creator
  - JSON, Markdown and PDF export
  - Diff any two scans
- **Tool pages** for IP, WebRTC, DNS leak, TLS, HTTP headers, canvas, WebGL, audio, fonts, bot detection, Client Hints and time zone.
- **JSON API**: `GET /v1/fingerprint` on the collector, plus `GET/POST/DELETE /api/scans`.

## Layout
```
apps/web/            Next.js 15 app (UI, API routes, Postgres via Drizzle), Playwright e2e tests
packages/probes/     Browser probe library + streaming runner (TypeScript, no React)
packages/scoring/    Rule engine, consistency signals, knowledge tables (shared by UI and API)
services/collector/  Go service: TLS/H2 fingerprinting, IP intel, DNS-leak nameserver, SNI passthrough
infra/               docker-compose (prod + dev), Caddyfile, .env.example
scripts/             fetch-geoip.sh (MaxMind GeoLite2)
```

## Development
Requirements: Node 22, pnpm 10, Go 1.24, and optionally Postgres (only for sharing).

```bash
pnpm install
```

```bash
cd services/collector && go run ./cmd/collector   # https://localhost:8443, self-signed certificate
```

```bash
COLLECTOR_URL=https://localhost:8443 DATABASE_URL=postgres://prism:prism@localhost:5432/prism pnpm dev
```

Open https://localhost:8443/healthz once and accept the self-signed certificate, otherwise the browser blocks the collector. Without the collector, the app falls back to `/api/echo`, which gives the IP and headers but no TLS or HTTP/2 data. Without `DATABASE_URL`, *Save & share* is hidden.

`infra/docker-compose.dev.yml` starts Postgres and the collector if you prefer containers.

### Collector environment variables
| Variable | Purpose |
|---|---|
| `LISTEN_ADDR` | HTTPS listener (default `:8443`) |
| `TLS_CERT`, `TLS_KEY` / `AUTOCERT_DOMAINS`, `AUTOCERT_EMAIL`, `AUTOCERT_CACHE` | Certificates from files, or from Let's Encrypt (TLS-ALPN-01) |
| `ALLOWED_ORIGINS` | CORS origins (comma-separated, default `*`) |
| `IPINTEL_PROVIDER` | `maxmind` (default) or `ipinfo` (with `IPINFO_TOKEN`) |
| `MAXMIND_CITY_DB`, `MAXMIND_ASN_DB` | Paths to GeoLite2 `.mmdb` files |
| `TOR_EXIT_LIST_URL` | Tor exit list, refreshed every 6 h (empty string disables it) |
| `DNS_LEAK_ZONE`, `DNS_ADDR`, `DNS_ANSWER_IPV4/IPV6` | Enable the DNS-leak nameserver |
| `PASSTHROUGH_UPSTREAM`, `COLLECTOR_HOSTS` | Route TLS for other hostnames, still encrypted, to an upstream (with a PROXY-protocol header) |

### Web environment variables
`COLLECTOR_URL`, `DNS_LEAK_ZONE`, `STUN_URL`, `DATABASE_URL`, `SITE_URL`, `RETENTION_DAYS`. They are read at request time, so one image works in every environment.

## Tests
```bash
pnpm test                                   # vitest: probes + scoring rules
```

```bash
cd services/collector && go test ./...      # ClientHello/JA4, HTTP/2, DNS, IP intel, server, passthrough
```

```bash
cd apps/web && DATABASE_URL=… pnpm e2e      # Playwright: full scan, share, compare, tools, theme, mobile
```

The e2e suite checks that headless Playwright is classified as **Automated** and that Chromium's TLS fingerprint is recognised as Chromium (`…_8daaf6152771_…`).

## Deployment (single host)
1. Create DNS records:
   - `SITE_HOST` and `COLLECTOR_HOST`: A records pointing to the server.
   - Optional DNS-leak test: delegate `DNS_LEAK_ZONE` with an NS record pointing to the server.
2. Prepare the environment and data directory:
   ```bash
   cp infra/.env.example infra/.env
   ```
   ```bash
   MAXMIND_LICENSE_KEY=… ./scripts/fetch-geoip.sh
   ```
   ```bash
   sudo chown -R 65532 infra/data/collector
   ```
3. Start the stack:
   ```bash
   cd infra && docker compose --env-file .env up -d --build
   ```

The collector owns port 443. It fingerprints connections for `COLLECTOR_HOST` and forwards every other SNI to Caddy, still encrypted and with a PROXY-protocol header, so the website and the collector share one IP without a TLS-terminating proxy hiding the ClientHello.

## Privacy
Probes run in the browser. The collector echoes what it sees and logs nothing. DNS-leak tokens live in memory for 5 minutes. Saved reports are kept for 30 days. See `/privacy`.
