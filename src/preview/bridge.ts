import { z } from 'zod';
import { PreviewCommandSchema, PreviewMessageSchema, PreviewRequestIdSchema,
  ZOOM_PREVIEW_PROTOCOL_VERSION, type PreviewMessage } from './protocol';
import { dispatchPreviewCommand, type PreviewBridgeController } from './protocolDispatch';

export type { PreviewBridgeController } from './protocolDispatch';
export interface PreviewBridge {
  handleMessage(event: { origin: string; source: unknown; data: unknown }): void;
  dispose(): void;
  ready(): void;
}
// Window satisfies this surface; structural targets also support cast-free unit tests.
interface PreviewMessageTarget { postMessage(message: PreviewMessage, targetOrigin: string): void }
const headerSchema = z.object({ requestId: PreviewRequestIdSchema, version: z.unknown() });
const MAX_RETAINED_REQUESTS = 256;
const MAX_RETAINED_BYTES = 16_777_216;

export function createPreviewBridge(input: {
  expectedOrigin: string; expectedSource: PreviewMessageTarget; controller: PreviewBridgeController;
}): PreviewBridge {
  const { controller, expectedOrigin, expectedSource } = input;
  const origin = new URL(expectedOrigin);
  if (origin.origin !== expectedOrigin || !['http:', 'https:'].includes(origin.protocol)) {
    throw new Error('Preview bridge requires an exact HTTP(S) origin');
  }
  let disposed = false;
  let currentRequestId: string | undefined;
  let retainedBytes = 0;
  let lastScenario = '';
  let lastSequence = 0;
  const pendingEvents: { api: string; requestId: string }[] = [];
  const retained = new Map<string, { messages: PreviewMessage[]; bytes: number }>();

  function post(message: PreviewMessage) {
    queueMicrotask(() => {
      if (disposed) return;
      try { expectedSource.postMessage(message, expectedOrigin); } catch { /* Parent may have closed. */ }
    });
  }
  function validate(message: unknown): PreviewMessage {
    return PreviewMessageSchema.parse(message);
  }
  function send(message: unknown) { post(validate(message)); }
  function remember(requestId: string, messages: PreviewMessage[]) {
    const bytes = new TextEncoder().encode(JSON.stringify(messages)).length;
    retained.set(requestId, { messages, bytes });
    retainedBytes += bytes;
    while (retained.size > MAX_RETAINED_REQUESTS || retainedBytes > MAX_RETAINED_BYTES) {
      const oldest = retained.keys().next().value;
      if (oldest === undefined) break;
      retainedBytes -= retained.get(oldest)!.bytes;
      retained.delete(oldest);
    }
    messages.forEach(post);
  }
  function error(requestId: string, code: 'INVALID_PAYLOAD' | 'UNSUPPORTED_VERSION' | 'COMMAND_FAILED') {
    const message = validate({ version: ZOOM_PREVIEW_PROTOCOL_VERSION, type: 'command.result',
      requestId, ok: false, error: { code, message: code === 'UNSUPPORTED_VERSION'
        ? 'Unsupported preview protocol version' : code === 'INVALID_PAYLOAD'
          ? 'Invalid preview command' : 'Preview command failed' } });
    if (retained.has(requestId)) post(message);
    else remember(requestId, [message]);
  }
  function changed() {
    if (disposed) return;
    try {
      const snapshot = controller.snapshot();
      const newestSequence = snapshot.trace.at(-1)?.sequence ?? 0;
      if (snapshot.scenarioId !== lastScenario || newestSequence < lastSequence) lastSequence = 0;
      lastScenario = snapshot.scenarioId;
      const entries = snapshot.trace.filter((entry) => entry.sequence > lastSequence);
      const emissions = entries.map((entry) => {
        const index = entry.type === 'event' ? pendingEvents.findIndex((pending) => pending.api === entry.api) : -1;
        const requestId = index >= 0 ? pendingEvents.splice(index, 1)[0].requestId : currentRequestId;
        return { entry, requestId };
      });
      const requestId = currentRequestId ?? emissions.find((item) => item.requestId)?.requestId;
      send({ version: ZOOM_PREVIEW_PROTOCOL_VERSION, type: 'scenario.changed', requestId, snapshot });
      for (const emission of emissions) {
        const { entry } = emission;
        send({ version: ZOOM_PREVIEW_PROTOCOL_VERSION, type: `sdk.${entry.type}`,
          requestId: emission.requestId ?? requestId, entry });
        lastSequence = entry.sequence;
      }
    } catch { /* A malformed controller update must not interrupt the SDK. */ }
  }
  const unsubscribe = controller.onChange(changed);

  return {
    handleMessage(event) {
      if (disposed || event.origin !== expectedOrigin || event.source !== expectedSource) return;
      const header = headerSchema.safeParse(event.data);
      if (!header.success) return;
      const { requestId, version } = header.data;
      if (version !== ZOOM_PREVIEW_PROTOCOL_VERSION) { error(requestId, 'UNSUPPORTED_VERSION'); return; }
      const command = PreviewCommandSchema.safeParse(event.data);
      if (!command.success) { error(requestId, 'INVALID_PAYLOAD'); return; }
      const previous = retained.get(requestId);
      if (previous) { previous.messages.forEach(post); return; }
      currentRequestId = requestId;
      try {
        if (command.data.type === 'event.emit') {
          pendingEvents.push({ api: command.data.payload.event, requestId });
          if (pendingEvents.length > MAX_RETAINED_REQUESTS) pendingEvents.shift();
        }
        dispatchPreviewCommand(controller, command.data);
        const snapshot = controller.snapshot();
        const messages = [validate({ version, type: 'command.result', requestId, ok: true, result: snapshot })];
        if (command.data.type === 'snapshot.request') {
          messages.push(validate({ version, type: 'snapshot.result', requestId, snapshot }));
        }
        remember(requestId, messages);
      } catch {
        const index = pendingEvents.findIndex((pending) => pending.requestId === requestId);
        if (index >= 0) pendingEvents.splice(index, 1);
        error(requestId, 'COMMAND_FAILED');
      }
      finally {
        currentRequestId = undefined;
      }
    },
    ready() {
      if (disposed) return;
      try { send({ version: ZOOM_PREVIEW_PROTOCOL_VERSION, type: 'preview.ready', snapshot: controller.snapshot() }); }
      catch { /* Invalid snapshots cannot cross the protocol boundary. */ }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      retained.clear();
      pendingEvents.length = 0;
      retainedBytes = 0;
    },
  };
}
