import assert from 'node:assert/strict';
import { BUILT_IN_ZOOM_SCENARIOS, getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { ZoomPreviewScenarioSchema } from '../../src/zoom/simulator/schema';

export function testScenarios() {
  const ids = [
    'zcc-inbound-voice-active', 'zcc-wrap-up', 'zcc-switch-engagement',
    'zcc-messaging-multiple', 'zcc-variable-change', 'zcc-unauthorized',
    'zcc-unsupported-api', 'zcc-config-timeout', 'zcc-sdk-error',
  ];
  assert.deepEqual(Object.keys(BUILT_IN_ZOOM_SCENARIOS).sort(), ids.sort());
  assert.equal(new Set(Object.values(BUILT_IN_ZOOM_SCENARIOS).map((s) => s.id)).size, 9);
  for (const id of ids) {
    const scenario = getZoomPreviewScenario(id);
    assert.equal(scenario.version, 1);
    assert.equal(scenario.protocolVersion, 1);
    assert.ok(ZoomPreviewScenarioSchema.safeParse(scenario).success);
    assert.match(scenario.user.screenName, /Synthetic/);
    assert.match(scenario.user.participantUUID, /^synthetic-/);
    for (const [engagementId, engagement] of Object.entries(scenario.engagements)) {
      assert.equal(engagement.context.engagementId, engagementId);
      assert.equal(engagement.status.engagementId, engagementId);
      assert.match(engagement.status.assignedAgentId!, /^synthetic-/);
      for (const consumer of engagement.status.consumers) {
        assert.match(consumer.consumerEmail!, /@example\.invalid$/);
      }
    }
  }
  assert.throws(() => getZoomPreviewScenario('missing'), /Unknown Zoom preview scenario: missing/);
  assert.throws(() => getZoomPreviewScenario('toString'), /Unknown Zoom preview scenario/);
  const first = getZoomPreviewScenario('zcc-inbound-voice-active');
  first.user.screenName = 'Mutated';
  first.engagements['engagement-a'].variables[0].value = 'Mutated';
  assert.equal(getZoomPreviewScenario(first.id).user.screenName, 'Synthetic Agent');
  assert.equal(getZoomPreviewScenario(first.id).engagements['engagement-a'].variables[0].value, 'silver');
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, version: 2 }).success);
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, activeEngagementId: 'missing' }).success);
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, transitions: [
    { label: 'Invalid', events: [{ event: 'onEngagementContextChange', payload: {
      timestamp: 1, engagementContext: { engagementId: 'missing', startTime: 0 },
    } }] },
  ] }).success);
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, methodBehaviors: {
    getUserContext: { kind: 'resolve', value: () => 'executable' },
  } }).success);
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, methodBehaviors: {
    getUserContext: { kind: 'latency', latencyMs: -1 },
  } }).success);
  assert.ok(!ZoomPreviewScenarioSchema.safeParse({ ...first, supportedApis: ['madeUpApi'] }).success);
  const mismatched = structuredClone(first);
  mismatched.engagements['engagement-a'].status.engagementId = 'engagement-b';
  assert.ok(!ZoomPreviewScenarioSchema.safeParse(mismatched).success);
}
