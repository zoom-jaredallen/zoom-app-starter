import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function main() {
  assert.ok(existsSync('scripts/preview-next-config.ts'), 'isolated preview TypeScript config must exist');
  const { getPreviewTsconfig } = await import('./preview-next-config');
  const root = mkdtempSync(join(tmpdir(), 'zoom-next-config-'));
  try {
    const original = '{ "compilerOptions": { "strict": true } }';
    writeFileSync(join(root, 'tsconfig.json'), original);
    assert.equal(getPreviewTsconfig(root), 'tsconfig.json');
    const path = getPreviewTsconfig(root, '.next-playwright-3022');
    const parsed = JSON.parse(readFileSync(join(root, path), 'utf8'));
    assert.equal(parsed.extends, './tsconfig.json');
    assert.ok(parsed.include.includes('.next-playwright-3022/dev/types/**/*.ts'));
    assert.equal(readFileSync(join(root, 'tsconfig.json'), 'utf8'), original);
    assert.equal(getPreviewTsconfig(root, '.next-playwright-3022'), path);
    assert.throws(() => getPreviewTsconfig(root, '../outside'), /Invalid/);
    console.log('Preview Next config isolation passed.');
  } finally { rmSync(root, { recursive: true, force: true }); }
}
void main();
