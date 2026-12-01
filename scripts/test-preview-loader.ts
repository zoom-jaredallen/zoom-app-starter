import assert from 'node:assert/strict';
import { loadZoomSdk } from '../src/zoom/sdkLoader';
import { getPreviewApiState, getPreviewAuthorizationState } from '../src/zoom/previewApi';

async function main() {
  const injected = { config: async () => ({ runningContext: 'inContactCenter' }) };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { zoomSdk: injected, location: { search: '?zoomPreview=1&scenario=zcc-wrap-up' } },
  });
  const normal = await loadZoomSdk({ previewMode: false });
  assert.equal(normal.zoomSdk, injected, 'query must not bypass server authorization');
  const preview = await loadZoomSdk({ previewMode: true, scenarioId: 'zcc-inbound-voice-active' });
  assert.notEqual(preview.zoomSdk, injected, 'authorized preview must isolate native injection');
  assert.equal(preview.previewController?.snapshot().scenarioId, 'zcc-inbound-voice-active');
  assert.equal(getPreviewApiState(preview.previewController!).apiStatus, 'connected');
  assert.equal(getPreviewAuthorizationState({ result: false, code: '', timestamp: 2,
    redirectUri: 'https://preview.example.invalid/oauth' }, preview.previewController!).apiStatus, 'unauthorized');
  preview.previewController!.selectScenario('zcc-unauthorized');
  assert.equal(getPreviewApiState(preview.previewController!).apiStatus, 'unauthorized');
  preview.previewController!.emit('onAuthorized', { result: false, code: 'synthetic-preview-code-failed', timestamp: 0,
    redirectUri: 'https://preview.example.invalid/oauth' });
  assert.equal(getPreviewApiState(preview.previewController!).apiStatus, 'unauthorized');
  preview.previewController!.emit('onAuthorized', { result: true, code: 'synthetic-preview-code-success', timestamp: 1,
    redirectUri: 'https://preview.example.invalid/oauth' });
  assert.equal(getPreviewApiState(preview.previewController!).apiStatus, 'connected');
  preview.previewController?.dispose();
  delete (globalThis as { window?: unknown }).window;
  console.log('Preview loader contracts passed.');
}

void main();
