import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { SIMULATOR_SUPPORTED_APIS } from '../../src/zoom/simulator/coverage';
import { ZOOM_APPS_SDK_CONFIG_VERSION } from '../../src/zoom/sdkContext';

export const config = { version: ZOOM_APPS_SDK_CONFIG_VERSION,
  capabilities: [...SIMULATOR_SUPPORTED_APIS] } as const;
export const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));
export async function configured(id = 'zcc-inbound-voice-active') {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario(id) });
  await controller.sdk.config({ ...config, capabilities: [...config.capabilities] });
  return controller;
}
