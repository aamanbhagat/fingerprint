import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ToolScanner } from '@/components/scan/ToolScanner';
import { getPublicConfig } from '@/lib/config';
import { TOOLS, TOOLS_BY_SLUG } from '@/lib/tools';

type Props = { params: Promise<{ tool: string }> };

export const dynamic = 'force-dynamic';

export function generateStaticParams() {
  return TOOLS.map((t) => ({ tool: t.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = TOOLS_BY_SLUG[(await params).tool];
  return t ? { title: t.title, description: t.description } : {};
}

export default async function ToolPage({ params }: Props) {
  const t = TOOLS_BY_SLUG[(await params).tool];
  if (!t) notFound();
  const cfg = getPublicConfig();
  return (
    <div className="space-y-8">
      <nav aria-label="Breadcrumb" className="text-sm text-zinc-500">
        <Link href="/tools" className="hover:text-zinc-800 dark:hover:text-zinc-200">Tools</Link> <span aria-hidden>/</span> {t.title}
      </nav>
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">{t.title}</h1>
        <p className="mt-2 max-w-3xl text-zinc-600 dark:text-zinc-400">{t.description}</p>
      </header>
      <ToolScanner slug={t.slug} config={{ collectorUrl: cfg.collectorUrl, dnsLeakZone: cfg.dnsLeakZone, stunUrl: cfg.stunUrl }} />
      <section className="max-w-3xl space-y-3 leading-relaxed text-zinc-700 dark:text-zinc-300" aria-labelledby="about-h">
        <h2 id="about-h" className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">How this test works</h2>
        {t.explainer.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <p>
          <Link href="/" className="font-medium text-brand-600 underline-offset-2 hover:underline dark:text-brand-400">Run the full scan →</Link>
        </p>
      </section>
    </div>
  );
}
