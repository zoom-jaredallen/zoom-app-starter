import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';

export const checkoutHeader = 'x-zoom-preview-checkout';

export function checkoutId(directory: string) {
  return createHash('sha256').update(realpathSync(directory)).digest('hex');
}

export function launcherOrigin(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || url.username || url.password ||
    !url.port || !['/', '/__zoom-preview'].includes(url.pathname) || url.hash) {
    throw new Error('ZOOM_PREVIEW_URL must be the loopback HTTP URL printed by npm run preview:zoom');
  }
  return url.origin;
}
