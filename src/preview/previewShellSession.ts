import { createPreviewClient, type PreviewRequest, type PreviewSnapshot, type PreviewTraceEntry } from './previewClient';
import type { PreviewActionResult } from './previewActions';

export type { PreviewActionResult } from './previewActions';

export type PreviewSettings = { scenarioId: string; view: PreviewSnapshot['view']; theme: PreviewSnapshot['theme'] };
export type PreviewShellState = {
  settings: PreviewSettings; snapshot: PreviewSnapshot | null; trace: PreviewTraceEntry[];
  status: string; connected: boolean; busy: boolean;
  resetIdentity: number;
  lastAction?: { sequence: number; type: PreviewRequest['type']; phase: 'pending' | 'applied' | 'failed';
    event?: string; runningContext?: string; message?: string };
};
const TRACE_LIMIT = 200;
export function initialPreviewShellState(settings: PreviewSettings): PreviewShellState {
  return { settings, snapshot: null, trace: [], status: 'Connecting to app', connected: false, busy: false, resetIdentity: 0 };
}

export function createPreviewShellSession(input: {
  iframe: HTMLIFrameElement; initial: PreviewSettings; onChange: (state: PreviewShellState) => void;
}) {
  let state = initialPreviewShellState(input.initial);
  let active = true;
  let documentGeneration = 0;
  let actionSequence = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const host = input.iframe.ownerDocument.defaultView!;
  function update(patch: Partial<PreviewShellState>) {
    state = { ...state, ...patch };
    input.onChange(state);
  }
  function snapshotPatch(snapshot: PreviewSnapshot) {
    return { snapshot, trace: snapshot.trace.slice(-TRACE_LIMIT) };
  }
  function settingsFrom(snapshot: PreviewSnapshot): PreviewSettings {
    return { scenarioId: snapshot.scenarioId, view: snapshot.view, theme: snapshot.theme };
  }
  let lastUrlSettings: PreviewSettings | undefined;
  function syncUrl(settings: PreviewSettings) {
    if (lastUrlSettings?.scenarioId === settings.scenarioId &&
      lastUrlSettings.view === settings.view && lastUrlSettings.theme === settings.theme) return;
    lastUrlSettings = settings;
    const url = new URL(host.location.href);
    url.searchParams.set('scenario', settings.scenarioId);
    url.searchParams.set('view', settings.view);
    url.searchParams.set('theme', settings.theme);
    if (url.href === host.location.href) return;
    try {
      host.history.replaceState(host.history.state, '', url);
    } catch {
      // Browser history quotas must not interrupt the simulator or its acknowledgements.
    }
  }
  function acceptSnapshot(snapshot: PreviewSnapshot) {
    const settings = settingsFrom(snapshot);
    syncUrl(settings);
    update({ ...snapshotPatch(snapshot), settings, status: `Ready: ${snapshot.scenarioId}` });
  }
  function watchReadiness() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (active && !state.connected) update({ status: 'Preview app did not become ready' });
    }, 10_000);
  }
  const client = createPreviewClient({ iframe: input.iframe,
    src: `/?zoomPreview=1&scenario=${encodeURIComponent(input.initial.scenarioId)}`,
    onResetAcknowledged() { if (active) update({ resetIdentity: state.resetIdentity + 1 }); },
    onMessage(message) {
      if (message.type === 'preview.ready') {
        clearTimeout(timer);
        const generation = ++documentGeneration;
        const isCurrent = () => active && generation === documentGeneration;
        update({ ...initialPreviewShellState(state.settings), lastAction: undefined, busy: true });
        void client.request({ type: 'preview.initialize', payload: state.settings }).then((snapshot) => {
          if (!isCurrent()) return;
          acceptSnapshot(snapshot);
          update({ connected: true });
        }).catch((error: Error) => { if (isCurrent()) update({ status: error.message }); }).finally(() => {
          if (isCurrent()) update({ busy: false });
        });
      } else if ('entry' in message) {
        if (!state.trace.some((entry) => entry.sequence === message.entry.sequence &&
          entry.scenarioId === message.entry.scenarioId)) {
          update({ trace: [...state.trace, message.entry].slice(-TRACE_LIMIT) });
        }
      } else if ('snapshot' in message) {
        if (state.connected && !state.busy) acceptSnapshot(message.snapshot);
        else update(snapshotPatch(message.snapshot));
      }
    },
    onDisconnect() {
      if (!active) return;
      documentGeneration++;
      update({ ...initialPreviewShellState(state.settings), lastAction: undefined });
      watchReadiness();
    },
  });
  watchReadiness();
  function dispose() {
    active = false;
    documentGeneration++;
    clearTimeout(timer);
    host.removeEventListener('pagehide', dispose);
    client.dispose();
  }
  host.addEventListener('pagehide', dispose);

  return {
    async request(command: PreviewRequest): Promise<PreviewActionResult> {
      if (!active || !state.connected) return { ok: false, reason: 'unavailable', message: 'Preview app is not ready' };
      if (state.busy) return { ok: false, reason: 'busy', message: 'A preview action is pending' };
      const action = { sequence: ++actionSequence, type: command.type,
        ...(command.type === 'event.emit' ? { event: command.payload.event,
          ...(command.payload.event === 'onRunningContextChange' ? { runningContext: command.payload.payload.runningContext } : {}) } : {}) };
      const superseded: PreviewActionResult = { ok: false, reason: 'superseded', message: 'Preview app document changed' };
      update({ busy: true, status: 'Applying change', lastAction: { ...action, phase: 'pending' } });
      const wanted = state.settings;
      const generation = documentGeneration;
      const isCurrent = () => active && generation === documentGeneration;
      try {
        let snapshot = await client.request(command);
        if (!isCurrent()) return superseded;
        if (command.type === 'scenario.select' || command.type === 'scenario.reset') {
          if (snapshot.view !== wanted.view) snapshot = await client.request({
            type: 'viewport.set', payload: { view: wanted.view } });
          if (!isCurrent()) return superseded;
          if (snapshot.theme !== wanted.theme) snapshot = await client.request({
            type: 'theme.set', payload: { theme: wanted.theme } });
        }
        if (!isCurrent()) return superseded;
        acceptSnapshot(snapshot);
        update({ lastAction: { ...action, phase: 'applied' } });
        return { ok: true, snapshot };
      } catch (error) {
        if (!isCurrent()) return superseded;
        const message = error instanceof Error ? error.message : 'Preview command failed';
        update({ status: message, lastAction: { ...action, phase: 'failed', message } });
        return { ok: false, reason: 'failed', message };
      } finally { if (isCurrent()) update({ busy: false }); }
    },
    dispose,
  };
}
