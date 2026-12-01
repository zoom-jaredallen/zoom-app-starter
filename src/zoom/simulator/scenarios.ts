import { ZOOM_APPS_SDK_CONFIG_VERSION } from '../sdkContext';
import { SIMULATOR_SUPPORTED_APIS } from './coverage';
import { ZoomPreviewScenarioSchema } from './schema';
import type { ZoomPreviewScenario } from './types';

function engagement(id: string, channel: 'voice' | 'messaging' = 'voice') {
  return {
    context: { engagementId: id, startTime: 0, acceptTime: 1,
      queueId: 'synthetic-queue', queueName: 'Synthetic Support' },
    status: { engagementId: id, state: 'active' as const, channel,
      source: channel === 'messaging' ? 'messaging_webChat' as const : '' as const,
      isConference: 'false', assignedAgentId: 'synthetic-agent', assignedAgentName: 'Synthetic Agent',
      consumers: [{ consumerId: `synthetic-consumer-${id}`, consumerDisplayName: 'Synthetic Customer',
        consumerEmail: 'customer@example.invalid' }] },
    variables: [{ id: 'synthetic-tier', name: 'Customer tier', value: 'silver' }],
  };
}
function base(id: string, name: string): ZoomPreviewScenario {
  return {
    id, name, version: 1, protocolVersion: 1, sdkConfigVersion: ZOOM_APPS_SDK_CONFIG_VERSION,
    sdkPackageVersion: '0.16.41', product: 'ZOOM_CONTACT_CENTER', runningContext: 'inContactCenter',
    view: 'expanded', theme: 'system', clientVersion: '7.1.5-preview', browserVersion: 'preview/1',
    supportedApis: [...SIMULATOR_SUPPORTED_APIS], unsupportedApis: [],
    user: { status: 'authorized', screenName: 'Synthetic Agent', participantId: 'synthetic-participant',
      participantUUID: 'synthetic-participant-uuid', role: 'attendee' },
    appContext: { context: 'synthetic-signed-app-context' },
    appVariables: [{ id: 'synthetic-tier', name: 'Customer tier', type: 'globalCustom',
      dataType: 'string', defaultValue: 'silver' }],
    engagements: { 'engagement-a': engagement('engagement-a') }, activeEngagementId: 'engagement-a',
    transitions: [], methodBehaviors: {},
  };
}
const voice = base('zcc-inbound-voice-active', 'Inbound voice active');
const wrap = base('zcc-wrap-up', 'Disconnect, wrap up, end');
wrap.transitions = (['inactive', 'wrap-up', 'end'] as const).map((state, index) => ({
  label: state === 'inactive' ? 'Disconnected' : state,
  events: [{ event: 'onEngagementStatusChange', payload: { timestamp: index + 1,
    engagementStatus: { ...wrap.engagements['engagement-a'].status, state,
      ...(state === 'end' ? { endTime: 3 } : {}) } } }],
}));
const switching = base('zcc-switch-engagement', 'Switch engagement with delayed reads');
switching.engagements['engagement-b'] = engagement('engagement-b');
switching.methodBehaviors.getEngagementStatus = { kind: 'latency', latencyMs: 25 };
switching.transitions = [{ label: 'Switch to B', events: [{ event: 'onEngagementContextChange',
  payload: { timestamp: 1, engagementContext: switching.engagements['engagement-b'].context } }] }];
const messaging = base('zcc-messaging-multiple', 'Multiple messaging engagements');
messaging.engagements = { 'engagement-a': engagement('engagement-a', 'messaging'),
  'engagement-b': engagement('engagement-b', 'messaging') };
messaging.transitions = [{ label: 'Switch to B', events: [{ event: 'onEngagementContextChange',
  payload: { timestamp: 1, engagementContext: messaging.engagements['engagement-b'].context } }] }];
const variables = base('zcc-variable-change', 'App and engagement variable changes');
variables.transitions = [{ label: 'Upgrade customer tier', engagementId: 'engagement-a',
  appVariables: [{ ...variables.appVariables[0], defaultValue: 'gold' }],
  events: [{ event: 'onEngagementVariableValueChange', payload: { timestamp: 1,
    variables: [{ id: 'synthetic-tier', name: 'Customer tier', value: 'gold' }] } }] }];
const unauthorized = base('zcc-unauthorized', 'Agent without API authorization');
unauthorized.user.status = 'authenticated';
const unsupported = base('zcc-unsupported-api', 'Engagement variables unavailable');
unsupported.supportedApis = unsupported.supportedApis.filter((api) => api !== 'getEngagementVariableValue');
unsupported.unsupportedApis = ['getEngagementVariableValue'];
const timeout = base('zcc-config-timeout', 'Configuration never settles');
timeout.methodBehaviors.config = { kind: 'timeout' };
const sdkError = base('zcc-sdk-error', 'Context read rejected');
sdkError.methodBehaviors.getEngagementContext = { kind: 'reject', message: 'Synthetic context error' };

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
const fixtures = [voice, wrap, switching, messaging, variables, unauthorized, unsupported, timeout, sdkError];
if (new Set(fixtures.map((fixture) => fixture.id)).size !== fixtures.length) {
  throw new Error('Duplicate Zoom preview scenario ID');
}
export const BUILT_IN_ZOOM_SCENARIOS: Readonly<Record<string, ZoomPreviewScenario>> = deepFreeze(
  Object.fromEntries(fixtures.map((fixture) => [fixture.id, ZoomPreviewScenarioSchema.parse(fixture)])),
);
export function getZoomPreviewScenario(id: string): ZoomPreviewScenario {
  if (!Object.hasOwn(BUILT_IN_ZOOM_SCENARIOS, id)) throw new Error(`Unknown Zoom preview scenario: ${id}`);
  return ZoomPreviewScenarioSchema.parse(structuredClone(BUILT_IN_ZOOM_SCENARIOS[id]));
}
