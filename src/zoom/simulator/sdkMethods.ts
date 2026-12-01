import { z } from 'zod';
import type { ConfigResponse } from '@zoom/appssdk';
import { ConfigOptionsSchema } from './responseSchemas';
import { SIMULATOR_SUPPORTED_APIS } from './coverage';
import { SimulatorError } from './errors';
import type { SimulatorRuntime } from './runtime';
import type { ZoomSimulatorSdk } from './types';
import type { SimulatorEventName } from './eventSchemas';

const engagementOptions = z.object({ engagementId: z.string().min(1), flowNumber: z.string().optional() });
const variableOptions = z.object({ engagementId: z.string().min(1), variableId: z.string().optional() });

export function createSdkMethods(runtime: SimulatorRuntime,
  emit: (event: SimulatorEventName, payload: unknown, engagementId?: string) => void) {
  function engagement(id: string, api: string) {
    if (!Object.hasOwn(runtime.state.engagements, id)) throw new SimulatorError('SIMULATOR_UNKNOWN_ENGAGEMENT', api);
    return runtime.state.engagements[id];
  }
  const sdk = {
    async config(options) {
      runtime.checkAlive('config');
      if (runtime.configState.status === 'configuring') runtime.fail('config', 'SIMULATOR_CONFIG_IN_PROGRESS');
      const parsed = ConfigOptionsSchema.safeParse(options);
      if (!parsed.success) runtime.fail('config', 'SIMULATOR_INVALID_INPUT');
      const capabilities = [...new Set(parsed.data.capabilities)];
      const unsupportedApis = capabilities.filter((api) => !runtime.supported(api));
      runtime.configState = { status: 'configuring', version: parsed.data.version,
        capabilities, unsupportedApis };
      return runtime.call('config', parsed.data, (): ConfigResponse => ({
        runningContext: runtime.state.runningContext, unsupportedApis: unsupportedApis as ConfigResponse['unsupportedApis'],
        clientVersion: runtime.state.clientVersion, browserVersion: runtime.state.browserVersion,
        userAgent: 'ZoomSdkSimulator/1', launchContext: { origin: 'App Launcher', openBy: 'user' },
        auth: { status: runtime.state.user.status === 'authorized' ? 'authorized' : 'unauthorized',
          upgradable: runtime.state.user.status !== 'authorized' }, product: 'desktop',
      }), () => { runtime.configState = { ...runtime.configState, status: 'ready' }; });
    },
    getSupportedJsApis: () => runtime.call('getSupportedJsApis', undefined,
      () => ({ supportedApis: SIMULATOR_SUPPORTED_APIS.filter((api) => runtime.supported(api)) })),
    getRunningContext: () => runtime.call('getRunningContext', undefined,
      () => ({ context: runtime.state.runningContext })),
    getUserContext: () => runtime.call('getUserContext', undefined, () => runtime.state.user),
    getAppContext: () => runtime.call('getAppContext', undefined, () => runtime.state.appContext),
    getEngagementContext: (options) => runtime.call('getEngagementContext', options, () => {
      const id = options ? engagementOptions.parse(options).engagementId : runtime.state.activeEngagementId;
      if (!id) throw new SimulatorError('SIMULATOR_UNKNOWN_ENGAGEMENT', 'getEngagementContext');
      return { engagementContext: engagement(id, 'getEngagementContext').context };
    }),
    getEngagementStatus: (options) => runtime.call('getEngagementStatus', options, () => ({
      engagementStatus: engagement(engagementOptions.parse(options).engagementId, 'getEngagementStatus').status,
    })),
    getAppVariableList: () => runtime.call('getAppVariableList', undefined,
      () => ({ variables: runtime.state.appVariables })),
    getEngagementVariableValue: (options) => runtime.call('getEngagementVariableValue', options, () => {
      const { engagementId, variableId } = variableOptions.parse(options);
      return { variables: engagement(engagementId, 'getEngagementVariableValue').variables.filter((v) => !variableId || v.id === variableId) };
    }),
    expandApp: (options) => {
      let action: 'expand' | 'collapse';
      return runtime.call('expandApp', options, () => {
        action = z.object({ action: z.enum(['expand', 'collapse']) }).parse(options).action;
        return { message: 'Success' as const };
      }, () => { runtime.state.view = action === 'expand' ? 'expanded' : 'collapsed'; });
    },
    authorize: (options) => {
      const captured = structuredClone(options);
      return runtime.call('authorize', captured, () => {
        z.object({ codeChallenge: z.string().min(1), state: z.string().optional() }).parse(captured);
        return { message: 'Success' as const };
      }, () => emit('onAuthorized', { code: 'synthetic-preview-code-1', result: true,
        redirectUri: 'https://preview.example.invalid/oauth', state: captured.state, timestamp: 0 }));
    },
  } satisfies Pick<ZoomSimulatorSdk, 'config' | 'getSupportedJsApis' | 'getRunningContext' |
    'getUserContext' | 'getAppContext' | 'getEngagementContext' | 'getEngagementStatus' |
    'getAppVariableList' | 'getEngagementVariableValue' | 'expandApp' | 'authorize'>;
  return sdk;
}
