import { expect, test } from '@playwright/test';
import { expectDiagnosticsDisabled } from './helpers/releaseUi';

// Exercise the delivered app itself: no config interception, SDK fixture or feature-specific UI assumptions.
for (const theme of ['light', 'dark'] as const) {
  for (const [width, height] of [[320, 340], [390, 553], [568, 497], [720, 565]]) {
    test(`release has no diagnostic chrome or gutter at ${width}x${height} in ${theme}`, async ({ page, request }, info) => {
      const config = await request.get('/api/zoom/config');
      expect(config.status(), 'release runtime config must be reachable').toBe(200);
      expect(await config.json(), 'release must disable diagnostic, mock and simulator modes').toMatchObject({
        debug: false, mockMode: false, previewMode: false,
      });
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: theme });
      const response = await page.goto('/');
      expect(response?.status(), 'delivered app must load successfully').toBe(200);
      await expect(page.getByTestId('zoom-surface-root')).toBeVisible();
      await expectDiagnosticsDisabled(page);
      await page.screenshot({ path: info.outputPath('release-clean.png') });
    });
  }
}
