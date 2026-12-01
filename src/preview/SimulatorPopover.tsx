import { useRef, type ReactNode, type RefObject } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { PreviewOverlay } from './PreviewOverlay';
import { PreviewControls } from './PreviewControls';
import { ZccEventControls } from './ZccEventControls';
import type { PreviewActionContext, PreviewActionResult } from './previewActions';
import type { PreviewShellState, PreviewSettings } from './previewShellSession';
import type { PreviewRequest } from './previewClient';

export function SimulatorPopover({ context, settings, lastAction, request, reload, frameRef, children, open, onOpenChange }: {
  context: PreviewActionContext; settings: PreviewSettings; lastAction: PreviewShellState['lastAction'];
  request: (command: PreviewRequest) => Promise<PreviewActionResult>; reload: () => void;
  frameRef: RefObject<HTMLIFrameElement | null>; children?: ReactNode;
  open: boolean; onOpenChange: (open: boolean) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const feedback = !lastAction ? '' : `${lastAction.event ?? lastAction.type}${lastAction.runningContext
    ? ` (${lastAction.runningContext})` : ''}: ${lastAction.phase === 'pending' ? 'Applying' :
    lastAction.phase === 'applied' ? 'Applied' : lastAction.message ?? 'Action failed'}`;
  return <>
    <span className="preview-simulator-launcher preview-icon-control">
      <button ref={triggerRef} aria-label="Zoom simulator" aria-haspopup="dialog" aria-expanded={open}
        onClick={() => onOpenChange(!open)}><SlidersHorizontal aria-hidden="true" /></button>
      <span className="preview-tooltip" role="tooltip">Zoom simulator</span>
    </span>
    <PreviewOverlay open={open} kind="simulator" label="Zoom simulator" triggerRef={triggerRef}
      frameRef={frameRef} onClose={() => onOpenChange(false)}>
      <PreviewControls settings={settings} context={context} lastAction={lastAction} request={request} reload={reload} />
      <div role="status" aria-label="Simulator action" className="preview-action-feedback">{feedback}</div>
      <ZccEventControls context={context} request={request} />
      {children}
    </PreviewOverlay>
  </>;
}
