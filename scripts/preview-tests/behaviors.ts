import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { config, configured, tick } from './helpers';

export async function testBehaviors() {
  const switching = await configured('zcc-switch-engagement');
  const delayed = switching.sdk.getEngagementStatus({ engagementId: 'engagement-a' });
  switching.advance();
  assert.equal(switching.snapshot().activeEngagementId, 'engagement-b');
  assert.equal((await delayed).engagementStatus.engagementId, 'engagement-a');
  assert.equal(switching.snapshot().activeEngagementId, 'engagement-b');
  assert.equal((await switching.sdk.getEngagementStatus({ engagementId: 'engagement-b' })).engagementStatus.engagementId,
    'engagement-b');
  const pending = switching.sdk.getEngagementStatus({ engagementId: 'engagement-a' });
  const cancellation = assert.rejects(pending, { code: 'SIMULATOR_CANCELLED' });
  switching.reset();
  await cancellation;
  assert.equal(switching.snapshot().configState.status, 'unconfigured');
  assert.equal(switching.snapshot().activeEngagementId, 'engagement-a');
  assert.deepEqual(switching.snapshot().trace, []);
  switching.dispose();

  const timeout = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-config-timeout') });
  const configuring = timeout.sdk.config({ ...config, capabilities: [...config.capabilities] });
  let settled = false;
  const cancellationConfig = assert.rejects(configuring, { code: 'SIMULATOR_CANCELLED' }).then(() => { settled = true; });
  await new Promise<void>((resolve) => setTimeout(resolve, 15));
  assert.equal(settled, false);
  assert.equal(timeout.snapshot().configState.status, 'configuring');
  timeout.selectScenario('zcc-inbound-voice-active');
  await cancellationConfig;
  await timeout.sdk.config({ ...config, capabilities: [...config.capabilities] });
  assert.equal(timeout.snapshot().configState.status, 'ready');
  timeout.dispose();
  await assert.rejects(timeout.sdk.getUserContext(), { code: 'SIMULATOR_DISPOSED' });

  const sdkError = await configured('zcc-sdk-error');
  await assert.rejects(sdkError.sdk.getEngagementContext(), { code: 'SIMULATOR_SCENARIO_REJECTION' });
  sdkError.dispose();
  const scenario = getZoomPreviewScenario('zcc-inbound-voice-active');
  scenario.methodBehaviors.getUserContext = { kind: 'resolve', value: {
    ...scenario.user, screenName: 'Synthetic Override',
  } };
  scenario.methodBehaviors.getAppContext = { kind: 'malformed', value: { broken: true } };
  const custom = createZoomSdkSimulator({ scenario });
  scenario.user.screenName = 'Input mutated';
  await custom.sdk.config({ ...config, capabilities: [...config.capabilities] });
  assert.equal((await custom.sdk.getUserContext()).screenName, 'Synthetic Override');
  assert.deepEqual(await custom.sdk.getAppContext(), { broken: true });
  custom.emit('onRunningContextChange', { runningContext: 'inMainClient', timestamp: 1 });
  custom.emit('onMyUserContextChange', { role: 'host', screenName: 'Synthetic Host', timestamp: 2 });
  await tick();
  await custom.sdk.config({ ...config, capabilities: [...config.capabilities] });
  assert.equal(custom.snapshot().runningContext, 'inMainClient');
  assert.equal(custom.snapshot().user.role, 'host');
  assert.equal(custom.snapshot().trace.filter((entry) => entry.type === 'call' && entry.api === 'config').length, 2);
  custom.dispose();
}
