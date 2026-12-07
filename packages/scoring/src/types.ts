import type { ScanResults } from '@prism/probes';
import type { ScanContext } from './context';

export type Category = 'network' | 'location' | 'consistency' | 'tampering' | 'automation';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type RuleStatus = 'pass' | 'warn' | 'fail' | 'skip';
export type Verdict = 'trustworthy' | 'suspicious' | 'masked' | 'bot';

export interface RuleOutcome {
  status: RuleStatus;
  /** One-line, human readable statement of what was observed. */
  detail?: string;
  evidence?: Record<string, unknown>;
}

export interface Rule {
  id: string;
  category: Category;
  severity: Severity;
  /** Points deducted on fail (half on warn). */
  weight: number;
  title: string;
  /** Why this matters, in plain language. */
  why: string;
  /** How to fix it. */
  fix: string;
  /** Probes whose results the rule reads; the rule is skipped until they finish. */
  probes: string[];
  evaluate(ctx: ScanContext): RuleOutcome;
}

export interface Finding extends RuleOutcome {
  id: string;
  category: Category;
  severity: Severity;
  title: string;
  why: string;
  fix: string;
  weight: number;
  deduction: number;
}

export interface CategoryScore {
  category: Category;
  label: string;
  score: number;
  passed: number;
  warned: number;
  failed: number;
  skipped: number;
}

export interface SignalCell {
  source: string;
  value: string;
  /** Normalised values this cell is compatible with; omitted = not comparable. */
  keys?: string[];
}

export interface Signal {
  id: string;
  label: string;
  cells: SignalCell[];
  consistent: boolean;
}

export interface Report {
  score: number;
  verdict: Verdict;
  categories: CategoryScore[];
  findings: Finding[];
  signals: Signal[];
  /** True once every probe has settled. */
  complete: boolean;
  summary: string;
}

export type { ScanResults };
