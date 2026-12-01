import { z } from 'zod';
import { ZOOM_SURFACE_PRODUCTS } from './surfaces';
import {getSurfaceIdentity} from './surfaceIdentity';

const ContractSchema = z.object({
  version: z.literal('1.0'),
  intent: z.object({
    audience: z.string().min(1),
    workflow: z.string().min(1),
    successCriteria: z.array(z.string().min(1)).min(1),
  }),
  surface: z.object({
    primary: z.enum(ZOOM_SURFACE_PRODUCTS),
    products: z.array(z.enum(ZOOM_SURFACE_PRODUCTS)).min(1),
    runningContext: z.string().min(1),
    clients: z.array(z.enum(['desktop', 'pwa'])).min(1).default(['desktop']),
  }),
  marketplace: z.object({
    appType: z.literal('general'),
    usage: z.literal('USER_OPERATION'),
    appManagement: z.literal('development'),
  }),
  sdk: z.object({
    configVersion: z.literal('0.16'),
    requiredApis: z.array(z.string().min(1)).min(1),
    optionalApis: z.array(z.string().min(1)).default([]),
  }),
  oauth: z.object({
    flow: z.enum(['in-client-pkce', 'none']),
    scopes: z.array(z.string().min(1)),
    credentialStorage: z.literal('server-side'),
  }),
  deployment: z.object({
    provider: z.literal('cloudflare-workers'),
    requiredUrls: z.array(z.enum(['home', 'oauthRedirect', 'domainAllowList'])).min(3),
  }),
  debug: z.object({
    enabledBy: z.literal('NEXT_PUBLIC_DEBUG_ZOOM_APP'),
    expectations: z.object({
      runningContext: z.enum(['inContactCenter', 'inPhone', 'inMeeting', 'inWebinar']),
      surface: z.enum(['Contact Center', 'Phone', 'Meeting']),
      sdkConfig: z.literal('ready'),
      oauthProbe: z.literal('read-only'),
    }),
  }),
});

export type ZoomAppContract = z.infer<typeof ContractSchema>;

export function validateZoomAppContract(value: unknown): ZoomAppContract {
  const contract = ContractSchema.parse(value);
  if (!contract.surface.products.includes(contract.surface.primary)) {
    throw new Error('Primary surface must be present in products.');
  }
  if (contract.surface.clients.includes('pwa') && !contract.surface.products.includes('ZOOM_CONTACT_CENTER')) {
    throw new Error('PWA support currently requires the Contact Center product.');
  }
  if (contract.sdk.requiredApis.includes('promptAuthorize')) {
    throw new Error('promptAuthorize must remain optional for Contact Center apps.');
  }
  if ((contract.oauth.flow === 'none') !== (contract.oauth.scopes.length === 0)) {
    throw new Error('Disabled OAuth requires empty REST scopes; enabled OAuth requires at least one REST scope.');
  }
  const diagnostic = getSurfaceIdentity(contract.debug.expectations.runningContext)!;
  if (diagnostic.surface !== contract.debug.expectations.surface) {
    throw new Error('Diagnostic surface and context must match.');
  }
  if (!contract.surface.products.includes(diagnostic.product)) {
    throw new Error('Diagnostic context requires a selected product.');
  }
  const configured = getSurfaceIdentity(contract.surface.runningContext);
  if (configured && !contract.surface.products.includes(configured.product)) {
    throw new Error('Surface running context requires a selected product.');
  }
  return contract;
}
