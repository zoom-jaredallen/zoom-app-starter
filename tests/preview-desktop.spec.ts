import { test, expect } from './helpers/previewTest';
import { expectEngagementRead } from './helpers/previewAssertions';
import { PreviewCommandResultSchema } from '../src/preview/protocol';

test.describe('actual product canvas',()=>{
 test.use({genericHostContract:false});
test('frames the actual blank app with blue desktop chrome and inert navigation', async ({ preview, page }, info) => {
  const desktop = page.getByTestId('zoom-desktop-frame');
  await expect(desktop).toBeVisible();
  await expect(desktop.getByRole('heading', { name: 'Contact Center', exact: true })).toBeVisible();
  await expect(page.getByTestId('zoom-contact-center-workspace')).toBeVisible();
  await expect(page.getByText('Simulated Zoom environment', { exact: true })).toBeVisible();
  const colors = await desktop.evaluate((element) => {
    const color = (selector: string) => getComputedStyle(element.querySelector(selector)!).backgroundColor;
    return { top: color('.desktop-topbar'), rail: color('.desktop-rail'), workspace: color('.contact-center-workspace') };
  });
  expect(colors.top).toBe(colors.rail);
  expect(colors.top).not.toBe(colors.workspace);
  const [red, green, blue] = colors.top.match(/\d+/g)!.map(Number);
  expect(blue).toBeGreaterThan(green);
  expect(green).toBeGreaterThan(red);
  await expect(desktop.locator('.desktop-topbar :is(button, input, a), .desktop-rail :is(button, a)'))
    .toHaveCount(0);
  const frame = page.getByTestId('zoom-preview-frame');
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-same-origin');
  await expect(frame).toHaveAttribute('src', /^\/\?zoomPreview=1&scenario=/);
  expect(await frame.evaluate((element: HTMLIFrameElement) =>
    element.contentWindow!.location.origin === location.origin)).toBe(true);
  await expect(preview.app.getByTestId('zoom-surface-root')).toBeVisible();
  await expect(preview.app.getByRole('heading')).toHaveCount(0);
  await expect(preview.app.getByTestId('zoom-surface-root')).toHaveText('');
  await page.screenshot({ path: info.outputPath('desktop-light.png'), fullPage: true });
});
});

for (const scenario of ['zcc-switch-engagement', 'zcc-messaging-multiple']) {
  test(`workspace selection acknowledges B and triggers fresh app reads in ${scenario}`, async ({ preview, page }) => {
    await preview.selectScenario(scenario);
    await expectEngagementRead(preview, 'engagement-a', 'active');
    const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
    await page.evaluate(() => {
      const host = window as Window & { desktopAck?: Promise<string> };
      host.desktopAck = new Promise((resolve) => {
        function receive(event: MessageEvent) {
          const frame = document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]');
          if (event.source !== frame?.contentWindow || event.origin !== location.origin) return;
          if (event.data.type !== 'command.result' || !event.data.requestId?.startsWith('shell-')) return;
          window.removeEventListener('message', receive);
          resolve(JSON.stringify(event.data));
        }
        window.addEventListener('message', receive);
      });
    });
    await page.getByRole('button', { name: 'Select engagement engagement-b', exact: true }).click();
    const ack = PreviewCommandResultSchema.parse(JSON.parse(await page.evaluate(() =>
      (window as Window & { desktopAck?: Promise<string> }).desktopAck!)));
    expect(ack.ok && ack.result.activeEngagementId).toBe('engagement-b');
    await expect(page.getByRole('button', { name: 'Select engagement engagement-b', exact: true }))
      .toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Select engagement engagement-a', exact: true }))
      .toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('zoom-active-engagement')).toContainText('engagement-b');
    expect((await preview.snapshot()).activeEngagementId).toBe('engagement-b');
    await expectEngagementRead(preview, 'engagement-b', 'active', sequence);
  });
}

test('End clears the summary and prevents selection of an ended engagement', async ({ preview, page }) => {
  await preview.selectScenario('zcc-wrap-up');
  const summary = page.getByTestId('zoom-active-engagement');
  await expect(summary).toContainText('Synthetic Support');
  await expect(summary).toContainText('Synthetic Customer');
  for (const state of ['inactive', 'wrap-up', 'end']) {
    await preview.advance();
    if (state !== 'end') await expect(summary).toContainText(state);
  }
  expect((await preview.snapshot()).activeEngagementId).toBeNull();
  await expect(summary).toContainText('No active engagement');
  await expect(summary).not.toContainText('Synthetic Support');
  await expect(summary).not.toContainText('Synthetic Customer');
  await expect(summary).not.toContainText('engagement-a');
  await expect(page.getByRole('button', { name: 'Select engagement engagement-a', exact: true })).toBeDisabled();
});

test('omits absent queue and consumer fields and empty agent fields from the summary', async ({ preview, page }) => {
  await preview.emit({ event: 'onEngagementContextChange', payload: {
    timestamp: 1, engagementContext: { engagementId: 'engagement-a', startTime: 0 },
  } });
  await preview.emit({ event: 'onEngagementStatusChange', payload: {
    timestamp: 2, engagementStatus: { engagementId: 'engagement-a', state: 'active', channel: 'voice',
      source: '', isConference: 'false', consumers: [{}], assignedAgentName: '', assignedAgentId: '' },
  } });
  const summary = page.getByTestId('zoom-active-engagement');
  await expect(summary).toContainText('engagement-a');
  await expect(summary.locator('dt')).toHaveText(['Engagement', 'Channel', 'Status']);
  await expect(summary).not.toContainText('Synthetic');
});

test('disables workspace selection when SDK configuration is unavailable', async ({ preview, page }) => {
  await preview.selectScenario('zcc-config-timeout');
  const row = page.getByRole('button', { name: 'Select engagement engagement-a', exact: true });
  await expect(row).toBeDisabled();
  await expect(row).toHaveAttribute('title', /SDK configuration is/);
});

test('preserves nominal frame sizes, theme and iframe identity across desktop and narrow views', async ({ preview, page }, info) => {
  const frame = page.getByTestId('zoom-preview-frame');
  const original = await frame.elementHandle();
  const appRoot = await preview.app.getByTestId('zoom-surface-root').elementHandle();
  for (const view of ['collapsed', 'expanded'] as const) {
    await preview.setView(view);
    await expect.poll(async () => (await frame.boundingBox())?.width).toBe(view === 'collapsed' ? 390 : 720);
  }
  await preview.setTheme('dark');
  await expect(frame.contentFrame().locator('html')).toHaveAttribute('data-theme', 'dark');
  await preview.closeSimulator();
  expect(await frame.evaluate((element, prior) => element === prior, original)).toBe(true);
  expect(await appRoot!.evaluate((element) => element.isConnected)).toBe(true);
  await page.screenshot({ path: info.outputPath('desktop-dark.png'), fullPage: true });
  for (const width of [720, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByTestId('zoom-contact-center-workspace')).toBeHidden();
    expect((await frame.boundingBox())!.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`desktop-${width}.png`), fullPage: true });
  }
});

// Broad SDK regression coverage is independent of the generated product contract.
test.use({genericHostContract:true});
