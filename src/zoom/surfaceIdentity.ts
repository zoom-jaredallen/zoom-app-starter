import type {ZoomSurfaceProduct} from './surfaces';

const IDENTITIES = {
  inContactCenter: {surface: 'Contact Center', product: 'ZOOM_CONTACT_CENTER'},
  inPhone: {surface: 'Phone', product: 'ZOOM_PHONE'},
  inMeeting: {surface: 'Meeting', product: 'ZOOM_MEETING'},
  inWebinar: {surface: 'Meeting', product: 'ZOOM_MEETING'},
} as const satisfies Record<string, {surface: string; product: ZoomSurfaceProduct}>;

export function getSurfaceIdentity(context: string) {
  return Object.hasOwn(IDENTITIES, context) ? IDENTITIES[context as keyof typeof IDENTITIES] : undefined;
}
