type ZoomApiClientOptions = {
  accessToken: string;
  apiBaseUrl?: string;
  fetcher?: typeof fetch;
};

export function createZoomApiClient(options: ZoomApiClientOptions) {
  const apiBaseUrl = options.apiBaseUrl ?? 'https://api.zoom.us/v2';
  const fetcher = options.fetcher ?? fetch;

  return {
    async get<T = unknown>(path: string): Promise<T> {
      const requestPath = path.startsWith('/') ? path.slice(1) : path;
      const response = await fetcher(new URL(requestPath, `${apiBaseUrl.replace(/\/$/, '')}/`), {
        method: 'GET',
        headers: new Headers({ authorization: `Bearer ${options.accessToken}` }),
      });
      if (!response.ok) {
        throw new Error(`Zoom API request failed with HTTP ${response.status}`);
      }
      return response.json() as Promise<T>;
    },
  };
}
