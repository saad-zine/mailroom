import { useEffect, useRef, useState } from 'react';
import { ChevronDown, HelpCircle, LogOut, Settings as SettingsIcon } from 'lucide-react';
import type { View } from '../App';
import { api } from '../lib/api';
import { Avatar } from './Avatar';
import { LogoLockup } from './Logo';

const SHORTCUTS: Array<[string, string]> = [
  ['J / K', 'Next / previous draft'],
  ['A', 'Approve the open draft'],
  ['R', 'Reject the open draft'],
  ['E', 'Edit the reply'],
];

export function TopBar({
  email,
  onNavigate,
  onSignOut,
}: {
  email: string | null;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
}) {
  const [menu, setMenu] = useState<'account' | 'help' | null>(null);
  const [demo, setDemo] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .health()
      .then((health) => setDemo(health.demo))
      .catch(() => setDemo(false));
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menu]);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-subtle bg-surface px-3">
      <div className="flex min-w-0 items-center gap-2">
        <a
          href="/app"
          onClick={(event) => {
            event.preventDefault();
            onNavigate('dashboard');
          }}
          aria-label="Mailroom — go to Overview"
          className="flex min-h-8 shrink-0 items-center rounded-md px-1 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
        >
          <LogoLockup />
        </a>

        <span className="mx-1 hidden h-4 w-px bg-border sm:block" aria-hidden="true" />

        <span className="hidden min-w-0 items-center gap-1.5 text-[13px] text-muted sm:flex">
          <Avatar seed={email} className="h-5 w-5 rounded-[4px]" />
          <span className="truncate">Workspace</span>
        </span>

        {demo && (
          <span
            className="ml-1 rounded border border-azure-line bg-azure-soft px-1.5 py-0.5 text-[11px] leading-4 font-medium text-azure-ink"
            title="Demo data — mock mode"
          >
            Demo
          </span>
        )}
      </div>

      <div ref={rootRef} className="flex shrink-0 items-center gap-1">
        <div className="relative">
          <button
            type="button"
            aria-label="Keyboard shortcuts"
            aria-haspopup="menu"
            aria-expanded={menu === 'help'}
            onClick={() => setMenu(menu === 'help' ? null : 'help')}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
          >
            <HelpCircle size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
          {menu === 'help' && (
            <div
              role="menu"
              className="animate-pop absolute top-full right-0 z-30 mt-1 w-[260px] rounded-lg border border-subtle bg-raised p-1.5 shadow-pop"
            >
              <p className="px-2 py-1 text-[11px] font-medium tracking-[0.06em] text-muted uppercase">
                Shortcuts
              </p>
              {SHORTCUTS.map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-[13px]"
                >
                  <span className="text-body">{label}</span>
                  <kbd className="rounded border border-subtle bg-wash px-1.5 py-0.5 font-mono text-[11px] text-muted">
                    {key}
                  </kbd>
                </div>
              ))}
              <div className="my-1 h-px bg-subtle" />
              <a
                href="/"
                className="flex min-h-8 items-center rounded-md px-2 text-[13px] text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
              >
                Open the public page
              </a>
            </div>
          )}
        </div>

        <div className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={menu === 'account'}
            aria-label="Account menu"
            onClick={() => setMenu(menu === 'account' ? null : 'account')}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-1 text-[13px] text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
          >
            <Avatar seed={email} className="h-6 w-6 rounded-[5px]" />
            <span className="hidden max-w-[180px] truncate sm:inline">{email ?? 'Account'}</span>
            <ChevronDown size={14} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
          </button>
          {menu === 'account' && (
            <div
              role="menu"
              className="animate-pop absolute top-full right-0 z-30 mt-1 min-w-[232px] rounded-lg border border-subtle bg-raised p-1 shadow-pop"
            >
              <div className="flex items-center gap-2 border-b border-subtle px-2 py-2">
                <Avatar seed={email} className="h-7 w-7 rounded-[5px]" />
                <p className="min-w-0 truncate text-[12px] text-muted">{email ?? 'Signed in'}</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  onNavigate('settings');
                }}
                className="mt-1 flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[13px] text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
              >
                <SettingsIcon size={16} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
                Settings
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(null);
                  onSignOut();
                }}
                className="flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-[13px] text-body transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
              >
                <LogOut size={16} strokeWidth={1.5} aria-hidden="true" className="text-faint" />
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
