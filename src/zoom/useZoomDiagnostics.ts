'use client';

import { useMemo } from 'react';
import type { ZoomSurfaceTheme } from './theme';
import type { ZoomAppState } from './state';
import { ZOOM_APPS_SDK_CONFIG_VERSION } from './sdkContext';
import { ZOOM_APPS_SDK_PACKAGE_VERSION, ZOOM_SURFACE_TEMPLATE_VERSION } from './templateInfo';
import { field, stringField } from './object';
import { getRunningContextValue } from './useRunningContext';
import { ZOOM_OAUTH_ENABLED } from './contractRuntime';
import type { SurfaceViewport } from './viewport';
import { ZOOM_APP_BUILD_ID } from './templateInfo';

export type ZoomDiagnostics = ReturnType<typeof buildZoomDiagnostics>;
type DiagnosticsInput = Partial<Omit<ZoomAppState, 'config' | 'runningContext'>> & {
  config?: unknown;
  runningContext?: unknown;
  viewport?: SurfaceViewport;
};

export function useZoomDiagnostics(state: ZoomAppState & { viewport?: SurfaceViewport }, theme: ZoomSurfaceTheme,
  layoutMode = 'blank canvas') {
  return useMemo(() => buildZoomDiagnostics(state, theme, layoutMode), [state, theme, layoutMode]);
}

export function buildZoomDiagnostics(state: DiagnosticsInput, theme: ZoomSurfaceTheme, layoutMode = 'blank canvas') {
  const viewSource = state.viewSource ?? 'initial';
  const view = `${state.expanded === false ? 'collapsed' : 'expanded'} (${viewSource})`;
  const reported = ['sdk', 'command', 'preview'].includes(viewSource);
  return {
    sdkState: state.status ?? 'booting',
    sdkConfig: state.sdkConfigStatus === 'timeout' ? 'config timeout' : state.sdkConfigStatus ?? 'idle',
    surface: state.surface ?? 'Zoom Surface',
    runningContext: getRunningContextValue(state),
    zoomAuth: stringField(field(state.config, 'auth'), 'status') ?? 'unknown',
    oauth: ZOOM_OAUTH_ENABLED ? state.apiStatus ?? 'idle' : 'disabled',
    zoomClient: stringField(state.config, 'clientVersion') ?? 'unknown',
    webView: stringField(state.config, 'browserVersion') ?? 'unknown',
    unsupportedApis: unsupportedApisLabel(state.config),
    theme: `${theme.mode} (${theme.source})`,
    sdkPackage: ZOOM_APPS_SDK_PACKAGE_VERSION,
    sdkVersion: ZOOM_APPS_SDK_CONFIG_VERSION,
    template: ZOOM_SURFACE_TEMPLATE_VERSION,
    build: ZOOM_APP_BUILD_ID,
    view,
    sdkView: reported ? view : 'unreported',
    viewFallback: reported ? 'not used' : viewSource === 'viewport' ? view : 'not measured',
    viewport: state.viewport?.width && state.viewport.height ?
      `${state.viewport.width} × ${state.viewport.height} CSS px` : 'not measured',
    layout: layoutMode.slice(0, 80),
    zoomTheme: 'not exposed by SDK',
    lastError: state.viewError ?? state.error,
  };
}

function unsupportedApisLabel(config: unknown): string {
  const unsupportedApis = field(config, 'unsupportedApis');
  if (!Array.isArray(unsupportedApis)) {
    return 'unknown';
  }
  return unsupportedApis.length === 0 ? 'none' : unsupportedApis.join(', ');
}
