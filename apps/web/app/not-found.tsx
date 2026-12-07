import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg py-24 text-center">
      <p className="text-sm font-semibold text-brand-600 dark:text-brand-400">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Nothing here</h1>
      <p className="mt-3 text-zinc-600 dark:text-zinc-400">
        This page or shared report does not exist. Shared reports are deleted automatically after 30 days.
      </p>
      <Link href="/" className="mt-6 inline-block rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-zinc-900">
        Scan your browser
      </Link>
    </div>
  );
}
