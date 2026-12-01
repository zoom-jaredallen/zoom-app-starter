import { expect, test } from '@playwright/test';

test('preview route requires server authorization regardless of public flag and query @smoke', async ({ page }, info) => {
  const enabled = info.project.metadata.previewMode ?? process.env.ZOOM_PREVIEW_GATE_TEST === 'enabled';
  for (const path of ['/__zoom-preview', '/__zoom-preview?zoomPreview=1&previewMode=true']) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(enabled ? 200 : 404);
    if (enabled) await expect(page.getByText('Simulated Zoom environment')).toBeVisible();
    else await expect(page.getByText('Simulated Zoom environment')).toHaveCount(0);
  }
});

test('runtime config derives previewMode from the server and preserves trace IDs @smoke', async ({ request }, info) => {
  const enabled = info.project.metadata.previewMode ?? process.env.ZOOM_PREVIEW_GATE_TEST === 'enabled';
  const response = await request.get('/api/zoom/config?zoomPreview=1&previewMode=true', {
    headers: { 'x-trace-id': 'trace-preview-gate' },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['x-trace-id']).toBe('trace-preview-gate');
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(await response.json()).toMatchObject({
    previewMode: enabled,
    mockMode: info.project.metadata.mockMode ?? !enabled,
    traceId: 'trace-preview-gate',
  });
});

test('preview query and public flag leave the actual app on its real SDK path', async ({ page }, info) => {
  test.skip(info.project.name !== 'preview-disabled', 'Requires the isolated real-SDK server');
  await page.goto('/?zoomPreview=1&scenario=zcc-inbound-voice-active');
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Debug diagnostics' });
  await expect(dialog.getByText('The Zoom Apps SDK is not supported by this browser')).toBeVisible();
  await expect(page.getByTestId('zoom-preview-shell')).toHaveCount(0);
});
