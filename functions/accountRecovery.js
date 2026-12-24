"use strict";

const crypto = require("crypto");

const RECOVERY_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const RECOVERY_CODE_RE = /^SNB-[A-Z0-9]{4}-[A-Z0-9]{4}(?:-[A-Z0-9]{4})?$/;
const RECOVERY_RATE_WINDOW_MS = 10 * 60 * 1000;
const RECOVERY_RATE_MAX = 10;
const KNOWN_BAD_CREDENTIALS = new Set([
  "unknown_ios_device",
  "unknown_android_device",
  "unknown_device",
]);

const CREDENTIAL_KINDS = Object.freeze({
  ios_keychain_v2: { min: 43, max: 64, pattern: /^[A-Za-z0-9_-]+$/ },
  android_backup_v2: { min: 43, max: 64, pattern: /^[A-Za-z0-9_-]+$/ },
  toss_user_v1: { min: 1, max: 64, pattern: /^[^\s]+$/ },
  legacy_stable_v1: { min: 8, max: 128, pattern: /^[A-Za-z0-9_-]+$/ },
});

class RecoveryError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RecoveryError";
    this.code = code;
  }
}

function sha256(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function validateCredential(kind, credential) {
  const spec = CREDENTIAL_KINDS[kind];
  if (!spec || typeof credential !== "string") {
    throw new RecoveryError("invalid-argument", "지원하지 않는 복구 자격증명입니다.");
  }
  if (KNOWN_BAD_CREDENTIALS.has(credential.toLowerCase())) {
    throw new RecoveryError("invalid-argument", "공용 폴백 자격증명은 사용할 수 없습니다.");
  }
  if (credential.length < spec.min || credential.length > spec.max || !spec.pattern.test(credential)) {
    throw new RecoveryError("invalid-argument", "복구 자격증명 형식이 올바르지 않습니다.");
  }
  return credential;
}

function credentialClaimId(kind, credential) {
  validateCredential(kind, credential);
  return sha256(`snakeball:credential:${kind}:${credential}`);
}

function normalizeRecoveryCode(code) {
  if (typeof code !== "string") return "";
  return code.toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, "");
}

function validateRecoveryCode(code) {
  const normalized = normalizeRecoveryCode(code);
  if (!RECOVERY_CODE_RE.test(normalized)) {
    throw new RecoveryError("invalid-argument", "복구 코드 형식이 올바르지 않습니다.");
  }
  return normalized;
}

function recoveryCodeClaimId(code) {
  return sha256(`snakeball:recovery-code:v2:${validateRecoveryCode(code)}`);
}

