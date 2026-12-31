/**
 * Light / dark theme, kept on this device only (localStorage "edunova.theme").
 * Applied as <html data-theme="dark">; the color tokens in styles/index.css switch on it.
 * index.html applies the saved theme before the app loads so there is no flash of the wrong theme.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark';

const THEME_COLOR: Record<Theme, string> = { light: '#4338CA', dark: '#0F172A' };

export function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') root.dataset.theme = 'dark';
  else delete root.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      setTheme: (theme) => {
        set({ theme });
        applyTheme(theme);
      },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
    }),
    {
      name: 'edunova.theme',
      partialize: (s) => ({ theme: s.theme }),
      onRehydrateStorage: () => (state) => {
        if (state) applyTheme(state.theme);
      },
    },
  ),
);

/** Call once at startup so the saved theme applies before the first paint of the app. */
export function initTheme(): void {
  applyTheme(useThemeStore.getState().theme);
}
