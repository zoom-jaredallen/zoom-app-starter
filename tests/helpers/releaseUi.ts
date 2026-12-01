import { expect, type Page } from '@playwright/test';

export async function expectDiagnosticsDisabled(page: Page) {
  const shell = page.getByTestId('zoom-surface-root');
  // The attribute is resolved only after runtime config loads; don't certify the initial render.
  await expect(shell).toHaveAttribute('data-debug', 'false');
  expect(await page.getByRole('button', { name: /^(Open|Close) debug panel$/ }).count(),
    'diagnostic buttons must be absent').toBe(0);
  expect(await page.locator('.debug-anchor, .debug-trigger, .debug-popover').count(),
    'diagnostic containers must be absent').toBe(0);
  expect(await page.getByRole('dialog', { name: 'Debug diagnostics', exact: true }).count(),
    'diagnostic dialogs must be absent').toBe(0);
  expect(await shell.evaluate((element) => getComputedStyle(element).paddingTop),
    'reserved debug padding must be absent').toBe('0px');
  const offset = await shell.evaluate((element) => {
    const content = element.querySelector('.zoom-surface-content');
    if (!content) throw new Error('The surface content region is missing');
    return content.getBoundingClientRect().top - element.getBoundingClientRect().top -
      parseFloat(getComputedStyle(element).borderTopWidth);
  });
  expect(Math.abs(offset), 'reserved debug content offset must be absent').toBeLessThanOrEqual(1);
}
