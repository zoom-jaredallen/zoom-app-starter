import type { ZoomAppState } from './state';
import type { ZoomSdkSimulatorController } from './simulator/types';
import type { OnAuthorizedEvent } from '@zoom/appssdk';

export function getPreviewAuthorizationState(
  event: OnAuthorizedEvent, preview: ZoomSdkSimulatorController,
): Partial<ZoomAppState> {
  return event.result ? getPreviewApiState(preview) : { apiStatus: 'unauthorized', apiProfile: undefined };
}

export function getPreviewApiState(preview: ZoomSdkSimulatorController): Partial<ZoomAppState> {
  const user = preview.snapshot().user;
  return user.status === 'authorized'
    ? { apiStatus: 'connected', apiProfile: { mode: 'simulated', displayName: user.screenName } }
    : { apiStatus: 'unauthorized', apiProfile: undefined };
}
