"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  RecoveryError,
  credentialClaimId,
  generateRecoveryCode,
  isAccountInactive,
  normalizeRecoveryCode,
  recoveryCodeClaimId,
  validateCredential,
  validateRecoveryCode,
} = require("../accountRecovery");

test("v2 platform credentials accept 32-byte base64url values", () => {
  const credential = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
  assert.equal(validateCredential("ios_keychain_v2", credential), credential);
  assert.equal(validateCredential("android_backup_v2", credential), credential);
});

test("known fallback credentials are always rejected", () => {
  assert.throws(
    () => validateCredential("legacy_stable_v1", "unknown_ios_device"),
    (error) => error instanceof RecoveryError && error.code === "invalid-argument"
  );
});

test("credential hashes are domain-separated by platform kind", () => {
  const value = "AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcde";
  assert.notEqual(
    credentialClaimId("ios_keychain_v2", value),
    credentialClaimId("android_backup_v2", value)
  );
});

test("new recovery codes have twelve unambiguous characters", () => {
  for (let i = 0; i < 100; i++) {
    const code = generateRecoveryCode();
    assert.match(code, /^SNB-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/);
    assert.equal(validateRecoveryCode(code), code);
  }
});

test("legacy eight-character codes remain readable during cutover", () => {
  assert.equal(normalizeRecoveryCode(" snb-abcd-2345 "), "SNB-ABCD-2345");
  assert.equal(validateRecoveryCode("SNB-ABCD-2345"), "SNB-ABCD-2345");
});

test("recovery code hashes normalize equivalent user input", () => {
  assert.equal(
    recoveryCodeClaimId("snb-abcd-2345-efgh"),
    recoveryCodeClaimId(" SNB-ABCD-2345-EFGH ")
  );
});

test("migrated and superseded documents are both inactive", () => {
  assert.equal(isAccountInactive({ migrated_to: "u2" }), true);
  assert.equal(isAccountInactive({ superseded_by: "u3" }), true);
  assert.equal(isAccountInactive({ account_status: "migrated" }), true);
  assert.equal(isAccountInactive({ account_status: "deleting" }), true);
  assert.equal(isAccountInactive({ coins: 10 }), false);
});
