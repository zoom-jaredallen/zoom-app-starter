import { test, expect } from './helpers/previewTest';
import { openZoomPreview } from './helpers/previewDriver';
import { expectPrimaryWorkspace } from './helpers/previewLayout';
import { installPreviewInteractionFixture } from './helpers/previewInteractionFixture';

for (const theme of ['light', 'dark'] as const) {
  test(`the product UI kit fits and responds in ${theme} theme`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme === 'light' ? 'dark' : 'light' });
    await installPreviewInteractionFixture(page, 'product-ui');
    const preview = await openZoomPreview(page, { theme });
    const canvas = preview.app.getByRole('main');
    const subject = preview.app.getByRole('textbox', { name: 'Subject' });
    const note = preview.app.getByRole('textbox', { name: 'Case note' });
    const save = preview.app.getByRole('button', { name: 'Save note' });
    const reset = preview.app.getByRole('button', { name: 'Clear note' });
    const heading = preview.app.getByRole('heading', { name: 'Case notes' });
    const frame = page.getByTestId('zoom-preview-frame');
    await expect(heading).toBeVisible({ timeout: 5000 });
    await expect(preview.app.locator('html')).toHaveCSS('color-scheme', theme);
    await expect(save).toHaveCSS('background-color', theme === 'light' ? 'rgb(13, 107, 222)' : 'rgb(79, 156, 255)');
    await expect(save).toHaveCSS('color', theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(17, 18, 20)');
    await expect(note).toHaveAccessibleDescription('Notes stay in this preview.');
    await expect(save).toBeDisabled();
    await subject.fill('Case review');
    await note.fill('Follow up on the synthetic engagement.');
    await note.press('Tab');
    await expect(save).toBeFocused();
    await expect(save).toHaveCSS('outline-style', 'solid');
    await save.press('Enter');
    await expect(preview.app.getByRole('status')).toHaveText('Note saved');
    for (const [view, width, height] of [['expanded', 1440, 850], ['collapsed', 390, 650],
      ['collapsed', 320, 540]] as const) {
      await page.setViewportSize({ width, height });
      await preview.setView(view);
      await preview.closeSimulator();
      await expectPrimaryWorkspace(page, [heading, note, save, reset], frame);
      if (width === 320) await expect(subject).toBeHidden();
      else await expectPrimaryWorkspace(page, [subject], frame);
      expect(await canvas.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await frame.screenshot({ path: info.outputPath(`product-ui-${theme}-${width}.png`) });
    }
    await reset.click();
    await expect(note).toHaveValue('');
    await expect(save).toBeDisabled();
    await preview.selectScenario('zcc-sdk-error');
    await preview.closeSimulator();
    await expect(preview.app.getByText('No engagement available')).toBeVisible();
  });
}
