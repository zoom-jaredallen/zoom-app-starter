export type ApiProbeResult =
  | { apiStatus: 'connected'; apiProfile: unknown; error?: undefined }
  | { apiStatus: 'unauthorized' | 'error'; apiProfile?: undefined; error?: string };

export async function probeZoomApiSession(fetcher: typeof fetch = fetch): Promise<ApiProbeResult> {
  try {
    const response = await fetcher('/api/zoom/me');

    if (response.status === 401) {
      return { apiStatus: 'unauthorized', error: 'Zoom API session is not connected.' };
    }
    if (!response.ok) {
      return { apiStatus: 'error', error: 'Zoom API session probe failed.' };
    }

    return { apiStatus: 'connected', apiProfile: await response.json() };
  } catch {
    return { apiStatus: 'error', error: 'Zoom API session probe failed.' };
  }
}
