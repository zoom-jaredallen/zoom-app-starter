import { test, expect, zccAction, expectVariables } from './helpers/previewZccTest';
import { expectEngagementRead, expectVariableRead } from './helpers/previewAssertions';

test.use({ previewOptions: { scenario: 'zcc-switch-engagement' } });

test('status and value-only edits are guarded, consumed, and independent across A/B', async ({ page, preview, zccTraffic }) => {
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('ready');
  await expectVariables(preview, 'silver');
  await preview.openSimulator();
  const controls = page.getByRole('region', { name: 'Contact Center events', exact: true });
  let after = (await preview.trace()).at(-1)?.sequence ?? 0;
  const status = await zccAction(preview, zccTraffic, () => controls.getByRole('button', { name: 'Wrap up', exact: true }).click());
  expect(status.command).toMatchObject({ expectedEngagementId: 'engagement-a',
    payload: { event: 'onEngagementStatusChange', payload: { engagementStatus: { state: 'wrap-up' } } } });
  expect(status.snapshot.engagements['engagement-a'].status.state).toBe('wrap-up');
  await expect(preview.app.getByLabel('Engagement status')).toHaveText('wrap-up');
  await expectEngagementRead(preview, 'engagement-a', 'wrap-up', after);
  await controls.getByRole('textbox', { name: 'Variable value' }).fill('"gold"');
  after = (await preview.trace()).at(-1)?.sequence ?? 0;
  const edit = await zccAction(preview, zccTraffic, () => controls.getByRole('button', { name: 'Apply variable' }).click());
  expect(edit.command).toMatchObject({ expectedEngagementId: 'engagement-a',
    payload: { event: 'onEngagementVariableValueChange', payload: { variables: [{ id: 'synthetic-tier', value: 'gold' }] } } });
  if (edit.command.type !== 'event.emit') throw new Error('Expected event command');
  expect(Object.keys(edit.command.payload.payload).sort()).toEqual(['timestamp', 'variables']);
  expect(edit.command.payload).not.toHaveProperty('expectedEngagementId');
  expect(edit.snapshot.engagements['engagement-a'].variables[0]).toEqual({ id: 'synthetic-tier', name: 'Customer tier', value: 'gold' });
  await expectVariables(preview, 'gold');
  await expectVariableRead(preview, 'engagement-a', 'gold', after);
  for (const id of ['engagement-b', 'engagement-a']) {
    after = (await preview.trace()).at(-1)?.sequence ?? 0;
    const selected = await zccAction(preview, zccTraffic, () => controls.getByRole('combobox', { name: 'Active engagement' }).selectOption(id));
    expect(selected.snapshot.activeEngagementId).toBe(id);
    await expect(preview.app.getByLabel('Engagement', { exact: true })).toHaveText(id);
    await expectVariables(preview, id === 'engagement-a' ? 'gold' : 'silver');
    await expectEngagementRead(preview, id, id === 'engagement-a' ? 'wrap-up' : 'active', after);
  }
});

for (const [view, theme, width] of [['expanded', 'light', 1440], ['collapsed', 'dark', 1440],
  ['expanded', 'dark', 390], ['collapsed', 'light', 390]] as const) {
  test.describe(`${view} ${theme} ${width}px`, () => {
    test.use({ viewport: { width, height: width === 390 ? 844 : 900 },
      previewOptions: { scenario: 'zcc-switch-engagement', view, theme } });
    test('controls fit, accept keyboard edits and render without overflow', async ({ page, preview, zccTraffic }, info) => {
      await expectVariables(preview, 'silver');
      await preview.openSimulator();
      const controls = page.getByRole('region', { name: 'Contact Center events', exact: true });
      const input = controls.getByRole('textbox', { name: 'Variable value' });
      await input.focus();
      await expect(input).toBeFocused();
      await input.fill('"keyboard edit"');
      await input.press('Tab');
      await expect(controls.getByRole('button', { name: 'Apply variable' })).toBeFocused();
      await zccAction(preview, zccTraffic, () => page.keyboard.press('Enter'));
      await expectVariables(preview, 'keyboard edit');
      for (const element of await controls.locator('button, select, textarea').all()) {
        expect(await element.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      }
      const dialog = page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
      expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath('zcc-controls.png') });
      const auth = controls.getByRole('button', { name: 'Synthetic auth success' });
      await auth.focus();
      await expect(auth).toBeFocused();
      await zccAction(preview, zccTraffic, () => auth.press('Enter'));
      await expect(preview.app.getByLabel('API authorization')).toHaveText('connected');
      await page.screenshot({ path: info.outputPath('zcc-controls-bottom.png') });
    });
  });
}

