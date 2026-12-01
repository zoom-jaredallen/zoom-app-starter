import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleHarness } from './helpers/bundleHarness';

async function mountToggle(expandApp: (options: { action: string }) => Promise<unknown>, ready = true, oauthEnabled = true) {
  const states: unknown[] = [];
  const refs: { current: unknown }[] = [];
  let index = 0;
  let refIndex = 0;
  const useState = (initial: unknown) => {
    const slot = index++;
    if (!(slot in states)) states[slot] = initial;
    return [states[slot], (next: unknown) => {
      states[slot] = typeof next === 'function' ? next(states[slot]) : next;
    }];
  };
  const hook = await bundleHarness<{ useZoomApp(): { expanded: boolean; toggleExpanded(action?: "expand" | "collapse"): Promise<unknown>;
    authorizeApi(): Promise<void>; loadApiProfile(): Promise<void>; probeApiSession(): Promise<void> } }>(
    'src/zoom/useZoomApp.ts', {
      react: `export const useState = globalThis.__state; export const useRef = globalThis.__ref;
        export const useCallback = (fn) => fn; export const useMemo = (fn) => fn(); export const useEffect = () => {};
        export const useLayoutEffect = (fn) => fn();`,
      './useZoomSdkLifecycle': 'export const useZoomSdkLifecycle = () => ({ sdk: globalThis.__sdk });',
      './config': `export const getClientZoomConfig = () => ({mockMode:false,previewMode:false,debug:false});
        export const loadClientZoomConfig = async () => getClientZoomConfig();`,
      './theme': `export const useZoomSurfaceTheme = () => ({mode:'light',source:'browser'});`,
      './contractRuntime': `export const ZOOM_OAUTH_ENABLED = ${oauthEnabled};`,
    }, { __state: useState, __ref: (initial: unknown) => refs[refIndex++] ?? (refs[refIndex - 1] = { current: initial }),
      __sdk: { expandApp } });
  const render = () => { index = 0; refIndex = 0; return hook.useZoomApp(); };
  render();
  states[2] = { status: ready ? 'ready' : 'booting', sdkConfigStatus: ready ? 'ready' : 'configuring',
    expanded: false, surface: 'Contact Center', config: { unsupportedApis: [] } };
  return { render, state: () => states[2] as { expanded: boolean; viewError?: string; apiStatus?: string },
    update(next: Record<string, unknown>) { Object.assign(states[2] as object, next); } };
}

test('a rejected expansion does not report expanded', async () => {
  const app = await mountToggle(async () => { throw new Error('Synthetic secret-like SDK failure'); });
  assert.equal(await app.render().toggleExpanded(), false);
  assert.equal(app.state().expanded, false);
  assert.equal(app.state().viewError, 'Zoom could not change the app view.');
});

test('REST-free app actions never authorize or fetch a profile/session', async () => {
  const app = await mountToggle(async () => ({}), true, false);
  await app.render().authorizeApi();
  await app.render().loadApiProfile();
  await app.render().probeApiSession();
  assert.equal(app.state().apiStatus, 'disabled');
});

test('expansion is unavailable until SDK configuration is ready', async () => {
  let calls = 0;
  const app = await mountToggle(async () => { calls++; return {}; }, false);
  assert.equal(await app.render().toggleExpanded(), false);
  assert.equal(calls, 0);
  assert.equal(app.state().expanded, false);
});

test('unsupported expansion does not invoke the SDK', async () => {
  let calls = 0;
  const app = await mountToggle(async () => { calls++; return {}; });
  app.update({ config: { unsupportedApis: ['expandApp'] } });
  assert.equal(await app.render().toggleExpanded(), false);
  assert.equal(calls, 0);
});

test('a successful expansion updates state only after SDK acknowledgement', async () => {
  let finish!: (value: unknown) => void;
  const app = await mountToggle(() => new Promise((resolve) => { finish = resolve; }));
  const pending = app.render().toggleExpanded();
  assert.equal(app.state().expanded, false);
  finish({ message: 'Success' });
  assert.equal(await pending, true);
  assert.equal(app.state().expanded, true);
});

test('overlapping commands are skipped and cannot overwrite newer observed view state', { timeout: 500 }, async () => {
  let calls = 0;
  let finish!: (value: unknown) => void;
  const app = await mountToggle(() => { calls++; return new Promise((resolve) => { finish = resolve; }); });
  const pending = app.render().toggleExpanded();
  assert.equal(await app.render().toggleExpanded(), false);
  app.update({ expanded: false, viewRevision: 1, viewSource: 'sdk' });
  finish({ message: 'Success' });
  assert.equal(await pending, false);
  assert.equal(calls, 1);
  assert.equal(app.state().expanded, false);
});

test('explicit host intents work with ambiguous widths and stale SDK events', async () => {
  const actions: string[] = [];
  const app = await mountToggle(async ({ action }) => { actions.push(action); });
  app.update({ expanded: true, viewSource: 'viewport' });
  assert.equal(await app.render().toggleExpanded('expand'), true);
  app.update({ expanded: false, viewSource: 'sdk' });
  assert.equal(await app.render().toggleExpanded('collapse'), true);
  assert.deepEqual(actions, ['expand', 'collapse']);
});
