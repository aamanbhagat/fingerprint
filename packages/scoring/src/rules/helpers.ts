import type { Rule, RuleOutcome } from '../types';

export const pass = (detail?: string, evidence?: Record<string, unknown>): RuleOutcome => ({ status: 'pass', detail, evidence });
export const warn = (detail: string, evidence?: Record<string, unknown>): RuleOutcome => ({ status: 'warn', detail, evidence });
export const fail = (detail: string, evidence?: Record<string, unknown>): RuleOutcome => ({ status: 'fail', detail, evidence });
export const skip = (detail?: string): RuleOutcome => ({ status: 'skip', detail });

export const defineRules = (rules: Rule[]) => rules;

export const primaryLang = (tag: string | undefined) => tag?.split(/[-_]/)[0]?.toLowerCase();
