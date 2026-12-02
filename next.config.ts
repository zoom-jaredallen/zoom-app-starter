import type { NextConfig } from 'next';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkoutHeader, checkoutId } from './scripts/previewLauncher/checkout';
import { getPreviewTsconfig } from './scripts/preview-next-config';

const projectRoot = dirname(fileURLToPath(import.meta.url));

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self' https://*.zoom.us https://*.zoom.com https://*.zoomdev.us",
  "object-src 'none'",
  `script-src 'self' 'unsafe-inline' https://appssdk.zoom.us${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.zoom.us https://*.zoom.com https://api.zoom.us",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
  { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Content-Security-Policy',
    value: contentSecurityPolicy,
  },
  {
    key: 'Referrer-Policy',
    value: 'no-referrer',
  },
];

const nextConfig: NextConfig = {
  distDir: process.env.ZOOM_NEXT_DIST_DIR ?? '.next',
  devIndicators: process.env.ZOOM_PREVIEW_MODE === 'true' || process.env.ZOOM_BROWSER_TEST_PROJECT ? false : undefined,
  typescript: { tsconfigPath: getPreviewTsconfig(projectRoot, process.env.ZOOM_NEXT_DIST_DIR) },
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: projectRoot,
  },
  async headers() {
    const localPreview = process.env.NODE_ENV === 'development' && process.env.ZOOM_PREVIEW_MODE === 'true';
    return [
      ...(localPreview ? [{
        source: '/api/zoom/config',
        headers: [{ key: checkoutHeader, value: checkoutId(projectRoot) }],
      }] : []),
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
