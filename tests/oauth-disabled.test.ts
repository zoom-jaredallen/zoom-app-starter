import assert from 'node:assert/strict';
import { test } from 'node:test';
import contractJson from './fixtures/generic-zoom-app.contract.json' with { type: 'json' };
import { validateZoomAppContract } from '../src/zoom/appContract';
import { getContractSdkApis } from '../src/zoom/contractRuntime';
import { createZoomSurfaceManifest } from '../src/zoom/manifest';
import { bundleHarness } from './helpers/bundleHarness';

test('REST-free apps emit no REST scopes or in-client OAuth capabilities', () => {
  const contract = validateZoomAppContract({ ...contractJson, oauth: { ...contractJson.oauth, flow: 'none', scopes: [] } });
  const manifest = createZoomSurfaceManifest({ appName: 'Calculator', companyName: 'Test', developerName: 'Test',
    developerEmail: 'test@example.com', baseUrl: 'https://example.com', contract });
  assert.equal(manifest.features.in_client_feature.in_client_oauth.enable, false);
  assert.deepEqual(manifest.oauth_information.scopes, [{ scope: 'zoomapp:inmeeting', optional: false }]);
  assert.equal(getContractSdkApis(contract).includes('authorize'), false);
  assert.equal(getContractSdkApis(contract).includes('onAuthorized'), false);
});

test('PWA client support follows explicit contract clients', () => {
  const contract = validateZoomAppContract({ ...contractJson,
    surface: { ...contractJson.surface, clients: ['desktop', 'pwa'] } });
  const input = { appName: 'App', companyName: 'Test', developerName: 'Test',
    developerEmail: 'test@example.com', baseUrl: 'https://example.com', contract };
  assert.equal(createZoomSurfaceManifest(input).features.zoom_client_support?.pwa_client.enable, true);
  const desktop = validateZoomAppContract({ ...contract,
    surface: { ...contract.surface, clients: ['desktop'] } });
  assert.equal(createZoomSurfaceManifest({ ...input, contract: desktop }).features.zoom_client_support?.pwa_client.enable, false);
});

for (const [entry, method] of [['oauth/token', 'POST'], ['me', 'GET']] as const) {
  test(`disabled OAuth rejects ${entry} before reading credentials or calling Zoom`, async () => {
    const routes = await bundleHarness<Record<string, (request: unknown) => Promise<Response>>>(`app/api/zoom/${entry}/route.ts`, {
      '@/src/zoom/contractRuntime': 'export const ZOOM_OAUTH_ENABLED = false;',
      '@/src/zoom/serverAuth': `export const exchangeZoomAuthorizationCode = () => {throw new Error('Must not exchange');};
        export const getZoomMe = () => {throw new Error('Must not load profile');};`,
      '@/src/debug/trace': `export const getRequestTraceId = () => 'test-trace'; export const logInfo = () => {};
        export const logError = () => {};`,
    });
    const response = await routes[method]({ headers: new Headers(), json() { throw new Error('Must not read body'); },
      get cookies() { throw new Error('Must not read cookie'); } });
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('x-trace-id'), 'test-trace');
  });
}

test('REST-free installation discards authorization parameters without token exchange', async () => {
  const routes = await bundleHarness<{ GET(request: unknown): Promise<Response> }>('app/api/zoom/oauth/callback/route.ts', {
    '@/src/zoom/contractRuntime': 'export const ZOOM_OAUTH_ENABLED = false;',
    '@/src/debug/trace': "export const getRequestTraceId = () => 'test-trace';",
  }, { fetch() { throw Error('Must not exchange a code'); } });
  const response = await routes.GET({ url: 'https://app.example/api/zoom/oauth/callback?code=synthetic&state=synthetic',
    headers: new Headers(), get cookies() { throw Error('Must not read cookies'); } });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), 'https://app.example/zoom/install');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal((await response.text()).includes('synthetic'), false);
});
