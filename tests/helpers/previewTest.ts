import { test as base, expect, type Page, type TestInfo } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { sanitizePayload } from '../../src/debug/trace';
import { getZoomPreviewDriver, initializeZoomPreviewDriver, openZoomPreview,
  type PreviewOptions, type ZoomPreviewDriver } from './previewDriver';

import {installGenericSurfaceFixture} from './genericSurfaceFixture';
export { expect };
export const test = base.extend<{
  genericHostContract:boolean; previewOptions: PreviewOptions; preview: ZoomPreviewDriver; forbiddenRequests: string[];
  previewEnvironment: { driver: ZoomPreviewDriver; requests: string[] };
}>({
  genericHostContract:[false,{option:true}],
  previewOptions: [{}, { option: true }],
  previewEnvironment: [async ({ context, page, genericHostContract }, provide, info) => {
    const requests: string[] = [];
    let failed = false;
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    try {
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (/^\/api\/zoom\/(?:oauth(?:\/|$)|me(?:\/|$))/.test(url.pathname) ||
          /(?:^|\.)zoom\.(?:us|com)$/.test(url.hostname)) {
          requests.push(`${route.request().method()} ${url.origin}${url.pathname}`);
          await route.abort('blockedbyclient');
        } else await route.continue();
      });
      if(genericHostContract)await installGenericSurfaceFixture(page);
      const driver = await initializeZoomPreviewDriver(page);
      await provide({ driver, requests });
      expect(requests, 'preview must not reach real Zoom OAuth/API endpoints').toEqual([]);
      expect(pageErrors, 'preview must not throw browser errors').toEqual([]);
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      if (failed || info.status !== info.expectedStatus || info.title.includes('@smoke')) {
        await attachPreviewArtifacts(page, info);
        if (info.title.includes('@smoke') && !page.isClosed()) {
          await page.screenshot({ path: info.outputPath('preview-smoke.png'), fullPage: true });
          await info.attach('preview-smoke.png', { path: info.outputPath('preview-smoke.png'), contentType: 'image/png' });
          const driver = getZoomPreviewDriver(page);
          if (driver) {
            await driver.closeSimulator();
            const debug = driver.app.getByRole('button', { name: 'Close debug panel', exact: true });
            if (await debug.isVisible()) await debug.click();
            await page.getByTestId('zoom-preview-frame').screenshot({ path: info.outputPath('app-clean.png') });
            await info.attach('app-clean.png', { path: info.outputPath('app-clean.png'), contentType: 'image/png' });
          }
        }
      }
    }
  }, { auto: true }],
  forbiddenRequests: async ({ previewEnvironment }, provide) => { await provide(previewEnvironment.requests); },
  preview: async ({ page, previewOptions, previewEnvironment }, provide) => {
    void previewEnvironment;
    await provide(await openZoomPreview(page, previewOptions));
  },
});

export async function attachPreviewArtifacts(page: Page, info: TestInfo) {
  const driver = getZoomPreviewDriver(page);
  let snapshot: unknown = driver?.lastSnapshot() ?? { unavailable: true };
  try { if (driver) snapshot = await driver.rawCommand({ type: 'snapshot.request', payload: {} }, 1_000)
    .then((result) => result.ok ? result.result : snapshot); } catch { /* Retain the last validated snapshot. */ }
  const trace = snapshot && typeof snapshot === 'object' && 'trace' in snapshot ? snapshot.trace : [];
  for (const [name, payload] of [['zoom-preview-snapshot.json', snapshot], ['zoom-sdk-trace.json', trace]]) {
    const body = Buffer.from(JSON.stringify(sanitizePayload(payload), null, 2));
    await writeFile(info.outputPath(String(name)), body);
    await info.attach(String(name), { body, contentType: 'application/json' });
  }
}
