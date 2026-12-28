// Polled campaign responses change on every call even when nothing real
// changed: the server clock (serverTime…) and freshly re-signed image links
// (same S3 object, new X-Amz-Date / X-Amz-Signature, new urlExpiresAt).
// Comparing without those lets an unchanged response keep the previous object,
// so React doesn't re-render the screen and images don't reload.

const VOLATILE_KEYS = new Set(["serverTime", "generatedAt", "timestamp", "fetchedAt", "urlExpiresAt"]);
const SIGNED = /[?&]X-Amz-/;

// Signed links count as the same when only their query string differs.
export const unsignedUrl = (url) => (typeof url === "string" && SIGNED.test(url) ? url.split("?")[0] : url);

export function stableJson(value) {
  try {
    return JSON.stringify(value, (key, v) => {
      if (VOLATILE_KEYS.has(key)) return undefined;
      return typeof v === "string" ? unsignedUrl(v) : v;
    });
  } catch {
    return null;
  }
}

const amzDate = (s) =>
  Date.parse(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(9, 11)}:${s.slice(11, 13)}:${s.slice(13, 15)}Z`);

// Earliest expiry (ms) of the signed links in a value; Infinity when none.
export function linksExpireAt(value) {
  let min = Infinity;
  try {
    JSON.stringify(value, (key, v) => {
      if (key === "urlExpiresAt") {
        const t = Date.parse(v);
        if (Number.isFinite(t) && t < min) min = t;
      } else if (typeof v === "string" && SIGNED.test(v)) {
        const d = /X-Amz-Date=(\d{8}T\d{6}Z)/.exec(v);
        const e = /X-Amz-Expires=(\d+)/.exec(v);
        if (d && e) {
          const t = amzDate(d[1]) + Number(e[1]) * 1000;
          if (Number.isFinite(t) && t < min) min = t;
        }
      }
      return v;
    });
  } catch {
    return min;
  }
  return min;
}

// Keep the old object while it is the same data and its links stay valid for
// a few more minutes; take the new one (fresh links) before the old expire.
const LINK_MARGIN_MS = 3 * 60 * 1000;
export function sameDataStillValid(prev, next) {
  const a = stableJson(prev);
  if (a === null || a !== stableJson(next)) return false;
  return linksExpireAt(prev) - Date.now() > LINK_MARGIN_MS;
}
