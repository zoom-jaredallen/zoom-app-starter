import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewFixtureHarness } from './helpers/previewFixtureHarness';

function jsonAttachment(harness: Awaited<ReturnType<typeof previewFixtureHarness>>, name: string) {
  const body = harness.attachments.get(name)?.body;
  assert.ok(body, `Missing JSON attachment: ${name}`);
  return JSON.parse(body.toString());
}

test('automatic fixture observes a page-only test before its first navigation', async () => {
  const harness = await previewFixtureHarness();
  await harness.run(async () => {
    assert.equal(harness.initialized(), true, 'page-only shell tests need an observer before navigation');
    harness.navigate();
  });
});

test('page-only failures retain validated snapshot and SDK trace JSON', async () => {
  const harness = await previewFixtureHarness();
  await harness.run(async () => {
    harness.navigate();
    harness.info.status = 'failed';
  });
  const snapshot = jsonAttachment(harness, 'zoom-preview-snapshot.json');
  const trace = jsonAttachment(harness, 'zoom-sdk-trace.json');
  assert.equal(snapshot.scenarioId, 'zcc-inbound-voice-active');
  assert.ok(trace.some((entry: { api: string; type: string }) => entry.api === 'config' && entry.type === 'result'));
});

test('forbidden requests fail teardown and attach both JSON files even after a passing body', async () => {
  const harness = await previewFixtureHarness();
  await assert.rejects(harness.run(async () => {
    harness.navigate();
    assert.equal(await harness.request('https://api.zoom.us/v2/users/me'), 'blocked');
    assert.equal(await harness.request('http://localhost:3000/api/zoom/oauth/token'), 'blocked');
    assert.equal(await harness.request('http://localhost:3000/api/zoom/me'), 'blocked');
    assert.equal(await harness.request('http://localhost:3000/api/zoom/config'), 'continued');
  }), /preview must not reach real Zoom/);
  assert.equal(harness.attachments.size, 2);
  for (const attachment of harness.attachments.values()) {
    assert.equal(attachment.contentType, 'application/json');
    const body = attachment.body;
    assert.ok(body);
    assert.doesNotThrow(() => JSON.parse(body.toString()));
  }
});

test('successful first-use smoke retains screenshot, snapshot and trace', async () => {
  const harness = await previewFixtureHarness();
  harness.info.title = 'first-use @smoke';
  await harness.run(async () => { harness.navigate(); });
  assert.equal(harness.screenshots(), 2);
  assert.equal(harness.attachments.get('app-clean.png')?.path, 'app-clean.png');
  assert.equal(harness.attachments.get('preview-smoke.png')?.path, 'preview-smoke.png');
  assert.ok(harness.attachments.has('zoom-preview-snapshot.json'));
  assert.ok(harness.attachments.has('zoom-sdk-trace.json'));
  assert.deepEqual(JSON.parse(harness.files.get('zoom-preview-snapshot.json')!.toString()),
    jsonAttachment(harness, 'zoom-preview-snapshot.json'));
  assert.deepEqual(JSON.parse(harness.files.get('zoom-sdk-trace.json')!.toString()),
    jsonAttachment(harness, 'zoom-sdk-trace.json'));
});

test('browser errors fail a passing body and preserve diagnostics', async () => {
  const harness = await previewFixtureHarness();
  await assert.rejects(harness.run(async () => { harness.navigate(); harness.pageError(); }),
    /preview must not throw browser errors/);
  assert.ok(harness.attachments.has('zoom-preview-snapshot.json'));
  assert.ok(harness.attachments.has('zoom-sdk-trace.json'));
});

test('failed snapshot collection preserves the validated pre-failure state', async () => {
  const harness = await previewFixtureHarness();
  await harness.run(async () => {
    harness.navigate();
    harness.failSnapshot();
    harness.info.status = 'failed';
  });
  const snapshot = jsonAttachment(harness, 'zoom-preview-snapshot.json');
  const trace = jsonAttachment(harness, 'zoom-sdk-trace.json');
  assert.equal(snapshot.scenarioId, 'zcc-inbound-voice-active');
  assert.ok(trace.some((entry: { type: string; api: string }) => entry.type === 'result' && entry.api === 'config'));
});

test('observer setup failure still attaches both JSON artifacts', async () => {
  const harness = await previewFixtureHarness();
  harness.failObserver();
  await assert.rejects(harness.run(async () => { assert.fail('test must not run after setup failure'); }),
    /Synthetic observer setup failure/);
  assert.equal(harness.attachments.size, 2, 'setup failures require snapshot and trace JSON');
  assert.deepEqual(jsonAttachment(harness, 'zoom-preview-snapshot.json'),
    { unavailable: true });
  assert.deepEqual(jsonAttachment(harness, 'zoom-sdk-trace.json'), []);
});
