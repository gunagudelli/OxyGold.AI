/**
 * SECURE TOKEN STORAGE
 * ─────────────────────────────────────────────────────────────────────────────
 * Persists the auth record (access/refresh tokens + session metadata) in the
 * device keychain / keystore via expo-secure-store instead of plain
 * AsyncStorage.
 *
 * - Migration: a session saved by an older app version under the AsyncStorage
 *   key 'auth_tokens' is copied into SecureStore on first read, verified, and
 *   only then removed from AsyncStorage — existing users stay logged in.
 * - Size: SecureStore values should stay under ~2 KB, and two JWTs plus
 *   metadata can exceed that, so the JSON is split into small chunks.
 * - Atomic writes: chunks are written into the inactive of two slots and a
 *   pointer key is flipped last, so an interrupted write never leaves a
 *   half-written record behind.
 * - Fallback: if the native module is missing (an old dev-client build made
 *   before this dependency was added, or web), storage falls back to the old
 *   AsyncStorage behaviour so the app keeps working.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { AUTH_STORAGE_KEY } from '../constants/authConstants';
import { logger } from '../utils/logger';

// Required lazily: on a build without the native module, importing
// expo-secure-store throws at load time.
let SecureStore = null;
try {
  // eslint-disable-next-line global-require
  SecureStore = require('expo-secure-store');
} catch {
  SecureStore = null;
}

const LEGACY_KEYS = [AUTH_STORAGE_KEY, 'user'];
const PTR_KEY = 'oxygold_auth_ptr';             // value: "<slot>:<chunkCount>"
const chunkKey = (slot, i) => `oxygold_auth_${slot}_${i}`;
// 500 chars ≤ 2048 bytes even if every char were multi-byte UTF-8.
const CHUNK_SIZE = 500;

const SECURE_OPTIONS = SecureStore
  ? { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }
  : undefined;

// ─── Availability (cached) ───────────────────────────────────────────────────
let _available = null;
const isSecureAvailable = async () => {
  if (_available !== null) return _available;
  if (!SecureStore || Platform.OS === 'web') {
    _available = false;
    return _available;
  }
  try {
    _available = await SecureStore.isAvailableAsync();
  } catch {
    _available = false;
  }
  return _available;
};

// ─── Serialise all operations (read-modify-write in persistTokens) ──────────
let _queue = Promise.resolve();
const serialize = (fn) => {
  const run = _queue.then(fn, fn);
  _queue = run.catch(() => {});
  return run;
};

// ─── Low-level secure record I/O ─────────────────────────────────────────────
const parsePtr = (ptr) => {
  if (!ptr) return null;
  const [slot, count] = String(ptr).split(':');
  const n = Number(count);
  if ((slot !== 'a' && slot !== 'b') || !Number.isInteger(n) || n < 1) return null;
  return { slot, count: n };
};

const secureReadRaw = async () => {
  const ptr = parsePtr(await SecureStore.getItemAsync(PTR_KEY, SECURE_OPTIONS));
  if (!ptr) return null;
  const parts = [];
  for (let i = 0; i < ptr.count; i += 1) {
    const part = await SecureStore.getItemAsync(chunkKey(ptr.slot, i), SECURE_OPTIONS);
    if (part == null) return null; // incomplete record — treat as absent
    parts.push(part);
  }
  return parts.join('');
};

const deleteSlot = async (slot, count) => {
  for (let i = 0; i < count; i += 1) {
    try { await SecureStore.deleteItemAsync(chunkKey(slot, i), SECURE_OPTIONS); } catch {}
  }
};

const secureWriteRaw = async (json) => {
  const current = parsePtr(await SecureStore.getItemAsync(PTR_KEY, SECURE_OPTIONS));
  const slot = current?.slot === 'a' ? 'b' : 'a';
  const chunks = [];
  for (let i = 0; i < json.length; i += CHUNK_SIZE) chunks.push(json.slice(i, i + CHUNK_SIZE));
  if (chunks.length === 0) chunks.push('');

  for (let i = 0; i < chunks.length; i += 1) {
    await SecureStore.setItemAsync(chunkKey(slot, i), chunks[i], SECURE_OPTIONS);
  }
  // Commit point.
  await SecureStore.setItemAsync(PTR_KEY, `${slot}:${chunks.length}`, SECURE_OPTIONS);
  if (current) await deleteSlot(current.slot, current.count);
};

const secureClear = async () => {
  const current = parsePtr(await SecureStore.getItemAsync(PTR_KEY, SECURE_OPTIONS));
  await SecureStore.deleteItemAsync(PTR_KEY, SECURE_OPTIONS);
  if (current) await deleteSlot(current.slot, current.count);
};

const safeParse = (raw) => {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
};

// ─── Public API ──────────────────────────────────────────────────────────────

/** Read the auth record, migrating a legacy AsyncStorage session if found. */
export const readAuthRecord = () => serialize(async () => {
  if (await isSecureAvailable()) {
    try {
      const secure = safeParse(await secureReadRaw());
      if (secure) return secure;
    } catch {}

    // One-time migration from the pre-SecureStore AsyncStorage key.
    const legacyRaw = await AsyncStorage.getItem(AUTH_STORAGE_KEY).catch(() => null);
    const legacy = safeParse(legacyRaw);
    if (!legacy) return null;
    try {
      await secureWriteRaw(legacyRaw);
      const check = await secureReadRaw();
      if (check === legacyRaw) {
        await AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {});
      }
    } catch {
      // Keep the legacy copy; migration retries on the next launch.
    }
    return legacy;
  }

  return safeParse(await AsyncStorage.getItem(AUTH_STORAGE_KEY).catch(() => null));
});

/** Overwrite the auth record. */
export const writeAuthRecord = (record) => serialize(async () => {
  const json = JSON.stringify(record);
  if (await isSecureAvailable()) {
    try {
      await secureWriteRaw(json);
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {});
      return;
    } catch (e) {
      // Fall through to AsyncStorage so the user stays logged in. Clear the
      // secure copy first, otherwise reads would prefer the stale secure one.
      logger.warn('[secureTokenStorage] SecureStore write failed, using fallback:', e?.message);
      try { await secureClear(); } catch {}
    }
  }
  await AsyncStorage.setItem(AUTH_STORAGE_KEY, json);
});

/** Remove the auth record from both SecureStore and legacy AsyncStorage. */
export const clearAuthRecord = () => serialize(async () => {
  if (await isSecureAvailable()) {
    try { await secureClear(); } catch {}
  }
  await AsyncStorage.multiRemove(LEGACY_KEYS).catch(() => {});
});
