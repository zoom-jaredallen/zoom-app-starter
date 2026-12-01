import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getRequestTraceId, logError, logInfo } from '@/src/debug/trace';
import { exchangeZoomAuthorizationCode } from '@/src/zoom/serverAuth';
import { ZOOM_OAUTH_ENABLED } from '@/src/zoom/contractRuntime';

const RequestSchema = z.object({
  code: z.string().min(1),
  redirectUri: z.string().url(),
  codeVerifier: z.string().min(32),
});

export async function POST(request: NextRequest) {
  const traceId = getRequestTraceId(request.headers);
  if (!ZOOM_OAUTH_ENABLED) return NextResponse.json({ error: 'Zoom REST OAuth is disabled.', traceId },
    { status: 404, headers: { 'x-trace-id': traceId } });
  const body = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    const response = NextResponse.json({ error: 'Invalid Zoom OAuth token request.', traceId }, { status: 400 });
    response.headers.set('x-trace-id', traceId);
    return response;
  }

  try {
    const token = await exchangeZoomAuthorizationCode(body.data);
    logInfo(traceId, 'zoom.oauth.connected', {
      expiresIn: token.expires_in,
      scope: token.scope,
    });
    const response = NextResponse.json({
      ok: true,
      traceId,
      tokenType: token.token_type,
      expiresIn: token.expires_in,
      scope: token.scope,
    });

    response.cookies.set('zoom_access_token', token.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      path: '/',
      maxAge: Math.max(60, (token.expires_in ?? 3600) - 60),
    });

    response.headers.set('x-trace-id', traceId);
    return response;
  } catch (error) {
    logError(traceId, 'zoom.oauth.exchange_failed', error);
    const response = NextResponse.json({ error: 'Zoom OAuth exchange failed.', traceId }, { status: 502 });
    response.headers.set('x-trace-id', traceId);
    return response;
  }
}
