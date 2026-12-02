import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium, expect, type Browser } from '@playwright/test';

// A separate optimized build prevents dev-only route behavior from certifying production.
async function runProductionGate() {
const reserve = createServer();
reserve.listen(0, '127.0.0.1');
await once(reserve, 'listening');
const address = reserve.address();
assert(address && typeof address !== 'string');
const port = address.port;
await new Promise<void>((done, reject) => reserve.close((error) => error ? reject(error) : done()));
const dist = `.next-task7-production-${port}`;
const evidence = resolve(process.env.TASK7_EVIDENCE_DIR ?? '/tmp/zoom-task7-production');
await mkdir(evidence, { recursive: true });
const next = createRequire(import.meta.url).resolve('next/dist/bin/next');
const env = { ...process.env, ZOOM_NEXT_DIST_DIR: dist, ZOOM_PREVIEW_MODE: 'false',
  NEXT_PUBLIC_ZOOM_PREVIEW_MODE: 'true', NEXT_PUBLIC_ZOOM_MOCK_MODE: 'false', NEXT_PUBLIC_DEBUG_ZOOM_APP: 'true' };
const build = spawn(process.execPath, [next, 'build'], { env, stdio: 'inherit' });
const [built] = await once(build, 'exit');
assert.equal(built, 0, 'isolated optimized build must succeed');
const server = spawn(process.execPath, [next, 'start', '--hostname', '127.0.0.1', '--port', String(port)],
  { env, stdio: ['ignore', 'pipe', 'pipe'] });
const exited = once(server, 'exit');
let output = '';
server.stdout.on('data', (chunk: Buffer) => { output += chunk; process.stdout.write(chunk); });
server.stderr.on('data', (chunk: Buffer) => { output += chunk; process.stderr.write(chunk); });
let browser: Browser | undefined;
try {
  browser = await chromium.launch();
  await new Promise<void>((done, reject) => {
    const timeout = setTimeout(() => reject(new Error('Optimized server did not become ready')), 120_000);
    function inspect() { if (/Ready in/.test(output)) { clearTimeout(timeout); done(); } }
    server.stdout.on('data', inspect);
    void exited.then(() => { clearTimeout(timeout); reject(new Error('Optimized server exited before readiness')); });
    inspect();
  });
  const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}`, viewport: { width: 390, height: 720 } });
  const forbidden: string[] = [];
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (/^\/api\/zoom\/(?:oauth(?:\/|$)|me(?:\/|$))/.test(url.pathname) || /(?:^|\.)zoom\.(?:us|com)$/.test(url.hostname)) {
      forbidden.push(`${route.request().method()} ${url.origin}${url.pathname}`);
      await route.abort('blockedbyclient');
    } else await route.continue();
  });
  const page = await context.newPage();
  for (const path of ['/__zoom-preview', '/__zoom-preview?zoomPreview=1&previewMode=true']) {
    assert.equal((await page.goto(path))!.status(), 404);
    await expect(page.getByText('Simulated Zoom environment')).toHaveCount(0);
  }
  const config = await context.request.get('/api/zoom/config?zoomPreview=1&previewMode=true',
    { headers: { 'x-trace-id': 'trace-task7-production' } });
  assert.equal(config.status(), 200);
  assert.equal(config.headers()['x-trace-id'], 'trace-task7-production');
  assert.match(config.headers()['cache-control'], /no-store/);
  const data = await config.json();
  assert.equal(data.previewMode, false); assert.equal(data.mockMode, false);
  const response = (await page.goto('/?zoomPreview=1&scenario=zcc-inbound-voice-active'))!;
  assert.equal(response.status(), 200);
  const headers = response.headers();
  assert.equal(headers['strict-transport-security'], 'max-age=31536000; includeSubDomains');
  assert.equal(headers['x-content-type-options'], 'nosniff');
  assert.equal(headers['referrer-policy'], 'no-referrer');
  assert.equal(headers['content-security-policy'], [
    "default-src 'self'", "base-uri 'self'", "form-action 'self'",
    "frame-ancestors 'self' https://*.zoom.us https://*.zoom.com", "object-src 'none'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:", "font-src 'self' data:",
    "connect-src 'self' https://*.zoom.us https://*.zoom.com https://api.zoom.us",
    "media-src 'self' data: blob:", "worker-src 'self' blob:", "manifest-src 'self'",
  ].join('; '));
  await expect(page.getByTestId('zoom-surface-root')).toBeVisible();
  await page.screenshot({ path: resolve(evidence, 'production-app.png') });
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  await expect(page.getByRole('dialog', { name: 'Debug diagnostics' })
    .getByText('The Zoom Apps SDK is not supported by this browser')).toBeVisible();
  await expect(page.getByTestId('zoom-preview-shell')).toHaveCount(0);
  assert.deepEqual(forbidden, []);
  await page.screenshot({ path: resolve(evidence, 'production-real-sdk.png') });
  const result = { port, dist, serverPreview: false, publicPreview: true, mock: false,
    previewRoutes: [404, 404], realSdkBrowserError: true, productShellVisible: true, securityHeaders: 'unchanged', forbiddenRequests: forbidden };
  await writeFile(resolve(evidence, 'gate.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
  await context.close();
} finally {
  await browser?.close();
  if (server.exitCode === null) server.kill('SIGTERM');
  await exited;
  await writeFile(resolve(evidence, 'server.log'), output);
}
}

void runProductionGate().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
