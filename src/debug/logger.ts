type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type LogSink = (entry: Record<string, unknown>) => void;

export function createTraceLogger(input: { traceId: string; sink?: LogSink }) {
  const sink = input.sink ?? ((entry) => console.log(JSON.stringify(entry)));

  function write(level: LogLevel, event: string, fields: Record<string, unknown> = {}) {
    sink({ level, traceId: input.traceId, event, ...fields });
  }

  return {
    debug: (event: string, fields?: Record<string, unknown>) => write('debug', event, fields),
    info: (event: string, fields?: Record<string, unknown>) => write('info', event, fields),
    warn: (event: string, fields?: Record<string, unknown>) => write('warn', event, fields),
    error: (event: string, fields?: Record<string, unknown>) => write('error', event, fields),
  };
}
