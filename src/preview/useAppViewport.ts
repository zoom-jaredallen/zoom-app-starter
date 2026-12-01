import { useEffect, useState, type RefObject } from 'react';

export function useAppViewport(frameRef: RefObject<HTMLIFrameElement | null>): { width: number; height: number } | null {
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);

  // Rebind after every commit so generation-based iframe replacement is observed too.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(() => {
      const { width, height } = frame.getBoundingClientRect();
      const next = { width: Math.round(width), height: Math.round(height) };
      setViewport((current) => current?.width === next.width && current.height === next.height ? current : next);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  });

  return viewport;
}