test('dirty drafts survive trace-only snapshots and clear on acknowledged same-scenario reset', async ({ page, preview }) => {
  await expectVariables(preview, 'silver');
  await preview.openSimulator();
  const input = page.getByRole('textbox', { name: 'Variable value' });
  await input.fill('"unfinished A"');
  await preview.snapshot();
  await expect(input).toHaveValue('"unfinished A"');
  await preview.command({ type: 'trace.clear', payload: {} });
  await expect(input).toHaveValue('"unfinished A"');
  await preview.reset();
  await preview.ready();
  await expect(input).toHaveValue('"silver"');
  await expect(page.getByRole('button', { name: 'Apply variable' })).toBeDisabled();
});

test('A drafts cannot update B, and variable or scenario changes discard typing', async ({ page, preview, zccTraffic }) => {
  await expectVariables(preview, 'silver');
  await preview.openSimulator();
  const input = page.getByRole('textbox', { name: 'Variable value' });
  await input.fill('"only A draft"');
  await zccAction(preview, zccTraffic, () => page.getByRole('combobox', { name: 'Active engagement' }).selectOption('engagement-b'));
  await expect(preview.app.getByLabel('Engagement', { exact: true })).toHaveText('engagement-b');
  await expect(input).toHaveValue('"silver"');
  await expect(page.getByRole('button', { name: 'Apply variable' })).toBeDisabled();
  expect((await preview.snapshot()).engagements['engagement-b'].variables[0].value).toBe('silver');
  await preview.emit({ event: 'onEngagementVariableValueChange', payload: { timestamp: 1,
    variables: [{ id: 'synthetic-region', name: 'Region', value: 'Sydney' }] } });
  await expect(page.getByRole('combobox', { name: 'Variable', exact: true })).toContainText('Region');
  await input.fill('"another draft"');
  await page.getByRole('combobox', { name: 'Variable', exact: true }).selectOption('synthetic-region');
  await expect(input).toHaveValue('"Sydney"');
  await input.fill('"region draft"');
  await preview.selectScenario('zcc-variable-change');
  await preview.ready();
  await expect(input).toHaveValue('"silver"');
});

test('invalid, oversized and deeply nested JSON emit no command and allow a valid recovery', async ({ page, preview, zccTraffic }) => {
  await expectVariables(preview, 'silver');
  await preview.openSimulator();
  const input = page.getByRole('textbox', { name: 'Variable value' });
  for (const invalid of ['{', JSON.stringify('x'.repeat(16_385)), '['.repeat(40) + '0' + ']'.repeat(40)]) {
    const count = zccTraffic.commands.filter((command) => command.type === 'event.emit').length;
    await input.fill(invalid);
    await page.getByRole('button', { name: 'Apply variable' }).click();
    await expect(page.getByRole('region', { name: 'Contact Center events', exact: true }).getByRole('alert'))
      .toContainText(invalid === '{' ? 'Enter valid JSON' : 'data limit');
    expect((await preview.snapshot()).engagements['engagement-a'].variables[0].value).toBe('silver');
    expect(zccTraffic.commands.filter((command) => command.type === 'event.emit')).toHaveLength(count);
  }
  await input.fill('"recovered"');
  const after = (await preview.trace()).at(-1)?.sequence ?? 0;
  await zccAction(preview, zccTraffic, () => page.getByRole('button', { name: 'Apply variable' }).click());
  await expectVariables(preview, 'recovered');
  await expectVariableRead(preview, 'engagement-a', 'recovered', after);
  await expect(page.getByRole('region', { name: 'Contact Center events', exact: true }).getByRole('alert')).toHaveCount(0);
});

