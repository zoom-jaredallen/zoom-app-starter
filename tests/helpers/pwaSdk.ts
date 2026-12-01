import type { Page } from '@playwright/test';

export type PwaSdkMode = 'missing' | 'unsupported' | 'stale';

export async function installPwaNativeConfig(page: Page) {
  await page.route('**/api/zoom/config', (route) => route.fulfill({ contentType: 'application/json',
    body: JSON.stringify({ mockMode: false, previewMode: false, debug: false }) }));
}

export async function installPwaSdk(page: Page, mode: PwaSdkMode) {
  await installPwaNativeConfig(page);
  await page.addInitScript((mode) => {
    if (parent === window) return;
    let expand: ((event: unknown) => void) | undefined;
    const trace: string[] = [];
    const unsupportedApis = mode === 'unsupported' ? ['onExpandApp', 'onRunningContextChange'] : [];
    const sdk = {
      config: async () => { trace.push('config'); return { runningContext: 'inContactCenter', unsupportedApis }; },
      getSupportedJsApis: async () => ({ supportedApis: ['getUserContext', 'getRunningContext',
        ...(mode === 'stale' ? ['onExpandApp'] : [])] }),
      getUserContext: async () => ({ screenName: 'Synthetic Agent', status: 'authorized' }),
      getRunningContext: async () => ({ context: 'inContactCenter' }),
      onAuthorized() {}, onMyUserContextChange() {}, onRunningContextChange() {},
      removeEventListener(_name: string, handler: unknown) { if (expand === handler) expand = undefined; },
    };
    if (mode !== 'missing') Object.assign(sdk, {
      onExpandApp(handler: (event: unknown) => void) {
        trace.push('onExpandApp');
        if (mode === 'unsupported') throw new Error('Unsupported API must not be subscribed');
        expand = handler;
      },
    });
    Object.assign(window, { zoomSdk: sdk, __pwaSdk: {
      trace, emit(action: string, timestamp: number) { expand?.({ action, timestamp }); },
    } });
  }, mode);
}

export async function blockPwaStorage(page: Page, kind: 'getter' | 'methods') {
  await page.addInitScript((kind) => {
    if (parent === window) return;
    const denied = () => { throw new DOMException('Synthetic storage denial', 'SecurityError'); };
    if (kind === 'getter') Object.defineProperty(window, 'localStorage', { get: denied });
    else for (const method of ['getItem', 'setItem', 'removeItem']) {
      Object.defineProperty(Storage.prototype, method, { value: denied });
    }
  }, kind);
}
