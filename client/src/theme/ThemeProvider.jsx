import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from '@/theme/ThemeContext';
import { REDUCED_MOTION_QUERY } from '@/lib/motion';

const THEME_STORAGE_KEY = 'incidentflow.theme';
const DARK_THEME = 'dark';
const LIGHT_THEME = 'light';
const THEME_TRANSITION_MS = 260;
const THEME_COLORS = {
  dark: '#08090D',
  light: '#F5F6FA',
};

let themeTransitionTimer = null;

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
  root.dataset.theme = theme;

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', THEME_COLORS[theme]);
  }
}

/**
 * Cross-fade surface colors for a short moment when the user switches theme.
 * Skipped for reduced motion and when the browser has no media query support.
 */
function startThemeTransition() {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }
  if (window.matchMedia?.(REDUCED_MOTION_QUERY).matches) {
    return;
  }
  const root = document.documentElement;
  root.classList.add('theme-transitioning');
  window.clearTimeout(themeTransitionTimer);
  themeTransitionTimer = window.setTimeout(() => {
    root.classList.remove('theme-transitioning');
  }, THEME_TRANSITION_MS);
}

export default function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => readStoredTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      window.clearTimeout(themeTransitionTimer);
      document.documentElement.classList.remove('theme-transitioning');
    };
  }, []);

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
    startThemeTransition();
    setThemeState(resolved);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch {
      // The theme still applies for this tab when storage is unavailable.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === DARK_THEME ? LIGHT_THEME : DARK_THEME);
  }, [theme, setTheme]);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
