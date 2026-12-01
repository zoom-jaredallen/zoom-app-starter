'use client';

import { useState } from 'react';
import { useZoomApp } from '@/src/zoom/useZoomApp';
import { useZoomDiagnostics } from '@/src/zoom/useZoomDiagnostics';
import { AppearanceSelect } from '@/src/ui/AppearanceSelect';

export function SurfaceApp() {
  const zoom = useZoomApp();
  const diagnostics = useZoomDiagnostics(zoom, zoom.theme);
  const [debugOpen, setDebugOpen] = useState(false);

  return (
    <main className="zoom-surface-shell" data-expanded={zoom.expanded} data-debug={zoom.configLoaded ? zoom.zoomConfig.debug : undefined}
      data-testid="zoom-surface-root">
      <section className="zoom-surface-content" aria-label="Zoom app canvas" />

      {zoom.configLoaded && zoom.zoomConfig.debug ? (
        <div className="debug-anchor">
          <button
            aria-expanded={debugOpen}
            aria-label={debugOpen ? 'Close debug panel' : 'Open debug panel'}
            className="debug-trigger"
            type="button"
            onClick={() => setDebugOpen((current) => !current)}
          >
            <DebugIcon />
          </button>

          {debugOpen ? (
            <aside aria-label="Debug diagnostics" className="debug-popover" role="dialog">
              <DebugRow label="SDK state" value={diagnostics.sdkState} />
              <DebugRow label="Surface" value={diagnostics.surface} />
              <DebugRow label="Running context" value={diagnostics.runningContext} />
              <DebugRow label="SDK config" value={diagnostics.sdkConfig} />
              <DebugRow label="SDK view signal" value={diagnostics.sdkView} />
              <DebugRow label="Legacy view heuristic" value={diagnostics.viewFallback} />
              <DebugRow label="Frame size" value={diagnostics.viewport} />
              <DebugRow label="Product layout" value={diagnostics.layout} />
              <DebugRow label="Zoom auth" value={diagnostics.zoomAuth} />
              <DebugRow label="OAuth" value={diagnostics.oauth} />
              <DebugRow label="Zoom client" value={diagnostics.zoomClient} />
              <DebugRow label="WebView" value={diagnostics.webView} />
              <DebugRow label="Unsupported APIs" value={diagnostics.unsupportedApis} />
              <DebugRow label="Theme" value={diagnostics.theme} />
              <DebugRow label="Zoom appearance" value={diagnostics.zoomTheme} />
              <AppearanceSelect theme={zoom.theme} />
              <DebugRow label="SDK package" value={diagnostics.sdkPackage} />
              <DebugRow label="SDK version" value={diagnostics.sdkVersion} />
              <DebugRow label="Template" value={diagnostics.template} />
              <DebugRow label="App build" value={diagnostics.build} />
              {diagnostics.lastError ? <DebugRow label="Last error" value={diagnostics.lastError} /> : null}
              <button className="debug-button" type="button" disabled={diagnostics.oauth === 'disabled'} onClick={zoom.probeApiSession}>
                Probe OAuth session
              </button>
            </aside>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

function DebugRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="debug-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function DebugIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="16" viewBox="0 0 16 16" width="16">
      <path d="M8 3.25v5.1" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M8 12.75h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
