import type { z } from 'zod';
import { SimulatorEventSchema, type SimulatorEvent } from '../zoom/simulator/eventSchemas';

type PreviewEvent = Exclude<SimulatorEvent, { event: 'onEngagementVariableValueChange' }> | {
  event: 'onEngagementVariableValueChange';
  payload: { timestamp: number; variables: { id: string; name?: string; value: unknown }[] };
};

// JSON is validated at runtime; unknown values avoid recursive Playwright transport types.
export const PreviewEventSchema: z.ZodType<PreviewEvent> = SimulatorEventSchema;
