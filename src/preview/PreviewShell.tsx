'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FlaskConical, Logs } from 'lucide-react';
import { BUILT_IN_ZOOM_SCENARIOS } from '../zoom/simulator/scenarios';
import { SimulatorPopover } from './SimulatorPopover';
import { SimulatorEventLog } from './SimulatorEventLog';
import { DiagnosticsDrawer } from './DiagnosticsDrawer';
import { DesktopChrome } from './DesktopChrome';
import { ContactCenterWorkspace } from './ContactCenterWorkspace';
import { AppPanel } from './AppPanel';
import { useAppViewport } from './useAppViewport';
import { usePreviewClient, type PreviewSettings } from './usePreviewClient';
import './preview.css';
import './desktop.css';
import './overlay.css';
import './diagnostics.css';

export function PreviewShell({ initialScenarioId = 'zcc-inbound-voice-active',
  initialView = 'expanded', initialTheme = 'system' }: {
  initialScenarioId?: string; initialView?: PreviewSettings['view']; initialTheme?: PreviewSettings['theme'];
}) {
  const [initial] = useState<PreviewSettings>(() => ({
    scenarioId: Object.hasOwn(BUILT_IN_ZOOM_SCENARIOS, initialScenarioId)
      ? initialScenarioId : 'zcc-inbound-voice-active',
    view: initialView, theme: initialTheme,
  }));
  const frame = useRef<HTMLIFrameElement>(null);
  const preview = usePreviewClient(frame, initial);
  const viewport = useAppViewport(frame);
  const [appHidden, setAppHidden] = useState(false);
  const [notice, setNotice] = useState('');
  const [overlay, setOverlay] = useState<'simulator' | 'diagnostics' | null>(null);
  const diagnosticsTrigger = useRef<HTMLButtonElement>(null);
  const { settings, snapshot, trace, status, connected, busy, generation, lastAction, resetIdentity, request, reload } = preview;

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-theme');
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    return () => {
      if (previous === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', previous);
    };
  }, [settings.theme]);

  const style = { '--preview-width': settings.view === 'collapsed' ? '390px' : '720px' } as CSSProperties;
  async function clearTrace() {
    const result = await request({ type: 'trace.clear', payload: {} });
    setNotice(result.ok ? 'Trace cleared' : 'Trace clear failed');
  }
  return <main className="preview-shell" data-testid="zoom-preview-shell" data-bridge-ready={connected && !busy} style={style}>
    <header className="preview-header">
      <h1>Zoom App preview</h1>
      <span className="preview-simulation"><FlaskConical aria-hidden="true" />Simulated Zoom environment</span>
    </header>
    <div className="preview-status" role="status" aria-live="polite" data-testid="zoom-preview-status">
      {status}
      {notice ? <span className="preview-sdk-status">{notice}</span> : null}
      {snapshot ? <span className="preview-sdk-status">SDK: {snapshot.configState.status}</span> : null}
      {viewport ? <span className="preview-sdk-status" data-testid="zoom-app-viewport-size">
        {viewport.width} x {viewport.height}
      </span> : null}
    </div>
    <div className="preview-workspace">
      <DesktopChrome view={settings.view} workspace={
        <ContactCenterWorkspace context={{ snapshot, connected, busy }} request={request} />
      }>
        <AppPanel view={settings.view} disabled={!connected || busy} hidden={appHidden}
          onClose={() => setAppHidden(true)} onReopen={() => setAppHidden(false)} onReload={reload} request={request}>
          <iframe key={generation} ref={frame} src="about:blank" title="Zoom App preview"
            data-testid="zoom-preview-frame" sandbox="allow-scripts allow-same-origin" />
        </AppPanel>
      </DesktopChrome>
    </div>
    <footer className="preview-tool-dock" role="group" aria-label="Preview tools">
      <SimulatorPopover context={{ snapshot, connected, busy, resetIdentity }} settings={settings} lastAction={lastAction}
        open={overlay === 'simulator'} onOpenChange={(open) => setOverlay(open ? 'simulator' : null)}
        request={async (command) => { setNotice(''); return request(command); }}
        reload={() => { setNotice(''); reload(); }} frameRef={frame}>
        <div className="preview-diagnostics">
          <SimulatorEventLog compact trace={trace} clear={() => void clearTrace()} disabled={!connected || busy} />
        </div>
        <div className="preview-diagnostics-link"><button onClick={() => setOverlay('diagnostics')}>
          <Logs aria-hidden="true" />Show simulator diagnostics
        </button></div>
      </SimulatorPopover>
      <span className="preview-diagnostics-launcher preview-icon-control">
        <button ref={diagnosticsTrigger} aria-label="Open simulator diagnostics" aria-haspopup="dialog"
          aria-expanded={overlay === 'diagnostics'} onClick={() => setOverlay('diagnostics')}>
          <Logs aria-hidden="true" />
        </button>
        <span className="preview-tooltip" role="tooltip">Open simulator diagnostics</span>
      </span>
    </footer>
    <DiagnosticsDrawer open={overlay === 'diagnostics'} onClose={() => setOverlay(null)}
      triggerRef={diagnosticsTrigger} frameRef={frame} trace={trace} snapshot={snapshot}
      lastAction={lastAction} viewport={viewport} disabled={!connected || busy}
      clear={() => void clearTrace()} announce={setNotice} />
  </main>;
}

export default PreviewShell;
