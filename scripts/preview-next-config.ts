import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function getPreviewTsconfig(root: string, distDir?: string) {
  if (!distDir) return 'tsconfig.json';
  if (!/^\.next-[a-z0-9-]+$/.test(distDir)) throw new Error('Invalid isolated Next build directory');
  const filename = `.zoom-preview-tsconfig-${distDir.slice(6)}.json`;
  const target = join(root, filename);
  if (!existsSync(target)) {
    writeFileSync(target, JSON.stringify({
      extends: './tsconfig.json',
      include: ['next-env.d.ts', '**/*.ts', '**/*.tsx',
        `${distDir}/types/**/*.ts`, `${distDir}/dev/types/**/*.ts`],
      exclude: ['node_modules'],
    }, null, 2) + '\n', { flag: 'wx' });
  }
  return filename;
}
