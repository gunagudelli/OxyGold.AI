/**
 * CENTRALIZED API CLIENT
 * ─────────────────────────────────────────────────────────────────────────────
 * ✅ Auto token injection from Redux
 * ✅ Proactive token refresh before expiry (uses tokenExpiresAt)
 * ✅ Reactive token refresh on 401
 * ✅ Singleton refresh promise — prevents race conditions
 * ✅ Retry original request after refresh
 * ✅ Global session-expired handler → navigates to Login
 * ✅ Retry with backoff for 5xx / timeouts — GET only (writes are never
 *    auto-retried, so a slow createOrder can't create a duplicate order)
 * ✅ Tokens persisted in SecureStore (see secureTokenStorage.js), migrated
 *    from the legacy AsyncStorage key 'auth_tokens'
 * ✅ getUserId export for legacy callers
 */

import { API_REFRESH_TOKEN, GUEST_API_KEY } from '../constants/api';
import { setTokens, clearTokens, selectTokenExpiresAt } from '../store/authSlice';
import { SESSION_EXPIRED } from '../constants/authConstants';
import { readAuthRecord, writeAuthRecord, clearAuthRecord } from './secureTokenStorage';

// ─── Config ───────────────────────────────────────────────────────────────────
const CONFIG = {
  REQUEST_TIMEOUT: 60000,  // 60 seconds for AI image generation
  MAX_RETRIES:     2,
  RETRY_DELAY:     1000,
};

// ─── Store reference ──────────────────────────────────────────────────────────
let _store = null;
export const setStore = (store) => {
  _store = store;
};

// ─── Session-expired navigation handler ──────────────────────────────────────
let _onSessionExpired = null;

/**
 * Register a callback that fires when refresh fails.
 * Call this in App.js once the navigation ref is ready.
 * @param {() => void} handler
 */
export const setSessionExpiredHandler = (handler) => { 
  _onSessionExpired = handler;
};

// ─── Token readers (from Redux) ───────────────────────────────────────────────
const getToken         = () => _store?.getState()?.auth?.accessToken  || null;
const getRefreshToken  = () => _store?.getState()?.auth?.refreshToken || null;
const getTokenExpiresAt = () => selectTokenExpiresAt(_store?.getState());

/** Exported so legacy callers (goldApi.js etc.) can get userId without prop-drilling */
export const getUserId = () => _store?.getState()?.auth?.userId || null;

/** Exported for the rare caller that needs to build its own fetch (e.g. a
 * multipart/form-data upload, where apiRequest's JSON.stringify + fixed
 * Content-Type would break the request). */
export const getAccessToken = () => getToken();

// ─── Persistent token storage (SecureStore, see secureTokenStorage.js) ─────
// Merges onto whatever's already stored so a partial payload (e.g. a token
// refresh response that has no userId) can't silently erase fields — like
// userId — that a previous login already persisted.
export const persistTokens = async (tokens) => {
  try {
    const existing = (await readAuthRecord()) || {};
    await writeAuthRecord({
      ...existing,
      ...tokens,
      storedAt: Date.now(),
    });
  } catch {}
};

export const loadPersistedTokens = async () => {
  try {
    return await readAuthRecord();
  } catch {
    return null;
  }
};

export const clearPersistedTokens = async () => {
  try {
    // Clears SecureStore and the legacy AsyncStorage keys ('auth_tokens', 'user')
    await clearAuthRecord();
  } catch {}
};

// ─── Logout ───────────────────────────────────────────────────────────────────
export const clearAuthTokens = async () => {
  _store?.dispatch(clearTokens());
  await clearPersistedTokens();
};

// ─── Singleton refresh promise (prevents parallel refresh calls) ──────────────
let _refreshPromise = null;

