import type { CategoryScore } from '@prism/scoring';
import { CATEGORIES } from '@prism/scoring';
import { Bot, Fingerprint, Globe2, MapPin, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

const ICONS = { network: Globe2, location: MapPin, consistency: Fingerprint, tampering: ShieldAlert, automation: Bot };

const tone = (s: number) => (s >= 85 ? 'bg-emerald-500' : s >= 60 ? 'bg-amber-500' : 'bg-rose-500');

export function CategoryBars({ categories, pending }: { categories: CategoryScore[]; pending?: boolean }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {categories.map((c) => {
        const Icon = ICONS[c.category];
        const meta = CATEGORIES.find((x) => x.id === c.category);
        const issues = c.failed + c.warned;
        const tested = c.passed + c.failed + c.warned > 0;
        return (
          <li key={c.category} className="card p-4" title={meta?.description}>
            <div className="flex items-center gap-2 text-sm font-medium text-zinc-600 dark:text-zinc-400">
              <Icon className="h-4 w-4" aria-hidden /> {c.label}
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="text-2xl font-semibold tabular-nums">{tested ? c.score : '—'}</span>
              <span className="text-xs text-zinc-500">/100</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" aria-hidden>
              <div className={cn('h-full rounded-full transition-all duration-700', tested ? tone(c.score) : 'bg-transparent')} style={{ width: `${tested ? c.score : 0}%` }} />
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {!tested
                ? pending
                  ? 'Waiting for data…'
                  : 'Not testable here'
                : issues
                  ? `${issues} issue${issues > 1 ? 's' : ''}`
                  : `${c.passed} passed`}
              {tested && c.skipped ? ` · ${c.skipped} n/a` : ''}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
