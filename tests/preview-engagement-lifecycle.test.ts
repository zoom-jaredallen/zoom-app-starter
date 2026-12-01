import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';
import type { ZoomAppState } from '../src/zoom/state';
import { deferred, flushLifecycle, mountZoomLifecycle, untilLifecycle } from './helpers/zoomLifecycleHarness';

test('app retains B engagement, status and variables when held A reads resolve last', async () => {
  const scenario = getZoomPreviewScenario('zcc-switch-engagement');
  scenario.methodBehaviors = {};
  scenario.engagements['engagement-a'].status.state = 'inactive';
  scenario.engagements['engagement-a'].variables[0].value = 'only-a';
  scenario.engagements['engagement-b'].variables[0].value = 'only-b';
  const controller = createZoomSdkSimulator({ scenario });
  const gates = { 'engagement-a': deferred<void>(), 'engagement-b': deferred<void>() };
  const requested: string[] = [];
  const resolved: string[] = [];
  const readStatus = controller.sdk.getEngagementStatus.bind(controller.sdk);
  const readVariables = controller.sdk.getEngagementVariableValue.bind(controller.sdk);
  async function held<T>(id: string, api: string, response: Promise<T>) {
    requested.push(`${id}:${api}`);
    const value = await response;
    assert.ok(id === 'engagement-a' || id === 'engagement-b');
    await gates[id].promise;
    resolved.push(`${id}:${api}`);
    return value;
  }
  controller.sdk.getEngagementStatus = (options) => held(options.engagementId, 'status', readStatus(options));
  controller.sdk.getEngagementVariableValue = (options) => held(options.engagementId, 'variables', readVariables(options));
  const app = await mountZoomLifecycle(controller.sdk, controller);
  const consumed = (state: ZoomAppState) => ({ engagement: state.engagement,
    status: state.engagementStatus, variables: state.engagementVariables });
  const expectB = (state: ZoomAppState) => {
    assert.equal(state.status, 'ready');
    assert.deepEqual(state.engagement, { engagementContext: scenario.engagements['engagement-b'].context });
    assert.deepEqual(state.engagementStatus, { engagementStatus: scenario.engagements['engagement-b'].status });
    assert.deepEqual(state.engagementVariables, { variables: [{ id: 'synthetic-tier', name: 'Customer tier', value: 'only-b' }] });
  };
  try {
    await untilLifecycle(() => requested.length === 2);
    assert.deepEqual(requested, ['engagement-a:status', 'engagement-a:variables']);
    assert.deepEqual(resolved, [], 'A must still be pending at the switch');
    controller.advance();
    await untilLifecycle(() => requested.length === 4);
    assert.deepEqual(requested.slice(2), ['engagement-b:status', 'engagement-b:variables']);
    assert.deepEqual(resolved, [], 'both engagements must be held before resolving B');
    gates['engagement-b'].resolve();
    await untilLifecycle(() => app.state().status === 'ready');
    assert.deepEqual(resolved, ['engagement-b:status', 'engagement-b:variables']);
    expectB(app.state());
    const committedB = consumed(app.state());
    const commitsBeforeA = app.commits.length;
    gates['engagement-a'].resolve();
    await untilLifecycle(() => resolved.length === 4);
    await flushLifecycle();
    assert.deepEqual(resolved, ['engagement-b:status', 'engagement-b:variables',
      'engagement-a:status', 'engagement-a:variables']);
    expectB(app.state());
    assert.deepEqual(consumed(app.state()), committedB);
    for (const state of app.commits.slice(commitsBeforeA)) expectB(state);
  } finally {
    gates['engagement-a'].resolve();
    gates['engagement-b'].resolve();
    app.dispose();
  }
});
