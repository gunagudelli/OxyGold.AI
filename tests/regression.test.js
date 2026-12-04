/* Regression tests (Phase 1–3) — run real source files under Node with
 * in-memory mocks for native modules (AsyncStorage, SecureStore, FileSystem,
 * Cashfree SDK) and fetch. No network calls, no payments.
 *
 * Usage: npm test
 * (plain Node + sucrase; the Node flags in package.json keep Node 22 from
 * loading src/ as native ES modules, which would bypass the transpiler). */
const path = require('path');
const Module = require('module');
const ROOT = path.resolve(__dirname, '..');
require(path.join(ROOT, 'node_modules/sucrase/dist/register')).addHook('.js', { transforms: ['imports', 'jsx'] });

// ── In-memory native mocks ────────────────────────────────────────────────
const asyncStore = new Map();
const AsyncStorageMock = {
  getItem: async (k) => (asyncStore.has(k) ? asyncStore.get(k) : null),
  setItem: async (k, v) => { asyncStore.set(k, v); },
  removeItem: async (k) => { asyncStore.delete(k); },
  multiRemove: async (ks) => { ks.forEach((k) => asyncStore.delete(k)); },
};
const secure = new Map();
const secureCfg = { available: true, failWrites: false };
const SecureStoreMock = {
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 'afu',
  isAvailableAsync: async () => secureCfg.available,
  getItemAsync: async (k) => (secure.has(k) ? secure.get(k) : null),
  setItemAsync: async (k, v) => {
    if (secureCfg.failWrites) throw new Error('keystore error');
    if (!/^[\w.-]+$/.test(k)) throw new Error('bad key ' + k);
    if (Buffer.byteLength(v, 'utf8') > 2048) throw new Error('value > 2048 bytes');
    secure.set(k, v);
  },
  deleteItemAsync: async (k) => { secure.delete(k); },
};
const stub = new Proxy(function () {}, { get: (t, p) => (p === '__esModule' ? true : stub), apply: () => stub, construct: () => stub });
const MOCKS = {
  '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorageMock },
  'expo-secure-store': SecureStoreMock,
  'react-native': { Platform: { OS: 'android' }, StyleSheet: { create: (s) => s }, Alert: { alert() {} } },
  'react-native-safe-area-context': { SafeAreaView: 'SafeAreaView' },
};
// expo-file-system/legacy mock for invoice downloads
const fsState = { files: new Set(), downloads: [], statuses: [] };
MOCKS['expo-file-system/legacy'] = {
  documentDirectory: 'file:///docs/',
  downloadAsync: async (url, uri, opts) => {
    fsState.downloads.push({ url, uri, auth: opts.headers.Authorization });
    fsState.files.add(uri);
    return { status: fsState.statuses.shift() ?? 200, uri };
  },
  getInfoAsync: async (uri) => ({ exists: fsState.files.has(uri) }),
  deleteAsync: async (uri) => { fsState.files.delete(uri); },
  getContentUriAsync: async (u) => u,
};
const STUBBED = ['expo-sharing', 'expo-intent-launcher', '@expo/vector-icons', 'react-redux', 'react-native-cashfree-pg-sdk', 'cashfree-pg-api-contract'];
const origLoad = Module._load;
Module._load = function (req, parent, isMain) {
  if (MOCKS[req]) return MOCKS[req];
  if (STUBBED.includes(req)) return stub;
  return origLoad.call(this, req, parent, isMain);
};
const fresh = (rel) => {
  Object.keys(require.cache).forEach((k) => { if (k.includes(`${path.sep}src${path.sep}`)) delete require.cache[k]; });
  return require(path.join(ROOT, rel));
};

// ── fetch mock ────────────────────────────────────────────────────────────
let calls = [];
let responder = null;
global.fetch = async (url, opts = {}) => { calls.push({ url, method: opts.method, headers: opts.headers }); return responder(url, opts, calls.length); };
const res = (status, body) => ({
  ok: status >= 200 && status < 300, status,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify(body),
  json: async () => body,
});

// ── tiny runner ───────────────────────────────────────────────────────────
const results = [];
const test = async (name, fn) => {
  calls = []; asyncStore.clear(); secure.clear(); secureCfg.available = true; secureCfg.failWrites = false;
  try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ' — ' + e.message]); }
};
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };

const setup = (tokens) => {
  const api = fresh('src/services/apiClient.js');
  const { configureStore } = require(path.join(ROOT, 'node_modules/@reduxjs/toolkit'));
  const authSlice = require(path.join(ROOT, 'src/store/authSlice.js'));
  const store = configureStore({ reducer: { auth: authSlice.default } });
  api.setStore(store);
  if (tokens) store.dispatch(authSlice.setTokens(tokens));
  let expired = 0;
  api.setSessionExpiredHandler(() => { expired += 1; });
  return { api, store, expiredCount: () => expired };
};
const LOGGED_IN = { accessToken: 'A1', refreshToken: 'R1', userId: 7, expiresIn: 3600 };

