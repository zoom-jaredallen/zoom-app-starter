import { useRef, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { useOverlayLifecycle } from './useOverlayLifecycle';

export function PreviewOverlay({ open, kind, label, triggerRef, frameRef, onClose, children }: {
  open: boolean; kind: 'simulator' | 'diagnostics'; label: string;
  triggerRef: RefObject<HTMLButtonElement | null>; frameRef: RefObject<HTMLIFrameElement | null>;
  onClose: () => void; children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useOverlayLifecycle({ open, dialogRef, triggerRef, frameRef, onClose });
  return <dialog ref={dialogRef} className="preview-overlay" data-overlay-kind={kind} aria-label={label}>
    <header className="preview-overlay-heading">
      <h2>{label}</h2>
      <span className="preview-icon-control">
        <button aria-label={`Close ${label}`} onClick={onClose}><X aria-hidden="true" /></button>
        <span className="preview-tooltip" role="tooltip">Close {label}</span>
      </span>
    </header>
    <div className="preview-overlay-content">{children}</div>
  </dialog>;
}
