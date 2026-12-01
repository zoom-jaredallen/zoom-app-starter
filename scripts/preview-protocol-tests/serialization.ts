import type { Page } from '@playwright/test';
import type { PreviewCommand } from '../../src/preview/protocol';

// Compile-time contract: Playwright must be able to transport every command without type recursion errors.
export function evaluatePreviewCommand(page: Page, command: PreviewCommand) {
  return page.evaluate((input) => input, command);
}
