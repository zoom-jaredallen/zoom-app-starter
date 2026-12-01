import type { Apis } from '@zoom/appssdk';

export const ZOOM_SURFACE_PRODUCTS = ['ZOOM_MEETING', 'ZOOM_PHONE', 'ZOOM_CONTACT_CENTER'] as const;

export type ZoomSurfaceProduct = (typeof ZOOM_SURFACE_PRODUCTS)[number];

export const DEFAULT_ZOOM_SURFACE_PRODUCTS: ZoomSurfaceProduct[] = ['ZOOM_CONTACT_CENTER'];

const BASE_ZOOM_APP_APIS = [
  'authorize',
  'onAuthorized',
  'getSupportedJsApis',
  'getUserContext',
  'getRunningContext',
  'getAppContext',
  'expandApp',
  'onExpandApp',
  'appPopout',
  'onAppPopout',
  'onMyUserContextChange',
  'onRunningContextChange',
] as const satisfies readonly Apis[];

const ZOOM_APP_APIS_BY_PRODUCT = {
  ZOOM_MEETING: ['getMeetingContext'],
  ZOOM_PHONE: [
    'getPhoneContext',
    'makePhoneCall',
    'onPhoneContext',
    'onPhoneCalleeAnswered',
    'onPhoneCallerEnded',
    'onPhoneCalleeRejected',
    'onPhoneCallerMeetingInviting',
  ],
  ZOOM_CONTACT_CENTER: [
    'getAppVariableList',
    'getEngagementContext',
    'getEngagementStatus',
    'getEngagementVariableValue',
    'onEngagementContextChange',
    'onEngagementStatusChange',
    'onEngagementVariableValueChange',
  ],
} satisfies Record<ZoomSurfaceProduct, readonly Apis[]>;

export function getZoomAppApisForProducts(products: readonly ZoomSurfaceProduct[]): Apis[] {
  return [...new Set([...BASE_ZOOM_APP_APIS, ...products.flatMap((product) => ZOOM_APP_APIS_BY_PRODUCT[product])])];
}
