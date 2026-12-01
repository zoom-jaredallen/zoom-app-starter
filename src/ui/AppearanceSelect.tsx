'use client';

import type { SurfaceThemeControls, ThemePreference } from '../zoom/theme';

/** Optional product control; the blank starter only includes it in gated diagnostics. */
export function AppearanceSelect({ theme }: { theme: SurfaceThemeControls }) {
  return <label className="zoom-field">
    <span>Appearance</span>
    <select aria-label="Appearance" className="zoom-field-control" value={theme.preference}
      disabled={theme.source === 'simulator'}
      title={theme.source === 'simulator' ? 'Controlled by the Zoom simulator.' :
        'System follows your browser appearance. Choose Light or Dark to override.'}
      onChange={(event) => theme.setPreference(event.target.value as ThemePreference)}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>;
}
