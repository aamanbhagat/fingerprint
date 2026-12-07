import type { RuleStatus } from '@prism/scoring';
import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export const STATUS_META: Record<RuleStatus, { label: string; icon: typeof CheckCircle2; cls: string }> = {
  pass: { label: 'Pass', icon: CheckCircle2, cls: 'text-emerald-600 dark:text-emerald-400' },
  warn: { label: 'Warning', icon: AlertTriangle, cls: 'text-amber-600 dark:text-amber-400' },
  fail: { label: 'Fail', icon: XCircle, cls: 'text-rose-600 dark:text-rose-400' },
  skip: { label: 'Not tested', icon: CircleDashed, cls: 'text-zinc-400 dark:text-zinc-500' },
};

export function StatusIcon({ status, className }: { status: RuleStatus; className?: string }) {
  const M = STATUS_META[status];
  return <M.icon aria-label={M.label} className={cn('h-5 w-5 shrink-0', M.cls, className)} />;
}

export function Pill({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'brand' }) {
  const tones = {
    neutral: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
    good: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    bad: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
    warn: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
    brand: 'bg-brand-500/10 text-brand-700 dark:text-brand-400',
  };
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}
