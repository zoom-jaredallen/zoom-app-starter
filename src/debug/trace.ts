const SENSITIVE_KEY = /authorization|cookie|secret|token|password|client_secret|refresh/i;

export function createTraceId(prefix = 'zoom-app'): string {
  const random = crypto.getRandomValues(new Uint8Array(8));
  const suffix = Array.from(random, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36)}-${suffix}`;
}

export function getRequestTraceId(headers: Headers): string {
  return headers.get('x-trace-id') ?? createTraceId();
}

export function sanitizeError(error: unknown) {
  return {
    name: error instanceof Error ? error.name : 'Error',
    message: error instanceof Error ? error.message : String(error),
  };
}

export function sanitizePayload(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return '[MaxDepth]';
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayload(item, depth + 1));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const output: Record<string, unknown> = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    output[key] = SENSITIVE_KEY.test(key) ? '[Redacted]' : sanitizePayload(nestedValue, depth + 1);
  }
  return output;
}

export function logInfo(traceId: string, event: string, details: Record<string, unknown> = {}) {
  console.info(
    JSON.stringify({
      level: 'info',
      traceId,
      event,
      ...(sanitizePayload(details) as Record<string, unknown>),
    }),
  );
}

export function logError(traceId: string, event: string, error: unknown, details: Record<string, unknown> = {}) {
  console.error(
    JSON.stringify({
      level: 'error',
      traceId,
      event,
      error: sanitizeError(error),
      ...(sanitizePayload(details) as Record<string, unknown>),
    }),
  );
}
