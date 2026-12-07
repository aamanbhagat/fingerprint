import { CATEGORIES, RULES, VERDICTS } from '@prism/scoring';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'How we score',
  description: 'The complete, open list of rules Prism uses to score your browser, with the weight of each one.',
};

const SEV = { critical: 'text-fuchsia-600 dark:text-fuchsia-400', high: 'text-rose-600 dark:text-rose-400', medium: 'text-amber-600 dark:text-amber-400', low: 'text-zinc-500' };

export default function ScoringPage() {
  return (
    <div className="space-y-10">
      <header className="max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight">How we score</h1>
        <p className="mt-3 leading-relaxed text-zinc-600 dark:text-zinc-400">
          Your score starts at 100. Each rule that <strong>fails</strong> deducts its weight; a <strong>warning</strong> deducts
          half. Rules that cannot run in your browser (for example Client Hints in Firefox) are skipped, never counted against you.
          Every rule is listed below, and the same code runs in your browser, so you can check our maths.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {Object.entries(VERDICTS).map(([k, v]) => (
            <div key={k} className="card p-4">
              <p className="font-medium">{v.label}</p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                {k === 'trustworthy' ? 'Score ≥ 85. ' : k === 'suspicious' ? 'Score 60–84. ' : k === 'masked' ? 'Score < 60. ' : 'Any critical automation rule fails. '}
                {v.description}
              </p>
            </div>
          ))}
        </div>
      </header>
      {CATEGORIES.map((c) => {
        const rules = RULES.filter((r) => r.category === c.id);
        return (
          <section key={c.id} aria-labelledby={`cat-${c.id}`}>
            <h2 id={`cat-${c.id}`} className="text-xl font-semibold">{c.label}</h2>
            <p className="mt-1 text-sm text-zinc-500">{c.description} · {rules.length} rules</p>
            <ul className="mt-4 space-y-3">
              {rules.map((r) => (
                <li key={r.id} id={r.id} className="card p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-medium">{r.title}</h3>
                    <p className="text-sm">
                      <span className={SEV[r.severity]}>{r.severity}</span>
                      <span className="text-zinc-400"> · </span>
                      <span className="tabular-nums">−{r.weight}</span>
                    </p>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{r.why}</p>
                  <p className="mt-2 text-sm leading-relaxed"><span className="font-medium">Fix: </span><span className="text-zinc-600 dark:text-zinc-400">{r.fix}</span></p>
                  <p className="mt-2 font-mono text-xs text-zinc-400">{r.id} · uses {r.probes.join(', ')}</p>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
