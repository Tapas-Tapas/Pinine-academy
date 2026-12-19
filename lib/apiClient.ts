import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';

/**
 * Client for the Django API (/api/v1/).
 *
 * The browser always calls the same origin: Next.js forwards /api/v1/* to Django
 * (see `rewrites` in next.config.mjs), so the HttpOnly refresh cookie that Django
 * sets on /api/v1/auth/ is a first-party cookie.
 *
 * The access token lives in memory only (never localStorage). On a 401 the client
 * calls POST auth/refresh once (cookie only) and retries the request.
 */
export const apiClient = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

let accessToken: string | null = null;
const listeners = new Set<(token: string | null) => void>();

export function setAccessToken(token: string | null) {
  accessToken = token;
  listeners.forEach((fn) => fn(token));
}
export const getAccessToken = () => accessToken;
/** Called when a refresh fails, so the auth context can sign the user out. */
export function onAccessTokenChange(fn: (token: string | null) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

export const SIGNED_OUT_REASON = 'pa_signed_out_reason';

let refreshing: Promise<string | null> | null = null;

/** One refresh at a time; parallel 401s wait for the same call. */
export function refreshAccess(): Promise<string | null> {
  if (!refreshing) {
    refreshing = axios
      .post('/api/v1/auth/refresh', {}, { withCredentials: true })
      .then((r) => {
        const t = r.data?.access ?? null;
        setAccessToken(t);
        return t;
      })
      .catch((err) => {
        // One device per student: a sign-in elsewhere ends this session. Say so, once.
        if (err?.response?.data?.error?.code === 'signed_in_elsewhere') {
          const msg = err.response.data.error.message;
          toast.error(msg, { duration: 10000 });
          try {
            sessionStorage.setItem(SIGNED_OUT_REASON, msg); // shown on the sign-in page, which may load next
          } catch {}
        }
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

type Retryable = InternalAxiosRequestConfig & { _retried?: boolean };

apiClient.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const cfg = error.config as Retryable | undefined;
    const url = cfg?.url || '';
    const isAuthCall = /auth\/(login|register|otp|refresh|logout|google|password)/.test(url);
    if (error.response?.status === 401 && cfg && !cfg._retried && !isAuthCall) {
      cfg._retried = true;
      const t = await refreshAccess();
      if (t) {
        cfg.headers.Authorization = `Bearer ${t}`;
        return apiClient(cfg);
      }
    }
    return Promise.reject(error);
  },
);

/** The backend's error body: {"error": {"code", "message", "fields", "request_id"}}. */
export interface ApiError {
  code: string;
  message: string;
  fields?: Record<string, string[] | string>;
  request_id?: string;
}

export function apiError(err: any): ApiError | null {
  return err?.response?.data?.error ?? null;
}

export function errorCode(err: any): string | undefined {
  return apiError(err)?.code;
}

/** A sentence to show the user. Field errors are shown when they say more than "not valid". */
export function errorMessage(err: any, fallback = 'Something went wrong. Try again.') {
  const e = apiError(err);
  if (e) {
    if (e.code === 'invalid' && e.fields) {
      const first = Object.entries(e.fields)[0];
      if (first) {
        const [field, msgs] = first;
        const msg = Array.isArray(msgs) ? msgs[0] : typeof msgs === 'string' ? msgs : '';
        if (msg) return field === 'non_field_errors' ? msg : `${fieldLabel(field)}: ${msg}`;
      }
    }
    return e.message || fallback;
  }
  if (!err?.response) return 'Could not reach the server. Check your connection and try again.';
  return fallback;
}

function fieldLabel(f: string) {
  const s = f.replace(/_/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Lists come back paginated ({count, next, results}) or as plain arrays. */
export function listOf<T>(data: any): T[] {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

export default apiClient;
