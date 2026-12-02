import { NextRequest, NextResponse } from 'next/server';
import { getRequestTraceId } from '@/src/debug/trace';
import { ZOOM_OAUTH_ENABLED } from '@/src/zoom/contractRuntime';

export async function GET(request: NextRequest) {
  const traceId = getRequestTraceId(request.headers);
  if (!ZOOM_OAUTH_ENABLED) {
    const response = new NextResponse(null, { status: 303, headers: { location: '/zoom/install' } });
    response.headers.set('cache-control', 'no-store');
    response.headers.set('referrer-policy', 'no-referrer');
    response.headers.set('x-trace-id', traceId);
    return response;
  }
  return new NextResponse('Zoom OAuth callback received. Return to the Zoom App surface.', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
