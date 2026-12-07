import Link from 'next/link';

const PILLARS = [
  {
    title: 'Network',
    body: 'IP reputation (datacenter, VPN, Tor), WebRTC and DNS leaks, proxy headers, plus the TLS (JA4) and HTTP/2 fingerprints of your actual connection, which most scanners never look at.',
  },
  {
    title: 'Consistency',
    body: 'We compare every fact from independent sources (UA string, Client Hints, Web Worker, iframe, GPU, fonts, TLS, IP) and show you exactly where your story breaks.',
  },
  {
    title: 'Tampering',
    body: 'Detects patched native APIs, navigator overrides and canvas/audio/DOMRect noise, the traces spoofing extensions leave behind.',
  },
  {
    title: 'Automation',
    body: 'WebDriver, headless mode, CDP sessions, Selenium/Playwright/Puppeteer artifacts and software rendering, the checks used by modern bot-detection vendors.',
  },
];

export function Explainer() {
  return (
    <section className="no-print mt-20" aria-labelledby="how-h">
      <h2 id="how-h" className="text-2xl font-semibold tracking-tight">What Prism checks, and why it is different</h2>
      <p className="mt-2 max-w-3xl text-zinc-600 dark:text-zinc-400">
        Every point we deduct comes with what we saw, why it matters and how to fix it. The scoring rules are{' '}
        <Link className="text-brand-600 underline-offset-2 hover:underline dark:text-brand-400" href="/scoring">public</Link>, there are no ads, and
        nothing leaves your browser unless you choose to share a report.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PILLARS.map((p) => (
          <div key={p.title} className="card p-5">
            <h3 className="font-medium">{p.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{p.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
