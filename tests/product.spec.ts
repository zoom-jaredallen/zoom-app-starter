import { expect, test } from './helpers/previewTest';
import { expectPrimaryWorkspace } from './helpers/previewLayout';

test.use({ previewOptions: { view: 'collapsed' } });

for (const theme of ['light', 'dark'] as const) {
  for (const width of [320, 390]) {
    for (const height of [340, 553]) {
      const tag = width === 320 && height === 340 && theme === 'light' ? ['@product-quick'] : [];
      test(`product at ${width}×${height} in ${theme}`, { tag }, async ({ page, preview }, info) => {
        await preview.setTheme(theme);
        const frame = await preview.setFrameSize({ width, height });
        await expect(preview.app.locator('html')).toHaveAttribute('data-theme', theme);

        // Replace this block with the feature's user action, expected result and primary controls.
        // For a translator, enter a callsign, assert the translation and check both fit together.
        const canvas = preview.app.getByRole('region', { name: 'Zoom app canvas', exact: true });
        await expect(canvas).toBeEmpty();
        await expect(canvas.locator(':scope > *')).toHaveCount(0);
        await expectPrimaryWorkspace(page, [canvas], frame);

        const body = await frame.screenshot({ path: info.outputPath('product.png') });
        await info.attach('product.png', { body, contentType: 'image/png' });
      });
    }
  }
}
