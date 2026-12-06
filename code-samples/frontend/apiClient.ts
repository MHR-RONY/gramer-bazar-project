// Demonstrates: an API client that keeps the access token in memory only, refreshes once on a 401 with a single shared
// in-flight request, retries, and unwraps the { success, data } envelope into typed errors.
// Copied from the production source with only this header added.

/**
 * Central API client for the Gramer Bazar storefront and admin.
 *
 * Security model:
 * - The short-lived access token lives in memory only (never localStorage), so
 *   an XSS payload cannot read a persisted token.
 * - The refresh token is an httpOnly cookie the browser sends automatically on
 *   credentialed requests to the auth path; JavaScript never sees it.
 * - On a 401, the client transparently calls /auth/refresh once and retries.
 */

let accessToken: string | null = null;
let onAuthCleared: (() => void) | null = null;

export const setAccessToken = (token: string | null): void => {
  accessToken = token;
};

export const getAccessToken = (): string | null => accessToken;

/**
 * Register a callback invoked when the session can no longer be refreshed.
 * UserAuthContext uses this to reset its state.
 */
export const setOnAuthCleared = (cb: (() => void) | null): void => {
  onAuthCleared = cb;
};

export class ApiError extends Error {
  status: number;
  errors?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    status: number,
    errors?: Array<{ field: string; message: string }>
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
  /** Set true for multipart/form-data; body must be a FormData instance. */
  isFormData?: boolean;
  /** Skip the automatic refresh-on-401 retry (used by the refresh call itself). */
  skipRefresh?: boolean;
  signal?: AbortSignal;
}

const BASE = '/api';

const buildHeaders = (opts: RequestOptions): HeadersInit => {
  const headers: Record<string, string> = {};
  if (!opts.isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }
  return headers;
};

let refreshPromise: Promise<boolean> | null = null;

/**
 * Attempt to obtain a fresh access token using the refresh cookie. Concurrent
 * callers share a single in-flight refresh.
 */
const refreshAccessToken = async (): Promise<boolean> => {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (data?.data?.accessToken) {
          accessToken = data.data.accessToken;
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
};

const parseBody = async (res: Response): Promise<unknown> => {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const doFetch = async (): Promise<Response> =>
    fetch(`${BASE}${path}`, {
      method: opts.method || 'GET',
      headers: buildHeaders(opts),
      credentials: 'include',
      signal: opts.signal,
      body: opts.isFormData
        ? (opts.body as FormData)
        : opts.body !== undefined
        ? JSON.stringify(opts.body)
        : undefined,
    });

  let res = await doFetch();

  // Transparent refresh-and-retry on a single 401.
  if (res.status === 401 && !opts.skipRefresh) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      res = await doFetch();
    } else {
      accessToken = null;
      onAuthCleared?.();
    }
  }

  const payload = (await parseBody(res)) as
    | { success?: boolean; message?: string; data?: T; errors?: Array<{ field: string; message: string }> }
    | null;

  if (!res.ok) {
    const message =
      (payload && typeof payload === 'object' && payload.message) ||
      'Something went wrong. Please try again.';
    throw new ApiError(message, res.status, payload?.errors);
  }

  // Unwrap the standard { success, data } envelope; fall back to raw payload.
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data as T;
  }
  return payload as T;
}

export const api = {
  get: <T>(path: string, opts?: RequestOptions) => request<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>(path, { ...opts, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>(path, { ...opts, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    request<T>(path, { ...opts, method: 'PATCH', body }),
  delete: <T>(path: string, opts?: RequestOptions) =>
    request<T>(path, { ...opts, method: 'DELETE' }),
  /** Raw access for the refresh/login flows that need the full envelope. */
  request,
  refreshAccessToken,
};
