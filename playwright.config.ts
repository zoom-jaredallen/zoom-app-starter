import { defineConfig, devices } from '@playwright/test';

import { launcherOrigin } from './scripts/previewLauncher/checkout';

const port = Number(process.env.PORT ?? 3020);
const previewPort = Number(process.env.PREVIEW_TEST_PORT ?? 3022);
const disabledPort = Number(process.env.PREVIEW_DISABLED_TEST_PORT ?? 3023);
const releasePort = Number(process.env.RELEASE_TEST_PORT ?? 3024);
const releaseURL = process.env.RELEASE_TEST_URL;
if (releaseURL) {
  const target = new URL(releaseURL);
  if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
    target.pathname !== '/' || target.search || target.hash) {
    throw new Error('RELEASE_TEST_URL must be an HTTP(S) app origin without credentials, path or query');
  }
}
const url = (value: number) => `http://127.0.0.1:${value}`;
const servers = [
  { name: 'chromium', port, preview: false, mock: true, debug: false },
  { name: 'product-quick', port: previewPort, preview: true, mock: false, debug: true },
  { name: 'preview', port: previewPort, preview: true, mock: false, debug: true },
  { name: 'preview-disabled', port: disabledPort, preview: false, mock: false, debug: true },
  { name: 'release', port: releasePort, preview: false, mock: false, debug: false },
];
const requested = [...new Set(process.argv.flatMap((arg, index, args) =>
  arg.startsWith('--project=') ? [arg.slice('--project='.length)] : arg === '--project' ? [args[index + 1]] : []))];
if (requested.length > 1) {
  throw new Error('Run one browser project per command.');
}
const selectedProject = requested[0] ?? process.env.ZOOM_BROWSER_TEST_PROJECT ?? 'chromium';
if (!servers.some((server) => server.name === selectedProject)) throw new Error(`Unknown browser project: ${selectedProject}`);
process.env.ZOOM_BROWSER_TEST_PROJECT = selectedProject;

const quickOrigin = selectedProject === 'product-quick' && process.env.ZOOM_PREVIEW_URL !== undefined
  ? launcherOrigin(process.env.ZOOM_PREVIEW_URL) : undefined;
const previewUse = { ...devices['Desktop Chrome'], baseURL: url(previewPort), viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: './tests',
  outputDir: `test-results/${selectedProject}`,
  testMatch: /.*\.spec\.ts/,
  globalSetup: './tests/helpers/browserStartup.ts',
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 30_000,
  },
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    navigationTimeout: 60_000,
    actionTimeout: 30_000,
  },
  webServer: servers.filter((server) => server.name === selectedProject && !quickOrigin && !(server.name === 'release' && releaseURL)).map((server) => ({
    command: server.name === 'release'
      ? `npm run build && npm run start -- --hostname 127.0.0.1 --port ${server.port}`
      : `npm run dev -- --hostname 127.0.0.1 --port ${server.port}`,
    url: `${url(server.port)}/api/zoom/config`,
    env: {
      ZOOM_NEXT_DIST_DIR: server.name === 'release' ? '.next-release-test' : `.next-playwright-${server.port}`,
      ZOOM_PREVIEW_MODE: String(server.preview),
      NEXT_PUBLIC_ZOOM_PREVIEW_MODE: 'true',
      NEXT_PUBLIC_ZOOM_MOCK_MODE: String(server.mock),
      NEXT_PUBLIC_DEBUG_ZOOM_APP: String(server.debug),
    },
    reuseExistingServer: false,
    timeout: 120_000,
  })),
  projects: [
    {
      name: 'release',
      testMatch: 'release-ui.spec.ts',
      use: { ...devices['Desktop Chrome'], baseURL: releaseURL ?? url(releasePort) },
    },
    {
      name: 'chromium',
      testMatch: ['render.spec.ts', 'debug-oauth.spec.ts', 'native-lifecycle.spec.ts', 'release-assertion.spec.ts'],
      use: { ...devices['Desktop Chrome'], baseURL: url(port), viewport: { width: 390, height: 720 } },
    },
    {
      name: 'product-quick',
      testMatch: 'product.spec.ts',
      grep: /@product-quick/,
      metadata: { previewMode: true, verifyCheckout: Boolean(quickOrigin) },
      use: { ...previewUse, baseURL: quickOrigin ?? previewUse.baseURL },
    },
    {
      name: 'preview',
      testMatch: ['fixture-fetch.spec.ts', 'pwa-*.spec.ts', 'product.spec.ts', 'product-ui.spec.ts', 'preview.spec.ts', 'preview-security.spec.ts', 'preview-scenarios.spec.ts', 'preview-shell.spec.ts', 'preview-desktop.spec.ts', 'preview-app-panel.spec.ts', 'preview-simulator-overlay.spec.ts', 'preview-zcc-controls.spec.ts', 'preview-diagnostics-drawer.spec.ts', 'preview-desktop-visual.spec.ts', 'preview-overlay-accessibility.spec.ts', 'preview-final-fixes.spec.ts'],
      metadata: { previewMode: true, mockMode: false },
      use: previewUse,
    },
    {
      name: 'preview-disabled',
      testMatch: 'preview-disabled.spec.ts',
      metadata: { previewMode: false, mockMode: false },
      use: { ...devices['Desktop Chrome'], baseURL: url(disabledPort) },
    },
  ].filter((project) => project.name === selectedProject),
});
