import type { Page } from '@playwright/test';
import {installGenericSurfaceFixture} from './helpers/genericSurfaceFixture';
import { test, expect } from './helpers/previewTest';
import { PreviewCommandResultSchema } from '../src/preview/protocol';
import type { PreviewRequest } from '../src/preview/previewClient';
import { getZoomPreviewDriver } from './helpers/previewDriver';
const route = '/__zoom-preview';
const snapshot = (page: Page) => page.getByTestId('zoom-preview-snapshot');
const driver = (page: Page) => getZoomPreviewDriver(page)!;
async function expectState(page: Page, expected: Record<string, unknown>) {
  await expect.poll(() => driver(page).snapshot()).toMatchObject(expected);
}
async function ready(page: Page, query = '') {
  await page.goto(`${route}${query}`);
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready');
}
async function frameRequest(page: Page, command: PreviewRequest) {
  const json = await page.evaluate((commandJson: string) => new Promise<string>((resolve, reject) => {
    const target = document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]')!.contentWindow!;
    const requestId = `test-${crypto.randomUUID()}`;
    const cleanup = () => { clearTimeout(timer); window.removeEventListener('message', receive); };
    const receive = (event: MessageEvent) => {
      if (event.source !== target || event.origin !== location.origin) return;
      const message = event.data;
      if (message.version !== 1 || message.type !== 'command.result' || message.requestId !== requestId) return;
      cleanup(); resolve(JSON.stringify(message));
    };
    const timer = setTimeout(() => { cleanup(); reject(new Error('Command acknowledgement timeout')); }, 8_000);
    window.addEventListener('message', receive);
    target.postMessage({ version: 1, requestId, ...JSON.parse(commandJson) }, location.origin);
  }), JSON.stringify(command));
  return PreviewCommandResultSchema.parse(JSON.parse(json));
}
test('labels simulation and embeds the actual blank app with a restricted frame', async ({ page }) => {
  await ready(page);
  await expect(page.getByTestId('zoom-preview-shell')).toBeVisible();
  await expect(page.getByText('Simulated Zoom environment', { exact: true })).toBeVisible();
  const frame = page.getByTitle('Zoom App preview');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
  await expect(frame).toHaveAttribute('src', /^\/\?zoomPreview=1&scenario=zcc-inbound-voice-active/);
  await expect(page.frameLocator('[data-testid="zoom-preview-frame"]')
    .getByTestId('zoom-surface-root')).toBeVisible();
  await expect(page.frameLocator('[data-testid="zoom-preview-frame"]').getByRole('heading')).toHaveCount(0);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Scenario' }).locator('option')).toHaveCount(9);
  await expectState(page, { scenarioId: 'zcc-inbound-voice-active' });
});

test('applies deep links and view/theme controls to frame pixels and simulator state', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await ready(page, '?scenario=zcc-wrap-up&view=collapsed&theme=dark');
  const frame = page.getByTestId('zoom-preview-frame');
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(390);
  await expectState(page, { view: 'collapsed', theme: 'dark' });
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await page.getByRole('button', { name: 'Expanded', exact: true }).click();
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(720);
  await expectState(page, { view: 'expanded' });
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expectState(page, { theme: 'light' });
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await expectState(page, { theme: 'system' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'light');
});

