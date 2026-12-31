/**
 * Snakeball — Cloud Functions (서버 권위 리더보드 + 안티치트)
 *
 * MinefieldSweeper의 세션 기반 안티치트 패턴을 엔들리스 러너에 맞게 이식.
 * 함수: startRun (세션 발급) → submitScore (세션 검증 + 점수 등록) , setName (닉네임).
 *
 * 리더보드는 클라이언트가 Firestore에서 직접 top-N 읽기 (firestore.rules에서
 * leaderboard_* 는 read 허용 / write 차단). 쓰기는 이 함수들(Admin SDK)만 가능.
 */

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { checkBlocklist } = require("./blocklist");
const { verifyAndFulfill, restorePEM, httpsRequestWithMtls } = require("./iapVerification");
const coin = require("./coinSystem");
const { deleteUserSessions } = require("./deleteSessions");
const {
  collectAccountFamilyUids,
  deleteAccountFamily,
  markAccountDeleting,
} = require("./accountDeletion");
const {
  RecoveryError,
  createAccountRecoveryService,
  isAccountInactive,
} = require("./accountRecovery");

initializeApp();
const db = getFirestore();
const accountRecovery = createAccountRecoveryService({ db, auth: getAuth(), FieldValue });

function throwRecoveryError(error) {
  if (error instanceof RecoveryError) throw new HttpsError(error.code, error.message);
  throw error;
}

// MinefieldSweeper와 동일 리전 (한국 사용자/Toss 대상).
const REGION = "asia-northeast3";

// ─── IAP 검증용 시크릿 (verifyAndFulfillPurchase에 바인딩) ─────
// 값은 `firebase functions:secrets:set <NAME>` 으로 설정 (배포 전 필수).
//
//  APP_STORE_KEY_ID / APP_STORE_ISSUER_ID / APP_STORE_PRIVATE_KEY
//    → App Store Connect > Users and Access > Integrations > In-App Purchase 키.
//      KEY_ID = 키 ID, ISSUER_ID = Issuer ID, PRIVATE_KEY = 다운로드한 .p8 내용.
//  GOOGLE_PLAY_SERVICE_ACCOUNT
//    → Google Play Console에 연결한 GCP 서비스 계정의 JSON 키 (androidpublisher 권한).
//  TOSS_IAP_API_KEY / TOSS_IAP_BASE_URL / TOSS_MTLS_CERT / TOSS_MTLS_KEY
//    → Toss 개발자 콘솔. BASE_URL=https://apps-in-toss-api.toss.im,
//      CERT/KEY = 콘솔 > mTLS 인증서에서 발급한 client cert(.crt)/key(.key) PEM.
const appStoreKeyId = defineSecret("APP_STORE_KEY_ID");
const appStoreIssuerId = defineSecret("APP_STORE_ISSUER_ID");
const appStorePrivateKey = defineSecret("APP_STORE_PRIVATE_KEY");
const googlePlayServiceAccount = defineSecret("GOOGLE_PLAY_SERVICE_ACCOUNT");
const tossIapApiKey = defineSecret("TOSS_IAP_API_KEY");
const tossIapBaseUrl = defineSecret("TOSS_IAP_BASE_URL");
const tossMtlsCert = defineSecret("TOSS_MTLS_CERT");
const tossMtlsKey = defineSecret("TOSS_MTLS_KEY");

/** Parse the common Apps in Toss response envelope without logging tokens or PII. */
function parseTossSuccess(response, operation) {
  if (!response || response.status < 200 || response.status >= 300) {
    throw new Error(`${operation}_HTTP_${response?.status || "ERROR"}`);
  }
  let data;
  try {
    data = JSON.parse(response.text);
  } catch (_error) {
    throw new Error(`${operation}_INVALID_JSON`);
  }
  if (data.resultType !== "SUCCESS" || !data.success) {
    throw new Error(`${operation}_FAILED`);
  }
  return data.success;
}

/**
 * Exchange a one-time Toss authorization code on the server and retain only the
 * app-scoped userKey. Access/refresh tokens and the mandatory name field are discarded.
 */
