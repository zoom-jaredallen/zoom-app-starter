import { test, expect, attachPreviewArtifacts } from './helpers/previewTest';
import { diagnostic } from './helpers/previewAssertions';

test('unauthorized probe and synthetic authorization never reach real OAuth or me', async ({ preview, forbiddenRequests }) => {
  await preview.selectScenario('zcc-unauthorized');
  await preview.openDiagnostics();
  await expect(diagnostic(preview, 'Zoom auth')).toHaveText('unauthorized');
  await preview.app.getByRole('button', { name: 'Probe OAuth session' }).click();
  await expect(diagnostic(preview, 'OAuth')).toHaveText('unauthorized');
  expect((await preview.trace()).filter((entry) => entry.api === 'authorize')).toHaveLength(0);
  await preview.emit({ event: 'onAuthorized', payload: { timestamp: 1, result: false,
    code: '', redirectUri: 'https://preview.example.invalid/oauth' } });
  await expect(diagnostic(preview, 'OAuth')).toHaveText('unauthorized');
  await expect(diagnostic(preview, 'Zoom auth')).toHaveText('unauthorized');
  await preview.emit({ event: 'onAuthorized', payload: { timestamp: 1, result: true,
    code: 'synthetic-preview-code-harness', redirectUri: 'https://preview.example.invalid/oauth' } });
  await expect(diagnostic(preview, 'OAuth')).toHaveText('connected');
  await expect(diagnostic(preview, 'Zoom auth')).toHaveText('authorized');
  await preview.app.getByRole('button', { name: 'Probe OAuth session' }).click();
  await expect(diagnostic(preview, 'OAuth')).toHaveText('connected');
  expect(forbiddenRequests).toEqual([]);
});

test('unknown scenario reports a structured error with real JSON artifacts', async ({ preview }, info) => {
  await expect(preview.page.getByRole('dialog', { name: 'Zoom simulator', exact: true })).toBeHidden();
  await expect(preview.page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true })).toBeHidden();
  const result = await preview.command({ type: 'scenario.select', payload: { scenarioId: 'unknown-scenario' } });
  expect(result).toMatchObject({ type: 'command.result', ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Preview command failed' } });
  expect((await preview.snapshot()).scenarioId).toBe('zcc-inbound-voice-active');
  await attachPreviewArtifacts(preview.page, info);
  for (const name of ['zoom-preview-snapshot.json', 'zoom-sdk-trace.json']) {
    const attachment = info.attachments.find((item) => item.name === name);
    expect(attachment?.contentType).toBe('application/json');
    expect(() => JSON.parse(attachment!.body!.toString())).not.toThrow();
  }
});

test('failed snapshot collection retains the last validated artifacts', async ({ preview }, info) => {
  await preview.openDiagnostics();
  await expect(diagnostic(preview, 'SDK state')).toHaveText('ready');
  const snapshot = await preview.snapshot();
  await expect(preview.page.getByRole('dialog', { name: 'Zoom simulator', exact: true })).toBeHidden();
  await expect(preview.page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true })).toBeHidden();
  const frame = preview.page.frames().find((candidate) => candidate.parentFrame() === preview.page.mainFrame())!;
  await frame.evaluate(() => {
    window.addEventListener('message', (event) => {
      if (event.data?.type !== 'snapshot.request') return;
      event.stopImmediatePropagation();
      parent.dispatchEvent(new MessageEvent('message', { origin: location.origin, source: window,
        data: { version: 1, type: 'command.result', requestId: event.data.requestId,
          ok: false, error: { code: 'COMMAND_FAILED', message: 'Synthetic snapshot failure' } } }));
    }, { capture: true, once: true });
  });
  await attachPreviewArtifacts(preview.page, info);
  const read = (name: string) => JSON.parse(info.attachments.find((item) => item.name === name)!.body!.toString());
  expect(read('zoom-preview-snapshot.json').scenarioId).toBe(snapshot.scenarioId);
  expect(read('zoom-sdk-trace.json').length).toBeGreaterThan(0);
});

for (const kind of ['source', 'origin', 'schema', 'request-id'] as const) {
  test(`driver rejects a correlated reply with invalid ${kind}`, async ({ preview }) => {
    const snapshot = await preview.snapshot();
    await preview.page.evaluate(({ snapshotJson, kind }) => {
      const snapshot = JSON.parse(snapshotJson);
      const frame = document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]')!;
      // Capture runs before the real bridge: a permissive driver would resolve with this forged result.
      frame.contentWindow!.addEventListener('message', (event) => {
        if (event.data?.type !== 'snapshot.request') return;
        const data = { type: 'command.result', version: kind === 'schema' ? 999 : 1,
          requestId: kind === 'request-id' ? 'unrelated-request' : event.data.requestId,
          ok: true, result: { ...snapshot, view: 'collapsed' } };
        window.dispatchEvent(new MessageEvent('message', { data,
          origin: kind === 'origin' ? 'https://untrusted.example.invalid' : location.origin,
          source: kind === 'source' ? window : frame.contentWindow }));
      }, { capture: true, once: true });
    }, { snapshotJson: JSON.stringify(snapshot), kind });
    expect((await preview.snapshot()).view).toBe('expanded');
  });
}

test('malformed payload and unsupported version receive correlated errors', async ({ preview }) => {
  const invalid = await preview.rawCommand({ type: 'viewport.set', payload: { view: 'giant' } });
  expect(invalid).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
  const version = await preview.rawCommand({ type: 'snapshot.request', payload: {}, version: 999 });
  expect(version).toMatchObject({ ok: false, error: { code: 'UNSUPPORTED_VERSION' } });
  let value: unknown = 'nested';
  for (let depth = 0; depth < 59; depth += 1) value = [value];
  const deep = await preview.rawCommand({ type: 'event.emit', payload: {
    event: 'onEngagementVariableValueChange', payload: { timestamp: 1,
      variables: [{ id: 'deep-value', value }] },
  } });
  expect(deep).toMatchObject({ ok: false, error: { code: 'INVALID_PAYLOAD' } });
  expect((await preview.snapshot()).scenarioId).toBe('zcc-inbound-voice-active');
});

test('wrong-source and wrong-origin commands cannot change the iframe', async ({ preview }) => {
  const frame = preview.page.frames().find((candidate) => candidate.parentFrame() === preview.page.mainFrame());
  expect(frame).toBeTruthy();
  await frame!.evaluate(() => {
    const data = { version: 1, requestId: 'forged-command', type: 'viewport.set', payload: { view: 'collapsed' } };
    window.postMessage(data, location.origin);
    window.dispatchEvent(new MessageEvent('message', { data, origin: 'https://untrusted.example.invalid', source: parent }));
  });
  expect((await preview.snapshot()).view).toBe('expanded');
});

// Broad SDK regression coverage is independent of the generated product contract.
test.use({genericHostContract:true});
