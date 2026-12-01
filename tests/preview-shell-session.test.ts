import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test, { type TestContext } from 'node:test';
import { createPreviewShellSession, initialPreviewShellState } from '../src/preview/previewShellSession';
import { flushShell, shellHarness } from './helpers/previewShellHarness';

test('initializes the selected deep-link settings and accepts acknowledged commands', async (t) => {
  const harness = shellHarness();
  const initial = { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: harness.iframe, initial,
    onChange(next) { state = next; } });
  t.after(() => session.dispose());
  await flushShell();
  assert.equal(harness.commands[0].type, 'preview.initialize');
  assert.deepEqual(harness.commands[0].payload, initial);
  harness.controller.selectScenario('zcc-wrap-up');
  harness.controller.setView('collapsed');
  harness.controller.setTheme('dark');
  harness.acknowledge();
  await flushShell();
  assert.equal(state.status, 'Ready: zcc-wrap-up');
  assert.equal(state.connected, true);
  const pending = session.request({ type: 'theme.set', payload: { theme: 'light' } });
  harness.controller.setTheme('light');
  harness.acknowledge();
  assert.deepEqual(await pending, { ok: true, snapshot: harness.snapshot() });
  assert.equal(state.settings.theme, 'light');
  assert.equal(new URL(harness.host.location.href).searchParams.get('theme'), 'light');
});

async function connectedShell(t: TestContext) {
  const harness = shellHarness();
  const initial = { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: harness.iframe, initial,
    onChange(next) { state = next; } });
  t.after(() => session.dispose());
  await flushShell();
  harness.controller.selectScenario('zcc-wrap-up');
  harness.controller.setView('collapsed');
  harness.controller.setTheme('dark');
  harness.acknowledge();
  await flushShell();
  return { ...harness, initial, session, get state() { return state; } };
}

test('reinitializes after internal document reload with the selected settings', async (t) => {
  const harness = await connectedShell(t);
  harness.child.dispatchEvent(new Event('pagehide'));
  assert.equal(harness.state.connected, false);
  assert.equal(harness.state.status, 'Connecting to app');
  harness.controller.selectScenario('zcc-inbound-voice-active');
  harness.send({ version: 1, type: 'preview.ready', snapshot: harness.snapshot() });
  assert.equal(harness.commands.at(-1)?.type, 'preview.initialize');
  assert.deepEqual(harness.commands.at(-1)?.payload, harness.initial);
  harness.controller.selectScenario('zcc-wrap-up');
  harness.controller.setView('collapsed');
  harness.controller.setTheme('dark');
  harness.acknowledge();
  await flushShell();
  assert.equal(harness.state.connected, true);
  assert.deepEqual(harness.state.settings, harness.initial);
  const command = harness.session.request({ type: 'theme.set', payload: { theme: 'light' } });
  harness.controller.setTheme('light');
  harness.acknowledge();
  await command;
  assert.equal(harness.state.settings.theme, 'light');
});

test('keeps reconnect initialization busy when an old command is rejected', async (t) => {
  const harness = await connectedShell(t);
  const pending = harness.session.request({ type: 'scenario.advance', payload: {} });
  harness.send({ version: 1, type: 'preview.ready', snapshot: harness.snapshot() });
  const result = await pending;
  assert.ok(!result.ok && result.reason === 'superseded');
  assert.equal(harness.state.connected, false);
  assert.equal(harness.state.busy, true);
  assert.equal(harness.state.status, 'Connecting to app');
  assert.equal(harness.commands.at(-1)?.type, 'preview.initialize');
  harness.acknowledge();
  await flushShell();
  assert.equal(harness.state.connected, true);
  assert.equal(harness.state.busy, false);
});

test('ignores an already resolved initialization from the previous document generation', async (t) => {
  const harness = shellHarness();
  const initial = { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: harness.iframe, initial,
    onChange(next) { state = next; } });
  t.after(() => session.dispose());
  await flushShell();
  harness.acknowledge();
  harness.send({ version: 1, type: 'preview.ready', snapshot: harness.snapshot() });
  await flushShell();
  assert.equal(harness.commands.length, 2);
  assert.equal(state.connected, false);
  assert.equal(state.busy, true);
  assert.equal(state.snapshot, null);
  harness.controller.selectScenario('zcc-wrap-up');
  harness.controller.setView('collapsed');
  harness.controller.setTheme('dark');
  harness.acknowledge();
  await flushShell();
  assert.equal(state.status, 'Ready: zcc-wrap-up');
  assert.deepEqual(state.settings, initial);
});

