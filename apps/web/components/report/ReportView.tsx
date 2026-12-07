'use client';

import type { ScanResults } from '@prism/probes';
import { type Report, VERDICTS } from '@prism/scoring';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { CategoryBars } from './CategoryBars';
import { ConsistencyMatrix } from './ConsistencyMatrix';
import { DetailsGrid } from './DetailsGrid';
import { FindingList } from './Findings';
import { QuickFacts } from './QuickFacts';
import { RawData } from './RawData';
import { ScoreRing, VERDICT_STYLE } from './ScoreRing';
import { Tabs } from './Tabs';

export function ReportView({
  results,
  report,
  running,
  actions,
  banner,
  progress,
}: {
  results: ScanResults;
  report: Report;
  running?: boolean;
  actions?: ReactNode;
  banner?: ReactNode;
  progress?: { done: number; total: number };
}) {
  const pending = running && !report.complete;
  const v = VERDICTS[report.verdict];
  const style = VERDICT_STYLE[report.verdict];
  const mismatches = report.signals.filter((s) => !s.consistent).length;
  return (
    <div className="space-y-8">
      {banner}
      <section className="card relative overflow-hidden p-6 sm:p-8" aria-live="polite">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-gradient-to-br from-violet-500/15 via-indigo-500/10 to-cyan-400/10 blur-3xl" />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center">
          <div className="flex items-center gap-5 sm:gap-6">
            <div className="sm:hidden">
              <ScoreRing score={report.score} verdict={report.verdict} pending={pending} size={124} />
            </div>
            <div className="hidden sm:block">
              <ScoreRing score={report.score} verdict={report.verdict} pending={pending} />
            </div>
            <div className="min-w-0 lg:hidden">
              <VerdictText pending={pending} label={v.label} cls={style.text} summary={pending ? undefined : report.summary} />
            </div>
          </div>
          <div className="min-w-0 flex-1 space-y-6">
            <div className="hidden lg:block">
              <VerdictText pending={pending} label={v.label} cls={style.text} summary={pending ? undefined : report.summary} />
            </div>
            <QuickFacts results={results} />
          </div>
        </div>
        {progress && running && (
          <div className="relative mt-6">
            <div className="h-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full rounded-full bg-brand-500 transition-all duration-300" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-zinc-500">
              {progress.done} of {progress.total} checks complete
            </p>
          </div>
        )}
        {actions && <div className="no-print relative mt-6 flex flex-wrap gap-2 border-t border-zinc-100 pt-5 dark:border-zinc-800">{actions}</div>}
      </section>

      <CategoryBars categories={report.categories} pending={pending} />

      <Tabs
        tabs={[
          { id: 'findings', label: 'Findings', content: <FindingList findings={report.findings} /> },
          {
            id: 'consistency',
            label: (
              <>
                Consistency
                {mismatches > 0 && <span className="rounded-full bg-rose-500/15 px-1.5 text-xs text-rose-600 dark:text-rose-400">{mismatches}</span>}
              </>
            ),
            content: <ConsistencyMatrix signals={report.signals} />,
          },
          { id: 'details', label: 'All data', content: <DetailsGrid results={results} /> },
          { id: 'raw', label: 'Raw JSON', content: <RawData results={results} /> },
        ]}
      />
    </div>
  );
}

function VerdictText({ pending, label, cls, summary }: { pending?: boolean; label: string; cls: string; summary?: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Verdict</p>
      <h1 className={cn('break-words text-2xl font-semibold tracking-tight sm:text-4xl', pending ? 'text-zinc-400' : cls)}>
        {pending ? 'Scanning your browser…' : label}
      </h1>
      {summary && <p className="mt-1 max-w-2xl text-sm text-zinc-600 sm:text-[15px] dark:text-zinc-400">{summary}</p>}
    </div>
  );
}
