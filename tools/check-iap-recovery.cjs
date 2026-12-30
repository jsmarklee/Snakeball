'use strict';

// node tools/check-iap-recovery.cjs
// Run the actual server module with no credentials, SDK, network or persistence.
// Serialized commits, with an optional scripted conflict. No real locks or SDK retries.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const filename = join(__dirname, '../functions/iapVerification.js');
const server = new vm.Script(readFileSync(filename, 'utf8'), { filename });
const products = {
  'coins.5000': { coins: 5000 },
  'coins.30000': { coins: 30000 },
  'gems.small': { gems: 50 },
  'gems.big': { gems: 200 },
};
const initial = { coins: 37, gems: 8, name: 'preserve' };
const bundleId = 'studio.hodgepodge.snakeball';
const secrets = { bundleId, issuerId: 'fake', keyId: 'fake', privateKey: 'fake', googlePlayServiceAccount: '{}' };

class FakeJWT {
  setProtectedHeader() { return this; }
  setIssuer() { return this; }
  setIssuedAt() { return this; }
  setExpirationTime() { return this; }
  setAudience() { return this; }
  sign() { return 'fake'; }
}

function fixture(platform, sku = 'coins.5000', options = {}) {
  const { env = 'Production', tester = 'unlisted' } = options;
  const key = 'processed_transactions/' + platform + ':token';
  let docs = { 'users/player': { ...initial } };
  const calls = { config: 0, verify: 0, sandbox: 0, consume: 0, consumed: 0, transactions: 0 };
  const errors = [], markers = [];
  const store = { purchaseState: options.state ?? 0, consumptionState: 0 };
  const ledger = {
    uid: 'player', product_id: sku, platform, grant: products[sku], environment: env,
    processed_at: 'timestamp', transaction_id: 'token',
    original_transaction_id: platform === 'ios' ? 'original' : null,
  };
  function seedWinner(overrides) {
    docs[key] = structuredClone({ ...ledger, ...overrides });
    const { grant } = docs[key];
    docs['users/player'] = { ...initial, coins: initial.coins + (grant.coins || 0), gems: initial.gems + (grant.gems || 0) };
  }
  if (options.legacy) seedWinner(options.legacy);
  let queue = Promise.resolve();
  const snapshot = value => ({ exists: value !== undefined, data: () => structuredClone(value) });
  const db = {
    collection: name => ({
      doc(id) {
        const path = name + '/' + id;
        return {
          path,
          async update(patch) {
            markers.push({ path, patch: structuredClone(patch), state: store.consumptionState });
            if (options.failFirstUpdate && markers.length === 1) throw new Error('private-response');
            if (!docs[path]) throw new Error('missing document');
            Object.assign(docs[path], structuredClone(patch));
          },
          async get() {
            if (path !== 'config/test_accounts') return snapshot(docs[path]);
            calls.config++;
            if (tester === 'error') throw new Error('config unavailable');
            if (tester === 'missing') return snapshot(undefined);
            return snapshot({ uids: [tester === 'listed' ? 'player' : 'other'] });
          },
        };
      },
    }),
    runTransaction(fn) {
      calls.transactions++;
      const result = queue.then(async () => {
        const attempt = async next => fn({
          get: async ref => snapshot(docs[ref.path]),
          set({ path }, value, opts) {
            next[path] = { ...(opts?.merge ? next[path] : {}), ...structuredClone(value) };
          },
        });
        if (options.conflict && !docs[key]) {
          await attempt(structuredClone(docs)); // discarded writes and return value
          seedWinner(options.conflict);
        }
        const next = structuredClone(docs);
        const value = await attempt(next);
        if (options.abort) throw new Error('commit interrupted');
        docs = next;
        return value;
      });
      queue = result.catch(() => {});
      return result;
    },
  };

  async function fetch(url) {
    assert.equal(platform, 'ios');
    const sandbox = url.includes('storekit-sandbox.');
    assert.equal(url, 'https://api.storekit' + (sandbox ? '-sandbox' : '') + '.itunes.apple.com/inApps/v1/transactions/token');
    if (sandbox) calls.sandbox++;
    else calls.verify++;
    if (options.denied || (env === 'Sandbox' && !sandbox)) {
      return { ok: false, status: options.denied ? 403 : 404, text: async () => 'fixture' };
    }
    const payload = {
      transactionId: 'token', originalTransactionId: 'original',
      environment: env, productId: options.receiptSku || sku, type: 'Consumable',
      revocationDate: options.revoked ? 1234 : null,
    };
    const signedTransactionInfo = 'fake.' + Buffer.from(JSON.stringify(payload)).toString('base64url') + '.fake';
    return { ok: true, json: async () => ({ signedTransactionInfo }) };
  }

  async function request({ url, method = 'GET' }) {
    assert.equal(platform, 'android');
    const base = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/' +
      bundleId + '/purchases/products/' + sku + '/tokens/token';
    if (method === 'POST') {
      calls.consume++;
      assert.equal(url, base + ':consume');
      assert.ok(docs[key], 'commit before consume');
      if (options.failFirstConsume && calls.consume === 1) throw new Error('private-response');
      if (store.consumptionState === 1) throw new Error('already consumed');
      store.consumptionState = 1;
      calls.consumed++;
      if (options.lostResponse && calls.consume === 1) throw new Error('private-response');
      return {};
    }
    calls.verify++;
    assert.equal(method, 'GET');
    assert.equal(url, base);
    if (options.denied) throw new Error('store denied');
    return { data: { ...store, purchaseType: env === 'Sandbox' ? 0 : undefined } };
  }

  const modules = {
    'firebase-admin/firestore': { getFirestore: () => db, FieldValue: { serverTimestamp: () => 'timestamp' } },
    jose: { SignJWT: FakeJWT, importPKCS8: async () => 'fake' },
    'google-auth-library': { GoogleAuth: class { async getClient() { return { request }; } } },
    https: {},
  };
  const mod = { exports: {} };
  server.runInNewContext({
    module: mod, Buffer, fetch, console: { log() {}, error(...args) { errors.push(args.join(' ')); } },
    require(name) { assert.ok(Object.hasOwn(modules, name), name); return modules[name]; },
  });

  return {
    calls, errors, markers, store,
    read: () => structuredClone(docs),
    async buy(uid = 'player', product = sku) {
      return structuredClone(await mod.exports.verifyAndFulfill(uid, platform, 'token', product, secrets));
    },
    checkGrant(marked = platform === 'android') {
      const grant = products[sku];
      assert.deepEqual(docs, {
        'users/player': { ...initial, coins: initial.coins + (grant.coins || 0), gems: initial.gems + (grant.gems || 0) },
        [key]: {
          ...ledger, ...(marked ? { android_consumed_at: 'timestamp' } : {}),
        },
      });
      for (const marker of markers) {
        assert.deepEqual(marker, { path: key, patch: { android_consumed_at: 'timestamp' }, state: 1 });
      }
      if (marked) assert.ok(markers.length > 0);
    },
    async checkDenied(pattern) {
      await assert.rejects(this.buy(), pattern);
      assert.deepEqual(docs, { 'users/player': initial });
      assert.equal(calls.consume, 0);
    },
  };
}

