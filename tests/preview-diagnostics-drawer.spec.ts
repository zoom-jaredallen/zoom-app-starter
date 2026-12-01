import { test, expect, attachPreviewArtifacts } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';
import { holdDiagnosticsCommand, releaseDiagnosticsCommand, installDiagnosticsCommandGate } from './helpers/previewDiagnosticsHarness';

test.beforeEach(async ({ page }) => {
  await installDiagnosticsCommandGate(page);
  await installPreviewInteractionFixture(page);
});

test('on-demand diagnostics preserve iframe geometry, document, input and launcher focus', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const launcher = page.getByRole('button', { name: 'Open simulator diagnostics', exact: true });
  expect(await launcher.count()).toBe(1);
  const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
  await expect(drawer).toBeHidden();
  await expect(page.getByTestId('zoom-preview-snapshot')).toBeHidden();
  const frame = page.getByTestId('zoom-preview-frame');
  const original = await frame.elementHandle();
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await note.fill('Retained through diagnostics');
  await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
  const documentInput = await note.elementHandle();
  await note.evaluate(() => { Object.assign(window, { diagnosticsMarker: 'same-document' }); });
  for (const width of [1440, 640, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const before = (await frame.boundingBox())!;
    await launcher.focus();
    await page.keyboard.press('Enter');
    await expect(drawer).toBeVisible();
    await expect(drawer).toHaveAttribute('aria-modal', String(width <= 640));
    await expect(drawer.getByRole('button', { name: 'Close Simulator diagnostics' })).toBeFocused();
    expect(await frame.boundingBox()).toEqual(before);
    await expect(drawer.getByLabel('App viewport size')).toHaveText(`${Math.round(before.width)} x ${Math.round(before.height)}`);
    const box = (await drawer.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(900);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const close = drawer.getByRole('button', { name: 'Close Simulator diagnostics' });
    const header = await close.boundingBox();
    await drawer.locator('.preview-overlay-content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
    expect(await close.boundingBox()).toEqual(header);
    await expect(close).toBeInViewport();
    await page.screenshot({ path: test.info().outputPath(`diagnostics-${width}.png`) });
    await drawer.locator('summary').first().focus();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(launcher).toBeFocused();
    expect(await frame.boundingBox()).toEqual(before);
    await expect(note).toHaveValue('Retained through diagnostics');
    expect(await documentInput!.evaluate((element) => element.isConnected)).toBe(true);
    expect(await note.evaluate(() => Reflect.get(window, 'diagnosticsMarker'))).toBe('same-document');
  }
  expect(await frame.evaluate((element, prior) => element === prior, original)).toBe(true);
  await expect(preview.app.getByLabel('Fixture clicks')).toHaveText('1');
});

test('switching overlays transfers focus and keeps the diagnostics launcher mounted', async ({ page }) => {
  const preview = await openZoomPreview(page);
  const launcher = page.getByRole('button', { name: 'Open simulator diagnostics', exact: true });
  const original = await launcher.elementHandle();
  const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
  const simulator = page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await preview.openSimulator();
    await simulator.getByRole('button', { name: 'Show simulator diagnostics' }).click();
    await expect(simulator).toBeHidden();
    await expect(drawer).toBeVisible();
    const close = drawer.getByRole('button', { name: 'Close Simulator diagnostics' });
    await expect(close).toBeFocused();
    expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
    if (width === 320) {
      await page.keyboard.press('Tab');
      await expect(drawer.getByRole('button', { name: 'Clear trace' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(drawer.locator('summary').first()).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(drawer.locator('details[open]')).toHaveCount(1);
      await close.focus();
      await page.keyboard.press('Shift+Tab');
      await expect(drawer.getByRole('button', { name: 'Copy sanitized snapshot' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
    }
    await close.click();
    await expect(launcher).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await launcher.click();
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await expect(drawer).toBeHidden();
  await expect(simulator.getByRole('button', { name: 'Close Zoom simulator' })).toBeFocused();
});

test('compact SDK log caps entries at 200, sanitizes display, copy and artifacts, and clears only trace', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  // Deliberately exercise a supported read failure; healthy sessions must not call unsupported APIs.
  const preview = await openZoomPreview(page, { scenario: 'zcc-sdk-error' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.app.getByRole('textbox', { name: 'App note' }).fill('Clear retains app input');
  for (let index = 0; index < 16; index++) await preview.emit({ event: 'onRunningContextChange',
    payload: { timestamp: index, runningContext: 'inContactCenter' } });
  await preview.emit({ event: 'onEngagementVariableValueChange', payload: { timestamp: 17,
    variables: [{ id: 'synthetic-payload', value: { access_token: 'fake-task6', safe: 'visible-value' } }] } });
  await expect.poll(async () => (await preview.trace()).length).toBeGreaterThan(200);
  await preview.openShellDiagnostics();
  const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
  expect(await drawer.getByRole('heading', { name: 'SDK event log' }).count()).toBe(1);
  const log = page.getByTestId('zoom-preview-timeline');
  await expect(log.locator('tbody tr')).toHaveCount(200);
  await expect(log.locator('details[open]')).toHaveCount(0);
  for (const label of ['call', 'result', 'event', 'error']) {
    await expect(log.locator('td:last-child').filter({ hasText: new RegExp(`^${label}$`) }).first()).toBeVisible();
  }
  await log.locator('summary').last().click();
  expect(await drawer.textContent()).not.toContain('fake-task6');
  await drawer.getByRole('button', { name: 'Copy sanitized snapshot' }).click();
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Snapshot copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).not.toContain('fake-task6');
  expect(JSON.parse(copied).scenarioId).toBe('zcc-sdk-error');
  const before = await preview.snapshot();
  await attachPreviewArtifacts(page, info);
  for (const attachment of info.attachments.filter((item) => item.contentType === 'application/json')) {
    expect(attachment.body!.toString()).not.toContain('fake-task6');
    expect(() => JSON.parse(attachment.body!.toString())).not.toThrow();
  }
  await drawer.getByRole('button', { name: 'Clear trace' }).click();
  await expect(log.locator('tbody tr')).toHaveCount(0);
  const after = await preview.snapshot();
  expect({ ...after, trace: [] }).toEqual({ ...before, trace: [] });
  await drawer.getByRole('button', { name: 'Close Simulator diagnostics' }).click();
  await expect(preview.app.getByRole('textbox', { name: 'App note' })).toHaveValue('Clear retains app input');
});

test('pending, applied and failed commands remain separate from SDK log entries', async ({ page }) => {
  const preview = await openZoomPreview(page);
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
  for (const outcome of ['applied', 'failed'] as const) {
    await preview.openSimulator();
    await page.getByRole('combobox', { name: 'Running context', exact: true })
      .selectOption(outcome === 'applied' ? 'inMeeting' : 'inPhone');
    await holdDiagnosticsCommand(page, 'event.emit');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await preview.openShellDiagnostics();
    const action = drawer.getByRole('status', { name: 'Last simulator command' });
    await expect(action).toHaveAttribute('data-phase', 'pending');
    await expect(action).toHaveText('event.emit: pending');
    await expect(drawer.getByRole('button', { name: 'Clear trace' })).toBeDisabled();
    await releaseDiagnosticsCommand(page, outcome);
    await expect(action).toHaveAttribute('data-phase', outcome);
    await expect(action).toContainText(`event.emit: ${outcome}`);
    const log = page.getByTestId('zoom-preview-timeline');
    await expect(log).not.toContainText('event.emit');
    await expect(log).not.toContainText('Synthetic command failure');
    expect((await preview.snapshot()).runningContext).toBe('inMeeting');
    if (outcome === 'failed') await expect(action).not.toContainText('applied');
  }
});

test('clipboard and clear failures announce truthful feedback and retain SDK entries', async ({ page }) => {
  const preview = await openZoomPreview(page);
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.openShellDiagnostics();
  await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', {
    configurable: true, value: async () => { throw new DOMException('Denied', 'NotAllowedError'); },
  }); });
  await page.getByRole('button', { name: 'Copy sanitized snapshot' }).click();
  const status = page.getByTestId('zoom-preview-status');
  await expect(status).toContainText('Snapshot copy failed');
  expect(await page.getByRole('status', { name: 'Snapshot copy', exact: true }).count()).toBe(1);
  await expect(page.getByRole('status', { name: 'Snapshot copy', exact: true })).toHaveText('Snapshot copy failed');
  await expect(status).not.toContainText('Snapshot copied');
  const before = await preview.trace();
  await holdDiagnosticsCommand(page, 'trace.clear');
  await page.getByRole('button', { name: 'Clear trace' }).click();
  await releaseDiagnosticsCommand(page, 'failed');
  await expect(status).toContainText('Trace clear failed');
  await expect(status).not.toContainText('Trace cleared');
  expect(await preview.trace()).toEqual(before);
  await expect(page.getByRole('status', { name: 'Last simulator command' })).toHaveAttribute('data-phase', 'failed');
});
