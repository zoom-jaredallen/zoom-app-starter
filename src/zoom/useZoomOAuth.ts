'use client';

import { useMemo } from 'react';
import type { ZoomAppState } from './state';

type ZoomOAuthActions = {
  authorizeApi?: () => Promise<void>;
  loadApiProfile?: () => Promise<void>;
  probeApiSession?: () => Promise<void>;
};

export function useZoomOAuth(state: Pick<ZoomAppState, 'apiStatus' | 'apiProfile'>, actions: ZoomOAuthActions = {}) {
  return useMemo(() => ({
    status: state.apiStatus ?? 'idle',
    label: getZoomOAuthLabel(state),
    profile: state.apiProfile,
    ...actions,
  }), [actions, state]);
}

export function getZoomOAuthLabel(state: Pick<ZoomAppState, 'apiStatus'>): string {
  return state.apiStatus ?? 'idle';
}
