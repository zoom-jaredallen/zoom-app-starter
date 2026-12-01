'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { createPreviewBridge } from '../preview/bridge';
import type { ClientZoomConfig } from './config';
import { exchangeAuthorizedCode } from './oauthClient';
import { getPreviewAuthorizationState } from './previewApi';
import { configureZoomSdk, registerZoomSdkRefreshHandlers, ZOOM_APP_CAPABILITIES, type ZoomSdkClient } from './sdkContext';
import type { ConfigResponse } from '@zoom/appssdk';
import { isSdkApiAvailable } from './capabilities';
import { loadZoomSdk } from './sdkLoader';
import type { ZoomSdkSimulatorController } from './simulator/types';
import { createMockState, detectSurface, type ZoomAppState } from './state';
import { setPreviewTheme } from './theme';
import { registerNativeViewHandlers } from './view';
import { ZOOM_OAUTH_ENABLED } from './contractRuntime';

export function useZoomSdkLifecycle(
  config: ClientZoomConfig,
  loaded: boolean,
  setState: Dispatch<SetStateAction<ZoomAppState>>,
) {
  const [sdk, setSdk] = useState<ZoomSdkClient | null>(null);
  const [preview, setPreview] = useState<ZoomSdkSimulatorController | undefined>();

  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    let generation = 0;
    const cleanups: (() => void)[] = [];
    setSdk(null);
    setPreview(undefined);
    if (config.mockMode && !config.previewMode) {
      setState({ ...createMockState(), apiStatus: ZOOM_OAUTH_ENABLED ? 'idle' : 'disabled' });
      return;
    }

    async function initialize() {
      try {
        const params = new URLSearchParams(window.location.search);
        const result = await loadZoomSdk({
          previewMode: config.previewMode,
          scenarioId: config.previewMode ? params.get('scenario') ?? undefined : undefined,
        });
        const { zoomSdk, previewController } = result;
        if (cancelled) { previewController?.dispose(); return; }
        setSdk(zoomSdk);
        setPreview(previewController);
        if (previewController) cleanups.push(() => previewController.dispose());
        let listenersRegistered = false;

        async function configure(): Promise<boolean> {
          if (cancelled) return false;
          const currentGeneration = ++generation;
          setState((current) => ({ ...current, status: 'booting', sdkConfigStatus: 'configuring', error: undefined }));
          try {
            const context = await configureZoomSdk(zoomSdk, { onConfigured: (configured) => {
              if (!previewController && !cancelled && !listenersRegistered) {
                registerListeners(configured);
                cleanups.push(registerNativeViewHandlers(zoomSdk, configured, setState));
              }
            } });
            if (cancelled || currentGeneration !== generation) return false;
            setState((current) => ({
              ...current, status: 'ready', sdkConfigStatus: 'ready', surface: detectSurface(context), ...context,
              expanded: previewController ? previewController.snapshot().view === 'expanded' : current.expanded,
            }));
            return true;
          } catch (error) {
            if (cancelled || currentGeneration !== generation) return false;
            setState((current) => ({ ...current, status: 'error',
              sdkConfigStatus: errorMessage(error).includes('config timeout') ? 'timeout' : 'error',
              error: errorMessage(error) }));
            return false;
          }
        }

        const authorized: Parameters<ZoomSdkClient['onAuthorized']>[0] = (event) => {
          if (cancelled) return;
          if (previewController) {
            setState((current) => ({ ...current, ...getPreviewAuthorizationState(event, previewController) }));
            if (event.result) void configure();
          } else {
            void exchangeAuthorizedCode(event).then((apiStatus) => {
              if (!cancelled && apiStatus !== 'idle') setState((current) => ({ ...current, apiStatus }));
            }).catch(() => {
              if (!cancelled) setState((current) => ({ ...current, apiStatus: 'error' }));
            });
          }
        };
        function registerListeners(configured?: ConfigResponse) {
          listenersRegistered = true;
          if (ZOOM_OAUTH_ENABLED && ZOOM_APP_CAPABILITIES.includes('onAuthorized') && isSdkApiAvailable('onAuthorized', configured)) {
            zoomSdk.onAuthorized(authorized);
            cleanups.push(() => zoomSdk.removeEventListener?.('onAuthorized', authorized));
          }
          cleanups.push(registerZoomSdkRefreshHandlers(zoomSdk, () => { void configure(); }, configured));
        }
        if (previewController) registerListeners();
        if (previewController) {
          let previous = previewController.snapshot();
          cleanups.push(previewController.onChange(() => {
            const snapshot = previewController.snapshot();
            setPreviewTheme(snapshot.theme);
            setState((current) => ({ ...current, expanded: snapshot.view === 'expanded', viewSource: 'preview',
              viewRevision: (current.viewRevision ?? 0) + Number(current.expanded !== (snapshot.view === 'expanded')) }));
            const reset = snapshot.scenarioId !== previous.scenarioId ||
              (snapshot.configState.status === 'unconfigured' && previous.configState.status !== 'unconfigured');
            previous = snapshot;
            if (reset) {
              setState((current) => ({ ...current, apiStatus: ZOOM_OAUTH_ENABLED ? 'idle' : 'disabled', apiProfile: undefined }));
              void configure();
            }
          }));
          setPreviewTheme(previous.theme);
          if (window.parent !== window) {
            const bridge = createPreviewBridge({
              expectedOrigin: window.location.origin, expectedSource: window.parent, controller: previewController,
            });
            const listener = (event: MessageEvent) => bridge.handleMessage(event);
            window.addEventListener('message', listener);
            cleanups.push(() => { window.removeEventListener('message', listener); bridge.dispose(); });
            bridge.ready();
          }
        }
        await configure();
      } catch (error) {
        if (!cancelled) setState((current) => ({
          ...current, status: 'error', sdkConfigStatus: 'error', error: errorMessage(error),
        }));
      }
    }
    void initialize();
    return () => {
      cancelled = true;
      generation++;
      for (const cleanup of cleanups.reverse()) cleanup();
      if (config.previewMode) setPreviewTheme(null);
    };
  }, [loaded, config.mockMode, config.previewMode, setState]);
  return { sdk, preview };
}

function errorMessage(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).slice(0, 180);
}
