import { z } from 'zod';
import { getServerPreviewConfig } from './serverConfig';

export { getServerPreviewConfig } from './serverConfig';

const OptionalUrl = z.preprocess((value) => (value === '' ? undefined : value), z.string().url().optional());
const OptionalBooleanString = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.enum(['true', 'false']).optional(),
);

const PublicZoomConfigEnvSchema = z.object({
  NEXT_PUBLIC_ZOOM_CLIENT_ID: z.string().optional().default(''),
  ZOOM_CLIENT_ID: z.string().optional().default(''),
  NEXT_PUBLIC_ZOOM_REDIRECT_URI: OptionalUrl,
  ZOOM_REDIRECT_URI: OptionalUrl,
  NEXT_PUBLIC_ZOOM_MOCK_MODE: OptionalBooleanString.default('true'),
  NEXT_PUBLIC_DEBUG_ZOOM_APP: OptionalBooleanString.default('false'),
});

export type PublicZoomConfig = {
  clientId: string;
  redirectUri?: string;
  mockMode: boolean;
  debug: boolean;
  previewMode: boolean;
};

export function getPublicZoomConfig(env: NodeJS.ProcessEnv = process.env): PublicZoomConfig {
  const previewMode = getServerPreviewConfig(env).enabled;
  const parsed = PublicZoomConfigEnvSchema.parse({
    NEXT_PUBLIC_ZOOM_CLIENT_ID: env.NEXT_PUBLIC_ZOOM_CLIENT_ID,
    ZOOM_CLIENT_ID: env.ZOOM_CLIENT_ID,
    NEXT_PUBLIC_ZOOM_REDIRECT_URI: env.NEXT_PUBLIC_ZOOM_REDIRECT_URI,
    ZOOM_REDIRECT_URI: env.ZOOM_REDIRECT_URI,
    NEXT_PUBLIC_ZOOM_MOCK_MODE: env.NEXT_PUBLIC_ZOOM_MOCK_MODE,
    NEXT_PUBLIC_DEBUG_ZOOM_APP: env.NEXT_PUBLIC_DEBUG_ZOOM_APP,
  });

  return {
    clientId: parsed.NEXT_PUBLIC_ZOOM_CLIENT_ID || parsed.ZOOM_CLIENT_ID,
    redirectUri: parsed.NEXT_PUBLIC_ZOOM_REDIRECT_URI ?? parsed.ZOOM_REDIRECT_URI,
    mockMode: !previewMode && parsed.NEXT_PUBLIC_ZOOM_MOCK_MODE !== 'false',
    debug: parsed.NEXT_PUBLIC_DEBUG_ZOOM_APP === 'true',
    previewMode,
  };
}
