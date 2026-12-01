import { NextRequest, NextResponse } from 'next/server';
import { getRequestTraceId, logError, logInfo } from '@/src/debug/trace';
import { getZoomMe } from '@/src/zoom/serverAuth';
import { ZOOM_OAUTH_ENABLED } from '@/src/zoom/contractRuntime';

export async function GET(request: NextRequest) {
  const traceId = getRequestTraceId(request.headers);
  if (!ZOOM_OAUTH_ENABLED) return NextResponse.json({ error: 'Zoom REST OAuth is disabled.', traceId },
    { status: 404, headers: { 'x-trace-id': traceId } });
  const accessToken = request.cookies.get('zoom_access_token')?.value;
  if (!accessToken) {
    const response = NextResponse.json({ error: 'Zoom API is not connected.', traceId }, { status: 401 });
    response.headers.set('x-trace-id', traceId);
    return response;
  }

  try {
    const profile = await getZoomMe(accessToken);
    logInfo(traceId, 'zoom.profile.loaded', { profile });
    const response = NextResponse.json({ ...profile, traceId });
    response.headers.set('x-trace-id', traceId);
    return response;
  } catch (error) {
    logError(traceId, 'zoom.profile.failed', error);
    const response = NextResponse.json({ error: 'Zoom profile request failed.', traceId }, { status: 502 });
    response.headers.set('x-trace-id', traceId);
    return response;
  }
}
