import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { SIMULATOR_API_COVERAGE, SIMULATOR_UNSUPPORTED_APIS } from '../../src/zoom/simulator/coverage';
import {GENERIC_CAPABILITIES as ZOOM_APP_CAPABILITIES} from '../../tests/helpers/genericContract';
import { getZoomAppApisForProducts } from '../../src/zoom/surfaces';
import { config, configured, tick } from './helpers';

export async function testMethods() {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-inbound-voice-active') });
  await assert.rejects(controller.sdk.getUserContext(), { code: 'SIMULATOR_NOT_CONFIGURED' });
  await assert.rejects(controller.sdk.getPhoneContext(), { code: 'SIMULATOR_NOT_CONFIGURED' });
  const response = await controller.sdk.config({ ...config, capabilities: getZoomAppApisForProducts(['ZOOM_CONTACT_CENTER']) });
  assert.equal(response.runningContext, 'inContactCenter');
  assert.equal(response.auth.status, 'authorized');
  assert.equal(response.auth.upgradable, false);
  assert.equal(response.product, 'desktop');
  assert.deepEqual(response.unsupportedApis.sort(), ['appPopout', 'onAppPopout', 'onExpandApp']);
  assert.deepEqual(await controller.sdk.getRunningContext(), { context: 'inContactCenter' });
  assert.deepEqual(await controller.sdk.getAppContext(), { context: 'synthetic-signed-app-context' });
  const user = await controller.sdk.getUserContext();
  user.screenName = 'Mutated';
  assert.equal((await controller.sdk.getUserContext()).screenName, 'Synthetic Agent');
  const context = await controller.sdk.getEngagementContext();
  assert.equal(context.engagementContext.engagementId, 'engagement-a');
  assert.equal(context.engagementContext.startTime, 0);
  const status = await controller.sdk.getEngagementStatus({ engagementId: 'engagement-a' });
  assert.equal(status.engagementStatus.state, 'active');
  assert.equal(status.engagementStatus.channel, 'voice');
  status.engagementStatus.state = 'end';
  assert.equal(controller.snapshot().engagements['engagement-a'].status.state, 'active');
  const variables = await controller.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' });
  assert.deepEqual(variables, { variables: [{ id: 'synthetic-tier', name: 'Customer tier', value: 'silver' }] });
  assert.deepEqual(await controller.sdk.getEngagementVariableValue({
    engagementId: 'engagement-a', variableId: 'missing',
  }), { variables: [] });
  assert.equal((await controller.sdk.getAppVariableList()).variables[0].dataType, 'string');
  assert.deepEqual(await controller.sdk.expandApp({ action: 'collapse' }), { message: 'Success' });
  assert.equal(controller.snapshot().view, 'collapsed');
  await assert.rejects(controller.sdk.getEngagementStatus({ engagementId: 'missing' }),
    { code: 'SIMULATOR_UNKNOWN_ENGAGEMENT', api: 'getEngagementStatus' });
  await assert.rejects(controller.sdk.getEngagementContext({ engagementId: 'missing' }),
    { code: 'SIMULATOR_UNKNOWN_ENGAGEMENT', api: 'getEngagementContext' });
  await assert.rejects(controller.sdk.getEngagementVariableValue({ engagementId: 'missing' }),
    { code: 'SIMULATOR_UNKNOWN_ENGAGEMENT', api: 'getEngagementVariableValue' });
  await controller.sdk.config({ ...config, capabilities: ['getUserContext'] });
  await assert.rejects(controller.sdk.getRunningContext(), { code: 'SIMULATOR_CAPABILITY_NOT_REQUESTED' });
  assert.throws(() => controller.sdk.onRunningContextChange(() => {}),
    { code: 'SIMULATOR_CAPABILITY_NOT_REQUESTED' });
  controller.dispose();

  const allApis = getZoomAppApisForProducts(['ZOOM_CONTACT_CENTER', 'ZOOM_PHONE', 'ZOOM_MEETING']);
  for (const api of [...ZOOM_APP_CAPABILITIES, ...allApis]) {
    assert.ok(Object.hasOwn(SIMULATOR_API_COVERAGE, api), `Uncovered template capability: ${api}`);
  }
  const unsupported = await configured('zcc-unsupported-api');
  await assert.rejects(unsupported.sdk.getEngagementVariableValue({ engagementId: 'engagement-a' }),
    { code: 'SIMULATOR_UNSUPPORTED_API' });
  const allConfig = await unsupported.sdk.config({ ...config, capabilities: allApis });
  for (const api of allApis.filter((api) => SIMULATOR_UNSUPPORTED_APIS.includes(api as never))) {
    assert.ok(allConfig.unsupportedApis.includes(api));
  }
  await assert.rejects(unsupported.sdk.getPhoneContext(), { code: 'SIMULATOR_UNSUPPORTED_API' });
  await assert.rejects(unsupported.sdk.appPopout({ action: 'undock' }), { code: 'SIMULATOR_UNSUPPORTED_API' });
  assert.throws(() => unsupported.sdk.onPhoneContext(() => {}), { code: 'SIMULATOR_UNSUPPORTED_API' });
  const supported = await unsupported.sdk.getSupportedJsApis();
  assert.ok(!supported.supportedApis.includes('getEngagementVariableValue'));
  assert.ok(!supported.supportedApis.includes('appPopout'));
  unsupported.dispose();

  const unauthorized = await configured('zcc-unauthorized');
  assert.equal(unauthorized.snapshot().user.status, 'authenticated');
  const auth = await unauthorized.sdk.config({ ...config, capabilities: [...config.capabilities] });
  assert.equal(auth.auth.status, 'unauthorized');
  unauthorized.emit('onAuthorized', { timestamp: 1, code: 'synthetic-preview-code-failed', result: false,
    redirectUri: 'https://preview.example.invalid/oauth' });
  assert.equal(unauthorized.snapshot().user.status, 'authenticated');
  let code = '';
  unauthorized.sdk.onAuthorized((event) => { code = event.code; });
  assert.deepEqual(await unauthorized.sdk.authorize({ codeChallenge: 'synthetic-challenge', state: 'state-1' }),
    { message: 'Success' });
  await tick();
  assert.match(code, /^synthetic-preview-code-/);
  assert.equal(unauthorized.snapshot().user.status, 'authorized');
  assert.equal((await unauthorized.sdk.config({ ...config, capabilities: [...config.capabilities] })).auth.status,
    'authorized');
  unauthorized.emit('onAuthorized', { timestamp: 1, code: 'synthetic-preview-code-failed', result: false,
    redirectUri: 'https://preview.example.invalid/oauth' });
  assert.equal(unauthorized.snapshot().user.status, 'authorized');
  unauthorized.dispose();
}
