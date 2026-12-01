import { expect, test } from '@playwright/test';
import { expectDiagnosticsDisabled } from './helpers/releaseUi';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('zoom-surface-root')).toHaveAttribute('data-debug', 'false');
});

test('release readiness is not reported while runtime configuration is pending', async ({ page }) => {
  let finish = () => {};
  const held = new Promise<void>((resolve) => { finish = resolve; });
  await page.route('**/api/zoom/config', async (route) => { await held; await route.continue(); });
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    const shell = page.getByTestId('zoom-surface-root');
    await expect(shell).toBeVisible();
    expect(await shell.getAttribute('data-debug')).toBeNull();
  } finally { finish(); }
  await expectDiagnosticsDisabled(page);
});

test('release assertion rejects a diagnostic button even outside its usual wrapper', async ({ page }) => {
  await page.getByTestId('zoom-surface-root').evaluate((root) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', 'Open debug panel');
    root.append(button);
  });
  await expect(expectDiagnosticsDisabled(page)).rejects.toThrow(/diagnostic buttons/);
});

test('release assertion rejects reserved debug padding without a diagnostic button', async ({ page }) => {
  await page.getByTestId('zoom-surface-root').evaluate((root) => { root.style.paddingTop = '48px'; });
  await expect(expectDiagnosticsDisabled(page)).rejects.toThrow(/debug padding/);
});

test('release assertion rejects a content offset even with zero shell padding', async ({ page }) => {
  await page.locator('.zoom-surface-content').evaluate((content) => { content.style.marginTop = '48px'; });
  await expect(expectDiagnosticsDisabled(page)).rejects.toThrow(/content offset/);
});
