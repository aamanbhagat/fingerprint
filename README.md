# Prism: browser fingerprint & anonymity scanner

Prism shows what any website can learn about your browser and connection, then explains every problem it finds, why it matters and how to fix it. It is a BrowserScan / Pixelscan / CreepJS-style checker built to go further: it fingerprints the network layer (TLS JA4, HTTP/2), cross-checks every signal against the others, and lets you share, export and compare scans. See [docs/COMPETITIVE_ANALYSIS.md](docs/COMPETITIVE_ANALYSIS.md) for how it compares with existing checkers.

## Features
- **One score with explanations.** 41 public rules in 5 categories (Network, Location, Consistency, Tampering, Automation). Every deduction comes with evidence, the reason it matters and how to fix it.
- **Network fingerprinting.** A Go collector that terminates TLS itself:
  - JA3, JA3n and JA4 from the raw ClientHello
  - the Akamai HTTP/2 fingerprint
  - headers in wire order, plus proxy-header detection
  - IP intelligence: DB-IP Lite by default (MaxMind or IPinfo by config), datacenter/VPN ASNs, the live Tor exit list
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
scripts/             fetch-ipdb.sh (DB-IP Lite or MaxMind GeoLite2, for offline installs)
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
| `IPINTEL_PROVIDER` | `dbip` (default), `maxmind`, `ipinfo` (with `IPINFO_TOKEN`) or `none` |
| `IPDB_DIR`, `DBIP_AUTO_UPDATE`, `DBIP_BASE_URL` | DB-IP Lite: download directory (default `./data`), daily freshness check (default on), mirror URL |
| `DBIP_CITY_DB`, `DBIP_ASN_DB` | Use DB-IP files you manage yourself (disables auto-download) |
| `MAXMIND_CITY_DB`, `MAXMIND_ASN_DB` | Paths to GeoLite2 `.mmdb` files when `IPINTEL_PROVIDER=maxmind` |
| `TOR_EXIT_LIST_URL` | Tor exit list, refreshed every 6 h (empty string disables it) |
| `DNS_LEAK_ZONE`, `DNS_ADDR`, `DNS_ANSWER_IPV4/IPV6` | Enable the DNS-leak nameserver |
| `PASSTHROUGH_UPSTREAM`, `COLLECTOR_HOSTS` | Route TLS for other hostnames, still encrypted, to an upstream (with a PROXY-protocol header) |

### IP database
By default the collector uses **DB-IP Lite** (City + ASN). It is free, needs no account, and allows commercial use with attribution (CC BY 4.0), which the UI shows. On first start the collector downloads it into `IPDB_DIR` (about 130 MB unpacked). After that it checks daily for the monthly edition, validates each download before swapping it in without a restart, and retries every 10 minutes if a download fails.

DB-IP Lite has no time-zone field. The collector estimates the IP's time zone from its country and coordinates, using the nearest zone in the tz database's `zone1970.tab`. Because an estimate can be one zone off near borders, a 1-hour gap is reported as a warning instead of a failure.

**Switching to MaxMind later** is a configuration change, because both vendors use the same `.mmdb` format:
```bash
MAXMIND_LICENSE_KEY=… ./scripts/fetch-ipdb.sh maxmind
```
Then set `IPINTEL_PROVIDER=maxmind`, `MAXMIND_CITY_DB=/data/GeoLite2-City.mmdb` and `MAXMIND_ASN_DB=/data/GeoLite2-ASN.mmdb`, and restart the collector. MaxMind includes real time zones, so the estimate is no longer used.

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

To run the same suite against the Workers build, start `pnpm cf:preview` and then:
```bash
cd apps/web && E2E_BASE_URL=http://localhost:8787 pnpm e2e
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
   sudo chown -R 65532 infra/data/collector
   ```
3. Start the stack:
   ```bash
   cd infra && docker compose --env-file .env up -d --build
   ```

The collector owns port 443. It fingerprints connections for `COLLECTOR_HOST` and forwards every other SNI to Caddy, still encrypted and with a PROXY-protocol header, so the website and the collector share one IP without a TLS-terminating proxy hiding the ClientHello.

## Deploy on Vercel (website) + VPS (collector)
Vercel runs the Next.js app. It cannot run the collector, which needs raw TLS on port 443 (to read JA3/JA4 and the HTTP/2 fingerprint) and DNS on port 53. So the collector goes on any small VPS with a public IP.

**1. Collector on a VPS**
1. Create an A record: `fp.example.com` pointing at the VPS IP.
2. Optional, for the DNS-leak test: `dns.example.com. NS ns1.example.com.` and `ns1.example.com. A <VPS IP>`.
3. Open ports 80, 443, 53/udp and 53/tcp, then:
   ```bash
   cp infra/collector.env.example infra/collector.env
   ```
   ```bash
   mkdir -p infra/data/collector && sudo chown -R 65532 infra/data/collector
   ```
   ```bash
   cd infra && docker compose -f docker-compose.collector.yml --env-file collector.env up -d --build
   ```
