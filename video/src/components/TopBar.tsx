import { FONT, L, px } from '../theme';
import { Logo } from './Primitives';

export function TopBar() {
  return (
    <header
      style={{
        height: L.topBar,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: px(12),
        padding: `0 ${L.pad}px`,
        borderBottom: '1px solid var(--line)',
        background: 'var(--bg)',
      }}
    >
      <Logo height={px(18)} />
      <span
        style={{
          fontFamily: FONT.sans,
          fontSize: px(14),
          lineHeight: 1.2,
          color: 'var(--text-2)',
          whiteSpace: 'nowrap',
        }}
      >
        maya@junipergoods.com
      </span>
    </header>
  );
}
