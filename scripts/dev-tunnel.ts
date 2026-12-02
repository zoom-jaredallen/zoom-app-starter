import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { loadManifestEnv, saveDevManifest } from './dev-manifest';
import { verifyPublicConfig } from './tunnel-readiness';

async function run() {
  loadManifestEnv();
  const { values } = parseArgs({ options: { port: { type: 'string' } } });
  const port = Number(values.port ?? process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid local port.');
  const localUrl = 'http://127.0.0.1:' + port;
  const options = { redirect: 'error' as const, signal: AbortSignal.timeout(15000) };
  const health = await fetch(localUrl + '/api/debug/health', options);
  const status = health.ok ? await health.json() : null;
  if (status?.runtime?.nodeEnv !== 'production') {
    throw new Error('Use the production build served by npm run dev:zoom.');
  }
  const config = await fetch(localUrl + '/api/zoom/config', options);
  if (!config.ok) throw new Error('Start the native app with npm run dev:zoom first.');
  const { previewMode, mockMode, debug } = await config.json();
  const preview = await fetch(localUrl + '/__zoom-preview', options);
  if (preview.status !== 404 || previewMode !== false || mockMode !== false || debug !== false) {
    throw new Error('Disable simulator, mock mode and debug before opening a tunnel.');
  }

  const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', localUrl], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const controller = new AbortController();
  const stop = () => { controller.abort(); tunnel.kill('SIGTERM'); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  let checking = false;
  let published = false;
  const timeout = setTimeout(() => {
    console.error('Cloudflare did not return a Quick Tunnel URL within 60 seconds.');
    process.exitCode = 1;
    stop();
  }, 60_000);
  for (const stream of [tunnel.stdout, tunnel.stderr]) {
    createInterface({ input: stream }).on('line', async (line: string) => {
      const origin = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/i)?.[0];
      if (origin && !checking && !controller.signal.aborted) {
        checking = true;
        clearTimeout(timeout);
        try {
          console.log('Checking public tunnel:', origin);
          await verifyPublicConfig(origin, controller.signal);
          if (controller.signal.aborted) return;
          saveDevManifest(origin);
          published = true;
          console.log('Public config verified. Keep this process running during the Zoom test. Ctrl+C closes the tunnel.');
        } catch (error) {
          if (controller.signal.aborted) return;
          console.error(error);
          process.exitCode = 1;
          stop();
        }
      } else if (/\bERR\b/.test(line)) console.error(line);
    });
  }
  tunnel.on('error', (error) => {
    console.error('Could not start cloudflared. Install the cloudflared CLI and retry.', error.message);
    process.exitCode = 1;
  });
  tunnel.on('close', (code) => {
    controller.abort();
    clearTimeout(timeout);
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (code || !published) process.exitCode = 1;
  });
}

run().catch((error) => {
  console.error('Tunnel startup failed. Check npm run dev:zoom and its port.', error.message);
  process.exitCode = 1;
});
