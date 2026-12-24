#!/usr/bin/env node
"use strict";

// Production migration is deliberately dry-run by default. It never prints raw stableId
// or recovery codes. Apply only after reviewing the audit counts and taking a Firestore backup.

const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const {
  credentialClaimId,
  recoveryCodeClaimId,
  validateRecoveryCode,
} = require("../accountRecovery");

const apply = process.argv.includes("--apply");
const projectArg = process.argv.find((arg) => arg.startsWith("--project="));
const projectId = projectArg?.slice("--project=".length);
if (!projectId) {
  console.error("Usage: node scripts/migrateRecoveryV2.cjs --project=PROJECT_ID [--apply]");
  process.exit(2);
}

const db = getFirestore(initializeApp({ projectId }));

function resolveLiveUid(users, startingUid) {
  const visited = new Set();
  let uid = startingUid;
  for (let depth = 0; depth < 100; depth++) {
    if (!uid || visited.has(uid)) throw new Error(`invalid migration chain at uid=${startingUid}`);
    visited.add(uid);
    const data = users.get(uid) || {};
    const successor = data.migrated_to || data.superseded_by;
    if (!successor) {
      if (data.account_status === "migrated") throw new Error(`migrated uid has no successor: ${uid}`);
      return uid;
    }
    uid = successor;
  }
  throw new Error(`migration chain too deep at uid=${startingUid}`);
}

async function main() {
  const snapshot = await db.collection("users").get();
  const users = new Map(snapshot.docs.map((doc) => [doc.id, doc.data() || {}]));
  const credentialClaims = new Map();
  const codeClaims = new Map();
  const stableDocs = [];
  const codeDocs = [];

  for (const [uid, data] of users) {
    const ownerUid = resolveLiveUid(users, uid);
    if (typeof data.stableId === "string" && data.stableId.length >= 8) {
      const id = credentialClaimId("legacy_stable_v1", data.stableId);
      const owners = credentialClaims.get(id) || new Set();
      owners.add(ownerUid);
      credentialClaims.set(id, owners);
      stableDocs.push({ uid, id, ownerUid });
    }
    if (typeof data.recoveryCode === "string") {
      try {
        const normalized = validateRecoveryCode(data.recoveryCode);
        const id = recoveryCodeClaimId(normalized);
        const owners = codeClaims.get(id) || new Set();
        owners.add(ownerUid);
        codeClaims.set(id, owners);
        codeDocs.push({ uid, id, ownerUid });
      } catch (_error) {
        throw new Error(`invalid legacy recovery code on uid=${uid}`);
      }
    }
  }

  for (const [id, owners] of [...credentialClaims, ...codeClaims]) {
    if (owners.size !== 1) throw new Error(`claim ${id.slice(0, 12)} has multiple live owners`);
  }

  const existingCredentialClaims = await Promise.all(
    [...credentialClaims].map(async ([id, owners]) => ({
      id,
      expected: [...owners][0],
      doc: await db.collection("recovery_claims").doc(id).get(),
    }))
  );
  const existingCodeClaims = await Promise.all(
    [...codeClaims].map(async ([id, owners]) => ({
      id,
      expected: [...owners][0],
      doc: await db.collection("recovery_codes").doc(id).get(),
    }))
  );
  for (const item of [...existingCredentialClaims, ...existingCodeClaims]) {
    if (item.doc.exists && item.doc.data()?.ownerUid !== item.expected) {
      throw new Error(`existing claim owner mismatch: ${item.id.slice(0, 12)}`);
    }
  }

  const summary = {
    mode: apply ? "apply" : "dry-run",
    projectId,
    users: users.size,
    stableIdDocuments: stableDocs.length,
    credentialClaims: credentialClaims.size,
    recoveryCodeDocuments: codeDocs.length,
    recoveryCodeClaims: codeClaims.size,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (!apply) return;

  const estimatedWrites = stableDocs.length + credentialClaims.size + codeDocs.length + codeClaims.size;
  if (estimatedWrites > 450) throw new Error(`migration requires pagination (${estimatedWrites} writes)`);
  const batch = db.batch();
  for (const [id, owners] of credentialClaims) {
    batch.set(db.collection("recovery_claims").doc(id), {
      ownerUid: [...owners][0],
      kind: "legacy_stable_v1",
      credentialVersion: 1,
      generation: 1,
      migratedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  for (const item of stableDocs) {
    batch.update(db.collection("users").doc(item.uid), { stableId: FieldValue.delete() });
  }
  for (const [id, owners] of codeClaims) {
    batch.set(db.collection("recovery_codes").doc(id), {
      ownerUid: [...owners][0],
      status: "active",
      migratedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  }
  for (const item of codeDocs) {
    batch.update(db.collection("users").doc(item.uid), { recoveryCodeHash: item.id });
  }
  await batch.commit();
  console.log(`Applied ${estimatedWrites} migration writes. Raw stableId fields were removed.`);
}

main().catch((error) => {
  console.error(`Migration aborted: ${error.message}`);
  process.exit(1);
});
