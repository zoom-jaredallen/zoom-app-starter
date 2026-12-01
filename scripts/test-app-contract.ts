import assert from 'node:assert/strict';
import packageJson from '../package.json' with { type: 'json' };
import contractJson from '../zoom-app.contract.json' with { type: 'json' };
import { ZOOM_APP_CAPABILITIES } from '../src/zoom/sdkContext';
import { validateZoomAppContract } from '../src/zoom/appContract';

const contract = validateZoomAppContract(contractJson);

assert.equal(contract.version, '1.0');
assert.equal(contract.marketplace.appManagement, 'development');
assert.equal(contract.marketplace.appType, 'general');
assert.equal(contract.marketplace.usage, 'USER_OPERATION');
assert.ok(contract.surface.products.includes(contract.surface.primary));
assert.equal(contract.sdk.requiredApis.includes('promptAuthorize'), false);
assert.deepEqual([...contract.sdk.requiredApis, ...contract.sdk.optionalApis.filter((api) => api !== 'promptAuthorize')]
  .filter((api) => contract.oauth.flow !== 'none' || !['authorize', 'onAuthorized', 'promptAuthorize'].includes(api)), ZOOM_APP_CAPABILITIES);
assert.ok(packageJson.scripts.check.includes('validate:contract'));

const noOAuth = structuredClone(contractJson);
Object.assign(noOAuth.oauth, { flow: 'none', scopes: [] });
assert.equal(validateZoomAppContract(noOAuth).oauth.flow, 'none');
assert.throws(() => validateZoomAppContract({ ...noOAuth, oauth: { ...noOAuth.oauth, scopes: ['user:read:email'] } }));
assert.throws(() => validateZoomAppContract({ ...noOAuth, oauth: { ...noOAuth.oauth, flow: 'in-client-pkce' } }));

console.log('Zoom app contract tests passed.');
