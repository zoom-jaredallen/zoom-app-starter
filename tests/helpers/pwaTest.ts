import { test as base, expect } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

export { expect };
export const test = base.extend<{ pwaSafety: void }>({
  pwaSafety: [async ({ context, page, baseURL }, provide, info) => {
    const requests: string[] = [];
    const errors: string[] = [];
    context.on('page', (created) => created.on('pageerror', (error) => errors.push(error.message)));
    page.on('pageerror', (error) => errors.push(error.message));
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== new URL(baseURL!).origin ||
        /^\/api\/zoom\/(?:oauth(?:\/|$)|me(?:\/|$))/.test(url.pathname)) {
        requests.push(`${request.method()} ${url.origin}${url.pathname}`);
        await route.abort('blockedbyclient');
      } else await route.fallback();
    });
    try {
      await provide();
      expect(requests, 'synthetic PWA must not reach remote providers, token or session endpoints').toEqual([]);
      expect(errors, 'PWA startup and interactions must not throw browser errors').toEqual([]);
    } finally {
      const frame = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame());
      const diagnostics = await frame?.evaluate(() => ({
        app: { ...document.querySelector<HTMLElement>('[data-testid="pwa-calculator"]')?.dataset },
        sdk: (window as unknown as { __pwaSdk?: { trace: string[] } }).__pwaSdk?.trace,
        measured: { width: innerWidth, height: innerHeight },
      })).catch(() => ({ unavailable: true }));
      const path = info.outputPath('pwa-diagnostics.json');
      await writeFile(path, JSON.stringify({ requests, errors, diagnostics }, null, 2));
      await info.attach('pwa-diagnostics.json', { contentType: 'application/json', path });
      if (!page.isClosed()) await page.screenshot({ path: info.outputPath('pwa.png'), fullPage: false })
        .then(() => info.attach('pwa.png', { path: info.outputPath('pwa.png'), contentType: 'image/png' }));
    }
  }, { auto: true }],
});
