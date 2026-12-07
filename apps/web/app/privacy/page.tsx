import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Privacy', description: 'What Prism collects, what it stores, and for how long.' };

export default function Privacy() {
  return (
    <article className="max-w-3xl space-y-6 leading-relaxed text-zinc-700 dark:text-zinc-300">
      <h1 className="text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Privacy</h1>
      <p className="text-lg">Short version: the scan runs in your browser, and nothing is stored unless you ask us to.</p>
      <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">During a scan</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>All JavaScript checks run locally. Their results stay in your browser.</li>
        <li>
          Your browser makes one request to our network collector, which reads your IP address, TLS handshake and request
          headers and sends them straight back to you. The collector keeps no log of these values.
        </li>
        <li>
          The DNS leak test looks up random hostnames. Our DNS server keeps the resolver addresses for those random tokens
          in memory for 5 minutes, so your browser can fetch them, and then forgets them.
        </li>
        <li>
          Your IP address is looked up in a database stored on our own server (DB-IP Lite). It is never sent to a
          third-party geolocation API. If the collector is unavailable on a Cloudflare-hosted copy of the site, the
          approximate location comes from the metadata Cloudflare already attaches to each request instead.
        </li>
        <li>The WebRTC test contacts a public STUN server, as any video-call site would.</li>
        <li>Your last 10 scans are kept in your browser&apos;s localStorage for the Compare feature. Clearing site data removes them.</li>
      </ul>
      <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">When you press &ldquo;Save &amp; share&rdquo;</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>The scan results (including your IP address and fingerprint values) are stored under a random link.</li>
        <li>Anyone with the link can view the report. Links are not listed or indexed.</li>
        <li>Reports are deleted automatically after 30 days. You can delete yours immediately from the report page, in the browser that created it.</li>
      </ul>
      <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">Never</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>No ads, no analytics scripts, no third-party trackers, no cookies beyond a test cookie that is removed immediately.</li>
        <li>We do not sell or share data, and we do not build profiles of visitors.</li>
      </ul>
    </article>
  );
}
