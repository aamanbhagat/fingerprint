import Link from 'next/link';

export function Footer() {
  return (
    <footer className="no-print mt-24 border-t border-zinc-200/70 dark:border-zinc-800/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 dark:text-zinc-400">
        <p>
          Prism runs its checks in your browser. Nothing is stored unless you press <em>Save &amp; share</em>.
        </p>
        <nav aria-label="Footer" className="flex gap-4">
          <Link href="/privacy" className="hover:text-zinc-900 dark:hover:text-zinc-100">Privacy</Link>
          <Link href="/scoring" className="hover:text-zinc-900 dark:hover:text-zinc-100">Scoring rules</Link>
          <Link href="/api-docs" className="hover:text-zinc-900 dark:hover:text-zinc-100">API</Link>
        </nav>
      </div>
    </footer>
  );
}
