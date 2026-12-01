'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PreviewRequest } from './previewClient';
import type { PreviewActionResult } from './previewActions';
import { createPreviewShellSession, initialPreviewShellState, type PreviewSettings } from './previewShellSession';

export type { PreviewSettings } from './previewShellSession';
export type { PreviewActionResult } from './previewActions';

export function usePreviewClient(frame: RefObject<HTMLIFrameElement | null>, initial: PreviewSettings) {
  const [state, setState] = useState(() => initialPreviewShellState(initial));
  const [generation, setGeneration] = useState(0);
  const settings = useRef(initial);
  const session = useRef<ReturnType<typeof createPreviewShellSession> | null>(null);

  useEffect(() => {
    if (!frame.current) return;
    const current = createPreviewShellSession({ iframe: frame.current, initial: settings.current,
      onChange(next) { settings.current = next.settings; setState(next); } });
    session.current = current;
    const host = frame.current.ownerDocument.defaultView!;
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      current.dispose();
      session.current = null;
      setState(initialPreviewShellState(settings.current));
      setGeneration((value) => value + 1);
    }
    host.addEventListener('pageshow', restore);
    return () => {
      host.removeEventListener('pageshow', restore);
      current.dispose();
      session.current = null;
    };
  }, [frame, generation]);

  function reload() {
    session.current?.dispose();
    session.current = null;
    setState(initialPreviewShellState(settings.current));
    setGeneration((value) => value + 1);
  }
  return { ...state, generation, reload,
    request: (command: PreviewRequest): Promise<PreviewActionResult> => session.current?.request(command) ??
      Promise.resolve({ ok: false, reason: 'unavailable', message: 'Preview app is not ready' }) };
}
