import assert from 'node:assert/strict';
import { PreviewCommandSchema, PreviewMessageSchema } from '../../src/preview/protocol';

export const commands = [
  { type: 'preview.initialize', payload: {} },
  { type: 'preview.initialize', payload: { scenarioId: 'zcc-wrap-up', view: 'collapsed', theme: 'dark' } },
  { type: 'scenario.select', payload: { scenarioId: 'zcc-wrap-up' } },
  { type: 'scenario.reset', payload: {} },
  { type: 'scenario.advance', payload: {} },
  { type: 'event.emit', payload: { event: 'onRunningContextChange', payload: {
    runningContext: 'inContactCenter', timestamp: 1,
  } } },
  { type: 'viewport.set', payload: { view: 'collapsed' } },
  { type: 'theme.set', payload: { theme: 'dark' } },
  { type: 'trace.clear', payload: {} },
  { type: 'snapshot.request', payload: {} },
];

export function envelope(command: { type: string; payload: unknown }, requestId = 'req-1') {
  return { version: 1, requestId, ...command };
}

export function testSchemas() {
  const payload = { event: 'onEngagementVariableValueChange',
    payload: { timestamp: 1, variables: [{ id: 'synthetic-tier', value: 'gold' }] } };
  const event = envelope({ type: 'event.emit', payload });
  assert.ok(PreviewCommandSchema.safeParse({ ...event, expectedEngagementId: 'engagement-a' }).success);
  assert.ok(PreviewCommandSchema.safeParse({ ...event, expectedEngagementId: 'x'.repeat(128) }).success);
  for (const expectedEngagementId of ['', 'x'.repeat(129), null, 1]) {
    assert.ok(!PreviewCommandSchema.safeParse({ ...event, expectedEngagementId }).success);
  }
  assert.ok(!PreviewCommandSchema.safeParse({ ...envelope(commands[0]), expectedEngagementId: 'engagement-a' }).success);
  assert.ok(!PreviewCommandSchema.safeParse({ ...event,
    payload: { ...payload, expectedEngagementId: 'engagement-a' } }).success);
  assert.ok(!PreviewCommandSchema.safeParse({ ...event, payload: { ...payload,
    payload: { ...payload.payload, expectedEngagementId: 'engagement-a' } } }).success);
  for (const command of commands) {
    assert.ok(PreviewCommandSchema.safeParse(envelope(command)).success, command.type);
    assert.ok(!PreviewCommandSchema.safeParse({ ...envelope(command), url: 'https://evil.invalid' }).success);
    assert.ok(!PreviewCommandSchema.safeParse({ ...envelope(command), version: 2 }).success);
  }
  for (const event of [
    { event: 'onAuthorized', payload: { timestamp: 1, code: 'synthetic-preview-code-1',
      redirectUri: 'https://preview.example.invalid/oauth', result: true } },
    { event: 'onMyUserContextChange', payload: { timestamp: 1, screenName: 'Synthetic Agent', role: 'host' } },
    { event: 'onEngagementContextChange', payload: { timestamp: 1,
      engagementContext: { engagementId: 'engagement-a', startTime: 0 } } },
    { event: 'onEngagementStatusChange', payload: { timestamp: 1,
      engagementStatus: { engagementId: 'engagement-a', state: 'wrap-up', source: '' } } },
    { event: 'onEngagementVariableValueChange', payload: { timestamp: 1,
      variables: [{ id: 'synthetic-tier', value: 'gold' }] } },
  ]) assert.ok(PreviewCommandSchema.safeParse(envelope({ type: 'event.emit', payload: event })).success, event.event);
  const circular: { self?: unknown } = {};
  circular.self = circular;
  assert.ok(!PreviewCommandSchema.safeParse(envelope({ type: 'event.emit', payload: circular })).success);
  let nested: unknown = 'value';
  for (let i = 0; i < 100; i++) nested = [nested];
  assert.ok(!PreviewCommandSchema.safeParse(envelope({ type: 'event.emit', payload: {
    event: 'onEngagementVariableValueChange', payload: { timestamp: 1, variables: [{ id: 'tier', value: nested }] },
  } })).success, 'deeply nested input must be rejected before recursive schema parsing');
  for (const requestId of ['', 'x'.repeat(129), '__proto__', 'toString', 'bad id', '<script>', 'a/b']) {
    assert.ok(!PreviewCommandSchema.safeParse(envelope(commands[0], requestId)).success, requestId);
  }
  assert.ok(!PreviewCommandSchema.safeParse(envelope({ type: 'eval', payload: { code: 'alert(1)' } })).success);
  for (const command of [
    { type: 'scenario.select', payload: { scenarioId: 'https://evil.invalid' } },
    { type: 'viewport.set', payload: { view: 'huge' } },
    { type: 'theme.set', payload: { theme: 'purple' } },
    { type: 'scenario.reset', payload: { html: '<script>' } },
    { type: 'event.emit', payload: { event: 'madeUp', payload: {} } },
    { type: 'event.emit', payload: { event: 'onRunningContextChange', payload: { runningContext: 'bad' } } },
    { type: 'event.emit', payload: { event: 'onAuthorized', payload: { timestamp: 1,
      code: 'real-code', result: true, redirectUri: 'https://evil.invalid' } } },
  ]) assert.ok(!PreviewCommandSchema.safeParse(envelope(command)).success, command.type);
  const oversized = envelope({ type: 'event.emit', payload: { event: 'onMyUserContextChange',
    payload: { timestamp: 1, role: 'host', screenName: 'x'.repeat(17_000) } } });
  assert.ok(!PreviewCommandSchema.safeParse(oversized).success);
  assert.ok(PreviewMessageSchema.safeParse({ version: 1, type: 'command.result', requestId: 'req-1',
    ok: false, error: { code: 'INVALID_PAYLOAD', message: 'Invalid preview command' } }).success);
  assert.ok(!PreviewMessageSchema.safeParse({ version: 1, type: 'command.result', requestId: 'req-1',
    ok: true, error: { code: 'INVALID_PAYLOAD', message: 'Invalid preview command' } }).success);
}
