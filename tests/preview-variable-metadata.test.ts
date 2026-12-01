import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { onEngagementVariableValueChangeEvent } from '@zoom/appssdk';
import { normalizeEngagementVariables } from '../src/zoom/useEngagementVariables';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';
import { mountZoomLifecycle, untilLifecycle } from './helpers/zoomLifecycleHarness';

test('value-only events preserve known names in SDK reads and the lifecycle consumer', async () => {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-variable-change') });
  const app = await mountZoomLifecycle(controller.sdk, controller);
  try {
    await untilLifecycle(() => app.state().status === 'ready');
    const initial = app.state().engagementVariables;
    assert.deepEqual(normalizeEngagementVariables(initial), [
      { id: 'synthetic-tier', name: 'Customer tier', value: 'silver' },
    ]);
    const received: onEngagementVariableValueChangeEvent[] = [];
    controller.sdk.onEngagementVariableValueChange((event) => { received.push(event); });
    const payload = { timestamp: 1,
      variables: [{ id: 'synthetic-tier', value: 'gold' }] } satisfies onEngagementVariableValueChangeEvent;
    controller.emit('onEngagementVariableValueChange', payload);
    await untilLifecycle(() => app.state().status === 'ready' && app.state().engagementVariables !== initial);
    assert.deepEqual(received, [{ timestamp: 1, variables: [{ id: 'synthetic-tier', value: 'gold' }] }]);
    assert.deepEqual(payload, { timestamp: 1, variables: [{ id: 'synthetic-tier', value: 'gold' }] });
    const expected = [{ id: 'synthetic-tier', name: 'Customer tier', value: 'gold' }];
    const response = await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' });
    assert.deepEqual(response, { variables: expected });
    assert.deepEqual(normalizeEngagementVariables(response), expected);
    assert.deepEqual(normalizeEngagementVariables(app.state().engagementVariables), expected);
  } finally {
    app.dispose();
  }
});

test('explicit names replace known metadata, including an explicitly empty name', async () => {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-variable-change') });
  const app = await mountZoomLifecycle(controller.sdk, controller);
  try {
    await untilLifecycle(() => app.state().status === 'ready');
    controller.emit('onEngagementVariableValueChange', { timestamp: 1,
      variables: [{ id: 'synthetic-tier', name: 'Membership tier', value: 'platinum' }] });
    const expected = [{ id: 'synthetic-tier', name: 'Membership tier', value: 'platinum' }];
    await untilLifecycle(() => normalizeEngagementVariables(app.state().engagementVariables)[0]?.value === 'platinum');
    assert.deepEqual(normalizeEngagementVariables(app.state().engagementVariables), expected);
    assert.deepEqual(await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' }),
      { variables: expected });
    controller.emit('onEngagementVariableValueChange', { timestamp: 2,
      variables: [{ id: 'synthetic-tier', name: '', value: 'unlabeled' }] });
    assert.deepEqual(await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' }),
      { variables: [{ id: 'synthetic-tier', name: '', value: 'unlabeled' }] });
  } finally {
    app.dispose();
  }
});

test('new IDs retain their supplied fields without borrowing another variable name', async () => {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-variable-change') });
  const app = await mountZoomLifecycle(controller.sdk, controller);
  try {
    await untilLifecycle(() => app.state().status === 'ready');
    const initial = app.state().engagementVariables;
    controller.emit('onEngagementVariableValueChange', { timestamp: 1, variables: [
      { id: 'synthetic-new', value: 'pending' },
      { id: 'synthetic-region', name: 'Region', value: 'Sydney' },
    ] });
    await untilLifecycle(() => app.state().status === 'ready' && app.state().engagementVariables !== initial);
    assert.deepEqual(await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' }),
      { variables: [
        { id: 'synthetic-tier', name: 'Customer tier', value: 'silver' },
        { id: 'synthetic-new', value: 'pending' },
        { id: 'synthetic-region', name: 'Region', value: 'Sydney' },
      ] });
    assert.deepEqual(normalizeEngagementVariables(app.state().engagementVariables), [
      { id: 'synthetic-tier', name: 'Customer tier', value: 'silver' },
      { id: 'synthetic-region', name: 'Region', value: 'Sydney' },
    ]);
  } finally {
    app.dispose();
  }
});
