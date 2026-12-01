import { test, expect } from './helpers/pwaTest';
import { installPwaFixture, openPwaFixture } from './helpers/pwaFixture';

function assertFrameHeaders(headers: Record<string, string>) {
  expect(headers['strict-transport-security']).toBe('max-age=31536000; includeSubDomains');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['cross-origin-embedder-policy']).toBe('require-corp');
  expect(headers['cross-origin-resource-policy']).toBe('cross-origin');
  expect(headers['x-frame-options']).toBeUndefined();
  const directives = new Map(headers['content-security-policy'].split(';').map((part) => {
    const [name, ...sources] = part.trim().split(/\s+/);
    return [name, sources];
  }));
  for (const name of ['default-src', 'base-uri', 'form-action', 'manifest-src']) {
    expect(directives.get(name), `${name} stays limited to self`).toEqual(["'self'"]);
  }
  expect(directives.get('object-src')).toEqual(["'none'"]);
  expect(directives.get('frame-ancestors')).toEqual([
    "'self'", 'https://*.zoom.us', 'https://*.zoom.com', 'https://*.zoomdev.us',
  ]);
  expect(directives.get('script-src')).toEqual([
    "'self'", "'unsafe-inline'", 'https://appssdk.zoom.us', "'unsafe-eval'",
  ]); // unsafe-eval is development-only; production is checked separately by the runtime owner.
}

test('PWA frame headers retain OWASP protections and exact Zoom embedding/script allowlists', async ({ page, request, baseURL }) => {
  for (const path of ['/', '/zoom/install', '/api/zoom/config']) {
    const response = await request.get(path);
    expect(response.status()).toBe(200);
    assertFrameHeaders(response.headers());
  }
  const headers: Record<string, string>[] = [];
  page.on('response', (response) => {
    if (response.request().resourceType() === 'document') headers.push(response.headers());
  });
  await installPwaFixture(page, baseURL!);
  await openPwaFixture(page);
  expect(headers).toHaveLength(2);
  for (const frameHeaders of headers) assertFrameHeaders(frameHeaders);
});

// The false-contract callback redirect/no-fetch branch is covered in oauth-disabled.test.ts.
// This browser server retains the starter's OAuth-enabled contract; do not replace its callback.
test('installation landing renders a truthful clean receipt with protected frame headers', async ({ page }) => {
  const receipt = await page.goto('/zoom/install', { waitUntil: 'domcontentloaded' });
  expect(receipt?.status()).toBe(200);
  await expect(page).toHaveURL(/\/zoom\/install$/);
  await expect(page.getByRole('heading', { name: 'Return to Zoom' })).toBeVisible();
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/synthetic|access.token|refresh.token|client.secret|authorization.code/i);
  expect(body).not.toMatch(/installation (?:successful|verified)|(?:authentication|authorization) (?:successful|verified)/i);
  expect(new URL(page.url()).search).toBe('');
  expect(new URL(page.url()).hash).toBe('');
  assertFrameHeaders(receipt!.headers());
});

test('ordinary app canvas stays blank and never serves the test calculator', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Zoom app canvas' })).toBeEmpty();
  await expect(page.getByTestId('pwa-calculator')).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Appearance', exact: true })).toHaveCount(0);
});
