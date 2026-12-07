import type { Verdict } from '@prism/scoring';
import { cn } from '@/lib/cn';

export const VERDICT_STYLE: Record<Verdict, { ring: string; text: string; bg: string }> = {
  trustworthy: { ring: 'stroke-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10' },
  suspicious: { ring: 'stroke-amber-500', text: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10' },
  masked: { ring: 'stroke-rose-500', text: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10' },
  bot: { ring: 'stroke-fuchsia-500', text: 'text-fuchsia-600 dark:text-fuchsia-400', bg: 'bg-fuchsia-500/10' },
};

export function ScoreRing({ score, verdict, pending, size = 168 }: { score: number; verdict: Verdict; pending?: boolean; size?: number }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const style = VERDICT_STYLE[verdict];
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90" role="img" aria-label={pending ? 'Scan in progress' : `Score ${score} out of 100`}>
        <circle cx="80" cy="80" r={r} fill="none" strokeWidth="12" className="stroke-zinc-200 dark:stroke-zinc-800" />
        <circle
          cx="80"
          cy="80"
          r={r}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (pending ? 0.12 : score / 100))}
          className={cn(pending ? 'animate-spin stroke-brand-500 [animation-duration:1.4s]' : style.ring, 'transition-[stroke-dashoffset] duration-700 ease-out')}
          style={pending ? { transformOrigin: 'center' } : undefined}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('font-semibold tabular-nums tracking-tight', size < 150 ? 'text-4xl' : 'text-5xl', pending && 'text-zinc-400')}>{pending ? '…' : score}</span>
        <span className="text-xs font-medium uppercase tracking-wider text-zinc-500">{pending ? 'scanning' : 'of 100'}</span>
      </div>
    </div>
  );
}
