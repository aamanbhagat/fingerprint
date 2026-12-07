'use client';

import { score } from '@prism/scoring';
import { Download, GitCompare, Info, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ReportView } from '@/components/report/ReportView';
import { getDeleteToken, loadHistory } from '@/lib/history';
import type { StoredScan } from '@/lib/scans';
import { ActionButton } from './Actions';

export function SharedReport({ scan }: { scan: StoredScan }) {
  const router = useRouter();
  const report = useMemo(() => score(scan.results, { complete: true, now: new Date(scan.createdAt) }), [scan]);
  const [token, setToken] = useState<string>();
  const [latest, setLatest] = useState<string>();
  useEffect(() => {
    setToken(getDeleteToken(scan.id));
    setLatest(loadHistory()[0]?.key);
  }, [scan.id]);

  const remove = async () => {
    if (!token || !confirm('Delete this report permanently? The link will stop working.')) return;
    const res = await fetch(`/api/scans/${scan.id}`, { method: 'DELETE', headers: { 'x-delete-token': token } });
    if (res.ok) router.push('/');
  };

  return (
    <ReportView
      results={scan.results}
      report={report}
      banner={
        <div className="no-print flex items-start gap-3 rounded-xl border border-brand-500/20 bg-brand-500/5 px-4 py-3 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
          <p>
            Shared report from <strong>{new Date(scan.createdAt).toLocaleString()}</strong>. It shows the browser that
            created it, not yours. Expires {new Date(scan.expiresAt).toLocaleDateString()}.{' '}
            <a href="/" className="font-medium text-brand-600 underline-offset-2 hover:underline dark:text-brand-400">Scan your own browser →</a>
          </p>
        </div>
      }
      actions={
        <>
          <ActionButton href="/" primary>Scan my browser</ActionButton>
          <ActionButton
            onClick={() => {
              const url = URL.createObjectURL(new Blob([JSON.stringify(scan, null, 2)], { type: 'application/json' }));
              Object.assign(document.createElement('a'), { href: url, download: `prism-${scan.id}.json` }).click();
            }}
          >
            <Download className="h-4 w-4" /> JSON
          </ActionButton>
          {latest && (
            <ActionButton href={`/compare?a=${scan.id}&b=${encodeURIComponent(latest)}`}>
              <GitCompare className="h-4 w-4" /> Compare with my last scan
            </ActionButton>
          )}
          {token && (
            <ActionButton onClick={remove} title="You created this report, so you can delete it">
              <Trash2 className="h-4 w-4" /> Delete
            </ActionButton>
          )}
        </>
      }
    />
  );
}
