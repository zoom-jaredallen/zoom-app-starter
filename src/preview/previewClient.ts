import { PreviewCommandSchema, PreviewMessageSchema, ZOOM_PREVIEW_PROTOCOL_VERSION,
  type PreviewCommand, type PreviewMessage } from './protocol';

export type PreviewRequest = PreviewCommand extends infer Command
  ? Command extends PreviewCommand ? Omit<Command, 'version' | 'requestId'> : never : never;
export type PreviewSnapshot = Extract<PreviewMessage, { type: 'preview.ready' }>['snapshot'];
export type PreviewTraceEntry = PreviewSnapshot['trace'][number];
export type PreviewClient = ReturnType<typeof createPreviewClient>;

export function createPreviewClient(input: {
  iframe: HTMLIFrameElement;
  src?: string;
  onMessage: (message: PreviewMessage) => void;
  onDisconnect?: () => void;
  onResetAcknowledged?: () => void;
  timeoutMs?: number;
}) {
  const host = input.iframe.ownerDocument.defaultView!;
  const origin = host.location.origin;
  const pending = new Map<string, {
    resolve: (snapshot: PreviewSnapshot) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();
  let disposed = false;
  let ready = false;
  let documentWindow: Window | null = null;
  const observed = new Map<string, { resetsDraft: boolean; completed: boolean; deadline: number }>();
  function observeRequest(command: PreviewCommand) {
    if (observed.has(command.requestId)) return;
    observed.set(command.requestId, { resetsDraft: ['scenario.reset', 'scenario.select'].includes(command.type),
      completed: false, deadline: Date.now() + (input.timeoutMs ?? 8_000) });
    if (observed.size > 256) observed.delete(observed.keys().next().value!);
  }
  function observeCommand(event: MessageEvent) {
    if (disposed || !ready || event.origin !== origin || event.source !== host) return;
    const parsed = PreviewCommandSchema.safeParse(event.data);
    if (parsed.success) observeRequest(parsed.data);
  }
  function rejectPending() {
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error('Preview app disconnected'));
    }
    pending.clear();
  }
  function unsubscribeDocument() {
    documentWindow?.removeEventListener('pagehide', disconnect);
    documentWindow?.removeEventListener('message', observeCommand, { capture: true });
    documentWindow = null;
    observed.clear();
  }
  function disconnect() {
    ready = false;
    rejectPending();
    unsubscribeDocument();
    input.onDisconnect?.();
  }
  function receive(event: MessageEvent) {
    if (disposed) return;
    if (event.origin !== origin || event.source !== input.iframe.contentWindow) return;
    const parsed = PreviewMessageSchema.safeParse(event.data);
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.type === 'preview.ready') {
      rejectPending();
      unsubscribeDocument();
      documentWindow = input.iframe.contentWindow;
      documentWindow?.addEventListener('pagehide', disconnect);
      documentWindow?.addEventListener('message', observeCommand, { capture: true });
      ready = true;
    } else if (!ready) return;
    if (message.type === 'command.result') {
      const reset = observed.get(message.requestId);
      if (reset && !reset.completed) {
        reset.completed = true;
        if (reset.resetsDraft && message.ok && Date.now() <= reset.deadline) input.onResetAcknowledged?.();
      }
      const request = pending.get(message.requestId);
      if (!request) return;
      pending.delete(message.requestId);
      clearTimeout(request.timer);
      if (message.ok) request.resolve(message.result);
      else request.reject(new Error(`Preview command failed (${message.error.code})`));
    }
    input.onMessage(message);
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    ready = false;
    host.removeEventListener('message', receive);
    host.removeEventListener('pagehide', close);
    unsubscribeDocument();
    rejectPending();
  }
  function close() { disconnect(); dispose(); }
  host.addEventListener('message', receive);
  host.addEventListener('pagehide', close);
  if (input.src) input.iframe.src = input.src;
  return {
    request(command: PreviewRequest): Promise<PreviewSnapshot> {
      if (disposed || !ready) return Promise.reject(new Error('Preview app is not ready'));
      const requestId = `shell-${host.crypto.randomUUID()}`;
      const parsed = PreviewCommandSchema.safeParse({ ...command,
        version: ZOOM_PREVIEW_PROTOCOL_VERSION, requestId });
      if (!parsed.success) return Promise.reject(new Error('Invalid preview command'));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(requestId);
          reject(new Error('Preview command timed out'));
        }, input.timeoutMs ?? 8_000);
        pending.set(requestId, { resolve, reject, timer });
        observeRequest(parsed.data);
        try { input.iframe.contentWindow!.postMessage(parsed.data, origin); }
        catch {
          pending.delete(requestId);
          clearTimeout(timer);
          reject(new Error('Preview app is unavailable'));
        }
      });
    },
    dispose,
  };
}
