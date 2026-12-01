import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { bundleHarness } from './helpers/bundleHarness';

const privateValue = ['synthetic', 'private', 'value'].join('-');

for (const build of ['sample-build-123', '']) {
  test(`health reports ${build || 'unconfigured'} app build without credentials`, async () => {
    const route = await bundleHarness<{ GET(request: NextRequest): Promise<Response> }>(
      'app/api/debug/health/route.ts', {}, {
        process: { env: { NEXT_PUBLIC_APP_BUILD_ID: build, ZOOM_CLIENT_SECRET: privateValue } },
        console: { info() {} },
      });
    const response = await route.GET(new NextRequest('https://example.test/api/debug/health', {
      headers: { 'x-trace-id': 'health-test' },
    }));
    const body = await response.json();
    assert.equal(body.build, build || 'not configured');
    assert.equal(body.traceId, 'health-test');
    assert.equal(response.headers.get('x-trace-id'), 'health-test');
    assert.equal(body.zoom.clientSecretConfigured, true);
    assert.equal(JSON.stringify(body).includes(privateValue), false);
  });
}
