# Release readiness — 2026-09-04

## Decision

**Server cutover complete; store submission still conditional.** Account recovery V2, Firestore
rules, Node.js 22 Functions, the production recovery migration, and Hosting were deployed on
2026-09-05. Two store-side gates remain:

1. create or install the real Android upload key and Apple Distribution signing identity;
2. complete TestFlight/Play/Toss real-device purchase, recovery, and deletion tests.

No Toss deployment or store submission was performed. The Firestore pre-cutover backup is at
the project's private backup bucket (`pre-recovery-v2-20260905`).

## Automated gates completed

| Gate | Result |
|---|---|
| Functions lint / syntax | PASS |
| Recovery emulator suite (credential/code races, legacy chain, full deletion) | PASS, 7 scenarios |
| Web/Vite build and content contract checks | PASS |
| Firebase Functions + Firestore rules deploy dry-run | PASS on Node.js 22 |
| Firebase Hosting deploy dry-run | PASS; site explicitly pinned to `snakeball-game` |
| Production recovery migration dry-run | PASS: 46 users, 3 stable IDs/claims, 1 code/claim |
| Public home/privacy/terms URLs | PASS, HTTP 200 |
| Required Firebase secret versions | PASS, all eight enabled |
| Android debug compile and release/R8 validation | PASS |
| iOS simulator build, unsigned archive, development-signed device archive | PASS |
| Apps in Toss bundle build | PASS |
| Dependency audit | 0 high/critical; 7 moderate transitive findings remain |
| Git whitespace validation | PASS |
| Production Functions + Rules | DEPLOYED, Node.js 22 |
| Production recovery migration | APPLIED: 46 users, 3 credential claims, 1 code claim; raw stableId count 0 |
| Production Custom Token smoke | PASS: same UID restored; temporary Auth users/claim deleted |
| Production new-account economy smoke | PASS: 0 coins / 5 gems |
| Production Hosting | DEPLOYED and HTTP 200; recovery V2 present, ads off |

The moderate npm findings are inherited through Google/Firebase HTTP dependencies. `npm audit`
offers only a force/downgrade path; that unsafe rewrite was intentionally not applied.

## Completed production gates

### 1. Firebase Custom Token signing IAM — complete

Runtime identity:

```text
522885379639-compute@developer.gserviceaccount.com
```

The narrow self-binding below was applied on 2026-09-05; no project-wide Token Creator grant was used:

```bash
gcloud iam service-accounts add-iam-policy-binding \
  522885379639-compute@developer.gserviceaccount.com \
  --project=snakeball-game \
  --member=serviceAccount:522885379639-compute@developer.gserviceaccount.com \
  --role=roles/iam.serviceAccountTokenCreator
```

The deployed `resolveAccountCredential` was exercised with two temporary anonymous users. Its Custom
Token signed back into the original UID successfully, then both Auth users and the test claim were deleted.

### 2. Production cutover — complete

Completed in this order on 2026-09-05:

1. take a Firestore backup and record a rollback owner;
2. deploy Functions and Firestore rules;
3. smoke-test old-build compatibility and one Custom Token login;
4. rerun migration `--dry-run`, compare counts, then apply 8 writes;
5. verify raw `stableId` count is zero and deploy Hosting;
6. never roll Functions back to the old clone implementation after claims are live.

### Remaining store signing gate

- Android: `Mobile/Android/keystore.properties` is absent. A normal `bundleRelease` now fails closed
  instead of silently producing a debug-signed upload. Restore/create the long-lived upload keystore,
  back it up securely, then run `./gradlew bundleRelease`.
- iOS: this Mac has no Apple Distribution code-signing identity. The archive that passed is signed
  with Apple Development and is not an App Store upload artifact. Install/create the Distribution
  certificate/profile through the correct App Store Connect team, then archive/export again.

## Manual release tests

Run on real devices and store sandboxes after the server cutover:

- update an existing account and confirm UID, currencies, skins, and score are unchanged;
- delete/reinstall iOS and restore Android backup/device transfer;
- redeem one recovery code from two clients concurrently (exactly one succeeds);
- recover twice, delete the account, and verify every historical UID/claim/leaderboard/Auth record is gone;
- purchase each platform's consumable once, kill/network-interrupt before grant, and confirm idempotent recovery;
- verify privacy/terms/support links from the packaged app;
- confirm App Store Connect and Play Console privacy/data-safety answers match the published policy.

## Non-blocking disabled features

- Ads are fail-closed for this ad-free launch: web `ADS_ENABLED=false`, iOS
  `nativeAdsEnabled=false`, and Android `NATIVE_ADS_ENABLED=false`. The native flags prevent AdMob
  SDK initialization and rewarded-ad preload; Android additionally removes the SDK's auto-init provider
  and ad identifier/AdServices permissions from the merged manifest. Stale bridge calls immediately
  return failure. Missing Toss ad-group ID and empty AdMob test-device lists therefore do not block launch.
- Android Play Games uses placeholder `games_app_id=0000000000`; Firebase leaderboard still works,
  but native Google Play Games sign-in/submission is disabled. Either configure it or remove that feature
  from store claims for v1.
- The AdMob SDK and unit IDs remain linked only for a later native release. Before enabling ads, register
  QA devices, validate consent/privacy handling, flip all three platform flags, and repeat store-sandbox E2E.

## Release references

- Account cutover: `docs/audit/2026-09-04-account-recovery-implementation.md`
- Full operational checklist: `docs/PRELAUNCH-RUNBOOK.md`
- Store copy: `docs/store-listing.md`
