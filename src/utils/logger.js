/**
 * App logger
 * ─────────────────────────────────────────────────────────────────────────────
 * - Development: everything goes to the console unchanged.
 * - Production:  `debug` / `warn` are dropped; `error` is kept but reduced to
 *   one line (tag + message + HTTP status) so response bodies — which can
 *   contain profile or address data — never end up in device logs.
 *
 * This is the single hook for a crash-reporting service later (e.g. Sentry):
 * forward from `error` below.
 */

const IS_DEV = typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

const summarize = (err) => {
  if (err instanceof Error) {
    const status = err.status !== undefined ? ` (status ${err.status})` : '';
    return `${err.name || 'Error'}: ${err.message}${status}`;
  }
  if (err && typeof err === 'object') {
    // Non-Error objects (e.g. WebView nativeEvent): keep only safe scalars.
    const { message, statusCode, status, code, description } = err;
    return JSON.stringify({ message, statusCode, status, code, description });
  }
  return err;
};

export const logger = {
  debug: (...args) => {
    if (IS_DEV) console.log(...args);
  },
  warn: (...args) => {
    if (IS_DEV) console.warn(...args);
  },
  error: (tag, err, ...rest) => {
    if (IS_DEV) {
      console.error(tag, err, ...rest);
    } else {
      console.error(tag, summarize(err));
    }
  },
};

export default logger;
