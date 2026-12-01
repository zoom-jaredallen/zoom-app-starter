import { test, expect } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';
test.beforeEach(async ({ page }) => { await installPreviewInteractionFixture(page); });

test('openZoomPreview waits for initialization after the first ready message', async ({ page }) => {
  await page.addInitScript(() => {
    if (parent !== window) return;
    const hold = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.data.type !== 'command.result' ||
        !event.data.requestId?.startsWith('shell-')) return;
      const frame = document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]');
      if (event.source !== frame?.contentWindow) return;
      window.removeEventListener('message', hold, true);
      event.stopImmediatePropagation();
      Object.assign(window, { releaseInitialization: () => window.dispatchEvent(new MessageEvent('message', {
        data: event.data, origin: event.origin, source: event.source,
      })) });
    };
    window.addEventListener('message', hold, { capture: true });
  });
  let opened = false;
  const navigation = openZoomPreview(page, { view: 'collapsed', theme: 'dark' }).then((driver) => {
    opened = true; return driver;
  });
  await page.waitForURL(/\/__zoom-preview\?/, { waitUntil: 'domcontentloaded' });
  try {
    await expect.poll(() => page.evaluate(() => typeof Reflect.get(window, 'releaseInitialization'))).toBe('function');
    expect(opened).toBe(false);
    await page.evaluate(() => Reflect.get(window, 'releaseInitialization')());
    const preview = await navigation;
    await expect(page.getByRole('dialog', { name: 'Zoom simulator' })).toBeHidden();
    expect([(await preview.snapshot()).view, (await preview.snapshot()).theme]).toEqual(['collapsed', 'dark']);
  } finally {
    await page.evaluate(() => Reflect.get(window, 'releaseInitialization')?.());
    await navigation;
  }
});

