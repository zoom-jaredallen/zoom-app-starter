import { ZOOM_SURFACE_TEMPLATE_VERSION } from '../src/zoom/templateInfo';
import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __zoomAuthorizeCalls?: number;
  }
}

test('renders a blank Zoom surface shell by default', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.headers()['strict-transport-security']).toBeTruthy();
  expect(response?.headers()['x-content-type-options']).toBe('nosniff');
  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
  expect(response?.headers()['referrer-policy']).toBe('no-referrer');

  await expect(page.getByTestId('zoom-surface-root')).toBeVisible();
  await expect(page.getByRole('heading')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open debug panel' })).toHaveCount(0);
});

test('exposes sanitized debug health with trace id propagation', async ({ request }) => {
  const response = await request.get('/api/debug/health', {
    headers: {
      'x-trace-id': 'trace-render-test',
    },
  });
  const payload = await response.json();

  expect(response.headers()['x-trace-id']).toBe('trace-render-test');
  expect(payload).toMatchObject({
    ok: true,
    traceId: 'trace-render-test',
    zoom: {
      clientSecretConfigured: expect.any(Boolean),
    },
  });
  expect(JSON.stringify(payload)).not.toContain('ZOOM_CLIENT_SECRET');
  expect(JSON.stringify(payload)).not.toContain(process.env.ZOOM_CLIENT_SECRET ?? 'no-secret-configured');
});

test('exposes runtime public Zoom config without secrets', async ({ request }) => {
  const response = await request.get('/api/zoom/config', {
    headers: {
      'x-trace-id': 'trace-config-test',
    },
  });
  const payload = await response.json();

  expect(response.headers()['x-trace-id']).toBe('trace-config-test');
  expect(payload).toMatchObject({
    traceId: 'trace-config-test',
    mockMode: expect.any(Boolean),
    debug: expect.any(Boolean),
  });
  expect(payload).toHaveProperty('clientId');
  expect(JSON.stringify(payload)).not.toContain('clientSecret');
  expect(JSON.stringify(payload)).not.toContain('ZOOM_CLIENT_SECRET');
  expect(JSON.stringify(payload)).not.toContain(process.env.ZOOM_CLIENT_SECRET ?? 'no-secret-configured');
});

test('adapts blank surface tokens to the browser dark preference', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const response = await page.goto('/');

  expect(response?.headers()['content-security-policy']).toContain("default-src 'self'");
  await expect(page.getByTestId('zoom-surface-root')).toBeVisible();

  const styles = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return {
      colorScheme: body.colorScheme,
      backgroundColor: body.backgroundColor,
      textColor: body.color,
    };
  });

  expect(styles.colorScheme).toContain('dark');
  expect(styles.backgroundColor).not.toBe('rgb(255, 255, 255)');
  expect(styles.textColor).not.toBe('rgb(34, 35, 37)');
});

test('shows SDK diagnostics from the debug icon when enabled', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route('/api/zoom/config', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        clientId: 'client-render-test',
        redirectUri: 'https://prototype.example.com/api/zoom/oauth/callback',
        mockMode: false,
        debug: true,
      }),
    });
  });
  await page.addInitScript(() => {
    const handlers: Record<string, (event: unknown) => void> = {};
    window.sessionStorage.clear();
    Object.assign(window, {
      __zoomAuthorizeCalls: 0,
      zoomSdk: {
        config: async () => ({
          runningContext: 'inContactCenter',
          clientVersion: '6.2.5',
          browserVersion: 'cef/test',
          unsupportedApis: [],
        }),
        getSupportedJsApis: async () => ({ apis: ['getEngagementContext'] }),
        getUserContext: async () => ({ screenName: 'Prototype User' }),
        getMeetingContext: async () => undefined,
        getRunningContext: async () => ({ runningContext: 'inContactCenter' }),
        getAppContext: async () => ({}),
        getEngagementContext: async () => ({ engagementContext: { engagementId: 'engagement-render-test' } }),
        getEngagementStatus: async () => ({ engagementStatus: { state: 'active' } }),
        getAppVariableList: async () => ({ variables: [] }),
        getEngagementVariableValue: async () => ({ variables: [] }),
        onAuthorized: (handler: (event: unknown) => void) => {
          handlers.authorized = handler;
        },
        onMyUserContextChange: () => undefined,
        onRunningContextChange: () => undefined,
        onEngagementContextChange: () => undefined,
        onEngagementStatusChange: () => undefined,
        onEngagementVariableValueChange: () => undefined,
        onPhoneContext: () => undefined,
        expandApp: async () => undefined,
        authorize: async () => {
          window.__zoomAuthorizeCalls = Number(window.__zoomAuthorizeCalls ?? 0) + 1;
        },
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();

  await expect(page.getByRole('dialog', { name: 'Debug diagnostics' })).toBeVisible();
  await expect(page.getByText('ready').first()).toBeVisible();
  await expect(page.getByText('inContactCenter')).toBeVisible();
  await expect(page.getByText('6.2.5')).toBeVisible();
  await expect(page.getByText('none')).toBeVisible();
  await expect(page.getByText(/light|dark/).first()).toBeVisible();
  await expect(page.getByText(ZOOM_SURFACE_TEMPLATE_VERSION, { exact: true })).toBeVisible();

  const box = await page.getByRole('dialog', { name: 'Debug diagnostics' }).boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
});

test('shows SDK config timeout diagnostics instead of staying in booting state', async ({ page }) => {
  await page.route('/api/zoom/config', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        clientId: 'client-timeout-test',
        redirectUri: 'https://prototype.example.com/api/zoom/oauth/callback',
        mockMode: false,
        debug: true,
      }),
    });
  });
  await page.addInitScript(() => {
    Object.assign(window, {
      zoomSdk: {
        config: () => new Promise(() => undefined),
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();

  await expect(page.getByText('config timeout', { exact: true })).toBeVisible({ timeout: 7000 });
  await expect(page.getByText('booting')).toHaveCount(0);
});

test('shows real SDK config errors when rendered outside Zoom', async ({ page }) => {
  await page.route('/api/zoom/config', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        clientId: 'client-real-sdk-timeout-test',
        redirectUri: 'https://prototype.example.com/api/zoom/oauth/callback',
        mockMode: false,
        debug: true,
      }),
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();

  await expect(page.getByText('error').first()).toBeVisible({ timeout: 7000 });
  await expect(page.getByText('The Zoom Apps SDK is not supported by this browser')).toBeVisible();
  await expect(page.getByText('booting')).toHaveCount(0);
});
