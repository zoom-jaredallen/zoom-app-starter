import { SimulatorRuntime } from './runtime';
import { createSdkMethods } from './sdkMethods';
import { createEventController } from './eventController';
import { getZoomPreviewScenario } from './scenarios';
import { ThemeSchema, ViewSchema } from './dataSchemas';
import { SimulatorError } from './errors';
import type { ZoomPreviewScenario, ZoomSdkSimulatorController, ZoomSimulatorSdk, SimulatorTraceEntry } from './types';

export function createZoomSdkSimulator(input: {
  scenario: ZoomPreviewScenario; onTrace?: (entry: SimulatorTraceEntry) => void;
}): ZoomSdkSimulatorController {
  const runtime = new SimulatorRuntime(input.scenario, input.onTrace);
  const events = createEventController(runtime);
  const unsupported = (api: string, args?: unknown): Promise<never> => runtime.call(api, args, () => {
    throw new SimulatorError('SIMULATOR_UNSUPPORTED_API', api);
  });
  const sdk: ZoomSimulatorSdk = {
    ...createSdkMethods(runtime, events.emit),
    onAuthorized: (handler) => events.register('onAuthorized', handler),
    onMyUserContextChange: (handler) => events.register('onMyUserContextChange', handler),
    onRunningContextChange: (handler) => events.register('onRunningContextChange', handler),
    onEngagementContextChange: (handler) => events.register('onEngagementContextChange', handler),
    onEngagementStatusChange: (handler) => events.register('onEngagementStatusChange', handler),
    onEngagementVariableValueChange: (handler) => events.register('onEngagementVariableValueChange', handler),
    addEventListener: events.register, removeEventListener: events.remove,
    on: events.register, off: events.remove,
    appPopout: (options) => unsupported('appPopout', options),
    getPhoneContext: () => unsupported('getPhoneContext'),
    makePhoneCall: (options) => unsupported('makePhoneCall', options),
    getMeetingContext: () => unsupported('getMeetingContext'),
    promptAuthorize: () => unsupported('promptAuthorize'),
    openUrl: (options) => unsupported('openUrl', options),
    getEngagementSecurableStatus: (options) => unsupported('getEngagementSecurableStatus', options),
    startMediaRedirection: (options) => unsupported('startMediaRedirection', options),
    onAppPopout: () => runtime.fail('onAppPopout', 'SIMULATOR_UNSUPPORTED_API'),
    onExpandApp: () => runtime.fail('onExpandApp', 'SIMULATOR_UNSUPPORTED_API'),
    onPhoneContext: () => runtime.fail('onPhoneContext', 'SIMULATOR_UNSUPPORTED_API'),
    onPhoneCalleeAnswered: () => runtime.fail('onPhoneCalleeAnswered', 'SIMULATOR_UNSUPPORTED_API'),
    onPhoneCallerEnded: () => runtime.fail('onPhoneCallerEnded', 'SIMULATOR_UNSUPPORTED_API'),
    onPhoneCalleeRejected: () => runtime.fail('onPhoneCalleeRejected', 'SIMULATOR_UNSUPPORTED_API'),
    onPhoneCallerMeetingInviting: () => runtime.fail('onPhoneCallerMeetingInviting', 'SIMULATOR_UNSUPPORTED_API'),
  };
  return {
    sdk,
    selectScenario: (scenario) => runtime.restart(typeof scenario === 'string' ? getZoomPreviewScenario(scenario) : scenario),
    reset: () => runtime.restart(),
    advance: () => {
      runtime.checkAlive('advance');
      const transition = runtime.state.transitions[runtime.transition];
      if (!transition) return runtime.snapshot();
      if (transition.appVariables) runtime.state.appVariables = structuredClone(transition.appVariables);
      for (const event of transition.events) events.emit(event.event, event.payload, transition.engagementId);
      runtime.transition++;
      runtime.changed();
      return runtime.snapshot();
    },
    emit: events.emit,
    setView: (view) => {
      runtime.checkAlive('setView');
      const parsed = ViewSchema.safeParse(view);
      if (!parsed.success) return runtime.fail('setView', 'SIMULATOR_INVALID_INPUT');
      runtime.state.view = parsed.data;
      runtime.changed();
    },
    setTheme: (theme) => {
      runtime.checkAlive('setTheme');
      const parsed = ThemeSchema.safeParse(theme);
      if (!parsed.success) return runtime.fail('setTheme', 'SIMULATOR_INVALID_INPUT');
      runtime.state.theme = parsed.data;
      runtime.changed();
    },
    snapshot: () => runtime.snapshot(),
    clearTrace: () => { runtime.checkAlive('clearTrace'); runtime.trace.clear(); runtime.changed(); },
    onChange: (listener) => runtime.onChange(listener),
    dispose: () => runtime.dispose(),
  };
}

export type { ZoomPreviewScenario, ZoomSdkSimulatorController, ZoomSimulatorSdk,
  SimulatorSnapshot, SimulatorTraceEntry } from './types';
