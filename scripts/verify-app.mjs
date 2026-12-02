import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

const started = performance.now();
const results = [];
for (const stage of ['test:product', 'test:preview:smoke', 'check']) {
  const stageStart = performance.now();
  console.log(`\nRunning npm run ${stage}`);
  const child = spawnSync(process.execPath, [process.env.npm_execpath, 'run', stage], { stdio: 'inherit' });
  const seconds = (performance.now() - stageStart) / 1000;
  results.push({ stage, seconds, passed: child.status === 0 });
  if (child.status !== 0) {
    if (child.error) console.error(child.error.message);
    if (child.signal) console.error(`Stopped by ${child.signal}`);
    process.exitCode = child.status ?? 1;
    break;
  }
}

console.log('\nApp verification');
for (const { stage, seconds, passed } of results) {
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${stage}  ${seconds.toFixed(1)}s`);
}
console.log(`Total  ${((performance.now() - started) / 1000).toFixed(1)}s`);
