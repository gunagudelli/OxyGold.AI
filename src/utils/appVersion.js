const IOS_STORE_URL = "https://apps.apple.com/app/id6816956292";
const ANDROID_MARKET_URL = "market://details?id=com.oxygold.ai";
const ANDROID_PLAY_URL = "https://play.google.com/store/apps/details?id=com.oxygold.ai";

/**
 * Normalize a version string like "v1.0.14" or "1.0.14" into "1.0.14".
 * Returns null for placeholders or non-numeric strings (e.g. "xxx").
 */
export function normalizeVersion(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const cleaned = String(value).trim().replace(/^v/i, "");
  return /^\d+(\.\d+)*$/.test(cleaned) ? cleaned : null;
}

/**
 * Compare two numeric dot-separated version strings.
 * Returns 1 if a > b, -1 if a < b, 0 if equal, or null if either is invalid.
 */
export function compareVersions(a, b) {
  const normA = normalizeVersion(a);
  const normB = normalizeVersion(b);
  if (!normA || !normB) return null;

  const partsA = normA.split(".").map(Number);
  const partsB = normB.split(".").map(Number);
  const len = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < len; i += 1) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA > numB) return 1;
    if (numA < numB) return -1;
  }
  return 0;
}

export function isNewerVersion(remoteVersion, currentVersion) {
  return compareVersions(remoteVersion, currentVersion) === 1;
}

export function getPlatformType(os) {
  if (os === "ios") return "IOS";
  if (os === "android") return "ANDROID";
  return null;
}

export function getStoreUrls(os) {
  if (os === "ios") {
    return { primary: IOS_STORE_URL, fallback: IOS_STORE_URL };
  }
  if (os === "android") {
    return { primary: ANDROID_MARKET_URL, fallback: ANDROID_PLAY_URL };
  }
  return null;
}
