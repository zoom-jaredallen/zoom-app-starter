import type { SimulatorTraceEntry, ZoomPreviewScenario } from './types';
import { isSimulatorErrorCode } from './errors';

export const SIMULATOR_TRACE_MAX_ENTRIES = 500;
export const SIMULATOR_TRACE_MAX_BYTES = 16 * 1024;
const sensitiveKey = /zoomclientsecret|clientsecret|clientid|accesstoken|refreshtoken|authorization|password|accountid|codechallenge|codeverifier|^code$|^context$/i;

export function sanitizeTraceValue(value: unknown): unknown {
  const seen = new WeakSet<object>();
  let nodes = 0;
  function visit(item: unknown, depth: number): unknown {
    if (++nodes > 2048 || depth > 24) return '[TRUNCATED]';
    if (item === null || typeof item === 'boolean') return item;
    if (typeof item === 'number') return Number.isFinite(item) ? item : '[NONFINITE]';
    if (typeof item === 'string') return item.slice(0, SIMULATOR_TRACE_MAX_BYTES + 1);
    if (typeof item !== 'object') return '[UNSERIALIZABLE]';
    if (seen.has(item)) return '[CIRCULAR]';
    seen.add(item);
    if (Array.isArray(item)) return item.slice(0, 2048).map((child) => visit(child, depth + 1));
    return Object.fromEntries(Object.entries(item).slice(0, 2048).map(([key, child]) => {
      const normalized = key.replace(/[^a-z0-9]/gi, '').toLowerCase();
      const safeCode = normalized === 'code' && isSimulatorErrorCode(child);
      return [key, sensitiveKey.test(normalized) && !safeCode ? '[REDACTED]' : visit(child, depth + 1)];
    }));
  }
  try {
    const sanitized = visit(value, 0);
    return new TextEncoder().encode(JSON.stringify(sanitized)).length <= SIMULATOR_TRACE_MAX_BYTES
      ? sanitized : { truncated: true, limitBytes: SIMULATOR_TRACE_MAX_BYTES };
  } catch {
    return '[UNSERIALIZABLE]';
  }
}
export function createSimulatorTrace(scenario: () => ZoomPreviewScenario,
  onTrace?: (entry: SimulatorTraceEntry) => void) {
  let sequence = 0;
  let entries: SimulatorTraceEntry[] = [];
  function record(type: SimulatorTraceEntry['type'], api: string, data: unknown) {
    const current = scenario();
    const base = { sequence: ++sequence, scenarioId: current.id, scenarioVersion: current.version,
      simulatorVersion: 1 as const, sdkPackageVersion: current.sdkPackageVersion,
      sdkConfigVersion: current.sdkConfigVersion, api };
    const value = sanitizeTraceValue(data);
    const entry: SimulatorTraceEntry = type === 'call' ? { ...base, type, args: value }
      : type === 'result' ? { ...base, type, result: value }
      : type === 'event' ? { ...base, type, payload: value } : { ...base, type, error: value };
    entries.push(entry);
    if (entries.length > SIMULATOR_TRACE_MAX_ENTRIES) entries.shift();
    try { onTrace?.(structuredClone(entry)); } catch { /* Trace consumers cannot change SDK behavior. */ }
  }
  return {
    record,
    snapshot: () => structuredClone(entries),
    clear: () => { entries = []; },
    reset: () => { entries = []; sequence = 0; },
  };
}
