import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { createPreviewClient } from '../src/preview/previewClient';
import { flushShell, shellHarness } from './helpers/previewShellHarness';

test('attaches the parent listener before navigating the initially blank iframe', async (t) => {
  const harness = shellHarness();
  const options = { iframe: harness.iframe, src: '/?zoomPreview=1&scenario=zcc-wrap-up', onMessage() {} };
  const client = createPreviewClient(options);
  t.after(() => client.dispose());
  await flushShell();
  assert.equal(harness.iframe.src, '/?zoomPreview=1&scenario=zcc-wrap-up');
  const pending = client.request({ type: 'snapshot.request', payload: {} });
  harness.acknowledge();
  assert.equal((await pending).scenarioId, 'zcc-inbound-voice-active');
});

test('rejects pending commands on each validated readiness message', async (t) => {
  const harness = shellHarness();
  const client = createPreviewClient({ iframe: harness.iframe, onMessage() {} });
  t.after(() => client.dispose());
  const ready = { version: 1, type: 'preview.ready', snapshot: harness.snapshot() } as const;
  harness.send(ready);
  let failure = '';
  const pending = client.request({ type: 'snapshot.request', payload: {} })
    .catch((error: Error) => { failure = error.message; });
  harness.send(ready);
  await flushShell();
  assert.equal(failure, 'Preview app disconnected');
  assert.equal(getEventListeners(harness.child, 'pagehide').length, 1);
  await pending;
  const next = client.request({ type: 'snapshot.request', payload: {} });
  harness.acknowledge();
  assert.equal((await next).view, 'expanded');
});

test('ignores readiness messages from the wrong source or origin', async (t) => {
  const harness = shellHarness();
  const client = createPreviewClient({ iframe: harness.iframe, onMessage() {} });
  t.after(() => client.dispose());
  const ready = { version: 1, type: 'preview.ready', snapshot: harness.snapshot() } as const;
  harness.send(ready);
  const pending = client.request({ type: 'snapshot.request', payload: {} });
  harness.send(ready, harness.host);
  harness.send(ready, harness.child, 'https://example.com');
  harness.host.dispatchEvent(Object.assign(new Event('message'), {
    data: { ...ready, version: 2 }, source: harness.child, origin: harness.host.location.origin,
  }));
  harness.host.dispatchEvent(Object.assign(new Event('message'), {
    data: { ...ready, snapshot: {} }, source: harness.child, origin: harness.host.location.origin,
  }));
  harness.acknowledge();
  assert.equal((await pending).theme, 'system');
});

test('disconnects on iframe pagehide and reconnects on the next readiness message', async (t) => {
  const harness = shellHarness();
  let disconnected = 0;
  const options = { iframe: harness.iframe, onMessage() {}, onDisconnect() { disconnected++; } };
  const client = createPreviewClient(options);
  t.after(() => client.dispose());
  const ready = { version: 1, type: 'preview.ready', snapshot: harness.snapshot() } as const;
  harness.send(ready);
  let failure = '';
  const pending = client.request({ type: 'snapshot.request', payload: {} })
    .catch((error: Error) => { failure = error.message; });
  harness.child.dispatchEvent(new Event('pagehide'));
  await flushShell();
  assert.equal(failure, 'Preview app disconnected');
  assert.equal(disconnected, 1);
  await pending;
  await assert.rejects(client.request({ type: 'snapshot.request', payload: {} }), /not ready/);
  harness.send(ready);
  const next = client.request({ type: 'snapshot.request', payload: {} });
  harness.acknowledge();
  assert.equal((await next).view, 'expanded');
});

test('removes host and document subscriptions on disposal', () => {
  const harness = shellHarness();
  let received = 0;
  const client = createPreviewClient({ iframe: harness.iframe, onMessage() { received++; } });
  const ready = { version: 1, type: 'preview.ready', snapshot: harness.snapshot() } as const;
  harness.send(ready);
  assert.equal(getEventListeners(harness.child, 'pagehide').length, 1);
  client.dispose();
  assert.equal(getEventListeners(harness.host, 'message').length, 0);
  assert.equal(getEventListeners(harness.host, 'pagehide').length, 0);
  assert.equal(getEventListeners(harness.child, 'pagehide').length, 0);
  harness.send(ready);
  assert.equal(received, 1);
});
