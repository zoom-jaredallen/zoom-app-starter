import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleHarness } from './helpers/bundleHarness';

async function mount(blocked = false) {
  const effects: (() => (() => void) | void)[] = [];
  let state: unknown;
  const media = Object.assign(new EventTarget(), { matches: true });
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); } };
  const host = Object.assign(new EventTarget(), { matchMedia: () => media });
  Object.defineProperty(host, 'localStorage', { get() { if (blocked) throw Error('Storage blocked'); return storage; } });
  const root = { dataset: {} as Record<string, string> };
  const hook = await bundleHarness<{ useZoomSurfaceTheme(): {
    setPreference(value: 'system' | 'light' | 'dark'): void;
  }; setPreviewTheme(value: 'system' | 'light' | 'dark' | null): void }>('src/zoom/theme.ts', {
    react: 'export const useState = globalThis.__state; export const useEffect = globalThis.__effect;',
  }, { window: host, document: { documentElement: root }, __effect: (effect: typeof effects[number]) => effects.push(effect),
    __state: (initial: unknown) => { state ??= initial; return [state, (value: unknown) => { state = value; }]; } });
  const controls = hook.useZoomSurfaceTheme();
  const cleanup = effects[0]();
  return { controls, hook, root, values, host, media, cleanup, state: () => state as {
    mode: string; source: string; preference: string;
  } };
}

test('user appearance overrides system and system changes remain live', async () => {
  const app = await mount();
  assert.equal(app.root.dataset.theme, 'dark');
  assert.equal(typeof app.controls.setPreference, 'function');
  app.controls.setPreference('light');
  assert.deepEqual({ ...app.state() }, { mode: 'light', source: 'user', preference: 'light' });
  app.media.dispatchEvent(new Event('change'));
  assert.equal(app.root.dataset.theme, 'light');
  app.controls.setPreference('system');
  app.media.matches = false;
  app.media.dispatchEvent(new Event('change'));
  assert.equal(app.root.dataset.theme, 'light');
  assert.equal(app.state().source, 'browser');
  app.cleanup?.();
  app.media.matches = true;
  app.media.dispatchEvent(new Event('change'));
  assert.equal(app.root.dataset.theme, 'light');
});

test('simulator system mode ignores real preference and cannot persist changes', async () => {
  const app = await mount();
  app.controls.setPreference('light');
  const stored = [...app.values.entries()];
  app.hook.setPreviewTheme('system');
  assert.equal(app.state().mode, 'dark');
  assert.equal(app.state().source, 'simulator');
  app.controls.setPreference('dark');
  assert.deepEqual([...app.values.entries()], stored);
  app.hook.setPreviewTheme(null);
  assert.equal(app.state().mode, 'light');
  assert.equal(app.state().source, 'user');
  app.cleanup?.();
});

test('restricted storage keeps the app usable and user preference in memory', async () => {
  const app = await mount(true);
  assert.equal(typeof app.controls.setPreference, 'function');
  app.controls.setPreference('light');
  assert.equal(app.root.dataset.theme, 'light');
  assert.equal(app.state().source, 'user');
  app.cleanup?.();
});

test('cross-document preference updates validate stored values', async () => {
  const app = await mount();
  app.controls.setPreference('light');
  const key = [...app.values.keys()][0];
  app.values.set(key, 'dark');
  app.host.dispatchEvent(Object.assign(new Event('storage'), { key }));
  assert.equal(app.state().mode, 'dark');
  app.values.set(key, 'not-a-theme');
  app.host.dispatchEvent(Object.assign(new Event('storage'), { key }));
  assert.equal(app.state().preference, 'system');
  app.cleanup?.();
});
