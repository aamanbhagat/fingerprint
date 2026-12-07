'use client';

import type { ScanResults } from '@prism/probes';
import type { Report } from '@prism/scoring';
import { Check, Download, FileText, GitCompare, Link2, Loader2, Printer, RotateCw } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';
import { reportToMarkdown } from '@/lib/markdown';
import { saveDeleteToken, updateHistory } from '@/lib/history';

export function ActionButton({
  onClick,
  children,
  primary,
  disabled,
  href,
  title,
}: {
  onClick?: () => void;
  children: ReactNode;
  primary?: boolean;
  disabled?: boolean;
  href?: string;
  title?: string;
}) {
  const cls = cn(
    'focus-ring inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    primary
      ? 'bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200'
      : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700',
  );
  if (href)
    return (
      <Link href={href} className={cls} title={title}>
        {children}
      </Link>
    );
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  );
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ScanActions({
  results,
  report,
  running,
  onRescan,
  sharingEnabled,
  historyKey,
  startedAt,
  previousKey,
}: {
  results: ScanResults;
  report: Report;
  running: boolean;
  onRescan: () => void;
  sharingEnabled: boolean;
  historyKey?: string;
  startedAt: number;
  previousKey?: string;
}) {
  const [shareState, setShareState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [shareUrl, setShareUrl] = useState<string>();
  const [mdCopied, setMdCopied] = useState(false);
  const stamp = new Date(startedAt).toISOString().replace(/[:.]/g, '-');

  const share = async () => {
    setShareState('saving');
    try {
      const res = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ results, createdAt: startedAt }),
      });
      if (!res.ok) throw new Error(await res.text());
      const { id, deleteToken } = await res.json();
      saveDeleteToken(id, deleteToken);
      if (historyKey) updateHistory(historyKey, { sharedId: id });
      const url = `${location.origin}/r/${id}`;
      setShareUrl(url);
      await navigator.clipboard?.writeText(url).catch(() => undefined);
      setShareState('done');
    } catch {
      setShareState('error');
    }
  };

  return (
    <>
      <ActionButton primary onClick={onRescan} disabled={running}>
        <RotateCw className={cn('h-4 w-4', running && 'animate-spin')} /> {running ? 'Scanning…' : 'Scan again'}
      </ActionButton>
      {sharingEnabled && (
        <ActionButton onClick={share} disabled={running || shareState === 'saving' || shareState === 'done'} title="Save this report and copy a link (auto-deletes after 30 days)">
          {shareState === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : shareState === 'done' ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
          {shareState === 'done' ? 'Link copied' : shareState === 'error' ? 'Save failed, retry' : 'Save & share'}
        </ActionButton>
      )}
      <ActionButton onClick={() => download(`prism-scan-${stamp}.json`, JSON.stringify({ createdAt: startedAt, score: report.score, verdict: report.verdict, findings: report.findings, results }, null, 2), 'application/json')} disabled={running}>
        <Download className="h-4 w-4" /> JSON
      </ActionButton>
      <ActionButton
        onClick={async () => {
          await navigator.clipboard.writeText(reportToMarkdown(report, { at: startedAt, url: shareUrl }));
          setMdCopied(true);
          setTimeout(() => setMdCopied(false), 1500);
        }}
        disabled={running}
        title="Copy a Markdown summary"
      >
        {mdCopied ? <Check className="h-4 w-4" /> : <FileText className="h-4 w-4" />} {mdCopied ? 'Copied' : 'Markdown'}
      </ActionButton>
      <ActionButton onClick={() => window.print()} disabled={running} title="Print or save as PDF">
        <Printer className="h-4 w-4" /> PDF
      </ActionButton>
      {previousKey && historyKey && (
        <ActionButton href={`/compare?a=${encodeURIComponent(previousKey)}&b=${encodeURIComponent(historyKey)}`} title="Compare with your previous scan">
          <GitCompare className="h-4 w-4" /> Compare with previous
        </ActionButton>
      )}
      {shareUrl && (
        <p className="w-full text-sm text-zinc-500">
          Shareable link: <a href={shareUrl} className="font-mono text-brand-600 underline-offset-2 hover:underline dark:text-brand-400">{shareUrl}</a>
        </p>
      )}
    </>
  );
}
