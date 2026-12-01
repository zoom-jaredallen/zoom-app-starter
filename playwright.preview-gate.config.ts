import { defineConfig, devices } from '@playwright/test';

const enabled = process.env.ZOOM_PREVIEW_GATE_TEST === 'enabled';
const port = Number(process.env.ZOOM_PREVIEW_GATE_PORT ?? 3021);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  testMatch: 'preview-disabled.spec.ts',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: `npm run dev -- --hostname 127.0.0.1 --port ${port}`,
    url: `${baseURL}/api/zoom/config`,
    env: {
      ZOOM_PREVIEW_MODE: enabled ? 'true' : '',
      NEXT_PUBLIC_ZOOM_PREVIEW_MODE: 'true',
      NEXT_PUBLIC_ZOOM_MOCK_MODE: 'true',
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