function generateRecoveryCode() {
  let raw = "";
  for (let i = 0; i < 12; i++) raw += RECOVERY_ALPHABET[crypto.randomInt(RECOVERY_ALPHABET.length)];
  return `SNB-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

function isAccountInactive(data) {
  return !!(data && (
    data.migrated_to || data.superseded_by ||
    data.account_status === "migrated" || data.account_status === "deleting"
  ));
}

function assertAccountActive(data) {
  if (isAccountInactive(data)) {
    throw new RecoveryError("failed-precondition", "ACCOUNT_MIGRATED");
  }
}

function timestampMillis(value) {
  if (!value) return null;
  if (typeof value.toMillis === "function") return value.toMillis();
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function isIgnorableBootstrapDocument(data) {
  if (!data) return true;
  const allowed = new Set(["tossUserKey", "tossLoginLinkedAt"]);
  return Object.keys(data).every((key) => allowed.has(key));
}

function mapCodeSnapshot(snapshot) {
  if (!snapshot || !snapshot.exists) {
    throw new RecoveryError("not-found", "복구 코드를 찾을 수 없습니다.");
  }
  const data = snapshot.data() || {};
  if (!data.ownerUid || data.status === "used") {
    throw new RecoveryError("not-found", "복구 코드를 찾을 수 없습니다.");
  }
  const expiresMs = timestampMillis(data.expiresAt);
  if (expiresMs != null && expiresMs <= Date.now()) {
    throw new RecoveryError("deadline-exceeded", "복구 코드가 만료되었습니다.");
  }
  return data;
}

function createAccountRecoveryService({ db, auth, FieldValue }) {
  if (!db || !auth || !FieldValue) throw new Error("account recovery dependencies are required");

  async function resolveLiveUid(tx, startingUid) {
    let uid = startingUid;
    const visited = new Set();
    for (let depth = 0; depth < 16; depth++) {
      if (!uid || visited.has(uid)) {
        throw new RecoveryError("failed-precondition", "RECOVERY_CHAIN_CORRUPT");
      }
      visited.add(uid);
      const userDoc = await tx.get(db.collection("users").doc(uid));
      if (!userDoc.exists) return uid;
      const data = userDoc.data() || {};
      const successor = data.migrated_to || data.superseded_by;
      if (!successor) {
        assertAccountActive(data);
        return uid;
      }
      uid = successor;
    }
    throw new RecoveryError("failed-precondition", "RECOVERY_CHAIN_TOO_DEEP");
  }

  async function resolveCredential({ currentUid, kind, credential }) {
    if (!currentUid) throw new RecoveryError("unauthenticated", "인증이 필요합니다.");
    const claimId = credentialClaimId(kind, credential);
    const claimRef = db.collection("recovery_claims").doc(claimId);

    const result = await db.runTransaction(async (tx) => {
      const claimDoc = await tx.get(claimRef);
      if (claimDoc.exists) {
        const claim = claimDoc.data() || {};
        if (!claim.ownerUid) throw new RecoveryError("failed-precondition", "RECOVERY_CLAIM_CORRUPT");
        const liveOwnerUid = await resolveLiveUid(tx, claim.ownerUid);
        tx.set(claimRef, {
          ownerUid: liveOwnerUid,
          generation: liveOwnerUid === claim.ownerUid ? (claim.generation || 1) : (claim.generation || 1) + 1,
          updatedAt: FieldValue.serverTimestamp(),
          lastUsedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
        return { ownerUid: liveOwnerUid, newlyBound: false, claimId };
      }
      const liveOwnerUid = await resolveLiveUid(tx, currentUid);
      tx.set(claimRef, {
        ownerUid: liveOwnerUid,
        kind,
        credentialVersion: Number((kind.match(/_v(\d+)$/) || [])[1]) || 1,
        generation: 1,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ownerUid: liveOwnerUid, newlyBound: true, claimId };
    });

    if (result.ownerUid === currentUid) return { ...result, customToken: null };
    const customToken = await auth.createCustomToken(result.ownerUid, { recoveryVersion: 2 });
    return { ...result, customToken };
  }

  async function issueRecoveryCode({ uid, expiresAt = null, issuedBy = "user" }) {
    if (!uid) throw new RecoveryError("unauthenticated", "인증이 필요합니다.");

    for (let attempts = 0; attempts < 8; attempts++) {
      const candidate = generateRecoveryCode();
      const candidateHash = recoveryCodeClaimId(candidate);
      const candidateRef = db.collection("recovery_codes").doc(candidateHash);
      try {
        return await db.runTransaction(async (tx) => {
          const userRef = db.collection("users").doc(uid);
          const userDoc = await tx.get(userRef);
          const userData = userDoc.exists ? userDoc.data() : {};
          assertAccountActive(userData);

          if (userData.recoveryCode && userData.recoveryCodeHash) {
            const existingRef = db.collection("recovery_codes").doc(userData.recoveryCodeHash);
            const existingDoc = await tx.get(existingRef);
            if (existingDoc.exists && existingDoc.data()?.ownerUid === uid) {
              return { code: userData.recoveryCode, reused: true };
            }
          }

          const collision = await tx.get(candidateRef);
          if (collision.exists) throw new RecoveryError("already-exists", "RECOVERY_CODE_COLLISION");

          tx.set(candidateRef, {
            ownerUid: uid,
            createdAt: FieldValue.serverTimestamp(),
            expiresAt: expiresAt || null,
            issuedBy,
            status: "active",
          });
          tx.set(userRef, {
            recoveryCode: candidate,
            recoveryCodeHash: candidateHash,
            createdAt: userData.createdAt || FieldValue.serverTimestamp(),
          }, { merge: true });
          return { code: candidate, reused: false };
        });
      } catch (error) {
        if (error instanceof RecoveryError && error.message === "RECOVERY_CODE_COLLISION") continue;
        throw error;
      }
    }
    throw new RecoveryError("internal", "복구 코드 생성에 실패했습니다.");
  }

  async function checkRecoveryRateLimit(uid) {
    const ref = db.collection("recovery_rate_limits").doc(uid);
    const now = Date.now();
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      const data = doc.exists ? doc.data() : {};
      const start = Number(data.windowStartedMs) || 0;
      const inWindow = now - start < RECOVERY_RATE_WINDOW_MS;
      const count = inWindow ? (Number(data.count) || 0) : 0;
      if (count >= RECOVERY_RATE_MAX) {
        throw new RecoveryError("resource-exhausted", "복구 시도가 너무 많습니다. 잠시 후 다시 시도하세요.");
      }
      tx.set(ref, {
        windowStartedMs: inWindow ? start : now,
        count: count + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  async function redeemRecoveryCode({ currentUid, code, force = false }) {
    if (!currentUid) throw new RecoveryError("unauthenticated", "인증이 필요합니다.");
    const normalized = validateRecoveryCode(code);
    const codeHash = recoveryCodeClaimId(normalized);
    const codeRef = db.collection("recovery_codes").doc(codeHash);

    await checkRecoveryRateLimit(currentUid);

    // Mint before consuming, but never return it until the transaction wins. This avoids
    // burning a one-time code if token signing is misconfigured while still allowing only
    // one concurrent caller to receive a token.
    const preliminaryDoc = await codeRef.get();
    let ownerUid;
    let legacyCode = false;
    if (preliminaryDoc.exists) {
      ownerUid = mapCodeSnapshot(preliminaryDoc).ownerUid;
    } else {
      // V1은 users 문서에 평문 코드만 저장했다. 출시 전 전환 기간 동안 그 코드를
      // 버리지 않되, source 문서를 트랜잭션에서 다시 읽고 필드를 삭제해 1회만 성공시킨다.
      const legacy = await db.collection("users").where("recoveryCode", "==", normalized).limit(2).get();
      if (legacy.size !== 1) throw new RecoveryError("not-found", "복구 코드를 찾을 수 없습니다.");
      ownerUid = legacy.docs[0].id;
      assertAccountActive(legacy.docs[0].data() || {});
      legacyCode = true;
    }
    if (ownerUid === currentUid) throw new RecoveryError("failed-precondition", "SELF_RECOVERY_CODE");
    const customToken = await auth.createCustomToken(ownerUid, { recoveryVersion: 2 });

    const result = await db.runTransaction(async (tx) => {
      const currentCodeDoc = await tx.get(codeRef);
      const sourceRef = db.collection("users").doc(ownerUid);
      const targetRef = db.collection("users").doc(currentUid);
      const sourceDoc = await tx.get(sourceRef);
      const targetDoc = await tx.get(targetRef);
      const targetCredentialClaims = await tx.get(
        db.collection("recovery_claims").where("ownerUid", "==", currentUid).limit(20)
      );
      const targetCodeClaims = await tx.get(
        db.collection("recovery_codes").where("ownerUid", "==", currentUid).limit(20)
      );
      if (!sourceDoc.exists) throw new RecoveryError("not-found", "복구할 계정 데이터가 없습니다.");
      const sourceData = sourceDoc.data() || {};
      assertAccountActive(sourceData);

      if (legacyCode) {
        if (currentCodeDoc.exists || sourceData.recoveryCode !== normalized) {
          throw new RecoveryError("not-found", "복구 코드를 찾을 수 없습니다.");
        }
      } else {
        const claim = mapCodeSnapshot(currentCodeDoc);
        if (claim.ownerUid !== ownerUid) throw new RecoveryError("aborted", "RECOVERY_CODE_CHANGED");
      }

      if (targetDoc.exists && !isIgnorableBootstrapDocument(targetDoc.data()) && !force) {
        throw new RecoveryError("already-exists", "EXISTING_DATA");
      }

      if (!legacyCode) tx.delete(codeRef);
      for (const claimDoc of targetCredentialClaims.docs) {
        const claim = claimDoc.data() || {};
        if (claim.ownerUid !== currentUid) throw new RecoveryError("aborted", "RECOVERY_CLAIM_CHANGED");
        tx.set(claimDoc.ref, {
          ownerUid,
          generation: (claim.generation || 1) + 1,
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      for (const targetCodeDoc of targetCodeClaims.docs) {
        // 덮어쓴 임시/기존 target 계정의 복구코드는 더는 그 계정을 되살리면 안 된다.
        tx.delete(targetCodeDoc.ref);
      }
      tx.set(sourceRef, {
        recoveryCode: FieldValue.delete(),
        recoveryCodeHash: FieldValue.delete(),
        recoveryCodeUsedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      if (targetDoc.exists) {
        tx.set(targetRef, {
          recoveryCode: FieldValue.delete(),
          recoveryCodeHash: FieldValue.delete(),
          tossUserKey: FieldValue.delete(),
          tossLoginLinkedAt: FieldValue.delete(),
          superseded_by: ownerUid,
          account_status: "migrated",
          migrated_at: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
      return { name: sourceData.name || null, bestScore: sourceData.bestScore || 0 };
    });

    return { recovered: true, customToken, ownerUid, ...result };
  }

  async function deleteClaimsForUid(uid) {
    let deleted = 0;
    for (const collectionName of ["recovery_claims", "recovery_codes"]) {
      const snap = await db.collection(collectionName).where("ownerUid", "==", uid).get();
      if (snap.empty) continue;
      const batch = db.batch();
      for (const doc of snap.docs) {
        batch.delete(doc.ref);
        deleted++;
      }
      await batch.commit();
    }
    const rateLimitRef = db.collection("recovery_rate_limits").doc(uid);
    const rateLimitDoc = await rateLimitRef.get();
    if (rateLimitDoc.exists) {
      await rateLimitRef.delete();
      deleted++;
    }
    return deleted;
  }

  return {
    resolveCredential,
    issueRecoveryCode,
    redeemRecoveryCode,
    deleteClaimsForUid,
  };
}

module.exports = {
  CREDENTIAL_KINDS,
  KNOWN_BAD_CREDENTIALS,
  RECOVERY_CODE_RE,
  RecoveryError,
  createAccountRecoveryService,
  credentialClaimId,
  generateRecoveryCode,
  isAccountInactive,
  normalizeRecoveryCode,
  recoveryCodeClaimId,
  validateCredential,
  validateRecoveryCode,
};
