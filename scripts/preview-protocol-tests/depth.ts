import assert from 'node:assert/strict';
import { createPreviewBridge } from '../../src/preview/bridge';
import { PreviewCommandSchema, PreviewMessageSchema, type PreviewMessage } from '../../src/preview/protocol';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { flush } from './fixtures';
import { envelope } from './schemas';

function variableCommand(depth: number, requestId: string, kind: 'array' | 'object') {
  let value: unknown = 'synthetic-value';
  for (let i = 0; i < depth; i++) value = kind === 'array' ? [value] : { child: value };
  return { version: 1, requestId, type: 'event.emit', payload: { event: 'onEngagementVariableValueChange',
    payload: { timestamp: 1, variables: [{ id: 'synthetic-tier', value }] },
  } };
}

export async function testPayloadDepth() {
  for (const kind of ['array', 'object'] as const) {
    const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-inbound-voice-active') });
    const messages: PreviewMessage[] = [];
    const source = { postMessage(message: PreviewMessage) { messages.push(message); } };
    const bridge = createPreviewBridge({ controller, expectedOrigin: 'http://localhost:3000', expectedSource: source });
    const send = (data: unknown) => bridge.handleMessage({ origin: 'http://localhost:3000', source, data });
    try {
      const before = controller.snapshot();
      // Five command containers precede the value; 28 nested containers reach depth 32.
      for (const depth of [59, 28]) {
        const requestId = `reject-${kind}-${depth}`;
        send(variableCommand(depth, requestId, kind));
        await flush();
        const reply = messages.find((m) => m.type === 'command.result' && m.requestId === requestId);
        assert.ok(reply && reply.type === 'command.result' && !reply.ok, requestId);
        assert.equal(reply.error.code, 'INVALID_PAYLOAD', 'excessive depth must be rejected before dispatch');
        assert.deepEqual(controller.snapshot(), before, 'rejected commands must not mutate state or traces');
      }
      assert.ok(!messages.some((m) => m.type === 'scenario.changed' || m.type === 'sdk.event'));
      send(envelope({ type: 'snapshot.request', payload: {} }, `after-rejection-${kind}`));
      await flush();
      const recovered = messages.find((m) => m.type === 'snapshot.result');
      assert.ok(recovered && recovered.type === 'snapshot.result', 'later snapshots must still work');
      assert.deepEqual(recovered.snapshot, before);

      const command = variableCommand(27, `accepted-${kind}`, kind);
      assert.ok(PreviewCommandSchema.safeParse(command).success, 'depth 31 is the maximum accepted container');
      send(command);
      await flush();
      const accepted = messages.find((m) => m.type === 'command.result' && m.requestId === command.requestId);
      assert.ok(accepted && accepted.type === 'command.result' && accepted.ok);
      assert.ok(messages.some((m) => m.type === 'scenario.changed' && m.requestId === command.requestId));
      assert.ok(messages.some((m) => m.type === 'sdk.event' && m.requestId === command.requestId));
      send(envelope({ type: 'snapshot.request', payload: {} }, `after-accepted-${kind}`));
      await flush();
      const snapshot = messages.find((m) => m.type === 'snapshot.result' && m.requestId === `after-accepted-${kind}`);
      assert.ok(snapshot && snapshot.type === 'snapshot.result');
      assert.deepEqual(snapshot.snapshot.engagements['engagement-a'].variables[0].value,
        command.payload.payload.variables[0].value, 'maximum-depth values survive snapshot wrapping intact');
      for (const message of messages) assert.ok(PreviewMessageSchema.safeParse(message).success, message.type);
    } finally { bridge.dispose(); controller.dispose(); }
  }
}
