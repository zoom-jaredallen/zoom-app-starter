import type { z } from 'zod';
import type { ZoomPreviewScenarioSchema, ScenarioTransitionSchema, ScenarioMethodBehaviorSchema } from './schema';
import type { ZoomSdkModule } from '../sdkContext';
import type { SIMULATOR_METHODS, SIMULATOR_EVENTS, SIMULATOR_UNSUPPORTED_METHODS,
  SIMULATOR_UNSUPPORTED_EVENTS } from './coverage';
import type { SimulatorEventName } from './eventSchemas';

export type ZoomPreviewScenario = z.infer<typeof ZoomPreviewScenarioSchema>;
export type ScenarioTransition = z.infer<typeof ScenarioTransitionSchema>;
export type ScenarioMethodBehavior = z.infer<typeof ScenarioMethodBehaviorSchema>;
export type { SimulatorEvent, SimulatorEventName } from './eventSchemas';

export type ZoomSimulatorSdk = Pick<ZoomSdkModule,
  (typeof SIMULATOR_METHODS)[number] | (typeof SIMULATOR_EVENTS)[number] |
  (typeof SIMULATOR_UNSUPPORTED_METHODS)[number] | (typeof SIMULATOR_UNSUPPORTED_EVENTS)[number] |
  'addEventListener' | 'removeEventListener' | 'on' | 'off'>;
export type SimulatorSdk = ZoomSimulatorSdk;
export type SimulatorConfigState = {
  status: 'unconfigured' | 'configuring' | 'ready' | 'error';
  capabilities: string[];
  unsupportedApis: string[];
  version?: string;
  error?: { code: string; api: string; message: string };
};
type TraceBase = {
  sequence: number;
  scenarioId: string;
  scenarioVersion: 1;
  simulatorVersion: 1;
  sdkPackageVersion: '0.16.41';
  sdkConfigVersion: string;
  api: string;
};
export type SimulatorTraceEntry = TraceBase & (
  { type: 'call'; args: unknown } | { type: 'result'; result: unknown } |
  { type: 'event'; payload: unknown } | { type: 'error'; error: unknown }
);
export type SimulatorSnapshot = {
  scenarioId: string;
  version: 1;
  protocolVersion: 1;
  simulatorVersion: 1;
  sdkPackageVersion: '0.16.41';
  sdkConfigVersion: string;
  runningContext: ZoomPreviewScenario['runningContext'];
  activeEngagementId: string | null;
  view: ZoomPreviewScenario['view'];
  theme: ZoomPreviewScenario['theme'];
  configState: SimulatorConfigState;
  engagements: ZoomPreviewScenario['engagements'];
  user: ZoomPreviewScenario['user'];
  trace: SimulatorTraceEntry[];
};
export interface ZoomSdkSimulatorController {
  sdk: ZoomSimulatorSdk;
  selectScenario(scenario: ZoomPreviewScenario | string): void;
  reset(): void;
  advance(): SimulatorSnapshot;
  emit(event: SimulatorEventName, payload: unknown, engagementId?: string): void;
  setView(view: SimulatorSnapshot['view']): void;
  setTheme(theme: SimulatorSnapshot['theme']): void;
  snapshot(): SimulatorSnapshot;
  clearTrace(): void;
  onChange(listener: () => void): () => void;
  dispose(): void;
}