exports.linkTossLogin = onCall(
  {
    region: REGION,
    secrets: [tossIapBaseUrl, tossMtlsCert, tossMtlsKey],
  },
  async (request) => {
    if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
    const { authorizationCode, referrer } = request.data || {};
    if (typeof authorizationCode !== "string" || authorizationCode.length < 8 || authorizationCode.length > 4096) {
      throw new HttpsError("invalid-argument", "유효한 Toss 인가 코드가 필요합니다.");
    }
    if (referrer !== "DEFAULT" && referrer !== "SANDBOX") {
      throw new HttpsError("invalid-argument", "유효한 Toss 로그인 환경이 필요합니다.");
    }

    const baseUrl = (tossIapBaseUrl.value() || "").replace(/\/$/, "");
    const cert = restorePEM(tossMtlsCert.value());
    const key = restorePEM(tossMtlsKey.value());
    if (!baseUrl || !cert || !key) {
      throw new HttpsError("failed-precondition", "Toss 서버 인증 설정이 완료되지 않았습니다.");
    }

    try {
      const tokenResponse = await httpsRequestWithMtls(
        `${baseUrl}/api-partner/v1/apps-in-toss/user/oauth2/generate-token`,
        { method: "POST", body: { authorizationCode, referrer } },
        cert,
        key
      );
      const token = parseTossSuccess(tokenResponse, "TOSS_LOGIN_TOKEN");
      if (typeof token.accessToken !== "string" || token.accessToken.length < 16) {
        throw new Error("TOSS_LOGIN_TOKEN_MISSING");
      }

      const profileResponse = await httpsRequestWithMtls(
        `${baseUrl}/api-partner/v1/apps-in-toss/user/oauth2/login-me`,
        { method: "GET", headers: { Authorization: `Bearer ${token.accessToken}` } },
        cert,
        key
      );
      const profile = parseTossSuccess(profileResponse, "TOSS_LOGIN_PROFILE");
      if (profile.userKey === undefined || profile.userKey === null || String(profile.userKey).length > 64) {
        throw new Error("TOSS_LOGIN_USER_KEY_MISSING");
      }

      const resolved = await accountRecovery.resolveCredential({
        currentUid: request.auth.uid,
        kind: "toss_user_v1",
        credential: String(profile.userKey),
      });
      await db.collection("users").doc(resolved.ownerUid).set({
        tossUserKey: String(profile.userKey),
        tossLoginLinkedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
      return { linked: true, customToken: resolved.customToken };
    } catch (error) {
      if (error instanceof RecoveryError) throwRecoveryError(error);
      console.error("linkTossLogin failed:", error.message);
      throw new HttpsError("permission-denied", "Toss 로그인 연동에 실패했습니다.");
    }
  }
);

// ─── 안티치트 상수 ────────────────────────────────────────────
//
// Snakeball 점수 = score(큐브 파괴 × 콤보 배수) + floor(gameTimer).
// 콤보 배수는 5콤보마다 +0.5 (x1 → x1.5 @5 → x2 @10 ...)로 사실상 상한이 있고,
// 큐브 점수도 HP 비례라 초당 수백 점이 현실적인 상한이다. 따라서:
//   - MAX_SCORE_PER_SEC: 초당 허용 점수. 매우 빠른 콤보 폭발을 감안해 넉넉히 300.
//   - BASE_BUFFER: 0초 세션에 허용하는 고정 여유분.
// 검증식: score <= MAX_SCORE_PER_SEC * min(elapsedSeconds, MAX_CREDITED_SECONDS) + BASE_BUFFER.
const MAX_SCORE_PER_SEC = 300;
// ⚠️ BASE_BUFFER 를 다시 올리지 말 것. 이전 값 2000 은 주석에 "시계 오차 흡수"라고
//    적혀 있었지만 **사실이 아니다** — startedAt 은 FieldValue.serverTimestamp() 이고
//    비교 대상도 서버 Date.now() 라 클라 시계가 개입할 여지가 없다. 그 결과 startRun →
//    즉시 submitScore({score:2000}) 만으로 플레이 없이 리더보드 1위를 먹을 수 있었다
//    (2026-07 기준 실제 1위 137점). 남는 실제 여유는 startRun 왕복 지연뿐이고,
//    minInstances 1→0 이후 콜드스타트가 커진 걸 감안해도 200 이면 충분하다.
const BASE_BUFFER = 200;
// 경과시간 크레딧 상한 — 세션을 열어두고 30분(SESSION_TTL_MS)을 흘려보내면
// 300 * 1800 = 540,000 점이 "정상"으로 통과했다. 실제 런은 볼 공급 한계 때문에
// 이 근처까지 가지 못하므로 10분에서 자른다.
const MAX_CREDITED_SECONDS = 600;
// 절대 상한 — 어떤 세션 길이여도 이 이상은 비현실적.
const ABSOLUTE_MAX_SCORE = 100_000_000;
// 세션 TTL — 너무 오래된 세션으로 제출 시도 차단 (30분).
const SESSION_TTL_MS = 30 * 60 * 1000;
// rank 카운트 쿼리 상한 (비용 보호).
const RANK_QUERY_CAP = 1000;

/**
 * ISO 주차(YYYYWW) 키 — KST 기준.
 * 주간 리더보드 컬렉션 이름 leaderboard_weekly_{YYYYWW} 에 사용.
 */
function isoWeekKeyKST(date = new Date()) {
  // KST = UTC+9
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  // UTC 메서드로 KST 보정된 값을 읽는다 (DST 없는 한국에 안전).
  const d = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()));
  // ISO 주차: 목요일 기준
  const dayNum = (d.getUTCDay() + 6) % 7; // 월=0 ... 일=6
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
  return `${d.getUTCFullYear()}${String(week).padStart(2, "0")}`;
}

/** 닉네임 정리 + 검증. 통과하면 정리된 문자열, 아니면 HttpsError throw. */
function sanitizeName(raw) {
  if (typeof raw !== "string") {
    throw new HttpsError("invalid-argument", "이름이 필요합니다.");
  }
  const trimmed = raw.trim();
  if (trimmed.length < 1 || trimmed.length > 16) {
    throw new HttpsError("invalid-argument", "이름은 1~16자여야 합니다.");
  }
  if (checkBlocklist(trimmed).blocked) {
    throw new HttpsError("invalid-argument", "사용할 수 없는 이름입니다.");
  }
  return trimmed;
}

// ─── 런 텔레메트리 (game_sessions 기록용) ─────────────────────
// ⚠️ 돈/점수 경로가 아니다. 여기 값은 리더보드 점수나 코인 지급 계산에 일절 쓰이지
//    않고, 오직 game_sessions 문서에 "이 런이 실제로 어땠는지"를 남기는 분석용이다.
//    startedAt/endedAt 으로 런의 "길이"는 이미 알 수 있었지만 "내용"(점수·큐브·볼)은
//    어디에도 남지 않아 "이탈 전에 얼마나 진행했나"를 영원히 답할 수 없었다.
// 조작된 숫자가 집계 평균을 망치지 않도록 상식적인 상한으로 클램프만 한다.
// 상한을 넘겼다고 제출을 거부하지는 않는다 — 점수 자체는 이미 안티치트를 통과했고,
// 텔레메트리 때문에 정상 플레이의 점수 등록이 막히면 안 된다.
const RUN_STAT_CAPS = { cubes: 100000, megas: 1000, revives: 20, combo: 1000, balls: 100000, pickupCoins: 100000 };
const RUN_END_REASONS = ["death", "quit"];

