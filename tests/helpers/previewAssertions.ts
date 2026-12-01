import { expect } from '@playwright/test';
import type { ZoomPreviewDriver } from './previewDriver';
import type { SimulatorTraceEntry } from '../../src/zoom/simulator/types';

export function diagnostic(preview: ZoomPreviewDriver, label: string) {
  return preview.app.getByRole('dialog', { name: 'Debug diagnostics' }).locator('.debug-row')
    .filter({ has: preview.app.getByText(label, { exact: true }) }).locator('strong');
}

export async function expectEngagementRead(preview: ZoomPreviewDriver, id: string, state: string, after = 0) {
  await expect.poll(async () => (await preview.trace()).some((entry) => {
    if (entry.sequence <= after || entry.type !== 'result' || entry.api !== 'getEngagementStatus') return false;
    const value = entry.result as { engagementStatus?: { engagementId?: string; state?: string } };
    return value?.engagementStatus?.engagementId === id && value.engagementStatus.state === state;
  })).toBe(true);
}

export function hasVariableRead(trace: SimulatorTraceEntry[], id: string, value: string, after = 0) {
  // A dropped prefix can hide in-flight calls, so it cannot prove invocation ownership.
  if (trace[0]?.sequence !== 1) return false;
  const pending: { entry: SimulatorTraceEntry; ambiguous: boolean }[] = [];
  for (const entry of trace) {
    if (entry.api !== 'getEngagementVariableValue') continue;
    if (entry.type === 'call') {
      // Without invocation IDs, every overlapping call must remain unclaimed until all settle.
      for (const call of pending) call.ambiguous = true;
      pending.push({ entry, ambiguous: pending.length > 0 });
    } else if (entry.type === 'result' || entry.type === 'error') {
      // Errors can be duplicated; an overlapping group's completion cannot be inferred without invocation IDs.
      if (entry.type === 'error' && pending.some((call) => call.ambiguous)) return false;
      const call = pending.shift();
      if (!call || call.ambiguous || call.entry.type !== 'call' || entry.type !== 'result') continue;
      if (call.entry.sequence <= after ||
        (call.entry.args as { engagementId?: string })?.engagementId !== id) continue;
      if ((entry.result as { variables?: { value?: unknown }[] })?.variables?.some((variable) =>
        variable.value === value)) return true;
    }
  }
  return false;
}

export async function expectVariableRead(preview: Pick<ZoomPreviewDriver, 'trace'>, id: string, value: string, after = 0) {
  await expect.poll(async () => hasVariableRead(await preview.trace(), id, value, after)).toBe(true);
}
