import { useEffect, useRef, useState } from 'react';
import { LogOut, Settings as SettingsIcon, ChevronDown } from 'lucide-react';
import type { View } from '../App';
import { api } from '../lib/api';
import { Logo } from './Logo';

export function TopBar({
  email,
  onNavigate,
  onSignOut,
}: {
  email: string | null;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [demo, setDemo] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .health()
      .then((health) => setDemo(health.demo))
      .catch(() => setDemo(false));
  }, []);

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

  const initial = (email ?? 'A').slice(0, 1).toUpperCase();

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-subtle bg-surface px-4 lg:px-6">
      <div className="flex min-h-8 shrink-0 items-center gap-2.5">
        <a
          href="/app"
          onClick={(event) => {
            event.preventDefault();
            onNavigate('review');
          }}
          aria-label="Mailroom — go to Review"
          className="flex min-h-8 shrink-0 items-center rounded-md focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:outline-none"
        >
          <Logo className="h-[22px] w-auto" />
        </a>
        {demo && (
          <span
            className="rounded border border-subtle px-1.5 py-0.5 text-[12px] leading-4 text-muted"
            title="Demo data — mock mode"
          >
            Demo
          </span>
        )}
      </div>

      <div ref={rootRef} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Account menu"
          onClick={() => setOpen((value) => !value)}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-md pr-1 pl-1 text-[14px] text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-subtle bg-azure-soft text-[12px] font-medium text-azure"
          >
            {initial}
          </span>
          <span className="hidden max-w-[180px] truncate sm:inline">{email ?? 'Account'}</span>
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
        </button>
        {open && (
          <div
            role="menu"
            className="animate-pop absolute top-full right-0 z-30 mt-1.5 min-w-[220px] rounded-lg border border-subtle bg-raised p-1 shadow-pop"
          >
            <p className="truncate border-b border-subtle px-2.5 pt-1 pb-2 text-[12px] text-muted">
              {email ?? 'Signed in'}
            </p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('settings');
              }}
              className="mt-1 flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[14px] text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:outline-none"
            >
              <SettingsIcon size={16} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
              Settings
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[14px] text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:outline-none"
            >
              <LogOut size={16} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
              Log out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
