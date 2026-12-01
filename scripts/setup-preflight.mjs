import { existsSync, realpathSync, statfsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import process from 'node:process';
import console from 'node:console';

const GiB = 1024 ** 3;

export function assessSetup({ nodeVersion, freeBytes }) {
  const [major, minor] = nodeVersion.replace(/^v/, '').split('.').map(Number);
  const errors = [];
  const warnings = [];
  if (!(major > 22 || (major === 22 && minor >= 12))) errors.push('Node 22.12 or newer is required by the deployment tooling.');
  if (!Number.isFinite(freeBytes) || freeBytes < GiB) errors.push('Free at least 1 GiB before installing dependencies.');
  else if (freeBytes < 2 * GiB) warnings.push('Less than 2 GiB free: installation/build headroom is tight. Free more space before a full build.');
  return { ok: errors.length === 0, errors, warnings,
    freeGiB: Number.isFinite(freeBytes) ? Number((freeBytes / GiB).toFixed(2)) : null,
    recommendedFreeGiB: 2, browserInstall: 'Reuse an installed Playwright Chromium if available; install only Chromium when needed.' };
}

export function checkSetup(path = process.cwd()) {
  let target = resolve(path);
  while (!existsSync(target) && dirname(target) !== target) target = dirname(target);
  const space = statfsSync(target);
  return assessSetup({ nodeVersion: process.versions.node, freeBytes: space.bavail * space.bsize });
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    const { values } = parseArgs({ options: { path: { type: 'string' } } });
    const result = checkSetup(values.path);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } catch {
    console.error('Setup preflight failed. Check the destination filesystem and --path argument.');
    process.exitCode = 1;
  }
}
