import assert from 'node:assert/strict';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';
import { createPreviewBridge } from '../../src/preview/bridge';
import { PreviewMessageSchema, type PreviewMessage } from '../../src/preview/protocol';
import { envelope } from './schemas';
import { flush } from './fixtures';

export async function testSimulatorBridge() {
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-wrap-up') });
  const messages: PreviewMessage[] = [];
  const source = { postMessage(message: PreviewMessage) { messages.push(message); } };
  const bridge = createPreviewBridge({ controller, expectedOrigin: 'http://localhost:3000', expectedSource: source });
  const send = (type: string, payload: unknown, requestId: string) =>
    bridge.handleMessage({ origin: 'http://localhost:3000', source, data: envelope({ type, payload }, requestId) });
  try {
    bridge.ready();
    await controller.sdk.config({ version: '0.16', capabilities: [
      'getUserContext', 'onRunningContextChange', 'onEngagementStatusChange',
    ] });
    await controller.sdk.getUserContext();
    await assert.rejects(controller.sdk.getEngagementContext());
    send('scenario.advance', {}, 'advance-1');
    send('event.emit', { event: 'onRunningContextChange',
      payload: { runningContext: 'inMeeting', timestamp: 2 } }, 'event-1');
    send('snapshot.request', {}, 'snapshot-1');
    await flush();
    for (const message of messages) assert.ok(PreviewMessageSchema.safeParse(message).success, message.type);
    for (const type of ['preview.ready', 'sdk.call', 'sdk.result', 'sdk.error', 'sdk.event', 'scenario.changed']) {
      assert.ok(messages.some((m) => m.type === type), type);
    }
    const snapshot = messages.find((m) => m.type === 'snapshot.result');
    assert.ok(snapshot && snapshot.type === 'snapshot.result');
    assert.equal(snapshot.requestId, 'snapshot-1');
    assert.equal(snapshot.snapshot.runningContext, 'inMeeting');
    assert.equal(snapshot.snapshot.engagements['engagement-a'].status.state, 'inactive');
    assert.ok(messages.some((m) => m.type === 'sdk.event' && m.entry.api === 'onEngagementStatusChange'
      && m.requestId === 'advance-1'));
    const count = messages.length;
    bridge.dispose();
    await controller.sdk.getUserContext();
    await flush();
    assert.equal(messages.length, count, 'bridge disposal unsubscribes without disposing the shared controller');
  } finally { bridge.dispose(); controller.dispose(); }
}