test('selects, advances, resets and reloads with acknowledged state and trace updates', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await page.getByRole('button', { name: 'Collapsed', exact: true }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('zcc-wrap-up');
  await expectState(page, { scenarioId: 'zcc-wrap-up', theme: 'dark', view: 'collapsed' });
  await page.getByRole('button', { name: 'Advance scenario' }).click();
  await expectState(page, { engagements: { 'engagement-a': { status: { state: 'inactive' } } } });
  await page.getByRole('button', { name: 'Reset scenario' }).click();
  await expectState(page, { engagements: { 'engagement-a': { status: { state: 'active' } } }, theme: 'dark', view: 'collapsed' });
  await driver(page).openShellDiagnostics();
  await expect(page.getByTestId('zoom-preview-timeline')).toContainText('config');
  await driver(page).openSimulator();
  await page.getByRole('region', { name: 'Preview controls' }).getByRole('button', { name: 'Reload app' }).click();
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready');
  await expectState(page, { scenarioId: 'zcc-wrap-up', theme: 'dark', view: 'collapsed' });
});
test('keeps bridge readiness separate from optional SDK errors and copies sanitized state', async ({ page, context }) => {
  await installGenericSurfaceFixture(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await ready(page, '?scenario=zcc-sdk-error');
  await driver(page).openShellDiagnostics();
  await expect.poll(async () => JSON.parse(await snapshot(page).innerText()).configState.status).toBe('ready');
  await expect.poll(async () => (await driver(page).trace()).some(entry =>
    entry.type === 'error' && entry.api === 'getEngagementContext')).toBe(true);
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready');
  await page.getByRole('button', { name: 'Copy sanitized snapshot' }).click();
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Snapshot copied');
  const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
  expect(copied.scenarioId).toBe('zcc-sdk-error');
  expect(copied.configState.status).toBe('ready');
  await page.getByRole('button', { name: 'Clear trace' }).click();
  await expect(page.getByTestId('zoom-preview-timeline').locator('tbody tr')).toHaveCount(0);
});
test('reflects acknowledged driver changes and rejects messages from other windows', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  const ack = await frameRequest(page, { type: 'viewport.set', payload: { view: 'collapsed' } });
  expect(ack.ok).toBe(true);
  await expect(page.getByRole('button', { name: 'Collapsed', exact: true })).toHaveAttribute('aria-pressed', 'true');
  if (!ack.ok) throw new Error('Expected successful command');
  await page.evaluate((json) => window.postMessage({ version: 1, type: 'scenario.changed',
    snapshot: { ...JSON.parse(json), view: 'expanded', theme: 'dark' } }, location.origin), JSON.stringify(ack.result));
  const after = await frameRequest(page, { type: 'snapshot.request', payload: {} });
  expect(after.ok && after.result.view).toBe('collapsed');
  await expect(page.getByRole('button', { name: 'Collapsed', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'System', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect((await frameRequest(page, { type: 'scenario.select', payload: { scenarioId: 'zcc-wrap-up' } })).ok).toBe(true);
  await expect(page.getByRole('combobox', { name: 'Scenario' })).toHaveValue('zcc-wrap-up');
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready: zcc-wrap-up');
  await expect(page).toHaveURL(/scenario=zcc-wrap-up&view=expanded&theme=system/);
});

test('waits for delayed parent startup before starting the app document', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/_next/static/**', async (held) => {
    if (held.request().resourceType() === 'script' && held.request().frame() === page.mainFrame()) await gate;
    await held.continue();
  });
  await page.goto(`${route}?scenario=zcc-wrap-up&view=collapsed&theme=dark`, { waitUntil: 'commit' });
  try {
    await expect(page.getByTestId('zoom-preview-frame')).toHaveAttribute('src', 'about:blank');
    await expect(page.locator('dialog[data-overlay-kind="simulator"] .preview-scenario select').first()).toBeDisabled();
  } finally { release(); }
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready: zcc-wrap-up');
  await expectState(page, { view: 'collapsed', theme: 'dark' });
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expectState(page, { theme: 'light' });
});

test('reconnects after iframe location.reload while preserving selected settings and commands', async ({ page }) => {
  await ready(page);
  await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
  await page.getByRole('button', { name: 'Collapsed', exact: true }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('combobox', { name: 'Scenario' }).selectOption('zcc-wrap-up');
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready: zcc-wrap-up');
  const child = await page.getByTestId('zoom-preview-frame').elementHandle().then((frame) => frame!.contentFrame());
  const navigation = page.waitForEvent('framenavigated', (frame) => frame === child);
  await child!.evaluate(() => location.reload());
  await navigation;
  await expect(page.getByTestId('zoom-preview-status')).toContainText('Ready: zcc-wrap-up');
  const ack = await frameRequest(page, { type: 'snapshot.request', payload: {} });
  expect(ack.ok && [ack.result.scenarioId, ack.result.view, ack.result.theme])
    .toEqual(['zcc-wrap-up', 'collapsed', 'dark']);
  await page.getByRole('button', { name: 'Expanded', exact: true }).click();
  await expectState(page, { view: 'expanded' });
});

test('keeps a bounded timeline with collapsed payload details', async ({ page }) => {
  await installGenericSurfaceFixture(page);
  await ready(page);
  for (let index = 0; index < 10; index++) {
    const ack = await frameRequest(page, { type: 'event.emit', payload: {
      event: 'onRunningContextChange', payload: { timestamp: index, runningContext: 'inContactCenter' },
    } });
    expect(ack.ok).toBe(true);
  }
  await driver(page).openShellDiagnostics();
  const timeline = page.getByTestId('zoom-preview-timeline');
  await expect(timeline.locator('tbody tr')).toHaveCount(200);
  await expect(timeline.locator('details[open]')).toHaveCount(0);
});

for (const viewport of [{ width: 320, height: 640 }, { width: 1440, height: 900 }]) {
  test(`contains controls and viewport at ${viewport.width}x${viewport.height}`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await ready(page);
    await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
    await page.getByRole('button', { name: 'Collapsed', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Collapsed', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Expanded', exact: true })).toBeFocused();
    const frame = await page.getByTestId('zoom-preview-frame').boundingBox();
    const controls = await page.getByRole('dialog', { name: 'Zoom simulator' }).boundingBox();
    expect(frame!.width).toBeLessThanOrEqual(viewport.width);
    expect(controls!.x).toBeGreaterThanOrEqual(0);
    expect(controls!.x + controls!.width).toBeLessThanOrEqual(viewport.width);
    expect(controls!.y + controls!.height).toBeLessThanOrEqual(viewport.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('button', { name: 'Expanded', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`preview-shell-${viewport.width}.png`), fullPage: true });
  });
}
