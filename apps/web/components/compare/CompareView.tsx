'use client';

import type { ScanResults } from '@prism/probes';
import { type Report, VERDICTS, score } from '@prism/scoring';
import { ArrowRight, GitCompare, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { StatusIcon } from '@/components/report/Status';
import { VERDICT_STYLE } from '@/components/report/ScoreRing';
import { cn } from '@/lib/cn';
import { diffResults } from '@/lib/flatten';
import { type HistoryEntry, loadHistory } from '@/lib/history';
import { timeAgo } from '@/lib/format';

interface Loaded {
  key: string;
  label: string;
  at: number;
  results: ScanResults;
  report: Report;
}

async function load(key: string): Promise<Loaded> {
  if (key.startsWith('local:')) {
    const e = loadHistory().find((h) => h.key === key);
    if (!e) throw new Error('This local scan is no longer in your browser history.');
    return { key, label: `Local scan · ${new Date(e.at).toLocaleString()}`, at: e.at, results: e.results, report: score(e.results, { complete: true, now: new Date(e.at) }) };
  }
  const id = key.replace(/^.*\/r\//, '').trim();
  const res = await fetch(`/api/scans/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error(`Shared report "${id}" was not found.`);
  const data = await res.json();
  const at = Date.parse(data.createdAt);
  return { key: id, label: `Shared report ${id} · ${new Date(at).toLocaleString()}`, at, results: data.results, report: score(data.results, { complete: true, now: new Date(at) }) };
}

export function CompareView() {
  const params = useSearchParams();
  const a = params.get('a');
  const b = params.get('b');
  const [state, setState] = useState<{ a?: Loaded; b?: Loaded; error?: string; loading: boolean }>({ loading: !!(a && b) });

  useEffect(() => {
    if (!a || !b) return;
    setState({ loading: true });
    Promise.all([load(a), load(b)])
      .then(([la, lb]) => setState({ a: la, b: lb, loading: false }))
      .catch((e) => setState({ error: String(e.message ?? e), loading: false }));
  }, [a, b]);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight">
          <GitCompare className="h-7 w-7 text-brand-500" /> Compare scans
        </h1>
        <p className="mt-2 max-w-2xl text-zinc-600 dark:text-zinc-400">
          See exactly what changed between two scans: after switching VPNs, tweaking an antidetect profile, or across two devices.
        </p>
      </header>
      <Picker a={a} b={b} />
      {state.loading && (
        <p className="flex items-center gap-2 text-zinc-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading scans…
        </p>
      )}
      {state.error && <p className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{state.error}</p>}
      {state.a && state.b && <Diff a={state.a} b={state.b} />}
    </div>
  );
}

function Picker({ a, b }: { a: string | null; b: string | null }) {
  const router = useRouter();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selA, setA] = useState(a ?? '');
  const [selB, setB] = useState(b ?? '');
  useEffect(() => setHistory(loadHistory()), []);
  useEffect(() => {
    setA(a ?? '');
    setB(b ?? '');
  }, [a, b]);
  const options = history.map((h) => ({ value: h.key, label: `${new Date(h.at).toLocaleString()} · ${h.score}/100 (${timeAgo(h.at)})` }));
  const field = (label: string, value: string, set: (v: string) => void, id: string) => (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-zinc-500">{label}</label>
      <input
        id={id}
        list="history-options"
        value={value}
        onChange={(e) => set(e.target.value)}
        placeholder="Pick a local scan or paste a share link / ID"
        className="focus-ring w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
      />
    </div>
  );
  return (
    <form
      className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (selA && selB) router.push(`/compare?a=${encodeURIComponent(selA)}&b=${encodeURIComponent(selB)}`);
      }}
    >
      <datalist id="history-options">
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </datalist>
      {field('Before (A)', selA, setA, 'cmp-a')}
      {field('After (B)', selB, setB, 'cmp-b')}
      <button type="submit" disabled={!selA || !selB} className="focus-ring rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900">
        Compare
      </button>
      {!history.length && (
        <p className="text-xs text-zinc-500 sm:hidden">
          No local scans yet. <Link href="/" className="underline">Run a scan</Link> first.
        </p>
      )}
    </form>
  );
}

function Diff({ a, b }: { a: Loaded; b: Loaded }) {
  const [filter, setFilter] = useState('');
  const fields = useMemo(() => diffResults(a.results, b.results), [a, b]);
  const shown = fields.filter((f) => !filter || f.path.toLowerCase().includes(filter.toLowerCase()));
  const findingChanges = a.report.findings
    .map((fa) => ({ fa, fb: b.report.findings.find((x) => x.id === fa.id)! }))
    .filter(({ fa, fb }) => fb && fa.status !== fb.status);
  const delta = b.report.score - a.report.score;
  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-[1fr_auto_1fr] md:items-center">
        {[a, b].map((s, i) => (
          <div key={s.key} className={cn('card p-5', i === 1 && 'md:order-3')}>
            <p className="text-xs font-medium text-zinc-500">{i === 0 ? 'A · before' : 'B · after'}</p>
            <p className="mt-0.5 truncate text-sm text-zinc-600 dark:text-zinc-400" title={s.label}>{s.label}</p>
            <p className="mt-3 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tabular-nums">{s.report.score}</span>
              <span className={cn('font-medium', VERDICT_STYLE[s.report.verdict].text)}>{VERDICTS[s.report.verdict].label}</span>
            </p>
          </div>
        ))}
        <div className="flex flex-col items-center md:order-2">
          <ArrowRight className="hidden h-5 w-5 text-zinc-400 md:block" />
          <span className={cn('mt-1 rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums', delta > 0 ? 'bg-emerald-500/10 text-emerald-600' : delta < 0 ? 'bg-rose-500/10 text-rose-600' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300')}>
            {delta > 0 ? '+' : ''}
            {delta}
          </span>
        </div>
      </div>

      <section aria-labelledby="fc-h">
        <h2 id="fc-h" className="mb-3 text-lg font-semibold">Findings that changed ({findingChanges.length})</h2>
        {findingChanges.length ? (
          <ul className="card divide-y divide-zinc-100 dark:divide-zinc-800">
            {findingChanges.map(({ fa, fb }) => (
              <li key={fa.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1 font-medium">{fa.title}</span>
                <span className="flex items-center gap-2 text-sm">
                  <StatusIcon status={fa.status} /> <ArrowRight className="h-3.5 w-3.5 text-zinc-400" /> <StatusIcon status={fb.status} />
                </span>
                {fb.detail && <p className="w-full text-sm text-zinc-500">{fb.detail}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">All rules have the same outcome in both scans.</p>
        )}
      </section>

      <section aria-labelledby="fd-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="fd-h" className="text-lg font-semibold">Changed values ({fields.length})</h2>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter, e.g. webgl or ip"
            aria-label="Filter changed values"
            className="focus-ring rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-100 text-xs text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="px-4 py-2 font-medium">Field</th>
                <th className="px-4 py-2 font-medium">A</th>
                <th className="px-4 py-2 font-medium">B</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {shown.slice(0, 400).map((f) => (
                <tr key={f.path} className="align-top">
                  <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-zinc-500">{f.path}</td>
                  <td className="max-w-xs break-words px-4 py-2 font-mono text-xs text-rose-700 dark:text-rose-300">{f.a ?? '—'}</td>
                  <td className="max-w-xs break-words px-4 py-2 font-mono text-xs text-emerald-700 dark:text-emerald-300">{f.b ?? '—'}</td>
                </tr>
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={3} className="px-4 py-6 text-center text-zinc-500">No differences{filter ? ' matching the filter' : ''}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
