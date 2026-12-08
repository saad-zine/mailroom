export type Theme = 'dark' | 'light';

const THEME_KEY = 'mailroom_theme';

const listeners = new Set<() => void>();

/**
 * Dark is the default: the Supabase-style dashboard reads best on charcoal,
 * and a brand-new browser has no stored preference. Only an explicit pick of
 * Light moves it back to white.
 */
export function storedTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

/** Update the root attribute, the native color scheme and the saved choice. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // A blocked storage write must not stop the theme from changing.
  }
  listeners.forEach((listener) => listener());
}

/** Run before React paints so the first frame already has the right field. */
export function initializeTheme(): void {
  const theme = storedTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
