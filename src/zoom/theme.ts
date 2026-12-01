'use client';

import { useEffect, useState } from 'react';

export type ZoomSurfaceTheme = {
  mode: 'light' | 'dark';
  source: 'browser' | 'simulator' | 'user';
};
export type ThemePreference = 'system' | 'light' | 'dark';
export type SurfaceThemeControls = ZoomSurfaceTheme & {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

const DARK_QUERY = '(prefers-color-scheme: dark)';
let previewTheme: ThemePreference | null = null;
const PREVIEW_THEME_EVENT = 'zoom-preview-theme';
const PREFERENCE_EVENT = 'zoom-surface-theme-preference';
const STORAGE_KEY = 'zoom-surface-theme:v1';
let preference: ThemePreference = 'system';

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  } catch { return preference; }
}

function setPreference(next: ThemePreference) {
  if (previewTheme !== null || !['system', 'light', 'dark'].includes(next)) return;
  preference = next;
  try { window.localStorage.setItem(STORAGE_KEY, next); } catch { /* Restricted storage uses memory for this document. */ }
  window.dispatchEvent(new Event(PREFERENCE_EVENT));
}

export function setPreviewTheme(theme: typeof previewTheme) {
  previewTheme = theme;
  window.dispatchEvent(new Event(PREVIEW_THEME_EVENT));
}

export function useZoomSurfaceTheme(): SurfaceThemeControls {
  const [theme, setTheme] = useState<ZoomSurfaceTheme & { preference: ThemePreference }>({
    mode: 'light', source: 'browser', preference: 'system',
  });

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    preference = readPreference();
    const update = () => {
      const selected = previewTheme ?? preference;
      const mode = selected === 'system' ? (media.matches ? 'dark' : 'light') : selected;
      document.documentElement.dataset.theme = mode;
      setTheme({ mode, preference: selected, source: previewTheme !== null ? 'simulator' :
        preference === 'system' ? 'browser' : 'user' });
    };
    const storage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      preference = readPreference();
      update();
    };

    update();
    media.addEventListener('change', update);
    window.addEventListener(PREVIEW_THEME_EVENT, update);
    window.addEventListener(PREFERENCE_EVENT, update);
    window.addEventListener('storage', storage);
    return () => {
      media.removeEventListener('change', update);
      window.removeEventListener(PREVIEW_THEME_EVENT, update);
      window.removeEventListener(PREFERENCE_EVENT, update);
      window.removeEventListener('storage', storage);
    };
  }, []);

  return { ...theme, setPreference };
}
