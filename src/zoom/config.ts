import { z } from 'zod';

const OptionalUrl = z.preprocess((value) => (value === '' ? undefined : value), z.string().url().optional());
const OptionalBooleanString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.enum(['true', 'false']).optional(),
);

const ClientEnvSchema = z.object({
  NEXT_PUBLIC_ZOOM_CLIENT_ID: z.string().optional().default(''),
  NEXT_PUBLIC_ZOOM_REDIRECT_URI: OptionalUrl,
  NEXT_PUBLIC_ZOOM_MOCK_MODE: OptionalBooleanString.default('true'),
  NEXT_PUBLIC_DEBUG_ZOOM_APP: OptionalBooleanString.default('false'),
});

export function getClientZoomConfig() {
  const env = ClientEnvSchema.parse({
    NEXT_PUBLIC_ZOOM_CLIENT_ID: process.env.NEXT_PUBLIC_ZOOM_CLIENT_ID,
    NEXT_PUBLIC_ZOOM_REDIRECT_URI: process.env.NEXT_PUBLIC_ZOOM_REDIRECT_URI,
    NEXT_PUBLIC_ZOOM_MOCK_MODE: process.env.NEXT_PUBLIC_ZOOM_MOCK_MODE,
    NEXT_PUBLIC_DEBUG_ZOOM_APP: process.env.NEXT_PUBLIC_DEBUG_ZOOM_APP,
  });

  return {
    clientId: env.NEXT_PUBLIC_ZOOM_CLIENT_ID,
    redirectUri: env.NEXT_PUBLIC_ZOOM_REDIRECT_URI,
    mockMode: env.NEXT_PUBLIC_ZOOM_MOCK_MODE === 'true',
    debug: env.NEXT_PUBLIC_DEBUG_ZOOM_APP === 'true',
    previewMode: false,
  };
}

export type ClientZoomConfig = ReturnType<typeof getClientZoomConfig>;

export async function loadClientZoomConfig(fetchImpl: typeof fetch = fetch): Promise<ClientZoomConfig> {
  const fallback = getClientZoomConfig();

  try {
    const response = await fetchImpl('/api/zoom/config', {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    });
    if (!response.ok) {
      return fallback;
    }

    const payload = await response.json();
    if (!payload || typeof payload !== 'object') {
      return fallback;
    }
    const record = payload as Record<string, unknown>;
    const previewMode = record.previewMode === true;

    return {
      clientId: typeof record.clientId === 'string' ? record.clientId : fallback.clientId,
      redirectUri: typeof record.redirectUri === 'string' ? record.redirectUri : fallback.redirectUri,
      mockMode: !previewMode && (typeof record.mockMode === 'boolean' ? record.mockMode : fallback.mockMode),
      debug: typeof record.debug === 'boolean' ? record.debug : fallback.debug,
      previewMode,
    };
  } catch {
    return fallback;
  }
}
