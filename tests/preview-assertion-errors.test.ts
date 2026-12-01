import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';
import { hasVariableRead } from './helpers/previewAssertions';

test('duplicate simulator errors cannot close an overlapping read group', async () => {
  const scenario = getZoomPreviewScenario('zcc-switch-engagement');
  scenario.methodBehaviors.getEngagementVariableValue = { kind: 'latency', latencyMs: 50 };
  scenario.engagements['engagement-a'].variables[0].value = 'only-a';
  scenario.engagements['engagement-b'].variables[0].value = 'only-b';
  const controller = createZoomSdkSimulator({ scenario });
  const config: Parameters<typeof controller.sdk.config>[0] = {
    version: '0.16', capabilities: ['getEngagementVariableValue'],
  };
  let a: Promise<unknown> | undefined;
  let b: Promise<unknown> | undefined;
  try {
    await controller.sdk.config(config);
    a = controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' });
    await controller.sdk.config({ ...config, capabilities: [] });
    await assert.rejects(controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-b' }),
      { code: 'SIMULATOR_CAPABILITY_NOT_REQUESTED' });
    assert.equal(controller.snapshot().trace.filter((entry) =>
      entry.api === 'getEngagementVariableValue' && entry.type === 'error').length, 2);
    await controller.sdk.config(config);
    let bResolved = false;
    b = controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-b' }).then((value) => {
      bResolved = true; return value;
    });
    await a;
    assert.equal(bResolved, false, 'the A result must arrive while B is still pending');
    assert.equal(hasVariableRead(controller.snapshot().trace, 'engagement-b', 'only-a'), false);
    await b;
    assert.equal(hasVariableRead(controller.snapshot().trace, 'engagement-b', 'only-b'), false,
      'uncorrelated errors leave ownership ambiguous until reset');
    controller.reset();
    await controller.sdk.config(config);
    await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-b' });
    assert.equal(hasVariableRead(controller.snapshot().trace, 'engagement-b', 'only-b'), true);
  } finally {
    await Promise.allSettled([a, b]);
    controller.dispose();
  }
});
