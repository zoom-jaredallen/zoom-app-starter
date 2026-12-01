import { test, expect } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';
import { expectReachableActions } from './helpers/previewLayout';

test.beforeEach(async ({ page }) => { await installPreviewInteractionFixture(page); });

for (const kind of ['simulator', 'diagnostics'] as const) {
  const label = kind === 'simulator' ? 'Zoom simulator' : 'Simulator diagnostics';
  const trigger = kind === 'simulator' ? label : 'Open simulator diagnostics';
  test(`${kind} keyboard containment and inertness follow the exact 640px breakpoint`, async ({ page }) => {
    const preview = await openZoomPreview(page);
    await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
    const note = preview.app.getByRole('textbox', { name: 'App note' });
    await note.fill('Synthetic breakpoint identity');
    const documentInput = await note.elementHandle();
    const frame = page.getByTestId('zoom-preview-frame');
    const original = await frame.elementHandle();
    const launcher = page.getByRole('button', { name: trigger, exact: true });
    await launcher.focus();
    await page.keyboard.press('Space');
    const dialog = page.getByRole('dialog', { name: label, exact: true });
    const close = dialog.getByRole('button', { name: `Close ${label}`, exact: true });
    await expect(close).toBeFocused();
    for (const width of [641, 640, 639, 320, 390, 641]) {
      await page.setViewportSize({ width, height: 720 });
      const modal = width <= 640;
      await expect(dialog).toHaveAttribute('aria-modal', String(modal));
      expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(modal);
      await close.focus();
      await page.keyboard.press('Shift+Tab');
      if (modal) {
        expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.getByRole('button', { name: 'Close app', exact: true }).evaluate((element: HTMLButtonElement) => element.focus());
        await expect(close).toBeFocused();
        await note.evaluate((element: HTMLInputElement) => element.focus());
        expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
      } else {
        await note.focus();
        await expect(note).toBeFocused();
      }
      expect(await frame.evaluate((element, prior) => element === prior, original)).toBe(true);
      expect(await documentInput!.evaluate((element) => element.isConnected)).toBe(true);
    }
    await close.focus();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(launcher).toBeFocused();
    await expect(note).toHaveValue('Synthetic breakpoint identity');
    await page.keyboard.press('Enter');
    await expect(close).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 900 });
    await preview.app.getByRole('button', { name: 'Fixture click count' }).click();
    await expect(dialog).toBeHidden();
    await expect(preview.app.getByLabel('Fixture clicks')).toHaveText('1');
    await expect(preview.app.getByRole('button', { name: 'Fixture click count' })).toBeFocused();
  });
}

test('long JSON and failed command text wrap without concealing Close or Apply', async ({ page }, info) => {
  const failure = 'SyntheticFailure'.repeat(16);
  await page.addInitScript((message) => {
    if (parent === window) return;
    window.addEventListener('message', (event) => {
      if (event.source !== parent || event.origin !== location.origin || event.data.type !== 'event.emit' ||
        event.data.payload.event !== 'onRunningContextChange') return;
      event.stopImmediatePropagation();
      parent.postMessage({ version: 1, type: 'command.result', requestId: event.data.requestId,
        ok: false, error: { code: 'COMMAND_FAILED', message } }, location.origin);
    }, { capture: true });
  }, failure);
  await page.setViewportSize({ width: 320, height: 640 });
  const preview = await openZoomPreview(page, { scenario: 'zcc-variable-change', theme: 'dark' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.openSimulator();
  const dialog = page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
  const value = JSON.stringify('LongSyntheticValue'.repeat(256));
  await dialog.getByRole('textbox', { name: 'Variable value' }).fill(value);
  const apply = dialog.getByRole('button', { name: 'Apply variable', exact: true });
  await apply.focus();
  await page.keyboard.press('Enter');
  await expect(preview.app.getByLabel('Engagement variables')).toContainText('LongSyntheticValue');
  await dialog.getByRole('textbox', { name: 'Variable value' }).fill('{invalid');
  await apply.click();
  await expect(dialog.getByRole('alert')).toHaveText('Enter valid JSON');
  await dialog.getByRole('combobox', { name: 'Running context', exact: true }).selectOption('inMeeting');
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(dialog.getByRole('status', { name: 'Simulator action' }))
    .toHaveText('onRunningContextChange (inMeeting): Preview command failed (COMMAND_FAILED)');
  await expectReachableActions(page, dialog);
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.locator('.preview-overlay-content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await dialog.getByRole('button', { name: 'Close Zoom simulator' }).evaluate((element) =>
    element.getBoundingClientRect().top >= 0)).toBe(true);
  await page.screenshot({ path: info.outputPath('long-error-sheet.png') });
  await preview.openShellDiagnostics();
  const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
  await drawer.locator('summary').filter({ hasText: /^onEngagementVariableValueChange$/ }).last().click();
  await expect(drawer.locator('details[open] pre')).toContainText('LongSyntheticValue');
  await expect(page.getByTestId('zoom-preview-snapshot')).toContainText('[MaxDepth]');
  for (const element of await drawer.locator('pre, [role="status"]').all()) {
    expect(await element.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await expectReachableActions(page, drawer);
  await expect(drawer.getByRole('button', { name: 'Close Simulator diagnostics' })).toBeInViewport();
  await page.screenshot({ path: info.outputPath('long-json-diagnostics.png') });
});

test('raw acknowledged commands work with diagnostics and the app closed', async ({ page }) => {
  const preview = await openZoomPreview(page, { scenario: 'zcc-variable-change' });
  const note = preview.app.getByRole('textbox', { name: 'App note' });
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await note.fill('Retained closed app');
  const original = await note.elementHandle();
  await page.getByRole('button', { name: 'Close app', exact: true }).focus();
  await page.keyboard.press('Space');
  const reopen = page.getByRole('button', { name: 'Reopen app', exact: true });
  await expect(reopen).toBeFocused();
  for (const visible of [false, true, false]) {
    if (visible) await preview.openShellDiagnostics();
    else {
      const close = page.getByRole('button', { name: 'Close Simulator diagnostics' });
      if (await close.isVisible()) await close.click();
    }
    const result = await preview.rawCommand({ type: 'event.emit', payload: {
      event: 'onEngagementVariableValueChange', payload: { timestamp: Number(visible),
        variables: [{ id: 'synthetic-tier', value: visible ? 'visible' : 'closed' }] },
    } });
    expect(result.ok).toBe(true);
    await expect(preview.app.getByLabel('Engagement variables')).toContainText(visible ? 'visible' : 'closed');
    expect((await preview.rawCommand({ type: 'snapshot.request', payload: {} })).ok).toBe(true);
    await expect(page.getByTestId('zoom-preview-frame')).toBeHidden();
  }
  await reopen.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Collapse app', exact: true })).toBeFocused();
  await expect(note).toHaveValue('Retained closed app');
  expect(await original!.evaluate((element) => element.isConnected)).toBe(true);
});

test('reduced motion keeps the shell and both overlays static and usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const preview = await openZoomPreview(page);
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const open of [preview.openSimulator, preview.openShellDiagnostics]) {
      await open();
      expect(await page.locator('.preview-shell').evaluate((shell) =>
        [shell, ...shell.querySelectorAll('*')].every((element) => {
          const style = getComputedStyle(element);
          return style.animationName === 'none' && style.transitionDuration.split(',').every((value) => parseFloat(value) === 0);
        }))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
  }
});
