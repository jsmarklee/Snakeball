"use strict";

async function collectAccountFamilyUids(db, startingUid, maxUids = 100) {
  const found = new Set();
  const queue = [startingUid];
  while (queue.length) {
    const uid = queue.shift();
    if (!uid || found.has(uid)) continue;
    if (found.size >= maxUids) throw new Error("ACCOUNT_FAMILY_TOO_LARGE");
    found.add(uid);

    const doc = await db.collection("users").doc(uid).get();
    const data = doc.exists ? (doc.data() || {}) : {};
    for (const successor of [data.migrated_to, data.superseded_by]) {
      if (typeof successor === "string" && successor) queue.push(successor);
    }
    for (const field of ["migrated_to", "superseded_by"]) {
      const predecessors = await db.collection("users").where(field, "==", uid).limit(maxUids).get();
      for (const predecessor of predecessors.docs) queue.push(predecessor.id);
    }
  }
  return [...found];
}

async function commitDeletes(db, refs, pageSize = 400) {
  let deleted = 0;
  for (let offset = 0; offset < refs.length; offset += pageSize) {
    const batch = db.batch();
    const page = refs.slice(offset, offset + pageSize);
    for (const ref of page) batch.delete(ref);
    await batch.commit();
    deleted += page.length;
  }
  return deleted;
}

async function markAccountDeleting(db, uids, FieldValue) {
  for (let offset = 0; offset < uids.length; offset += 400) {
    const batch = db.batch();
    for (const uid of uids.slice(offset, offset + 400)) {
      batch.set(db.collection("users").doc(uid), {
        account_status: "deleting",
        deletionRequestedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    }
    await batch.commit();
  }
}

async function anonymizeTransactions(db, uids, FieldValue) {
  let anonymized = 0;
  for (const uid of uids) {
    while (true) {
      const docs = await db.collection("processed_transactions").where("uid", "==", uid).limit(400).get();
      if (docs.empty) break;
      const batch = db.batch();
      for (const doc of docs.docs) {
        batch.update(doc.ref, {
          uid: FieldValue.delete(),
          accountDeletedAt: FieldValue.serverTimestamp(),
        });
        anonymized++;
      }
      await batch.commit();
    }
  }
  return anonymized;
}

async function deleteAccountFamily({
  db,
  auth,
  FieldValue,
  accountRecovery,
  deleteUserSessions,
  uids,
  primaryUid = null,
}) {
  let sessionsDeleted = 0;
  let recoveryClaimsDeleted = 0;
  for (const uid of uids) {
    const sessions = await deleteUserSessions(db, uid);
    if (sessions.truncated) throw new Error(`GAME_SESSIONS_TRUNCATED:${uid}`);
    sessionsDeleted += sessions.deleted;
    recoveryClaimsDeleted += await accountRecovery.deleteClaimsForUid(uid);
  }

  const transactionsAnonymized = await anonymizeTransactions(db, uids, FieldValue);
  const collections = await db.listCollections();
  const leaderboardCollections = collections.filter((collection) => collection.id.startsWith("leaderboard_"));
  const refs = [];
  for (const uid of uids) {
    // The calling UID's deleting tombstone stays until its Auth record is gone. If an
    // earlier cleanup step fails, the still-authenticated client therefore cannot recreate
    // an active economy document while the scheduled job is pending.
    if (uid !== primaryUid) refs.push(db.collection("users").doc(uid));
    for (const collection of leaderboardCollections) refs.push(collection.doc(uid));
  }
  let firestoreDocumentsDeleted = await commitDeletes(db, refs);

  const authOrder = [
    ...uids.filter((uid) => uid !== primaryUid),
    ...uids.filter((uid) => uid === primaryUid),
  ];
  for (const uid of authOrder) {
    try {
      await auth.deleteUser(uid);
    } catch (error) {
      if (error?.code !== "auth/user-not-found") throw error;
    }
  }
  let cleanupPending = false;
  if (primaryUid && uids.includes(primaryUid)) {
    try {
      firestoreDocumentsDeleted += await commitDeletes(db, [db.collection("users").doc(primaryUid)]);
    } catch (_error) {
      // Auth is already deleted: the client must be told to sign out. Keep the deletion
      // job so the scheduler can finish this final idempotent document delete.
      cleanupPending = true;
    }
  }
  return {
    uidsDeleted: uids.length,
    sessionsDeleted,
    recoveryClaimsDeleted,
    transactionsAnonymized,
    firestoreDocumentsDeleted,
    cleanupPending,
  };
}

module.exports = {
  anonymizeTransactions,
  collectAccountFamilyUids,
  commitDeletes,
  deleteAccountFamily,
  markAccountDeleting,
};
