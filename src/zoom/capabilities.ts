import type { ConfigResponse } from '@zoom/appssdk';

export function isSdkApiAvailable(api: string, config?: Partial<ConfigResponse>, discovery?: unknown): boolean {
  if (config?.unsupportedApis?.some((name) => name === api)) return false;
  const apis = discovery && typeof discovery === 'object' && 'supportedApis' in discovery ? discovery.supportedApis : undefined;
  if (Array.isArray(apis) && apis.every((name) => typeof name === 'string')) return apis.includes(api);
  return true;
}
