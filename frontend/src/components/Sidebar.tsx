import { useEffect, useState } from 'react';
import {
  Activity as ActivityIcon,
  BookOpen,
  Inbox,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Settings as SettingsIcon,
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { View } from '../App';

const NAV: Array<{ id: View; label: string; Icon: typeof Inbox }> = [
  { id: 'dashboard', label: 'Overview', Icon: LayoutGrid },
  { id: 'review', label: 'Review', Icon: Inbox },
  { id: 'knowledge', label: 'Knowledge', Icon: BookOpen },
  { id: 'activity', label: 'Activity', Icon: ActivityIcon },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon },
];

const PIN_KEY = 'mailroom_rail_pinned';

export function Sidebar({
  view,
  onNavigate,
}: {
  view: View;
  onNavigate: (view: View) => void;
}) {
  const [pinned, setPinned] = useState(() => localStorage.getItem(PIN_KEY) === '1');

  useEffect(() => {
    localStorage.setItem(PIN_KEY, pinned ? '1' : '0');
  }, [pinned]);

  return (
    <aside
      className="rail group hidden shrink-0 flex-col overflow-hidden border-r border-subtle bg-surface lg:flex"
      data-pinned={pinned}
      aria-label="Workspace"
    >
      <div className="flex h-10 shrink-0 items-center px-2 pt-2">
        <button
          type="button"
          onClick={() => setPinned((value) => !value)}
          aria-pressed={pinned}
          aria-label={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
          title={pinned ? 'Unpin sidebar' : 'Pin sidebar'}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-hover hover:text-ink focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none"
        >
          {pinned ? (
            <PanelLeftClose size={16} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <PanelLeftOpen size={16} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-2 pt-1" aria-label="Main">
        {NAV.slice(0, 4).map(({ id, label, Icon }) => (
          <RailItem
            key={id}
            id={id}
            label={label}
            Icon={Icon}
            active={view === id}
            onNavigate={onNavigate}
          />
        ))}

        <div className="my-2 h-px w-full bg-subtle" aria-hidden="true" />

        {NAV.slice(4).map(({ id, label, Icon }) => (
          <RailItem
            key={id}
            id={id}
            label={label}
            Icon={Icon}
            active={view === id}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="shrink-0 p-2">
        <div className="flex h-8 items-center overflow-hidden rounded-md px-2 text-[12px] whitespace-nowrap text-faint">
          <span className="rail-label">Human approval on</span>
        </div>
      </div>
    </aside>
  );
}

function RailItem({
  id,
  label,
  Icon,
  active,
  onNavigate,
}: {
  id: View;
  label: string;
  Icon: typeof Inbox;
  active: boolean;
  onNavigate: (view: View) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(id)}
      aria-current={active ? 'page' : undefined}
      title={label}
      className={cn(
        'mb-0.5 flex h-8 w-full cursor-pointer items-center gap-2.5 overflow-hidden rounded-md px-2 text-left text-[13px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:outline-none',
        active ? 'bg-[#f1f1f1] font-medium text-ink' : 'text-muted hover:bg-hover hover:text-ink',
      )}
    >
      <Icon
        size={16}
        strokeWidth={1.5}
        aria-hidden="true"
        className={cn('shrink-0', active ? 'text-azure-ink' : 'text-faint')}
      />
      <span className="rail-label">{label}</span>
    </button>
  );
}

export function MobileTabs({
  view,
  onNavigate,
}: {
  view: View;
  onNavigate: (view: View) => void;
}) {
  return (
    <nav
      className="flex shrink-0 overflow-x-auto border-b border-subtle bg-surface lg:hidden"
      aria-label="Main"
    >
      {NAV.map(({ id, label, Icon }) => {
        const active = view === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-12 flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 px-1 text-[11px] whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/30 focus-visible:ring-inset focus-visible:outline-none',
              active
                ? 'border-azure font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <Icon
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className={active ? 'text-azure-ink' : 'text-faint'}
            />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
