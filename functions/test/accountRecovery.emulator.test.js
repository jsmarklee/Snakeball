"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test.skip("account recovery emulator suite (run through firebase emulators:exec)", () => {});
} else {
  const { initializeApp, deleteApp } = require("firebase-admin/app");
  const { getFirestore, FieldValue } = require("firebase-admin/firestore");
  const {
    createAccountRecoveryService,
    credentialClaimId,
  } = require("../accountRecovery");
  const {
    collectAccountFamilyUids,
    deleteAccountFamily,
    markAccountDeleting,
  } = require("../accountDeletion");
  const { deleteUserSessions } = require("../deleteSessions");

  const app = initializeApp({ projectId: `snakeball-recovery-${process.pid}` }, `recovery-${process.pid}`);
  const db = getFirestore(app);
  const deletedAuthUids = [];
  const auth = {
    async createCustomToken(uid) { return `token:${uid}`; },
    async deleteUser(uid) { deletedAuthUids.push(uid); },
  };
  const recovery = createAccountRecoveryService({ db, auth, FieldValue });
  const credential = (suffix) => `${"A".repeat(42)}${suffix}`;

  test.after(async () => { await deleteApp(app); });

  test("two simultaneous credential claims converge on one owner", async () => {
    const value = credential("1");
    const results = await Promise.all([
      recovery.resolveCredential({ currentUid: "claim-a", kind: "ios_keychain_v2", credential: value }),
      recovery.resolveCredential({ currentUid: "claim-b", kind: "ios_keychain_v2", credential: value }),
    ]);
    const owners = new Set(results.map((result) => result.ownerUid));
    assert.equal(owners.size, 1);
    assert.equal(results.filter((result) => result.newlyBound).length, 1);
    assert.equal(results.filter((result) => result.customToken).length, 1);

    const claim = await db.collection("recovery_claims")
      .doc(credentialClaimId("ios_keychain_v2", value)).get();
    assert.equal(claim.data().ownerUid, results[0].ownerUid);
  });

  test("simultaneous code generation returns one persistent code", async () => {
    await db.collection("users").doc("code-owner").set({ coins: 10 });
    const results = await Promise.all([
      recovery.issueRecoveryCode({ uid: "code-owner" }),
      recovery.issueRecoveryCode({ uid: "code-owner" }),
    ]);
    assert.equal(results[0].code, results[1].code);
    const codeDocs = await db.collection("recovery_codes").where("ownerUid", "==", "code-owner").get();
    assert.equal(codeDocs.size, 1);
  });

  test("only one simultaneous recovery-code redemption succeeds", async () => {
    await db.collection("users").doc("redeem-owner").set({ name: "Original", coins: 99 });
    const issued = await recovery.issueRecoveryCode({ uid: "redeem-owner" });
    const settled = await Promise.allSettled([
      recovery.redeemRecoveryCode({ currentUid: "redeem-target-a", code: issued.code }),
      recovery.redeemRecoveryCode({ currentUid: "redeem-target-b", code: issued.code }),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(settled.filter((result) => result.status === "rejected").length, 1);
    const source = await db.collection("users").doc("redeem-owner").get();
    assert.equal(source.data().coins, 99);
    assert.equal(source.data().recoveryCode, undefined);
  });

  test("redeeming a code transfers the provisional platform claim", async () => {
    await db.collection("users").doc("transfer-owner").set({ coins: 77 });
    const value = credential("2");
    await recovery.resolveCredential({
      currentUid: "transfer-target",
      kind: "android_backup_v2",
      credential: value,
    });
    const issued = await recovery.issueRecoveryCode({ uid: "transfer-owner" });
    const result = await recovery.redeemRecoveryCode({ currentUid: "transfer-target", code: issued.code });
    assert.equal(result.customToken, "token:transfer-owner");
    const claim = await db.collection("recovery_claims")
      .doc(credentialClaimId("android_backup_v2", value)).get();
    assert.equal(claim.data().ownerUid, "transfer-owner");
  });

  test("a legacy user-document code is accepted once during cutover", async () => {
    const legacyCode = "SNB-ABCD-2345";
    await db.collection("users").doc("legacy-code-owner").set({
      name: "Legacy",
      recoveryCode: legacyCode,
    });
    const result = await recovery.redeemRecoveryCode({
      currentUid: "legacy-code-target",
      code: legacyCode,
    });
    assert.equal(result.customToken, "token:legacy-code-owner");
    const source = await db.collection("users").doc("legacy-code-owner").get();
    assert.equal(source.data().recoveryCode, undefined);
    await assert.rejects(() => recovery.redeemRecoveryCode({
      currentUid: "legacy-code-target-2",
      code: legacyCode,
    }));
  });

  test("a legacy tombstone binds new credentials to its live successor", async () => {
    await db.collection("users").doc("old-a").set({ migrated_to: "old-b" });
    await db.collection("users").doc("old-b").set({ migrated_to: "live-c" });
    await db.collection("users").doc("live-c").set({ coins: 5 });
    const result = await recovery.resolveCredential({
      currentUid: "old-a",
      kind: "ios_keychain_v2",
      credential: credential("3"),
    });
    assert.equal(result.ownerUid, "live-c");
    assert.equal(result.customToken, "token:live-c");
  });

  test("account deletion removes the complete legacy family and anonymizes receipts", async () => {
    const oldUid = "delete-old";
    const liveUid = "delete-live";
    await db.collection("users").doc(oldUid).set({ migrated_to: liveUid, name: "Old" });
    await db.collection("users").doc(liveUid).set({ name: "Live", coins: 12 });
    await db.collection("leaderboard_global").doc(oldUid).set({ best: 1 });
    await db.collection("leaderboard_global").doc(liveUid).set({ best: 2 });
    await db.collection("leaderboard_weekly_202636").doc(oldUid).set({ best: 1 });
    await db.collection("leaderboard_weekly_202636").doc(liveUid).set({ best: 2 });
    await db.collection("game_sessions").add({ uid: oldUid });
    await db.collection("game_sessions").add({ uid: liveUid });
    await db.collection("processed_transactions").doc("delete-tx").set({ uid: oldUid, transaction_id: "t1" });
    await recovery.resolveCredential({
      currentUid: liveUid,
      kind: "ios_keychain_v2",
      credential: credential("4"),
    });
    await recovery.issueRecoveryCode({ uid: liveUid });

    const uids = await collectAccountFamilyUids(db, liveUid);
    await markAccountDeleting(db, uids, FieldValue);
    const authStart = deletedAuthUids.length;
    const result = await deleteAccountFamily({
      db,
      auth,
      FieldValue,
      accountRecovery: recovery,
      deleteUserSessions,
      uids,
      primaryUid: liveUid,
    });
    assert.equal(result.uidsDeleted, 2);
    assert.equal(result.sessionsDeleted, 2);
    assert.equal(result.cleanupPending, false);
    assert.equal((await db.collection("users").doc(oldUid).get()).exists, false);
    assert.equal((await db.collection("users").doc(liveUid).get()).exists, false);
    assert.equal((await db.collection("leaderboard_global").doc(liveUid).get()).exists, false);
    assert.equal((await db.collection("leaderboard_weekly_202636").doc(oldUid).get()).exists, false);
    assert.equal((await db.collection("game_sessions").where("uid", "in", uids).get()).empty, true);
    assert.equal((await db.collection("recovery_claims").where("ownerUid", "==", liveUid).get()).empty, true);
    assert.equal((await db.collection("recovery_codes").where("ownerUid", "==", liveUid).get()).empty, true);
    assert.equal((await db.collection("processed_transactions").doc("delete-tx").get()).data().uid, undefined);
    assert.deepEqual(deletedAuthUids.slice(authStart), [oldUid, liveUid]);
  });
}
