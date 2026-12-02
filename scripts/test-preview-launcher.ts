import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { parseOptions, previewUrl } from './previewLauncher/options';
import { BUILT_IN_ZOOM_SCENARIOS } from '../src/zoom/simulator/scenarios';

const filename = fileURLToPath(import.meta.url);
const scripts = new URL('./', import.meta.url);
const children: ChildProcess[] = [];
const serverPids: number[] = [];

async function waitFor(check: () => boolean, timeout = 20_000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    assert.ok(Date.now() < deadline, 'Launcher condition timed out');
    await delay(25);
  }
}

function start(args: string[] = [], kind = 'ready', { real = false, preferredPort = 0 } = {}) {
  const entry = real ? fileURLToPath(new URL('launch-zoom-preview.ts', scripts)) : filename;
  const child = spawn(process.execPath, ['--import', 'tsx', entry, ...(real ? [] : ['--fixture']), ...args], {
    cwd: fileURLToPath(new URL('../', scripts)),
    env: { ...process.env, TEST_PREVIEW_KIND: kind, TEST_PREVIEW_PORT: String(preferredPort) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  const result = { child, stdout: '', stderr: '', code: null as number | null, closed: false };
  child.stdout.on('data', (chunk) => { result.stdout += chunk; });
  child.stderr.on('data', (chunk) => {
    result.stderr += chunk;
    for (const match of result.stderr.matchAll(/(?:server|worker)-pid:(\d+)/g)) {
      const pid = Number(match[1]);
      if (!serverPids.includes(pid)) serverPids.push(pid);
    }
  });
  child.on('close', (code) => { result.code = code; result.closed = true; });
  return result;
}

async function fixture() {
  const { launchPreview } = await import('./previewLauncher/launch');
  const options = parseOptions(process.argv.slice(3), Object.keys(BUILT_IN_ZOOM_SCENARIOS));
  if (!options.explicitPort) options.port = Number(process.env.TEST_PREVIEW_PORT ?? 0);
  const kind = process.env.TEST_PREVIEW_KIND;
  const source = `
    const http = require('node:http'); const paths = [];
    console.log('child-stdout'); console.error('child-stderr');
    if (${JSON.stringify(kind)} === 'exit') process.exit(7);
    if (${JSON.stringify(kind)} === 'zero') process.exit(0);
    if (${JSON.stringify(kind)} === 'tree') {
      const worker = require('node:child_process').spawn(process.execPath,
        ['-e', "process.on('SIGTERM', () => {}); process.on('SIGINT', () => {}); console.error('worker-pid:' + process.pid); setInterval(() => {}, 1000)"],
        { stdio: ['ignore', 'ignore', 'pipe'] });
      worker.stderr.on('data', (chunk) => process.stderr.write(chunk));
    }
    const server = http.createServer((req, res) => {
      paths.push(new URL(req.url, 'http://localhost').pathname);
      if (${JSON.stringify(kind)} === 'hang') return;
      if (req.url === '/exit') { res.end(); setTimeout(() => process.exit(9), 10); return; }
      res.statusCode = ${['unready', 'signal', 'rawsignal'].includes(kind ?? '') ? 503 : kind === 'redirect' ? 302 : 200};
      if ((req.url === '/' && ${JSON.stringify(kind)} === 'app-unready') || (req.url === '/api/zoom/config' && ${JSON.stringify(kind)} === 'config-unready')) res.statusCode = 503;
      res.setHeader('Location', '/');
      res.end(JSON.stringify({ path: req.url, preview: process.env.ZOOM_PREVIEW_MODE,
        publicPreview: process.env.NEXT_PUBLIC_ZOOM_PREVIEW_MODE, distDir: process.env.ZOOM_NEXT_DIST_DIR, paths }));
    });
    process.on('SIGTERM', () => server.close(() => process.exit(0)));
    if (${JSON.stringify(kind)} !== 'rawsignal') process.on('SIGINT', () => server.close(() => process.exit(0)));
    server.listen(Number(process.argv[1]), '127.0.0.1', () => console.error('server-pid:' + process.pid));
  `;
  process.exitCode = await launchPreview(options, {
    command: (port) => ({ file: kind === 'missing-command' ? '/missing/next' : process.execPath,
      args: ['-e', source, String(port)] }),
    readinessTimeoutMs: ['ready', 'tree', 'exit', 'zero', 'signal', 'rawsignal'].includes(kind ?? '') ? 10_000 : 1_500,
    open: async (url) => { console.error(`opened:${url}`); },
  });
}

async function main() {
  await (await import('./test-preview-launcher-inherited-stdio')).testInheritedStdio();
  assert.ok(existsSync(new URL('launch-zoom-preview.ts', scripts)), 'Preview launcher is missing');
  const { selectPort } = await import('./previewLauncher/port');
  const { browserCommand } = await import('./previewLauncher/browser');
  const ids = Object.keys(BUILT_IN_ZOOM_SCENARIOS);
  assert.deepEqual(parseOptions([], ids), {
    scenario: 'zcc-inbound-voice-active', view: 'expanded', theme: 'system', port: 3030,
    explicitPort: false, open: false,
  });
  const all = parseOptions(['--scenario', 'zcc-wrap-up', '--view', 'collapsed',
    '--theme', 'dark', '--port', '65535', '--open'], ids);
  assert.deepEqual(all, { scenario: 'zcc-wrap-up', view: 'collapsed', theme: 'dark',
    port: 65535, explicitPort: true, open: true });
  for (const id of ids) assert.equal(parseOptions(['--scenario', id], ids).scenario, id);
  assert.equal(parseOptions(['--theme', 'light', '--port', '1'], ids).theme, 'light');
  for (const args of [['--scenario', 'missing'], ['--scenario', 'toString'], ['--view', 'wide'],
    ['--theme', 'auto'], ['--port'], ['--scenario'], ['--theme'], ['--view'], ['--wat'], ['stray'],
    ['--open', 'false'], ['--open', '--open'], ['--port', '4', '--port', '5']]) {
    assert.throws(() => parseOptions(args, ids), /Unknown|Invalid|Missing|Duplicate|Unexpected/);
  }
  for (const port of ['0', '65536', '-1', '2.5', '1e3', 'NaN', '3030abc', 'Infinity', ' 3', '']) {
    assert.throws(() => parseOptions(['--port', port], ids), /Invalid|Missing/);
  }
  const encoded = previewUrl({ ...all, scenario: 'a & b/?#' }, 4000);
  assert.equal(encoded, 'http://127.0.0.1:4000/__zoom-preview?scenario=a+%26+b%2F%3F%23&view=collapsed&theme=dark');
  for (const [platform, file, args] of [
    ['darwin', 'open', [encoded]], ['linux', 'xdg-open', [encoded]],
    ['win32', 'rundll32.exe', ['url.dll,FileProtocolHandler', encoded]],
  ] as const) assert.deepEqual(browserCommand(encoded, platform), { file, args: [...args] });
  assert.throws(() => browserCommand(encoded, 'aix'), /Unsupported/);

  const occupied = createServer().listen(0, '127.0.0.1');
  await once(occupied, 'listening');
  const preferredPort = (occupied.address() as AddressInfo).port;
  try {
    assert.notEqual(await selectPort(preferredPort, false), preferredPort);
    await assert.rejects(selectPort(preferredPort, true), { message: `Preview port ${preferredPort} is occupied; choose another --port` });
    const blocked = start(['--port', String(preferredPort)]);
    await waitFor(() => blocked.closed);
    assert.equal(blocked.code, 1); assert.equal(blocked.stdout, '');
    assert.match(blocked.stderr, /occupied/); assert.doesNotMatch(blocked.stderr, /child-stdout/);
    const running = start(['--view', 'collapsed', '--theme', 'dark', '--open'], 'ready', { preferredPort });
    await waitFor(() => running.stdout.includes('\n'));
    const ready = JSON.parse(running.stdout);
    assert.deepEqual(Object.keys(ready).sort(), ['event', 'pid', 'scenario', 'url']);
    assert.equal(ready.event, 'zoom-preview-ready');
    assert.equal(ready.scenario, 'zcc-inbound-voice-active');
    assert.ok(Number.isInteger(ready.pid) && ready.pid > 0);
    const url = new URL(ready.url);
    assert.equal(url.hostname, '127.0.0.1'); assert.notEqual(url.port, String(preferredPort));
    assert.equal(url.searchParams.get('view'), 'collapsed');
    assert.equal(url.searchParams.get('theme'), 'dark');
    const body = await (await fetch(ready.url)).json();
    assert.equal(body.preview, 'true'); assert.equal(body.publicPreview, 'true');
    assert.equal(body.distDir, `.next-zoom-preview-${url.port}`);
    assert.deepEqual(body.paths.slice(0, 3), ['/api/zoom/config', '/', '/__zoom-preview']);
    assert.equal(body.path, url.pathname + url.search);
    await waitFor(() => running.stderr.includes('opened:'));
    assert.match(running.stderr, /child-stdout/); assert.match(running.stderr, /child-stderr/);
    assert.ok(running.stderr.includes(`opened:${ready.url}`));
    running.child.kill('SIGTERM'); await waitFor(() => running.closed);
    assert.equal(running.code, 0); assert.equal(running.stdout.trim().split('\n').length, 1);
    await assert.rejects(fetch(ready.url));
    assert.throws(() => process.kill(ready.pid, 0), /ESRCH/);
  } finally { await new Promise<void>((resolve) => occupied.close(() => resolve())); }
  assert.equal(await selectPort(preferredPort, false), preferredPort);
  const tree = start([], 'tree', { preferredPort });
  await waitFor(() => tree.stdout.includes('\n') && tree.stderr.includes('worker-pid:'));
  assert.equal(new URL(JSON.parse(tree.stdout).url).port, String(preferredPort));
  const workerPid = Number(tree.stderr.match(/worker-pid:(\d+)/)![1]);
  tree.child.kill('SIGINT'); await waitFor(() => tree.closed);
  assert.equal(tree.code, 0);
  await waitFor(() => {
    try { process.kill(workerPid, 0); return false; } catch { return true; }
  }, 2_000);
  const explicit = start(['--port', String(await selectPort(0, true)), '--scenario', 'zcc-wrap-up']);
  await waitFor(() => explicit.stdout.includes('\n'));
  const explicitReady = JSON.parse(explicit.stdout);
  assert.equal(explicitReady.scenario, 'zcc-wrap-up');
  await fetch(new URL('/exit', explicitReady.url));
  await waitFor(() => explicit.closed);
  assert.equal(explicit.code, 9);
  assert.equal(explicit.stdout.trim().split('\n').length, 1);
  for (const kind of ['exit', 'zero', 'unready', 'redirect', 'hang', 'app-unready', 'config-unready']) {
    const failed = start([], kind); await waitFor(() => failed.closed);
    assert.equal(failed.code, 1); assert.equal(failed.stdout, '');
    assert.match(failed.stderr, kind === 'exit' || kind === 'zero' ? /exited.*readiness/i : /timed out/i);
  }
  const missing = start([], 'missing-command'); await waitFor(() => missing.closed);
  assert.equal(missing.code, 1); assert.equal(missing.stdout, ''); assert.match(missing.stderr, /ENOENT/);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    const early = start([], 'signal');
    await waitFor(() => early.stderr.includes('server-pid:'));
    early.child.kill(signal); await waitFor(() => early.closed);
    assert.equal(early.code, 0); assert.equal(early.stdout, '');
  }
  const raw = start([], 'rawsignal'); await waitFor(() => raw.stderr.includes('server-pid:'));
  raw.child.kill('SIGINT'); await waitFor(() => raw.closed);
  assert.equal(raw.code, 130); assert.equal(raw.stdout, '');
  const invalid = start(['--scenario', 'missing'], 'ready', { real: true });
  await waitFor(() => invalid.closed);
  assert.equal(invalid.code, 1); assert.equal(invalid.stdout, '');
  assert.match(invalid.stderr, /Unknown Zoom preview scenario/);
  console.log('Zoom preview launcher tests passed.');
}

(process.argv[2] === '--fixture' ? fixture() : main()).catch((error) => {
  console.error(error); process.exitCode = 1;
}).finally(async () => {
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  }
  await delay(50);
  for (const pid of serverPids) {
    try { process.kill(pid, 'SIGKILL'); } catch { /* Already stopped. */ }
  }
});
