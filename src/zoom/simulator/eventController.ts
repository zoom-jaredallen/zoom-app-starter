import { SimulatorEventSchema, type SimulatorEventName } from './eventSchemas';
import type { SimulatorRuntime } from './runtime';
import type { SimulatorEventHandler } from './eventBus';
import { SimulatorError } from './errors';
import { SIMULATOR_EVENTS, SIMULATOR_UNSUPPORTED_EVENTS } from './coverage';

export function createEventController(runtime: SimulatorRuntime) {
  function register(event: string, handler: SimulatorEventHandler) {
    if (!SIMULATOR_EVENTS.includes(event as never)) runtime.fail(event, 'SIMULATOR_UNSUPPORTED_API');
    if (typeof handler !== 'function') runtime.fail(event, 'SIMULATOR_INVALID_INPUT');
    runtime.check(event, true);
    runtime.bus.add(event, handler);
  }
  function emit(name: SimulatorEventName, payload: unknown, engagementId?: string) {
    runtime.checkAlive('emit');
    const parsed = SimulatorEventSchema.safeParse({ event: name, payload });
    if (!parsed.success) runtime.fail('emit', 'SIMULATOR_INVALID_INPUT');
    const event = parsed.data;
    if (!runtime.supported(event.event)) runtime.fail(event.event, 'SIMULATOR_UNSUPPORTED_API');
    const s = runtime.state;
    function known(id: string | null) {
      if (!id || !Object.hasOwn(s.engagements, id)) runtime.fail(name, 'SIMULATOR_UNKNOWN_ENGAGEMENT');
      return s.engagements[id];
    }
    switch (event.event) {
      case 'onRunningContextChange': s.runningContext = event.payload.runningContext; break;
      case 'onMyUserContextChange':
        s.user = { ...s.user, role: event.payload.role, screenName: event.payload.screenName }; break;
      case 'onEngagementContextChange': {
        const context = event.payload.engagementContext;
        known(context.engagementId).context = structuredClone(context);
        s.activeEngagementId = context.engagementId;
        break;
      }
      case 'onEngagementStatusChange': {
        const status = event.payload.engagementStatus;
        const engagement = known(status.engagementId);
        engagement.status = { ...engagement.status, ...structuredClone(status) };
        if (status.state === 'end' && s.activeEngagementId === status.engagementId) s.activeEngagementId = null;
        break;
      }
      case 'onEngagementVariableValueChange': {
        const engagement = known(engagementId ?? s.activeEngagementId);
        const variables = new Map(engagement.variables.map((v) => [v.id, v]));
        for (const variable of event.payload.variables) {
          variables.set(variable.id, { ...variables.get(variable.id), ...structuredClone(variable) });
        }
        engagement.variables = [...variables.values()];
        break;
      }
      case 'onAuthorized':
        if (event.payload.result) s.user.status = 'authorized';
        break;
    }
    runtime.trace.record('event', name, event.payload);
    runtime.bus.emit(event, () => runtime.allowed(name));
    runtime.changed();
  }
  function remove(event: string, handler: SimulatorEventHandler) {
    if (SIMULATOR_UNSUPPORTED_EVENTS.includes(event as never)) return;
    if (!SIMULATOR_EVENTS.includes(event as never)) throw new SimulatorError('SIMULATOR_UNSUPPORTED_API', event);
    runtime.bus.remove(event, handler);
  }
  return { register, emit, remove };
}
