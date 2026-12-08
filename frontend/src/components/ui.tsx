import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { Loader2, MoreHorizontal, X } from 'lucide-react';
import { cn } from '../lib/utils';

/* ---------- Button ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'border border-[#2f9bf0] bg-azure text-[#06131f] hover:bg-[#5cb6ff] focus-visible:ring-azure/40',
  secondary:
    'border border-subtle bg-surface text-ink hover:bg-hover hover:border-border-strong focus-visible:ring-azure/30',
  ghost:
    'border border-transparent bg-transparent text-muted hover:bg-hover hover:text-ink focus-visible:ring-azure/30',
  danger:
    'border border-subtle bg-surface text-bad hover:bg-bad/[0.06] hover:border-bad/30 focus-visible:ring-bad/25',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-2.5 text-[12px]',
  md: 'h-9 gap-2 px-3.5 text-[14px]',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex cursor-pointer items-center justify-center rounded-md font-medium whitespace-nowrap',
        'transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas focus-visible:outline-none',
        'disabled:pointer-events-none disabled:opacity-40',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      disabled={disabled || loading}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />}
      {children}
    </button>
  );
}

/* ---------- Status ---------- */

export type StatusTone = 'ok' | 'warn' | 'bad' | 'muted' | 'info';

const statusColors: Record<StatusTone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
  muted: 'bg-faint',
  info: 'bg-azure',
};

export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full', statusColors[tone], className)}
    />
  );
}

/* ---------- Page header ---------- */

export function PageHeader({
  title,
  description,
  actions,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-[24px] leading-8 font-medium tracking-[-0.02em] text-ink">{title}</h1>
        {description && (
          <p className="mt-1 max-w-[62ch] text-[14px] leading-5 text-muted">{description}</p>
        )}
        {meta && <div className="mt-2 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 pt-0.5">{actions}</div>}
    </div>
  );
}

/* ---------- Surfaces ---------- */

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-lg border border-subtle bg-surface', className)}>{children}</div>
  );
}

/**
 * Supabase-style settings block: a section heading above one bordered container
 * whose rows are separated by 1px rules. Used for Settings and other grouped
 * configuration, not as a generic content card.
 */
export function SettingsSection({
  title,
  description,
  children,
  footer,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('mt-10 first:mt-0', className)}>
      <div className="mb-3">
        <h2 className="text-[18px] leading-6 font-medium tracking-[-0.01em] text-ink">{title}</h2>
        {description && <p className="mt-1 max-w-[70ch] text-[14px] text-muted">{description}</p>}
      </div>
      <div className="overflow-hidden rounded-lg border border-subtle bg-surface">
        <div className="divide-y divide-subtle">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-subtle bg-wash/60 px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
}

export function SettingsRow({
  label,
  description,
  children,
  stacked = false,
}: {
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  stacked?: boolean;
}) {
  return (
    <div
      className={cn(
        'px-4 py-3.5',
        stacked
          ? 'space-y-3'
          : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
      )}
    >
      <div className="min-w-0">
        <p className="text-[14px] leading-5 font-medium text-ink">{label}</p>
        {description && (
          <p className="mt-0.5 max-w-[52ch] text-[13px] leading-5 text-muted">{description}</p>
        )}
      </div>
      {children && <div className={cn('shrink-0', stacked && 'w-full')}>{children}</div>}
    </div>
  );
}

/* ---------- Stat tile ---------- */

export function StatTile({
  icon,
  label,
  value,
  hint,
  onClick,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  hint?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      {icon && (
        <span
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-subtle bg-surface text-muted"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0">
        <span className="block text-[12px] leading-4 font-medium tracking-[0.06em] text-muted uppercase">
          {label}
        </span>
        <span className="mt-1 block truncate text-[20px] leading-7 font-medium tracking-[-0.01em] text-ink">
          {value}
        </span>
        {hint && <span className="hidden truncate text-[12px] leading-4 text-muted sm:block">{hint}</span>}
      </span>
    </>
  );

  const className =
    'flex min-h-[96px] w-full items-center gap-3.5 rounded-lg border border-subtle bg-surface px-4 py-3.5 text-left';

  if (!onClick) return <div className={className}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        className,
        'cursor-pointer transition-colors duration-150 hover:bg-wash focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
      )}
    >
      {body}
    </button>
  );
}

/* ---------- Loading / empty / error ---------- */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} />;
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-12 items-center gap-3 border-b border-subtle px-4">
          <Skeleton className="h-2.5 w-1/4" />
          <Skeleton className="h-2.5 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon && <div className="mb-3 text-faint">{icon}</div>}
      <p className="text-[14px] font-medium text-ink">{title}</p>
      {body && <p className="mt-1 max-w-[42ch] text-[14px] leading-5 text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message = "Can't reach the server.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <p className="text-[14px] font-medium text-ink">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}
    </div>
  );
}

/* ---------- Menu ---------- */

export type MenuItem = {
  label: string;
  onSelect: () => void;
  danger?: boolean;
};

export function Menu({
  label,
  items,
  align = 'right',
}: {
  label: string;
  items: MenuItem[];
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
      >
        <MoreHorizontal size={16} strokeWidth={1.5} />
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            'animate-pop absolute top-full z-30 mt-1 min-w-[168px] rounded-lg border border-subtle bg-raised p-1 shadow-pop',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'flex min-h-8 w-full cursor-pointer items-center rounded-md px-2.5 text-left text-[13px] transition-colors duration-150 hover:bg-hover focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
                item.danger ? 'text-bad' : 'text-body hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Modal ---------- */

export function Modal({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="animate-fade fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-overlay p-4 pt-[12vh]"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="animate-pop w-full max-w-md rounded-xl border border-subtle bg-raised shadow-pop"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="flex items-start justify-between gap-4 border-b border-subtle px-5 py-3.5">
          <div>
            <h2 className="text-[16px] leading-5 font-medium text-ink">{title}</h2>
            {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mt-1 -mr-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */

export function Toast({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-pop fixed right-6 bottom-6 z-50 rounded-lg border border-subtle bg-raised px-3.5 py-2 text-[13px] text-ink shadow-pop"
    >
      {message}
    </div>
  );
}
