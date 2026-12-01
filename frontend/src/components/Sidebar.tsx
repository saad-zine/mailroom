import { cn } from '../lib/utils';
import type { View } from '../App';

const NAV: Array<{ id: View; label: string }> = [
  { id: 'review', label: 'Review' },
  { id: 'knowledge', label: 'Knowledge' },
  { id: 'activity', label: 'Activity' },
  { id: 'settings', label: 'Settings' },
];

export function Sidebar({
  view,
  onNavigate,
}: {
  view: View;
  onNavigate: (view: View) => void;
}) {
  return (
    <aside className="hidden w-[200px] shrink-0 border-r border-border lg:block">
      <nav className="p-3" aria-label="Main">
        {NAV.map((item) => {
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-[14px] transition-colors focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none',
                active
                  ? 'bg-white/[0.07] font-medium text-ink'
                  : 'text-muted hover:bg-white/[0.04] hover:text-ink',
              )}
            >
              {item.label}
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
    <nav className="flex shrink-0 border-b border-border lg:hidden" aria-label="Main">
      {NAV.map((item) => {
        const active = view === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'h-11 flex-1 cursor-pointer border-b-2 text-[14px] transition-colors focus-visible:ring-2 focus-visible:ring-white/25 focus-visible:outline-none focus-visible:ring-inset',
              active
                ? 'border-white font-medium text-ink'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
