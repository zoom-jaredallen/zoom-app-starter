import { test, expect } from './helpers/pwaTest';
import { installPwaFixture, openPwaFixture, resizePwaFrame } from './helpers/pwaFixture';
import { expectPrimaryWorkspace } from './helpers/previewLayout';

for (const sdk of ['missing', 'unsupported', 'stale'] as const) {
  test(`container layout and calculator state survive PWA resizing with ${sdk} onExpandApp`, async ({ page, baseURL }, info) => {
    await installPwaFixture(page, baseURL!, { sdk });
    const app = await openPwaFixture(page);
    const root = app.getByTestId('pwa-calculator');
    const input = app.getByRole('textbox', { name: 'Expression' });
    const result = app.getByRole('status', { name: 'Result' });
    const calculate = app.getByRole('button', { name: 'Calculate', exact: true });
    const clear = app.getByRole('button', { name: 'Clear', exact: true });
    const angle = app.getByRole('button', { name: 'Angle unit' });
    const scientific = app.getByRole('group', { name: 'Scientific controls' });
    const frame = page.getByTestId('zoom-preview-frame');
    const identity = await root.getAttribute('data-identity');
    await input.fill('7 × 6');
    await input.press('Enter');
    await expect(result).toHaveText('42');
    await expect(scientific).toBeHidden();
    const child = page.frames().find((candidate) => candidate.parentFrame() === page.mainFrame())!;
    if (sdk === 'stale') {
      await child.evaluate(() => (window as unknown as { __pwaSdk: {
        emit(action: string, timestamp: number): void } }).__pwaSdk.emit('collapse', 100));
      await expect(root).toHaveAttribute('data-view-source', 'sdk');
      await expect(root).toHaveAttribute('data-view', 'collapsed');
    }
    if (sdk === 'unsupported') {
      await expect(root).toHaveAttribute('data-unsupported', /onExpandApp/);
      expect(await child.evaluate(() => (window as unknown as { __pwaSdk: { trace: string[] } })
        .__pwaSdk.trace)).not.toContain('onExpandApp');
    }
    // Suppress browser resize delivery to runtime listeners. ResizeObserver must still measure the frame.
    await child.evaluate(() => {
      const counts = { suppressed: 0, delivered: 0 };
      Object.assign(window, { __pwaResize: counts });
      window.addEventListener('resize', (event) => { counts.suppressed++; event.stopImmediatePropagation(); }, true);
      window.addEventListener('resize', () => { counts.delivered++; });
    });
    for (const width of [479, 480, 560, 390, 320]) {
      await resizePwaFrame(page, width, 340);
      await expect(root).toHaveAttribute('data-width', String(width));
      await expect(root).toHaveAttribute('data-height', '340');
      if (width >= 480) await expect(scientific).toBeVisible();
      else await expect(scientific).toBeHidden();
      if (sdk === 'stale' && width === 480) {
        await child.evaluate(() => (window as unknown as { __pwaSdk: {
          emit(action: string, timestamp: number): void } }).__pwaSdk.emit('collapse', 99));
        await expect(scientific).toBeVisible();
      }
      await expect(input).toHaveValue('7 × 6');
      await expect(input).toBeFocused();
      await expect(result).toHaveText('42');
      await expect(angle).toHaveText('DEG');
      await expect(root).toHaveAttribute('data-identity', identity!);
      await expectPrimaryWorkspace(page, [input, result, calculate, clear, angle], frame);
      expect(await root.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      if (sdk === 'stale') await expect(root).toHaveAttribute('data-view', 'collapsed');
      await frame.screenshot({ path: info.outputPath(`pwa-${sdk}-${width}.png`) });
    }
    const counts = await child.evaluate(() => (window as unknown as {
      __pwaResize: { suppressed: number; delivered: number } }).__pwaResize);
    expect(counts.suppressed).toBeGreaterThan(0);
    expect(counts.delivered).toBe(0);
    await resizePwaFrame(page, 480);
    await expect(scientific).toBeVisible();
    await input.fill('30');
    await app.getByRole('button', { name: 'sin', exact: true }).click();
    await calculate.click();
    await expect(result).toHaveText('0.5');
    await angle.click();
    await input.fill('sin(pi/2)');
    await input.press('Enter');
    await expect(result).toHaveText('1');
    for (const width of [320, 480]) {
      await resizePwaFrame(page, width);
      await expect(root).toHaveAttribute('data-width', String(width));
      await expect(input).toHaveValue('sin(pi/2)');
      await expect(input).toBeFocused();
      await expect(result).toHaveText('1');
      await expect(angle).toHaveText('RAD');
      await expectPrimaryWorkspace(page, [input, result, calculate, clear, angle], frame);
    }
  });
}
