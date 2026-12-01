import type { ZoomSurfaceContext } from './sdkContext';
import {stringField} from './object';
import {getSurfaceIdentity} from './surfaceIdentity';

export type ZoomAppState = {
  status: 'booting' | 'ready' | 'mock' | 'error';
  sdkConfigStatus: 'idle' | 'configuring' | 'ready' | 'timeout' | 'error';
  expanded: boolean;
  viewSource?: 'viewport' | 'sdk' | 'command' | 'preview';
  viewRevision?: number;
  viewPending?: boolean;
  viewError?: string;
  surface: 'Contact Center' | 'Phone' | 'Meeting' | 'Zoom Surface';
  apiProfile?: unknown;
  apiStatus?: 'idle' | 'checking' | 'authorizing' | 'connected' | 'unauthorized' | 'error' | 'disabled';
  error?: string;
} & Partial<ZoomSurfaceContext>;

export function createMockState(): ZoomAppState {
  return {
    status: 'mock',
    sdkConfigStatus: 'ready',
    expanded: true,
    surface: 'Contact Center',
    user: {
      status: 'authorized',
      screenName: 'Prototype User',
      participantId: 'mock-participant',
      participantUUID: 'mock-participant-uuid',
      role: 'host',
    },
    meeting: {
      meetingTopic: 'Prototype Design Review',
      meetingID: '000 000 0000',
    },
    engagement: {
      engagementId: 'mock-engagement',
      channel: 'voice',
    },
    engagementStatus: {
      status: 'active',
    },
  };
}

export function detectSurface(context: Partial<ZoomSurfaceContext>): ZoomAppState['surface'] {
  const running = stringField(context.runningContext, 'context') ??
    stringField(context.runningContext, 'runningContext') ?? stringField(context.config, 'runningContext');
  if (running) return getSurfaceIdentity(running)?.surface ?? 'Zoom Surface';
  if (context.engagement || context.engagementStatus || context.appVariables) {
    return 'Contact Center';
  }
  if (context.phone) return 'Phone';
  if (context.meeting) return 'Meeting';
  return 'Zoom Surface';
}
