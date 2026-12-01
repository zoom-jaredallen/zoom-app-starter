import type { ConfigResponse } from '@zoom/appssdk';
import type { Dispatch, SetStateAction } from 'react';
import type { ZoomSdkClient } from './sdkContext';
import type { ZoomAppState } from './state';
import { isSdkApiAvailable } from './capabilities';

export const EXPANDED_VIEWPORT_MIN_WIDTH = 600;

export function registerNativeViewHandlers(sdk: ZoomSdkClient, config: ConfigResponse,
  setState: Dispatch<SetStateAction<ZoomAppState>>, host: Window = window) {
  let disposed = false;
  let lastTimestamp = -1;
  const resize = () => {
    if (disposed || !Number.isFinite(host.innerWidth) || host.innerWidth <= 0) return;
    setState((current) => {
      if (current.viewSource === 'sdk' || current.viewSource === 'command') return current;
      const expanded = host.innerWidth >= EXPANDED_VIEWPORT_MIN_WIDTH;
      if (current.expanded === expanded && current.viewSource === 'viewport') return current;
      return { ...current, expanded, viewSource: 'viewport' };
    });
  };
  const expanded = (event: unknown) => {
    if (disposed || !event || typeof event !== 'object' || !('action' in event) || !('timestamp' in event)) return;
    if (typeof event.action !== 'string' || !['expand', 'collapse'].includes(event.action) || typeof event.timestamp !== 'number' ||
      !Number.isFinite(event.timestamp) || event.timestamp < 0 || event.timestamp < lastTimestamp) return;
    lastTimestamp = event.timestamp;
    setState((current) => ({ ...current, expanded: event.action === 'expand', viewSource: 'sdk',
      viewRevision: (current.viewRevision ?? 0) + 1, viewError: undefined }));
  };
  let registered = false;
  if (isSdkApiAvailable('onExpandApp', config) && sdk.onExpandApp) {
    try { sdk.onExpandApp(expanded); registered = true; } catch { /* Viewport is the explicit fallback. */ }
  }
  host.addEventListener('resize', resize);
  resize();
  return () => {
    disposed = true;
    host.removeEventListener('resize', resize);
    if (registered) sdk.removeEventListener?.('onExpandApp', expanded);
  };
}

export async function waitForViewAcknowledgement(read: () => Promise<unknown>, timeoutMs = 2000) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([read(), new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('View acknowledgement timed out')), timeoutMs);
    })]);
  } finally { clearTimeout(timer); }
}
