import { expect, type Page } from '@playwright/test';
import type { PreviewRequest } from '../../src/preview/previewClient';

export async function installDiagnosticsCommandGate(page: Page) {
  await page.addInitScript(() => {
    if (parent === window) return;
    function hold(event: MessageEvent) {
      const type = Reflect.get(window, 'diagnosticsCommandType');
      if (!type || event.source !== parent || event.origin !== location.origin || event.data.type !== type) return;
      event.stopImmediatePropagation();
      Reflect.deleteProperty(window, 'diagnosticsCommandType');
      Object.assign(window, { releaseDiagnosticsCommand(outcome: 'applied' | 'failed') {
        Reflect.deleteProperty(window, 'releaseDiagnosticsCommand');
        if (outcome === 'failed') parent.postMessage({ version: 1, type: 'command.result',
          requestId: event.data.requestId, ok: false,
          error: { code: 'COMMAND_FAILED', message: 'Synthetic command failure' } }, location.origin);
        else window.dispatchEvent(new MessageEvent('message', {
          data: event.data, source: event.source, origin: event.origin,
        }));
      } });
    }
    window.addEventListener('message', hold, { capture: true });
  });
}

export async function holdDiagnosticsCommand(page: Page, type: PreviewRequest['type']) {
  await page.getByTestId('zoom-preview-frame').contentFrame().locator('body').evaluate((_body, type) => {
    Reflect.set(window, 'diagnosticsCommandType', type);
  }, type);
}

export async function releaseDiagnosticsCommand(page: Page, outcome: 'applied' | 'failed') {
  await expect.poll(() => page.getByTestId('zoom-preview-frame').contentFrame().locator('body')
    .evaluate(() => typeof Reflect.get(window, 'releaseDiagnosticsCommand'))).toBe('function');
  await page.getByTestId('zoom-preview-frame').contentFrame().locator('body').evaluate((_body, outcome) => {
    Reflect.get(window, 'releaseDiagnosticsCommand')(outcome);
  }, outcome);
}
