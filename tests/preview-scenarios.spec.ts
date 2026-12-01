import { test, expect } from './helpers/previewTest';
import { diagnostic, expectEngagementRead, expectVariableRead } from './helpers/previewAssertions';

const scenarios = ['zcc-inbound-voice-active', 'zcc-wrap-up', 'zcc-switch-engagement',
  'zcc-messaging-multiple', 'zcc-variable-change', 'zcc-unauthorized', 'zcc-unsupported-api',
  'zcc-config-timeout', 'zcc-sdk-error'];

for (const scenario of scenarios) {
  test.describe(scenario, () => {
    test.use({ previewOptions: { scenario } });
    test('renders its SDK diagnostics in the generic SDK fixture', async ({ preview }) => {
      await preview.openDiagnostics();
      expect((await preview.snapshot()).scenarioId).toBe(scenario);
      if (scenario === 'zcc-config-timeout') {
        await expect(diagnostic(preview, 'SDK config')).toHaveText('config timeout', { timeout: 10_000 });
        await expect(diagnostic(preview, 'SDK state')).toHaveText('error');
        await expect(diagnostic(preview, 'Last error')).toContainText('config timeout');
      } else {
        await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
        await expect(diagnostic(preview, 'Running context')).toHaveText('inContactCenter');
        if (scenario === 'zcc-unsupported-api') {
          await expect(diagnostic(preview, 'Unsupported APIs')).toContainText('getEngagementVariableValue');
        } else if (scenario === 'zcc-sdk-error') {
          await expect.poll(async () => (await preview.trace()).some((entry) =>
            entry.type === 'error' && entry.api === 'getEngagementContext')).toBe(true);
          await preview.openShellDiagnostics();
          await expect(preview.page.getByTestId('zoom-preview-timeline')).toContainText('error');
        } else await expectEngagementRead(preview, 'engagement-a', 'active');
      }
    });
  });
}

test('wrap-up transitions drive fresh app reads and reset back to active', async ({ preview }) => {
  await preview.selectScenario('zcc-wrap-up');
  await preview.openDiagnostics();
  for (const state of ['inactive', 'wrap-up', 'end'] as const) {
    const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
    await preview.advance();
    if (state === 'end') {
      expect((await preview.snapshot()).activeEngagementId).toBeNull();
      expect((await preview.snapshot()).engagements['engagement-a'].status.state).toBe('end');
      await expect.poll(async () => (await preview.trace()).some((entry) =>
        entry.sequence > sequence && entry.api === 'config' && entry.type === 'result')).toBe(true);
    } else await expectEngagementRead(preview, 'engagement-a', state, sequence);
    await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
  }
  await preview.reset();
  await expectEngagementRead(preview, 'engagement-a', 'active');
});

// Consumed app-state ordering is covered with controlled promises in preview-engagement-lifecycle.test.ts.
test('switching issues B reads and preserves independent simulator variables', async ({ preview }) => {
  await preview.selectScenario('zcc-switch-engagement');
  await expectVariableRead(preview, 'engagement-a', 'silver');
  await preview.emit({ event: 'onEngagementVariableValueChange', payload: {
    timestamp: 1, variables: [{ id: 'synthetic-tier', name: 'Customer tier', value: 'only-a' }],
  } });
  await expectVariableRead(preview, 'engagement-a', 'only-a');
  const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
  await preview.advance();
  await expectEngagementRead(preview, 'engagement-b', 'active', sequence);
  await expectVariableRead(preview, 'engagement-b', 'silver', sequence);
  const snapshot = await preview.snapshot();
  expect(snapshot.activeEngagementId).toBe('engagement-b');
  expect(snapshot.engagements['engagement-a'].variables[0].value).toBe('only-a');
  expect(snapshot.engagements['engagement-b'].variables[0].value).toBe('silver');
});

test('multiple messaging engagements remain independent after switching', async ({ preview }) => {
  await preview.selectScenario('zcc-messaging-multiple');
  await expectEngagementRead(preview, 'engagement-a', 'active');
  const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
  await preview.advance();
  await expectEngagementRead(preview, 'engagement-b', 'active', sequence);
  const snapshot = await preview.snapshot();
  expect(snapshot.engagements['engagement-a'].status.channel).toBe('messaging');
  expect(snapshot.engagements['engagement-b'].status.channel).toBe('messaging');
});

test('variable transition is consumed by the app as gold', async ({ preview }) => {
  await preview.selectScenario('zcc-variable-change');
  await expectVariableRead(preview, 'engagement-a', 'silver');
  const sequence = (await preview.trace()).at(-1)?.sequence ?? 0;
  await preview.advance();
  await expectVariableRead(preview, 'engagement-a', 'gold', sequence);
  await preview.openDiagnostics();
  await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
});

test('running-context events update the generic SDK diagnostics', async ({ preview }) => {
  await preview.openDiagnostics();
  for (const runningContext of ['inMeeting', 'inContactCenter'] as const) {
    await preview.emit({ event: 'onRunningContextChange', payload: { runningContext, timestamp: 1 } });
    await expect(diagnostic(preview, 'Running context')).toHaveText(runningContext);
    await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
  }
});

// Broad SDK regression coverage is independent of the generated product contract.
test.use({genericHostContract:true});