/**
 * sanitizeRunStats — 클라가 보고한 런 통계를 텔레메트리용으로 정리.
 * 숫자가 아니거나 음수/NaN 이면 0, 상한 초과면 캡, 소수는 내림.
 * 항상 모든 필드를 채운 객체를 반환한다 — 필드가 빠지면 나중에 집계 쿼리
 * (예: run.cubes 로 정렬/필터)에서 그 문서가 통째로 사라지기 때문.
 */
function sanitizeRunStats(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const clamp = (v, cap) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), cap);
  };
  return {
    cubes: clamp(src.cubes, RUN_STAT_CAPS.cubes),
    megas: clamp(src.megas, RUN_STAT_CAPS.megas),
    revives: clamp(src.revives, RUN_STAT_CAPS.revives),
    combo: clamp(src.combo, RUN_STAT_CAPS.combo),
    balls: clamp(src.balls, RUN_STAT_CAPS.balls),
    pickupCoins: clamp(src.pickupCoins, RUN_STAT_CAPS.pickupCoins),
    endReason: RUN_END_REASONS.includes(src.endReason) ? src.endReason : "unknown",
  };
}

/**
 * 런 텔레메트리(platform/appVersion) 정리 — 클라 문자열을 문서에 그대로 쓰지 않기 위한 관문.
 *
 * 클라가 보낸 값을 검증 없이 game_sessions 문서에 넣으면 임의 길이·임의 내용의 문자열을
 * 서버 문서에 심을 수 있게 된다(문서 비대화 + 집계/대시보드 오염). 그래서 여기서 좁힌다:
 *   - platform  : 허용 목록에 없는 값은 전부 "unknown" (자유 문자열 금지)
 *   - appVersion: 버전에 쓰이는 문자만 남기고 16자에서 컷
 *
 * sanitizeName 과 달리 **절대 throw 하지 않는다.** 텔레메트리는 부가정보일 뿐이고,
 * 여기서 던지면 세션 발급이 실패해 게임이 리더보드 없이 돌게 된다. 이상값은 "unknown".
 * 상수를 함수 안에 둔 이유: firebase-admin 부팅 없이 이 함수만 떼어내 단위검증할 수 있게.
 */
function sanitizeTelemetry(raw) {
  const ALLOWED_PLATFORMS = ["ios", "android", "toss", "web"];
  const APP_VERSION_MAX_LEN = 16;
  const src = raw && typeof raw === "object" ? raw : {};
  const platform = ALLOWED_PLATFORMS.includes(src.platform) ? src.platform : "unknown";
  let appVersion = "unknown";
  if (typeof src.appVersion === "string") {
    const cleaned = src.appVersion
      .trim()
      .replace(/[^0-9A-Za-z._+-]/g, "")
      .slice(0, APP_VERSION_MAX_LEN);
    if (cleaned.length > 0) appVersion = cleaned;
  }
  return { platform, appVersion };
}

/**
 * startRun — 게임 시작 시 세션 발급 (안티치트 앵커).
 * 입력: { platform?, appVersion? } — 텔레메트리 전용(선택). 누락/이상값이면 "unknown".
 * game_sessions/{token} = { uid, startedAt, used:false, platform, appVersion } 생성.
 * 반환: { sessionToken }.  ← 반환 shape 은 계약이다. 절대 바꾸지 말 것.
 */
exports.startRun = onCall({ region: REGION, minInstances: 0 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  }
  const uid = request.auth.uid;

  // 채널/버전 태깅 — iOS/Android/Toss/Web 4개 채널로 동시에 나가면, 사후에 "이 런이 어느
  // 채널·어느 버전에서 나왔는지"를 복원할 방법이 없다(백필 불가). 붙일 수 있는 유일한
  // 지점이 세션 발급 시점이라 여기서 기록한다. 클라 문자열은 신뢰하지 않는다.
  const telemetry = sanitizeTelemetry(request.data);

  // 랜덤 토큰 = Firestore auto-id.
  const sessionRef = db.collection("game_sessions").doc();
  await sessionRef.set({
    uid,
    startedAt: FieldValue.serverTimestamp(),
    used: false,
    // ↓ 순수 텔레메트리 필드. submitScore 의 안티치트 판정과 coinSystem 의 revive 카운터는
    //   이 값을 절대 읽지 않는다(읽게 만들지도 말 것). 추가 전용 필드다.
    platform: telemetry.platform,
    appVersion: telemetry.appVersion,
  });

  return { sessionToken: sessionRef.id };
});

/**
 * submitScore — 세션 검증 + 점수 등록.
 * 입력: { sessionToken, score, name?, pickupCoins?, runStats? }
 *  1) 세션 존재 / uid 일치 / used=false 확인 후 트랜잭션으로 used:true (리플레이 방지)
 *  2) 경과 시간 기반 점수 상한으로 안티치트
 *  2-b) ⚠️ (2)를 통과한 뒤에만 game_sessions 에 런 텔레메트리(run.*) 기록
 *  3) 개인 최고점 초과 시 leaderboard_global + leaderboard_weekly_{YYYYWW} upsert,
 *     users/{uid}.bestScore 갱신
 *  4) 반환: { best, rank }
 */
