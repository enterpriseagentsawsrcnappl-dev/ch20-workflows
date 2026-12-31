// The browser talks only to this origin. Vite (dev and preview) proxies /v1, /health,
// /openapi.json and /docs to the FastAPI service (see vite.config.ts).

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return (await res.json()) as T;
}
