import { test, expect, expectVariables, zccAction } from './helpers/previewZccTest';
import { holdDiagnosticsCommand, releaseDiagnosticsCommand, installDiagnosticsCommandGate } from './helpers/previewDiagnosticsHarness';

test.use({ previewOptions: { scenario: 'zcc-switch-engagement' } });
test.beforeEach(async ({ page }) => { await installDiagnosticsCommandGate(page); });

for (const path of ['command', 'rawCommand', 'UI'] as const) {
  test(`${path} same-scenario reset clears dirty drafts and permits a fresh consumed edit`, async ({ page, preview, zccTraffic }) => {
    await expectVariables(preview, 'silver');
    await preview.openSimulator();
    const input = page.getByRole('textbox', { name: 'Variable value' });
    const apply = page.getByRole('button', { name: 'Apply variable' });
    const context = page.getByRole('combobox', { name: 'Running context', exact: true });
    await input.fill('"unfinished A"');
    await context.selectOption('inMeeting');
    await preview.snapshot();
    await preview.command({ type: 'trace.clear', payload: {} });
    await expect(input).toHaveValue('"unfinished A"');
    await expect(context).toHaveValue('inMeeting');
    if (path === 'UI') await preview.reset();
    else expect((await preview[path]({ type: 'scenario.reset', payload: {} })).ok).toBe(true);
    await preview.ready();
    await expect(input).toHaveValue('"silver"');
    await expect(apply).toBeDisabled();
    await expect(context).toHaveValue('inContactCenter');
    expect((await preview.snapshot()).engagements['engagement-a'].variables[0].value).toBe('silver');
    await expectVariables(preview, 'silver');
    await input.fill('"after reset"');
    await preview.snapshot();
    await expect(input).toHaveValue('"after reset"');
    await zccAction(preview, zccTraffic, () => apply.click());
    await expectVariables(preview, 'after reset');
    expect((await preview.snapshot()).engagements['engagement-a'].variables[0]).toEqual({
      id: 'synthetic-tier', name: 'Customer tier', value: 'after reset',
    });
  });
}

test('current context and draft stay visibly distinct through pending, failure and acknowledgement', async ({ page, preview }) => {
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await preview.openSimulator();
  const current = page.getByLabel('Current running context', { exact: true });
  const draft = page.getByRole('combobox', { name: 'Running context', exact: true });
  const feedback = page.getByRole('status', { name: 'Running context action', exact: true });
  await expect(current).toHaveText('inContactCenter');
  await draft.selectOption('inMeeting');
  await expect(draft).toHaveValue('inMeeting');
  await expect(current).toHaveText('inContactCenter');
  await expect(feedback).toBeEmpty();
  for (const outcome of ['failed', 'applied'] as const) {
    await holdDiagnosticsCommand(page, 'event.emit');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await expect(feedback).toContainText('inMeeting: pending');
    await expect(current).toHaveText('inContactCenter');
    expect((await preview.snapshot()).runningContext).toBe('inContactCenter');
    await releaseDiagnosticsCommand(page, outcome);
    await expect(feedback).toContainText(`inMeeting: ${outcome}`);
    await expect(draft).toHaveValue('inMeeting');
    await expect(current).toHaveText(outcome === 'applied' ? 'inMeeting' : 'inContactCenter');
    expect((await preview.snapshot()).runningContext).toBe(outcome === 'applied' ? 'inMeeting' : 'inContactCenter');
    await expect(preview.app.getByLabel('Running context', { exact: true }))
      .toHaveText(outcome === 'applied' ? 'inMeeting' : 'inContactCenter');
  }
  await draft.selectOption('inPhone');
  await expect(current).toHaveText('inMeeting');
  await expect(feedback).toBeEmpty();
  await expect(page.getByRole('status', { name: 'Simulator action' })).toContainText('onRunningContextChange');
  await expect(page.getByRole('status', { name: 'Simulator action' })).toContainText('inMeeting');
  await preview.emit({ event: 'onRunningContextChange', payload: { runningContext: 'inChat', timestamp: 20 } });
  await expect(current).toHaveText('inChat');
  await draft.selectOption('inMeeting');
  await expect(feedback).toBeEmpty();
  expect((await preview.snapshot()).runningContext).toBe('inChat');
});

for (const width of [1440, 320]) {
  test(`simulator compact log is bounded and sanitized beside actions at ${width}px`, async ({ page, preview }, info) => {
    await expectVariables(preview, 'silver');
    const frame = page.getByTestId('zoom-preview-frame');
    const original = await frame.elementHandle();
    await preview.app.getByRole('textbox', { name: 'App note' }).fill('Log preserves document');
    for (let index = 0; index < 10; index++) await preview.emit({ event: 'onRunningContextChange',
      payload: { timestamp: index, runningContext: 'inContactCenter' } });
    await preview.emit({ event: 'onEngagementVariableValueChange', payload: { timestamp: 11,
      variables: [{ id: 'synthetic-tier', value: { access_token: 'fake-final-fix', safe: 'visible-value' } }] } });
    await expectVariables(preview, { access_token: 'fake-final-fix', safe: 'visible-value' });
    expect((await preview.trace()).length).toBeGreaterThan(200);
    await page.setViewportSize({ width, height: 720 });
    const geometry = await frame.boundingBox();
    await preview.openSimulator();
    const dialog = page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
    const log = dialog.getByRole('region', { name: 'SDK event log', exact: true });
    await expect(log).toBeVisible();
    await expect(dialog.getByRole('region', { name: 'Contact Center events', exact: true })).toBeVisible();
    await expect(log.locator('tbody tr')).toHaveCount(200);
    await expect(log.locator('summary').filter({ hasText: /^onEngagementVariableValueChange$/ }).last()).toBeVisible();
    expect(await log.textContent()).not.toContain('fake-final-fix');
    expect(await log.textContent()).toContain('[Redacted]');
    expect(await log.textContent()).toContain('[MaxDepth]');
    expect(await page.locator('[data-testid="zoom-preview-timeline"]').count()).toBe(0);
    expect(await page.locator('[data-testid="zoom-simulator-timeline"]').count()).toBe(1);
    expect(await page.locator('[id]').evaluateAll((nodes) => {
      const ids = nodes.map((node) => node.id); return ids.length === new Set(ids).size;
    })).toBe(true);
    await log.locator('summary').last().click();
    await dialog.locator('.preview-overlay-content').evaluate((node) => { node.scrollTop = node.scrollHeight; });
    const close = dialog.getByRole('button', { name: 'Close Zoom simulator' });
    await expect(close).toBeInViewport();
    expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
    expect(await frame.boundingBox()).toEqual(geometry);
    await page.screenshot({ path: info.outputPath(`final-compact-log-${width}.png`) });
    await log.getByRole('button', { name: 'Clear trace' }).click();
    await expect(log.locator('tbody tr')).toHaveCount(0);
    await close.click();
    expect(await original!.evaluate((node) => node.isConnected)).toBe(true);
    await expect(preview.app.getByRole('textbox', { name: 'App note' })).toHaveValue('Log preserves document');
    expect((await preview.snapshot()).engagements['engagement-a'].variables[0].value)
      .toEqual({ access_token: 'fake-final-fix', safe: 'visible-value' });
    await preview.openShellDiagnostics();
    expect(await page.getByTestId('zoom-preview-timeline').count()).toBe(1);
    expect(await page.getByTestId('zoom-simulator-timeline').count()).toBe(1);
    expect(await page.locator('[id]').evaluateAll((nodes) => {
      const ids = nodes.map((node) => node.id); return ids.length === new Set(ids).size;
    })).toBe(true);
  });
}
