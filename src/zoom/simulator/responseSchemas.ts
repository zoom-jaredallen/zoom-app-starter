import { z } from 'zod';
import { AppVariableSchema, EngagementContextSchema, EngagementStatusSchema,
  EngagementVariableSchema, RunningContextSchema, UserSchema } from './dataSchemas';
import { ZOOM_APPS_SDK_CONFIG_VERSION } from '../sdkContext';

const schemas: Readonly<Record<string, z.ZodType>> = {
  config: z.object({ runningContext: RunningContextSchema, unsupportedApis: z.array(z.string()),
    clientVersion: z.string(), browserVersion: z.string(), userAgent: z.string(),
    launchContext: z.object({ origin: z.literal('App Launcher'), openBy: z.literal('user') }),
    auth: z.object({ status: z.enum(['authorized', 'unauthorized']), upgradable: z.boolean() }),
    product: z.literal('desktop') }),
  getSupportedJsApis: z.strictObject({ supportedApis: z.array(z.string()) }),
  getRunningContext: z.strictObject({ context: RunningContextSchema }),
  getUserContext: UserSchema,
  getAppContext: z.strictObject({ context: z.string().startsWith('synthetic-') }),
  getEngagementContext: z.strictObject({ engagementContext: EngagementContextSchema }),
  getEngagementStatus: z.strictObject({ engagementStatus: EngagementStatusSchema }),
  getAppVariableList: z.strictObject({ variables: z.array(AppVariableSchema) }),
  getEngagementVariableValue: z.strictObject({ variables: z.array(EngagementVariableSchema) }),
  expandApp: z.strictObject({ message: z.literal('Success') }),
  authorize: z.strictObject({ message: z.literal('Success') }),
};
export const ConfigOptionsSchema = z.object({
  capabilities: z.array(z.string().min(1)), version: z.literal(ZOOM_APPS_SDK_CONFIG_VERSION).optional(),
  timeout: z.number().finite().nonnegative().optional(),
  popoutSize: z.object({ width: z.number().positive(), height: z.number().positive() }).optional(),
  size: z.object({ width: z.number().positive(), height: z.number().positive() }).optional(),
});
export function validateResponse(api: string, value: unknown, args: unknown): unknown {
  const parsed = schemas[api].parse(value);
  if (api === 'getEngagementContext' || api === 'getEngagementStatus') {
    const key = api === 'getEngagementContext' ? 'engagementContext' : 'engagementStatus';
    const responseId = (parsed as Record<string, { engagementId: string }>)[key].engagementId;
    const requestedId = (args as { engagementId?: string } | undefined)?.engagementId;
    if (requestedId && requestedId !== responseId) throw new Error('Mismatched response engagement');
  }
  return parsed;
}