test('starts closed and supports keyboard opening, Escape and focus restoration', async ({ page }) => {
  const preview = await openZoomPreview(page, { view: 'collapsed', theme: 'dark' });
  const launcher = page.getByRole('button', { name: 'Zoom simulator', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
  await expect(dialog).toBeHidden();
  expect(await launcher.boundingBox()).toMatchObject({ x: 1376, y: 836, width: 40, height: 40 });
  await launcher.focus();
  await expect(page.getByRole('tooltip').filter({ hasText: /^Zoom simulator$/ })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Preview controls' })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('simulator-desktop-dark-collapsed.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
  await preview.openSimulator();
  await preview.openSimulator();
  await preview.closeSimulator();
  await preview.closeSimulator();
  expect((await preview.snapshot()).scenarioId).toBe('zcc-inbound-voice-active');
});

test('desktop focus can leave the dialog and host outside click dismisses it', async ({ page }) => {
  const preview = await openZoomPreview(page);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Zoom simulator' });
  await expect(dialog).toHaveAttribute('aria-modal', 'false');
  await dialog.getByRole('button', { name: 'Show simulator diagnostics', exact: true }).focus();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(false);
  await page.getByRole('button', { name: 'Select engagement engagement-a', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByTestId('zoom-app-panel').getByRole('button', { name: 'Collapse app' }).click();
  expect((await preview.snapshot()).view).toBe('collapsed');
});

test('first iframe click passes through exactly once across close, reload and document reload', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const launcher = page.getByRole('button', { name: 'Zoom simulator', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Zoom simulator' });
  for (let index = 1; index <= 3; index++) {
    await launcher.click();
    await expect(dialog).toBeVisible();
    await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
    await expect(dialog).toBeHidden();
    await expect(preview.app.getByLabel('Fixture clicks')).toHaveText(String(index));
    await expect(preview.app.getByRole('button', { name: 'Fixture click count' })).toBeFocused();
  }
  await launcher.click();
  await dialog.getByRole('button', { name: 'Reload app', exact: true }).click();
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
  await expect(dialog).toBeHidden();
  await expect(preview.app.getByLabel('Fixture clicks')).toHaveText('1');
  await launcher.click();
  const navigated = page.waitForEvent('framenavigated', (frame) => frame.parentFrame() === page.mainFrame());
  await preview.app.getByLabel('Fixture clicks').evaluate(() => location.reload());
  await navigated;
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
  await expect(dialog).toBeHidden();
  await expect(preview.app.getByLabel('Fixture clicks')).toHaveText('1');
});
test('sheet at 640px traps focus and inerts background; breakpoint preserves app state', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await note.fill('Retained through breakpoint');
  const original = await note.elementHandle();
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Zoom simulator' });
  for (const width of [640, 320]) {
    await page.setViewportSize({ width, height: 640 });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
    await dialog.getByRole('button', { name: 'Reload app', exact: true }).focus();
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await page.getByTestId('zoom-app-panel').getByRole('button', { name: 'Collapse app' })
      .evaluate((element: HTMLButtonElement) => element.focus());
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: test.info().outputPath(`simulator-sheet-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(dialog).toHaveAttribute('aria-modal', 'false');
  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(false);
  await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
  await expect(dialog).toBeHidden();
  await expect(note).toHaveValue('Retained through breakpoint');
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
});
test('Running context drafts apply through an acknowledged event and discard stale changes', async ({ page }) => {
  const preview = await openZoomPreview(page);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  const control = page.getByRole('combobox', { name: 'Running context', exact: true });
  await expect(control.locator('option')).toHaveCount(13);
  await expect.poll(async () => (await preview.snapshot()).configState.status).toBe('ready');
  await control.selectOption('inMeeting');
  expect((await preview.snapshot()).runningContext).toBe('inContactCenter');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Simulator action' })).toHaveText('onRunningContextChange (inMeeting): Applied');
  expect((await preview.snapshot()).runningContext).toBe('inMeeting');
  await control.selectOption('inPhone');
  await preview.emit({ event: 'onRunningContextChange', payload: { runningContext: 'inChat', timestamp: 1 } });
  await expect(control).toHaveValue('inChat');
  await control.selectOption('inPhone');
  await preview.reset();
  await expect(control).toHaveValue('inContactCenter');
});

test('config timeout keeps common controls available and scenario selection recovers', async ({ page }) => {
  const preview = await openZoomPreview(page, { scenario: 'zcc-config-timeout' });
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('error', { timeout: 10_000 });
  const control = page.getByRole('combobox', { name: 'Running context' });
  await control.selectOption('inMeeting');
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled();
  await preview.setTheme('dark');
  await preview.setView('collapsed');
  await preview.reset();
  await preview.selectScenario('zcc-wrap-up');
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await expect.poll(async () => (await preview.snapshot()).configState.status).toBe('ready');
  await control.selectOption('inMeeting');
  await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeEnabled();
  expect([(await preview.snapshot()).theme, (await preview.snapshot()).view]).toEqual(['dark', 'collapsed']);
});

for (const outcome of ['failed', 'superseded'] as const) {
  test(`${outcome} context action never announces applied`, async ({ page }) => {
    await page.addInitScript((outcome) => {
      if (parent === window) return;
      window.addEventListener('message', (event) => {
        if (event.source !== parent || event.origin !== location.origin || event.data.type !== 'event.emit') return;
        event.stopImmediatePropagation();
        if (outcome === 'failed') parent.postMessage({ version: 1, type: 'command.result',
          requestId: event.data.requestId, ok: false, error: { code: 'COMMAND_FAILED', message: 'Rejected' } }, location.origin);
      }, { capture: true });
    }, outcome);
    const preview = await openZoomPreview(page);
    await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
    await expect.poll(async () => (await preview.snapshot()).configState.status).toBe('ready');
    await page.getByRole('combobox', { name: 'Running context' }).selectOption('inMeeting');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    const action = page.getByRole('status', { name: 'Simulator action' });
    if (outcome === 'failed') await expect(action).toContainText('failed');
    else {
      await expect(action).toHaveText('onRunningContextChange (inMeeting): Applying');
      await page.getByRole('dialog', { name: 'Zoom simulator' }).getByRole('button', { name: 'Reload app' }).click();
      await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
      await expect(action).toBeEmpty();
    }
    await expect(action).not.toContainText('Applied');
    expect((await preview.snapshot()).runningContext).toBe('inContactCenter');
  });
}