exports.submitScore = onCall({ region: REGION, minInstances: 0 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  }
  const uid = request.auth.uid;
  // runStats 는 텔레메트리 전용(선택). 없으면(구버전 클라/오프라인 큐) 0으로 채워진다.
  const { sessionToken, score, name, pickupCoins, runStats } = request.data || {};

  if (!sessionToken || typeof sessionToken !== "string") {
    throw new HttpsError("invalid-argument", "sessionToken이 필요합니다.");
  }
  // 점수 기본 검증: 정수 / 음수 아님 / 비현실적 아님.
  if (typeof score !== "number" || !Number.isInteger(score)) {
    throw new HttpsError("invalid-argument", "score는 정수여야 합니다.");
  }
  if (score < 0 || score > ABSOLUTE_MAX_SCORE) {
    throw new HttpsError("invalid-argument", "score가 허용 범위를 벗어났습니다.");
  }

  // 닉네임은 선택 — 주어지면 검증, 없으면 저장된 이름 사용.
  let providedName = null;
  if (name !== undefined && name !== null) {
    providedName = sanitizeName(name);
  }

  const sessionRef = db.collection("game_sessions").doc(sessionToken);

  // ── 1) 세션 검증 + 리플레이 방지 (트랜잭션으로 used:true) ──
  const startedAtMs = await db.runTransaction(async (tx) => {
    const doc = await tx.get(sessionRef);
    if (!doc.exists) {
      throw new HttpsError("not-found", "세션을 찾을 수 없습니다.");
    }
    const s = doc.data();
    if (s.uid !== uid) {
      throw new HttpsError("permission-denied", "세션 소유자가 아닙니다.");
    }
    if (s.used === true) {
      throw new HttpsError("failed-precondition", "이미 제출된 세션입니다.");
    }
    if (!s.startedAt) {
      throw new HttpsError("failed-precondition", "세션이 손상되었습니다.");
    }
    const startMs = s.startedAt.toDate ? s.startedAt.toDate().getTime() : new Date(s.startedAt).getTime();
    if (Date.now() - startMs > SESSION_TTL_MS) {
      // 만료된 세션도 used 처리해 재사용 차단.
      tx.update(sessionRef, { used: true, endedAt: FieldValue.serverTimestamp() });
      throw new HttpsError("deadline-exceeded", "세션이 만료되었습니다.");
    }
    tx.update(sessionRef, { used: true, endedAt: FieldValue.serverTimestamp() });
    return startMs;
  });

  // ── 2) 안티치트 점수 상한 ──
  const elapsedSeconds = Math.max(0, (Date.now() - startedAtMs) / 1000);
  const creditedSeconds = Math.min(elapsedSeconds, MAX_CREDITED_SECONDS);
  const maxAllowed = MAX_SCORE_PER_SEC * creditedSeconds + BASE_BUFFER;
  if (score > maxAllowed) {
    // 세션은 이미 used 처리됨 — 조작 점수는 그냥 거부.
    throw new HttpsError("failed-precondition", "점수가 검증을 통과하지 못했습니다.");
  }

  // ── 2-b) 런 텔레메트리 기록 ──
  // ⚠️⚠️ 순서 고정. 이 블록은 **반드시 위 (2) 상한 검증을 통과한 뒤**에 있어야 한다.
  //     (1)의 세션 트랜잭션은 리플레이 방지를 위해 검증보다 **먼저** used:true 를 찍는다.
  //     그래서 이 기록을 트랜잭션 안으로 옮기거나 (2) 위로 올리면, 검증에서 거부된
  //     조작 점수까지 game_sessions 에 "정상 런"처럼 남아 분석 데이터가 영구히 오염된다.
  //     위로 옮기지 말 것. 트랜잭션 안에 넣지 말 것.
  // 기록만 하고 반환값은 쓰지 않는다. 실패해도 점수 등록/코인 지급을 막지 않는다
  // (텔레메트리 < 게임 플로우). 세션은 이미 used 라 세션당 정확히 1회만 기록된다.
  try {
    const runStatsClean = sanitizeRunStats(Object.assign({}, runStats, { pickupCoins }));
    await sessionRef.update({
      // run.* = "안티치트를 통과한 런"만 담긴다. score 는 서버가 검증한 값 그대로.
      // durationSec 는 startedAt/endedAt 으로도 구할 수 있지만, Firestore 가 파생값을
      // 쿼리할 수 없어 정렬/필터용으로 미리 박아둔다.
      // revives 는 클라 보고(광고+젬 합계)다 — 세션의 reviveCount 는 젬 부활만 세므로 상보적.
      run: Object.assign({ score, durationSec: Math.round(elapsedSeconds) }, runStatsClean),
      runRecordedAt: FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error("run telemetry write failed (score still recorded):", err);
  }

  // ── 3) 리더보드 / users 갱신 ──
  const userRef = db.collection("users").doc(uid);
  const userDoc = await userRef.get();
  const userData = userDoc.exists ? userDoc.data() : {};
  // 복구로 다른 uid로 이전된(tombstone) 계정으로의 점수 기록을 차단. (플레이북 21 §2)
  assertNotMigrated(userData);

  // 이름 우선순위: 이번 요청 > 저장된 이름 > Anonymous.
  const finalName = providedName || userData.name || "Anonymous";

  const globalRef = db.collection("leaderboard_global").doc(uid);
  const globalDoc = await globalRef.get();
  const prevBest = globalDoc.exists ? (globalDoc.data().score ?? 0) : (userData.bestScore ?? 0);

  const best = Math.max(prevBest, score);

  if (score > prevBest) {
    const weeklyCol = `leaderboard_weekly_${isoWeekKeyKST()}`;
    const weeklyRef = db.collection(weeklyCol).doc(uid);
    const entry = {
      uid,
      name: finalName,
      score,
      updatedAt: FieldValue.serverTimestamp(),
    };
    const batch = db.batch();
    batch.set(globalRef, entry, { merge: true });
    batch.set(weeklyRef, entry, { merge: true });
    batch.set(
      userRef,
      // createdAt 을 최초 1회 기록: 경제 마이그레이션 임포트 게이트(coinSystem
      // getEconomyStatus)가 "레거시 계정" 판정에 쓴다. 없으면 점수만 제출한 유저가
      // 신규로 오판돼 localStorage 잔액이 증발한다.
      { name: finalName, bestScore: best, createdAt: userData.createdAt || FieldValue.serverTimestamp() },
      { merge: true }
    );
    await batch.commit();
  } else if (providedName && providedName !== userData.name) {
    // 신기록은 아니지만 이름이 새로 들어온 경우 users에만 반영.
    await userRef.set(
      { name: finalName, createdAt: userData.createdAt || FieldValue.serverTimestamp() },
      { merge: true }
    );
  }

  // ── 4) 순위 계산 (best 기준, 비용 보호 위해 RANK_QUERY_CAP 으로 제한) ──
  const higherSnap = await db
    .collection("leaderboard_global")
    .where("score", ">", best)
    .limit(RANK_QUERY_CAP)
    .get();
  const rank = higherSnap.size + 1;

  // ── 5) per-run 코인 획득(서버 권위) fold-in ──
  // PB 분기 밖 — 신기록이 아니어도 매 런 코인을 번다(FC1/FC7). 세션이 이미 used 처리돼
  // 세션당 1회만 지급된다. 코인 지급 실패가 점수 제출을 막지 않도록 방어적으로 감싼다.
  let coinResult = { coins: undefined, earned: 0 };
  try {
    coinResult = await coin.grantRunCoins(uid, score, pickupCoins, elapsedSeconds);
  } catch (err) {
    console.error("grantRunCoins failed (score still recorded):", err);
  }

  return { best, rank, coins: coinResult.coins, earned: coinResult.earned };
});

/**
 * setName — 닉네임 설정/변경.
 * 입력: { name }. 검증 후 users/{uid}.name 저장하고, 존재하면 리더보드 문서에 전파.
 * 반환: { name }.
 */
exports.setName = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  }
  const uid = request.auth.uid;
  const name = sanitizeName((request.data || {}).name);

  const nameRef = db.collection("users").doc(uid);
  const nameDoc = await nameRef.get();
  assertNotMigrated(nameDoc.exists ? nameDoc.data() : {});

  await nameRef.set({ name }, { merge: true });

  // 이 uid의 리더보드 문서들에 이름 전파 (global + 이번 주 weekly).
  const batch = db.batch();
  let hasWrites = false;

  const globalRef = db.collection("leaderboard_global").doc(uid);
  const globalDoc = await globalRef.get();
  if (globalDoc.exists) {
    batch.update(globalRef, { name });
    hasWrites = true;
  }

  const weeklyRef = db.collection(`leaderboard_weekly_${isoWeekKeyKST()}`).doc(uid);
  const weeklyDoc = await weeklyRef.get();
  if (weeklyDoc.exists) {
    batch.update(weeklyRef, { name });
    hasWrites = true;
  }

  if (hasWrites) await batch.commit();

  return { name };
});

