import type { OnAuthorizedEvent } from '@zoom/appssdk';
import { consumeStoredPkce } from './pkce';

export async function exchangeAuthorizedCode(event: OnAuthorizedEvent): Promise<'idle' | 'connected' | 'error'> {
  if (!event.result) {
    return 'idle';
  }
  const stored = consumeStoredPkce(event.state);
  if (!stored) {
    return 'idle';
  }

  const response = await fetch('/api/zoom/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      code: event.code,
      redirectUri: event.redirectUri,
      codeVerifier: stored.verifier,
    }),
  });

  return response.ok ? 'connected' : 'error';
}
