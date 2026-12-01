import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observeSurfaceViewport, type SurfaceViewport } from '../src/zoom/viewport';

test('own-frame measurements survive absent resize events and disconnect cleanly', () => {
  const host = Object.assign(new EventTarget(), { innerWidth: 390, innerHeight: 565,
    document: { documentElement: {} } });
  let resize: () => void = () => {};
  let observed = false;
  let disconnected = false;
  class Observer {
    constructor(callback: () => void) { resize = callback; }
    observe() { observed = true; }
    disconnect() { disconnected = true; }
  }
  const values: SurfaceViewport[] = [];
  const cleanup = observeSurfaceViewport((value) => values.push(value), host as unknown as Window,
    Observer as unknown as typeof ResizeObserver);
  assert.equal(observed, true);
  assert.deepEqual(values, [{ width: 390, height: 565 }]);
  // The host changed the frame's size without dispatching a window resize event.
  host.innerWidth = 480;
  host.innerHeight = 370;
  resize();
  resize();
  assert.deepEqual(values[1], { width: 480, height: 370 });
  assert.equal(values.length, 2);
  cleanup();
  host.innerWidth = 720;
  resize();
  host.dispatchEvent(new Event('resize'));
  assert.equal(values.length, 2);
  assert.equal(disconnected, true);
});

test('resize fallback rejects invalid dimensions when observers are unavailable', () => {
  const host = Object.assign(new EventTarget(), { innerWidth: 320, innerHeight: 370 });
  const values: SurfaceViewport[] = [];
  const cleanup = observeSurfaceViewport((value) => values.push(value), host as unknown as Window, undefined);
  host.innerWidth = NaN;
  host.dispatchEvent(new Event('resize'));
  assert.equal(values.length, 1);
  host.innerWidth = 480;
  host.dispatchEvent(new Event('resize'));
  assert.deepEqual(values[1], { width: 480, height: 370 });
  cleanup();
});
