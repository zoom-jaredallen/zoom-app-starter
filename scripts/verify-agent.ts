import { spawnSync } from 'node:child_process';
import { createTraceId } from '../src/debug/trace';

type Check = {
  name: string;
  command: string;
  env?: Record<string, string>;
};

const traceId = createTraceId('verify');
const checks: Check[] = [
  { name: 'audit:secrets', command: 'npm run audit:secrets' },
  { name: 'lint:loc', command: 'npm run lint:loc' },
  { name: 'lint:styles', command: 'npm run lint:styles' },
  { name: 'lint', command: 'npm run lint' },
  { name: 'typecheck', command: 'npm run typecheck' },
  { name: 'test', command: 'npm run test' },
  {
    name: 'manifest',
    command: 'npm run manifest',
    env: {
      ZOOM_APP_BASE_URL: 'https://prototype.example.com',
    },
  },
  { name: 'build', command: 'npm run build' },
];

if (process.env.INCLUDE_RENDER_TESTS === 'true') {
  checks.push({ name: 'test:render', command: 'npm run test:render' });
  checks.push({ name: 'test:release', command: 'npm run test:release' });
}

const results = checks.map((check) => {
  const startedAt = Date.now();
  const result = spawnSync(check.command, {
    cwd: process.cwd(),
    env: { ...process.env, ...check.env },
    shell: true,
    encoding: 'utf8',
  });

  return {
    name: check.name,
    command: check.command,
    ok: result.status === 0,
    status: result.status,
    durationMs: Date.now() - startedAt,
    stdout: trimOutput(result.stdout),
    stderr: trimOutput(result.stderr),
  };
});

const ok = results.every((result) => result.ok);
process.stdout.write(`${JSON.stringify({ ok, traceId, results }, null, 2)}\n`);
process.exit(ok ? 0 : 1);

function trimOutput(value: string | null): string {
  return (value ?? '').split('\n').slice(-20).join('\n').trim();
}
