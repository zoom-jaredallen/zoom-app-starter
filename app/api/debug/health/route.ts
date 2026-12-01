import { NextRequest, NextResponse } from 'next/server';
import { ZOOM_APP_BUILD_ID } from '@/src/zoom/templateInfo';
import { getRequestTraceId, logInfo } from '@/src/debug/trace';

export async function GET(request: NextRequest) {
  const traceId = getRequestTraceId(request.headers);
  const payload = {
    ok: true,
    traceId,
    service: 'nextjs-zoom-surface-app',
    build: ZOOM_APP_BUILD_ID,
    zoom: {
      clientIdConfigured: Boolean(process.env.ZOOM_CLIENT_ID || process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID),
      clientSecretConfigured: Boolean(process.env.ZOOM_CLIENT_SECRET),
      redirectUriConfigured: Boolean(process.env.ZOOM_REDIRECT_URI || process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI),
      mockMode: process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE !== 'false',
    },
    runtime: {
      nodeEnv: process.env.NODE_ENV ?? 'development',
      timestamp: new Date().toISOString(),
    },
  };

  logInfo(traceId, 'debug.health', payload);
  const response = NextResponse.json(payload);
  response.headers.set('x-trace-id', traceId);
  return response;
}
