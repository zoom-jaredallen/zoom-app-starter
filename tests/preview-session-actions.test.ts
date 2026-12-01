import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { createPreviewShellSession, initialPreviewShellState } from '../src/preview/previewShellSession';
import { flushShell, shellHarness } from './helpers/previewShellHarness';

async function actionSession(t: TestContext, connect = true) {
  const harness = shellHarness();
  const initial = { scenarioId: 'zcc-inbound-voice-active', view: 'expanded', theme: 'system' } as const;
  let state = initialPreviewShellState(initial);
  const history = [state];
  const session = createPreviewShellSession({ iframe: harness.iframe, initial,
    onChange(next) { state = next; history.push(next); } });
  t.after(() => { session.dispose(); harness.controller.dispose(); });
  if (connect) { await flushShell(); harness.acknowledge(); await flushShell(); }
  return { ...harness, session, history, get state() { return state; } };
}
const command = { type: 'theme.set', payload: { theme: 'dark' } } as const;

test('only a valid correlated acknowledgement applies a pending user action', async (t) => {
  const h = await actionSession(t);
  assert.equal(h.history.some((state) => state.lastAction !== undefined), false);
  const pending = h.session.request(command);
  assert.deepEqual(h.state.lastAction, { sequence: 1, type: 'theme.set', phase: 'pending' });
  h.controller.setTheme('dark');
  h.send({ version: 1, type: 'scenario.changed', snapshot: h.snapshot() });
  const request = h.commands.at(-1)!;
  h.acknowledge({ ...request, requestId: 'unknown-request' });
  h.acknowledge(request, h.snapshot());
  // The correct acknowledgement is synchronous; applied must wait for its promise continuation.
  assert.equal(h.state.lastAction?.phase, 'pending');
  const result = await pending;
  assert.deepEqual(result, { ok: true, snapshot: h.snapshot() });
  assert.deepEqual(h.state.lastAction, { sequence: 1, type: 'theme.set', phase: 'applied' });
  assert.equal(h.state.busy, false);
});

test('invalid and wrong-origin/source acknowledgements never announce applied', async (t) => {
  const h = await actionSession(t);
  const pending = h.session.request(command);
  const reply = { version: 1, type: 'command.result', requestId: h.commands.at(-1)!.requestId,
    ok: true, result: h.snapshot() } as const;
  h.send(reply, h.child, 'https://untrusted.example.invalid');
  h.send(reply, {});
  h.host.dispatchEvent(Object.assign(new Event('message'), { source: h.child, origin: h.host.location.origin,
    data: { ...reply, result: { ...reply.result, protocolVersion: 2 } } }));
  await flushShell();
  assert.equal(h.state.lastAction?.phase, 'pending');
  assert.equal(h.history.some((state) => state.lastAction?.phase === 'applied'), false);
  h.acknowledge(); await pending;
});

test('busy skips return a failure without overwriting the pending action', async (t) => {
  const h = await actionSession(t);
  const pending = h.session.request(command);
  const before = h.state;
  const skipped = await h.session.request({ type: 'scenario.advance', payload: {} });
  assert.ok(!skipped.ok && skipped.reason === 'busy' && skipped.message);
  assert.equal(h.state, before);
  h.acknowledge(); await pending;
  const next = h.session.request(command);
  assert.equal(h.state.lastAction?.sequence, 2);
  h.acknowledge(); await next;
});

test('unavailable and disposed sessions return explicit failures without sending work', async (t) => {
  const h = await actionSession(t, false);
  const count = h.commands.length;
  const result = await h.session.request(command);
  assert.ok(!result.ok && result.reason === 'unavailable' && result.message);
  assert.equal(h.commands.length, count);
  h.session.dispose();
  const disposed = await h.session.request(command);
  assert.ok(!disposed.ok && disposed.reason === 'unavailable');
});

