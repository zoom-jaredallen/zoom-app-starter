import assert from 'node:assert/strict';
import test from 'node:test';
import { getPreviewEventAvailability, type PreviewActionContext } from '../src/preview/previewActions';
import { buildZccPreviewCommand, getZccActionAvailability, type ZccPreviewAction } from '../src/preview/zccActions';
import { PreviewCommandSchema, SimulatorSnapshotSchema } from '../src/preview/protocol';
import { dispatchPreviewCommand } from '../src/preview/protocolDispatch';
import { createPreviewBridge } from '../src/preview/bridge';
import type { PreviewMessage } from '../src/preview/protocol';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';
import { readyPreviewContext } from './helpers/previewStateFixture';

const variable: ZccPreviewAction = {
  kind: 'variable', engagementId: 'engagement-a', variableId: 'synthetic-tier', value: 'gold',
};
const status: ZccPreviewAction = { kind: 'status', engagementId: 'engagement-a', state: 'wrap-up' };
const selection: ZccPreviewAction = { kind: 'selectEngagement', engagementId: 'engagement-b' };
const envelope = (command: object) => ({ version: 1, requestId: 'test-action', ...command });

test('builds the exact guarded value-only SDK event from a ready catalog snapshot', async () => {
  const context = await readyPreviewContext('zcc-variable-change');
  const before = structuredClone(context);
  const command = buildZccPreviewCommand(context, variable, 1);
  assert.equal(command.type, 'event.emit');
  assert.equal('expectedEngagementId' in command && command.expectedEngagementId, 'engagement-a');
  assert.deepEqual(command.payload, { event: 'onEngagementVariableValueChange',
    payload: { timestamp: 1, variables: [{ id: 'synthetic-tier', value: 'gold' }] } });
  assert.deepEqual(context, before);
});

test('builds status from existing SDK status and selection from known context', async () => {
  const context = await readyPreviewContext('zcc-switch-engagement');
  const command = buildZccPreviewCommand(context, status, 2);
  assert.deepEqual(command, { type: 'event.emit', expectedEngagementId: 'engagement-a',
    payload: { event: 'onEngagementStatusChange', payload: { timestamp: 2,
      engagementStatus: { ...context.snapshot!.engagements['engagement-a'].status, state: 'wrap-up' } } } });
  assert.deepEqual(buildZccPreviewCommand(context, selection, 3), { type: 'event.emit',
    payload: { event: 'onEngagementContextChange', payload: { timestamp: 3,
      engagementContext: context.snapshot!.engagements['engagement-b'].context } } });
});

test('unavailable bridge, config, busy, context, IDs and capabilities reject without mutation', async () => {
  const ready = await readyPreviewContext('zcc-switch-engagement');
  const contexts: PreviewActionContext[] = [
    { ...ready, snapshot: null }, { ...ready, connected: false }, { ...ready, busy: true },
  ];
  for (const configStatus of ['unconfigured', 'configuring', 'error'] as const) {
    const context = structuredClone(ready);
    context.snapshot!.configState.status = configStatus;
    contexts.push(context);
  }
  for (const change of [
    (c: PreviewActionContext) => { c.snapshot!.runningContext = 'inPhone'; },
    (c: PreviewActionContext) => { c.snapshot!.activeEngagementId = 'engagement-b'; },
    (c: PreviewActionContext) => { c.snapshot!.activeEngagementId = null; },
    (c: PreviewActionContext) => { c.snapshot!.configState.capabilities = []; },
    (c: PreviewActionContext) => { c.snapshot!.configState.unsupportedApis = ['onEngagementVariableValueChange']; },
    (c: PreviewActionContext) => { c.snapshot!.scenarioId = 'unknown-catalog'; },
  ]) {
    const context = structuredClone(ready); change(context); contexts.push(context);
  }
  for (const context of contexts) {
    const before = structuredClone(context);
    const availability = getZccActionAvailability(context, variable);
    assert.equal(availability.enabled, false);
    assert.ok(!availability.enabled && availability.reason);
    assert.throws(() => buildZccPreviewCommand(context, variable, 1));
    assert.deepEqual(context, before);
  }
  for (const action of [{ ...variable, engagementId: 'unknown' },
    { ...variable, engagementId: 'constructor' }, { ...variable, variableId: 'unknown' },
    { ...selection, engagementId: 'unknown' }]) {
    assert.equal(getZccActionAvailability(ready, action).enabled, false);
    assert.throws(() => buildZccPreviewCommand(ready, action, 1));
  }
  assert.deepEqual(ready.snapshot!.engagements['engagement-a'].variables,
    [{ id: 'synthetic-tier', name: 'Customer tier', value: 'silver' }]);
});

