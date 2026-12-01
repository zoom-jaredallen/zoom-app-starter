import assert from 'node:assert/strict';
import { getEngagementId } from '../src/zoom/useEngagementContext';
import { normalizeEngagementVariables } from '../src/zoom/useEngagementVariables';
import { getRunningContextValue } from '../src/zoom/useRunningContext';
import { buildZoomDiagnostics } from '../src/zoom/useZoomDiagnostics';
import { getZoomOAuthLabel } from '../src/zoom/useZoomOAuth';
import { createZoomApiClient } from '../src/zoom/zoomApiClient';
import { createTraceLogger } from '../src/debug/logger';

const zoomState = {
  status: 'ready',
  sdkConfigStatus: 'ready',
  surface: 'Contact Center',
  apiStatus: 'connected',
  config: { auth: { status: 'authorized' }, clientVersion: '7.1.5', unsupportedApis: [] },
  runningContext: { runningContext: 'inContactCenter' },
  engagement: { engagementContext: { engagementId: 'eng-123' } },
  engagementVariables: { variables: [{ name: 'Customer tier', value: 'gold' }] },
} as const;

assert.equal(getRunningContextValue(zoomState), 'inContactCenter');
assert.equal(getEngagementId(zoomState), 'eng-123');
assert.deepEqual(normalizeEngagementVariables(zoomState.engagementVariables), [{ name: 'Customer tier', value: 'gold' }]);
assert.equal(getZoomOAuthLabel(zoomState), 'connected');

const diagnostics = buildZoomDiagnostics(zoomState, { mode: 'dark', source: 'browser' });
assert.equal(diagnostics.runningContext, 'inContactCenter');
assert.equal(diagnostics.surface, 'Contact Center');
assert.equal(diagnostics.zoomAuth, 'authorized');
assert.equal(diagnostics.theme, 'dark (browser)');
assert.equal(diagnostics.sdkView, 'unreported');
assert.equal(diagnostics.viewport, 'not measured');
assert.equal(diagnostics.layout, 'blank canvas');
assert.equal(diagnostics.zoomTheme, 'not exposed by SDK');
const resized = buildZoomDiagnostics({ ...zoomState, expanded: false, viewSource: 'sdk',
  viewport: { width: 540, height: 500 } }, { mode: 'light', source: 'user' }, 'scientific');
assert.equal(resized.sdkView, 'collapsed (sdk)');
assert.equal(resized.viewport, '540 × 500 CSS px');
assert.equal(resized.layout, 'scientific'); // Wide product layout remains independent of stale SDK state.
assert.equal(resized.viewFallback, 'not used');
const fallback = buildZoomDiagnostics({ expanded: true, viewSource: 'viewport' }, { mode: 'light', source: 'browser' });
assert.equal(fallback.sdkView, 'unreported');
assert.equal(fallback.viewFallback, 'expanded (viewport)');

main()
  .then(() => console.log('ZCC app kit tests passed.'))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });

async function main() {
  const calls: string[] = [];
  const client = createZoomApiClient({
    accessToken: 'test-token',
    fetcher: async (url, init) => {
      calls.push(`${init?.method ?? 'GET'} ${url.toString()} ${init?.headers instanceof Headers ? init.headers.get('authorization') : ''}`);
      return Response.json({ ok: true });
    },
  });
  assert.deepEqual(await client.get('/users/me'), { ok: true });
  assert.equal(calls[0], 'GET https://api.zoom.us/v2/users/me Bearer test-token');

  const entries: unknown[] = [];
  const logger = createTraceLogger({ traceId: 'trace-1', sink: (entry) => entries.push(entry) });
  logger.info('zcc.ready', { engagementId: 'eng-123' });
  assert.deepEqual(entries, [{ level: 'info', traceId: 'trace-1', event: 'zcc.ready', engagementId: 'eng-123' }]);
}
