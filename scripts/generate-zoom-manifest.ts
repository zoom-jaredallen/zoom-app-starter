import { parseArgs } from 'node:util';
import { buildManifest, loadManifestEnv, saveDevManifest } from './dev-manifest';

loadManifestEnv();
const { values } = parseArgs({ options: { url: { type: 'string' }, file: { type: 'boolean' } } });
const baseUrl = values.url ?? process.env.ZOOM_APP_BASE_URL;
if (!baseUrl) throw new Error('Pass --url https://app.example.com or set ZOOM_APP_BASE_URL.');
if (values.file) saveDevManifest(baseUrl);
else process.stdout.write(JSON.stringify(buildManifest(baseUrl), null, 2) + '\n');
