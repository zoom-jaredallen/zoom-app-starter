import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const filename = fileURLToPath(import.meta.url);

function kill(pid: number) {
  try { process.kill(pid, 'SIGKILL'); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
  }
}

function gone(pid: number) {
  try { process.kill(pid, 0); return false; } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
    return true;
  }
}

async function waitFor(check: () => boolean, message: string, timeout = 5_000) {
  const deadline = Date.now() + timeout;
  while (!check()) {
    assert.ok(Date.now() < deadline, message);
    await delay(20);
  }
}

async function fixture() {
  const { launchPreview } = await import('./previewLauncher/launch');
  const beforeReadiness = process.argv[3] === 'before';
  // Only readiness HTTP is replaced; the launcher and inherited pipes are real.
  globalThis.fetch = async () => new Response('', { status: beforeReadiness ? 503 : 200 });
  const source = `
    console.error('server-pid:' + process.pid);
    process.on('SIGUSR2', () => process.exit(${beforeReadiness ? 7 : 9}));
    const worker = require('node:child_process').spawn(process.execPath, ['-e', \`
      process.on('SIGTERM', () => {}); process.on('SIGINT', () => {});
      console.error('worker-pid:' + process.pid);
      process.send('ready'); setInterval(() => {}, 1000);
    \`], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    worker.on('message', () => console.error('worker-ready'));
    setInterval(() => {}, 1000);
  `;
  process.exitCode = await launchPreview({
    scenario: 'zcc-inbound-voice-active', view: 'expanded', theme: 'system',
    port: 0, explicitPort: true, open: false,
  }, {
    command: () => ({ file: process.execPath, args: ['-e', source] }),
    readinessTimeoutMs: 15_000,
  });
}

async function regression(phase: 'before' | 'after', signal: NodeJS.Signals, status: number) {
  const name = `${phase} readiness: inherited-stdio child exits via ${signal} (status ${status})`;
  const child = spawn(process.execPath, ['--import', 'tsx', filename, '--fixture', phase], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stdout = ''; let stderr = ''; let closed = false;
  let code: number | null = null; let spawnError: Error | undefined;
  const pids = new Set<number>();
  let mainPid: number | undefined;
  child.on('error', (error) => { spawnError = error; });
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
    for (const match of stderr.matchAll(/(server|worker)-pid:(\d+)/g)) {
      const pid = Number(match[2]); pids.add(pid);
      if (match[1] === 'server') mainPid = pid;
    }
  });
  child.on('close', (exitCode) => { code = exitCode; closed = true; });
  try {
    await waitFor(() => !!spawnError || (stderr.includes('worker-ready') &&
      (phase === 'before' || stdout.includes('zoom-preview-ready'))), `${name}: fixture never became ready`);
    if (spawnError) throw spawnError;
    assert.ok(mainPid, `${name}: missing main PID`);
    const workerPid = [...pids].find((pid) => pid !== mainPid);
    assert.ok(workerPid && !gone(workerPid), `${name}: worker must hold inherited pipes open`);
    // Exit the main server independently of the launcher's signal handlers.
    process.kill(mainPid, signal);
    await waitFor(() => gone(mainPid!), `${name}: main child never exited`);
    await waitFor(() => closed, `${name}: launcher hung after main child exit`);
    assert.equal(code, phase === 'before' ? 1 : status, name);
    if (phase === 'before') {
      assert.equal(stdout, '', `${name}: no readiness record may be emitted`);
      assert.match(stderr, new RegExp(`exited before preview readiness \\(status ${status}\\)`), name);
      assert.doesNotMatch(stderr, /timed out/i, name);
    } else {
      assert.equal(stdout.trim().split('\n').length, 1, name);
    }
    await waitFor(() => gone(workerPid), `${name}: inherited-stdio worker survived`, 2_000);
    console.log(`Passed: ${name}`);
  } finally {
    // Kill the owned group even on a failing assertion, releasing inherited pipes.
    if (mainPid && [...pids].some((pid) => !gone(pid))) kill(-mainPid);
    for (const pid of pids) if (!gone(pid)) kill(pid);
    if (!closed) child.kill('SIGKILL');
    await waitFor(() => closed, `${name}: fixture wrapper cleanup failed`, 2_000);
    await waitFor(() => [...pids].every(gone), `${name}: fixture process cleanup failed`, 2_000);
  }
}

export async function testInheritedStdio() {
  if (process.platform === 'win32') return;
  const failures: string[] = [];
  for (const [phase, signal, status] of [
    ['after', 'SIGUSR2', 9], ['before', 'SIGUSR2', 7],
    ['after', 'SIGINT', 130], ['after', 'SIGTERM', 143], ['before', 'SIGTERM', 143],
  ] as const) {
    try { await regression(phase, signal, status); }
    catch (error) { failures.push((error as Error).message); }
  }
  assert.equal(failures.length, 0, failures.join('\n'));
}

if (process.argv[1] === filename) {
  (process.argv[2] === '--fixture' ? fixture() : testInheritedStdio()).catch((error) => {
    console.error(error); process.exitCode = 1;
  });
}
