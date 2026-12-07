'use client';

import type { ScanResults } from '@prism/probes';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

export function RawData({ results }: { results: ScanResults }) {
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify(results, null, 2);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(json);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="focus-ring absolute right-3 top-3 inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-1 text-xs font-medium shadow-sm ring-1 ring-zinc-200 hover:bg-white dark:bg-zinc-800/90 dark:ring-zinc-700"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}
      </button>
      <pre className="card max-h-[70vh] overflow-auto p-4 font-mono text-xs leading-relaxed">{json}</pre>
    </div>
  );
}
