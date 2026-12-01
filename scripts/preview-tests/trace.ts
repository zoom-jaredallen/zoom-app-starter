import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import type { SimulatorTraceEntry } from '../../src/zoom/simulator/types';
import { config } from './helpers';

export async function testTrace() {
  const scenario = getZoomPreviewScenario('zcc-inbound-voice-active');
  const secrets = { client_secret: 'sec-1', access_token: 'sentinel-access',
    refreshToken: 'sentinel-refresh', authorization: 'sentinel-auth',
    accountId: 'sentinel-account', codeChallenge: 'sentinel-challenge' };
  scenario.methodBehaviors.getAppContext = { kind: 'malformed', value: { nested: secrets } };
  const callback: SimulatorTraceEntry[] = [];
  const controller = createZoomSdkSimulator({ scenario, onTrace: (entry) => {
    callback.push(structuredClone(entry));
    if (entry.type === 'result') entry.result = 'callback-mutated';
  } });
  await controller.sdk.config({ ...config, capabilities: [...config.capabilities] });
  await controller.sdk.getAppContext();
  const trace = controller.snapshot().trace;
  const serialized = JSON.stringify(trace);
  for (const value of Object.values(secrets)) assert.ok(!serialized.includes(value));
  assert.ok(serialized.includes('[REDACTED]'));
  assert.ok(!serialized.includes('callback-mutated'));
  assert.equal(trace[0].sequence, 1);
  assert.equal(trace[0].simulatorVersion, 1);
  assert.equal(trace[0].sdkPackageVersion, '0.16.41');
  assert.equal(trace[0].sdkConfigVersion, '0.16');
  controller.clearTrace();
  await controller.sdk.getUserContext();
  assert.ok(controller.snapshot().trace[0].sequence > trace.at(-1)!.sequence);
  for (let i = 0; i < 260; i++) await controller.sdk.getUserContext();
  const bounded = controller.snapshot().trace;
  assert.equal(bounded.length, 500);
  assert.ok(bounded.every((entry, i) => i === 0 || entry.sequence > bounded[i - 1].sequence));
  bounded[0].api = 'mutated';
  assert.notEqual(controller.snapshot().trace[0].api, 'mutated');
  controller.reset();
  await controller.sdk.config({ ...config, capabilities: [...config.capabilities] });
  assert.equal(controller.snapshot().trace[0].sequence, 1);
  controller.dispose();

  const large = getZoomPreviewScenario('zcc-inbound-voice-active');
  large.methodBehaviors.getAppContext = { kind: 'malformed', value: { text: '\u{1f4a1}'.repeat(20_000) } };
  const limited = createZoomSdkSimulator({ scenario: large });
  await limited.sdk.config({ ...config, capabilities: [...config.capabilities] });
  await limited.sdk.getAppContext();
  for (const entry of limited.snapshot().trace) {
    if (entry.type === 'result') assert.ok(Buffer.byteLength(JSON.stringify(entry.result), 'utf8') <= 16 * 1024);
  }
  assert.ok(JSON.stringify(limited.snapshot().trace).includes('truncated'));
  assert.ok(callback.length >= 4);
  limited.dispose();

  const failing = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-sdk-error') });
  await failing.sdk.config({ ...config, capabilities: [...config.capabilities] });
  await assert.rejects(failing.sdk.getEngagementContext());
  const entry = failing.snapshot().trace.at(-1)!;
  assert.equal(entry.type, 'error');
  if (entry.type === 'error') assert.equal((entry.error as { code: string }).code, 'SIMULATOR_SCENARIO_REJECTION');
  failing.dispose();
}
