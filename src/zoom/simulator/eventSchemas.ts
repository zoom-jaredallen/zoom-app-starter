import { z } from 'zod';
import type { EngagementContextEvent, EngagementStatusEvent, OnAuthorizedEvent,
  OnMyUserContextChangeEvent, OnRunningContextChangeEvent,
  onEngagementVariableValueChangeEvent } from '@zoom/appssdk';
import { EngagementContextSchema, EngagementStatusSchema, EngagementVariableSchema,
  RunningContextSchema } from './dataSchemas';

const timestamp = z.number().finite().nonnegative();
export const SimulatorEventSchema = z.discriminatedUnion('event', [
  z.strictObject({ event: z.literal('onAuthorized'), payload: z.strictObject({
    code: z.string().refine((code) => code === '' || code.startsWith('synthetic-preview-code-')),
    redirectUri: z.literal('https://preview.example.invalid/oauth'),
    result: z.boolean(), state: z.string().optional(), timestamp,
  }) satisfies z.ZodType<OnAuthorizedEvent> }),
  z.strictObject({ event: z.literal('onMyUserContextChange'), payload: z.strictObject({
    timestamp, role: z.enum(['coHost', 'attendee', 'host']), screenName: z.string(),
  }) satisfies z.ZodType<OnMyUserContextChangeEvent> }),
  z.strictObject({ event: z.literal('onRunningContextChange'), payload: z.strictObject({
    runningContext: RunningContextSchema, timestamp,
  }) satisfies z.ZodType<OnRunningContextChangeEvent> }),
  z.strictObject({ event: z.literal('onEngagementContextChange'), payload: z.strictObject({
    engagementContext: EngagementContextSchema, timestamp,
  }) satisfies z.ZodType<EngagementContextEvent> }),
  z.strictObject({ event: z.literal('onEngagementStatusChange'), payload: z.strictObject({
    engagementStatus: EngagementStatusSchema.partial({ channel: true, isConference: true,
      consumers: true }), timestamp,
  }) satisfies z.ZodType<EngagementStatusEvent> }),
  z.strictObject({ event: z.literal('onEngagementVariableValueChange'), payload: z.strictObject({
    variables: z.array(EngagementVariableSchema), timestamp,
  }) satisfies z.ZodType<onEngagementVariableValueChangeEvent> }),
]);

export type SimulatorEvent = z.infer<typeof SimulatorEventSchema>;
export type SimulatorEventName = SimulatorEvent['event'];
