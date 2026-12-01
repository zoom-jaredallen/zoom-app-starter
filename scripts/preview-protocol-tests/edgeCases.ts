import assert from 'node:assert/strict';
import { PreviewMessageSchema } from '../../src/preview/protocol';
import { fixture, flush } from './fixtures';
import { commands, envelope } from './schemas';

export async function testEdgeCases() {
  const collision = fixture();
  const advance = envelope({ type: 'scenario.advance', payload: {} });
  collision.send(advance);
  collision.send({ ...advance, version: 2 });
  collision.send({ ...advance, payload: { invalid: true } });
  collision.send(advance);
  await flush();
  const replies = collision.messages.filter((m) => m.type === 'command.result');
  assert.equal(replies.length, 4);
  assert.deepEqual(replies[0], replies[3], 'invalid retries cannot overwrite the original acknowledgement');
  assert.equal(collision.state.user.screenName, 'Synthetic Step 1');

  const interleaved = fixture();
  interleaved.send(envelope(commands[5], 'event-1'));
  interleaved.send(envelope({ type: 'event.emit', payload: { event: 'onMyUserContextChange',
    payload: { timestamp: 2, role: 'host', screenName: 'Synthetic Host' } } }, 'event-2'));
  await flush();
  const events = interleaved.messages.filter((m) => m.type === 'sdk.event');
  assert.equal(events.length, 2);
  assert.equal(events[0].requestId, 'event-1', 'interleaved asynchronous events retain their initiating request');
  assert.equal(events[1].requestId, 'event-2');

  const unknown = fixture();
  unknown.send(envelope({ type: 'scenario.select', payload: { scenarioId: 'missing-scenario' } }));
  await flush();
  assert.equal(unknown.state.scenarioId, 'zcc-inbound-voice-active');
  assert.ok(unknown.messages.some((m) => m.type === 'command.result' && !m.ok));

  const invalidSnapshot = fixture();
  invalidSnapshot.state.trace.push({ sequence: 1, scenarioId: 'zcc-inbound-voice-active',
    scenarioVersion: 1, simulatorVersion: 1, sdkConfigVersion: '0.16', sdkPackageVersion: '0.16.41',
    type: 'result', api: 'config', result: () => 'executable' });
  invalidSnapshot.bridge.ready();
  invalidSnapshot.changed();
  await flush();
  assert.equal(invalidSnapshot.messages.length, 0);
  assert.ok(!PreviewMessageSchema.safeParse({ version: 1, type: 'sdk.error', entry: {
    sequence: 1, scenarioId: 'zcc-inbound-voice-active', scenarioVersion: 1, simulatorVersion: 1,
    sdkConfigVersion: '0.16', sdkPackageVersion: '0.16.41', type: 'call', api: 'config', args: {},
  } }).success, 'trace envelope type must match entry type');
}
