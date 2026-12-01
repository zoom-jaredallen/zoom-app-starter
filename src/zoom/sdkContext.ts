import type {
  ConfigResponse,
  GetEngagementContextOptions,
  GetEngagementStatusOptions,
  GetEngagementVariableValueOptions,
  GetMeetingContextResponse,
  GetUserContextResponse,
  Apis,
} from '@zoom/appssdk';
import { isSdkApiAvailable } from './capabilities';
import { ZOOM_APP_CONTRACT, getContractSdkApis } from './contractRuntime';

export const ZOOM_APP_CAPABILITIES = getContractSdkApis(ZOOM_APP_CONTRACT);
export const ZOOM_APPS_SDK_CONFIG_VERSION = '0.16';
const DEFAULT_SDK_CALL_TIMEOUT_MS = 1500;
const DEFAULT_SDK_CONFIG_TIMEOUT_MS = 5000;

export type ZoomSdkModule = typeof import('@zoom/appssdk').default;
export type ZoomSdkClient = Pick<ZoomSdkModule,
  'config' | 'getUserContext' | 'expandApp' | 'authorize' | 'onAuthorized' |
  'onMyUserContextChange' | 'onRunningContextChange'> &
  Partial<Pick<ZoomSdkModule, 'getMeetingContext' | 'removeEventListener' | 'onExpandApp'>>;

type OptionalSurfaceSdk = {
  getSupportedJsApis?: () => Promise<unknown>;
  getRunningContext?: () => Promise<unknown>;
  getAppContext?: () => Promise<unknown>;
  getPhoneContext?: () => Promise<unknown>;
  getEngagementContext?: (options?: GetEngagementContextOptions) => Promise<unknown>;
  getEngagementStatus?: (options: GetEngagementStatusOptions) => Promise<unknown>;
  getEngagementVariableValue?: (options: GetEngagementVariableValueOptions) => Promise<unknown>;
  getAppVariableList?: () => Promise<unknown>;
};

type ConfigureZoomSdkOptions = {
  sdkConfigTimeoutMs?: number;
  sdkCallTimeoutMs?: number;
  onConfigured?: (config: ConfigResponse) => void;
  capabilities?: Apis[];
};

export type ZoomSurfaceContext = {
  config: ConfigResponse;
  supportedApis?: unknown;
  user?: Partial<GetUserContextResponse>;
  meeting?: Partial<GetMeetingContextResponse>;
  runningContext?: unknown;
  appContext?: unknown;
  phone?: unknown;
  engagement?: unknown;
  engagementStatus?: unknown;
  appVariables?: unknown;
  engagementVariables?: unknown;
};

export async function configureZoomSdk(
  zoomSdk: ZoomSdkClient,
  options: ConfigureZoomSdkOptions = {},
): Promise<ZoomSurfaceContext> {
  const optionalSdk = zoomSdk as unknown as OptionalSurfaceSdk;
  const timeoutMs = options.sdkCallTimeoutMs ?? DEFAULT_SDK_CALL_TIMEOUT_MS;
  const capabilities = options.capabilities ?? ZOOM_APP_CAPABILITIES;
  const config = await withRejectedTimeout(
    () => zoomSdk.config({
      version: ZOOM_APPS_SDK_CONFIG_VERSION,
      popoutSize: { width: 480, height: 720 },
      capabilities,
      timeout: timeoutMs,
    }),
    options.sdkConfigTimeoutMs ?? DEFAULT_SDK_CONFIG_TIMEOUT_MS,
    'Zoom SDK config timeout',
  );
  options.onConfigured?.(config);

  const supportedApis = capabilities.includes('getSupportedJsApis') && isSdkApiAvailable('getSupportedJsApis', config)
    ? await readOptionalSdkValue(() => optionalSdk.getSupportedJsApis?.(), timeoutMs) : undefined;
  const available = (api: Apis) => capabilities.includes(api) && isSdkApiAvailable(api, config, supportedApis);
  const read = <T>(api: Apis, callback: () => Promise<T> | undefined) => available(api)
    ? readOptionalSdkValue(callback, timeoutMs) : Promise.resolve(undefined);
  const runningContext = await read('getRunningContext', () => optionalSdk.getRunningContext?.());
  const context = getNestedString(runningContext, ['context']) ??
    getNestedString(runningContext, ['runningContext']) ?? config.runningContext;
  const inContactCenter = context === 'inContactCenter';

  const [
    user,
    meeting,
    appContext,
    phone,
    engagement,
    appVariables,
  ] = await Promise.all([
    read('getUserContext', () => zoomSdk.getUserContext()),
    context === 'inMeeting' || context === 'inWebinar' ? read('getMeetingContext', () => zoomSdk.getMeetingContext?.()) : undefined,
    read('getAppContext', () => optionalSdk.getAppContext?.()),
    context === 'inPhone' ? read('getPhoneContext', () => optionalSdk.getPhoneContext?.()) : undefined,
    inContactCenter ? read('getEngagementContext', () => optionalSdk.getEngagementContext?.()) : undefined,
    inContactCenter ? read('getAppVariableList', () => optionalSdk.getAppVariableList?.()) : undefined,
  ]);

  const engagementId = getNestedString(engagement, ['engagementContext', 'engagementId']);
  const [engagementStatus, engagementVariables] = engagementId
    ? await Promise.all([
        read('getEngagementStatus', () => optionalSdk.getEngagementStatus?.({ engagementId })),
        read('getEngagementVariableValue', () => optionalSdk.getEngagementVariableValue?.({ engagementId })),
      ])
    : [undefined, undefined];

  return {
    config,
    supportedApis,
    user,
    meeting,
    runningContext,
    appContext,
    phone,
    engagement,
    engagementStatus,
    appVariables,
    engagementVariables,
  };
}

export function registerZoomSdkRefreshHandlers(zoomSdk: ZoomSdkClient, refresh: () => void, config?: ConfigResponse): () => void {
  const events = ['onMyUserContextChange', 'onRunningContextChange', 'onEngagementContextChange',
    'onEngagementStatusChange', 'onEngagementVariableValueChange', 'onPhoneContext'] as const;
  const optionalSdk = zoomSdk as unknown as Partial<Record<typeof events[number], (handler: () => void) => void>>;
  const registered: typeof events[number][] = [];
  for (const event of events) {
    if (!ZOOM_APP_CAPABILITIES.includes(event) || !isSdkApiAvailable(event, config)) continue;
    try {
      const register = optionalSdk[event];
      if (register) { register.call(zoomSdk, refresh); registered.push(event); }
    } catch { /* Surface-specific events may be unavailable in this context. */ }
  }
  return () => {
    for (const event of registered) zoomSdk.removeEventListener?.(event, refresh);
  };
}

async function readOptionalSdkValue<T>(read: () => Promise<T> | undefined, timeoutMs: number): Promise<T | undefined> {
  try {
    const value = read();
    return value ? await withTimeout(value, timeoutMs) : undefined;
  } catch {
    return undefined;
  }
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<undefined>((resolve) => { timer = setTimeout(() => resolve(undefined), timeoutMs); })]);
  } finally { clearTimeout(timer); }
}

function withRejectedTimeout<T>(read: () => Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
    try {
      void Promise.resolve(read())
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    } catch (error) {
      clearTimeout(timer);
      reject(error);
    }
  });
}

function getNestedString(value: unknown, path: string[]): string | undefined {
  let current = value;
  for (const key of path) {
    if (!current || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === 'string' && current ? current : undefined;
}
