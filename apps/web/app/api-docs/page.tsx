import type { Metadata } from 'next';
import { getPublicConfig } from '@/lib/config';

export const metadata: Metadata = { title: 'API', description: 'Use Prism from scripts and CI: fetch network fingerprints and saved reports as JSON.' };
export const dynamic = 'force-dynamic';

function Code({ children }: { children: string }) {
  return <pre className="card overflow-x-auto p-4 font-mono text-[13px] leading-relaxed">{children}</pre>;
}

export default function ApiDocs() {
  const cfg = getPublicConfig();
  const collector = cfg.collectorUrl ?? 'https://fp.example.com';
  return (
    <article className="max-w-3xl space-y-8 leading-relaxed">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">API</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          Everything the UI shows is available as JSON, so you can test browser profiles, scrapers and proxies in CI.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Network fingerprint</h2>
        <p>
          <code className="font-mono text-sm">GET {collector}/v1/fingerprint</code> returns what the server sees about the
          calling client: IP intelligence, TLS (JA3, JA3n, JA4, raw ClientHello lists), HTTP/2 Akamai fingerprint, and
          headers in wire order. Call it from the client you want to test, not from a server.
        </p>
        <Code>{`curl -s ${collector}/v1/fingerprint | jq '{ip: .ip.ip, ja4: .tls.ja4, h2: .http2.akamai}'`}</Code>
        <Code>{`{
  "ip": { "ip": "203.0.113.7", "countryCode": "US", "timeZone": "America/New_York",
          "asn": 7922, "org": "Comcast", "isDatacenter": false, "isVpn": false, "isTor": false },
  "protocol": "h2",
  "tls": { "ja4": "t13d1516h2_8daaf6152771_02713d6af862", "ja3Hash": "…", "family": "chromium", … },
  "http2": { "akamai": "1:65536;2:0;4:6291456;6:262144|15663105|0|m,a,s,p", "family": "chromium", … },
  "headers": [["sec-ch-ua", "…"], ["user-agent", "…"], …],
  "proxyHeaders": []
}`}</Code>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Saved reports</h2>
        <p>
          <code className="font-mono text-sm">GET /api/scans/:id</code> returns a saved report with its score, verdict,
          category scores, findings, consistency signals and raw probe results (add <code className="font-mono text-sm">?results=0</code> to omit them).
          Reports are re-scored with the current ruleset each time they are fetched.
        </p>
        <Code>{`curl -s ${cfg.siteUrl}/api/scans/AbCdEf1234 | jq '.score, .verdict, [.findings[] | select(.status=="fail") | .id]'`}</Code>
        <p>
          <code className="font-mono text-sm">POST /api/scans</code> with <code className="font-mono text-sm">{'{ "results": { … } }'}</code> saves
          a scan and returns <code className="font-mono text-sm">{'{ id, deleteToken, expiresAt }'}</code>.{' '}
          <code className="font-mono text-sm">DELETE /api/scans/:id</code> with header <code className="font-mono text-sm">x-delete-token</code> removes it.
          Writes are rate-limited to 10 per minute per IP.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Automating a full scan</h2>
        <p>Drive the scan page with any browser automation tool and read the report from the page:</p>
        <Code>{`// Playwright
const page = await browser.newPage();
await page.goto('${cfg.siteUrl}/');
await page.getByRole('button', { name: 'Scan again' }).waitFor(); // enabled once all checks finish
await page.getByRole('button', { name: 'JSON' }).click(); // or "Save & share" for a link`}</Code>
      </section>
    </article>
  );
}