// ─── 계정 복구 V2 (claim → 원래 Firebase UID 로그인) ─────────────
// 계정 문서를 새 익명 UID로 clone하지 않는다. 네이티브/Toss 자격증명이나 1회용
// 복구코드가 가리키는 원래 UID의 Firebase Custom Token을 발급하고, 클라이언트가
// signInWithCustomToken()으로 같은 UID에 재로그인한다. 따라서 users/리더보드/IAP 원장을
// 이동하거나 tombstone chain을 만들 필요가 없다.

/** 이전 clone 구조의 tombstone/superseded 문서로 모든 grant/score/이름 op를 막는다. */
function assertNotMigrated(data) {
  if (isAccountInactive(data)) {
    throw new HttpsError("failed-precondition", "ACCOUNT_MIGRATED");
  }
}

/** 플랫폼 비밀을 원래 Firebase UID에 결속/해결한다. */
exports.resolveAccountCredential = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const { kind, credential } = request.data || {};
  try {
    const result = await accountRecovery.resolveCredential({
      currentUid: request.auth.uid,
      kind,
      credential,
    });
    return {
      resolved: true,
      customToken: result.customToken,
      newlyBound: result.newlyBound,
    };
  } catch (error) {
    throwRecoveryError(error);
  }
});

/**
 * generateRecoveryCode — 호출자의 복구 코드 발급(이미 있으면 그대로 반환).
 * 반환: { code }. 클라이언트는 표시 + 자동 클립보드 복사.
 */
exports.generateRecoveryCode = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  try {
    return await accountRecovery.issueRecoveryCode({ uid: request.auth.uid });
  } catch (error) {
    throwRecoveryError(error);
  }
});

/**
 * recoverByCode — 1회용 코드로 원래 Firebase UID의 Custom Token을 발급한다.
 * 계정 데이터는 이동/복제하지 않는다. 동일 코드 동시 호출은 하나만 성공한다.
 */
exports.recoverByCode = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const { code, force } = request.data || {};
  try {
    return await accountRecovery.redeemRecoveryCode({
      currentUid: request.auth.uid,
      code,
      force: !!force,
    });
  } catch (error) {
    throwRecoveryError(error);
  }
});

/**
 * recoverAccount — 구형 build의 안전한 호환 shim. 더는 문서를 clone하지 않는다.
 * 구형 클라이언트는 customToken을 소비하지 못해 자동 복구는 못 하지만 계정도 복제하지 않는다.
 */
exports.recoverAccount = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const { stableId } = request.data || {};
  try {
    const result = await accountRecovery.resolveCredential({
      currentUid: request.auth.uid,
      kind: "legacy_stable_v1",
      credential: stableId,
    });
    return {
      recovered: false,
      upgradeRequired: !!result.customToken,
      customToken: result.customToken,
      newlyBound: result.newlyBound,
    };
  } catch (error) {
    throwRecoveryError(error);
  }
});

