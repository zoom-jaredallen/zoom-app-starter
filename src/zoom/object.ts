export function field(value: unknown, key: string): unknown {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  return (value as Record<string, unknown>)[key];
}

export function stringField(value: unknown, key: string): string | undefined {
  const next = field(value, key);
  return typeof next === 'string' && next ? next : undefined;
}

export function nestedString(value: unknown, path: string[]): string | undefined {
  let current = value;
  for (const key of path) {
    current = field(current, key);
  }
  return typeof current === 'string' && current ? current : undefined;
}
