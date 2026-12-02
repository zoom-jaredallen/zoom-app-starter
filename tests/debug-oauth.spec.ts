import { expect, test } from '@playwright/test';

import { ZOOM_OAUTH_ENABLED } from '../src/zoom/contractRuntime';

declare global {
  interface Window {
    __zoomAuthorizeCalls?: number;
  }
}

test('debug OAuth probe checks the API session without starting authorization', async ({ page }) => {
  await page.route('/api/zoom/config', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        clientId: 'client-oauth-probe-test',
        redirectUri: 'https://prototype.example.com/api/zoom/oauth/callback',
        mockMode: false,
        debug: true,
      }),
    });
  });
  let probes = 0;
  await page.route('/api/zoom/me', async (route) => {
    probes++;
    await route.fulfill({
      contentType: 'application/json',
      status: 401,
      body: JSON.stringify({ error: 'Not connected' }),
    });
  });
  await page.addInitScript(() => {
    Object.assign(window, {
      __zoomAuthorizeCalls: 0,
      zoomSdk: {
        config: async () => ({
          runningContext: 'inContactCenter',
          clientVersion: '7.1.5',
          browserVersion: 'applewebkit/test',
          unsupportedApis: [],
          auth: { status: 'authorized' },
        }),
        getSupportedJsApis: async () => ({ apis: ['getEngagementContext'] }),
        getUserContext: async () => ({ screenName: 'Prototype User' }),
        getRunningContext: async () => ({ runningContext: 'inContactCenter' }),
        getAppContext: async () => ({}),
        getEngagementContext: async () => ({ engagementContext: { engagementId: 'engagement-oauth-test' } }),
        getAppVariableList: async () => ({ variables: [] }),
        onAuthorized: () => undefined,
        onMyUserContextChange: () => undefined,
        onRunningContextChange: () => undefined,
        authorize: async () => {
          window.__zoomAuthorizeCalls = Number(window.__zoomAuthorizeCalls ?? 0) + 1;
        },
      },
    });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Open debug panel' }).click();
  const probe = page.getByRole('button', { name: 'Probe OAuth session' });
  if (ZOOM_OAUTH_ENABLED) {
    await probe.click();
    await expect(page.getByText('unauthorized')).toBeVisible();
    expect(probes).toBe(1);
  } else {
    await expect(probe).toBeDisabled();
    expect(probes).toBe(0);
  }
  await expect.poll(() => page.evaluate(() => window.__zoomAuthorizeCalls)).toBe(0);
});
