import type {PluginBuild} from 'esbuild';
import { readFile } from 'node:fs/promises';
import type { Dispatch, SetStateAction } from 'react';
import type { ClientZoomConfig } from '../../src/zoom/config';
import type { ZoomSdkClient } from '../../src/zoom/sdkContext';
import type { ZoomSdkSimulatorController } from '../../src/zoom/simulator/types';
import type { ZoomAppState } from '../../src/zoom/state';
import {genericContract} from './genericContract';
import { bundleHarness } from './bundleHarness';

export function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

export const flushLifecycle = () => new Promise<void>((resolve) => setImmediate(resolve));

export async function untilLifecycle(predicate: () => boolean) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (predicate()) return;
    await flushLifecycle();
  }
  throw new Error('Lifecycle did not reach the required state');
}

export async function mountZoomLifecycle(zoomSdk: ZoomSdkClient, previewController: ZoomSdkSimulatorController) {
  const effects: (() => void | (() => void))[] = [];
  let state: ZoomAppState = { status: 'booting', sdkConfigStatus: 'idle', expanded: true, surface: 'Zoom Surface' };
  const commits: ZoomAppState[] = [];
  const setState: Dispatch<SetStateAction<ZoomAppState>> = (next) => {
    state = typeof next === 'function' ? next(state) : next;
    commits.push(structuredClone(state));
  };
  const host = Object.assign(new EventTarget(), { location: { search: '', origin: 'http://localhost:3000' } });
  Object.assign(host, { parent: host });
  const lifecycle = await bundleHarness<{ useZoomSdkLifecycle(config: ClientZoomConfig, loaded: boolean,
    setter: typeof setState): unknown }>('src/zoom/useZoomSdkLifecycle.ts', {
    react: `export const useEffect = (effect) => globalThis.__effects.push(effect);
      export const useState = (initial) => [initial, () => {}];`,
    './sdkLoader': 'export const loadZoomSdk = async () => globalThis.__sdk;',
  }, { window: host, __effects: effects, __sdk: { zoomSdk, previewController } },
  [genericContract, ...(process.env.ZOOM_TEST_ALLOW_STALE === '1' ? [{ name: 'remove-stale-guard', setup(builder:PluginBuild) {
    builder.onLoad({ filter: /useZoomSdkLifecycle\.ts$/ }, async (args) => ({ loader: 'ts',
      contents: (await readFile(args.path, 'utf8')).replaceAll('currentGeneration !== generation', 'false') }));
  } }] : [])]);
  lifecycle.useZoomSdkLifecycle({ clientId: '', redirectUri: undefined, mockMode: false,
    debug: true, previewMode: true }, true, setState);
  const cleanups = effects.map((effect) => effect());
  return { state: () => state, commits,
    dispose() { for (const cleanup of cleanups.reverse()) cleanup?.(); } };
}
