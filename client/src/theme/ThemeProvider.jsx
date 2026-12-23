import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from '@/theme/ThemeContext';

const THEME_STORAGE_KEY = 'incidentflow.theme';
const DARK_THEME = 'dark';
const LIGHT_THEME = 'light';
const THEME_COLORS = {
  dark: '#08090D',
  light: '#F5F6FA',
};

function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === LIGHT_THEME ? LIGHT_THEME : DARK_THEME;
  } catch {
    return DARK_THEME;
  }
}

function applyTheme(theme) {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === DARK_THEME);
  root.style.colorScheme = theme;

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', THEME_COLORS[theme]);
  }
}

export default function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => readStoredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    function handleStorage(event) {
      if (event.key === THEME_STORAGE_KEY) {
        setThemeState(event.newValue === LIGHT_THEME ? LIGHT_THEME : DARK_THEME);
      }
    }

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((nextTheme) => {
    const resolved = nextTheme === LIGHT_THEME ? LIGHT_THEME : DARK_THEME;
    setThemeState(resolved);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch {
      // The theme still applies for this tab when storage is unavailable.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === DARK_THEME ? LIGHT_THEME : DARK_THEME;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // The theme still applies for this tab when storage is unavailable.
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
