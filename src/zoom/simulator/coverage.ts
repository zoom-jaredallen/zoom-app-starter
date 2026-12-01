import type { Apis } from '@zoom/appssdk';

export const SIMULATOR_METHODS = [
  'config', 'getSupportedJsApis', 'getRunningContext', 'getUserContext', 'getAppContext',
  'getEngagementContext', 'getEngagementStatus', 'getAppVariableList',
  'getEngagementVariableValue', 'expandApp', 'authorize',
] as const;
export const SIMULATOR_EVENTS = [
  'onAuthorized', 'onMyUserContextChange', 'onRunningContextChange',
  'onEngagementContextChange', 'onEngagementStatusChange', 'onEngagementVariableValueChange',
] as const satisfies readonly Apis[];
export const SIMULATOR_UNSUPPORTED_METHODS = [
  'appPopout', 'getPhoneContext', 'makePhoneCall', 'getMeetingContext', 'promptAuthorize',
  'openUrl', 'getEngagementSecurableStatus', 'startMediaRedirection',
] as const satisfies readonly Apis[];
export const SIMULATOR_UNSUPPORTED_EVENTS = [
  'onAppPopout', 'onExpandApp', 'onPhoneContext', 'onPhoneCalleeAnswered', 'onPhoneCallerEnded',
  'onPhoneCalleeRejected', 'onPhoneCallerMeetingInviting',
] as const satisfies readonly Apis[];
export const SIMULATOR_UNSUPPORTED_APIS = [
  ...SIMULATOR_UNSUPPORTED_METHODS, ...SIMULATOR_UNSUPPORTED_EVENTS,
] as const;
export const SIMULATOR_SUPPORTED_APIS = [
  ...SIMULATOR_METHODS.filter((api) => api !== 'config'), ...SIMULATOR_EVENTS,
] satisfies Apis[];
export const SIMULATOR_API_COVERAGE: Readonly<Record<string, 'method' | 'event' | 'unsupported'>> = {
  ...Object.fromEntries(SIMULATOR_METHODS.map((api) => [api, 'method' as const])),
  ...Object.fromEntries(SIMULATOR_EVENTS.map((api) => [api, 'event' as const])),
  ...Object.fromEntries(SIMULATOR_UNSUPPORTED_APIS.map((api) => [api, 'unsupported' as const])),
};
