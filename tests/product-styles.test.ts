import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const checker = resolve('scripts/check-product-styles.ts');
const tsx = resolve('node_modules/tsx/dist/cli.mjs');

function checkFixture(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'zoom-product-styles-'));
  try {
    mkdirSync(join(root, 'app'));
    const all = { 'src/ui/tokens.css': ':root { --fill-fill-primary: #0d6bde; }', ...files };
    for (const [path, source] of Object.entries(all)) {
      const fullPath = join(root, path);
      mkdirSync(resolve(fullPath, '..'), { recursive: true });
      writeFileSync(fullPath, source);
    }
    return spawnSync(process.execPath, [tsx, checker], { cwd: root, encoding: 'utf8' });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('the shipped product styles pass the palette check', () => {
  assert.match(execFileSync(process.execPath, [tsx, checker], { encoding: 'utf8' }), /Product style guardrail passed/);
});

test('allows layout, semantic colors, and simulator-only styling', () => {
  const result = checkFixture({
    'app/notes.module.css': '.notes { --gap: 8px; gap: var(--gap); color: var(--fill-fill-primary); border-color: currentColor; }',
    'src/feature/icon.tsx': 'export const icon = <svg fill="none" stroke="currentColor" />;',
    'src/preview/shell.css': '.shell { background: #345678; }',
  });
  assert.equal(result.status, 0, result.stderr);
});

test('rejects literal palette values, literal fallbacks, and token overrides in product CSS', () => {
  const result = checkFixture({
    'app/notes.module.css': `
      .notes { --fill-fill-primary: var(--some-other-token); }
      .text { color: var(--fill-fill-primary, #abc); }
      .other { background: linear-gradient(rgb(12 34 56), rebeccapurple); }
      .edge { border: 1px solid red; }
      @property --fill-fill-primary { syntax: '<color>'; inherits: true; initial-value: blue; }
    `,
  });
  assert.equal(result.status, 1);
  for (const value of ['--fill-fill-primary', '#abc', 'rgb(', 'rebeccapurple', 'red', '@property']) {
    assert.ok(result.stderr.includes(value), result.stderr);
  }
});

test('rejects inline styles, style tags and literal SVG colors in product JSX', () => {
  const result = checkFixture({
    'src/feature/notes.tsx': 'export const notes = <div style={{color: "tomato"}}><style>{"div{}"}</style><svg fill="#abc" /></div>;',
  });
  assert.equal(result.status, 1);
  for (const value of ['inline style', '<style>', '#abc']) assert.ok(result.stderr.includes(value), result.stderr);
});
