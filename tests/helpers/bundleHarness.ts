import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { build, type Plugin } from 'esbuild';

export async function bundleHarness<T>(entry: string, replacements: Record<string, string>,
  globals: Record<string, unknown> = {}, plugins: Plugin[] = []) {
  const file = resolve(entry);
  const result = await build({ entryPoints: [file], bundle: true, write: false, platform: 'node',
    format: 'cjs', packages: 'external', plugins: [{ name: 'test-boundaries', setup(builder) {
      builder.onResolve({ filter: /.*/ }, (args) => Object.hasOwn(replacements, args.path)
        ? { path: args.path, namespace: 'test-boundaries' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'test-boundaries' }, (args) =>
        ({ contents: replacements[args.path], loader: 'ts' }));
    } }, ...plugins] });
  const harnessModule = { exports: {} };
  runInNewContext(result.outputFiles[0].text, { ...globals, module: harnessModule, exports: harnessModule.exports,
    require: createRequire(file), setTimeout, clearTimeout, URL, URLSearchParams, Event,
    structuredClone, TextEncoder, crypto: globalThis.crypto, console, Buffer });
  return harnessModule.exports as T;
}
