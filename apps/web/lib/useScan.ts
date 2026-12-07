'use client';

import { ALL_PROBES, type Probe, type ProbeContext, type ScanResults, runProbes } from '@prism/probes';
import { score } from '@prism/scoring';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface ScanConfig {
  collectorUrl?: string;
  dnsLeakZone?: string;
  stunUrl?: string;
}

export function useScan(config: ScanConfig, probes: Probe[] = ALL_PROBES, opts: { onComplete?: (r: ScanResults, at: number) => void } = {}) {
  const [results, setResults] = useState<ScanResults>({});
  // Start in the running state so the first paint shows "Scanning…" rather than an empty, perfect score.
  const [running, setRunning] = useState(true);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const runId = useRef(0);
  const onComplete = useRef(opts.onComplete);
  onComplete.current = opts.onComplete;

  const start = useCallback(async () => {
    const id = ++runId.current;
    const controller = new AbortController();
    const ctx: ProbeContext = { ...config, echoUrl: '/api/echo', signal: controller.signal };
    const at = Date.now();
    setResults({});
    setRunning(true);
    setStartedAt(at);
    const acc: ScanResults = {};
    for await (const r of runProbes(probes, ctx)) {
      if (id !== runId.current) return; // superseded by a newer scan
      acc[r.id] = r;
      setResults((prev) => ({ ...prev, [r.id]: r }));
    }
    setRunning(false);
    onComplete.current?.(acc, at);
  }, [config, probes]);

  useEffect(() => {
    // Let the first paint happen before starting heavy probes.
    const t = setTimeout(start, 50);
    return () => {
      clearTimeout(t);
      runId.current++;
    };
  }, [start]);

  const done = Object.keys(results).length;
  const complete = done >= probes.length;
  const report = useMemo(() => score(results, { complete, now: new Date(startedAt) }), [results, complete, startedAt]);
  return { results, report, running, start, startedAt, progress: { done, total: probes.length } };
}
