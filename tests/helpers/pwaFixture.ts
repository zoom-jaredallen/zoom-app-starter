import { build } from 'esbuild';
import {genericContract} from './genericContract';
import {fetchFixtureDocument} from './fixtureDocument';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { calculatorStyles, hostStyles } from '../fixtures/PwaStyles';
import { installPwaSdk, type PwaSdkMode } from './pwaSdk';

const hostPath = '/__test__/pwa-host';
const modulePath = '/__test__/pwa-calculator.js';
let bundle: Promise<string> | undefined;

export type PwaOptions = { sdk?: PwaSdkMode; parentTheme?: 'light' | 'dark'; simulator?: boolean };

export async function installPwaFixture(page: Page, baseURL: string, options: PwaOptions = {}) {
  const origin = new URL(baseURL).origin;
  bundle ??= build({ entryPoints: [resolve(__dirname, '../fixtures/PwaCalculator.tsx')], bundle: true,
    plugins:[genericContract], write: false, format: 'esm', platform: 'browser', jsx: 'automatic', define: {
      'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID': '""',
      'process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI': '""', 'process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE': '"false"',
      'process.env.NEXT_PUBLIC_DEBUG_ZOOM_APP': '"false"',
    } }).then((result) => result.outputFiles[0].text);
  const javascript = await bundle;
  const styles = ['src/ui/tokens.css', 'app/globals.css', 'src/ui/controls.css']
    .map((path) => readFileSync(resolve(__dirname, '../..', path), 'utf8')).join('\n');
  if (!options.simulator) await installPwaSdk(page, options.sdk ?? 'missing');
  await page.route((url) => url.origin === origin && url.pathname === modulePath && !url.search,
    async (route) => {
      if (route.request().method() !== 'GET' || route.request().resourceType() !== 'script') return route.fallback();
      await route.fulfill({ contentType: 'text/javascript', body: javascript });
    });
  await page.route((url) => url.origin === origin && url.pathname === '/' &&
    (url.searchParams.get('pwaFixture') === '1' || url.searchParams.get('zoomPreview') === '1'), async (route) => {
    const request = route.request();
    if (request.method() !== 'GET' || request.resourceType() !== 'document' ||
      request.frame().parentFrame() !== page.mainFrame()) return route.fallback();
    const response = await fetchFixtureDocument(route);
    if (!response.ok()) return route.fulfill({ response });
    // Preserve CSP/COEP/CORP from the actual application response.
    await route.fulfill({ response, body: `<!doctype html><html><head><meta charset="utf-8">
      <title>Calculator fixture</title><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>${styles}${calculatorStyles}</style></head><body><div id="fixture-root"></div>
      <script type="module" src="${modulePath}"></script></body></html>` });
  });
  if (options.simulator) return;
  await page.route((url) => url.origin === origin && url.pathname === hostPath && !url.search, async (route) => {
    if (route.request().method() !== 'GET' || route.request().resourceType() !== 'document' ||
      route.request().frame() !== page.mainFrame()) return route.fallback();
    const response = await route.fetch({ url: `${origin}/` });
    if (!response.ok()) return route.fulfill({ response });
    const theme = options.parentTheme ?? 'light';
    await route.fulfill({ response, body: `<!doctype html><html data-theme="${theme}"><head>
      <meta charset="utf-8"><title>Simulated PWA host</title><style>${styles}${hostStyles}</style></head>
      <body><header>Simulated PWA environment — host ${theme}</header><div class="pwa-stage">
      <iframe title="PWA app" data-testid="zoom-preview-frame" src="/?pwaFixture=1"></iframe>
      </div></body></html>` });
  });
}

export async function openPwaFixture(page: Page) {
  const response = await page.goto(hostPath, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle('Simulated PWA host');
  const app = page.frameLocator('[data-testid="zoom-preview-frame"]');
  await expect(app.getByTestId('pwa-calculator')).toHaveAttribute('data-ready', 'ready');
  return app;
}

export async function resizePwaFrame(page: Page, width: number, height = 360) {
  await page.getByTestId('zoom-preview-frame').evaluate((frame, size) => {
    frame.style.width = `${size.width}px`; frame.style.height = `${size.height}px`;
  }, { width, height });
}
