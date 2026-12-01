import type { RefObject } from 'react';
import { PreviewOverlay } from './PreviewOverlay';
import { PreviewTimeline } from './PreviewTimeline';
import type { PreviewSnapshot, PreviewTraceEntry } from './previewClient';
import type { PreviewShellState } from './previewShellSession';

export function DiagnosticsDrawer({ open, onClose, triggerRef, frameRef, trace, snapshot,
  lastAction, viewport, disabled, clear, announce }: {
  open: boolean; onClose: () => void; triggerRef: RefObject<HTMLButtonElement | null>;
  frameRef: RefObject<HTMLIFrameElement | null>; trace: PreviewTraceEntry[];
  snapshot: PreviewSnapshot | null; lastAction: PreviewShellState['lastAction'];
  viewport: { width: number; height: number } | null; disabled: boolean;
  clear: () => void; announce: (message: string) => void;
}) {
  return <PreviewOverlay open={open} kind="diagnostics" label="Simulator diagnostics"
    triggerRef={triggerRef} frameRef={frameRef} onClose={onClose}>
    {open ? <>
      <div className="preview-diagnostics-context">
        <output aria-label="App viewport size">{viewport ? `${viewport.width} x ${viewport.height}` : 'Unavailable'}</output>
        <div role="status" aria-label="Last simulator command" data-phase={lastAction?.phase}>
          {lastAction ? `${lastAction.type}: ${lastAction.phase}${lastAction.message ? ` (${lastAction.message})` : ''}` : 'No simulator command'}
        </div>
      </div>
      <PreviewTimeline trace={trace} snapshot={snapshot} disabled={disabled} clear={clear} announce={announce} />
    </> : null}
  </PreviewOverlay>;
}
