import { build } from 'esbuild';
import {genericContract} from './genericContract';
import {fetchFixtureDocument} from './fixtureDocument';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test, type Page } from '@playwright/test';

const modulePath = '/__test__/preview-interaction.js';
let bundle: Promise<string> | undefined;

function fixtureBundle() {
  bundle ??= build({
    entryPoints: [resolve(__dirname, '../fixtures/PreviewInteractionApp.tsx')],
    plugins:[genericContract], bundle: true, write: false, format: 'esm', platform: 'browser', jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"development"',
      'process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID': '""',
      'process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI': '""',
      'process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE': '"false"',
      'process.env.NEXT_PUBLIC_DEBUG_ZOOM_APP': '"false"',
    },
  }).then((result) => result.outputFiles[0].text);
  return bundle;
}

export async function installPreviewInteractionFixture(page: Page, variant: 'interaction' | 'product-ui' = 'interaction'): Promise<void> {
  const origin = new URL(test.info().project.use.baseURL!).origin;
  const javascript = await fixtureBundle();
  const styles = variant === 'product-ui'
    ? ['src/ui/tokens.css', 'app/globals.css', 'src/ui/controls.css', 'tests/fixtures/product-ui-example.css']
      .map((path) => readFileSync(resolve(__dirname, '../..', path), 'utf8')).join('\n')
    : 'main { display: grid; justify-items: start; gap: 8px; } output { max-width: 100%; overflow-wrap: anywhere; }';
  await page.route((url) => url.origin === origin && url.pathname === modulePath && !url.search,
    async (route) => {
      if (route.request().method() !== 'GET' || route.request().resourceType() !== 'script') {
        await route.fallback(); return;
      }
      await route.fulfill({ contentType: 'text/javascript', body: javascript });
    });
  await page.route((url) => url.origin === origin && url.pathname === '/' &&
    url.searchParams.get('zoomPreview') === '1', async (route) => {
    const request = route.request();
    if (request.method() !== 'GET' || request.resourceType() !== 'document' ||
      request.frame().parentFrame() !== page.mainFrame()) {
      await route.fallback(); return;
    }
    const response = await fetchFixtureDocument(route);
    if (!response.ok()) { await route.fulfill({ response }); return; }
    await route.fulfill({ response, body: `<!doctype html><html><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <style>${styles}</style></head><body>
      <div id="fixture-root" data-variant="${variant}"></div><script type="module" src="${modulePath}"></script></body></html>` });
  });
}
