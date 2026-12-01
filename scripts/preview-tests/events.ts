import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { config, configured, tick } from './helpers';

export async function testEvents() {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-wrap-up') });
  const seen: string[] = [];
  const listener = (event: { engagementStatus: { state: string } }) => seen.push(event.engagementStatus.state);
  controller.sdk.onEngagementStatusChange(listener);
  await controller.sdk.config({ ...config, capabilities: [...config.capabilities] });
  controller.advance();
  assert.deepEqual(seen, []);
  await tick();
  assert.deepEqual(seen, ['inactive']);
  controller.advance();
  controller.advance();
  await tick();
  assert.deepEqual(seen, ['inactive', 'wrap-up', 'end']);
  assert.equal(controller.snapshot().activeEngagementId, null);
  const snapshot = controller.advance();
  assert.equal(snapshot.engagements['engagement-a'].status.state, 'end');
  controller.reset();
  await controller.sdk.config({ ...config, capabilities: [...config.capabilities] });
  controller.advance();
  controller.sdk.removeEventListener('onEngagementStatusChange', listener);
  await tick();
  assert.deepEqual(seen, ['inactive', 'wrap-up', 'end']);
  controller.dispose();

  const multiple = await configured('zcc-messaging-multiple');
  const values: unknown[] = [];
  multiple.sdk.onEngagementVariableValueChange((event) => { values.push(event); event.variables[0].value = 'mutated'; });
  multiple.sdk.onEngagementVariableValueChange((event) => values.push(event.variables[0].value));
  const payload = { timestamp: 1, variables: [{ id: 'synthetic-tier', value: 'gold' }] };
  multiple.emit('onEngagementVariableValueChange', payload, 'engagement-a');
  payload.variables[0].value = 'changed-after-emit';
  multiple.advance();
  await tick();
  assert.equal(values[1], 'gold');
  assert.equal(multiple.snapshot().engagements['engagement-a'].variables[0].value, 'gold');
  assert.equal(multiple.snapshot().engagements['engagement-b'].variables[0].value, 'silver');
  assert.throws(() => multiple.emit('onEngagementContextChange', { timestamp: 1,
    engagementContext: { engagementId: 'unknown', startTime: 0 },
  }), { code: 'SIMULATOR_UNKNOWN_ENGAGEMENT' });
  assert.throws(() => multiple.emit('onEngagementStatusChange', { timestamp: 1,
    engagementStatus: { engagementId: 'engagement-a', state: 'impossible' },
  }), { code: 'SIMULATOR_INVALID_INPUT' });
  assert.throws(() => multiple.emit('onAuthorized', { timestamp: 1, code: 'real-code', result: true,
    redirectUri: 'https://zoom.us/oauth' }), { code: 'SIMULATOR_INVALID_INPUT' });
  let changes = 0;
  const stop = multiple.onChange(() => { changes++; });
  multiple.setView('collapsed');
  multiple.setTheme('dark');
  assert.equal(multiple.snapshot().view, 'collapsed');
  assert.equal(multiple.snapshot().theme, 'dark');
  assert.ok(changes >= 2);
  stop();
  const last = changes;
  multiple.setTheme('light');
  assert.equal(changes, last);
  assert.throws(() => multiple.setTheme('invalid' as never), { code: 'SIMULATOR_INVALID_INPUT' });
  multiple.dispose();

  const variable = await configured('zcc-variable-change');
  variable.advance();
  assert.equal((await variable.sdk.getAppVariableList()).variables[0].defaultValue, 'gold');
  assert.equal((await variable.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' })).variables[0].value, 'gold');
  variable.dispose();
}
