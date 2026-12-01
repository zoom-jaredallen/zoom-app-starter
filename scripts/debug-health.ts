const baseUrl = process.env.APP_URL ?? 'http://127.0.0.1:3000';
const traceId = process.env.TRACE_ID ?? `debug-${Date.now().toString(36)}`;

void main();

async function main() {
  const response = await fetch(new URL('/api/debug/health', baseUrl), {
    headers: {
      'x-trace-id': traceId,
    },
  });
  const body = await response.text();

  process.stdout.write(
    `${JSON.stringify(
      {
        ok: response.ok,
        status: response.status,
        traceId: response.headers.get('x-trace-id'),
        body: parseJson(body),
      },
      null,
      2,
    )}\n`,
  );

  process.exit(response.ok ? 0 : 1);
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
