import type { AccentTheme, ThemeMode, ThemePreferences, WallpaperStyle } from '../types/chat';

const THEME_STORAGE_KEY = 'meydan_chat_theme_v1';

export const DEFAULT_THEME_PREFS: ThemePreferences = {
  mode: 'dark',
  accent: 'emerald',
  wallpaper: 'doodle',
};

export function loadThemePreferences(): ThemePreferences {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return DEFAULT_THEME_PREFS;
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const mode: ThemeMode =
      parsed.mode === 'light' || parsed.mode === 'dark' || parsed.mode === 'system'
        ? parsed.mode
        : 'dark';
    const accent: AccentTheme =
      parsed.accent === 'emerald' ||
      parsed.accent === 'ocean' ||
      parsed.accent === 'violet' ||
      parsed.accent === 'amber'
        ? parsed.accent
        : 'emerald';
    const wallpaper: WallpaperStyle =
      parsed.wallpaper === 'doodle' ||
      parsed.wallpaper === 'aurora' ||
      parsed.wallpaper === 'dots' ||
      parsed.wallpaper === 'solid'
        ? parsed.wallpaper
        : 'doodle';
    return { mode, accent, wallpaper };
  } catch {
    return DEFAULT_THEME_PREFS;
  }
}

export function saveThemePreferences(prefs: ThemePreferences): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveEffectiveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return true;
}

export function applyThemeToDocument(prefs: ThemePreferences): void {
  const root = document.documentElement;
  const isDark = resolveEffectiveDark(prefs.mode);
  root.classList.toggle('dark', isDark);
  root.setAttribute('data-accent', prefs.accent);
}
