import { Inbox, BookOpen, Activity as ActivityIcon, Settings as SettingsIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import type { View } from '../App';

const NAV: Array<{ id: View; label: string; Icon: typeof Inbox }> = [
  { id: 'review', label: 'Review', Icon: Inbox },
  { id: 'knowledge', label: 'Knowledge', Icon: BookOpen },
  { id: 'activity', label: 'Activity', Icon: ActivityIcon },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon },
];

export function Sidebar({
  view,
  onNavigate,
}: {
  view: View;
  onNavigate: (view: View) => void;
}) {
  return (
    <aside className="hidden w-[232px] shrink-0 border-r border-subtle bg-surface lg:block">
      <nav className="p-2" aria-label="Main">
        <p className="px-2 pt-2 pb-1.5 text-[12px] font-medium tracking-wide text-faint uppercase">
          Workspace
        </p>
        {NAV.map(({ id, label, Icon }) => {
          const active = view === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 text-left text-[14px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:outline-none',
                active
                  ? 'bg-azure-soft font-medium text-ink'
                  : 'text-muted hover:bg-hover hover:text-ink',
              )}
            >
              <Icon
                size={16}
                strokeWidth={1.5}
                className={active ? 'text-azure' : 'text-faint'}
                aria-hidden="true"
              />
              {label}
            </button>
          );
        })}
      </nav>
    </aside>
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
    <nav className="flex shrink-0 border-b border-subtle bg-surface lg:hidden" aria-label="Main">
      {NAV.map(({ id, label, Icon }) => {
        const active = view === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 text-[12px] transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-azure/50 focus-visible:ring-inset focus-visible:outline-none',
              active
                ? 'border-azure font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </nav>
  );
}
