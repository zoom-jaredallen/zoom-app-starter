import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { registerZoomSdkRefreshHandlers } from '../../src/zoom/sdkContext';
import { config, configured, tick } from './helpers';

export async function testLifecycle() {
  const controller = await configured();
  let refreshes = 0;
  const cleanup = registerZoomSdkRefreshHandlers(controller.sdk, () => { refreshes++; });
  assert.doesNotThrow(cleanup);
  controller.emit('onRunningContextChange', { runningContext: 'inMainClient', timestamp: 1 });
  await tick();
  assert.equal(refreshes, 0);
  controller.dispose();

  const scenario = getZoomPreviewScenario('zcc-inbound-voice-active');
  scenario.methodBehaviors.expandApp = { kind: 'latency', latencyMs: 10 };
  scenario.methodBehaviors.getEngagementContext = { kind: 'latency', latencyMs: 10 };
  scenario.methodBehaviors.getEngagementVariableValue = { kind: 'latency', latencyMs: 10 };
  const delayed = createZoomSdkSimulator({ scenario });
  await delayed.sdk.config({ ...config, capabilities: [...config.capabilities] });
  const options = { action: 'collapse' as 'collapse' | 'expand' };
  const expanding = delayed.sdk.expandApp(options);
  options.action = 'expand';
  await expanding;
  assert.equal(delayed.snapshot().view, 'collapsed');
  const contextRead = delayed.sdk.getEngagementContext();
  const variableRead = delayed.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' });
  delayed.emit('onEngagementVariableValueChange', { timestamp: 1,
    variables: [{ id: 'synthetic-tier', value: 'gold' }] });
  assert.equal((await variableRead).variables[0].value, 'silver');
  assert.equal((await contextRead).engagementContext.engagementId, 'engagement-a');
  assert.equal(delayed.snapshot().engagements['engagement-a'].variables[0].value, 'gold');
  const snapshot = delayed.snapshot();
  snapshot.user.screenName = 'Mutated';
  snapshot.engagements['engagement-a'].context.queueName = 'Mutated';
  snapshot.configState.capabilities.length = 0;
  assert.equal((await delayed.sdk.getUserContext()).screenName, 'Synthetic Agent');
  assert.equal(delayed.snapshot().engagements['engagement-a'].context.queueName, 'Synthetic Support');
  delayed.dispose();

  const timeout = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-config-timeout') });
  const pending = timeout.sdk.config({ ...config, capabilities: [...config.capabilities] });
  const cancelled = assert.rejects(pending, { code: 'SIMULATOR_CANCELLED' });
  timeout.dispose();
  await cancelled;
  assert.doesNotThrow(() => timeout.dispose());

  const events = await configured('zcc-wrap-up');
  let count = 0;
  const listener = () => { count++; };
  events.sdk.on('onEngagementStatusChange', listener);
  events.advance();
  events.reset();
  await tick();
  assert.equal(count, 0);
  await events.sdk.config({ ...config, capabilities: [...config.capabilities] });
  events.advance();
  await tick();
  assert.equal(count, 1);
  events.sdk.off('onEngagementStatusChange', listener);
  events.advance();
  await tick();
  assert.equal(count, 1);
  events.sdk.onEngagementStatusChange(() => { throw new Error('private-listener-message'); });
  events.sdk.onEngagementStatusChange(listener);
  events.advance();
  await tick();
  assert.equal(count, 2);
  assert.ok(!JSON.stringify(events.snapshot().trace).includes('private-listener-message'));
  events.dispose();
}
