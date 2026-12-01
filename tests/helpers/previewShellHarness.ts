import { randomUUID } from 'node:crypto';
import { SimulatorSnapshotSchema, type PreviewCommand, type PreviewMessage } from '../../src/preview/protocol';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';

export function shellHarness() {
  const host = Object.assign(new EventTarget(), {
    location: { origin: 'http://localhost:3000', href: 'http://localhost:3000/__zoom-preview' },
    crypto: { randomUUID },
    history: { replaceState(_data: unknown, _unused: string, url: URL) { host.location.href = url.href; } },
  });
  const commands: PreviewCommand[] = [];
  const child = Object.assign(new EventTarget(), {
    postMessage(command: PreviewCommand, origin: string) {
      if (origin !== host.location.origin) throw new Error('Unexpected target origin');
      commands.push(command);
    },
  });
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-inbound-voice-active') });
  const snapshot = () => SimulatorSnapshotSchema.parse(controller.snapshot());
  let src = 'about:blank';
  const frame = {
    ownerDocument: { defaultView: host }, contentWindow: child,
    get src() { return src; },
    set src(value: string) {
      src = value;
      queueMicrotask(() => send({ version: 1, type: 'preview.ready', snapshot: snapshot() }));
    },
  };
  function send(message: PreviewMessage, source: unknown = child, origin = host.location.origin) {
    host.dispatchEvent(Object.assign(new Event('message'), { data: message, source, origin }));
  }
  function acknowledge(command = commands.at(-1)!, result = snapshot()) {
    send({ version: 1, type: 'command.result', requestId: command.requestId, ok: true, result });
  }
  return { host, child, commands, controller, snapshot, send, acknowledge,
    // Only browser transport is replaced; protocol validation and snapshots remain real.
    iframe: frame as unknown as HTMLIFrameElement };
}

export const flushShell = () => new Promise<void>((resolve) => setImmediate(resolve));
