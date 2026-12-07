import type { ScanResults } from '@prism/probes';

/** Flatten probe data into "probe.path" → string for field-level diffs. */
export function flatten(results: ScanResults): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (prefix: string, v: unknown, depth: number) => {
    if (v === undefined) return;
    if (v === null || typeof v !== 'object' || depth > 3) {
      out.set(prefix, typeof v === 'string' ? v : JSON.stringify(v));
      return;
    }
    if (Array.isArray(v)) {
      out.set(prefix, v.every((x) => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v));
      return;
    }
    for (const [k, val] of Object.entries(v)) walk(`${prefix}.${k}`, val, depth + 1);
  };
  for (const [id, r] of Object.entries(results)) {
    if (r.status === 'ok') walk(id, r.data, 0);
    else out.set(`${id}.status`, r.status);
  }
  return out;
}

export interface FieldDiff {
  path: string;
  a?: string;
  b?: string;
}

export function diffResults(a: ScanResults, b: ScanResults): FieldDiff[] {
  const fa = flatten(a);
  const fb = flatten(b);
  const keys = [...new Set([...fa.keys(), ...fb.keys()])].sort();
  return keys.filter((k) => fa.get(k) !== fb.get(k)).map((path) => ({ path, a: fa.get(path), b: fb.get(path) }));
}
