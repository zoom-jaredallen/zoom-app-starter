import assert from 'node:assert/strict';
import { getClientZoomConfig, loadClientZoomConfig } from '../src/zoom/config';
import { getPublicZoomConfig, getServerPreviewConfig } from '../src/zoom/publicConfig';

export async function testPreviewConfig() {
  for (const value of [undefined, '', 'false', 'TRUE', '1', ' true ', 'invalid', 'true']) {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'test', ZOOM_PREVIEW_MODE: value, NEXT_PUBLIC_ZOOM_PREVIEW_MODE: 'true' };
    const expected = value === 'true';
    assert.deepEqual(getServerPreviewConfig(env), { enabled: expected }, `server flag: ${value}`);
    assert.equal(getPublicZoomConfig(env).previewMode, expected);
  }

  for (const mockMode of [undefined, '', 'true', 'false']) {
    const config = getPublicZoomConfig({ NODE_ENV: 'test', ZOOM_PREVIEW_MODE: 'true', NEXT_PUBLIC_ZOOM_MOCK_MODE: mockMode });
    assert.equal(config.previewMode, true);
    assert.equal(config.mockMode, false, 'preview must take precedence over the legacy mock mode');
  }
  assert.equal(getPublicZoomConfig({ NODE_ENV: 'test' }).mockMode, true, 'ordinary mock defaults remain compatible');

  const saved = process.env.NEXT_PUBLIC_ZOOM_PREVIEW_MODE;
  process.env.NEXT_PUBLIC_ZOOM_PREVIEW_MODE = 'true';
  try {
    assert.equal(getClientZoomConfig().previewMode, false, 'public env cannot authorize client preview');
    for (const payload of [{ previewMode: true, mockMode: true }, { previewMode: false }, {}, { previewMode: 'true' }]) {
      const config = await loadClientZoomConfig(async () => Response.json(payload));
      assert.equal(config.previewMode, payload.previewMode === true);
      if (config.previewMode) assert.equal(config.mockMode, false);
    }
    for (const fetchImpl of [
      async () => new Response(null, { status: 500 }),
      async () => Response.json(null),
      async () => { throw new Error('offline'); },
    ]) {
      assert.equal((await loadClientZoomConfig(fetchImpl)).previewMode, false);
    }
  } finally {
    if (saved === undefined) delete process.env.NEXT_PUBLIC_ZOOM_PREVIEW_MODE;
    else process.env.NEXT_PUBLIC_ZOOM_PREVIEW_MODE = saved;
  }
}
