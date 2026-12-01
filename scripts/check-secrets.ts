import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const ignoredDirectories = new Set(['.git', '.next', '.open-next', '.wrangler', 'node_modules']);
const ignoredFiles = new Set(['package-lock.json', '.env', '.env.local']);
const suspiciousPatterns = [
  /ZOOM_CLIENT_SECRET[ \t]*=[ \t]*[^\r\n#]+/,
  /client_secret["']?\s*[:=]\s*["'][^"']{8,}/i,
  /(access|refresh)_token["']?\s*[:=]\s*["'][A-Za-z0-9._-]{20,}/i,
  /authorization["']?\s*[:=]\s*["']Bearer\s+[A-Za-z0-9._-]{20,}/i,
];

const findings: string[] = [];
walk(root);

if (findings.length > 0) {
  console.error(['Secret guardrail failed:', ...findings].join('\n'));
  process.exit(1);
}

console.log('Secret guardrail passed.');

function walk(path: string) {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) {
    return;
  }

  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) {
      if (ignoredDirectories.has(entry)) {
        continue;
      }
      walk(join(path, entry));
    }
    return;
  }

  const relativePath = relative(root, path);
  if (ignoredFiles.has(relativePath) || relativePath.endsWith('.png') || relativePath.endsWith('.jpg')) {
    return;
  }

  const content = readFileSync(path, 'utf8');
  for (const pattern of suspiciousPatterns) {
    if (pattern.test(content)) {
      findings.push(`${relativePath} matches ${pattern.source}`);
    }
  }
}
