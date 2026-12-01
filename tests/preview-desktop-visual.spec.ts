import { test, expect } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';
import { expectChromePixels, expectLayout, expectReachableActions } from './helpers/previewLayout';

const viewports = [{ width: 320, height: 640 }, { width: 390, height: 720 }, { width: 1440, height: 900 }];
for (const viewport of viewports) for (const theme of ['light', 'dark'] as const) {
  for (const view of ['collapsed', 'expanded'] as const) for (const overlay of ['closed', 'simulator', 'diagnostics']) {
    test(`${viewport.width}x${viewport.height} ${theme} ${view} ${overlay}`, async ({ page }, info) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.setViewportSize(viewport);
      await installPreviewInteractionFixture(page);
      const preview = await openZoomPreview(page, { view, theme });
      await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
      await expect.poll(async () => (await preview.snapshot()).configState.status).toBe('ready');
      const frame = page.getByTestId('zoom-preview-frame');
      const original = await frame.elementHandle();
      const note = preview.app.getByRole('textbox', { name: 'App note' });
      await note.fill('Synthetic layout note');
      const documentInput = await note.elementHandle();
      await expectLayout(page, view === 'collapsed' ? 390 : 720);
      // Sample unobscured chrome before a narrow modal covers the app.
      await expectChromePixels(page, await page.screenshot());
      if (overlay === 'simulator') await preview.openSimulator();
      if (overlay === 'diagnostics') await preview.openShellDiagnostics();
      const dialog = page.locator('dialog[open]');
      await expect(dialog).toHaveCount(overlay === 'closed' ? 0 : 1);
      if (overlay !== 'closed') {
        const box = (await dialog.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
        await expectReachableActions(page, dialog);
        await dialog.locator('.preview-overlay-content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
        expect(await dialog.getByRole('button', { name: /^Close / }).evaluate((element) => {
          const box = element.getBoundingClientRect();
          const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          return !!hit && element.contains(hit);
        }), 'Close remains exposed while overlay content scrolls').toBe(true);
        await dialog.locator('.preview-overlay-content').evaluate((element) => { element.scrollTop = 0; });
      } else {
        await expectReachableActions(page, page.getByTestId('zoom-preview-shell'));
        await expectReachableActions(page, preview.app.getByRole('main'));
      }
      await expectLayout(page, view === 'collapsed' ? 390 : 720);
      await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', theme);
      expect(await frame.evaluate((element, prior) => element === prior, original)).toBe(true);
      expect(await documentInput!.evaluate((element) => element.isConnected)).toBe(true);
      await expect(note).toHaveValue('Synthetic layout note');
      expect(errors).toEqual([]);
      await page.screenshot({ path: info.outputPath(`layout-${viewport.width}-${theme}-${view}-${overlay}.png`) });
    });
  }
}

test('rail labels never split Calendar or Whiteboards mid-word at the fixed 64px width', async ({ page }) => {
  await openZoomPreview(page);
  const rail = page.getByRole('navigation', { name: 'Workplace navigation' });
  expect((await rail.boundingBox())!.width).toBe(64);
  for (const name of ['Calendar', 'Whiteboards']) {
    const item = rail.locator(`.desktop-rail-item[title="${name}"]`);
    const label = item.locator('span');
    if (await label.count()) expect.soft(await label.evaluate((element) => {
      const range = document.createRange(); range.selectNodeContents(element);
      return range.getBoundingClientRect().height <= parseFloat(getComputedStyle(element).lineHeight) + 1;
    }), `${name} must fit on one line or use a deliberate icon-only tooltip`).toBe(true);
    else await expect(item).toHaveAccessibleName(name);
    await expect(item).toHaveAttribute('title', name);
  }
});

test('ordinary product canvas stays blank while its desktop chrome renders', async ({ preview, page }, info) => {
  await expect(preview.app.getByTestId('zoom-surface-root')).toHaveText('');
  await expect(preview.app.getByRole('heading')).toHaveCount(0);
  const screenshot = await page.screenshot({ path: info.outputPath('ordinary-blank-product.png') });
  await expectChromePixels(page, screenshot);
});
