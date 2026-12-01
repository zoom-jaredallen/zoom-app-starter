import { useEffect, useEffectEvent, type RefObject } from 'react';

export function useOverlayLifecycle({ open, dialogRef, triggerRef, frameRef, onClose }: {
  open: boolean; dialogRef: RefObject<HTMLDialogElement | null>;
  triggerRef: RefObject<HTMLButtonElement | null>; frameRef: RefObject<HTMLIFrameElement | null>;
  onClose: () => void;
}) {
  const close = useEffectEvent(onClose);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const document = dialog.ownerDocument;
    const host = document.defaultView!;
    const trigger = triggerRef.current;
    const breakpoint = host.matchMedia('(max-width: 640px)');
    let modal = breakpoint.matches;
    let restoreFocus = true;
    let frame: HTMLIFrameElement | null = null;
    let frameDocument: Document | null = null;
    function dismiss(restore = true) { restoreFocus = restore; close(); }
    function focusable() {
      return [...dialog!.querySelectorAll<HTMLElement>(
        'button:not(:disabled), select:not(:disabled), input:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex], [contenteditable="true"]')]
        .filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
    }
    function show() {
      const active = document.activeElement;
      if (dialog!.open) dialog!.close();
      modal = breakpoint.matches;
      dialog!.setAttribute('aria-modal', String(modal));
      if (modal) dialog!.showModal(); else dialog!.show();
      if (active instanceof HTMLElement && dialog!.contains(active)) active.focus();
    }
    function outside(event: PointerEvent) {
      if (modal || dialog!.contains(event.target as Node) || trigger?.contains(event.target as Node)) return;
      dismiss(false);
    }
    function iframeOutside() { if (!modal) dismiss(false); }
    function containFocus(event: FocusEvent) {
      if (modal && !dialog!.contains(event.target as Node)) focusable()[0]?.focus();
    }
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); dismiss(); }
      if (!modal || event.key !== 'Tab') return;
      const targets = focusable();
      const first = targets[0];
      const last = targets.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    function cancel(event: Event) { event.preventDefault(); dismiss(); }
    function detachDocument() {
      frameDocument?.removeEventListener('pointerdown', iframeOutside, true);
      frameDocument?.removeEventListener('keydown', keydown);
      frameDocument?.removeEventListener('focusin', containFocus);
      frameDocument = null;
    }
    function attachDocument() {
      detachDocument();
      // The server-authorized app is same-origin; navigation may temporarily remove access.
      try { frameDocument = frame?.contentDocument ?? null; } catch { return; }
      frameDocument?.addEventListener('pointerdown', iframeOutside, true);
      frameDocument?.addEventListener('keydown', keydown);
      frameDocument?.addEventListener('focusin', containFocus);
    }
    function attachFrame() {
      if (frame !== frameRef.current) {
        frame?.removeEventListener('load', attachDocument);
        detachDocument();
        frame = frameRef.current;
        frame?.addEventListener('load', attachDocument);
      }
      attachDocument();
    }
    show();
    focusable()[0]?.focus();
    attachFrame();
    // Reload replaces the iframe; ordinary layout and breakpoint changes leave it mounted.
    const observer = new MutationObserver(attachFrame);
    const frameParent = frameRef.current?.parentElement;
    if (frameParent) observer.observe(frameParent, { childList: true });
    breakpoint.addEventListener('change', show);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', containFocus);
    dialog.addEventListener('cancel', cancel);
    return () => {
      observer.disconnect();
      frame?.removeEventListener('load', attachDocument);
      detachDocument();
      breakpoint.removeEventListener('change', show);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('focusin', containFocus);
      dialog.removeEventListener('cancel', cancel);
      const ownsFocus = dialog.contains(document.activeElement) || document.activeElement === document.body;
      dialog.close();
      // A replacement overlay may already own focus when this effect cleans up.
      if (restoreFocus && ownsFocus && !document.querySelector('dialog[open]')) trigger?.focus();
    };
  }, [open, dialogRef, triggerRef, frameRef]);
}
