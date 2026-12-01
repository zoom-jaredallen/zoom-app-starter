import { expect } from '@playwright/test';
import { bundleHarness } from './bundleHarness';
import { createZoomSdkSimulator } from '../../src/zoom/simulator/createSimulator';
import { getZoomPreviewScenario } from '../../src/zoom/simulator/scenarios';

type Binding = (source: { frame: typeof main }, direction: unknown, data: unknown) => void;
const main = { parentFrame: () => null };
type Route = { request(): { url(): string; method(): string }; abort(reason: string): Promise<void>;
  continue(): Promise<void> };
type Attachment = { body?: Buffer; path?: string; contentType: string };
type Info = { title: string; status: string; expectedStatus: string;
  outputPath(name: string): string; attach(name: string, data: Attachment): Promise<void> };
type Fixture = [(deps: unknown, provide: (value: unknown) => Promise<void>, info: Info) => Promise<void>, { auto: boolean }];

export async function previewFixtureHarness() {
  let report: Binding | undefined;
  let route: ((value: Route) => Promise<void>) | undefined;
  let fixtures: Record<string, Fixture> = {};
  let afterEach: ((deps: unknown, info: Info) => Promise<void>) | undefined;
  let failSnapshot = false;
  let failObserver = false;
  let pageError: ((error: Error) => void) | undefined;
  let screenshots = 0;
  const hiddenLocator = { isVisible: async () => false, getByRole: () => hiddenLocator };
  const controller = createZoomSdkSimulator({ scenario: getZoomPreviewScenario('zcc-inbound-voice-active') });
  await controller.sdk.config({ version: '0.16', capabilities: ['getEngagementContext'] });
  const snapshot = controller.snapshot();
  controller.dispose();
  const attachments = new Map<string, Attachment>();
  const files = new Map<string, Buffer>();
  const info: Info = { title: 'fixture harness', status: 'passed', expectedStatus: 'passed',
    outputPath: (name) => name,
    async attach(name, data) { attachments.set(name, data); } };
  const page = {
    on(_event: string, listener: (error: Error) => void) { pageError = listener; },
    isClosed: () => false,
    async screenshot() { screenshots += 1; },
    async exposeBinding(_name: string, listener: Binding) {
      if (failObserver) throw new Error('Synthetic observer setup failure');
      report = listener;
    },
    async addInitScript() {},
    mainFrame: () => main,
    frameLocator: () => ({ getByRole: () => hiddenLocator }),
    getByRole: () => hiddenLocator,
    getByTestId: () => ({ screenshot: async () => { screenshots += 1; } }),
    async evaluate(_callback: unknown, command: { requestId: string }) {
      report?.({ frame: main }, 'reply', { version: 1, type: 'command.result',
        requestId: command.requestId, ...(failSnapshot
          ? { ok: false, error: { code: 'COMMAND_FAILED', message: 'Synthetic failure' } }
          : { ok: true, result: snapshot }) });
    },
  };
  const context = { async route(_pattern: string, handler: typeof route) { route = handler; } };
  await bundleHarness('tests/helpers/previewTest.ts', {
    'node:fs/promises': `export const writeFile = globalThis.__writeFile;`,
    '@playwright/test': `export const expect = globalThis.__expect;
      export const test = { extend(fixtures) { globalThis.__capture(fixtures);
        return { afterEach(callback) { globalThis.__afterEach(callback); } }; } };`,
  }, { __writeFile: async (path: string, body: Buffer) => { files.set(path, body); },
    __expect: (value: unknown, message?: string) => value === hiddenLocator ? { toBeHidden: async () => {} } : expect(value, message),
    __capture: (value: typeof fixtures) => { fixtures = value; },
    __afterEach: (value: typeof afterEach) => { afterEach = value; } });
  return {
    attachments, files, info, snapshot, initialized: () => !!report, screenshots: () => screenshots,
    pageError() { pageError?.(new Error('Synthetic browser exception')); },
    failSnapshot() { failSnapshot = true; },
    failObserver() { failObserver = true; },
    navigate() { report?.({ frame: main }, 'reply', { version: 1, type: 'preview.ready', snapshot }); },
    async request(url: string) {
      let action = '';
      await route!({ request: () => ({ url: () => url, method: () => 'GET' }),
        abort: async () => { action = 'blocked'; }, continue: async () => { action = 'continued'; } });
      return action;
    },
    async run(body: () => Promise<void>) {
      const automatic = Object.values(fixtures).filter((fixture) => Array.isArray(fixture) && fixture[1]?.auto);
      const provide = async (index: number): Promise<void> => {
        if (index < automatic.length) await automatic[index][0]({ page, context }, () => provide(index + 1), info);
        else { await body(); await afterEach?.({ page }, info); }
      };
      await provide(0);
    },
  };
}
