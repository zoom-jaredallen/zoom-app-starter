import type { Apis } from '@zoom/appssdk';
import contractJson from '../../zoom-app.contract.json' with { type: 'json' };
import { validateZoomAppContract, type ZoomAppContract } from './appContract';

export const ZOOM_APP_CONTRACT = validateZoomAppContract(contractJson);
export const ZOOM_OAUTH_ENABLED = ZOOM_APP_CONTRACT.oauth.flow !== 'none';

export function getContractSdkApis(contract: ZoomAppContract): Apis[] {
  const requested = [...contract.sdk.requiredApis, ...contract.sdk.optionalApis.filter((api) => api !== 'promptAuthorize')];
  return [...new Set(requested.filter((api) => contract.oauth.flow !== 'none' ||
    !['authorize', 'onAuthorized', 'promptAuthorize'].includes(api)))] as Apis[];
}
