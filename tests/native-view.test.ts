import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ConfigResponse } from '@zoom/appssdk';
import { registerNativeViewHandlers, waitForViewAcknowledgement } from '../src/zoom/view';
import type { ZoomSdkClient } from '../src/zoom/sdkContext';
import type { ZoomAppState } from '../src/zoom/state';

function fixture(unsupportedApis: ConfigResponse['unsupportedApis'] = []) {
  const host = Object.assign(new EventTarget(), { innerWidth: 390 });
  let state: ZoomAppState = { status: 'ready', sdkConfigStatus: 'ready', expanded: true, surface: 'Contact Center' };
  let handler: ((event: unknown) => void) | undefined;
  let removed = 0;
  const sdk = { onExpandApp(callback: (event: unknown) => void) { handler = callback; },
    removeEventListener() { removed++; } } as unknown as ZoomSdkClient;
  const cleanup = registerNativeViewHandlers(sdk, { unsupportedApis } as ConfigResponse,
    (next) => { state = typeof next === 'function' ? next(state) : next; }, host as unknown as Window);
  return { host, cleanup, emit: (event: unknown) => handler?.(event), state: () => state, removed: () => removed };
}

test('native expansion events override viewport fallback and reject stale/malformed events', () => {
  const app = fixture();
  assert.equal(app.state().expanded, false);
  assert.equal(app.state().viewSource, 'viewport');
  app.emit({ action: 'expand', timestamp: 20 });
  app.emit({ action: 'collapse', timestamp: 19 });
  app.emit({ action: 'collapse', timestamp: NaN });
  app.host.dispatchEvent(new Event('resize'));
  assert.equal(app.state().expanded, true);
  assert.equal(app.state().viewSource, 'sdk');
  app.emit({ action: 'collapse', timestamp: 21 });
  assert.equal(app.state().expanded, false);
  app.cleanup();
  app.emit({ action: 'expand', timestamp: 22 });
  assert.equal(app.state().expanded, false);
  assert.equal(app.removed(), 1);
});

test('unsupported native expansion uses a labelled resize fallback with cleanup', () => {
  const app = fixture(['onExpandApp']);
  app.host.innerWidth = 720;
  app.host.dispatchEvent(new Event('resize'));
  assert.equal(app.state().expanded, true);
  assert.equal(app.state().viewSource, 'viewport');
  app.cleanup();
  app.host.innerWidth = 390;
  app.host.dispatchEvent(new Event('resize'));
  assert.equal(app.state().expanded, true);
  assert.equal(app.removed(), 0);
});

test('a missing SDK view acknowledgement times out', async () => {
  await assert.rejects(waitForViewAcknowledgement(() => new Promise(() => {}), 5), /timed out/);
});

test('geometry changes cannot supersede an SDK acknowledgement before or after resize', () => {
  const app = fixture(['onExpandApp']);
  for (const width of [568, 680, 1040]) {
    app.host.innerWidth = width;
    app.host.dispatchEvent(new Event('resize'));
    assert.equal(app.state().viewRevision ?? 0, 0);
  }
  Object.assign(app.state(), { viewSource: 'command', expanded: false, viewRevision: 1 });
  app.host.dispatchEvent(new Event('resize'));
  assert.equal(app.state().viewSource, 'command');
  assert.equal(app.state().expanded, false);
  assert.equal(app.state().viewRevision, 1);
  app.cleanup();
});
