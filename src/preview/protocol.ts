import { z } from 'zod';
import { PreviewEventSchema } from './protocolEvents';
import { ThemeSchema, ViewSchema } from '../zoom/simulator/dataSchemas';
import { PreviewRequestIdSchema, PreviewScenarioIdSchema, SimulatorSnapshotSchema,
  SimulatorTraceEntrySchema, withinJsonLimit } from './protocolData';

export { PreviewRequestIdSchema, SimulatorSnapshotSchema, SimulatorTraceEntrySchema } from './protocolData';
export const ZOOM_PREVIEW_PROTOCOL_VERSION = 1;
const version = z.literal(ZOOM_PREVIEW_PROTOCOL_VERSION);
const commandBase = { version, requestId: PreviewRequestIdSchema };
const empty = z.strictObject({});
const commands = z.discriminatedUnion('type', [
  z.strictObject({ ...commandBase, type: z.literal('preview.initialize'), payload: z.strictObject({
    scenarioId: PreviewScenarioIdSchema.optional(), view: ViewSchema.optional(), theme: ThemeSchema.optional(),
  }) }),
  z.strictObject({ ...commandBase, type: z.literal('scenario.select'),
    payload: z.strictObject({ scenarioId: PreviewScenarioIdSchema }) }),
  z.strictObject({ ...commandBase, type: z.literal('scenario.reset'), payload: empty }),
  z.strictObject({ ...commandBase, type: z.literal('scenario.advance'), payload: empty }),
  z.strictObject({ ...commandBase, type: z.literal('event.emit'), payload: PreviewEventSchema,
    expectedEngagementId: z.string().min(1).max(128).optional() }),
  z.strictObject({ ...commandBase, type: z.literal('viewport.set'), payload: z.strictObject({ view: ViewSchema }) }),
  z.strictObject({ ...commandBase, type: z.literal('theme.set'), payload: z.strictObject({ theme: ThemeSchema }) }),
  z.strictObject({ ...commandBase, type: z.literal('trace.clear'), payload: empty }),
  z.strictObject({ ...commandBase, type: z.literal('snapshot.request'), payload: empty }),
]);
export const PreviewCommandSchema = z.unknown()
  // Leave depth headroom for values wrapped in snapshots and trace replies.
  .refine((value) => withinJsonLimit(value, 16_384, 32), 'Preview command exceeds data limit')
  .pipe(commands);
export const PreviewErrorSchema = z.strictObject({
  code: z.enum(['INVALID_PAYLOAD', 'UNSUPPORTED_VERSION', 'COMMAND_FAILED']), message: z.string().max(256),
});
export const PreviewCommandResultSchema = z.discriminatedUnion('ok', [
  z.strictObject({ version, type: z.literal('command.result'), requestId: PreviewRequestIdSchema,
    ok: z.literal(true), result: SimulatorSnapshotSchema }),
  z.strictObject({ version, type: z.literal('command.result'), requestId: PreviewRequestIdSchema,
    ok: z.literal(false), error: PreviewErrorSchema }),
]);
const stateBase = { version, snapshot: SimulatorSnapshotSchema };
const traceBase = { version, requestId: PreviewRequestIdSchema.optional(), entry: SimulatorTraceEntrySchema };
const messages = z.union([
  PreviewCommandResultSchema,
  z.strictObject({ ...stateBase, type: z.literal('preview.ready') }),
  z.strictObject({ ...stateBase, type: z.literal('scenario.changed'), requestId: PreviewRequestIdSchema.optional() }),
  z.strictObject({ ...stateBase, type: z.literal('snapshot.result'), requestId: PreviewRequestIdSchema }),
  z.strictObject({ ...traceBase, type: z.literal('sdk.call') }),
  z.strictObject({ ...traceBase, type: z.literal('sdk.result') }),
  z.strictObject({ ...traceBase, type: z.literal('sdk.event') }),
  z.strictObject({ ...traceBase, type: z.literal('sdk.error') }),
]);
export const PreviewMessageSchema = z.unknown()
  .refine((value) => withinJsonLimit(value, 10_485_760), 'Preview message exceeds data limit')
  .pipe(messages).refine((message) => !('entry' in message) || message.type === `sdk.${message.entry.type}`);
export type PreviewCommand = z.infer<typeof PreviewCommandSchema>;
export type PreviewCommandResult = z.infer<typeof PreviewCommandResultSchema>;
export type PreviewMessage = z.infer<typeof PreviewMessageSchema>;
