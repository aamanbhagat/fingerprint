import type { ScanResults } from '@prism/probes';
import { PANEL_GROUPS, PANELS } from '@/lib/panels';
import { ProbePanel } from './ProbePanel';

export function DetailsGrid({ results, ids, expected }: { results: ScanResults; ids?: string[]; expected?: string[] }) {
  const all = ids ?? Object.keys(PANELS);
  const shown = expected ? all.filter((id) => expected.includes(id)) : all;
  return (
    <div className="space-y-10">
      {PANEL_GROUPS.map((g) => {
        const list = shown.filter((id) => PANELS[id]?.group === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} aria-labelledby={`grp-${g.id}`}>
            <h3 id={`grp-${g.id}`} className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">{g.label}</h3>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {list.map((id) => (
                <ProbePanel key={id} id={id} result={results[PANELS[id]?.source ?? id]} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