(async () => {
  // ── 1. Retry policy ─────────────────────────────────────────────────────
  await test('POST + 503 is sent exactly once and flagged outcomeUnknown', async () => {
    const { api } = setup(LOGGED_IN);
    responder = () => res(503, { message: 'down' });
    let err; try { await api.apiPost('https://x/order/createOrder', { a: 1 }); } catch (e) { err = e; }
    eq(calls.length, 1, 'fetch calls'); eq(err.outcomeUnknown, true, 'outcomeUnknown');
  });
  await test('POST timeout (AbortError) is sent once and flagged outcomeUnknown', async () => {
    const { api } = setup(LOGGED_IN);
    responder = () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; };
    let err; try { await api.apiPost('https://x/order/createOrder', {}); } catch (e) { err = e; }
    eq(calls.length, 1, 'fetch calls'); eq(err.status, 408, 'status'); eq(err.outcomeUnknown, true, 'outcomeUnknown');
  });
  await test('POST network error is sent once and flagged outcomeUnknown', async () => {
    const { api } = setup(LOGGED_IN);
    responder = () => { throw new TypeError('Network request failed'); };
    let err; try { await api.apiPost('https://x/order/createOrder', {}); } catch (e) { err = e; }
    eq(calls.length, 1, 'fetch calls'); eq(err.outcomeUnknown, true, 'outcomeUnknown');
  });
  await test('POST + 400 is not flagged outcomeUnknown (server rejected it)', async () => {
    const { api } = setup(LOGGED_IN);
    responder = () => res(400, { message: 'Invalid pincode' });
    let err; try { await api.apiPost('https://x/order/createOrder', {}); } catch (e) { err = e; }
    eq(calls.length, 1, 'fetch calls'); eq(err.outcomeUnknown, false, 'outcomeUnknown'); eq(err.message, 'Invalid pincode', 'message');
  });
  await test('GET + 503 still retries (1 + 2 retries) then succeeds', async () => {
    const { api } = setup(LOGGED_IN);
    responder = (u, o, n) => (n < 3 ? res(503, {}) : res(200, { data: [1] }));
    const out = await api.apiGet('https://x/products');
    eq(calls.length, 3, 'fetch calls'); eq(out.data, [1], 'body');
  });

  await test('Cart API preserves handling charges and the quoted total', async () => {
    setup(LOGGED_IN);
    const { getCart } = require('../src/physicalGold/api/physicalGoldApi');
    responder = () => res(200, { data: { handlingCharges: '10', totalPayableAmount: 7050 } });
    const cart = await getCart(7, 12);
    eq(cart.totalHandlingCharges, 10, 'handling');
    eq(cart.totalPayableAmount, 7050, 'quoted total');

    responder = () => res(200, { totalHandlingCharges: 0, handlingCharges: 10 });
    eq((await getCart(7)).totalHandlingCharges, 0, 'explicit zero');
    responder = () => res(200, {});
    eq((await getCart(7)).totalHandlingCharges, null, 'omitted handling charges');
    responder = () => res(404, {});
    eq((await getCart(7)).totalHandlingCharges, null, 'empty cart');
  });

  // ── 1b. Auth retry preserved ────────────────────────────────────────────
  await test('POST + 401 refreshes token and retries once with new token', async () => {
    const { api } = setup(LOGGED_IN);
    responder = (u, o) => {
      if (u.includes('/auth/refresh')) return res(200, { data: { accessToken: 'A2', refreshToken: 'R2', expiresIn: 3600 } });
      return o.headers.Authorization === 'Bearer A2' ? res(200, { data: { orderId: 9 } }) : res(401, {});
    };
    const out = await api.apiPost('https://x/order/createOrder', {});
    eq(out.data.orderId, 9, 'order'); eq(calls.map((c) => c.url.split('/').pop()), ['createOrder', 'refresh', 'createOrder'], 'sequence');
  });

  // ── 6. Expired session in order/payment calls ───────────────────────────
  await test('createOrder throws SESSION_EXPIRED (data.sessionExpired) when refresh fails', async () => {
    const { expiredCount } = setup(LOGGED_IN);
    const pg = require(path.join(ROOT, 'src/physicalGold/api/physicalGoldApi.js'));
    responder = (u) => (u.includes('/auth/refresh') ? res(401, {}) : res(401, {}));
    let err; try { await pg.createOrder({ userId: 7, addressId: 1, paymentMode: 'CASHFREE' }); } catch (e) { err = e; }
    eq(err && err.message, 'SESSION_EXPIRED', 'message'); eq(err.data.sessionExpired, true, 'flag'); eq(expiredCount(), 1, 'global handler');
  });
  await test('paymentWebhook throws (not a fake result) when session expired', async () => {
    setup(LOGGED_IN);
    const pg = require(path.join(ROOT, 'src/physicalGold/api/physicalGoldApi.js'));
    responder = () => res(401, {});
    let err; try { await pg.paymentWebhook('TRXN-1'); } catch (e) { err = e; }
    eq(err && err.message, 'SESSION_EXPIRED', 'message');
  });
  await test('paymentWebhook POST + 503 is called once', async () => {
    setup(LOGGED_IN);
    const pg = require(path.join(ROOT, 'src/physicalGold/api/physicalGoldApi.js'));
    responder = () => res(503, {});
    let err; try { await pg.paymentWebhook('TRXN-1'); } catch (e) { err = e; }
    eq(calls.length, 1, 'fetch calls'); eq(err.outcomeUnknown, true, 'outcomeUnknown');
  });
  await test('createOrder success path unchanged (same endpoint + payload)', async () => {
    setup(LOGGED_IN);
    const pg = require(path.join(ROOT, 'src/physicalGold/api/physicalGoldApi.js'));
    let body; responder = (u, o) => { body = o.body; return res(200, { data: { orderId: 5, orderNumber: 'ORD1', paymentSessionId: 'session_x' } }); };
    const out = await pg.createOrder({ userId: 7, addressId: 1, paymentMode: 'CASHFREE', notes: 'Physical Gold Order' });
    eq(out.orderId, 5, 'orderId'); eq(calls[0].url.endsWith('/order/createOrder'), true, 'url');
    eq(JSON.parse(body), { userId: 7, addressId: 1, paymentMode: 'CASHFREE', notes: 'Physical Gold Order' }, 'payload');
  });

  // ── 5. SecureStore migration ────────────────────────────────────────────
  const legacy = { accessToken: 'L.' + 'a'.repeat(1200), refreshToken: 'R.' + 'b'.repeat(1200), userId: 42, expiresIn: 3600, storedAt: 111 };
  await test('legacy AsyncStorage session migrates to SecureStore and is preserved', async () => {
    const { api } = setup();
    asyncStore.set('auth_tokens', JSON.stringify(legacy));
    const loaded = await api.loadPersistedTokens();
    eq(loaded, legacy, 'loaded record'); eq(asyncStore.has('auth_tokens'), false, 'legacy removed');
    eq(secure.has('oxygold_auth_ptr'), true, 'secure written');
    const again = await fresh('src/services/apiClient.js').loadPersistedTokens();
    eq(again, legacy, 'reload after migration');
  });
  await test('records > 2 KB are chunked; every chunk ≤ 2048 bytes; old slot cleaned', async () => {
    const { api } = setup();
    await api.persistTokens(legacy);
    await api.persistTokens({ accessToken: 'NEW', expiresIn: 60 });
    const loaded = await api.loadPersistedTokens();
    eq(loaded.accessToken, 'NEW', 'updated'); eq(loaded.userId, 42, 'merged userId kept'); eq(loaded.refreshToken, legacy.refreshToken, 'refresh kept');
    const slots = new Set([...secure.keys()].filter((k) => k !== 'oxygold_auth_ptr').map((k) => k.split('_')[2]));
    eq(slots.size, 1, 'only one slot left');
    for (const v of secure.values()) if (Buffer.byteLength(v) > 2048) throw new Error('chunk too large');
  });
  await test('clearPersistedTokens wipes SecureStore and legacy keys', async () => {
    const { api } = setup();
    await api.persistTokens(legacy); asyncStore.set('user', 'x'); asyncStore.set('auth_tokens', 'y');
    await api.clearPersistedTokens();
    eq(secure.size, 0, 'secure empty'); eq(asyncStore.size, 0, 'async empty');
    eq(await api.loadPersistedTokens(), null, 'nothing loaded');
  });
  await test('logoutService clears SecureStore', async () => {
    const { api, store } = setup(LOGGED_IN);
    await api.persistTokens(legacy);
    const { performLogout } = require(path.join(ROOT, 'src/services/logoutService.js'));
    responder = () => res(200, {});
    await performLogout({ refreshToken: 'R1', store, navigationRef: null });
    eq(secure.size, 0, 'secure empty'); eq(store.getState().auth.accessToken, null, 'redux cleared');
  });
  await test('SecureStore unavailable (old build / web) → AsyncStorage fallback works', async () => {
    secureCfg.available = false;
    const api = fresh('src/services/apiClient.js');
    await api.persistTokens({ accessToken: 'A' });
    eq(JSON.parse(asyncStore.get('auth_tokens')).accessToken, 'A', 'async used'); eq(secure.size, 0, 'secure untouched');
    eq((await api.loadPersistedTokens()).accessToken, 'A', 'load');
  });
  await test('SecureStore write failure → falls back without losing session', async () => {
    const api = fresh('src/services/apiClient.js');
    await api.persistTokens({ accessToken: 'OLD' });
    secureCfg.failWrites = true;
    await api.persistTokens({ accessToken: 'NEW' });
    eq((await api.loadPersistedTokens()).accessToken, 'NEW', 'latest token readable');
  });

  // ── 2. Payment result classification ────────────────────────────────────
  await test('classifyPaymentResult maps statuses (success / failed / pending)', async () => {
    const { classifyPaymentResult: c } = fresh('src/physicalGold/screens/PgPaymentHandlerScreen.js');
    eq(c({ status: 'SUCCESS' }), 'success', 'status SUCCESS');
    eq(c({ paymentStatus: 'SUCCESS' }), 'success', 'paymentStatus SUCCESS');
    eq(c({ orderStatus: 'CONFIRMED' }), 'success', 'CONFIRMED');
    eq(c({ paymentStatus: 'FAILED' }), 'failed', 'FAILED');
    eq(c({ status: 'USER_DROPPED' }), 'failed', 'USER_DROPPED');
    eq(c({ paymentStatus: 'PENDING' }), 'pending', 'PENDING');
    eq(c({}), 'pending', 'empty');
    eq(c(undefined), 'pending', 'undefined');
  });

  results.push(['----', '---------------- Phase 2 ----------------']);
  const pgApi = () => require(path.join(ROOT, 'src/physicalGold/api/physicalGoldApi.js'));

  // ── P2.1 Invoice error detection & de-duplication ───────────────────────
  await test('P2 invoice "already exists" detected from 500 body (old check missed it)', async () => {
    const { api } = setup(LOGGED_IN);
    const pg = pgApi();
    responder = () => res(500, { message: 'Invoice already exists for order 5' });
    let err; try { await pg.generateInvoice(5); } catch (e) { err = e; }
    eq(err.message, 'Server error. Please try again later.', 'apiClient message is generic');
    const oldCheck = err.message.includes('already exists') || err.message.includes('500');
    eq(oldCheck, false, 'old Phase-0 check');
    eq(pg.isInvoiceAlreadyExistsError(err), true, 'new check');
  });
  await test('P2 generic 500 / network errors are NOT treated as "already exists"', async () => {
    const pg = (setup(LOGGED_IN), pgApi());
    const { ApiError } = require(path.join(ROOT, 'src/services/apiClient.js'));
    eq(pg.isInvoiceAlreadyExistsError(new ApiError('Server error. Please try again later.', 500, { message: 'NullPointerException' })), false, '500 other');
    eq(pg.isInvoiceAlreadyExistsError(new ApiError('Network error.', 0, null)), false, 'network');
    eq(pg.isInvoiceAlreadyExistsError(new ApiError('x', 409, null)), true, '409');
    eq(pg.isInvoiceAlreadyExistsError(undefined), false, 'undefined');
  });
  await test('P2 concurrent generateInvoice calls send one POST; later calls send none', async () => {
    setup(LOGGED_IN); const pg = pgApi();
    responder = async () => { await new Promise((r) => setTimeout(r, 20)); return res(200, { data: { invoiceNumber: 'INV1' } }); };
    const [a, b] = await Promise.all([pg.generateInvoice(11), pg.generateInvoice('11')]);
    eq(calls.length, 1, 'POSTs for concurrent'); eq(a, b, 'same result');
    const c = await pg.generateInvoice(11);
    eq(calls.length, 1, 'POSTs after done'); eq(c.alreadyGenerated, true, 'flag');
    eq(calls[0].url.endsWith('/invoices/generate-from-order/11'), true, 'endpoint unchanged');
  });
  await test('P2 after "already exists", no further POSTs; after a real failure, retry allowed', async () => {
    setup(LOGGED_IN); const pg = pgApi();
    responder = () => res(500, { message: 'Invoice already exists' });
    await pg.generateInvoice(12).catch(() => {});
    await pg.generateInvoice(12);
    eq(calls.length, 1, 'no second POST for existing');
    calls = [];
    responder = () => res(503, {});
    await pg.generateInvoice(13).catch(() => {});
    responder = () => res(200, { data: { invoiceNumber: 'INV13' } });
    const ok = await pg.generateInvoice(13);
    eq(calls.length, 2, 'retry after real failure'); eq(ok.invoiceNumber, 'INV13', 'result');
  });

  // ── P2.1b Invoice download ──────────────────────────────────────────────
  const resetFs = () => { fsState.files.clear(); fsState.downloads = []; fsState.statuses = []; };
  await test('P2 invoice download: 401 → refresh → retry with new token succeeds', async () => {
    setup(LOGGED_IN); resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    responder = () => res(200, { data: { accessToken: 'A2', expiresIn: 3600 } });
    fsState.statuses = [401, 200];
    const uri = await dl.downloadInvoicePDF('ORD1', 'A1');
    eq(fsState.downloads.map((d) => d.auth), ['Bearer A1', 'Bearer A2'], 'tokens used');
    eq(fsState.downloads[0].url.endsWith('/oxygold-api/invoices/ORD1/pdf'), true, 'URL unchanged');
    eq(fsState.files.has(uri), true, 'file kept');
  });
  await test('P2 invoice download: expired token is refreshed before downloading', async () => {
    const { store } = setup(LOGGED_IN); resetFs();
    const authSlice = require(path.join(ROOT, 'src/store/authSlice.js'));
    store.dispatch(authSlice.setTokens({ accessToken: 'OLD', tokenExpiresAt: Date.now() - 1000 }));
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    responder = () => res(200, { data: { accessToken: 'FRESH', expiresIn: 3600 } });
    await dl.downloadInvoicePDF('ORD2', 'OLD');
    eq(fsState.downloads.map((d) => d.auth), ['Bearer FRESH'], 'single download with fresh token');
  });
  await test('P2 invoice download: 404 → NOT_FOUND and no broken PDF left on disk', async () => {
    setup(LOGGED_IN); resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    fsState.statuses = [404];
    let err; try { await dl.downloadInvoicePDF('ORD3', 'A1'); } catch (e) { err = e; }
    eq(err.code, 'NOT_FOUND', 'code'); eq(fsState.files.size, 0, 'file removed');
  });
  await test('P2 invoice download: refresh fails on 401 → UNAUTHORIZED (unchanged message)', async () => {
    const { expiredCount } = setup(LOGGED_IN); resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    responder = () => res(401, {});
    fsState.statuses = [401];
    let err; try { await dl.downloadInvoicePDF('ORD4', 'A1'); } catch (e) { err = e; }
    eq(err.code, 'UNAUTHORIZED', 'code'); eq(err.message, 'Session expired. Please login again.', 'message');
    eq(fsState.downloads.length, 1, 'no retry without token'); eq(expiredCount(), 1, 'global handler ran');
  });

  // ── P2.2 Hardware back mapping ──────────────────────────────────────────
  await test('P2 payment back: blocked while verifying; success→Home, failed→Cart, pending→Orders', async () => {
    const { paymentBackTarget: t } = fresh('src/physicalGold/screens/PgPaymentHandlerScreen.js');
    eq(t(true, null), null, 'verifying'); eq(t(true, 'pending'), null, 're-checking');
    eq(t(false, null), null, 'not started');
    eq(t(false, 'success'), 'PgHome', 'success'); eq(t(false, 'failed'), 'PgCart', 'failed');
    eq(t(false, 'pending'), 'PgOrders', 'pending');
  });

  // ── P2.5 Shared-service regression ──────────────────────────────────────
  await test('P2 getFreshAccessToken: guest → null; valid token returned without refresh', async () => {
    let { api } = setup();
    eq(await api.getFreshAccessToken(), null, 'guest');
    ({ api } = setup(LOGGED_IN));
    responder = () => { throw new Error('should not refresh'); };
    eq(await api.getFreshAccessToken(), 'A1', 'valid token'); eq(calls.length, 0, 'no network');
  });
  await test('P2 guest GET still sends X-API-KEY and no Authorization', async () => {
    const { api } = setup();
    responder = () => res(200, { data: [] });
    await api.apiGet('https://x/categories');
    eq(!!calls[0].headers['X-API-KEY'], true, 'guest key'); eq(calls[0].headers.Authorization, undefined, 'no bearer');
  });
  await test('P2 getUserOrders / getOrderDetails (GET) unchanged and still auto-retry on 503', async () => {
    setup(LOGGED_IN); const pg = pgApi();
    responder = (u, o, n) => (n === 1 ? res(503, {}) : res(200, { data: [{ orderId: 1 }] }));
    eq(await pg.getUserOrders(7), [{ orderId: 1 }], 'orders');
    eq(calls.map((c) => c.method), ['GET', 'GET'], 'retried GET');
    eq(calls[0].url.endsWith('/order/user/7'), true, 'endpoint');
  });

  results.push(['----', '---------------- Phase 3 ----------------']);

  // ── P3 Static integrity: every source compiles, every relative import
  //    resolves, and every named import is exported by its target. Guards
  //    the file moves done while splitting large screens. ────────────────
  await test('P3 all source files compile; relative imports + named exports resolve', async () => {
    const fs = require('fs');
    const { transform } = require(path.join(ROOT, 'node_modules/sucrase'));
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(d, e.name);
      return e.isDirectory() ? walk(p) : [p];
    });
    const files = [path.join(ROOT, 'App.js'), path.join(ROOT, 'index.js'), ...walk(path.join(ROOT, 'src'))]
      .filter((f) => f.endsWith('.js'));
    const resolveRel = (from, spec) => {
      const base = path.resolve(path.dirname(from), spec);
      for (const e of ['', '.js', path.sep + 'index.js']) {
        const f = base + e;
        if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
      }
      return null;
    };
    const exportsOf = (src) => {
      const names = new Set();
      for (const m of src.matchAll(/export\s+(?:const|let|var|function\*?|class|async\s+function)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
      for (const m of src.matchAll(/export\s+(?:const|let|var)\s*\{([^}]*)\}\s*=/g)) {
        m[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => names.add(s.split(':').pop().trim()));
      }
      for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
        m[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => names.add(s.split(/\s+as\s+/).pop().trim()));
      }
      if (/export\s+default\b/.test(src)) names.add('default');
      return { names, star: /export\s*\*\s*from/.test(src) };
    };
    const problems = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      try { transform(src, { transforms: ['jsx', 'imports'] }); } catch (e) { problems.push(`compile ${path.relative(ROOT, f)}: ${e.message}`); continue; }
      for (const m of src.matchAll(/import\s+([^'";]*?)\s+from\s+['"](\.[^'"]+)['"]/g)) {
        const target = resolveRel(f, m[2]);
        if (!target) { problems.push(`${path.relative(ROOT, f)}: cannot resolve ${m[2]}`); continue; }
        const ex = exportsOf(fs.readFileSync(target, 'utf8'));
        if (ex.star) continue;
        const clause = m[1];
        const named = (clause.match(/\{([^}]*)\}/) || [, ''])[1]
          .split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.split(/\s+as\s+/)[0].trim());
        const def = clause.replace(/\{[^}]*\}/, '').replace(/,/g, '').replace(/\*\s+as\s+\w+/, '').trim();
        if (def && !ex.names.has('default')) problems.push(`${path.relative(ROOT, f)}: no default export in ${m[2]}`);
        named.forEach((n) => { if (!ex.names.has(n)) problems.push(`${path.relative(ROOT, f)}: '${n}' not exported by ${m[2]}`); });
      }
    }
    if (problems.length) throw new Error('\n    ' + problems.join('\n    '));
  });

  await test('P3 logger: production drops warn/debug and strips response bodies from errors', async () => {
    const captured = { error: [], warn: [], log: [] };
    const orig = { error: console.error, warn: console.warn, log: console.log };
    ['error', 'warn', 'log'].forEach((k) => { console[k] = (...a) => captured[k].push(a); });
    try {
      global.__DEV__ = false;
      const { logger } = fresh('src/utils/logger.js');
      const { ApiError } = require(path.join(ROOT, 'src/services/apiClient.js'));
      logger.warn('noise'); logger.debug('noise');
      logger.error('[Test] failed:', new ApiError('Bad request', 400, { address: '12 Secret St', phone: '9999999999' }));
      eq(captured.warn.length + captured.log.length, 0, 'warn/debug dropped');
      eq(captured.error.length, 1, 'one error line');
      const line = JSON.stringify(captured.error[0]);
      eq(line.includes('Bad request') && line.includes('400'), true, 'message + status kept');
      eq(line.includes('Secret') || line.includes('9999'), false, 'body stripped');
      global.__DEV__ = true;
      const dev = fresh('src/utils/logger.js').logger;
      dev.warn('w');
      eq(captured.warn.length, 1, 'dev keeps warn');
    } finally {
      Object.assign(console, orig);
      delete global.__DEV__;
    }
  });

  await test('P3 invoice: failed refresh marks error sessionHandled → no duplicate alert', async () => {
    setup(LOGGED_IN); resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    responder = () => res(401, {});
    fsState.statuses = [401];
    let err; try { await dl.downloadInvoicePDF('ORD5', 'A1'); } catch (e) { err = e; }
    eq(err.sessionHandled, true, 'flag'); eq(dl.invoiceErrorMessage(err), null, 'no caller alert');
  });
  await test('P3 invoice: guest 401 is NOT marked handled (caller still alerts)', async () => {
    setup(); resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    fsState.statuses = [401];
    let err; try { await dl.downloadInvoicePDF('ORD6', 'GUESTTOKEN'); } catch (e) { err = e; }
    eq(err.sessionHandled, false, 'flag'); eq(dl.invoiceErrorMessage(err), 'Session expired. Please login again.', 'message');
  });
  await test('P3 invoiceErrorMessage: NOT_FOUND explained by order status; others unchanged', async () => {
    setup();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    const nf = new dl.InvoiceDownloadError('Invoice not found', 'NOT_FOUND');
    eq(dl.invoiceErrorMessage(nf, 'cancelled'), "Invoices aren't issued for cancelled orders.", 'cancelled');
    eq(/isn't available yet/.test(dl.invoiceErrorMessage(nf, 'PENDING')), true, 'pending');
    eq(dl.invoiceErrorMessage(new dl.InvoiceDownloadError('Network error. Please check your connection.', 'NETWORK_ERROR')),
      'Network error. Please check your connection.', 'network unchanged');
  });

  await test('P3 proactive invoice refresh failure alerts once and skips the stale download', async () => {
    const { expiredCount } = setup({ ...LOGGED_IN, expiresIn: 1 });
    resetFs();
    const dl = require(path.join(ROOT, 'src/utils/downloadInvoice.js'));
    responder = () => res(401, {});
    let error;
    try { await dl.downloadInvoicePDF('ORD7', 'A1'); } catch (caught) { error = caught; }
    eq(error?.code, 'UNAUTHORIZED', 'error code');
    eq(expiredCount(), 1, 'global alert');
    eq(dl.invoiceErrorMessage(error), null, 'no local alert');
    eq(fsState.downloads.length, 0, 'no stale download');
  });

  await test('P3 pending and cancelled orders hide invoice actions', async () => {
    const { canAccessOrderInvoice } = fresh('src/utils/downloadInvoice.js');
    for (const status of ['PENDING', ' cancelled ', 'CANCELED']) {
      eq(canAccessOrderInvoice(status), false, status);
    }
    for (const status of ['CONFIRMED', 'DELIVERED', 'PROCESSING', undefined]) {
      eq(canAccessOrderInvoice(status), true, String(status));
    }
  });

  await test('P3 COD confirmation retries the order lookup and routes hardware back Home', async () => {
    setup(LOGGED_IN);
    const React = require('react');
    const states = [];
    const effects = [];
    let stateIndex;
    let effectIndex;
    let pendingEffects;
    let back;
    const reactMock = {
      ...React,
      useState(initial) {
        const index = stateIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (next) => {
          states[index] = typeof next === 'function' ? next(states[index]) : next;
        }];
      },
      useEffect(run, deps) {
        const index = effectIndex++;
        const previous = effects[index];
        if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
        pendingEffects.push(() => {
          previous?.cleanup?.();
          effects[index] = { deps, cleanup: run() };
        });
      },
    };
    const native = MOCKS['react-native'];
    const load = Module._load;
    const reduxMock = { useSelector: () => 7 };
    const screenFile = 'PgPaymentStatusScreen.js';
    const screenPath = path.join(ROOT, 'src/physicalGold/screens', screenFile);
    function find(node, predicate) {
      if (!node || typeof node !== 'object') return null;
      if (predicate(node)) return node;
      for (const child of React.Children.toArray(node.props?.children)) {
        const match = find(child, predicate);
        if (match) return match;
      }
      return null;
    }
    try {
      Module._load = function (req, parent, isMain) {
        if (parent?.filename === screenPath) {
          if (req === 'react') return reactMock;
          if (req === 'react-redux') return reduxMock;
          if (req.startsWith('../components/')) return () => null;
          if (req === 'react-native') {
            return {
              ...native,
              View: 'View', Text: 'Text', ScrollView: 'ScrollView', TouchableOpacity: 'TouchableOpacity',
              BackHandler: {
                addEventListener: (_event, listener) => { back = listener; return { remove() {} }; },
              },
            };
          }
        }
        return load.call(this, req, parent, isMain);
      };
      const Screen = require(screenPath).default;
      const targets = [];
      const navigation = { isFocused: () => true, navigate: (target) => targets.push(target) };
      const route = { params: { orderId: 77, orderNumber: 'ORD77', totalAmount: 150000 } };
      const render = () => {
        stateIndex = effectIndex = 0;
        pendingEffects = [];
        const tree = Screen({ navigation, route });
        pendingEffects.forEach((run) => run());
        return tree;
      };
      const contains = (tree, text) => Boolean(find(tree, (node) => node.props?.children === text));
      responder = (_url, _opts, count) => count === 1
        ? res(404, {})
        : res(200, { data: { orderId: 77 } });
      render();
      await new Promise(setImmediate);
      const unavailable = render();
      eq(contains(unavailable, 'Confirmation Unavailable'), true, 'unavailable state');
      const retry = find(unavailable, (node) => node.type === 'TouchableOpacity' && contains(node, 'Retry'));
      retry.props.onPress();
      render();
      await new Promise(setImmediate);
      eq(contains(render(), 'Order Confirmed!'), true, 'successful retry');
      eq(calls.map(({ method, url }) => [method, url.endsWith('/order/77')]),
        [['GET', true], ['GET', true]], 'lookup only');
      eq(back(), true, 'back handled');
      eq(targets, ['PgHome'], 'back destination');
    } finally {
      effects.forEach(({ cleanup }) => cleanup?.());
      Module._load = load;
    }
  });

  results.push(['----', '---------------- UI: product cards ----------------']);
  const card = () => fresh('src/physicalGold/utils/productCardContent.js');

  await test('UI card title drops repeated weight/purity; one metadata line instead', async () => {
    const { getProductCardCopy: g } = card();
    eq(g('ASKOXY.AI Gold Coin – 5 Grams | 22KT 916'), { title: 'ASKOXY.AI Gold Coin – 5 Grams | 22KT 916', metadata: '5 g · 22KT 916' }, 'gold coin: full name kept');
    eq(g('OXYGOLD.AIJewellers Lakshmi Narasimha Silver Coin (5 Grams)'), { title: 'OXYGOLD.AI Jewellers Lakshmi Narasimha Silver Coin (5 Grams)', metadata: '5 g' }, 'full name, brand spacing fixed');
    eq(g('Lord Krishna Silver Coin 999 Fine', 5).title, 'Lord Krishna Silver Coin 999 Fine', 'name not trimmed');
    eq(g('Gold Bar', '10', '24K'), { title: 'Gold Bar', metadata: '10 g · 24K' }, 'API weight/purity used');
    eq(g('').title, 'Gold Product', 'empty name fallback');
    eq(g('ASKOXY.AI Gold Coin', 5, '22k').metadata, '5 g · 22K', 'purity case normalised');
    eq(g('Gold Coin 22kt 916').metadata, '22KT 916', 'kt normalised');
  });
  await test('UI discount badge only when real MRP exceeds price', async () => {
    const { getCardOffer: o } = card();
    eq(o(955, 1000), { percent: 5, original: '₹1,000' }, 'real discount');
    eq(o(1000, 1000), null, 'equal'); eq(o(1100, 1000), null, 'mrp lower'); eq(o(955, null), null, 'no mrp');
    eq(o('₹955', '₹1,000').percent, 5, 'formatted strings');
  });
  await test('UI price + out-of-stock come only from API values', async () => {
    const { formatCardPrice: f, isCardOutOfStock: s } = card();
    eq(f('57450'), '₹57,450', 'price'); eq(f(0), null, 'zero → "Price on request"'); eq(f(undefined), null, 'missing');
    eq(f('1000 - 2000'), '₹1,000–₹2,000', 'range');
    eq(f('855 - 855'), '₹855', 'equal range shows one price');
    eq(f('₹855 – ₹855'), '₹855', 'equal range with symbols');
    eq(s('OUT_OF_STOCK'), true, 'status'); eq(s('ACTIVE', 0), true, 'qty 0');
    eq(s('ACTIVE', ''), false, 'blank qty'); eq(s(undefined, null), false, 'unknown → in stock');
  });

  await test('UI Home filters: weight from variant → product → name; metal + weight filtering', async () => {
    const { getWeightGrams: w, getWeightOptions, filterProducts, formatGrams } = card();
    eq(w({ variants: [{ weight: '5' }], name: 'Coin 10 Grams' }), 5, 'variant wins');
    eq(w({ weight: '20g' }), 20, 'product weight with unit');
    eq(w({ productName: 'ASKOXY.AI Gold Coin – 10 Grams | 22KT 916' }), 10, 'from name');
    eq(w({ productName: 'Ganesh Silver Coin (20g)' }), 20, 'from name (20g)');
    eq(w({ productName: 'Gold Bar' }), null, 'unknown');
    eq(formatGrams(0.5), '0.5 g', 'decimal'); eq(formatGrams(10), '10 g', 'integer');
    const items = [
      { metal: 'gold', product: { id: 1, productName: 'Gold Coin 5 Grams' } },
      { metal: 'gold', product: { id: 2, productName: 'Gold Coin 10 Grams' } },
      { metal: 'silver', product: { id: 3, productName: 'Silver Coin (5g)' } },
      { metal: 'silver', product: { id: 4, productName: 'Silver Coin (20g)' } },
      { metal: 'silver', product: { id: 5, productName: 'Silver Gift' } },
    ];
    eq(getWeightOptions(items), [5, 10, 20], 'distinct sorted weights');
    eq(getWeightOptions(filterProducts(items, 'silver', null)), [5, 20], 'weights for silver only');
    eq(filterProducts(items, 'all', 5).map((i) => i.product.id), [1, 3], 'all metals, 5 g');
    eq(filterProducts(items, 'gold', null).map((i) => i.product.id), [1, 2], 'gold, any weight');
    eq(filterProducts(items, 'silver', null).length, 3, 'unknown weight kept under Any');
  });

  await test('UI responsive grid: 2 columns phones, 3 small tablets, 4 large tablets', async () => {
    const { gridColumnsForWidth: c } = fresh('src/physicalGold/hooks/useGridColumns.js');
    eq([c(320), c(360), c(411), c(599)], [2, 2, 2, 2], 'phones');
    eq([c(600), c(768), c(899)], [3, 3, 3], 'small tablets / foldables');
    eq([c(900), c(1280)], [4, 4], 'large tablets');
  });

  results.forEach(([s, n]) => console.log(`${s}  ${n}`));
  const failed = results.filter(([s]) => s === "FAIL").length;
  const total = results.filter(([s]) => s !== "----").length;
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})();