for (const platform of ['ios', 'android']) {
  for (const [sku, grant] of Object.entries(products)) {
    test(platform + ' ' + sku + ' grants once across repeat and other account', async () => {
      const f = fixture(platform, sku);
      const expected = { success: true, productId: sku, grant, already_processed: false };
      assert.deepEqual(await f.buy(), expected);
      f.checkGrant();
      const repeat = { ...expected, already_processed: true };
      assert.deepEqual(await f.buy(), repeat);
      assert.deepEqual(await f.buy('other', sku === 'gems.big' ? 'coins.5000' : 'gems.big'), repeat);
      f.checkGrant();
      const count = platform === 'android' ? 1 : 0;
      assert.deepEqual(f.calls, { config: 0, verify: 1, sandbox: 0, consume: count, consumed: count, transactions: 1 });
    });
  }

  test(platform + ' concurrent requests commit one balance delta and one ledger row', async t => {
    const f = fixture(platform, 'gems.big');
    const results = await Promise.all([f.buy(), f.buy()]);
    assert.equal(f.calls.verify, 2);
    assert.equal(f.calls.transactions, 2);
    f.checkGrant();
    t.diagnostic(JSON.stringify({ already_processed: results.map(r => r.already_processed), consumeAttempts: f.calls.consume }));
    assert.deepEqual(results.map(r => r.already_processed).sort(), [false, true]);
    for (const result of results) {
      assert.deepEqual(result, { success: true, productId: 'gems.big', grant: products['gems.big'],
        already_processed: result.already_processed });
    }
    assert.equal(f.calls.consume, platform === 'android' ? 1 : 0);
  });

  test(platform + ' invalid SKU and verification rejection', async () => {
    const bad = fixture(platform, 'unknown');
    await bad.checkDenied(/INVALID_PRODUCT/);
    assert.equal(bad.calls.verify, 0);
    await fixture(platform, 'gems.small', { denied: true }).checkDenied(
      platform === 'ios' ? /APP_STORE_VERIFICATION_FAILED: 403/ : /store denied/);
  });

  for (const tester of ['missing', 'error', 'unlisted', 'listed']) {
    test(platform + ' sandbox with test_accounts ' + tester, async () => {
      const f = fixture(platform, 'gems.small', { env: 'Sandbox', tester });
      if (platform === 'ios' || tester === 'listed') {
        await f.buy();
        f.checkGrant();
        assert.equal(f.calls.consumed, platform === 'android' ? 1 : 0);
      } else {
        await f.checkDenied(/NON_PRODUCTION_TRANSACTION: Sandbox/);
      }
      assert.equal(f.calls.config, 1);
      assert.equal(f.calls.sandbox, platform === 'ios' ? 1 : 0);
    });
  }
}

