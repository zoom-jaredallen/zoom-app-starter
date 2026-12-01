'use client';

import { useMemo } from 'react';
import type { ZoomSurfaceContext } from './sdkContext';
import { nestedString } from './object';

export function useEngagementContext(context: Partial<ZoomSurfaceContext>) {
  return useMemo(() => ({
    engagement: context.engagement,
    engagementId: getEngagementId(context),
    engagementStatus: context.engagementStatus,
  }), [context]);
}

export function getEngagementId(context: Pick<Partial<ZoomSurfaceContext>, 'engagement'>): string | undefined {
  return nestedString(context.engagement, ['engagementContext', 'engagementId'])
    ?? nestedString(context.engagement, ['engagementId']);
}
