import type { PreviewCommand } from './protocol';
import type { ZoomSdkSimulatorController } from '../zoom/simulator/types';
import { getZoomPreviewScenario } from '../zoom/simulator/scenarios';

export type PreviewBridgeController = Pick<ZoomSdkSimulatorController,
  'selectScenario' | 'reset' | 'advance' | 'emit' | 'setView' | 'setTheme' |
  'snapshot' | 'clearTrace' | 'onChange'>;

export function dispatchPreviewCommand(controller: PreviewBridgeController, command: PreviewCommand): void {
  switch (command.type) {
    case 'preview.initialize':
      if (command.payload.scenarioId) controller.selectScenario(getZoomPreviewScenario(command.payload.scenarioId));
      if (command.payload.view) controller.setView(command.payload.view);
      if (command.payload.theme) controller.setTheme(command.payload.theme);
      return;
    case 'scenario.select': controller.selectScenario(getZoomPreviewScenario(command.payload.scenarioId)); return;
    case 'scenario.reset': controller.reset(); return;
    case 'scenario.advance': controller.advance(); return;
    case 'event.emit':
      if (command.expectedEngagementId !== undefined &&
        controller.snapshot().activeEngagementId !== command.expectedEngagementId) {
        throw new Error('Preview engagement changed before the action was applied');
      }
      controller.emit(command.payload.event, command.payload.payload); return;
    case 'viewport.set': controller.setView(command.payload.view); return;
    case 'theme.set': controller.setTheme(command.payload.theme); return;
    case 'trace.clear': controller.clearTrace(); return;
    case 'snapshot.request': return;
  }
}
