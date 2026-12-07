import { type Probe, type ProbeContext, type ProbeResult, UnsupportedError } from './types';

const DEFAULT_TIMEOUT = 8000;

export async function runProbe(probe: Probe, ctx: ProbeContext): Promise<ProbeResult> {
  const start = performance.now();
  const timeout = probe.timeoutMs ?? DEFAULT_TIMEOUT;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const data = await Promise.race([
      probe.collect(ctx),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimeoutSignal()), timeout);
      }),
    ]);
    return { id: probe.id, status: 'ok', data, durationMs: Math.round(performance.now() - start) };
  } catch (err) {
    const durationMs = Math.round(performance.now() - start);
    if (err instanceof TimeoutSignal)
      return { id: probe.id, status: 'timeout', error: `Timed out after ${timeout}ms`, durationMs };
    if (err instanceof UnsupportedError)
      return { id: probe.id, status: 'unsupported', error: err.message, durationMs };
    return { id: probe.id, status: 'error', error: String((err as Error)?.message ?? err), durationMs };
  } finally {
    clearTimeout(timer);
  }
}

class TimeoutSignal extends Error {}

/**
 * Runs all probes concurrently and yields each result as soon as it settles,
 * so the UI can render progressively instead of waiting for the slowest probe.
 */
export async function* runProbes(
  probes: Probe[],
  ctx: ProbeContext,
): AsyncGenerator<ProbeResult, void, undefined> {
  const pending = new Map<string, Promise<{ key: string; result: ProbeResult }>>();
  for (const p of probes) {
    pending.set(p.id, runProbe(p, ctx).then((result) => ({ key: p.id, result })));
  }
  while (pending.size > 0) {
    const { key, result } = await Promise.race(pending.values());
    pending.delete(key);
    yield result;
  }
}
