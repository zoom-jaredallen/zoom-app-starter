import { test, expect } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';

test.beforeEach(async ({ page }) => { await installPreviewInteractionFixture(page); });

test('rail labels fit the stable 64px rail without clipping adjacent content', async ({ page }) => {
  await openZoomPreview(page);
  const rail = page.getByRole('navigation', { name: 'Workplace navigation' });
  const bounds = (await rail.boundingBox())!;
  expect(bounds.width).toBe(64);
  for (const label of await rail.locator('.desktop-rail-item span').all()) {
    const box = (await label.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(bounds.x + 8);
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width - 8);
    expect(await label.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  }
});

test('retains the generated app document, note and clicks through panel and viewport changes', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const frame = page.getByTestId('zoom-preview-frame');
  const original = await frame.elementHandle();
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await note.fill('Synthetic app note');
  await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
  const doc = await note.elementHandle();
  await note.evaluate(() => { Object.assign(window, { panelWindowMarker: 'synthetic-marker' }); });
  await page.getByRole('button', { name: 'Collapse app', exact: true }).click();
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(390);
  await preview.openSimulator();
  await expect(page.getByRole('button', { name: 'Collapsed', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await preview.closeSimulator();
  await page.getByRole('button', { name: 'Expand app', exact: true }).click();
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(720);
  await preview.setView('collapsed');
  await preview.closeSimulator();
  await expect(page.getByRole('button', { name: 'Expand app', exact: true })).toBeVisible();
  for (const width of [1100, 720, 390, 320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect((await frame.boundingBox())!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(note).toHaveValue('Synthetic app note');
    expect(await doc!.evaluate((element) => element.isConnected)).toBe(true);
    expect(await note.evaluate(() => Reflect.get(window, 'panelWindowMarker'))).toBe('synthetic-marker');
  }
  expect(await frame.evaluate((element, prior) => element === prior, original)).toBe(true);
  await expect(preview.app.getByLabel('Fixture clicks')).toHaveText('1');
});

test('close hides and inerts the app, and reopen restores panel focus and state', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await note.fill('Retained while closed');
  await note.evaluate(() => { Object.assign(window, { panelWindowMarker: 'closed-marker' }); });
  const original = await note.elementHandle();
  await page.getByRole('button', { name: 'Close app', exact: true }).click();
  const reopen = page.getByRole('button', { name: 'Reopen app', exact: true });
  await expect(reopen).toBeFocused();
  await expect(page.getByTestId('zoom-preview-frame')).toBeHidden();
  expect(await page.getByTestId('zoom-preview-frame').evaluate((element) => !!element.closest('[inert]'))).toBe(true);
  await page.keyboard.press('Tab');
  expect(await page.getByTestId('zoom-preview-frame').evaluate((element) => document.activeElement === element)).toBe(false);
  await reopen.click();
  await expect(page.getByRole('button', { name: 'Collapse app', exact: true })).toBeFocused();
  await expect(note).toHaveValue('Retained while closed');
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
  expect(await note.evaluate(() => Reflect.get(window, 'panelWindowMarker'))).toBe('closed-marker');
});

test('reopen focuses an enabled panel control while disconnected and retains focus after readiness', async ({ page }) => {
  let release!: () => void;
  const loading = new Promise<void>((resolve) => { release = resolve; });
  const moduleUrl = new URL('/__test__/preview-interaction.js', test.info().project.use.baseURL!).href;
  await page.route(moduleUrl, async (route) => { await loading; await route.fallback(); });
  try {
    await page.goto('/__zoom-preview', { waitUntil: 'commit' });
    await expect(page.getByTestId('zoom-preview-frame')).toHaveAttribute('src', /^\/\?zoomPreview=1&scenario=/);
    const panel = page.getByTestId('zoom-app-panel');
    const view = panel.getByRole('button', { name: 'Collapse app', exact: true });
    const reload = panel.getByRole('button', { name: 'Reload app', exact: true });
    await expect(view).toBeDisabled();
    await expect(page.getByTestId('zoom-preview-status')).toContainText('Connecting to app');
    await panel.getByRole('button', { name: 'Close app', exact: true }).click();
    await expect(panel.getByRole('button', { name: 'Reopen app', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(view).toBeDisabled();
    await expect(reload).toBeEnabled();
    await expect(reload).toBeFocused({ timeout: 3_000 });
    await expect(panel.getByRole('region', { name: 'App viewport', exact: true })).toBeVisible();
    release();
    await expect(view).toBeEnabled();
    await expect(reload).toBeFocused();
  } finally { release(); }
});

test('app-originated expansion updates the shell view through the real SDK', async ({ page }) => {
  const preview = await openZoomPreview(page, { view: 'collapsed' });
  await expect(preview.app.getByLabel('App view')).toHaveText('collapsed');
  await expect(page.getByRole('button', { name: 'Expand app', exact: true })).toBeVisible();
  await preview.app.getByRole('button', { name: 'Toggle app view' }).click();
  await preview.openSimulator();
  await expect(page.getByRole('button', { name: 'Expanded', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Collapse app', exact: true })).toBeVisible();
  await expect.poll(async () => (await page.getByTestId('zoom-preview-frame').boundingBox())?.width).toBe(720);
  expect((await preview.snapshot()).view).toBe('expanded');
  expect((await preview.trace()).filter((entry) => entry.type === 'call' && entry.api === 'expandApp')).toHaveLength(1);
});

test('header reload creates a fresh app and restores settings with one working event subscription', async ({ page }) => {
  const preview = await openZoomPreview(page, { scenario: 'zcc-variable-change', view: 'collapsed', theme: 'dark' });
  const frame = page.getByTestId('zoom-preview-frame');
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await expect(preview.app.getByLabel('Engagement', { exact: true })).toHaveText('engagement-a');
  await expect(preview.app.getByLabel('Engagement status')).toHaveText('active');
  await expect(preview.app.getByLabel('Engagement variables')).toContainText('silver');
  await note.fill('Cleared by reload');
  await note.evaluate(() => { Object.assign(window, { panelWindowMarker: 'reload-marker' }); });
  const previous = await note.elementHandle();
  const reload = page.getByTestId('zoom-app-panel').getByRole('button', { name: 'Reload app', exact: true });
  await expect(reload).toBeVisible({ timeout: 3_000 });
  await reload.click();
  await expect(note).toHaveValue('');
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  expect(await note.evaluate(() => Reflect.get(window, 'panelWindowMarker'))).toBeUndefined();
  expect(await previous!.evaluate((element) => element.isConnected).catch(() => false)).toBe(false);
  const restored = await preview.snapshot();
  expect([restored.scenarioId, restored.view, restored.theme]).toEqual(['zcc-variable-change', 'collapsed', 'dark']);
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(390);
  for (const [index, value] of ['gold', 'platinum'].entries()) {
    const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
    await preview.emit({ event: 'onEngagementVariableValueChange', payload: { timestamp: index + 1,
      variables: [{ id: 'synthetic-tier', name: 'Customer tier', value }] } });
    await expect(preview.app.getByLabel('Engagement variables')).toContainText(value);
    await expect.poll(async () => (await preview.trace()).filter((entry) => entry.sequence > sequence &&
      entry.type === 'call' && entry.api === 'getEngagementVariableValue').length).toBe(1);
  }
});

test('iframe fills remaining desktop height and resize measurements stay UI-only', async ({ page }) => {
  await openZoomPreview(page);
  const frame = page.getByTestId('zoom-preview-frame');
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1440, height: 1100 },
    { width: 720, height: 900 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(viewport);
    const dock = (await page.getByRole('group', { name: 'Preview tools' }).boundingBox())!;
    await expect.poll(async () => {
      const box = (await frame.boundingBox())!;
      return Math.round(box.y + box.height);
    }).toBe(Math.round(dock.y) - (viewport.width < 640 ? 13 : 25));
    await expect.poll(async () => {
      const box = (await frame.boundingBox())!;
      return page.getByTestId('zoom-app-viewport-size').textContent().then((text) =>
        text === `${Math.round(box.width)} x ${Math.round(box.height)}`);
    }).toBe(true);
    const stage = (await frame.boundingBox())!;
    expect(stage.height).toBeGreaterThan(100);
    expect(await frame.evaluate((element) => getComputedStyle(element).transform)).toBe('none');
  }
});

test('fixture retains actual OWASP headers and fetches server-authorized config', async ({ page }) => {
  const config = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/zoom/config' &&
    response.request().frame().parentFrame() === page.mainFrame());
  const html = page.waitForResponse((response) => new URL(response.url()).searchParams.get('zoomPreview') === '1');
  const preview = await openZoomPreview(page);
  expect(await (await config).json()).toMatchObject({ previewMode: true, mockMode: false });
  const headers = (await html).headers();
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['content-security-policy']).toContain("frame-ancestors 'self' https://*.zoom.us https://*.zoom.com");
  expect(headers['strict-transport-security']).toBeTruthy();
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
});