// ─── 크로스프로모 설치 보상 (서버 검증, 평생 상한) ─────────────
// 형제 게임 설치 시 코인 보상. 보상액은 서버 상수(CROSSPROMO_REWARDS)가 결정 —
// 클라는 gameId만 보낸다. 설치 신호는 스푸핑 가능하므로 방어를 겹친다:
//   (a) 게임당 1회 멱등 (crossPromoClaimed)
//   (b) 유저별 rate limit (lastCrossPromoClaim)
//   (c) 계정 평생 상한 (crossPromoCoinsTotal) — 상한까지만 부분 지급
// ⚠️ Snakeball 경제(코인/젬)는 localStorage라 서버가 잔액을 들고 있지 않다. 이 함수는
//    "청구 자격"만 서버 권위로 판정하고 지급 코인 수를 반환 — 실제 지급은 클라가
//    SB.addCoins로 로컬 반영한다(2048과 달리 코인 잔액을 서버가 안 가짐).
const CROSSPROMO_REWARDS = {
  mineta: 3,
  pow2: 3,
};
const CROSSPROMO_LIFETIME_MAX_COINS = 15;   // 계정 평생 크로스프로모 코인 상한
const CROSSPROMO_RATE_LIMIT_MS = 30 * 1000; // 연속 청구 throttle (lastCrossPromoClaim)

exports.claimCrossPromoReward = onCall({ region: REGION, minInstances: 0 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { gameId } = request.data || {};
  if (!gameId || typeof gameId !== "string") {
    throw new HttpsError("invalid-argument", "gameId가 필요합니다.");
  }

  const reward = CROSSPROMO_REWARDS[gameId];
  if (reward === undefined) {
    throw new HttpsError("invalid-argument", "알 수 없는 크로스프로모 게임입니다.");
  }

  const ref = db.collection("users").doc(uid);

  return db.runTransaction(async (t) => {
    const doc = await t.get(ref);
    const data = doc.exists ? doc.data() : {};
    assertNotMigrated(data);

    // (a) 게임당 1회, 영구 — 멱등.
    const claimed = data.crossPromoClaimed || [];
    if (claimed.includes(gameId)) {
      throw new HttpsError("already-exists", "이미 받은 보상입니다.");
    }

    // (b) 유저별 rate limit (rapid-fire/자동화 완화).
    const last = data.lastCrossPromoClaim;
    const lastMs = last && last.toMillis ? last.toMillis() : 0;
    if (lastMs && Date.now() - lastMs < CROSSPROMO_RATE_LIMIT_MS) {
      throw new HttpsError("resource-exhausted", "잠시 후 다시 시도해주세요.");
    }

    // (c) 계정 평생 상한 — 상한까지만 부분 지급, 가득 차면 거부.
    const spentTotal = data.crossPromoCoinsTotal || 0;
    if (spentTotal >= CROSSPROMO_LIFETIME_MAX_COINS) {
      throw new HttpsError("failed-precondition", "평생 보상 상한에 도달했습니다.");
    }
    const grant = Math.min(reward, CROSSPROMO_LIFETIME_MAX_COINS - spentTotal);

    // 서버 권위 잔액에 코인 반영(단일 라이터). t.get(ref) 는 위에서 이미 수행됨 —
    // idempotencyToken 없이 호출하므로 applyBalanceDelta 는 추가 read 를 하지 않는다.
    const bal = await coin.applyBalanceDelta(t, ref, data,
      { coins: grant },
      { reason: "crosspromo", source: gameId });

    t.set(ref, {
      crossPromoClaimed: [...claimed, gameId],
      crossPromoCoinsTotal: spentTotal + grant,
      lastCrossPromoClaim: FieldValue.serverTimestamp(),
      createdAt: data.createdAt || FieldValue.serverTimestamp(),
    }, { merge: true });

    // 지급액 + 서버 권위 새 잔액 반환.
    return { reward: grant, gameId, coins: bal.coins };
  });
});

// ─── 서버 권위 경제 (코인 + 젬) ────────────────────────────────
// coinSystem.js 의 코어 로직을 얇은 onCall 래퍼로 노출. coinSystem 은 코드화된 plain
// Error 를 throw 하고, 여기서 HttpsError 로 매핑한다(verifyAndFulfill 매핑과 동일 패턴).

function mapEconomyError(err) {
  if (err instanceof HttpsError) return err;
  const m = (err && err.message) || "";
  const MAP = {
    USER_NOT_FOUND: ["not-found", "유저 데이터를 찾을 수 없습니다."],
    ACCOUNT_MIGRATED: ["failed-precondition", "복구된 계정입니다. 앱을 재시작해주세요."],
    INSUFFICIENT_COINS: ["failed-precondition", "코인이 부족합니다."],
    INSUFFICIENT_GEMS: ["failed-precondition", "젬이 부족합니다."],
    DUPLICATE_CALLBACK: ["already-exists", "이미 처리된 요청입니다."],
    RATE_LIMITED: ["resource-exhausted", "잠시 후 다시 시도해주세요."],
    REWARDED_LIMIT_REACHED: ["resource-exhausted", "오늘 보상 한도에 도달했습니다."],
    REVIVE_LIMIT_REACHED: ["resource-exhausted", "오늘 부활 한도에 도달했습니다."],
    // ⚠️ 이 항목이 MAP 에 없으면 internal 로 떨어지고, 클라(index.html)는 internal 을
    //    TRANSIENT 로 분류해 오프라인 큐에서 영원히 재시도한다.
    MISSION_LIMIT_REACHED: ["resource-exhausted", "오늘 미션 보상을 모두 받았습니다."],
    ALREADY_OWNED: ["already-exists", "이미 보유한 스킨입니다."],
    ALREADY_CLAIMED: ["already-exists", "이미 받았습니다."],
    ALREADY_DOUBLED: ["already-exists", "이미 받았습니다."],
    UNKNOWN_SKIN: ["invalid-argument", "알 수 없는 스킨입니다."],
    UNKNOWN_POWERUP: ["invalid-argument", "알 수 없는 파워업입니다."],
    UNKNOWN_MISSION: ["invalid-argument", "알 수 없는 미션입니다."],
    INVALID_SPEND_REASON: ["invalid-argument", "잘못된 요청입니다."],
    INVALID_CONTEXT: ["invalid-argument", "잘못된 요청입니다."],
    SESSION_NOT_FOUND: ["not-found", "세션을 찾을 수 없습니다."],
    SESSION_NOT_OWNED: ["permission-denied", "세션 소유자가 아닙니다."],
  };
  if (MAP[m]) return new HttpsError(MAP[m][0], MAP[m][1]);
  console.error("economy error:", err);
  return new HttpsError("internal", "처리에 실패했습니다.");
}

