import { useEffect, useRef, useState } from 'react';
import type { View } from '../App';
import { isDemoSignedIn } from '../lib/demoAuth';
import { api } from '../lib/api';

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

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-canvas px-4 lg:px-6">
      <div className="flex min-h-8 shrink-0 items-center gap-2">
        <a
          href="/app"
          onClick={(event) => {
            event.preventDefault();
            onNavigate('review');
          }}
          aria-label="Mailroom Review"
          className="flex min-h-8 shrink-0 items-center rounded-lg px-1 focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
        >
          <img src="/mailroom-logo.svg" alt="Mailroom" className="h-[18px] w-auto" />
        </a>
        {demo && (
          <span
            className="rounded border border-border px-1.5 py-0.5 text-[12px] leading-4 text-muted"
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
          onClick={() => setOpen((value) => !value)}
          className="flex h-8 max-w-[220px] cursor-pointer items-center rounded-lg px-2 text-[14px] text-muted transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
        >
          <span className="truncate">{email ?? 'Account'}</span>
        </button>
        {open && (
          <div
            role="menu"
            className="animate-pop absolute top-full right-0 z-30 mt-1 min-w-[200px] rounded-xl border border-border bg-[#141414] p-1 shadow-pop"
          >
            <p className="truncate px-3 py-2 text-[12px] text-muted">
              {email ?? (isDemoSignedIn() ? 'Demo' : 'Signed in')}
            </p>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('settings');
              }}
              className="flex min-h-8 w-full cursor-pointer items-center rounded-lg px-3 text-left text-[14px] text-body transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
            >
              Settings
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onSignOut();
              }}
              className="flex min-h-8 w-full cursor-pointer items-center rounded-lg px-3 text-left text-[14px] text-body transition-colors hover:bg-white/[0.06] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none"
            >
              Log out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
