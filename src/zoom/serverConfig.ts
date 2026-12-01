import { z } from 'zod';

const OptionalUrl = z.preprocess((value) => (value === '' ? undefined : value), z.string().url().optional());
const ServerEnvSchema = z.object({
  ZOOM_CLIENT_ID: z.string().optional().default(''),
  ZOOM_CLIENT_SECRET: z.string().optional().default(''),
  ZOOM_REDIRECT_URI: OptionalUrl,
  ZOOM_API_BASE_URL: OptionalUrl.default('https://api.zoom.us/v2'),
});
const ServerPreviewEnvSchema = z.object({
  ZOOM_PREVIEW_MODE: z.string().optional().transform((value) => value === 'true'),
});

// Imported only by server routes/modules; client config never imports this module.
export function getServerPreviewConfig(env: NodeJS.ProcessEnv = process.env): { enabled: boolean } {
  const parsed = ServerPreviewEnvSchema.parse({ ZOOM_PREVIEW_MODE: env.ZOOM_PREVIEW_MODE });
  return { enabled: parsed.ZOOM_PREVIEW_MODE };
}

export function getServerZoomConfig() {
  const env = ServerEnvSchema.parse({
    ZOOM_CLIENT_ID: process.env.ZOOM_CLIENT_ID,
    ZOOM_CLIENT_SECRET: process.env.ZOOM_CLIENT_SECRET,
    ZOOM_REDIRECT_URI: process.env.ZOOM_REDIRECT_URI,
    ZOOM_API_BASE_URL: process.env.ZOOM_API_BASE_URL,
  });

  return {
    clientId: env.ZOOM_CLIENT_ID,
    clientSecret: env.ZOOM_CLIENT_SECRET,
    redirectUri: env.ZOOM_REDIRECT_URI,
    apiBaseUrl: env.ZOOM_API_BASE_URL,
  };
}
