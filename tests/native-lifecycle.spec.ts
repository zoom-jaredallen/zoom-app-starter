import { expect, test } from '@playwright/test';

import { ZOOM_OAUTH_ENABLED } from '../src/zoom/contractRuntime';

test('native view events update the real hook and stale events cannot overwrite them', async ({ page }) => {
  await page.route('/api/zoom/config', (route) => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ mockMode: false, previewMode: false, debug: true }) }));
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
  await page.route('/api/zoom/config', (route) => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ mockMode: false, previewMode: false, debug: true }) }));
  await page.addInitScript(() => {
    let context = 'inContactCenter';
    let configured = false;
    let reads = 0;
    let release!: () => void;
    const registrations: string[] = [];
    const handlers = new Map<string, () => void>();
    const register = (name: string) => (handler: () => void) => {
      if (!configured) throw new Error('registered before config');
      registrations.push(name); handlers.set(name, handler);
    };
    Object.assign(window, {
      __nativeLifecycle: {
        pending: false, registrations,
        change() { context = 'inMainClient'; handlers.get('running')?.(); },
        release() { release(); },
      },
      zoomSdk: {
        config: async () => { configured = true; return { runningContext: context, unsupportedApis: [] }; },
        getUserContext: () => {
          if (++reads !== 1) return Promise.resolve({ screenName: 'Synthetic Agent' });
          (window as unknown as { __nativeLifecycle: { pending: boolean } }).__nativeLifecycle.pending = true;
          return new Promise((resolve) => { release = () => resolve({ screenName: 'Old Agent' }); });
        },
        getRunningContext: async () => ({ context }),
        onAuthorized: register('authorized'), onMyUserContextChange: register('user'),
        onRunningContextChange: register('running'), onEngagementContextChange: register('engagement'),
        removeEventListener() {},
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { __nativeLifecycle: { pending: boolean } }).__nativeLifecycle.pending)).toBe(true);
  expect(await page.evaluate(() =>
    (window as unknown as { __nativeLifecycle: { registrations: string[] } }).__nativeLifecycle.registrations))
    .toContain('running');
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
    (window as unknown as { __nativeLifecycle: { registrations: string[] } }).__nativeLifecycle.registrations))
    .toEqual([...(ZOOM_OAUTH_ENABLED ? ['authorized'] : []), 'user', 'running', 'engagement']);
});
