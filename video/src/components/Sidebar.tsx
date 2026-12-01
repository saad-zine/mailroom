import { FONT, L, px } from '../theme';

const NAV = ['Review', 'Knowledge', 'Activity', 'Settings'];

export function Sidebar() {
  return (
    <aside
      style={{
        width: L.sidebar,
        flexShrink: 0,
        borderRight: '1px solid var(--line)',
        padding: px(12),
        background: 'var(--bg)',
      }}
    >
      <nav style={{ display: 'flex', flexDirection: 'column' }} aria-label="Main">
        {NAV.map((item, index) => {
          const active = index === 0;
          return (
            <div
              key={item}
              style={{
                display: 'flex',
                alignItems: 'center',
                height: L.row,
                padding: `0 ${px(12)}px`,
                borderRadius: px(8),
                fontFamily: FONT.sans,
                fontSize: px(14),
                lineHeight: 1.2,
                fontWeight: active ? 500 : 400,
                color: active ? 'var(--text)' : 'var(--text-2)',
                background: active ? 'var(--selected)' : 'transparent',
              }}
            >
              {item}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
