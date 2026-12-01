import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PreviewControls } from '../src/preview/PreviewControls';

test('running context shows unavailable before acknowledgement and labels the independent draft', () => {
  const markup = renderToStaticMarkup(createElement(PreviewControls, {
    settings: { scenarioId: 'zcc-inbound-voice-active', view: 'expanded', theme: 'system' },
    context: { snapshot: null, connected: false, busy: false }, lastAction: undefined,
    request: async () => ({ ok: false, reason: 'unavailable', message: 'Disconnected' } as const), reload() {},
  }));
  assert.match(markup, /Current running context/);
  assert.match(markup, />Unavailable<\/output>/);
  assert.match(markup, /Draft running context/);
});
