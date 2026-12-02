import { expect, type Page } from '@playwright/test';
import { PreviewCommandSchema, type PreviewCommandResult } from '../../src/preview/protocol';
import type { PreviewRequest } from '../../src/preview/previewClient';
import type { SimulatorEvent } from '../../src/zoom/simulator/eventSchemas';
import type { SimulatorSnapshot } from '../../src/zoom/simulator/types';
import { observePreview } from './previewObserver';

export type PreviewOptions = {
  scenario?: string; view?: SimulatorSnapshot['view']; theme?: SimulatorSnapshot['theme'];
};
const drivers = new WeakMap<Page, ZoomPreviewDriver>();
export type ZoomPreviewDriver = Awaited<ReturnType<typeof createDriver>>;

async function createDriver(page: Page) {
  const observer = await observePreview(page);
  const app = page.frameLocator('[data-testid="zoom-preview-frame"]');
  const controls = () => page.getByRole('region', { name: 'Preview controls', exact: true });
  const dialog = () => page.getByRole('dialog', { name: 'Zoom simulator', exact: true });
  async function openSimulator() {
    await closeShellDiagnostics();
    if (!await dialog().isVisible()) await page.getByRole('button', { name: 'Zoom simulator', exact: true }).click();
    await expect(dialog()).toBeVisible();
  }
  async function closeSimulator() {
    if (await dialog().isVisible()) await dialog().getByRole('button', { name: 'Close Zoom simulator', exact: true }).click();
    await expect(dialog()).toBeHidden();
  }
  async function closeShellDiagnostics() {
    const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
    if (await drawer.isVisible()) await drawer.getByRole('button', { name: 'Close Simulator diagnostics' }).click();
    await expect(drawer).toBeHidden();
  }
  async function ready() {
    await observer.ready();
    await expect(page.getByTestId('zoom-preview-shell')).toHaveAttribute('data-bridge-ready', 'true');
  }
  function snapshotResult(result: PreviewCommandResult): SimulatorSnapshot {
    if (!result.ok) throw new Error(`Preview command failed (${result.error.code}): ${result.error.message}`);
    return result.result;
  }
  async function action(command: PreviewRequest, perform: () => Promise<unknown>) {
    const waiter = observer.arm({ command });
    try { await perform(); return snapshotResult(await waiter.promise); }
    catch (error) { waiter.cancel(); throw error; }
  }
  async function command(request: PreviewRequest) {
    PreviewCommandSchema.parse({ ...request, version: 1, requestId: 'driver-validation' });
    return observer.request(request);
  }
  return {
    page, app, ready, openSimulator, closeSimulator,
    lastSnapshot: observer.lastSnapshot, prepareNavigation: observer.prepareNavigation,
    async selectScenario(scenarioId: string) {
      await openSimulator();
      const control = controls().getByRole('combobox', { name: 'Scenario' });
      await expect(control).toBeEnabled();
      if (await control.inputValue() === scenarioId) return snapshotResult(await command({ type: 'snapshot.request', payload: {} }));
      return action({ type: 'scenario.select', payload: { scenarioId } }, () => control.selectOption(scenarioId));
    },
    async setView(view: SimulatorSnapshot['view']) {
      await openSimulator();
      return action({ type: 'viewport.set', payload: { view } }, () =>
        controls().getByRole('button', { name: view === 'expanded' ? 'Expanded' : 'Collapsed', exact: true }).click());
    },
    async setTheme(theme: SimulatorSnapshot['theme']) {
      await openSimulator();
      const names = { light: 'Light', dark: 'Dark', system: 'System' };
      return action({ type: 'theme.set', payload: { theme } }, () =>
        controls().getByRole('button', { name: names[theme], exact: true }).click());
    },
    async setFrameSize(size: { width: number; height: number }) {
      if (![size.width, size.height].every(value => Number.isSafeInteger(value) && value > 0)) {
        throw new Error('App frame width and height must be positive integers in CSS pixels');
      }
      await closeShellDiagnostics();
      await closeSimulator();
      const frame = page.getByTestId('zoom-preview-frame');
      await frame.evaluate((node, { width, height }) => {
        node.style.flex = 'none';
        node.style.width = `${width}px`;
        node.style.height = `${height}px`;
      }, size);
      await expect.poll(() => frame.evaluate((node: HTMLIFrameElement) => ({
        width: node.contentWindow?.innerWidth, height: node.contentWindow?.innerHeight,
      })), { message: 'Expected viewport inside the app iframe' }).toEqual(size);
      return frame;
    },
    async advance() {
      await openSimulator();
      return action({ type: 'scenario.advance', payload: {} }, () =>
        controls().getByRole('button', { name: 'Advance scenario' }).click());
    },
    async reset() {
      await openSimulator();
      return action({ type: 'scenario.reset', payload: {} }, () =>
        controls().getByRole('button', { name: 'Reset scenario' }).click());
    },
    async emit(event: SimulatorEvent) {
      return snapshotResult(await command({ type: 'event.emit', payload: event }));
    },
    async snapshot() { return snapshotResult(await command({ type: 'snapshot.request', payload: {} })); },
    async trace() { return snapshotResult(await command({ type: 'snapshot.request', payload: {} })).trace; },
    async openDiagnostics() {
      await closeShellDiagnostics();
      await closeSimulator();
      const open = app.getByRole('button', { name: 'Open debug panel' });
      if (await app.getByRole('dialog', { name: 'Debug diagnostics' }).count() === 0) await open.click();
      await expect(app.getByRole('dialog', { name: 'Debug diagnostics' })).toBeVisible();
    },
    async openShellDiagnostics(): Promise<void> {
      const drawer = page.getByRole('dialog', { name: 'Simulator diagnostics', exact: true });
      if (!await drawer.isVisible()) {
        if (await dialog().isVisible()) await dialog().getByRole('button', { name: 'Show simulator diagnostics' }).click();
        else await page.getByRole('button', { name: 'Open simulator diagnostics', exact: true }).click();
      }
      await expect(drawer).toBeVisible();
    },
    command,
    rawCommand: observer.request,
  };
}

export function getZoomPreviewDriver(page: Page) { return drivers.get(page); }

export async function initializeZoomPreviewDriver(page: Page): Promise<ZoomPreviewDriver> {
  let driver = drivers.get(page);
  if (!driver) { driver = await createDriver(page); drivers.set(page, driver); }
  return driver;
}

export async function openZoomPreview(page: Page, options: PreviewOptions = {}): Promise<ZoomPreviewDriver> {
  const driver = await initializeZoomPreviewDriver(page);
  const query = new URLSearchParams({ scenario: options.scenario ?? 'zcc-inbound-voice-active',
    view: options.view ?? 'expanded', theme: options.theme ?? 'system' });
  driver.prepareNavigation();
  const response = await page.goto(`/__zoom-preview?${query}`, { waitUntil: 'domcontentloaded' });
  expect(response?.status()).toBe(200);
  await driver.ready();
  return driver;
}
