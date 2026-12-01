import { z } from 'zod';
import { EngagementContextSchema, EngagementStatusSchema, EngagementVariableSchema,
  RunningContextSchema, ThemeSchema, UserSchema, ViewSchema } from '../zoom/simulator/dataSchemas';

export function withinJsonLimit(value: unknown, limit: number, maxDepth = 64): boolean {
  try {
    const json = JSON.stringify(value);
    if (json === undefined || new TextEncoder().encode(json).length > limit) return false;
    const pending = [{ value, depth: 0 }];
    while (pending.length) {
      const item = pending.pop()!;
      if (item.value === null || typeof item.value !== 'object') continue;
      if (item.depth >= maxDepth) return false;
      for (const child of Object.values(item.value)) pending.push({ value: child, depth: item.depth + 1 });
    }
    return true;
  } catch { return false; }
}

export const PreviewRequestIdSchema = z.string().min(1).max(128)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/)
  .refine((id) => !['__proto__', 'prototype', 'constructor', 'toString'].includes(id));
export const PreviewScenarioIdSchema = z.string().max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const boundedJson = z.unknown().refine((value) => withinJsonLimit(value, 16_384)).pipe(z.json());
const traceBase = {
  sequence: z.number().int().positive(), scenarioId: PreviewScenarioIdSchema,
  scenarioVersion: z.literal(1), simulatorVersion: z.literal(1),
  sdkPackageVersion: z.literal('0.16.41'), sdkConfigVersion: z.string().max(64), api: z.string().max(128),
};
export const SimulatorTraceEntrySchema = z.discriminatedUnion('type', [
  z.strictObject({ ...traceBase, type: z.literal('call'), args: boundedJson }),
  z.strictObject({ ...traceBase, type: z.literal('result'), result: boundedJson }),
  z.strictObject({ ...traceBase, type: z.literal('event'), payload: boundedJson }),
  z.strictObject({ ...traceBase, type: z.literal('error'), error: boundedJson }),
]);
export const SimulatorSnapshotSchema = z.strictObject({
  scenarioId: PreviewScenarioIdSchema, version: z.literal(1), protocolVersion: z.literal(1),
  simulatorVersion: z.literal(1), sdkPackageVersion: z.literal('0.16.41'), sdkConfigVersion: z.string().max(64),
  runningContext: RunningContextSchema, activeEngagementId: z.string().max(128).nullable(),
  view: ViewSchema, theme: ThemeSchema,
  configState: z.strictObject({
    status: z.enum(['unconfigured', 'configuring', 'ready', 'error']),
    capabilities: z.array(z.string().max(128)).max(100),
    unsupportedApis: z.array(z.string().max(128)).max(100), version: z.string().max(64).optional(),
    error: z.strictObject({ code: z.string().max(128), api: z.string().max(128),
      message: z.string().max(1024) }).optional(),
  }),
  engagements: z.record(z.string(), z.strictObject({ context: EngagementContextSchema,
    status: EngagementStatusSchema, variables: z.array(EngagementVariableSchema) })),
  user: UserSchema, trace: z.array(SimulatorTraceEntrySchema).max(500),
});
