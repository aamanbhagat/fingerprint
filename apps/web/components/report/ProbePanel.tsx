'use client';

import type { ProbeResult } from '@prism/probes';
import { Braces } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import { fmtValue } from '@/lib/format';
import { PANELS } from '@/lib/panels';
import { Pill } from './Status';

export function ProbePanel({ id, result, title }: { id: string; result?: ProbeResult; title?: string }) {
  const [raw, setRaw] = useState(false);
  const def = PANELS[id];
  const name = title ?? def?.title ?? id;
  const rows = result?.status === 'ok' ? safeRows(def, result.data) : undefined;
  return (
    <section className="card flex flex-col p-4" aria-labelledby={`panel-${id}`} aria-busy={!result}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 id={`panel-${id}`} className="font-medium">{name}</h3>
          {def && <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{def.description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {result && result.status !== 'ok' && (
            <Pill tone={result.status === 'unsupported' ? 'neutral' : 'warn'}>{result.status === 'unsupported' ? 'n/a' : result.status}</Pill>
          )}
          {result?.data !== undefined && (
            <button
              type="button"
              onClick={() => setRaw((r) => !r)}
              aria-pressed={raw}
              title="Show raw JSON"
              className="focus-ring rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              <Braces className="h-4 w-4" />
              <span className="sr-only">Toggle raw JSON</span>
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 flex-1">
        {!result ? (
          <div className="space-y-2" aria-label="Loading">
            {[70, 90, 55, 80].map((w, i) => (
              <div key={i} className="skeleton h-4" style={{ width: `${w}%` }} />
            ))}
          </div>
        ) : result.status !== 'ok' ? (
          <p className="text-sm text-zinc-500">{result.error}</p>
        ) : raw || !rows ? (
          <pre className="max-h-72 overflow-auto rounded-lg bg-zinc-100 p-3 font-mono text-xs dark:bg-zinc-950">{JSON.stringify(result.data, null, 2)}</pre>
        ) : (
          <dl className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800/70">
            {rows.map((row, i) => (
              <div key={`${row.label}-${i}`} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-1.5">
                <dt className="truncate text-zinc-500" title={row.label}>{row.label}</dt>
                <dd
                  className={cn(
                    'break-words',
                    row.mono && 'font-mono text-[12.5px]',
                    row.tone === 'bad' && 'font-medium text-rose-600 dark:text-rose-400',
                    row.tone === 'warn' && 'text-amber-600 dark:text-amber-400',
                    row.tone === 'good' && 'text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {fmtValue(row.value)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {result && <p className="mt-3 text-[11px] text-zinc-400">{result.durationMs} ms</p>}
    </section>
  );
}

/** Panel rows, or undefined when the data has an unexpected shape (then raw JSON is shown). */
function safeRows(def: (typeof PANELS)[string] | undefined, data: unknown) {
  if (!def) return undefined;
  try {
    return def.rows(data as never);
  } catch {
    return undefined;
  }
}
