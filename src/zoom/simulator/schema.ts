import { z } from 'zod';
import { AppVariableSchema, EngagementContextSchema, EngagementStatusSchema,
  EngagementVariableSchema, RunningContextSchema, ThemeSchema, UserSchema, ViewSchema } from './dataSchemas';
import { SimulatorEventSchema } from './eventSchemas';
import { SIMULATOR_METHODS, SIMULATOR_SUPPORTED_APIS, SIMULATOR_UNSUPPORTED_APIS } from './coverage';
import { ZOOM_APPS_SDK_CONFIG_VERSION } from '../sdkContext';

const latencyMs = z.number().int().min(0).max(60_000);
export const ScenarioMethodBehaviorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('resolve'), value: z.json().optional(), latencyMs: latencyMs.optional() }),
  z.strictObject({ kind: z.literal('reject'), code: z.string().optional(), message: z.string().optional(),
    latencyMs: latencyMs.optional() }),
  z.strictObject({ kind: z.literal('timeout') }),
  z.strictObject({ kind: z.literal('latency'), latencyMs, value: z.json().optional() }),
  z.strictObject({ kind: z.literal('malformed'), value: z.json(), latencyMs: latencyMs.optional() }),
]);
export const ScenarioTransitionSchema = z.strictObject({
  label: z.string().min(1), engagementId: z.string().min(1).optional(),
  appVariables: z.array(AppVariableSchema).optional(), events: z.array(SimulatorEventSchema),
});
const api = z.enum([...SIMULATOR_SUPPORTED_APIS, ...SIMULATOR_UNSUPPORTED_APIS]);
export const ZoomPreviewScenarioSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: z.string().min(1),
  version: z.literal(1), protocolVersion: z.literal(1),
  sdkConfigVersion: z.literal(ZOOM_APPS_SDK_CONFIG_VERSION), sdkPackageVersion: z.literal('0.16.41'),
  product: z.enum(['ZOOM_CONTACT_CENTER', 'ZOOM_PHONE', 'ZOOM_MEETING']),
  runningContext: RunningContextSchema, view: ViewSchema, theme: ThemeSchema,
  clientVersion: z.string(), browserVersion: z.string(),
  supportedApis: z.array(api), unsupportedApis: z.array(api), user: UserSchema,
  appContext: z.strictObject({ context: z.string().startsWith('synthetic-') }),
  appVariables: z.array(AppVariableSchema), activeEngagementId: z.string().min(1).nullable(),
  engagements: z.record(z.string().min(1), z.strictObject({
    context: EngagementContextSchema, status: EngagementStatusSchema,
    variables: z.array(EngagementVariableSchema),
  })),
  transitions: z.array(ScenarioTransitionSchema),
  methodBehaviors: z.partialRecord(z.enum(SIMULATOR_METHODS), ScenarioMethodBehaviorSchema),
}).superRefine((scenario, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
  const known = (id: string | null | undefined) => {
    if (id != null && !Object.hasOwn(scenario.engagements, id)) fail(`Unknown engagement: ${id}`);
  };
  known(scenario.activeEngagementId);
  for (const [id, engagement] of Object.entries(scenario.engagements)) {
    if (engagement.context.engagementId !== id || engagement.status.engagementId !== id) {
      fail(`Mismatched engagement key: ${id}`);
    }
    for (const values of [engagement.variables, scenario.appVariables]) {
      if (new Set(values.map((v) => v.id)).size !== values.length) fail('Duplicate variable IDs');
    }
  }
  for (const list of [scenario.supportedApis, scenario.unsupportedApis]) {
    if (new Set(list).size !== list.length) fail('Duplicate capability');
  }
  if (scenario.supportedApis.some((item) => scenario.unsupportedApis.includes(item))) {
    fail('Capabilities cannot be both supported and unsupported');
  }
  for (const transition of scenario.transitions) {
    known(transition.engagementId);
    for (const event of transition.events) {
      if (event.event === 'onEngagementContextChange') known(event.payload.engagementContext.engagementId);
      if (event.event === 'onEngagementStatusChange') known(event.payload.engagementStatus.engagementId);
    }
  }
});
