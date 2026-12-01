import { test as base, expect } from './previewTest';
import { installPreviewInteractionFixture } from './previewInteractionFixture';
import { PreviewCommandSchema, PreviewCommandResultSchema, type PreviewCommand,
  type PreviewCommandResult } from '../../src/preview/protocol';
import type { ZoomPreviewDriver } from './previewDriver';

export { expect };
export type ZccTraffic = { commands: PreviewCommand[]; results: PreviewCommandResult[] };
export const test = base.extend<{ zccTraffic: ZccTraffic }>({
  zccTraffic: [async ({ page }, provide) => {
    const traffic: ZccTraffic = { commands: [], results: [] };
    await installPreviewInteractionFixture(page);
    await page.exposeBinding('__pwZccTraffic', ({ frame }, direction: unknown, data: unknown) => {
      if (direction === 'command' && frame.parentFrame() === page.mainFrame()) {
        const parsed = PreviewCommandSchema.safeParse(data);
        if (parsed.success) traffic.commands.push(parsed.data);
      } else if (direction === 'reply' && frame === page.mainFrame()) {
        const parsed = PreviewCommandResultSchema.safeParse(data);
        if (parsed.success) traffic.results.push(parsed.data);
      }
    });
    await page.addInitScript(() => {
      window.addEventListener('message', (event) => {
        if (event.origin !== location.origin) return;
        const top = parent === window;
        const source = top ? document.querySelector<HTMLIFrameElement>('[data-testid="zoom-preview-frame"]')?.contentWindow : parent;
        if (event.source !== source) return;
        const report = (window as unknown as Record<string,
          (direction: string, data: unknown) => Promise<void>>).__pwZccTraffic;
        void report(top ? 'reply' : 'command', event.data).catch(() => undefined);
      });
    });
    await provide(traffic);
  }, { auto: true }],
});

export async function zccAction(preview: ZoomPreviewDriver, traffic: ZccTraffic, perform: () => Promise<unknown>) {
  const count = traffic.commands.length;
  await perform();
  await expect.poll(() => traffic.commands.slice(count).some((command) => command.type === 'event.emit')).toBe(true);
  const command = traffic.commands.slice(count).find((command) => command.type === 'event.emit')!;
  await expect.poll(() => traffic.results.some((result) => result.requestId === command.requestId)).toBe(true);
  const result = traffic.results.find((result) => result.requestId === command.requestId)!;
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error.message);
  await preview.ready();
  return { command, snapshot: result.result };
}

export function variableOutput(preview: ZoomPreviewDriver) {
  return preview.app.getByLabel('Engagement variables');
}

export async function expectVariables(preview: ZoomPreviewDriver, value: unknown) {
  await expect(variableOutput(preview)).toHaveText(JSON.stringify([
    { name: 'Customer tier', value, id: 'synthetic-tier' },
  ]));
}
