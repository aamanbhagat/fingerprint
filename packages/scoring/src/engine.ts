import type { ScanResults } from '@prism/probes';
import { ScanContext } from './context';
import { RULES } from './rules';
import { buildSignals } from './signals';
import { PASS_NAMES } from './names';
import type { Category, CategoryScore, Finding, Report, Rule, Verdict } from './types';

export const CATEGORIES: { id: Category; label: string; description: string }[] = [
  { id: 'network', label: 'Network', description: 'IP reputation, proxy, WebRTC and DNS leaks' },
  { id: 'location', label: 'Location', description: 'Time zone and language versus IP location' },
  { id: 'consistency', label: 'Consistency', description: 'Do all the signals tell the same story?' },
  { id: 'tampering', label: 'Tampering', description: 'Patched APIs and fingerprint noise' },
  { id: 'automation', label: 'Automation', description: 'WebDriver, headless and bot frameworks' },
];

export const VERDICTS: Record<Verdict, { label: string; description: string }> = {
  trustworthy: { label: 'Trustworthy', description: 'Your browser looks like an ordinary, genuine visitor.' },
  suspicious: { label: 'Suspicious', description: 'Some signals disagree. Strict anti-fraud systems may flag you.' },
  masked: { label: 'Masked', description: 'Clear evidence of spoofing, proxying or fingerprint tampering.' },
  bot: { label: 'Automated', description: 'This browser is being controlled by automation software.' },
};

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 } as const;
const STATUS_ORDER = { fail: 0, warn: 1, pass: 2, skip: 3 } as const;

function evaluateRule(rule: Rule, ctx: ScanContext, complete: boolean): Finding {
  const base = {
    id: rule.id,
    category: rule.category,
    severity: rule.severity,
    title: rule.title,
    why: rule.why,
    fix: rule.fix,
    weight: rule.weight,
  };
  if (!complete && !rule.probes.every((p) => ctx.settled(p)))
    return { ...base, status: 'skip', detail: 'Waiting for data…', deduction: 0 };
  let outcome;
  try {
    outcome = rule.evaluate(ctx);
  } catch (e) {
    outcome = { status: 'skip' as const, detail: `Rule error: ${(e as Error).message}` };
  }
  if (outcome.status === 'pass' && PASS_NAMES[rule.id]) base.title = PASS_NAMES[rule.id];
  const deduction = outcome.status === 'fail' ? rule.weight : outcome.status === 'warn' ? Math.ceil(rule.weight / 2) : 0;
  return { ...base, ...outcome, deduction };
}

export interface ScoreOptions {
  /** Set when every probe has finished; otherwise rules wait for their inputs. */
  complete?: boolean;
  now?: Date;
  rules?: Rule[];
}

export function score(results: ScanResults, opts: ScoreOptions = {}): Report {
  const ctx = new ScanContext(results, opts.now);
  const complete = opts.complete ?? false;
  const findings = (opts.rules ?? RULES)
    .map((r) => evaluateRule(r, ctx, complete))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
        b.deduction - a.deduction,
    );

  const total = findings.reduce((s, f) => s + f.deduction, 0);
  const finalScore = Math.max(0, 100 - total);

  const categories: CategoryScore[] = CATEGORIES.map(({ id, label }) => {
    const fs = findings.filter((f) => f.category === id);
    const evaluated = fs.filter((f) => f.status !== 'skip');
    const max = evaluated.reduce((s, f) => s + f.weight, 0);
    const lost = evaluated.reduce((s, f) => s + f.deduction, 0);
    return {
      category: id,
      label,
      score: max ? Math.round(100 * (1 - lost / max)) : 100,
      passed: fs.filter((f) => f.status === 'pass').length,
      warned: fs.filter((f) => f.status === 'warn').length,
      failed: fs.filter((f) => f.status === 'fail').length,
      skipped: fs.filter((f) => f.status === 'skip').length,
    };
  });

  const botFail = findings.some((f) => f.category === 'automation' && f.status === 'fail' && f.severity === 'critical');
  const verdict: Verdict = botFail ? 'bot' : finalScore >= 85 ? 'trustworthy' : finalScore >= 60 ? 'suspicious' : 'masked';
  const issues = findings.filter((f) => f.status === 'fail' || f.status === 'warn');
  const summary = issues.length
    ? `${issues.length} issue${issues.length > 1 ? 's' : ''} found. Biggest: ${issues
        .slice(0, 3)
        .map((f) => f.title)
        .join(' · ')}.`
    : VERDICTS[verdict].description;

  return { score: finalScore, verdict, categories, findings, signals: buildSignals(ctx), complete, summary };
}
