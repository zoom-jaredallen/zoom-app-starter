import type { SimulatorEvent } from './eventSchemas';

export type SimulatorEventHandler = (payload: never) => unknown;
export function createSimulatorEventBus(onError: (api: string) => void) {
  const listeners = new Map<string, Set<SimulatorEventHandler>>();
  let generation = 0;
  return {
    add(event: string, listener: SimulatorEventHandler) {
      const handlers = listeners.get(event) ?? new Set<SimulatorEventHandler>();
      handlers.add(listener);
      listeners.set(event, handlers);
    },
    remove(event: string, listener: SimulatorEventHandler) { listeners.get(event)?.delete(listener); },
    emit(event: SimulatorEvent, allowed: () => boolean) {
      const epoch = generation;
      const handlers = [...(listeners.get(event.event) ?? [])];
      const payload = structuredClone(event.payload);
      queueMicrotask(() => {
        if (epoch !== generation || !allowed()) return;
        for (const handler of handlers) {
          if (epoch !== generation || !allowed()) break;
          if (!listeners.get(event.event)?.has(handler)) continue;
          try {
            const result = handler(structuredClone(payload) as never);
            if (result instanceof Promise) void result.catch(() => {
              if (epoch === generation) onError(event.event);
            });
          } catch { onError(event.event); }
        }
      });
    },
    invalidate() { generation++; },
    dispose() { generation++; listeners.clear(); },
  };
}