4. Check it: `curl https://fp.example.com/healthz`.

Set `ALLOWED_ORIGINS` to every origin the site is served from (the `*.vercel.app` URL and any custom domain), or browsers will block the requests.

**2. Database (optional, enables saved and shared reports)**
Create a Postgres database (Neon, Supabase, or Vercel's Postgres integration) and copy its *pooled* connection string, with `?sslmode=require`. The table is created automatically on first use. Without a database, scanning works and sharing is hidden.

**3. Website on Vercel**
1. Import the repository in Vercel.
2. Set **Root Directory** to `apps/web`. Leave "Include files outside the root directory" on; the app imports `packages/*`. The framework (Next.js) and pnpm are detected automatically.
3. Add environment variables:

   | Variable | Example |
   |---|---|
   | `COLLECTOR_URL` | `https://fp.example.com` |
   | `DNS_LEAK_ZONE` | `dns.example.com` (omit to hide the test) |
   | `SITE_URL` | `https://prism.example.com` |
   | `DATABASE_URL` | `postgres://...?sslmode=require` |
   | `RETENTION_DAYS` | `30` |
4. Deploy. These are read at request time, so changing one only needs a redeploy, not a code change.

Notes:
- The save rate limit is in memory, so on Vercel it applies per function instance. Put Vercel's firewall rate limiting on `/api/scans` if you need a hard limit.
- Without `COLLECTOR_URL`, the site falls back to `/api/echo`. IP, headers and the browser probes still work, but TLS, HTTP/2 and IP intelligence are missing.

## Deploy on Cloudflare Workers (website) + VPS (collector)
The same app also runs on Cloudflare Workers through the [OpenNext adapter](https://opennext.js.org/cloudflare). The collector still goes on a VPS: set it up exactly as in step 1 of the Vercel section, and add your `*.workers.dev` URL and custom domain to `ALLOWED_ORIGINS`.

> If your domain's DNS is on Cloudflare, set the collector's records (`fp.` and `ns1.`) to **DNS only (grey cloud)**. When Cloudflare proxies them, it terminates TLS itself and every visitor shows Cloudflare's TLS fingerprint instead of their own. Proxying the website's own hostname is fine.

**Option A: deploy from your machine**
```bash
cd apps/web && pnpm wrangler login
```
```bash
pnpm cf:deploy
```

**Option B: deploy on every push (Workers Builds)**
In the Cloudflare dashboard, go to **Workers & Pages → Create → Import a repository** and use these settings:
- Root directory: `apps/web`
- Build command: `pnpm opennextjs-cloudflare build`
- Deploy command: `pnpm opennextjs-cloudflare deploy`

**Settings** (Worker → Settings → Variables and Secrets). `keep_vars` in `wrangler.jsonc` stops deploys from wiping them.

| Variable | Type | Example |
|---|---|---|
| `COLLECTOR_URL` | Text | `https://fp.example.com` |
| `DNS_LEAK_ZONE` | Text | `dns.example.com` (omit to hide the test) |
| `SITE_URL` | Text | `https://prism.example.com` |
| `RETENTION_DAYS` | Text | `30` |
| `DATABASE_URL` | Secret | `postgres://...?sslmode=require` |

**Database:** any Postgres works. Hyperdrive is recommended: it pools connections close to the database, so each request avoids a fresh TLS handshake. Create it and use it in place of `DATABASE_URL`:
```bash
pnpm wrangler hyperdrive create prism-db --connection-string="postgres://USER:PASSWORD@HOST:5432/DB"
```
Then uncomment the `hyperdrive` block in `apps/web/wrangler.jsonc` and paste the printed id.

**Custom domain:** go to Worker → Settings → Domains & Routes → Add → Custom domain.

**Local preview in the real Workers runtime:** put the settings in `apps/web/.dev.vars` (same `KEY=value` format, git-ignored), then:
```bash
cd apps/web && pnpm cf:preview
```

Notes:
- **Without a collector:** the `/api/echo` fallback still returns IP, ASN, city and time zone, from Cloudflare's request metadata. TLS and HTTP/2 fingerprints always need the collector.
- **Rate limiting:** the save limit is per isolate. For a hard limit, add a WAF rate-limiting rule on `/api/scans` (the free plan includes one).
- **Bundle size:** about 1 MB gzipped, under the 3 MB free-plan limit.

## Privacy
Probes run in the browser. IP lookups use a local database, never a third-party API. The collector echoes what it sees and logs nothing. DNS-leak tokens live in memory for 5 minutes. Saved reports are kept for 30 days. See `/privacy`.
