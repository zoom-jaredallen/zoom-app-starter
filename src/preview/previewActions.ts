import type { PreviewSnapshot } from './previewClient';
import { BUILT_IN_ZOOM_SCENARIOS } from '../zoom/simulator/scenarios';
import type { SimulatorEventName } from '../zoom/simulator/types';

export type PreviewActionContext = { snapshot: PreviewSnapshot | null; connected: boolean; busy: boolean; resetIdentity?: number };
export type PreviewAvailability = { enabled: true } | { enabled: false; reason: string };
export type PreviewActionResult = { ok: true; snapshot: PreviewSnapshot } |
  { ok: false; reason: 'unavailable' | 'busy' | 'failed' | 'superseded'; message: string };

export function getPreviewEventAvailability(context: PreviewActionContext,
  eventName: SimulatorEventName): PreviewAvailability {
  const { snapshot, connected, busy } = context;
  if (!connected) return { enabled: false, reason: 'Preview bridge is disconnected' };
  if (busy) return { enabled: false, reason: 'A preview action is pending' };
  if (!snapshot) return { enabled: false, reason: 'Preview snapshot is unavailable' };
  if (snapshot.configState.status !== 'ready') {
    return { enabled: false, reason: `SDK configuration is ${snapshot.configState.status}` };
  }
  const catalog = Object.hasOwn(BUILT_IN_ZOOM_SCENARIOS, snapshot.scenarioId)
    ? BUILT_IN_ZOOM_SCENARIOS[snapshot.scenarioId] : null;
  if (!catalog || !catalog.supportedApis.includes(eventName) || catalog.unsupportedApis.includes(eventName) ||
    snapshot.configState.unsupportedApis.includes(eventName)) {
    return { enabled: false, reason: `${eventName} is unsupported` };
  }
  if (!snapshot.configState.capabilities.includes(eventName)) {
    return { enabled: false, reason: `${eventName} capability was not requested` };
  }
  return { enabled: true };
}