const refreshAccessToken = async () => {
  if (_refreshPromise) return _refreshPromise;

  _refreshPromise = (async () => {
    try {
      const refreshToken = getRefreshToken();
      if (!refreshToken) {
        await clearAuthTokens();
        if (_onSessionExpired) _onSessionExpired();
        return null;
      }

      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 15000);

      const res = await fetch(API_REFRESH_TOKEN, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ refreshToken }),
        signal:  controller.signal,
      });
      clearTimeout(tid);

      if (!res.ok) {
        await clearAuthTokens();
        if (_onSessionExpired) _onSessionExpired();
        return null;
      }

      const data = await res.json();
      const newTokens = {
        accessToken:  data?.data?.accessToken  || data?.accessToken,
        refreshToken: data?.data?.refreshToken || data?.refreshToken || refreshToken,
        expiresIn:    data?.data?.expiresIn    || data?.expiresIn,
        // The refresh endpoint doesn't return these — carry them over from the
        // current session so persistTokens() below doesn't wipe them out of
        // AsyncStorage (it overwrites the whole stored record, not a merge).
        userId:       getUserId(),
        userEmail:    _store?.getState()?.auth?.userEmail || null,
      };

      if (!newTokens.accessToken) {
        await clearAuthTokens();
        if (_onSessionExpired) _onSessionExpired();
        return null;
      }

      _store?.dispatch(setTokens(newTokens));
      await persistTokens(newTokens);

      return newTokens.accessToken;
    } catch (error) {
      await clearAuthTokens();
      if (_onSessionExpired) _onSessionExpired();
      return null;
    } finally {
      _refreshPromise = null;
    }
  })();

  return _refreshPromise;
};

// ─── Proactive expiry check ───────────────────────────────────────────────────
const isTokenExpiredOrExpiringSoon = () => {
  const expiresAt = getTokenExpiresAt();
  if (!expiresAt) return false;          // no expiry info — let server decide
  return Date.now() >= expiresAt;        // already expired or within 30s buffer
};

/**
 * For callers that can't go through apiRequest (e.g. FileSystem.downloadAsync
 * for invoice PDFs): returns a usable access token, refreshing it first when
 * it's expired/expiring — or unconditionally with `forceRefresh` (after a
 * 401). Returns null for guests or when the refresh fails (the shared
 * session-expired handler has then already run).
 */
export const getFreshAccessToken = async ({ forceRefresh = false, onSessionHandled } = {}) => {
  if (!getToken()) return null;
  if (forceRefresh || isTokenExpiredOrExpiringSoon()) {
    const hasSessionHandler = Boolean(_onSessionExpired);
    const token = await refreshAccessToken();
    if (!token && hasSessionHandler) onSessionHandled?.();
    return token;
  }
  return getToken();
};

// ─── Error class ─────────────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name   = 'ApiError';
    this.status = status;
    this.data   = data;
    // true when a write request may have been processed by the server even
    // though the app got an error (timeout / network drop / 5xx). Callers
    // must not blindly resubmit — e.g. checkout sends the user to My Orders.
    this.outcomeUnknown = false;
  }
}

// Only these methods are safe to replay automatically after a timeout or
// 5xx: replaying a POST (createOrder, cancelOrder, …) can apply it twice.
const IDEMPOTENT_METHODS = ['GET', 'HEAD', 'OPTIONS'];
const markOutcomeUnknown = (err, method) => {
  if (!IDEMPOTENT_METHODS.includes(method)) err.outcomeUnknown = true;
  return err;
};

const buildError = (status, data) => {
  const msg = data?.message || data?.error || `Request failed (${status})`;
  switch (status) {
    case 400: return new ApiError(data?.message || data?.error || 'Bad request. Please check your input.', status, data);
    case 401: return new ApiError(SESSION_EXPIRED,                                  status, data);
    case 403: return new ApiError('Access denied.',                                 status, data);
    case 404: return new ApiError('Resource not found.',                            status, data);
    case 429: return new ApiError('Too many requests. Please try again later.',     status, data);
    case 500:
    case 502:
    case 503:
    case 504: return new ApiError('Server error. Please try again later.',          status, data);
    default:  return new ApiError(msg,                                              status, data);
  }
};

