function stripWrappingQuotes(value: string): string {
  return value.trim().replace(/^["']|["']$/g, '').trim();
}

/**
 * Normalizes VITE_API_BASE_URL into a clean origin (+ optional base path)
 * without trailing slashes or duplicate `/api` suffix.
 * Only permits http: and https: protocols; returns '' for invalid or unset values.
 */
export function normalizeApiBaseUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = stripWrappingQuotes(raw);
  if (!cleaned || cleaned.toLowerCase() === 'undefined' || cleaned.toLowerCase() === 'null') {
    return '';
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    const basePath = parsed.pathname.replace(/\/api\/?$/i, '').replace(/\/+$/, '');
    return `${parsed.origin}${basePath}`;
  } catch {
    return '';
  }
}

export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env.VITE_API_BASE_URL as unknown)
      : '';
  return normalizeApiBaseUrl(raw);
}

/**
 * Resolves an `/api/...` route against VITE_API_BASE_URL when configured,
 * or keeps a relative path for single-origin deployments.
 */
export function buildApiUrl(endpointPath: string, overrideBaseUrl?: unknown): string {
  const normalizedPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  const base =
    overrideBaseUrl !== undefined ? normalizeApiBaseUrl(overrideBaseUrl) : getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function apiFetch(endpointPath: string, init?: RequestInit): Promise<Response> {
  return fetch(buildApiUrl(endpointPath), init);
}

/**
 * Safely parses JSON from an API response, turning HTML/proxy error pages
 * (e.g. `<!doctype html>...` when hitting a static host or gateway 502/504)
 * into a structured `{ ok: false, error }` message instead of throwing SyntaxError.
 */
export async function readJsonSafe<T extends object = Record<string, unknown>>(
  res: Response,
): Promise<T & { ok?: boolean; error?: string }> {
  const text = await res.text();
  if (!text) {
    return {
      ok: false,
      error: `Server returned an empty response (HTTP ${res.status}).`,
    } as T & { ok?: boolean; error?: string };
  }

  try {
    return JSON.parse(text) as T & { ok?: boolean; error?: string };
  } catch {
    const trimmed = text.trimStart();
    if (trimmed.startsWith('<')) {
      return {
        ok: false,
        error: `API returned HTML instead of JSON (HTTP ${res.status}). Ensure server.ts is running or VITE_API_BASE_URL points to your backend server.`,
      } as T & { ok?: boolean; error?: string };
    }
    const preview = trimmed.replace(/<[^>]+>/g, '').slice(0, 160).trim();
    return {
      ok: false,
      error: `Server error (HTTP ${res.status}): ${preview || 'Unexpected non-JSON response.'}`,
    } as T & { ok?: boolean; error?: string };
  }
}