test('generic events require readiness and configured catalog event support', async () => {
  const ready = await readyPreviewContext();
  assert.deepEqual(getPreviewEventAvailability(ready, 'onRunningContextChange'), { enabled: true });
  for (const context of [{ ...ready, connected: false }, { ...ready, busy: true }, { ...ready, snapshot: null }]) {
    assert.equal(getPreviewEventAvailability(context, 'onRunningContextChange').enabled, false);
  }
  for (const field of ['capabilities', 'unsupportedApis'] as const) {
    const context = structuredClone(ready);
    context.snapshot!.configState[field] = field === 'capabilities' ? [] : ['onRunningContextChange'];
    assert.equal(getPreviewEventAvailability(context, 'onRunningContextChange').enabled, false);
  }
  for (const state of ['unconfigured', 'configuring', 'error'] as const) {
    const context = structuredClone(ready); context.snapshot!.configState.status = state;
    assert.equal(getPreviewEventAvailability(context, 'onRunningContextChange').enabled, false);
  }
  ready.snapshot!.scenarioId = 'unknown-catalog';
  assert.equal(getPreviewEventAvailability(ready, 'onRunningContextChange').enabled, false);
});

test('each ZCC action requires its read API as well as its matching event', async () => {
  for (const [action, api, event] of [
    [selection, 'getEngagementContext', 'onEngagementContextChange'],
    [status, 'getEngagementStatus', 'onEngagementStatusChange'],
    [variable, 'getEngagementVariableValue', 'onEngagementVariableValueChange'],
  ] as const) {
    const ready = await readyPreviewContext('zcc-switch-engagement');
    assert.equal(getZccActionAvailability(ready, action).enabled, true);
    for (const missing of [api, event]) {
      const context = structuredClone(ready);
      context.snapshot!.configState.capabilities = context.snapshot!.configState.capabilities.filter((v) => v !== missing);
      assert.equal(getZccActionAvailability(context, action).enabled, false);
      context.snapshot!.configState.capabilities = ready.snapshot!.configState.capabilities;
      context.snapshot!.configState.unsupportedApis = [missing];
      assert.equal(getZccActionAvailability(context, action).enabled, false);
    }
  }
  const unsupported = await readyPreviewContext('zcc-unsupported-api');
  assert.equal(getZccActionAvailability(unsupported, variable).enabled, false);
  // Even a stale config claiming support cannot override catalog support.
  unsupported.snapshot!.configState.capabilities.push('getEngagementVariableValue');
  unsupported.snapshot!.configState.unsupportedApis = [];
  assert.equal(getZccActionAvailability(unsupported, variable).enabled, false);
});

test('invalid JSON values and invalid event timestamps reject without snapshot mutation', async () => {
  const context = await readyPreviewContext('zcc-variable-change');
  const before = structuredClone(context);
  const circular: Record<string, unknown> = {}; circular.self = circular;
  for (const value of [undefined, NaN, Infinity, 1n, () => {}, circular, { nested: undefined }, 'x'.repeat(16_384)]) {
    assert.throws(() => buildZccPreviewCommand(context, { ...variable, value }, 1));
  }
  for (const timestamp of [-1, NaN, Infinity]) assert.throws(() => buildZccPreviewCommand(context, status, timestamp));
  assert.deepEqual(context, before);
});

