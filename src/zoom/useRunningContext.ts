'use client';

import { useMemo } from 'react';
import type { ZoomSurfaceContext } from './sdkContext';
import { nestedString, stringField } from './object';

type RunningContextInput = {
  runningContext?: unknown;
  config?: unknown;
};

export function useRunningContext(context: Partial<ZoomSurfaceContext>) {
  return useMemo(() => {
    const value = getRunningContextValue(context);
    return { value, inContactCenter: value === 'inContactCenter' };
  }, [context]);
}

export function getRunningContextValue(context: RunningContextInput): string {
  return stringField(context.runningContext, 'context') ?? stringField(context.runningContext, 'runningContext') ??
    nestedString(context.config, ['runningContext']) ?? 'unknown';
}
