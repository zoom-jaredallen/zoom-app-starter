import { expect, type Locator, type Page } from '@playwright/test';

export async function expectLayout(page: Page, preset: number) {
  const frame = page.getByTestId('zoom-preview-frame');
  const stage = page.getByRole('region', { name: 'App viewport', exact: true });
  const available = (await stage.boundingBox())!.width;
  await expect.poll(async () => (await frame.boundingBox())?.width).toBe(Math.min(preset, available));
  const box = (await frame.boundingBox())!;
  expect(box.height).toBeGreaterThan(0);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(await frame.evaluate((element) => getComputedStyle(element).transform)).toBe('none');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
}

export async function expectReachableActions(page: Page, container: Locator) {
  for (const action of await container.locator('button:enabled:visible, select:enabled:visible, textarea:enabled:visible, summary:visible').all()) {
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport();
    expect(await action.evaluate((element) => {
      const box = element.getBoundingClientRect();
      let parent = element.parentElement;
      while (parent) {
        if (/(auto|scroll|hidden)/.test(getComputedStyle(parent).overflowY)) {
          const bounds = parent.getBoundingClientRect();
          if (box.top < bounds.top - 1 || box.bottom > bounds.bottom + 1) return false;
        }
        parent = parent.parentElement;
      }
      return true;
    }), 'action must be reachable within its own scroll areas').toBe(true);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  }
}

type Point = { x: number; y: number };

function blockers(target: Element, points: Point[]) {
  return points.flatMap(({ x, y }) => {
    const hit = target.ownerDocument.elementFromPoint(x, y);
    if (target.contains(hit)) return [];
    let blocker = 'outside viewport';
    if (hit) {
      const label = hit.getAttribute('aria-label') ?? hit.getAttribute('data-testid');
      blocker = [hit.localName, hit.id && `#${hit.id}`, ...Array.from(hit.classList, c => `.${c}`)].join('');
      if (label) blocker += ` (${label})`;
    }
    return [{ x, y, blocker }];
  });
}

// Critical outputs and actions must fit simultaneously, without auto-scrolling to make a test pass.
export async function expectPrimaryWorkspace(page: Page, elements: Locator[], iframe?: Locator) {
  expect(page.viewportSize()).not.toBeNull();
  for (const element of elements) {
    await expect(element).toBeVisible();
    await expect(element).toBeInViewport({ ratio: 1, timeout: 2000 });
    const points = await element.evaluate((node) => {
      const box = node.getBoundingClientRect();
      const midX = box.left + box.width / 2, midY = box.top + box.height / 2;
      // Edge midpoints stay inside rounded controls; bounding-box corners may be outside their shape.
      const points = [[midX, midY], [midX, box.top + 2], [midX, box.bottom - 2],
        [box.left + 2, midY], [box.right - 2, midY]];
      return points.map(([x, y]) => ({ x, y }));
    });
    expect(await element.evaluate(blockers, points), `Inside the app iframe, checking ${element}`).toEqual([]);
    if (iframe) {
      const box = (await iframe.boundingBox())!;
      const hostPoints = points.map(({ x, y }) => ({ x: box.x + x, y: box.y + y }));
      expect(await iframe.evaluate(blockers, hostPoints), `In the simulator host, checking ${element}`).toEqual([]);
    }
  }
}

export async function expectChromePixels(page: Page, screenshot: Buffer) {
  const topbar = (await page.locator('.desktop-topbar').boundingBox())!;
  const stage = (await page.getByRole('region', { name: 'App viewport', exact: true }).boundingBox())!;
  const samples = await page.evaluate(async ({ png, points }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return points.map(([x, y]) => [...context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data]);
  }, { png: screenshot.toString('base64'), points: [
    [topbar.x + 2, topbar.y + 2], [stage.x + stage.width - 2, stage.y + stage.height - 2],
  ] });
  expect(samples[0]).toEqual([13, 107, 222, 255]);
  expect(samples[1][3]).toBe(255);
  expect(samples[1]).not.toEqual(samples[0]);
}
