'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { probeZoomApiSession } from './apiProbe';
import { getClientZoomConfig, loadClientZoomConfig } from './config';
import { createPkceChallenge } from './pkce';
import { getPreviewApiState } from './previewApi';
import { type ZoomAppState } from './state';
import { useZoomSurfaceTheme } from './theme';
import { useZoomSdkLifecycle } from './useZoomSdkLifecycle';
import { isSdkApiAvailable } from './capabilities';
import { waitForViewAcknowledgement } from './view';
import { ZOOM_OAUTH_ENABLED } from './contractRuntime';
import { useSurfaceViewport } from './viewport';

export function useZoomApp() {
  const fallbackZoomConfig = useMemo(() => getClientZoomConfig(), []);
  const [zoomConfig, setZoomConfig] = useState(fallbackZoomConfig);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [state, setState] = useState<ZoomAppState>({
    status: 'booting',
    sdkConfigStatus: 'idle',
    expanded: true,
    surface: 'Zoom Surface',
    apiStatus: ZOOM_OAUTH_ENABLED ? 'idle' : 'disabled',
  });
  const theme = useZoomSurfaceTheme();
  const viewport = useSurfaceViewport();
  const { sdk, preview } = useZoomSdkLifecycle(zoomConfig, configLoaded, setState);
  const latestState = useRef(state);
  useLayoutEffect(() => { latestState.current = state; }, [state]);
  const viewRequest = useRef({ pending: false, epoch: 0 });
  useEffect(() => {
    const request = viewRequest.current;
    return () => { request.epoch++; request.pending = false; };
  }, [sdk]);

  useEffect(() => {
    let cancelled = false;

    async function loadConfig() {
      const runtimeConfig = await loadClientZoomConfig();
      if (!cancelled) {
        setZoomConfig(runtimeConfig);
        setConfigLoaded(true);
      }
    }

    void loadConfig();

    return () => {
      cancelled = true;
    };
  }, []);

  const toggleExpanded = useCallback(async (intent?: 'expand' | 'collapse') => {
    const request = viewRequest.current;
    if (request.pending) return false;
    const start = latestState.current;
    if (!sdk || start.sdkConfigStatus !== 'ready' || !isSdkApiAvailable('expandApp', start.config, start.supportedApis)) {
      setState((current) => ({ ...current, viewError: 'Zoom view changes are not available.' }));
      return false;
    }
    const action = intent ?? (start.expanded ? 'collapse' : 'expand');
    const revision = start.viewRevision ?? 0;
    const epoch = request.epoch;
    request.pending = true;
    setState((current) => ({ ...current, viewPending: true, viewError: undefined }));
    try {
      await waitForViewAcknowledgement(() => sdk.expandApp({ action }));
      if (request.epoch !== epoch) return false;
      if ((latestState.current.viewRevision ?? 0) !== revision) return latestState.current.expanded === (action === 'expand');
      setState((current) => (current.viewRevision ?? 0) !== revision ? current : {
        ...current, expanded: action === 'expand', viewSource: 'command', viewRevision: revision + 1,
      });
      return true;
    } catch {
      if (request.epoch === epoch) setState((current) => (current.viewRevision ?? 0) !== revision ? current :
        { ...current, viewError: 'Zoom could not change the app view.' });
      return false;
    } finally {
      if (request.epoch === epoch) {
        request.pending = false;
        setState((current) => ({ ...current, viewPending: false }));
      }
    }
  }, [sdk]);

  const authorizeApi = useCallback(async () => {
    if (!ZOOM_OAUTH_ENABLED) { setState((current) => ({ ...current, apiStatus: 'disabled' })); return; }
    if (preview && sdk) {
      setState((current) => ({ ...current, apiStatus: 'authorizing' }));
      await sdk.authorize({ codeChallenge: 'synthetic-preview-challenge', state: 'synthetic-preview-state' });
      return;
    }
    if (zoomConfig.previewMode) return;
    if (!sdk) {
      if (zoomConfig.mockMode) {
        setState((current) => ({
          ...current,
          apiStatus: 'connected',
          apiProfile: { mode: 'mock', email: 'prototype@example.com' },
        }));
        return;
      }
      setState((current) => ({
        ...current,
        apiStatus: 'error',
        error: 'Zoom SDK is not ready for authorization.',
      }));
      return;
    }
    const { challenge, state: oauthState } = await createPkceChallenge();
    setState((current) => ({ ...current, apiStatus: 'authorizing' }));
    await sdk.authorize({ codeChallenge: challenge, state: oauthState });
  }, [sdk, preview, zoomConfig.mockMode, zoomConfig.previewMode]);

  const loadApiProfile = useCallback(async () => {
    if (!ZOOM_OAUTH_ENABLED) { setState((current) => ({ ...current, apiStatus: 'disabled' })); return; }
    if (zoomConfig.previewMode) {
      if (preview) setState((current) => ({ ...current, ...getPreviewApiState(preview) }));
      return;
    }
    if (zoomConfig.mockMode) {
      setState((current) => ({
        ...current,
        apiStatus: 'connected',
        apiProfile: { email: 'prototype@example.com', displayName: 'Prototype User' },
      }));
      return;
    }

    const response = await fetch('/api/zoom/me');
    if (response.status === 401) {
      await authorizeApi();
      return;
    }
    if (!response.ok) {
      setState((current) => ({ ...current, apiStatus: 'error' }));
      return;
    }
    const profile = await response.json();
    setState((current) => ({ ...current, apiStatus: 'connected', apiProfile: profile }));
  }, [authorizeApi, preview, zoomConfig.mockMode, zoomConfig.previewMode]);

  const probeApiSession = useCallback(async () => {
    if (!ZOOM_OAUTH_ENABLED) { setState((current) => ({ ...current, apiStatus: 'disabled' })); return; }
    if (zoomConfig.previewMode) {
      if (preview) setState((current) => ({ ...current, ...getPreviewApiState(preview) }));
      return;
    }
    if (zoomConfig.mockMode) {
      setState((current) => ({
        ...current,
        apiStatus: 'connected',
        apiProfile: { email: 'prototype@example.com', displayName: 'Prototype User' },
      }));
      return;
    }

    setState((current) => ({ ...current, apiStatus: 'checking', error: undefined }));
    const result = await probeZoomApiSession();
    setState((current) => ({ ...current, ...result }));
  }, [preview, zoomConfig.mockMode, zoomConfig.previewMode]);

  return {
    ...state,
    theme,
    viewport,
    configLoaded,
    zoomConfig,
    toggleExpanded,
    authorizeApi,
    loadApiProfile,
    probeApiSession,
  };
}
