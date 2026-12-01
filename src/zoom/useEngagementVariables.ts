'use client';

import { useMemo } from 'react';
import type { ZoomSurfaceContext } from './sdkContext';
import { field, stringField } from './object';

export type ZoomVariable = {
  id?: string;
  name: string;
  value?: unknown;
  type?: string;
  dataType?: string;
};

export function useEngagementVariables(context: Partial<ZoomSurfaceContext>) {
  return useMemo(() => ({
    appVariables: normalizeEngagementVariables(context.appVariables),
    engagementVariables: normalizeEngagementVariables(context.engagementVariables),
  }), [context]);
}

export function normalizeEngagementVariables(value: unknown): ZoomVariable[] {
  const variables = field(value, 'variables');
  if (!Array.isArray(variables)) {
    return [];
  }

  return variables.flatMap((item) => {
    const name = stringField(item, 'name');
    if (!name) {
      return [];
    }
    const variable: ZoomVariable = {
      name,
      value: field(item, 'value'),
    };
    const id = stringField(item, 'id');
    const type = stringField(item, 'type');
    const dataType = stringField(item, 'dataType');
    if (id) variable.id = id;
    if (type) variable.type = type;
    if (dataType) variable.dataType = dataType;
    return [variable];
  });
}
