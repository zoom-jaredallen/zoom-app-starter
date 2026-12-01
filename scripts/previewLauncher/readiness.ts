import { setTimeout as delay } from 'node:timers/promises';

export async function waitForPreview(url: string, timeoutMs: number, signal: AbortSignal) {
  const deadline = Date.now() + timeoutMs;
  const targets = [new URL('/api/zoom/config', url).toString(), new URL('/', url).toString(), url];
  for (const target of targets) {
    let ready = false;
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      try {
        const response = await fetch(target, {
          redirect: 'manual',
          signal: AbortSignal.any([signal, AbortSignal.timeout(Math.min(1_000, deadline - Date.now()))]),
        });
        if (response.status === 200) {
          await response.arrayBuffer();
          ready = true; break;
        }
        await response.body?.cancel();
      } catch {
        signal.throwIfAborted();
      }
      await delay(Math.min(150, Math.max(0, deadline - Date.now())), undefined, { signal });
    }
    if (!ready) throw new Error(`Zoom preview readiness timed out after ${timeoutMs}ms`);
  }
}
