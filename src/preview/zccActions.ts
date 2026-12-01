import { BUILT_IN_ZOOM_SCENARIOS } from '../zoom/simulator/scenarios';
import type { PreviewRequest } from './previewClient';
import { getPreviewEventAvailability, type PreviewActionContext, type PreviewAvailability } from './previewActions';
import { PreviewCommandSchema } from './protocol';

export type ZccPreviewAction = { kind: 'selectEngagement'; engagementId: string } |
  { kind: 'status'; engagementId: string; state: 'active' | 'inactive' | 'wrap-up' | 'end' } |
  { kind: 'variable'; engagementId: string; variableId: string; value: unknown };

const requirements = {
  selectEngagement: { api: 'getEngagementContext', event: 'onEngagementContextChange' },
  status: { api: 'getEngagementStatus', event: 'onEngagementStatusChange' },
  variable: { api: 'getEngagementVariableValue', event: 'onEngagementVariableValueChange' },
} as const;

export function getZccActionAvailability(context: PreviewActionContext, action: ZccPreviewAction): PreviewAvailability {
  const { api, event } = requirements[action.kind];
  const availability = getPreviewEventAvailability(context, event);
  if (!availability.enabled) return availability;
  const snapshot = context.snapshot!;
  if (snapshot.runningContext !== 'inContactCenter') {
    return { enabled: false, reason: 'Contact Center context is required' };
  }
  const catalog = BUILT_IN_ZOOM_SCENARIOS[snapshot.scenarioId];
  if (!catalog.supportedApis.includes(api) || catalog.unsupportedApis.includes(api) ||
    snapshot.configState.unsupportedApis.includes(api)) {
    return { enabled: false, reason: `${api} is unsupported` };
  }
  if (!snapshot.configState.capabilities.includes(api)) {
    return { enabled: false, reason: `${api} capability was not requested` };
  }
  if (!Object.hasOwn(snapshot.engagements, action.engagementId)) {
    return { enabled: false, reason: 'Engagement is unknown' };
  }
  const engagement = snapshot.engagements[action.engagementId];
  if (engagement.status.state === 'end') return { enabled: false, reason: 'Engagement has ended; reset to restart' };
  if (action.kind !== 'selectEngagement' && snapshot.activeEngagementId !== action.engagementId) {
    return { enabled: false, reason: 'Engagement is no longer active' };
  }
  if (action.kind === 'variable' && !engagement.variables.some((variable) => variable.id === action.variableId)) {
    return { enabled: false, reason: 'Variable is unknown' };
  }
  return { enabled: true };
}

export function buildZccPreviewCommand(context: PreviewActionContext, action: ZccPreviewAction,
  timestamp: number): PreviewRequest {
  const availability = getZccActionAvailability(context, action);
  if (!availability.enabled) throw new Error(availability.reason);
  const engagement = context.snapshot!.engagements[action.engagementId];
  const payload = action.kind === 'selectEngagement'
    ? { event: 'onEngagementContextChange', payload: { timestamp, engagementContext: engagement.context } }
    : action.kind === 'status'
      ? { event: 'onEngagementStatusChange', payload: { timestamp,
        engagementStatus: { ...engagement.status, state: action.state } } }
      : { event: 'onEngagementVariableValueChange', payload: { timestamp,
        variables: [{ id: action.variableId, value: action.value }] } };
  const guard = action.kind === 'selectEngagement' ? {} : { expectedEngagementId: action.engagementId };
  // The command schema bounds data/depth before parsing the existing SDK event schema.
  const command = PreviewCommandSchema.parse({ version: 1, requestId: 'zcc-action',
    type: 'event.emit', ...guard, payload });
  if (command.type !== 'event.emit') throw new Error('Invalid Contact Center command');
  return { type: command.type, ...guard, payload: command.payload };
}
