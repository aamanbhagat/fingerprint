'use client';

import type { Finding } from '@prism/scoring';
import { ChevronDown, Lightbulb, ShieldQuestion } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Pill, StatusIcon } from './Status';

export function FindingRow({ f, defaultOpen }: { f: Finding; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const actionable = f.status === 'fail' || f.status === 'warn';
  return (
    <li className="animate-fade-in">
      <details
        open={open}
        onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}
        className="group rounded-xl border border-transparent open:border-zinc-200 open:bg-zinc-50/60 dark:open:border-zinc-800 dark:open:bg-zinc-900/60"
      >
        <summary className="focus-ring flex cursor-pointer list-none items-start gap-3 rounded-xl px-3 py-3 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 [&::-webkit-details-marker]:hidden">
          <StatusIcon status={f.status} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{f.title}</span>
              {f.deduction > 0 && <Pill tone={f.status === 'fail' ? 'bad' : 'warn'}>−{f.deduction}</Pill>}
            </div>
            {f.detail && <p className={cn('mt-0.5 break-words text-sm', actionable ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-500')}>{f.detail}</p>}
          </div>
          <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-zinc-400 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-3 px-3 pb-4 pl-11 text-sm sm:grid-cols-2">
          <div>
            <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <ShieldQuestion className="h-3.5 w-3.5" /> Why it matters
            </h4>
            <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">{f.why}</p>
          </div>
          <div>
            <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <Lightbulb className="h-3.5 w-3.5" /> How to fix
            </h4>
            <p className="leading-relaxed text-zinc-700 dark:text-zinc-300">{f.fix}</p>
          </div>
          {f.evidence && (
            <div className="sm:col-span-2">
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Evidence</h4>
              <pre className="max-h-56 overflow-auto rounded-lg bg-zinc-100 p-3 font-mono text-xs dark:bg-zinc-950">{JSON.stringify(f.evidence, null, 2)}</pre>
            </div>
          )}
          <p className="text-xs text-zinc-400 sm:col-span-2">
            Rule <code className="font-mono">{f.id}</code> · {f.category} · severity {f.severity} · weight {f.weight}
          </p>
        </div>
      </details>
    </li>
  );
}

export function FindingList({ findings, showPassed = true, passedOpen = false }: { findings: Finding[]; showPassed?: boolean; passedOpen?: boolean }) {
  const [expandPassed, setExpandPassed] = useState(passedOpen);
  const issues = findings.filter((f) => f.status === 'fail' || f.status === 'warn');
  const passed = findings.filter((f) => f.status === 'pass');
  const skipped = findings.filter((f) => f.status === 'skip');
  return (
    <div className="space-y-6">
      <section aria-labelledby="issues-h">
        <h3 id="issues-h" className="mb-2 text-sm font-semibold text-zinc-500">
          {issues.length ? `${issues.length} issue${issues.length > 1 ? 's' : ''}` : 'No issues'}
        </h3>
        {issues.length ? (
          <ul className="space-y-1">
            {issues.map((f, i) => (
              <FindingRow key={f.id} f={f} defaultOpen={i === 0} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300">
            Every check that could run passed. Your browser tells a consistent story.
          </p>
        )}
      </section>
      {showPassed && passed.length > 0 && (
        <section aria-labelledby="passed-h">
          <button
            id="passed-h"
            type="button"
            onClick={() => setExpandPassed((v) => !v)}
            aria-expanded={expandPassed}
            className="focus-ring mb-2 flex items-center gap-1 rounded text-sm font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
          >
            {passed.length} passed <ChevronDown className={cn('h-4 w-4 transition-transform', expandPassed && 'rotate-180')} />
          </button>
          {expandPassed && (
            <ul className="space-y-1">
              {passed.map((f) => (
                <FindingRow key={f.id} f={f} />
              ))}
            </ul>
          )}
        </section>
      )}
      {showPassed && skipped.length > 0 && (
        <p className="text-xs text-zinc-500">
          {skipped.length} check{skipped.length > 1 ? 's' : ''} not applicable or waiting for data:{' '}
          {skipped.map((f) => f.title).join(' · ')}
        </p>
      )}
    </div>
  );
}
