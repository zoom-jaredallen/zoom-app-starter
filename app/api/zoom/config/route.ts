import { NextRequest, NextResponse } from 'next/server';
import { getRequestTraceId } from '@/src/debug/trace';
import { getPublicZoomConfig } from '@/src/zoom/publicConfig';

export async function GET(request: NextRequest) {
  const traceId = getRequestTraceId(request.headers);
  const response = NextResponse.json({ ...getPublicZoomConfig(), traceId });
  response.headers.set('x-trace-id', traceId);
  response.headers.set('cache-control', 'no-store');
  return response;
}
