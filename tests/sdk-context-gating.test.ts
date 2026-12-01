import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configureZoomSdk } from './helpers/genericSdk';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';
import { deferred, untilLifecycle } from './helpers/zoomLifecycleHarness';

function fixture() {
  return createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-inbound-voice-active') });
}

test('main-client context does not invoke Contact Center or Phone reads', async () => {
  const scenario = getZoomPreviewScenario('zcc-inbound-voice-active');
  scenario.runningContext = 'inMainClient';
  const controller = createZoomSdkSimulator({ scenario });
  try {
    await configureZoomSdk(controller.sdk);
    const calls = controller.snapshot().trace.filter((entry) => entry.type === 'call').map((entry) => entry.api);
    assert.equal(calls.includes('getEngagementContext'), false);
    assert.equal(calls.includes('getAppVariableList'), false);
    assert.equal(calls.includes('getPhoneContext'), false);
  } finally { controller.dispose(); }
});

test('engagement reads wait for the running-context result', async () => {
  const controller = fixture();
  const gate = deferred<void>();
  let requested = false;
  const read = controller.sdk.getRunningContext.bind(controller.sdk);
  controller.sdk.getRunningContext = async () => { requested = true; await gate.promise; return read(); };
  const task = configureZoomSdk(controller.sdk, { sdkCallTimeoutMs: 500 });
  try {
    await untilLifecycle(() => requested);
    assert.equal(controller.snapshot().trace.some((entry) => entry.api === 'getEngagementContext'), false);
  } finally { gate.resolve(); await task; controller.dispose(); }
});

test('a known supported-API list gates optional engagement reads', async () => {
  const controller = fixture();
  controller.sdk.getSupportedJsApis = async () => ({ supportedApis: ['getRunningContext', 'getUserContext', 'getEngagementContext'] });
  try {
    const context = await configureZoomSdk(controller.sdk);
    assert.ok(context.engagement);
    for (const api of ['getAppVariableList', 'getEngagementStatus', 'getEngagementVariableValue']) {
      assert.equal(controller.snapshot().trace.some((entry) => entry.type === 'call' && entry.api === api), false, api);
    }
  } finally { controller.dispose(); }
});

test('config unsupported APIs gate reads when supported-API discovery fails', async () => {
  const controller = fixture();
  const config = controller.sdk.config.bind(controller.sdk);
  controller.sdk.config = async (options) => ({ ...await config(options), unsupportedApis: ['getEngagementContext'] });
  controller.sdk.getSupportedJsApis = async () => { throw new Error('Synthetic unavailable'); };
  try {
    const context = await configureZoomSdk(controller.sdk);
    assert.equal(context.engagement, undefined);
    assert.equal(controller.snapshot().trace.some((entry) => entry.type === 'call' && entry.api === 'getEngagementContext'), false);
  } finally { controller.dispose(); }
});

test('an empty supported API list is authoritative', async () => {
  const controller = fixture();
  controller.sdk.getSupportedJsApis = async () => ({ supportedApis: [] });
  try {
    const context = await configureZoomSdk(controller.sdk);
    assert.equal(context.user, undefined);
    assert.equal(context.engagement, undefined);
    assert.equal(controller.snapshot().trace.some((entry) => entry.type === 'call' && entry.api !== 'config'), false);
  } finally { controller.dispose(); }
});

test('removed discovery capabilities are not called', async () => {
  const controller = fixture();
  try {
    await configureZoomSdk(controller.sdk, { capabilities: ['getUserContext'] });
    const calls = controller.snapshot().trace.filter((entry) => entry.type === 'call').map((entry) => entry.api);
    assert.deepEqual(calls, ['config', 'getUserContext']);
  } finally { controller.dispose(); }
});
