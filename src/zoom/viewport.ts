'use client';

import { useEffect, useState } from 'react';

export type SurfaceViewport = { width: number; height: number };

/** Own-frame CSS dimensions, independent of host SDK view events or commands. */
export function observeSurfaceViewport(onChange: (viewport: SurfaceViewport) => void,
  host: Window = window,
  Observer: typeof ResizeObserver | undefined = typeof ResizeObserver === 'undefined' ? undefined : ResizeObserver) {
  let disposed = false;
  let previous: SurfaceViewport | undefined;
  const measure = () => {
    if (disposed) return;
    const width = host.innerWidth;
    const height = host.innerHeight;
    if (![width, height].every((value) => Number.isFinite(value) && value > 0)) return;
    if (previous?.width === width && previous.height === height) return;
    previous = { width, height };
    onChange(previous);
  };
  let observer: ResizeObserver | undefined;
  host.addEventListener('resize', measure);
  try {
    if (Observer) { observer = new Observer(measure); observer.observe(host.document.documentElement); }
  } catch { observer?.disconnect(); observer = undefined; }
  measure();
  return () => {
    disposed = true;
    observer?.disconnect();
    host.removeEventListener('resize', measure);
  };
}

export function useSurfaceViewport(): SurfaceViewport {
  const [viewport, setViewport] = useState<SurfaceViewport>({ width: 0, height: 0 });
  useEffect(() => observeSurfaceViewport(setViewport), []);
  return viewport;
}