test('a rejected command returns failed feedback, never applied', async (t) => {
  const h = await actionSession(t);
  const pending = h.session.request(command);
  h.send({ version: 1, type: 'command.result', requestId: h.commands.at(-1)!.requestId, ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Synthetic rejection' } });
  const result = await pending;
  assert.ok(!result.ok && result.reason === 'failed' && result.message);
  assert.equal(h.state.lastAction?.phase, 'failed');
  assert.ok(h.state.lastAction?.message);
  assert.equal(h.state.settings.theme, 'system');
  assert.equal(h.history.some((state) => state.lastAction?.phase === 'applied'), false);
});

for (const acknowledgeFirst of [false, true]) {
  test(`reload supersedes ${acknowledgeFirst ? 'resolved' : 'pending'} work and initialization is no user action`, async (t) => {
    const h = await actionSession(t);
    const pending = h.session.request(command);
    const old = h.commands.at(-1)!;
    if (acknowledgeFirst) h.acknowledge(old);
    h.child.dispatchEvent(new Event('pagehide'));
    h.send({ version: 1, type: 'preview.ready', snapshot: h.snapshot() });
    h.acknowledge(old);
    const result = await pending;
    assert.ok(!result.ok && result.reason === 'superseded');
    assert.equal(h.state.busy, true);
    assert.equal(h.state.lastAction, undefined);
    h.acknowledge(); await flushShell();
    assert.equal(h.state.connected, true);
    assert.equal(h.history.some((state) => state.lastAction?.phase === 'applied'), false);
  });
}

test('scenario changes stay pending through view/theme restoration acknowledgements', async (t) => {
  const h = await actionSession(t);
  h.controller.setView('collapsed'); h.controller.setTheme('dark');
  h.send({ version: 1, type: 'scenario.changed', snapshot: h.snapshot() });
  const pending = h.session.request({ type: 'scenario.select', payload: { scenarioId: 'zcc-wrap-up' } });
  h.controller.selectScenario('zcc-wrap-up'); h.acknowledge(); await flushShell();
  assert.equal(h.commands.at(-1)?.type, 'viewport.set');
  assert.equal(h.state.lastAction?.phase, 'pending');
  h.controller.setView('collapsed'); h.acknowledge(); await flushShell();
  assert.equal(h.commands.at(-1)?.type, 'theme.set');
  assert.equal(h.state.lastAction?.phase, 'pending');
  h.controller.setTheme('dark'); h.acknowledge();
  assert.deepEqual(await pending, { ok: true, snapshot: h.snapshot() });
  assert.equal(h.state.lastAction?.phase, 'applied');
  assert.deepEqual(h.state.settings, { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' });
});

test('disposal supersedes in-flight work without further feedback', async (t) => {
  const h = await actionSession(t);
  const pending = h.session.request(command);
  h.session.dispose();
  const before = h.state;
  const result = await pending;
  assert.ok(!result.ok && result.reason === 'superseded');
  assert.equal(h.state, before);
});

test('invalid commands return failed feedback without crossing the bridge', async (t) => {
  const h = await actionSession(t);
  const count = h.commands.length;
  const result = await h.session.request({ type: 'event.emit', expectedEngagementId: '',
    payload: { event: 'onRunningContextChange', payload: { runningContext: 'inContactCenter', timestamp: 1 } } });
  assert.ok(!result.ok && result.reason === 'failed');
  assert.equal(h.commands.length, count);
  assert.equal(h.state.lastAction?.phase, 'failed');
  assert.equal(h.state.busy, false);
});

test('restoration rejection fails the original scenario action without announcing applied', async (t) => {
  const h = await actionSession(t);
  h.controller.setView('collapsed');
  h.send({ version: 1, type: 'scenario.changed', snapshot: h.snapshot() });
  const pending = h.session.request({ type: 'scenario.reset', payload: {} });
  h.controller.reset(); h.acknowledge(); await flushShell();
  assert.equal(h.commands.at(-1)?.type, 'viewport.set');
  h.send({ version: 1, type: 'command.result', requestId: h.commands.at(-1)!.requestId, ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Synthetic restoration failure' } });
  const result = await pending;
  assert.ok(!result.ok && result.reason === 'failed');
  assert.equal(h.state.lastAction?.type, 'scenario.reset');
  assert.equal(h.state.lastAction?.phase, 'failed');
  assert.equal(h.history.some((state) => state.lastAction?.phase === 'applied'), false);
});