test('does not send old scenario restoration commands into a new document', async (t) => {
  const harness = await connectedShell(t);
  const pending = harness.session.request({ type: 'scenario.select', payload: { scenarioId: 'zcc-unauthorized' } });
  harness.controller.selectScenario('zcc-unauthorized');
  harness.acknowledge();
  harness.send({ version: 1, type: 'preview.ready', snapshot: harness.snapshot() });
  await flushShell();
  assert.equal(harness.commands.at(-1)?.type, 'preview.initialize');
  harness.controller.selectScenario('zcc-wrap-up');
  harness.controller.setView('collapsed');
  harness.controller.setTheme('dark');
  harness.acknowledge();
  await pending;
  await flushShell();
  assert.deepEqual(harness.state.settings, harness.initial);
});

test('ignores a rejected initialization from the previous document generation', async (t) => {
  const harness = shellHarness();
  const initial = { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: harness.iframe, initial,
    onChange(next) { state = next; } });
  t.after(() => session.dispose());
  await flushShell();
  harness.send({ version: 1, type: 'preview.ready', snapshot: harness.snapshot() });
  await flushShell();
  assert.equal(harness.commands.length, 2);
  assert.equal(state.connected, false);
  assert.equal(state.busy, true);
  assert.equal(state.status, 'Connecting to app');
  harness.acknowledge();
  await flushShell();
  assert.equal(state.connected, true);
});

test('disposes subscriptions and prevents promise updates after parent pagehide', async (t) => {
  const harness = await connectedShell(t);
  const pending = harness.session.request({ type: 'scenario.advance', payload: {} });
  harness.acknowledge();
  harness.host.dispatchEvent(new Event('pagehide'));
  const finalState = harness.state;
  await pending;
  assert.equal(harness.state, finalState);
  assert.equal(harness.state.connected, false);
  assert.equal(getEventListeners(harness.host, 'message').length, 0);
  assert.equal(getEventListeners(harness.host, 'pagehide').length, 0);
  assert.equal(getEventListeners(harness.child, 'pagehide').length, 0);
});

test('synchronizes external scenario changes with the announcement and deep-link URL', async (t) => {
  const harness = await connectedShell(t);
  harness.host.location.href = 'http://localhost:3000/__zoom-preview?keep=yes#diagnostics';
  harness.controller.selectScenario('zcc-unauthorized');
  harness.controller.setView('expanded');
  harness.controller.setTheme('light');
  harness.send({ version: 1, type: 'scenario.changed', snapshot: harness.snapshot() });
  assert.deepEqual(harness.state.settings, { scenarioId: 'zcc-unauthorized', view: 'expanded', theme: 'light' });
  assert.equal(harness.state.status, 'Ready: zcc-unauthorized');
  const url = new URL(harness.host.location.href);
  assert.equal(url.searchParams.get('scenario'), 'zcc-unauthorized');
  assert.equal(url.searchParams.get('view'), 'expanded');
  assert.equal(url.searchParams.get('theme'), 'light');
  assert.equal(url.searchParams.get('keep'), 'yes');
  assert.equal(url.hash, '#diagnostics');
});

test('snapshot traffic and a denied history write leave simulator commands usable', async (t) => {
  const h = await connectedShell(t);
  let writes = 0;
  h.host.history.replaceState = () => { writes++; throw new Error('History quota exceeded'); };
  const changed = () => h.send({ version: 1, type: 'scenario.changed', snapshot: h.snapshot() });
  changed();
  assert.equal(writes, 0);
  const pending = h.session.request({ type: 'theme.set', payload: { theme: 'light' } });
  h.controller.setTheme('light');
  h.acknowledge();
  assert.equal((await pending).ok, true);
  changed();
  assert.equal(writes, 1);
  assert.equal(h.state.settings.theme, 'light');
  assert.equal(h.state.busy, false);
});
