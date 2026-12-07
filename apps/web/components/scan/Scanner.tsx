'use client';

import type { ScanResults } from '@prism/probes';
import { score } from '@prism/scoring';
import { useCallback, useState } from 'react';
import { ReportView } from '@/components/report/ReportView';
import { addHistory, loadHistory } from '@/lib/history';
import { type ScanConfig, useScan } from '@/lib/useScan';
import { ScanActions } from './Actions';

export function Scanner({ config, sharingEnabled }: { config: ScanConfig; sharingEnabled: boolean }) {
  const [keys, setKeys] = useState<{ current?: string; previous?: string }>({});
  const onComplete = useCallback((results: ScanResults, at: number) => {
    const prev = loadHistory()[0];
    const rep = score(results, { complete: true, now: new Date(at) });
    const entry = addHistory({ at, score: rep.score, verdict: rep.verdict, results });
    setKeys({ current: entry.key, previous: prev?.key });
  }, []);
  const [cfg] = useState(config);
  const { results, report, running, start, startedAt, progress } = useScan(cfg, undefined, { onComplete });

  return (
    <ReportView
      results={results}
      report={report}
      running={running}
      progress={progress}
      actions={
        <ScanActions
          results={results}
          report={report}
          running={running}
          onRescan={start}
          sharingEnabled={sharingEnabled}
          historyKey={keys.current}
          previousKey={keys.previous}
          startedAt={startedAt}
        />
      }
    />
  );
}
