import assert from 'node:assert/strict';
import {genericSdkContext} from '../tests/helpers/genericSdk';
import { createZoomSdkSimulator } from '../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../src/zoom/simulator/scenarios';

async function main() {
  const {registerZoomSdkRefreshHandlers,ZOOM_APP_CAPABILITIES}=await genericSdkContext();
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-wrap-up') });
  await controller.sdk.config({ version: '0.16', capabilities: ZOOM_APP_CAPABILITIES });
  let refreshes = 0;
  const cleanup = registerZoomSdkRefreshHandlers(controller.sdk, () => { refreshes++; });
  controller.advance();
  await Promise.resolve();
  assert.equal(refreshes, 1);
  assert.doesNotThrow(cleanup, 'unsupported Phone event must not break ZCC cleanup');
  controller.advance();
  await Promise.resolve();
  assert.equal(refreshes, 1, 'cleaned listeners must not refresh');
  controller.dispose();
  console.log('Preview listener cleanup passed.');
}
void main();
