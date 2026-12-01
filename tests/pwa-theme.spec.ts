import { test, expect } from './helpers/pwaTest';
import { installPwaFixture, openPwaFixture } from './helpers/pwaFixture';
import { blockPwaStorage, installPwaNativeConfig } from './helpers/pwaSdk';
import { initializeZoomPreviewDriver, openZoomPreview } from './helpers/previewDriver';

for (const parentTheme of ['light', 'dark'] as const) {
  test(`independent ${parentTheme} host never implies automatic Zoom appearance detection`, async ({ page, baseURL }) => {
    const browser = parentTheme === 'light' ? 'dark' : 'light';
    await page.emulateMedia({ colorScheme: browser });
    await installPwaFixture(page, baseURL!, { parentTheme });
    const app = await openPwaFixture(page);
    const root = app.getByTestId('pwa-calculator');
    await expect(page.locator('html')).toHaveAttribute('data-theme', parentTheme);
    await expect(root).toHaveAttribute('data-theme', browser);
    await expect(root).toHaveAttribute('data-theme-source', 'browser');
    await expect(root).toHaveAttribute('data-preference', 'system');
    await page.emulateMedia({ colorScheme: parentTheme });
    await expect(root).toHaveAttribute('data-theme', parentTheme);
    await expect(root).toHaveAttribute('data-theme-source', 'browser');
    const child = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame())!;
    await child.evaluate(async (mode) => {
      window.dispatchEvent(new MessageEvent('message', { origin: 'https://untrusted.example.invalid', source: parent,
        data: { theme: mode, type: 'theme.set', payload: { theme: mode } } }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    }, browser);
    await expect(root).toHaveAttribute('data-theme', parentTheme);
  });
}

test('explicit appearance survives reload, wins over browser and follows real storage changes', async ({ page, context, baseURL }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await installPwaFixture(page, baseURL!);
  let app = await openPwaFixture(page);
  await app.getByRole('combobox', { name: 'Appearance', exact: true }).selectOption('light');
  await expect(app.getByTestId('pwa-calculator')).toHaveAttribute('data-theme-source', 'user');
  await page.reload({ waitUntil: 'domcontentloaded' });
  app = page.frameLocator('[data-testid="zoom-preview-frame"]');
  const root = app.getByTestId('pwa-calculator');
  await expect(root).toHaveAttribute('data-ready', 'ready');
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveAttribute('data-preference', 'light');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  const other = await context.newPage();
  await installPwaFixture(other, baseURL!);
  const secondApp = await openPwaFixture(other);
  const appearance = secondApp.getByRole('combobox', { name: 'Appearance', exact: true });
  await expect(appearance).toHaveValue('light');
  await appearance.selectOption('dark');
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(root).toHaveAttribute('data-preference', 'dark');
  await appearance.selectOption('system');
  await expect(root).toHaveAttribute('data-preference', 'system');
  await expect(root).toHaveAttribute('data-theme-source', 'browser');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(root).toHaveAttribute('data-theme', 'light');
  await other.close();
});

for (const blocked of ['getter', 'methods'] as const) {
  test(`blocked storage ${blocked} keeps startup, preferences and calculator usable`, async ({ page, baseURL }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await blockPwaStorage(page, blocked);
    await installPwaFixture(page, baseURL!);
    const app = await openPwaFixture(page);
    const root = app.getByTestId('pwa-calculator');
    const appearance = app.getByRole('combobox', { name: 'Appearance', exact: true });
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await appearance.selectOption('light');
    await expect(root).toHaveAttribute('data-theme', 'light');
    await expect(root).toHaveAttribute('data-theme-source', 'user');
    await app.getByRole('textbox', { name: 'Expression' }).fill('7 × 6');
    await app.getByRole('button', { name: 'Calculate', exact: true }).click();
    await expect(app.getByRole('status', { name: 'Result' })).toHaveText('42');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(root).toHaveAttribute('data-ready', 'ready');
    await expect(root).toHaveAttribute('data-theme', 'dark');
    await expect(root).toHaveAttribute('data-theme-source', 'browser');
  });
}

test('simulator system/light/dark ignore real preferences and never persist their override', async ({ page, baseURL }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await installPwaFixture(page, baseURL!);
  const real = await openPwaFixture(page);
  await real.getByRole('combobox', { name: 'Appearance', exact: true }).selectOption('light');
  const stored = await page.evaluate(() => JSON.stringify(localStorage));
  await page.unroute('**/api/zoom/config');
  await installPwaFixture(page, baseURL!, { simulator: true });
  await initializeZoomPreviewDriver(page);
  const preview = await openZoomPreview(page, { theme: 'system' });
  const root = preview.app.getByTestId('pwa-calculator');
  const appearance = preview.app.getByRole('combobox', { name: 'Appearance', exact: true });
  for (const theme of ['system', 'light', 'dark'] as const) {
    await preview.setTheme(theme);
    await expect(root).toHaveAttribute('data-theme', theme === 'system' ? 'dark' : theme);
    await expect(root).toHaveAttribute('data-theme-source', 'simulator');
    await expect(appearance).toBeDisabled();
    expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(stored);
  }
  // A fresh non-simulator document restores the real stored preference.
  await installPwaNativeConfig(page);
  const app = await openPwaFixture(page);
  await expect(app.getByTestId('pwa-calculator')).toHaveAttribute('data-theme', 'light');
  await expect(app.getByTestId('pwa-calculator')).toHaveAttribute('data-theme-source', 'user');
});