test('ios revoked and product mismatch', async () => {
  await fixture('ios', 'gems.big', { revoked: true }).checkDenied(/TRANSACTION_REVOKED/);
  await fixture('ios', 'gems.big', { receiptSku: 'gems.small' }).checkDenied(/PRODUCT_ID_MISMATCH/);
});

test('android cancelled and pending', async () => {
  for (const state of [1, 2]) {
    await fixture('android', 'coins.5000', { state }).checkDenied(new RegExp('GOOGLE_PLAY_INVALID_STATE: purchaseState=' + state));
  }
});

test('android consume outage then replay preserves grant and completes consumption', async () => {
  const f = fixture('android', 'coins.30000', { failFirstConsume: true });
  await f.buy();
  f.checkGrant(false);
  assert.equal(f.markers.length, 0);
  assert.equal(f.calls.consume, 1);
  assert.equal(f.calls.consumed, 0);
  assert.ok(f.errors.some(message => message.includes('Google Play consumption pending')));
  assert.doesNotMatch(f.errors.join(' '), /private-response|token|player|coins\.30000/);
  assert.equal((await f.buy()).already_processed, true);
  f.checkGrant();
  assert.equal(f.calls.consumed, 1, 'replay must recover consumption, attempts=' + f.calls.consume);
  assert.equal(f.calls.verify, 2);
  assert.equal(f.calls.consume, 2);
  await checkSettled(f);
});

async function checkSettled(f) {
  const before = f.read();
  const counts = { ...f.calls };
  const updates = f.markers.length;
  assert.equal((await f.buy()).already_processed, true);
  assert.deepEqual(f.read(), before);
  assert.deepEqual(f.calls, counts);
  assert.equal(f.markers.length, updates);
}

for (const failure of ['lostResponse', 'failFirstUpdate']) {
  test('android ' + failure + ' repairs marker only after Play confirms consumption', async () => {
    const f = fixture('android', 'gems.small', { [failure]: true });
    assert.equal((await f.buy()).already_processed, false);
    f.checkGrant(false);
    assert.equal(f.markers.length, failure === 'lostResponse' ? 0 : 1);
    assert.equal(f.calls.consumed, 1);
    assert.equal((await f.buy()).already_processed, true);
    f.checkGrant();
    assert.equal(f.calls.verify, 2);
    assert.equal(f.calls.consume, 1);
    assert.doesNotMatch(f.errors.join(' '), /private-response|token|player/);
    await checkSettled(f);
  });
}

