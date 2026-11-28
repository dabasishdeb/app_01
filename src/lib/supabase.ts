import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildApiUrl, readJsonSafe } from './apiClient';

function cleanVal(value: unknown): string {
  return typeof value === 'string' ? value.trim().replace(/^["']|["']$/g, '').trim() : '';
}

export function normalizeSupabaseUrl(value: unknown): string {
  const cleaned = cleanVal(value);
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    if (parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
    const strippedPath = parsed.pathname
      .replace(/\/(rest|auth|storage|functions|graphql)\/v1.*$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${strippedPath}`;
  } catch {
    return cleaned
      .replace(/\/(rest|auth|storage|functions|graphql)\/v1.*$/i, '')
      .replace(/\/+$/, '');
  }
}

const staticUrl =
  typeof import.meta !== 'undefined' && import.meta.env
    ? normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL)
    : '';

const staticAnonKey =
  typeof import.meta !== 'undefined' && import.meta.env
    ? cleanVal(import.meta.env.VITE_SUPABASE_ANON_KEY)
    : '';

let runtimeUrl = staticUrl;
let runtimeAnonKey = staticAnonKey;
let cachedClient: SupabaseClient | null = null;
let initPromise: Promise<boolean> | null = null;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    runtimeUrl &&
      runtimeAnonKey &&
      runtimeUrl.startsWith('https://') &&
      runtimeAnonKey.length > 20,
  );
}

export async function initSupabaseConfig(): Promise<boolean> {
  if (isSupabaseConfigured()) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  if (!initPromise) {
    initPromise = (async () => {
      try {
        const res = await fetch(buildApiUrl('/api/public-config'), { cache: 'no-store' });
        if (!res.ok) return false;
        const data = await readJsonSafe<{
          supabaseUrl?: string;
          supabaseAnonKey?: string;
        }>(res);
        const url = normalizeSupabaseUrl(data.supabaseUrl);
        const key = cleanVal(data.supabaseAnonKey);
        if (url.startsWith('https://') && key.length > 20) {
          runtimeUrl = url;
          runtimeAnonKey = key;
          cachedClient = null;
          return true;
        }
        return false;
      } catch {
        return false;
      }
    })();
  }
  return initPromise;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(runtimeUrl, runtimeAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
