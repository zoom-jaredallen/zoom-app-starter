import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { z } from 'zod';
import { createZoomSurfaceManifest } from '../src/zoom/manifest';

export const manifestFile = 'zoom-manifest.dev.json';

export function loadManifestEnv() {
  if (existsSync('.env.local')) loadEnvFile('.env.local');
}

export function buildManifest(baseUrl: string) {
  const name = z.string().trim().min(1);
  return createZoomSurfaceManifest({
    baseUrl,
    appName: name.max(49).parse(process.env.ZOOM_APP_NAME ?? 'Zoom Surface Prototype'),
    companyName: name.parse(process.env.ZOOM_COMPANY_NAME ?? 'Prototype Team'),
    developerName: name.parse(process.env.ZOOM_DEVELOPER_NAME ?? 'Prototype Developer'),
    developerEmail: z.email().parse(process.env.ZOOM_DEVELOPER_EMAIL ?? 'developer@example.com'),
  });
}

export function saveDevManifest(baseUrl: string) {
  const manifest = buildManifest(baseUrl);
  const temp = manifestFile + '.' + randomUUID();
  try {
    writeFileSync(temp, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, manifestFile);
  } finally {
    rmSync(temp, { force: true });
  }
  console.log('Development manifest:', manifestFile);
  console.log('Home URL:', manifest.features.development_home_uri);
  console.log('OAuth redirect:', manifest.oauth_information.development_redirect_uri);
  console.log('Allowed domain:', manifest.features.domain_allow_list[0].domain);
}
