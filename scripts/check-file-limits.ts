import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const targets = ['app', 'src', 'scripts', 'tests'];
const limits: Record<string, number> = {
  '.ts': 200,
  '.tsx': 200,
  '.css': 260,
};

const failures: string[] = [];

for (const target of targets) {
  walk(join(root, target));
}

if (failures.length > 0) {
  console.error(['File length guardrail failed:', ...failures].join('\n'));
  process.exit(1);
}

console.log('File length guardrail passed.');

function walk(path: string) {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) {
    return;
  }

  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (entry === 'node_modules' || entry === '.next' || entry === '.open-next') {
        continue;
      }
      walk(join(path, entry));
    }
    return;
  }

  const extension = Object.keys(limits).find((candidate) => path.endsWith(candidate));
  if (!extension || path.endsWith('.d.ts')) {
    return;
  }

  const lineCount = readFileSync(path, 'utf8').split('\n').length;
  const limit = limits[extension];
  if (lineCount > limit) {
    failures.push(`${relative(root, path)} has ${lineCount} lines; keep files at or below ${limit} lines.`);
  }
}