/**
 * getEconomyStatus — 부팅 시 서버 권위 경제 상태 조회 + lazy-init + KST 리셋.
 * 입력: { coins?, gems?, owned_skins? } — 1회성 캡드 임포트(FC2) 게이트에서만 사용.
 * 반환: coinSystem.buildStatusResponse 형태(coins/gems/owned_skins/powerups/daily/
 *       missions/*_remaining/config_public).
 */
exports.getEconomyStatus = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  try {
    return await coin.getEconomyStatus(request.auth.uid, request.data || {});
  } catch (err) {
    throw mapEconomyError(err);
  }
});

/**
 * spendCurrency — 서버 권위 소비. 비용은 config 에서만 읽는다.
 * 입력: { reason:'skin'|'powerup'|'revive', itemId?, sessionToken? }.
 */
exports.spendCurrency = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  try {
    return await coin.spendCurrency(request.auth.uid, request.data || {});
  } catch (err) {
    throw mapEconomyError(err);
  }
});

/**
 * rewardFromAd — bounded-trust rewarded 처리(adToken 멱등).
 * 입력: { adToken, context:'double_coins'|'revive' }.
 */
exports.rewardFromAd = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const { adToken, context } = request.data || {};
  try {
    return await coin.rewardFromAd(request.auth.uid, adToken, context);
  } catch (err) {
    throw mapEconomyError(err);
  }
});

/**
 * claimDaily — 서버가 스트릭 계산 + KST 하루 1회 멱등(FC3).
 */
exports.claimDaily = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  try {
    return await coin.claimDaily(request.auth.uid);
  } catch (err) {
    throw mapEconomyError(err);
  }
});

/**
 * claimMission — missionId+날짜 멱등 claim(진행도는 클라, FC3).
 * 입력: { missionId }.
 */
exports.claimMission = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const { missionId } = request.data || {};
  if (!missionId || typeof missionId !== "string") {
    throw new HttpsError("invalid-argument", "missionId가 필요합니다.");
  }
  try {
    return await coin.claimMission(request.auth.uid, missionId);
  } catch (err) {
    throw mapEconomyError(err);
  }
});

