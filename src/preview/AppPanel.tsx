import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2, PanelsTopLeft, RotateCw, X } from 'lucide-react';
import type { PreviewActionResult, PreviewSettings } from './usePreviewClient';
import type { PreviewRequest } from './previewClient';
import './appPanel.css';

export function AppPanel({ view, disabled, hidden, onClose, onReopen, onReload, request, children }: {
  view: PreviewSettings['view']; disabled: boolean; hidden: boolean;
  onClose: () => void; onReopen: () => void; onReload: () => void;
  request: (command: PreviewRequest) => Promise<PreviewActionResult>; children: ReactNode;
}) {
  const reopen = useRef<HTMLButtonElement>(null);
  const expand = useRef<HTMLButtonElement>(null);
  const reloadControl = useRef<HTMLButtonElement>(null);
  const previousHidden = useRef(hidden);
  const [error, setError] = useState('');
  const expanded = view === 'expanded';
  const label = expanded ? 'Collapse app' : 'Expand app';
  const Icon = expanded ? Minimize2 : Maximize2;

  useEffect(() => {
    if (previousHidden.current === hidden) return;
    previousHidden.current = hidden;
    if (hidden) reopen.current?.focus();
    else (expand.current?.disabled ? reloadControl.current : expand.current)?.focus();
  }, [hidden]);

  async function toggleView() {
    setError('');
    const result = await request({ type: 'viewport.set', payload: { view: expanded ? 'collapsed' : 'expanded' } });
    if (!result.ok) setError(result.message);
  }

  return <section className="app-panel" data-testid="zoom-app-panel" data-app-hidden={hidden}>
    <div className="app-panel-reopen" hidden={!hidden}>
      <button ref={reopen} aria-label="Reopen app" title="Reopen app" onClick={onReopen}>
        <PanelsTopLeft aria-hidden="true" />
      </button>
    </div>
    <section className="app-panel-content" aria-label="App viewport" hidden={hidden} inert={hidden}>
      <header className="app-panel-heading">
        <PanelsTopLeft className="app-panel-icon" aria-hidden="true" /><h2>Zoom App</h2>
        <div className="app-panel-actions">
          <button ref={expand} aria-label={label} title={label} disabled={disabled} onClick={() => void toggleView()}>
            <Icon aria-hidden="true" />
          </button>
          <button ref={reloadControl} aria-label="Reload app" title="Reload app" onClick={() => { setError(''); onReload(); }}>
            <RotateCw aria-hidden="true" />
          </button>
          <button aria-label="Close app" title="Close app" onClick={onClose}><X aria-hidden="true" /></button>
        </div>
      </header>
      {error ? <div className="app-panel-error" role="status">{error}</div> : null}
      <div className="preview-stage">{children}</div>
    </section>
  </section>;
}
