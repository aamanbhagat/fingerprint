import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { TOOLS } from '@/lib/tools';

export const metadata: Metadata = {
  title: 'Tools',
  description: 'Focused privacy and fingerprint tests: IP, WebRTC leak, DNS leak, TLS/JA4, HTTP headers, canvas, WebGL, audio, fonts, bot detection and more.',
};

export default function ToolsPage() {
  return (
    <div>
      <h1 className="text-3xl font-semibold tracking-tight">Tools</h1>
      <p className="mt-2 max-w-2xl text-zinc-600 dark:text-zinc-400">
        Each tool runs a focused part of the full scan, with a longer explanation of what it measures.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map((t) => (
          <li key={t.slug}>
            <Link href={`/tools/${t.slug}`} className="card focus-ring group flex h-full flex-col p-5 transition-colors hover:border-brand-500/40">
              <h2 className="font-medium">{t.title}</h2>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{t.short}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-600 dark:text-brand-400">
                Run test <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
