import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test, expect } from './helpers/previewTest';
import { diagnostic } from './helpers/previewAssertions';
import { expectPrimaryWorkspace } from './helpers/previewLayout';

test('embeds the actual app, reaches SDK readiness, and records calls @smoke', async ({ preview }) => {
  await expect(preview.page.getByText('Simulated Zoom environment', { exact: true })).toBeVisible();
  await expect(preview.app.getByTestId('zoom-surface-root')).toBeVisible();
  await preview.openDiagnostics();
  await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
  await expect(diagnostic(preview, 'Running context')).toHaveText('inContactCenter');
  const trace = await preview.trace();
  expect(trace.some((entry) => entry.type === 'call' && entry.api === 'config')).toBe(true);
  expect(trace.some((entry) => entry.type === 'result' && entry.api === 'config')).toBe(true);
});

test('view and theme actions reach the app and preserve frame dimensions @smoke', async ({ preview }) => {
  await preview.openDiagnostics();
  for (const view of ['collapsed', 'expanded'] as const) {
    await preview.setView(view);
    await expect(preview.app.getByTestId('zoom-surface-root')).toHaveAttribute('data-expanded', String(view === 'expanded'));
    await expect.poll(async () => (await preview.page.getByTestId('zoom-preview-frame').boundingBox())?.width)
      .toBe(view === 'expanded' ? 720 : 390);
  }
  for (const theme of ['dark', 'light', 'system'] as const) {
    await preview.setTheme(theme);
    if (theme === 'system') {
      for (const preference of ['dark', 'light'] as const) {
        await preview.page.emulateMedia({ colorScheme: preference });
        await expect(preview.app.locator('html')).toHaveAttribute('data-theme', preference);
        // System follows browser media, but remains an isolated simulator selection.
        await expect(diagnostic(preview, 'Theme')).toHaveText(`${preference} (simulator)`);
      }
    }
    else {
      await expect(preview.app.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(diagnostic(preview, 'Theme')).toContainText(theme);
    }
  }
});

test('the driver has no fixed Playwright sleeps', async () => {
  const source = await readFile(join(__dirname, 'helpers/previewDriver.ts'), 'utf8');
  expect(source).not.toMatch(/waitForTimeout|setTimeout\s*\(/);
});

test('collapsed app and diagnostics fit the mobile frame @smoke', async ({ preview }) => {
  await preview.page.setViewportSize({ width: 390, height: 720 });
  await preview.setView('collapsed');
  await preview.openDiagnostics();
  const frame = await preview.page.getByTestId('zoom-preview-frame').boundingBox();
  const dialog = await preview.app.getByRole('dialog', { name: 'Debug diagnostics' }).boundingBox();
  expect(frame!.width).toBeLessThanOrEqual(390);
  expect(dialog!.width).toBeLessThanOrEqual(frame!.width);
  expect(await preview.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('closed simulator controls never cover the app viewport', async ({ preview }) => {
  for (const width of [320, 390, 1440]) {
    await preview.page.setViewportSize({ width, height: 720 });
    await preview.setView('collapsed');
    await preview.closeSimulator();
    const frame = (await preview.page.getByTestId('zoom-preview-frame').boundingBox())!;
    for (const name of ['Zoom simulator', 'Open simulator diagnostics']) {
      const button = preview.page.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      const box = (await button.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(frame.y + frame.height);
    }
  }
});

test('primary workspace acceptance rejects clipping and occlusion without scrolling', async ({ preview }) => {
  const frame = preview.page.getByTestId('zoom-preview-frame');
  const body = preview.app.locator('body');
  await body.evaluate((element) => {
    const result = document.createElement('output');
    result.id = 'acceptance-result'; result.textContent = '42';
    result.style.cssText = 'position:fixed;left:8px;top:80px;width:100px;height:32px';
    element.append(result);
  });
  const result = preview.app.locator('#acceptance-result');
  await expectPrimaryWorkspace(preview.page, [result], frame);
  await result.evaluate((element) => { element.style.top = 'calc(100vh - 16px)'; });
  await expect(expectPrimaryWorkspace(preview.page, [result], frame)).rejects.toThrow();
  await result.evaluate((element) => {
    element.style.top = '80px';
    const cover = document.createElement('div');
    cover.id = 'app-cover';
    cover.style.cssText = 'position:fixed;left:8px;top:80px;width:100px;height:32px;z-index:999';
    document.body.append(cover);
  });
  await expect(expectPrimaryWorkspace(preview.page, [result], frame)).rejects.toThrow(/Inside the app iframe[\s\S]*div#app-cover/);
  await body.locator('#app-cover').evaluate(node => node.remove());
  await frame.evaluate(node => {
    const cover = document.createElement('div');
    cover.id = 'host-cover';
    const box = node.getBoundingClientRect();
    cover.style.cssText = `position:fixed;inset:${box.top}px 0 0 ${box.left}px;z-index:9999`;
    document.body.append(cover);
  });
  await expect(expectPrimaryWorkspace(preview.page, [result], frame)).rejects.toThrow(/In the simulator host[\s\S]*div#host-cover/);
});
