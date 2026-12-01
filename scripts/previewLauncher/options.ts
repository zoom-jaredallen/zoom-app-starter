export interface PreviewOptions {
  scenario: string;
  view: 'expanded' | 'collapsed';
  theme: 'light' | 'dark' | 'system';
  port: number;
  explicitPort: boolean;
  open: boolean;
}

export function parseOptions(args: string[], scenarioIds: readonly string[]): PreviewOptions {
  const values: Record<string, string> = {};
  const seen = new Set<string>();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index];
    if (!['--scenario', '--view', '--theme', '--port', '--open'].includes(flag)) {
      throw new Error(`Unknown launcher argument: ${flag}`);
    }
    if (seen.has(flag)) throw new Error(`Duplicate launcher argument: ${flag}`);
    seen.add(flag);
    if (flag === '--open') continue;
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
    values[flag] = value;
  }
  const scenario = values['--scenario'] ?? 'zcc-inbound-voice-active';
  if (!scenarioIds.includes(scenario)) throw new Error(`Unknown Zoom preview scenario: ${scenario}`);
  const view = values['--view'] ?? 'expanded';
  if (view !== 'expanded' && view !== 'collapsed') throw new Error(`Invalid preview view: ${view}`);
  const theme = values['--theme'] ?? 'system';
  if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
    throw new Error(`Invalid preview theme: ${theme}`);
  }
  const portValue = values['--port'] ?? '3030';
  const port = Number(portValue);
  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid preview port: ${portValue}; expected an integer from 1 to 65535`);
  }
  return { scenario, view, theme, port, explicitPort: seen.has('--port'), open: seen.has('--open') };
}

export function previewUrl(options: PreviewOptions, port: number): string {
  const url = new URL(`http://127.0.0.1:${port}/__zoom-preview`);
  url.search = new URLSearchParams({ scenario: options.scenario, view: options.view, theme: options.theme }).toString();
  return url.toString();
}
