export const SCALE = 1.4;

export const px = (n: number) => n * SCALE;

export const L = {
  width: 1920,
  height: 1200,
  topBar: px(56),
  sidebar: px(200),
  list: px(360),
  pad: px(24),
  row: px(44),
  body: px(14),
  meta: px(12),
  rowTitle: px(16),
  title: px(20),
};

export const FONT = {
  sans: "'Inter', 'Noto Sans Arabic', ui-sans-serif, system-ui, sans-serif",
  mono: "'Geist Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
  arabic: "'Noto Sans Arabic', 'Inter', ui-sans-serif, sans-serif",
};
