import type { Signal } from '@prism/scoring';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export function ConsistencyMatrix({ signals }: { signals: Signal[] }) {
  if (!signals.length) return <p className="text-sm text-zinc-500">Waiting for data…</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Each row compares one fact as reported by independent sources. A genuine browser tells the same story everywhere;
        spoofing usually changes one source and forgets the others.
      </p>
      <ul className="space-y-3">
        {signals.map((s) => {
          const comparable = s.cells.filter((c) => c.keys?.length).length > 1;
          return (
            <li key={s.id} className={cn('card overflow-hidden', !s.consistent && 'border-rose-300 dark:border-rose-900')}>
              <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5 dark:border-zinc-800">
                <h4 className="font-medium">{s.label}</h4>
                {comparable ? (
                  s.consistent ? (
                    <span className="flex items-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" /> Consistent
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-sm font-medium text-rose-600 dark:text-rose-400">
                      <XCircle className="h-4 w-4" /> Mismatch
                    </span>
                  )
                ) : (
                  <span className="text-xs text-zinc-500">informational</span>
                )}
              </div>
              <dl className="grid divide-y divide-zinc-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3 dark:divide-zinc-800">
                {s.cells.map((c, i) => (
                  <div key={`${c.source}-${i}`} className="px-4 py-2.5 sm:border-b sm:border-zinc-100 dark:sm:border-zinc-800">
                    <dt className="text-xs text-zinc-500">{c.source}</dt>
                    <dd className="mt-0.5 break-words text-sm font-medium">{c.value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
