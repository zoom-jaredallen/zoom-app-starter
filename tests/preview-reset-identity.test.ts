import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { createPreviewShellSession, initialPreviewShellState } from '../src/preview/previewShellSession';
import { flushShell, shellHarness } from './helpers/previewShellHarness';

test('raw reset identity requires validated current-document command and successful correlated result', async (t) => {
  const h = shellHarness();
  const initial = { scenarioId: 'zcc-inbound-voice-active', view: 'expanded', theme: 'system' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: h.iframe, initial, onChange(next) { state = next; } });
  t.after(() => { session.dispose(); h.controller.dispose(); });
  await flushShell(); h.acknowledge(); await flushShell();
  const identity = () => Reflect.get(state, 'resetIdentity');
  const before = identity();
  const command = { version: 1, requestId: 'raw-reset', type: 'scenario.reset', payload: {} } as const;
  const result = { version: 1, type: 'command.result', requestId: command.requestId,
    ok: true, result: h.snapshot() } as const;
  const observe = (data: unknown = command, source: unknown = h.host, origin = h.host.location.origin) => {
    h.child.dispatchEvent(Object.assign(new Event('message'), { data, source, origin }));
  };
  h.send(result);
  observe(command, {}); h.send(result);
  observe(command, h.host, 'https://untrusted.example.invalid'); h.send(result);
  observe({ ...command, version: 2 }); h.send(result);
  observe({ ...command, payload: { extra: true } }); h.send(result);
  h.send({ version: 1, type: 'scenario.changed', snapshot: h.snapshot() });
  assert.equal(identity(), before);
  observe({ ...command, requestId: 'reused-read', type: 'snapshot.request' });
  h.send({ ...result, requestId: 'reused-read' });
  observe({ ...command, requestId: 'reused-read' });
  h.send({ ...result, requestId: 'reused-read' });
  assert.equal(identity(), before, 'a reset reusing a read ID only replays that read, without resetting');
  observe();
  h.send(result, {}); h.send(result, h.child, 'https://untrusted.example.invalid');
  assert.equal(identity(), before);
  h.send(result);
  assert.notEqual(identity(), before);
  const accepted = identity();
  observe(); h.send(result);
  h.send({ version: 1, type: 'snapshot.result', requestId: 'historic-snapshot', snapshot: h.snapshot() });
  assert.equal(identity(), accepted, 'replay and historical snapshots cannot invalidate a new draft');
  observe({ ...command, requestId: 'failed-reset' });
  h.send({ version: 1, type: 'command.result', requestId: 'failed-reset', ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Rejected' } });
  assert.equal(identity(), accepted);
  observe({ ...command, requestId: 'old-document-reset' });
  h.child.dispatchEvent(new Event('pagehide'));
  h.send({ version: 1, type: 'preview.ready', snapshot: h.snapshot() });
  h.acknowledge(); await flushShell();
  const reconnected = identity();
  h.send({ ...result, requestId: 'old-document-reset' });
  assert.equal(identity(), reconnected);
  session.dispose();
  assert.equal(getEventListeners(h.child, 'message').length, 0);
});

test('UI reset identity changes once at reset acknowledgement even if view restoration fails', async (t) => {
  const h = shellHarness();
  const initial = { scenarioId: 'zcc-inbound-voice-active', view: 'collapsed', theme: 'system' } as const;
  let state = initialPreviewShellState(initial);
  const session = createPreviewShellSession({ iframe: h.iframe, initial, onChange(next) { state = next; } });
  t.after(() => { session.dispose(); h.controller.dispose(); });
  await flushShell(); h.acknowledge(undefined, { ...h.snapshot(), view: 'collapsed' }); await flushShell();
  const before = Reflect.get(state, 'resetIdentity');
  const pending = session.request({ type: 'scenario.reset', payload: {} });
  h.controller.reset(); h.acknowledge(); await flushShell();
  assert.notEqual(Reflect.get(state, 'resetIdentity'), before);
  const accepted = Reflect.get(state, 'resetIdentity');
  assert.equal(h.commands.at(-1)?.type, 'viewport.set');
  h.send({ version: 1, type: 'command.result', requestId: h.commands.at(-1)!.requestId, ok: false,
    error: { code: 'COMMAND_FAILED', message: 'Restoration rejected' } });
  assert.equal((await pending).ok, false);
  assert.equal(Reflect.get(state, 'resetIdentity'), accepted);
});
