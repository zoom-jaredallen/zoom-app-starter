import { test, expect, type APIRequestContext } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { warmBrowserRoutes, type StartupReport } from './helpers/browserStartup';

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing test server port');
  return `http://127.0.0.1:${address.port}`;
}

async function close(server: Server) {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test('startup warms shell and actual app before interactions with no request retry', async ({ request }) => {
  const paths: string[] = [];
  const options: { maxRetries?: number; maxRedirects?: number; timeout?: number }[] = [];
  const server = createServer((req, res) => { paths.push(req.url!); res.end('<html>Compiled</html>'); });
  const origin = await listen(server);
  const client: Pick<APIRequestContext, 'get'> = { get: async (url, input) => {
    options.push(input!); return request.get(url, input);
  } };
  const report: StartupReport = { budgetMs: 5_000, elapsedMs: 0, ok: false, routes: [] };
  try {
    await warmBrowserRoutes(client, origin, ['/__zoom-preview', '/'], report);
    expect(paths).toEqual(['/__zoom-preview', '/']);
    expect(report.ok).toBe(true);
    expect(report.routes.map((route) => route.status)).toEqual([200, 200]);
    expect(options.every((option) => option.maxRetries === 0 && option.maxRedirects === 0)).toBe(true);
  } finally { await close(server); }
});

test('a genuine compile failure stops startup immediately and retains failed route evidence', async ({ request }) => {
  let requests = 0;
  const server = createServer((_req, res) => { requests++; res.writeHead(500); res.end('Synthetic compilation failure'); });
  const origin = await listen(server);
  const report: StartupReport = { budgetMs: 5_000, elapsedMs: 0, ok: false, routes: [] };
  try {
    await expect(warmBrowserRoutes(request, origin, ['/__zoom-preview', '/'], report)).rejects.toThrow('HTTP 500');
    expect(requests).toBe(1);
    expect(report.ok).toBe(false);
    expect(report.routes).toMatchObject([{ path: '/__zoom-preview', status: 500 }]);
  } finally { await close(server); }
});

test('warm routes share one bounded startup budget instead of resetting it per route', async ({ request }) => {
  let clock = 0;
  const paths: string[] = [];
  const server = createServer((req, res) => { paths.push(req.url!); clock += 40; res.end('compiled'); });
  const origin = await listen(server);
  const timeouts: (number | undefined)[] = [];
  const client: Pick<APIRequestContext, 'get'> = { get: async (url, options) => {
    timeouts.push(options?.timeout); return request.get(url, { ...options, timeout: 5_000 });
  } };
  const report: StartupReport = { budgetMs: 70, elapsedMs: 0, ok: false, routes: [] };
  try {
    await expect(warmBrowserRoutes(client, origin, ['/shell', '/app', '/never'], report, () => clock))
      .rejects.toThrow('budget exhausted');
    expect(paths).toEqual(['/shell', '/app']);
    expect(timeouts).toEqual([70, 30]);
    expect(report.elapsedMs).toBe(80);
    expect(report.ok).toBe(false);
  } finally { await close(server); }
});
