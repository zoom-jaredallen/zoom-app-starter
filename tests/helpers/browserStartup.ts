import { request, type APIRequestContext, type FullConfig } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { checkoutHeader, checkoutId } from '../../scripts/previewLauncher/checkout';

export const STARTUP_BUDGET_MS = 120_000;
type WarmRequest = Pick<APIRequestContext, 'get'>;
export type StartupReport = {
  budgetMs: number; elapsedMs: number; ok: boolean;
  routes: { path: string; elapsedMs: number; status?: number }[];
};

// Compilation gets one shared deadline, never a product interaction timeout or a retry.
export async function warmBrowserRoutes(client: WarmRequest, baseURL: string, paths: string[],
  report: StartupReport, now = Date.now) {
  const started = now();
  try {
    for (const path of paths) {
      const route = { path, elapsedMs: 0, status: undefined as number | undefined };
      report.routes.push(route);
      const routeStarted = now();
      const remaining = report.budgetMs - (routeStarted - started);
      if (remaining <= 0) throw new Error(`Browser startup budget exhausted before ${path}`);
      try {
        const response = await client.get(new URL(path, baseURL).href,
          { timeout: remaining, maxRetries: 0, maxRedirects: 0 });
        try {
          route.status = response.status();
          if (route.status !== 200) throw new Error(`Browser startup failed: ${path} returned HTTP ${route.status}`);
        } finally { await response.dispose(); }
      } finally { route.elapsedMs = now() - routeStarted; }
    }
    report.ok = true;
  } finally { report.elapsedMs = now() - started; }
}

export default async function browserStartup(config: FullConfig) {
  const project = config.projects[0];
  const baseURL = project.use.baseURL;
  if (!baseURL) throw new Error('Browser startup requires a baseURL');
  const report: StartupReport = { budgetMs: STARTUP_BUDGET_MS, elapsedMs: 0, ok: false, routes: [] };
  // Keep failed cold-start reports when the caller explicitly runs the suite again.
  const artifact = resolve(project.outputDir, '..', `${project.name}-startup-${Date.now()}.json`);
  const client = await request.newContext();
  try {
    if (project.metadata.verifyCheckout) {
      const config = await client.get(new URL('/api/zoom/config', baseURL).href, { maxRedirects: 0, timeout: 10_000 });
      try {
        if (config.status() !== 200 || config.headers()[checkoutHeader] !== checkoutId(process.cwd())) {
          throw new Error('The supplied URL did not identify a dev preview from this checkout. Use the URL printed by its preview launcher.');
        }
        const modes = await config.json();
        if (modes.previewMode !== true || modes.mockMode !== false) {
          throw new Error('The supplied server must have preview mode enabled and mock mode disabled.');
        }
        console.log(`Reusing this checkout's preview at ${baseURL}`);
      } finally { await config.dispose(); }
    }
    await warmBrowserRoutes(client, baseURL, project.metadata.previewMode ? ['/__zoom-preview', '/'] : ['/'], report);
  } catch (error) {
    console.error(`Startup failed without retry. Retained report: ${artifact}. Report any explicit cold rerun separately.`);
    throw error;
  } finally {
    await mkdir(resolve(artifact, '..'), { recursive: true });
    await writeFile(artifact, JSON.stringify(report, null, 2));
    console.log(`Browser compilation warm-up: ${JSON.stringify(report)}; report: ${artifact}`);
    await client.dispose();
  }
}