// ─── Core request ─────────────────────────────────────────────────────────────
export const apiRequest = async (url, options = {}, retryCount = 0) => {
  // Proactive refresh: if token is about to expire, refresh before sending
  if (!options._retry && getToken() && isTokenExpiredOrExpiringSoon()) {
    const newToken = await refreshAccessToken();
    if (!newToken) {
      return { success: false, sessionExpired: true };
    }
  }

  const token = getToken();
  const method = (options.method || 'GET').toUpperCase();
  const canAutoRetry = IDEMPOTENT_METHODS.includes(method);

  // No token → guest. Send the read-only guest key so browsing (categories,
  // products, images, rates) still works before login, instead of every
  // physicalGoldApi.js call needing to remember to add this itself.
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : { 'X-API-KEY': GUEST_API_KEY }),
    ...options.headers,
  };

  let finalUrl = url;
  if (options.params) {
    finalUrl = `${url}?${new URLSearchParams(options.params)}`;
  }

  // Use longer timeout for AI image generation endpoints
  const timeout = url.includes('generate-modelImage') ? 60000 : CONFIG.REQUEST_TIMEOUT;
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(finalUrl, {
      ...options,
      method,
      headers,
      signal:  controller.signal,
      body:    options.body ? JSON.stringify(options.body) : undefined,
    });
    clearTimeout(tid);

    // Parse response body
    let data;
    try {
      const text = await res.text();
      if (!text || !text.trim()) {
        data = { success: true };
      } else if (res.headers.get('content-type')?.includes('application/json')) {
        data = JSON.parse(text);
      } else {
        data = { success: true, message: text };
      }
    } catch {
      throw new ApiError('Invalid server response', res.status, null);
    }

    // 401 → attempt refresh then retry once. Only meaningful if there was a
    // session to begin with — a guest who never logged in hitting a 401 on
    // a protected endpoint isn't a "session expired" event, just a normal
    // auth-required failure, so it falls through to the regular error below
    // instead of clearing tokens and kicking them to Login.
    if (res.status === 401 && !options._retry && token) {
      const newToken = await refreshAccessToken();
      if (!newToken) {
        return { success: false, sessionExpired: true };
      }
      return apiRequest(url, { ...options, _retry: true }, retryCount);
    }

    if (!res.ok) {
      const err = buildError(res.status, data);
      const retryable = [408, 429, 500, 502, 503, 504].includes(res.status);
      if (retryable && canAutoRetry && retryCount < CONFIG.MAX_RETRIES) {
        await new Promise(r => setTimeout(r, CONFIG.RETRY_DELAY * (retryCount + 1)));
        return apiRequest(url, options, retryCount + 1);
      }
      // A write that hit 408 / 5xx may still have been applied server-side.
      if ([408, 500, 502, 503, 504].includes(res.status)) markOutcomeUnknown(err, method);
      throw err;
    }

    return data;
  } catch (error) {
    clearTimeout(tid);


    if (error.name === 'AbortError') {
      const te = new ApiError('Request timeout. Please check your connection.', 408, null);
      if (canAutoRetry && retryCount < CONFIG.MAX_RETRIES) {
        await new Promise(r => setTimeout(r, CONFIG.RETRY_DELAY * (retryCount + 1)));
        return apiRequest(url, options, retryCount + 1);
      }
      throw markOutcomeUnknown(te, method);
    }

    if (error instanceof ApiError) throw error;
    throw markOutcomeUnknown(
      new ApiError('Network error. Please check your connection.', 0, null),
      method,
    );
  }
};

// ─── Convenience helpers ──────────────────────────────────────────────────────
export const apiGet    = (url, options = {})       => apiRequest(url, { ...options, method: 'GET' });
export const apiPost   = (url, body = {}, options = {}) => apiRequest(url, { ...options, method: 'POST',   body });
export const apiPut    = (url, body = {}, options = {}) => apiRequest(url, { ...options, method: 'PUT',    body });
export const apiPatch  = (url, body = {}, options = {}) => apiRequest(url, { ...options, method: 'PATCH',  body });
export const apiDelete = (url, options = {})       => apiRequest(url, { ...options, method: 'DELETE' });

// ─── Response normalizer ──────────────────────────────────────────────────────
export const extractData = (response) => {
  if (response?.data?.data) return response.data.data;
  if (response?.data)       return response.data;
  return response;
};