test('android legacy grant interrupted before consumption, including a second outage', async () => {
  const f = fixture('android', 'coins.5000', { legacy: {}, failFirstConsume: true });
  assert.equal((await f.buy()).already_processed, true);
  f.checkGrant(false);
  assert.equal(f.markers.length, 0);
  assert.equal((await f.buy()).already_processed, true);
  f.checkGrant();
  assert.equal(f.calls.transactions, 0);
  assert.equal(f.calls.verify, 2);
  assert.equal(f.calls.consume, 2);
  assert.equal(f.calls.consumed, 1);
  await checkSettled(f);
});

test('android mismatched replay never calls Play or edits the ledger', async () => {
  for (const [legacy, uid, sku] of [
    [{}, 'other', 'coins.5000'], [{}, 'player', 'gems.big'],
    [{ platform: 'ios' }], [{ transaction_id: 'other' }], [{ transaction_id: undefined }],
    [{ product_id: 'unknown' }, 'player', 'unknown'],
    [{ uid: undefined }], [{ product_id: undefined }],
  ]) {
    const f = fixture('android', 'coins.5000', { legacy });
    const before = f.read();
    assert.deepEqual(await f.buy(uid, sku), {
      success: true, already_processed: true, productId: before['processed_transactions/android:token'].product_id,
      grant: products['coins.5000'],
    });
    assert.deepEqual(f.read(), before);
    assert.equal(f.calls.verify, 0);
    assert.equal(f.calls.consume, 0);
    assert.equal(f.markers.length, 0);
  }
});

test('android replay waits on failed GET, non-purchases and unknown consumption states', async () => {
  for (const [purchaseState, consumptionState, denied] of [
    [0, 0, true], [1, 0], [2, 0], [1, 1], [undefined, 0],
    [0, undefined], [0, null], [0, '0'], [0, 2],
  ]) {
    const options = { legacy: {}, denied };
    const f = fixture('android', 'gems.big', options);
    Object.assign(f.store, { purchaseState, consumptionState });
    assert.equal((await f.buy()).already_processed, true);
    f.checkGrant(false);
    assert.equal(f.calls.verify, 1);
    assert.equal(f.calls.consume, 0);
    assert.equal(f.markers.length, 0);
    Object.assign(f.store, { purchaseState: 0, consumptionState: 0 });
    options.denied = false;
    assert.equal((await f.buy()).already_processed, true);
    f.checkGrant();
    assert.equal(f.calls.consume, 1);
  }
});

test('android interrupted commit cannot consume or mark', async () => {
  const f = fixture('android', 'gems.big', { abort: true });
  await f.checkDenied(/commit interrupted/);
  assert.equal(f.markers.length, 0);
});

for (const platform of ['ios', 'android']) {
  test(platform + ' transaction retry returns committed winner, ignoring discarded callback', async () => {
    const conflict = { product_id: 'coins.5000', grant: { coins: 4321 } };
    const f = fixture(platform, 'gems.big', { conflict });
    assert.deepEqual(await f.buy(), {
      success: true, already_processed: true, productId: conflict.product_id, grant: conflict.grant,
    });
    assert.deepEqual(f.read()['users/player'], { ...initial, coins: initial.coins + 4321 });
    assert.equal(f.calls.consume, 0);
    assert.equal(f.markers.length, 0);
  });
}

test('android racing replays of one legacy grant never credit it twice', async () => {
  const f = fixture('android', 'gems.small', { legacy: {} });
  const responses = await Promise.all([f.buy(), f.buy()]);
  assert.ok(responses.every(r => r.success && r.already_processed));
  assert.equal(f.calls.transactions, 0);
  assert.equal(f.calls.consumed, 1);
  f.checkGrant();
  await checkSettled(f);
});
