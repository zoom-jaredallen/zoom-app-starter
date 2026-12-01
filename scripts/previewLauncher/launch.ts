import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { openBrowser } from './browser';
import { previewUrl, type PreviewOptions } from './options';
import { selectPort } from './port';
import { waitForPreview } from './readiness';

interface LaunchDependencies {
  command?: (port: number) => { file: string; args: string[] };
  readinessTimeoutMs?: number;
  open?: (url: string) => Promise<void>;
}

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);

function nextCommand(port: number) {
  return { file: process.execPath,
    args: [require.resolve('next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', String(port)] };
}

function terminateTree(child: ChildProcess, signal: NodeJS.Signals) {
  if (!child.pid) return;
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    killer.on('error', () => { child.kill(signal); });
    return;
  }
  try { process.kill(-child.pid, signal); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error;
  }
}

export async function launchPreview(options: PreviewOptions, dependencies: LaunchDependencies = {}): Promise<number> {
  let child: ChildProcess | undefined;
  let closed = false;
  let childStatus: number | undefined;
  let killed = false;
  let stopping = false;
  let startupError: Error | undefined;
  let killTimer: ReturnType<typeof setTimeout> | undefined;
  const abort = new AbortController();
  const kill = () => {
    if (!child || killed) return;
    terminateTree(child, 'SIGKILL'); killed = true;
  };
  const stop = (signal: NodeJS.Signals = 'SIGTERM') => {
    if (stopping) return;
    stopping = true;
    abort.abort();
    if (child && childStatus === undefined) terminateTree(child, signal);
    killTimer = setTimeout(kill, 3_000);
    killTimer.unref();
  };
  const onInterrupt = () => stop('SIGINT');
  const onTerminate = () => stop('SIGTERM');
  let exit: Promise<number> | undefined;
  try {
    const port = await selectPort(options.port, options.explicitPort);
    const url = previewUrl(options, port);
    const command = (dependencies.command ?? nextCommand)(port);
    child = spawn(command.file, command.args, {
      cwd: root, env: { ...process.env, ZOOM_PREVIEW_MODE: 'true', NEXT_PUBLIC_ZOOM_PREVIEW_MODE: 'true',
        ZOOM_NEXT_DIST_DIR: `.next-zoom-preview-${port}` },
      stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', windowsHide: true, shell: false,
    });
    child.stdout?.pipe(process.stderr, { end: false });
    child.stderr?.pipe(process.stderr, { end: false });
    exit = new Promise<number>((resolve) => {
      child!.once('error', (error) => { startupError = error; abort.abort(); });
      child!.once('exit', (code, signal) => {
        childStatus = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1);
        abort.abort();
        // Inherited worker pipes cannot close until the surviving group is stopped.
        kill();
      });
      child!.once('close', () => {
        closed = true; abort.abort();
        resolve(childStatus ?? 1);
      });
    });
    process.on('SIGINT', onInterrupt);
    process.on('SIGTERM', onTerminate);
    try {
      await waitForPreview(url, dependencies.readinessTimeoutMs ?? 60_000, abort.signal);
    } catch (error) {
      if (stopping) return await exit;
      if (startupError) throw startupError;
      if (childStatus !== undefined) throw new Error(`Next.js exited before preview readiness (status ${childStatus})`);
      throw error;
    }
    if (stopping) return await exit;
    if (childStatus !== undefined) throw new Error(`Next.js exited before preview readiness (status ${childStatus})`);
    process.stdout.write(JSON.stringify({ event: 'zoom-preview-ready', url, pid: child.pid, scenario: options.scenario }) + '\n');
    if (options.open) {
      try { await (dependencies.open ?? openBrowser)(url); }
      catch (error) { console.error(`Unable to open preview browser: ${(error as Error).message}`); }
    }
    return await exit;
  } catch (error) {
    console.error((error as Error).message);
    if (child && !closed) { if (childStatus === undefined) stop(); await exit; }
    return 1;
  } finally {
    if (killTimer) clearTimeout(killTimer);
    process.off('SIGINT', onInterrupt);
    process.off('SIGTERM', onTerminate);
    kill();
  }
}
