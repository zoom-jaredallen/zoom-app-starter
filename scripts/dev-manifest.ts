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
  const defaults = {
    ZOOM_APP_NAME: 'Zoom Surface Prototype',
    ZOOM_COMPANY_NAME: 'Prototype Team',
    ZOOM_DEVELOPER_NAME: 'Prototype Developer',
    ZOOM_DEVELOPER_EMAIL: 'developer@example.com',
  };
  const metadata = { ...defaults };
  const placeholders: string[] = [];
  for (const key of Object.keys(defaults) as (keyof typeof defaults)[]) {
    const value = process.env[key]?.trim() || defaults[key];
    metadata[key] = value;
    if (value.toLowerCase() === defaults[key].toLowerCase() ||
        (key === 'ZOOM_DEVELOPER_EMAIL' && /@example\.(com|org|net)$/i.test(value))) {
      placeholders.push(key);
    }
  }
  if (placeholders.length) {
    console.warn('Manifest uses placeholder metadata. Update in .env.local:', placeholders.join(', '));
  }
  return createZoomSurfaceManifest({
    baseUrl,
    appName: name.max(49).parse(metadata.ZOOM_APP_NAME),
    companyName: name.parse(metadata.ZOOM_COMPANY_NAME),
    developerName: name.parse(metadata.ZOOM_DEVELOPER_NAME),
    developerEmail: z.email().parse(metadata.ZOOM_DEVELOPER_EMAIL),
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
  console.log('App name:', manifest.display_information.display_name);
  console.log('Home URL:', manifest.features.development_home_uri);
  console.log('OAuth redirect:', manifest.oauth_information.development_redirect_uri);
  console.log('Allowed domain:', manifest.features.domain_allow_list[0].domain);
}
