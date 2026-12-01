import assert from 'node:assert/strict';
import { getPublicZoomConfig } from '../src/zoom/publicConfig';
import { createZoomSurfaceManifest } from '../src/zoom/manifest';
import {genericSdkContext} from '../tests/helpers/genericSdk';
import {GENERIC_CONTRACT} from '../tests/helpers/genericContract';
import { ZOOM_APP_CONTRACT, getContractSdkApis } from '../src/zoom/contractRuntime';
import { testPreviewConfig } from './test-preview-config';

const manifest = createZoomSurfaceManifest({
  contract: GENERIC_CONTRACT,
  appName: 'Contract Test',
  companyName: 'Prototype Team',
  developerName: 'Template Test',
  developerEmail: 'developer@example.com',
  baseUrl: 'https://prototype.example.com',
});

assert.equal(manifest.display_information.company_name, 'Prototype Team');
assert.equal(manifest.developer_information.contact_details[0].contact_name, 'Template Test');
assert.equal('production_redirect_uri' in manifest.oauth_information, false);
assert.equal('production_home_uri' in manifest.features, false);
assert.equal(manifest.features.domain_allow_list[0].domain, 'prototype.example.com');
assert.deepEqual(manifest.oauth_information.oauth_allow_list, [manifest.oauth_information.development_redirect_uri]);
assert.equal(manifest.oauth_information.usage, 'USER_OPERATION');
assert.equal(manifest.features.development_home_uri, 'https://prototype.example.com');
assert.deepEqual(manifest.features.products, ['ZOOM_CONTACT_CENTER']);
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('authorize'));
assert.equal(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('promptAuthorize'), false);
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('getEngagementContext'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('getEngagementStatus'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('getEngagementVariableValue'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('getAppVariableList'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('onEngagementContextChange'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('onEngagementStatusChange'));
assert.ok(manifest.features.in_client_feature.zoom_app_api.zoom_app_apis.includes('onEngagementVariableValueChange'));
assert.ok(manifest.features.in_client_feature.in_client_oauth.enable);

// Independently check the generated app's actual contract alongside the generic SDK fixture.
const appManifest = createZoomSurfaceManifest({ appName: 'App contract', companyName: 'Test',
  developerName: 'Test', developerEmail: 'test@example.com', baseUrl: 'https://example.com' });
assert.deepEqual(appManifest.features.products, ZOOM_APP_CONTRACT.surface.products);
assert.deepEqual(appManifest.features.in_client_feature.zoom_app_api.zoom_app_apis, getContractSdkApis(ZOOM_APP_CONTRACT));
assert.deepEqual(appManifest.oauth_information.scopes,
  [...new Set(['zoomapp:inmeeting', ...ZOOM_APP_CONTRACT.oauth.scopes])].map(scope => ({ scope, optional: false })));
assert.equal(appManifest.features.in_client_feature.in_client_oauth.enable, ZOOM_APP_CONTRACT.oauth.flow !== 'none');
assert.equal(appManifest.features.zoom_client_support.pwa_client.enable, ZOOM_APP_CONTRACT.surface.clients.includes('pwa'));

process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID = '';
process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI = '';
process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE = '';
process.env.NEXT_PUBLIC_DEBUG_ZOOM_APP = '';
process.env.ZOOM_CLIENT_ID = 'runtime-client-id';
process.env.ZOOM_REDIRECT_URI = 'https://runtime.example.com/api/zoom/oauth/callback';
process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE = 'false';

const runtimeConfig = getPublicZoomConfig();
  assert.deepEqual(runtimeConfig, {
  clientId: 'runtime-client-id',
  redirectUri: 'https://runtime.example.com/api/zoom/oauth/callback',
  mockMode: false,
  debug: false,
  previewMode: false,
});
  assert.equal(JSON.stringify(runtimeConfig).includes('ZOOM_CLIENT_SECRET'), false);

main()
  .then(() => console.log('Template contract tests passed.'))
  .catch((error) => {
  console.error(error);
  process.exit(1);
});

async function main() {
  const {configureZoomSdk,registerZoomSdkRefreshHandlers}=await genericSdkContext();
  await testPreviewConfig();
  await assert.rejects(
    Promise.race([
      configureZoomSdk(
        {
          config: async () => new Promise(() => undefined),
        } as never,
        { sdkConfigTimeoutMs: 5 },
      ),
      sleep(50).then(() => {
        throw new Error('SDK config timeout was not enforced.');
      }),
    ]),
    /Zoom SDK config timeout/,
  );

  const calls: string[] = [];
  const never = new Promise<never>(() => undefined);
  const sdkContext = await Promise.race([
    configureZoomSdk(
    {
      config: async () => {
        calls.push('config');
        return { runningContext: 'inContactCenter', unsupportedApis: [] };
      },
      getSupportedJsApis: async () => {
        calls.push('getSupportedJsApis');
        return { supportedApis: ['getRunningContext', 'getEngagementContext', 'getEngagementStatus', 'getEngagementVariableValue'] };
      },
      getUserContext: async () => ({ screenName: 'Contract User' }),
      getMeetingContext: async () => never,
      getRunningContext: async () => ({ runningContext: 'inContactCenter' }),
      getAppContext: async () => ({}),
      getPhoneContext: async () => never,
      getEngagementContext: async () => ({
        engagementContext: { engagementId: 'eng-contract', queueName: 'Support', startTime: 1 },
      }),
      getEngagementStatus: async (options: { engagementId: string }) => {
        calls.push(`status:${options.engagementId}`);
        return {
          engagementStatus: {
            engagementId: options.engagementId,
            state: 'active',
            channel: 'voice',
            source: '',
            isConference: 'false',
            consumers: [],
          },
        };
      },
      getAppVariableList: async () => ({
        variables: [{ id: 'variable-1', name: 'Customer tier', type: 'globalCustom', dataType: 'string' }],
      }),
      getEngagementVariableValue: async (options: { engagementId: string }) => {
        calls.push(`variables:${options.engagementId}`);
        return { variables: [{ id: 'variable-1', name: 'Customer tier', value: 'gold' }] };
      },
      onMyUserContextChange: () => undefined,
      onRunningContextChange: () => undefined,
      expandApp: async () => ({ message: 'ok' }),
      authorize: async () => ({ message: 'ok' }),
    } as never,
    { sdkCallTimeoutMs: 5 },
    ),
    sleep(50).then(() => {
      throw new Error('SDK context configuration did not settle after optional API timeout.');
    }),
  ]);

  assert.equal(sdkContext.config.runningContext, 'inContactCenter');
  assert.equal((sdkContext.engagement as { engagementContext: { engagementId: string } }).engagementContext.engagementId, 'eng-contract');
  assert.equal((sdkContext.engagementStatus as { engagementStatus: { state: string } }).engagementStatus.state, 'active');
  assert.equal((sdkContext.engagementVariables as { variables: { value: string }[] }).variables[0]?.value, 'gold');
  assert.ok(calls.includes('status:eng-contract'));
  assert.ok(calls.includes('variables:eng-contract'));

  const refreshEvents: string[] = [];
  registerZoomSdkRefreshHandlers({
    onMyUserContextChange: (handler: () => void) => {
      refreshEvents.push('user');
      handler();
    },
    onRunningContextChange: (handler: () => void) => {
      refreshEvents.push('running');
      handler();
    },
    onEngagementVariableValueChange: (handler: () => void) => {
      refreshEvents.push('variable');
      handler();
    },
  } as never, () => refreshEvents.push('refresh'));
  assert.deepEqual(refreshEvents, ['user', 'refresh', 'running', 'refresh', 'variable', 'refresh']);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
