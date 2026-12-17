import { cn } from '../lib/cn';

/**
 * The cocoon: a closed shell (two arcs meeting at the seams), two silk threads
 * wrapped around it, and a marigold dot at the top seam — the new form emerging.
 * `spinning` animates the threads as a loading motif.
 */
export function Mark({ size = 32, spinning = false, className }: { size?: number; spinning?: boolean; className?: string }) {
  const thread = cn(spinning && 'animate-[thread_1.6s_var(--ease-out-soft)_infinite]');
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
      <path d="M16 4C8.6 8.4 8.6 23.6 16 28C23.4 23.6 23.4 8.4 16 4Z" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" />
      <path className={thread} pathLength={1} strokeDasharray="1" d="M10.6 12.6C13.8 14.6 18.2 14.6 21.4 12.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path className={thread} pathLength={1} strokeDasharray="1" style={{ animationDelay: '0.2s' }} d="M10.4 19.2C13.8 21.4 18.2 21.4 21.6 19.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="4" r="2.9" fill="var(--color-marigold)" />
    </svg>
  );
}

export function Logo({ size = 30, wordmark = true, spinning, className }: { size?: number; wordmark?: boolean; spinning?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-mulberry', className)}>
      <Mark size={size} spinning={spinning} />
      {wordmark && (
        <span className="font-display text-[1.45rem] leading-none font-[650] tracking-[-0.035em]" style={{ fontStretch: '88%' }}>
          cocoon
        </span>
      )}
    </span>
  );
}