test('guarded stale commands cannot mutate B or record an SDK event; legacy commands still work', async (t) => {
  const scenario = getZoomPreviewScenario('zcc-switch-engagement');
  const controller = createZoomSdkSimulator({ scenario });
  t.after(() => controller.dispose());
  await controller.sdk.config({ version: scenario.sdkConfigVersion, capabilities: scenario.supportedApis });
  const context = { snapshot: SimulatorSnapshotSchema.parse(controller.snapshot()), connected: true, busy: false };
  const commands = [variable, status].map((action) => PreviewCommandSchema.parse(envelope(buildZccPreviewCommand(context, action, 1))));
  controller.advance();
  const before = controller.snapshot();
  for (const command of commands) assert.throws(() => dispatchPreviewCommand(controller, command));
  assert.deepEqual(controller.snapshot(), before);
  const messages: PreviewMessage[] = [];
  const source = { postMessage(message: PreviewMessage) { messages.push(message); } };
  const bridge = createPreviewBridge({ controller, expectedOrigin: 'http://localhost:3000', expectedSource: source });
  t.after(() => bridge.dispose());
  const send = () => bridge.handleMessage({ origin: 'http://localhost:3000', source, data: commands[0] });
  send(); await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(messages, [{ version: 1, type: 'command.result', requestId: 'test-action', ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Preview command failed' } }]);
  send(); await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(messages.length, 2);
  assert.deepEqual(controller.snapshot(), before);
  const legacy = PreviewCommandSchema.parse(envelope({ type: 'event.emit',
    payload: { event: 'onEngagementVariableValueChange', payload: { timestamp: 2,
      variables: [{ id: 'synthetic-tier', value: 'gold' }] } } }));
  dispatchPreviewCommand(controller, legacy);
  assert.equal(controller.snapshot().engagements['engagement-b'].variables[0].value, 'gold');
  assert.equal(controller.snapshot().engagements['engagement-b'].variables[0].name, 'Customer tier');
  const ended = PreviewCommandSchema.parse(envelope(buildZccPreviewCommand(
    { ...context, snapshot: SimulatorSnapshotSchema.parse(controller.snapshot()) },
    { ...status, engagementId: 'engagement-b', state: 'end' }, 3)));
  dispatchPreviewCommand(controller, ended);
  const endedContext = { ...context, snapshot: SimulatorSnapshotSchema.parse(controller.snapshot()) };
  assert.equal(getZccActionAvailability(endedContext, selection).enabled, false);
  assert.equal(getZccActionAvailability(endedContext, { ...variable, engagementId: 'engagement-b' }).enabled, false);
  assert.equal(getZccActionAvailability(endedContext, { kind: 'selectEngagement', engagementId: 'engagement-a' }).enabled, true);
});

test('acknowledgeable guarded variable changes preserve metadata and known selection changes active engagement', async (t) => {
  const scenario = getZoomPreviewScenario('zcc-switch-engagement');
  const controller = createZoomSdkSimulator({ scenario });
  t.after(() => controller.dispose());
  await controller.sdk.config({ version: scenario.sdkConfigVersion, capabilities: scenario.supportedApis });
  const context = { snapshot: SimulatorSnapshotSchema.parse(controller.snapshot()), connected: true, busy: false };
  dispatchPreviewCommand(controller, PreviewCommandSchema.parse(envelope(buildZccPreviewCommand(context, variable, 1))));
  assert.deepEqual(controller.snapshot().engagements['engagement-a'].variables,
    [{ id: 'synthetic-tier', name: 'Customer tier', value: 'gold' }]);
  dispatchPreviewCommand(controller, PreviewCommandSchema.parse(envelope(buildZccPreviewCommand(context, selection, 2))));
  assert.equal(controller.snapshot().activeEngagementId, 'engagement-b');
  assert.equal(controller.snapshot().engagements['engagement-b'].variables[0].value, 'silver');
});
