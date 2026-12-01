import type { PreviewActionContext } from '../../src/preview/previewActions';
import { SimulatorSnapshotSchema } from '../../src/preview/protocol';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';

export async function readyPreviewContext(scenarioId = 'zcc-inbound-voice-active'): Promise<PreviewActionContext> {
  const scenario = getZoomPreviewScenario(scenarioId);
  const controller = createZoomSdkSimulator({ scenario });
  try {
    await controller.sdk.config({ version: scenario.sdkConfigVersion, capabilities: scenario.supportedApis });
    return { snapshot: SimulatorSnapshotSchema.parse(structuredClone(controller.snapshot())),
      connected: true, busy: false };
  } finally { controller.dispose(); }
}
