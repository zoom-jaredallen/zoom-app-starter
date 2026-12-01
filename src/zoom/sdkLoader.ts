import type { ZoomSdkClient, ZoomSdkModule } from './sdkContext';
import type { ZoomSdkSimulatorController } from './simulator/types';

declare global {
  interface Window {
    zoomSdk?: ZoomSdkModule;
  }
}

export async function loadZoomSdk(
  options: { previewMode?: boolean; scenarioId?: string } = {},
): Promise<{ zoomSdk: ZoomSdkClient; previewController?: ZoomSdkSimulatorController }> {
  if (options.previewMode) {
    const [{ createZoomSdkSimulator }, { getZoomPreviewScenario }] = await Promise.all([
      import('./simulator/createSimulator'),
      import('./simulator/scenarios'),
    ]);
    const previewController = createZoomSdkSimulator({
      scenario: getZoomPreviewScenario(options.scenarioId ?? 'zcc-inbound-voice-active'),
    });
    return { zoomSdk: previewController.sdk, previewController };
  }
  if (typeof window !== 'undefined' && window.zoomSdk) {
    return { zoomSdk: window.zoomSdk };
  }

  const sdkModule = await import('@zoom/appssdk');
  return { zoomSdk: sdkModule.default };
}
