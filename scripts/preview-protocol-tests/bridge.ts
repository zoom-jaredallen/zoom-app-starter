import assert from 'node:assert/strict';
import { PreviewMessageSchema } from '../../src/preview/protocol';
import { commands, envelope } from './schemas';
import { fixture, flush } from './fixtures';

export async function testBridge() {
  const ready = fixture();
  ready.bridge.ready();
  assert.equal(ready.messages.length, 0, 'ready must emit asynchronously');
  await flush();
  assert.equal(ready.messages[0].type, 'preview.ready');
  assert.ok('snapshot' in ready.messages[0]);

  for (const [index, command] of commands.entries()) {
    const f = fixture();
    f.send(envelope(command, `command-${index}`));
    await flush();
    const reply = f.messages.find((message) => message.type === 'command.result');
    assert.ok(reply && reply.type === 'command.result' && reply.ok, command.type);
    assert.equal(reply.requestId, `command-${index}`);
    if (command.type === 'snapshot.request') {
      assert.ok(f.messages.some((m) => m.type === 'snapshot.result' && m.requestId === `command-${index}`));
    }
    for (const message of f.messages) assert.ok(PreviewMessageSchema.safeParse(message).success);
    f.bridge.dispose();
  }

  const untrusted = fixture();
  const advance = envelope({ type: 'scenario.advance', payload: {} });
  untrusted.send(advance, 'https://evil.invalid');
  untrusted.send(advance, undefined, {});
  untrusted.send(advance, undefined, null);
  untrusted.send({ ...advance, requestId: 'bad id' });
  await flush();
  assert.equal(untrusted.messages.length, 0);
  assert.equal(untrusted.state.user.screenName, 'Synthetic Agent');
  untrusted.send({ ...advance, version: 2 });
  await flush();
  assert.ok(untrusted.messages.some((m) => m.type === 'command.result' && !m.ok
    && m.error.code === 'UNSUPPORTED_VERSION'));
  untrusted.send({ ...advance, requestId: 'invalid-1', payload: { url: 'https://evil.invalid' } });
  await flush();
  assert.ok(untrusted.messages.some((m) => m.type === 'command.result' && !m.ok
    && m.requestId === 'invalid-1' && m.error.code === 'INVALID_PAYLOAD'));
  assert.equal(untrusted.state.user.screenName, 'Synthetic Agent');

  const replay = fixture();
  replay.send(advance);
  replay.send(advance);
  replay.send(envelope({ type: 'theme.set', payload: { theme: 'dark' } }));
  await flush();
  assert.equal(replay.state.user.screenName, 'Synthetic Step 1');
  assert.equal(replay.state.theme, 'system');
  const replies = replay.messages.filter((m) => m.type === 'command.result');
  assert.equal(replies.length, 3);
  assert.deepEqual(replies[0], replies[1]);
  assert.deepEqual(replies[0], replies[2]);

  const external = fixture();
  external.controller.setTheme('light');
  await flush();
  const change = external.messages.find((m) => m.type === 'scenario.changed');
  assert.ok(change && change.type === 'scenario.changed');
  assert.equal(change.snapshot.theme, 'light');
  assert.equal(change.requestId, undefined);
  external.send(envelope(commands[5], 'event-1'));
  await flush();
  assert.ok(external.messages.some((m) => m.type === 'sdk.event' && m.requestId === 'event-1'));
  external.changed();
  await flush();
  assert.equal(external.messages.filter((m) => m.type === 'sdk.event').length, 1);

  const failure = fixture();
  failure.failCommand();
  failure.send(advance);
  await flush();
  assert.ok(failure.messages.some((m) => m.type === 'command.result' && !m.ok
    && m.error.code === 'COMMAND_FAILED'));
  assert.ok(!JSON.stringify(failure.messages).includes('private-error-detail'));
  const disposed = fixture();
  disposed.bridge.ready();
  disposed.send(advance);
  disposed.bridge.dispose();
  disposed.controller.setTheme('dark');
  disposed.bridge.ready();
  disposed.send(advance);
  await flush();
  assert.equal(disposed.messages.length, 0);
  assert.equal(disposed.state.user.screenName, 'Synthetic Step 1');
  const unavailable = fixture();
  unavailable.failPost();
  unavailable.bridge.ready();
  unavailable.send(advance);
  await flush();

  const bounded = fixture();
  bounded.send(advance);
  for (let i = 0; i < 300; i++) bounded.send(envelope({ type: 'snapshot.request', payload: {} }, `later-${i}`));
  bounded.send(advance);
  await flush();
  assert.equal(bounded.state.user.screenName, 'Synthetic Step 2', 'old request IDs expire from bounded retention');
}