test('status labels map to SDK states; End clears consumed state, disables bound actions and resets', async ({ page, preview, zccTraffic }) => {
  await expectVariables(preview, 'silver');
  await preview.openSimulator();
  const controls = page.getByRole('region', { name: 'Contact Center events', exact: true });
  for (const [label, state] of [['Disconnected', 'inactive'], ['Active', 'active'], ['Wrap up', 'wrap-up'], ['End', 'end']]) {
    const after = (await preview.trace()).at(-1)?.sequence ?? 0;
    const applied = await zccAction(preview, zccTraffic, () => controls.getByRole('button', { name: label, exact: true }).click());
    expect(applied.command).toMatchObject({ expectedEngagementId: 'engagement-a' });
    expect(applied.snapshot.engagements['engagement-a'].status.state).toBe(state);
    if (state !== 'end') {
      await expect(preview.app.getByLabel('Engagement status')).toHaveText(state);
      await expectEngagementRead(preview, 'engagement-a', state, after);
    } else expect(applied.snapshot.activeEngagementId).toBeNull();
  }
  await expect(preview.app.getByLabel('Engagement', { exact: true })).toBeEmpty();
  await expect(preview.app.getByLabel('Engagement status')).toBeEmpty();
  await expect(preview.app.getByLabel('Engagement variables')).toHaveText('[]');
  await expect(page.getByTestId('zoom-active-engagement')).toContainText('No active engagement');
  await expect(controls.getByRole('button', { name: 'Active', exact: true })).toBeDisabled();
  await expect(controls.getByRole('button', { name: 'Apply variable' })).toBeDisabled();
  await expect(controls.getByRole('combobox', { name: 'Active engagement' }).locator('option[value="engagement-a"]')).toHaveAttribute('disabled', '');
  const reason = controls.getByRole('note').filter({ hasText: 'No active engagement' }).first();
  await reason.focus();
  await expect(reason).toBeFocused();
  await expect(reason).toHaveAttribute('title', 'No active engagement');
  await preview.reset();
  await preview.ready();
  await expectVariables(preview, 'silver');
  await expect(controls.getByRole('button', { name: 'Active', exact: true })).toBeEnabled();
});

test('unsupported APIs, wrong running context and config errors have keyboard accessible reasons', async ({ page, preview }) => {
  await preview.selectScenario('zcc-unsupported-api');
  await preview.ready();
  const controls = page.getByRole('region', { name: 'Contact Center events', exact: true });
  await expect(controls.getByRole('button', { name: 'Apply variable' })).toBeDisabled();
  const unsupported = controls.getByRole('note').filter({ hasText: 'getEngagementVariableValue is unsupported' });
  await unsupported.focus();
  await expect(unsupported).toBeFocused();
  await expect(controls.getByRole('button', { name: 'Apply variable' })).toHaveAttribute('title', 'getEngagementVariableValue is unsupported');
  await preview.emit({ event: 'onRunningContextChange', payload: { runningContext: 'inMeeting', timestamp: 2 } });
  await expect(controls.getByRole('button', { name: 'Active', exact: true })).toBeDisabled();
  await expect(controls.getByRole('note').first()).toHaveText('Contact Center context is required');
  await preview.selectScenario('zcc-config-timeout');
  await expect(preview.app.getByLabel('Hook readiness')).toHaveText('error');
  expect((await preview.snapshot()).configState.status).toBe('configuring');
  await expect(controls.getByRole('button', { name: 'Active', exact: true })).toBeDisabled();
  const config = controls.getByRole('note').filter({ hasText: 'SDK configuration is configuring' }).first();
  await config.focus();
  await expect(config).toBeFocused();
});

test('synthetic auth success and failure are acknowledged and consumed without real OAuth or me requests', async ({ page, preview, zccTraffic, forbiddenRequests }) => {
  await preview.selectScenario('zcc-unauthorized');
  await preview.ready();
  for (const [label, result, state] of [['Synthetic auth success', true, 'connected'], ['Synthetic auth failure', false, 'unauthorized']] as const) {
    const applied = await zccAction(preview, zccTraffic, () => page.getByRole('button', { name: label }).click());
    expect(applied.command).toMatchObject({ payload: { event: 'onAuthorized', payload: {
      result, code: result ? 'synthetic-preview-code-1' : '', redirectUri: 'https://preview.example.invalid/oauth' } } });
    await expect(preview.app.getByLabel('API authorization')).toHaveText(state);
    await expect(preview.app.getByLabel('API profile')).toHaveText(result ? '{"mode":"simulated","displayName":"Synthetic Agent"}' : 'null');
  }
  expect(forbiddenRequests).toEqual([]);
  expect((await preview.trace()).filter((entry) => entry.type === 'call' && entry.api === 'authorize')).toEqual([]);
});

// Broad SDK regression coverage is independent of the generated product contract.
test.use({genericHostContract:true});
