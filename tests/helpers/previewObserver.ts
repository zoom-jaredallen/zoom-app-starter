import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { Page } from '@playwright/test';
import { PreviewCommandSchema, PreviewMessageSchema, ZOOM_PREVIEW_PROTOCOL_VERSION,
  type PreviewCommandResult } from '../../src/preview/protocol';
import type { PreviewRequest } from '../../src/preview/previewClient';
import type { SimulatorSnapshot } from '../../src/zoom/simulator/types';

type Pending = { command?: PreviewRequest; requestId?: string;
  resolve: (result: PreviewCommandResult) => void; reject: (error: Error) => void };
const binding = '__pwZoomPreviewObserve';

export async function observePreview(page: Page) {
  const pending = new Set<Pending>();
  const results = new Map<string, PreviewCommandResult>();
  const knownRequests = new Set<string>();
  let lastSnapshot: SimulatorSnapshot | undefined;
  let ready = false;
  const readyListeners = new Set<() => void>();

  await page.exposeBinding(binding, ({ frame }, direction: unknown, data: unknown) => {
    if (direction === 'command' && frame.parentFrame() === page.mainFrame()) {
      const parsed = PreviewCommandSchema.safeParse(data);
      if (!parsed.success) return;
      knownRequests.add(parsed.data.requestId);
      if (knownRequests.size > 256) knownRequests.delete(knownRequests.values().next().value!);
      for (const waiter of pending) {
        if (!waiter.requestId && waiter.command && parsed.data.type === waiter.command.type &&
          isDeepStrictEqual(parsed.data.payload, waiter.command.payload)) {
          waiter.requestId = parsed.data.requestId;
          const result = results.get(waiter.requestId);
          if (result) waiter.resolve(result);
        }
      }
    } else if (direction === 'reply' && frame === page.mainFrame()) {
      const parsed = PreviewMessageSchema.safeParse(data);
      if (!parsed.success) return;
      const message = parsed.data;
      if (message.type === 'command.result' && !knownRequests.has(message.requestId) &&
        ![...pending].some((waiter) => waiter.requestId === message.requestId)) return;
      if ('snapshot' in message) lastSnapshot = message.snapshot;
      if (message.type === 'preview.ready') {
        ready = true;
        for (const listener of readyListeners) listener();
      }
      if (message.type !== 'command.result') return;
      if (message.ok) lastSnapshot = message.result;
      results.set(message.requestId, message);
      if (results.size > 256) results.delete(results.keys().next().value!);
      for (const waiter of pending) {
        if (waiter.requestId === message.requestId) waiter.resolve(message);
      }
    }
  });
  await page.addInitScript((name) => {
    window.addEventListener('message', (event) => {
      if (event.origin !== location.origin) return;
      const top = parent === window;
      if (!top && frameElement !== parent.document.querySelector('[data-testid="zoom-preview-frame"]')) return;
      const frame = top ? document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]') : null;
      const expected = top ? frame?.contentWindow : parent;
      if (!expected || event.source !== expected) return;
      const report = (window as unknown as Record<string,
        (direction: string, data: unknown) => Promise<void>>)[name];
      void report(top ? 'reply' : 'command', event.data).catch(() => undefined);
    });
  }, binding);

  function arm(input: Pick<Pending, 'command' | 'requestId'>, timeoutMs = 30_000) {
    let waiter: Pending;
    let timer: ReturnType<typeof setTimeout>;
    const promise = new Promise<PreviewCommandResult>((resolve, reject) => {
      waiter = { ...input, resolve, reject };
      pending.add(waiter);
      timer = setTimeout(() => reject(new Error(`Preview acknowledgement timed out: ${input.command?.type ?? input.requestId}`)), timeoutMs);
    }).finally(() => { clearTimeout(timer); pending.delete(waiter); });
    // The UI action or navigation may fail before the caller can await the acknowledgement.
    void promise.catch(() => undefined);
    return { promise, cancel: () => waiter.reject(new Error('Preview action did not complete')) };
  }

  return {
    arm,
    lastSnapshot: () => lastSnapshot,
    prepareNavigation() { ready = false; lastSnapshot = undefined; results.clear(); knownRequests.clear(); },
    async ready() {
      if (ready) return;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { readyListeners.delete(done); reject(new Error('Preview ready message timed out')); }, 30_000);
        function done() { clearTimeout(timer); readyListeners.delete(done); resolve(); }
        readyListeners.add(done);
      });
    },
    async request(input: Record<string, unknown>, timeoutMs?: number) {
      const requestId = `driver-${randomUUID()}`;
      const waiter = arm({ requestId }, timeoutMs);
      try {
        await page.evaluate((command) => {
          const frame = document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]');
          if (!frame?.contentWindow) throw new Error('Preview iframe is unavailable');
          frame.contentWindow.postMessage(command, location.origin);
        }, { version: ZOOM_PREVIEW_PROTOCOL_VERSION, ...input, requestId });
        return await waiter.promise;
      } catch (error) { waiter.cancel(); throw error; }
    },
  };
}
