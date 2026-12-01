import { z } from 'zod';
import { getServerZoomConfig } from './serverConfig';

const TokenResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.string().optional(),
  expires_in: z.number().optional(),
  scope: z.string().optional(),
});

export type ZoomTokenExchangeInput = {
  code: string;
  redirectUri: string;
  codeVerifier: string;
};

export async function exchangeZoomAuthorizationCode(input: ZoomTokenExchangeInput) {
  const config = getServerZoomConfig();
  if (!config.clientId || !config.clientSecret) {
    throw new Error('Zoom OAuth credentials are not configured.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: input.code,
    redirect_uri: input.redirectUri || config.redirectUri || '',
    code_verifier: input.codeVerifier,
  });

  const response = await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Zoom token exchange failed with status ${response.status}.`);
  }

  return TokenResponseSchema.parse(payload);
}

export async function getZoomMe(accessToken: string) {
  const config = getServerZoomConfig();
  const response = await fetch(`${config.apiBaseUrl}/users/me`, {
    headers: {
      authorization: `Bearer ${accessToken}`,
      accept: 'application/json',
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`Zoom users/me failed with status ${response.status}.`);
  }

  const parsed = z
    .object({
      id: z.string().optional(),
      email: z.string().email().optional(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      display_name: z.string().optional(),
    })
    .passthrough()
    .parse(payload);

  return {
    id: parsed.id,
    email: parsed.email,
    firstName: parsed.first_name,
    lastName: parsed.last_name,
    displayName: parsed.display_name,
  };
}
