import { cn } from '../lib/utils';

/**
 * Mailroom mark: an angular "M", drawn in the same geometric spirit as the
 * Supabase bolt. It is a solid glyph rather than an outline so it holds up at
 * 16px in the rail.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      role="img"
      aria-label="Mailroom"
      fill="currentColor"
    >
      <path d="M2 21 6.5 3 12 12.5 17.5 3 22 21h-5l-2-10-3 5.5-3-5.5-2 10H2Z" />
    </svg>
  );
}

/** Mark plus lowercase wordmark, as Supabase pairs its bolt with "supabase". */
export function LogoLockup({
  className,
  markClassName,
  wordClassName,
}: {
  className?: string;
  markClassName?: string;
  wordClassName?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <Logo className={cn('h-[22px] w-[22px] shrink-0 text-azure', markClassName)} />
      <span
        className={cn(
          'text-[15px] leading-none font-semibold tracking-[-0.025em] text-ink',
          wordClassName,
        )}
      >
        mailroom
      </span>
    </span>
  );
}
