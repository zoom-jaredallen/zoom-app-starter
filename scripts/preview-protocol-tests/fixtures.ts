import type { SimulatorSnapshot } from '../../src/zoom/simulator/types';
import type { PreviewMessage } from '../../src/preview/protocol';
import { createPreviewBridge, type PreviewBridgeController } from '../../src/preview/bridge';

export function fixture() {
  const listeners = new Set<() => void>();
  const messages: PreviewMessage[] = [];
  let step = 0;
  let failPost = false;
  let failCommand = false;
  const state: SimulatorSnapshot = {
    scenarioId: 'zcc-inbound-voice-active', version: 1, protocolVersion: 1, simulatorVersion: 1,
    sdkPackageVersion: '0.16.41', sdkConfigVersion: '0.16', runningContext: 'inContactCenter',
    activeEngagementId: null, view: 'expanded', theme: 'system', engagements: {}, trace: [],
    configState: { status: 'unconfigured', capabilities: [], unsupportedApis: [] },
    user: { status: 'authorized', screenName: 'Synthetic Agent', participantId: 'synthetic-agent',
      participantUUID: 'synthetic-agent', role: 'attendee' },
  };
  function changed() { for (const listener of listeners) listener(); }
  const controller: PreviewBridgeController = {
    snapshot: () => structuredClone(state),
    selectScenario(scenario) {
      state.scenarioId = typeof scenario === 'string' ? scenario : scenario.id;
      state.trace = [];
      changed();
    },
    reset() { step = 0; state.user.screenName = 'Synthetic Agent'; changed(); },
    advance() {
      if (failCommand) throw new Error('access_token=private-error-detail');
      state.user.screenName = `Synthetic Step ${++step}`;
      changed();
      return this.snapshot();
    },
    emit(event, payload) {
      queueMicrotask(() => {
        state.trace.push({ sequence: state.trace.length + 1, scenarioId: state.scenarioId,
          scenarioVersion: 1, simulatorVersion: 1, sdkPackageVersion: '0.16.41',
          sdkConfigVersion: '0.16', type: 'event', api: event, payload });
        changed();
      });
    },
    setView(view) { state.view = view; changed(); },
    setTheme(theme) { state.theme = theme; changed(); },
    clearTrace() { state.trace = []; changed(); },
    onChange(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
  const source = { postMessage(message: PreviewMessage, targetOrigin: string) {
    if (failPost) throw new Error('Window is unavailable');
    if (targetOrigin !== 'http://localhost:3000') throw new Error('Unexpected target origin');
    messages.push(structuredClone(message));
  } };
  const bridge = createPreviewBridge({ expectedOrigin: 'http://localhost:3000', expectedSource: source, controller });
  const send = (data: unknown, origin = 'http://localhost:3000', expectedSource: unknown = source) =>
    bridge.handleMessage({ data, origin, source: expectedSource });
  return { messages, source, controller, state, bridge, send, changed,
    failPost: () => { failPost = true; }, failCommand: () => { failCommand = true; } };
}

export async function flush() {
  await new Promise<void>((resolve) => queueMicrotask(resolve));
  await new Promise<void>((resolve) => queueMicrotask(resolve));
}
