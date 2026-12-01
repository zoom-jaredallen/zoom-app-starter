import {
  getZoomAppApisForProducts,
  type ZoomSurfaceProduct,
} from './surfaces';
import type { ZoomAppContract } from './appContract';
import { ZOOM_APP_CONTRACT, getContractSdkApis } from './contractRuntime';

export type ZoomSurfaceManifestInput = {
  appName: string;
  companyName: string;
  developerName: string;
  developerEmail: string;
  baseUrl: string;
  products?: ZoomSurfaceProduct[];
  contract?: ZoomAppContract;
  pwaClient?: boolean;
};

export function createZoomSurfaceManifest(input: ZoomSurfaceManifestInput) {
  const url = new URL(input.baseUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/') {
    throw new Error('Use an HTTPS origin, such as https://app.example.com.');
  }
  const baseUrl = url.origin;
  const contract = input.contract ?? ZOOM_APP_CONTRACT;
  const products = input.products ?? contract.surface.products;
  const oauthEnabled = contract.oauth.flow !== 'none';
  const apis = input.products ? getZoomAppApisForProducts(products) : getContractSdkApis(contract);
  const pwaClient = input.pwaClient ?? (products.includes('ZOOM_CONTACT_CENTER') && contract.surface.clients.includes('pwa'));
  if (pwaClient && !products.includes('ZOOM_CONTACT_CENTER')) throw new Error('PWA requires Contact Center.');

  return {
    display_information: {
      display_name: input.appName,
      company_name: input.companyName,
      description: contract.intent.workflow.slice(0, 149),
    },
    developer_information: {
      contact_details: [{ contact_name: input.developerName, contact_email: input.developerEmail }],
    },
    oauth_information: {
      usage: 'USER_OPERATION',
      development_redirect_uri: `${baseUrl}/api/zoom/oauth/callback`,
      oauth_allow_list: [`${baseUrl}/api/zoom/oauth/callback`],
      strict_mode: true,
      subdomain_strict_mode: true,
      scopes: [...new Set(['zoomapp:inmeeting', ...contract.oauth.scopes])].map((scope) => ({ scope, optional: false })),
      scope_description: oauthEnabled ? 'Run inside Zoom and access the explicitly requested REST APIs.' : 'Run inside the Zoom client.',
      enable_private_pkce_client: false,
      enable_public_pkce_client: false,
    },
    features: {
      products,
      zoom_client_support: { pwa_client: { enable: pwaClient } },
      development_home_uri: baseUrl,
      domain_allow_list: [
        {
          domain: new URL(baseUrl).hostname,
          explanation: 'Hosts the Zoom Desktop embedded surface app.',
        },
      ],
      in_client_feature: {
        zoom_app_api: {
          enable: true,
          zoom_app_apis: apis.filter((api) => oauthEnabled || !['authorize', 'onAuthorized', 'promptAuthorize'].includes(api)),
        },
        in_client_oauth: {
          enable: oauthEnabled,
        },
      },
    },
  };
}