// ─── 유저 데이터 삭제 (Apple 5.1.1(v) / Play Data Safety) ───────
//
// 익명 auth라 법적 의무는 아니나, 복구 자격증명·닉네임·점수·잔액을
// 서버에 저장하므로 리뷰어 재량/데이터 안전 라벨 일치를 위해 삭제 경로를 제공한다.
// 구형 복구에서 생긴 모든 이전 UID까지 계보로 찾고, 모든 주차 리더보드·세션·claim·Auth를
// 지운다. 거래 원장은 재사용 방지용으로 남기되 uid를 제거한다. 중간 실패 시 작업 문서를
// scheduled cleanup이 재시도하므로 일부만 지운 채 영구 중단되지 않는다.
exports.deleteMyData = onCall({ region: REGION }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "인증이 필요합니다.");
  const uid = request.auth.uid;
  const jobRef = db.collection("account_deletion_jobs").doc(uid);
  let uids;
  try {
    const existingJob = await jobRef.get();
    if (existingJob.exists && Array.isArray(existingJob.data()?.uids)) {
      uids = existingJob.data().uids;
    } else {
      uids = await collectAccountFamilyUids(db, uid);
      await jobRef.set({
        uids,
        status: "pending",
        attempts: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    await markAccountDeleting(db, uids, FieldValue);
    const result = await deleteAccountFamily({
      db,
      auth: getAuth(),
      FieldValue,
      accountRecovery,
      deleteUserSessions,
      uids,
      primaryUid: uid,
    });
    try {
      if (result.cleanupPending) {
        await jobRef.set({ status: "pending", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      } else {
        await jobRef.delete();
      }
    } catch (error) {
      // Account/Auth deletion already completed. Leave the idempotent job for the scheduler,
      // but report success so the client signs out instead of retaining a deleted session.
      console.error(`deleteMyData: completed but could not remove job=${uid}:`, error.message);
    }
    return { deleted: true, ...result };
  } catch (error) {
    console.error(`deleteMyData failed for job=${uid}:`, error.message);
    await jobRef.set({
      status: "failed",
      attempts: FieldValue.increment(1),
      lastError: String(error.message || "UNKNOWN").slice(0, 300),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    throw new HttpsError("internal", "데이터 삭제를 처리 중입니다. 자동으로 다시 시도됩니다.");
  }
});

exports.cleanupAccountDeletionJobs = onSchedule(
  { schedule: "every 24 hours", timeZone: "Asia/Seoul", region: REGION },
  async () => {
    const jobs = await db.collection("account_deletion_jobs")
      .where("status", "in", ["pending", "failed"]).limit(20).get();
    for (const job of jobs.docs) {
      const uids = job.data()?.uids;
      if (!Array.isArray(uids) || !uids.length) {
        await job.ref.set({ status: "invalid", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        continue;
      }
      try {
        await markAccountDeleting(db, uids, FieldValue);
        const result = await deleteAccountFamily({
          db,
          auth: getAuth(),
          FieldValue,
          accountRecovery,
          deleteUserSessions,
          uids,
          primaryUid: job.id,
        });
        if (result.cleanupPending) {
          await job.ref.set({ status: "pending", updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        } else {
          await job.ref.delete();
        }
      } catch (error) {
        console.error(`cleanupAccountDeletionJobs failed for job=${job.id}:`, error.message);
        await job.ref.set({
          status: "failed",
          attempts: FieldValue.increment(1),
          lastError: String(error.message || "UNKNOWN").slice(0, 300),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    }
  }
);

// ─── IAP 영수증 검증 ──────────────────────────────────────────

/**
 * verifyAndFulfillPurchase — IAP 영수증 서버 검증 + 상품 지급.
 * 입력: { platform:'ios'|'android'|'toss', productId, transactionId?, purchaseToken? }
 *  - iOS:     transactionId = StoreKit2 transaction.id
 *  - Android: transactionId 또는 purchaseToken = Play purchaseToken
 *  - Toss:    transactionId = SDK 구매 결과 orderId
 *
 * 검증 통과 시 서버 권위 PRODUCTS 맵의 grant를 반환 ({ success, productId, grant }).
 * 지급량은 절대 클라이언트가 정하지 못한다. 실패하면 HttpsError를 throw하므로
 * 클라이언트는 grant를 하지 않는다.
 */
exports.verifyAndFulfillPurchase = onCall(
  {
    region: REGION,
    secrets: [
      appStoreKeyId, appStoreIssuerId, appStorePrivateKey,
      googlePlayServiceAccount,
      tossIapApiKey, tossIapBaseUrl, tossMtlsCert, tossMtlsKey,
    ],
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "인증이 필요합니다.");
    }

    const { platform, productId } = request.data || {};
    // Android는 purchaseToken, iOS/Toss는 transactionId — 둘 중 하나를 transaction 식별자로.
    const transactionId = request.data?.transactionId ?? request.data?.purchaseToken;

    if (!platform || typeof platform !== "string") {
      throw new HttpsError("invalid-argument", "platform이 필요합니다.");
    }
    if (!transactionId) {
      throw new HttpsError("invalid-argument", "transactionId가 필요합니다.");
    }
    if (!productId || typeof productId !== "string") {
      throw new HttpsError("invalid-argument", "productId가 필요합니다.");
    }

    const uid = request.auth.uid;

    try {
      return await verifyAndFulfill(uid, platform, String(transactionId), productId, {
        keyId: appStoreKeyId.value(),
        issuerId: appStoreIssuerId.value(),
        privateKey: appStorePrivateKey.value(),
        bundleId: "studio.hodgepodge.snakeball",
        androidPackageName: "studio.hodgepodge.snakeball",
        googlePlayServiceAccount: googlePlayServiceAccount.value(),
        // 미설정 시 ""로 resolve → verifyWithToss가 MISSING_TOSS_CREDENTIALS throw.
        tossIapBaseUrl: tossIapBaseUrl.value() || null,
        tossMtlsCert: tossMtlsCert.value() || null,
        tossMtlsKey: tossMtlsKey.value() || null,
      });
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      const msg = error.message || "";
      if (msg === "INVALID_PRODUCT") {
        throw new HttpsError("invalid-argument", "알 수 없는 상품입니다.");
      }
      if (msg === "PRODUCT_ID_MISMATCH") {
        throw new HttpsError("invalid-argument", "상품 ID가 일치하지 않습니다.");
      }
      if (msg === "UNSUPPORTED_PLATFORM") {
        throw new HttpsError("unimplemented", "지원하지 않는 플랫폼입니다.");
      }
      if (msg === "ACCOUNT_MIGRATED") {
        throw new HttpsError("failed-precondition", "복구된 계정입니다. 앱을 재시작해주세요.");
      }
      if (msg === "TOSS_LOGIN_REQUIRED") {
        throw new HttpsError("failed-precondition", "Toss 로그인이 필요합니다.");
      }
      if (msg === "MISSING_APP_STORE_CREDENTIALS"
        || msg === "MISSING_GOOGLE_PLAY_CREDENTIALS"
        || msg === "MISSING_TOSS_CREDENTIALS") {
        throw new HttpsError("internal", "서버 설정 오류입니다.");
      }
      if (msg.startsWith("APP_STORE_VERIFICATION_FAILED")
        || msg.startsWith("GOOGLE_PLAY_INVALID_STATE")
        || msg.startsWith("TOSS_VERIFICATION_FAILED")
        || msg.startsWith("TOSS_INVALID_STATE")
        || msg.startsWith("NON_PRODUCTION_TRANSACTION")
        || msg === "TRANSACTION_REVOKED") {
        throw new HttpsError("permission-denied", "구매 검증에 실패했습니다.");
      }
      if (platform === "android") {
        // Play request URLs contain purchase tokens. Never log the request or secret parse error.
        const status = error?.response?.status;
        const safeStatus = Number.isInteger(status) && status >= 100 && status <= 599 ? status : 0;
        console.error("Android purchase verification failed", safeStatus);
      } else {
        console.error("verifyAndFulfillPurchase error:", error);
      }
      throw new HttpsError("internal", "결제 처리에 실패했습니다.");
    }
  }
);
