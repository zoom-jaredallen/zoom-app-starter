const CODE_VERIFIER_KEY = 'zoom_surface_code_verifier';
const OAUTH_STATE_KEY = 'zoom_surface_oauth_state';

export async function createPkceChallenge(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64Url(crypto.getRandomValues(new Uint8Array(16)));
  sessionStorage.setItem(CODE_VERIFIER_KEY, verifier);
  sessionStorage.setItem(OAUTH_STATE_KEY, state);
  return { verifier, challenge: verifier, state };
}

export function consumeStoredPkce(state: string | undefined): { verifier: string; state: string } | null {
  const verifier = sessionStorage.getItem(CODE_VERIFIER_KEY);
  const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
  if (!verifier || !expectedState || state !== expectedState) {
    return null;
  }
  sessionStorage.removeItem(CODE_VERIFIER_KEY);
  sessionStorage.removeItem(OAUTH_STATE_KEY);
  return { verifier, state: expectedState };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
