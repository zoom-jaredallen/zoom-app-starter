import { ZoomPreviewScenarioSchema } from './schema';
import { SimulatorError, type SimulatorErrorCode } from './errors';
import { createSimulatorTrace } from './trace';
import { createSimulatorEventBus } from './eventBus';
import { SIMULATOR_SUPPORTED_APIS } from './coverage';
import { validateResponse } from './responseSchemas';
import type { SimulatorConfigState, SimulatorSnapshot, SimulatorTraceEntry, ZoomPreviewScenario } from './types';

export class SimulatorRuntime {
  initial: ZoomPreviewScenario;
  state: ZoomPreviewScenario;
  configState: SimulatorConfigState = { status: 'unconfigured', capabilities: [], unsupportedApis: [] };
  transition = 0;
  disposed = false;
  private generation = 0;
  private pending = new Set<() => void>();
  private listeners = new Set<() => void>();
  readonly trace;
  readonly bus;
  constructor(scenario: ZoomPreviewScenario, onTrace?: (entry: SimulatorTraceEntry) => void) {
    this.initial = ZoomPreviewScenarioSchema.parse(structuredClone(scenario));
    this.state = structuredClone(this.initial);
    this.trace = createSimulatorTrace(() => this.state, onTrace);
    this.bus = createSimulatorEventBus((api) => {
      this.trace.record('error', api, new SimulatorError('SIMULATOR_LISTENER_ERROR', api).toJSON());
    });
  }
  changed() {
    for (const listener of [...this.listeners]) {
      try { listener(); } catch { /* Observers cannot interrupt state changes. */ }
    }
  }
  onChange(listener: () => void) {
    this.checkAlive('onChange');
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  checkAlive(api: string) {
    if (this.disposed) throw new SimulatorError('SIMULATOR_DISPOSED', api);
  }
  fail(api: string, code: SimulatorErrorCode): never {
    const error = new SimulatorError(code, api);
    this.trace.record('error', api, error.toJSON());
    this.changed();
    throw error;
  }
  supported(api: string) {
    return SIMULATOR_SUPPORTED_APIS.includes(api as never) &&
      this.state.supportedApis.includes(api as never) && !this.state.unsupportedApis.includes(api as never);
  }
  allowed(api: string) {
    return !this.disposed && this.configState.status === 'ready' &&
      this.configState.capabilities.includes(api) && this.supported(api);
  }
  check(api: string, registration = false) {
    this.checkAlive(api);
    if (!registration && this.configState.status !== 'ready') this.fail(api, 'SIMULATOR_NOT_CONFIGURED');
    if (!this.supported(api)) this.fail(api, 'SIMULATOR_UNSUPPORTED_API');
    if (this.configState.status === 'ready' && !this.configState.capabilities.includes(api)) {
      this.fail(api, 'SIMULATOR_CAPABILITY_NOT_REQUESTED');
    }
  }
  async call<T>(api: string, args: unknown, read: () => T, commit?: (value: T) => void): Promise<T> {
    const epoch = this.generation;
    this.trace.record('call', api, args);
    this.changed();
    try {
      if (api === 'config') this.checkAlive(api); else this.check(api);
      const behavior = structuredClone(this.state.methodBehaviors[api as keyof typeof this.state.methodBehaviors]);
      // Capture the requested engagement and data before waiting for any artificial latency.
      const normal = structuredClone(read());
      const candidate = behavior && 'value' in behavior && behavior.value !== undefined ? behavior.value : normal;
      const value = behavior?.kind === 'malformed' ? candidate : validateResponse(api, candidate, args);
      if (behavior?.kind === 'timeout' || (behavior && 'latencyMs' in behavior && behavior.latencyMs)) {
        await this.wait(api, behavior.kind === 'timeout' ? undefined : behavior.latencyMs);
      }
      if (epoch !== this.generation) throw new SimulatorError('SIMULATOR_CANCELLED', api);
      if (behavior?.kind === 'reject') throw new SimulatorError('SIMULATOR_SCENARIO_REJECTION', api);
      // Only the malformed fixture path intentionally violates the SDK's response contract.
      const response = structuredClone(value) as T;
      if (behavior?.kind !== 'malformed') commit?.(response);
      this.trace.record('result', api, response);
      this.changed();
      return structuredClone(response);
    } catch (error) {
      const safe = error instanceof SimulatorError ? error : new SimulatorError('SIMULATOR_INVALID_INPUT', api);
      if (epoch === this.generation) {
        this.trace.record('error', api, safe.toJSON());
        if (api === 'config') this.configState = { ...this.configState, status: 'error', error: safe.toJSON() };
        this.changed();
      }
      throw safe;
    }
  }
  private wait(api: string, delay?: number): Promise<void> {
    return new Promise((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const cancel = () => { clearTimeout(timer); this.pending.delete(cancel);
        reject(new SimulatorError('SIMULATOR_CANCELLED', api)); };
      this.pending.add(cancel);
      if (delay !== undefined) timer = setTimeout(() => { this.pending.delete(cancel); resolve(); }, delay);
    });
  }
  restart(scenario: ZoomPreviewScenario = this.initial) {
    this.checkAlive('reset');
    const parsed = ZoomPreviewScenarioSchema.parse(structuredClone(scenario));
    this.generation++;
    for (const cancel of [...this.pending]) cancel();
    this.bus.invalidate();
    this.initial = parsed;
    this.state = structuredClone(parsed);
    this.configState = { status: 'unconfigured', capabilities: [], unsupportedApis: [] };
    this.transition = 0;
    this.trace.reset();
    this.changed();
  }
  snapshot(): SimulatorSnapshot {
    const s = this.state;
    return structuredClone({ scenarioId: s.id, version: s.version, protocolVersion: s.protocolVersion,
      simulatorVersion: 1, sdkPackageVersion: s.sdkPackageVersion, sdkConfigVersion: s.sdkConfigVersion,
      runningContext: s.runningContext, activeEngagementId: s.activeEngagementId,
      view: s.view, theme: s.theme, configState: this.configState, engagements: s.engagements,
      user: s.user, trace: this.trace.snapshot() });
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.generation++;
    for (const cancel of [...this.pending]) cancel();
    this.bus.dispose();
    this.listeners.clear();
  }
}
