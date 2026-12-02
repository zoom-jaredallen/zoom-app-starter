import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { verifyPublicConfig } from '../scripts/tunnel-readiness';

test('waits for a public 200 config with all development flags disabled', async (t) => {
  let requests = 0;
  const server = createServer((request, response) => {
    assert.equal(request.url, '/api/zoom/config');
    requests++;
    response.writeHead(requests === 1 ? 502 : 200);
    response.end(JSON.stringify({ previewMode: false, mockMode: requests === 2, debug: false }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const { port } = server.address() as AddressInfo;
  await verifyPublicConfig('http://127.0.0.1:' + port, AbortSignal.timeout(10_000));
  assert.equal(requests, 3);
});
