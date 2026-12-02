import { expect, test } from '@playwright/test';

import { GENERIC_CAPABILITIES } from './helpers/genericContract';
import { installGenericSurfaceFixture } from './helpers/genericSurfaceFixture';

test.beforeEach(async ({ page }) => {
  await installGenericSurfaceFixture(page, 'top-level');
  await page.route('/api/zoom/config', (route) => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ mockMode: false, previewMode: false, debug: true }) }));
});

test('native view events update the real hook and stale events cannot overwrite them', async ({ page }) => {
  await page.addInitScript(() => {
    let expand: (event: unknown) => void = () => {};
    Object.assign(window, {
      __nativeView: { emit(action: string, timestamp: number) { expand({ action, timestamp }); } },
      zoomSdk: {
        config: async () => ({ runningContext: 'inContactCenter', unsupportedApis: [] }),
        getUserContext: async () => ({ screenName: 'Synthetic Agent' }),
        getRunningContext: async () => ({ context: 'inContactCenter' }),
        onAuthorized() {}, onMyUserContextChange() {}, onRunningContextChange() {},
        onExpandApp(handler: (event: unknown) => void) { expand = handler; }, removeEventListener() {},
      },
    });
  });
  await page.goto('/');
  const root = page.getByTestId('zoom-surface-root');
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Debug diagnostics' });
  await expect(dialog.getByText('collapsed (viewport)', { exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as { __nativeView: { emit(action: string, timestamp: number): void } })
    .__nativeView.emit('expand', 100));
  await expect(root).toHaveAttribute('data-expanded', 'true');
  await expect(dialog.getByText('expanded (sdk)', { exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as { __nativeView: { emit(action: string, timestamp: number): void } })
    .__nativeView.emit('collapse', 99));
  await expect(root).toHaveAttribute('data-expanded', 'true');
  await page.evaluate(() => (window as unknown as { __nativeView: { emit(action: string, timestamp: number): void } })
    .__nativeView.emit('collapse', 101));
  await expect(root).toHaveAttribute('data-expanded', 'false');
  await expect(dialog.getByText('collapsed (sdk)', { exact: true })).toBeVisible();
});

test('subscribes after config but before optional reads and discards superseded context', async ({ page }) => {
  const capabilities = new Set<string>(GENERIC_CAPABILITIES);
  const expectedCalls = ['onAuthorized', 'onMyUserContextChange', 'onRunningContextChange', 'onEngagementContextChange']
    .filter(event => capabilities.has(event));
  expectedCalls.push('getUserContext');
  await page.addInitScript(() => {
    let context = 'inContactCenter';
    let configured = false;
    let reads = 0;
    let release!: () => void;
    const calls: string[] = [];
    const handlers = new Map<string, () => void>();
    const register = (name: string) => (handler: () => void) => {
      if (!configured) throw new Error('registered before config');
      calls.push(name); handlers.set(name, handler);
    };
    Object.assign(window, {
      __nativeLifecycle: {
        pending: false, calls,
        change() { context = 'inMainClient'; handlers.get('onRunningContextChange')?.(); },
        release() { release(); },
      },
      zoomSdk: {
        config: async () => { configured = true; return { runningContext: context, unsupportedApis: [] }; },
        getUserContext: () => {
          if (++reads !== 1) return Promise.resolve({ screenName: 'Synthetic Agent' });
          calls.push('getUserContext');
          (window as unknown as { __nativeLifecycle: { pending: boolean } }).__nativeLifecycle.pending = true;
          return new Promise((resolve) => { release = () => resolve({ screenName: 'Old Agent' }); });
        },
        getRunningContext: async () => ({ context }),
        onAuthorized: register('onAuthorized'), onMyUserContextChange: register('onMyUserContextChange'),
        onRunningContextChange: register('onRunningContextChange'), onEngagementContextChange: register('onEngagementContextChange'),
        removeEventListener() {},
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { __nativeLifecycle: { pending: boolean } }).__nativeLifecycle.pending)).toBe(true);
  expect(await page.evaluate(() =>
    (window as unknown as { __nativeLifecycle: { calls: string[] } }).__nativeLifecycle.calls))
    .toEqual(expectedCalls);
  await page.evaluate(() => (window as unknown as { __nativeLifecycle: { change(): void } }).__nativeLifecycle.change());
  const dialog = page.getByRole('dialog', { name: 'Debug diagnostics' });
  await expect(dialog.getByText('inMainClient', { exact: true })).toBeVisible();
  await page.evaluate(async () => {
    (window as unknown as { __nativeLifecycle: { release(): void } }).__nativeLifecycle.release();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(dialog.getByText('inMainClient', { exact: true })).toBeVisible();
  await expect(dialog.getByText('inContactCenter', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() =>
    (window as unknown as { __nativeLifecycle: { calls: string[] } }).__nativeLifecycle.calls))
    .toEqual(expectedCalls);
});
