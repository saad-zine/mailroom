import type { CSSProperties, ReactNode } from 'react';
import { Img, staticFile } from 'remotion';
import { FONT, L, px } from '../theme';

export type Tone = 'ok' | 'warn' | 'bad' | 'muted';

const TONE_COLOR: Record<Tone, string> = {
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  muted: 'var(--text-3)',
};

export function Dot({ tone, size = px(6) }: { tone: Tone; size?: number }) {
  return (
    <span
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: '50%',
        background: TONE_COLOR[tone],
      }}
    />
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  style,
  innerRef,
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  style?: CSSProperties;
  innerRef?: React.Ref<HTMLDivElement>;
}) {
  const height = size === 'sm' ? px(32) : px(36);
  const padding = size === 'sm' ? `0 ${px(12)}px` : `0 ${px(16)}px`;
  const fontSize = size === 'sm' ? px(12) : px(14);
  const radius = size === 'sm' ? px(8) : px(10);

  const variants: Record<ButtonVariant, CSSProperties> = {
    primary: {
      background: '#ffffff',
      color: 'var(--bg)',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
    secondary: {
      background: 'transparent',
      color: 'var(--text)',
      border: '1px solid #232323',
    },
    ghost: {
      background: 'transparent',
      color: 'var(--text-2)',
      border: '1px solid transparent',
    },
  };

  return (
    <div
      ref={innerRef}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        height,
        padding,
        borderRadius: radius,
        fontFamily: FONT.sans,
        fontSize,
        fontWeight: 500,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        ...variants[variant],
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Chip({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        height: px(32),
        padding: `0 ${px(12)}px`,
        border: '1px solid #232323',
        borderRadius: px(6),
        fontFamily: FONT.sans,
        fontSize: px(12),
        lineHeight: 1,
        color: 'var(--text-2)',
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Rule({ style }: { style?: CSSProperties }) {
  return <div style={{ height: 1, background: 'var(--line)', flexShrink: 0, ...style }} />;
}

export function Logo({ height = px(18) }: { height?: number }) {
  return (
    <Img
      src={staticFile('mailroom-logo.svg')}
      alt="Mailroom"
      style={{ height, width: 'auto', display: 'block' }}
    />
  );
}

export function ScreenLabel({ children }: { children: ReactNode }) {
  return (
    <span
      style={{
        fontFamily: FONT.sans,
        fontSize: px(12),
        lineHeight: 1.4,
        color: 'var(--text-2)',
      }}
    >
      {children}
    </span>
  );
}

export function contentWidth() {
  return L.width - L.sidebar - L.list;
}
