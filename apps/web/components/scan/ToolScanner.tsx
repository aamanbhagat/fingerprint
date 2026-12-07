'use client';

import { PROBES_BY_ID } from '@prism/probes';
import { RotateCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FindingList } from '@/components/report/Findings';
import { ProbePanel } from '@/components/report/ProbePanel';
import { cn } from '@/lib/cn';
import { PANELS } from '@/lib/panels';
import { TOOLS_BY_SLUG } from '@/lib/tools';
import { type ScanConfig, useScan } from '@/lib/useScan';
import { ActionButton } from './Actions';

export function ToolScanner({ slug, config }: { slug: string; config: ScanConfig }) {
  const tool = TOOLS_BY_SLUG[slug];
  const probes = useMemo(() => tool.probes.map((id) => PROBES_BY_ID[id]).filter(Boolean), [tool]);
  const [cfg] = useState(config);
  const { results, report, running, start } = useScan(cfg, probes);
  const findings = report.findings.filter((f) => tool.rules.includes(f.id));
  return (
    <div className="space-y-6">
      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="font-semibold">Result</h2>
          <ActionButton onClick={start} disabled={running}>
            <RotateCw className={cn('h-4 w-4', running && 'animate-spin')} /> {running ? 'Testing…' : 'Test again'}
          </ActionButton>
        </div>
        {running && !report.complete ? (
          <div className="space-y-2">
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton h-5 w-1/2" />
          </div>
        ) : (
          <FindingList findings={findings} passedOpen />
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {(tool.panels ?? tool.probes).map((id) => (
          <ProbePanel key={id} id={id} result={results[PANELS[id]?.source ?? id]} />
        ))}
      </div>
    </div>
  );
}
