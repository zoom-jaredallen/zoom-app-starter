import { setTimeout as delay } from 'node:timers/promises';

export async function verifyPublicConfig(origin: string, tunnelClosed: AbortSignal) {
  const deadline = AbortSignal.timeout(120_000);
  const signal = AbortSignal.any([deadline, tunnelClosed]);
  let lastFailure = 'No response';
  while (!signal.aborted) {
    try {
      const response = await fetch(new URL('/api/zoom/config', origin), {
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(5_000)]),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new Error('HTTP ' + response.status);
      }
      const config = await response.json();
      if (config?.previewMode !== false || config?.mockMode !== false || config?.debug !== false) {
        throw new Error('Expected previewMode, mockMode and debug to be false');
      }
      return;
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error);
      if (error instanceof Error && error.cause instanceof Error) lastFailure += ': ' + error.cause.message;
    }
    try {
      await delay(1_000, undefined, { signal });
    } catch {
      break; // Deadline expired or the tunnel closed during the retry delay.
    }
  }
  throw new Error('Public tunnel check failed: ' + lastFailure);
}
