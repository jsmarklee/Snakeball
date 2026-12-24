# Account Recovery V2 — implementation and release runbook

Implemented on 2026-09-04. This replaces Firestore document cloning with credential
claims that sign the player back into the original Firebase UID using a Custom Token.

## What changed

- iOS uses a 32-byte Keychain secret (`AfterFirstUnlock`, not `ThisDeviceOnly`).
- Android uses a 32-byte secret in the only SharedPreferences file allowed into encrypted
  Auto Backup/device transfer. `ANDROID_ID` is no longer exposed by the new bridge.
- Apps in Toss uses its app-scoped `userKey` as a claim and signs into the original UID.
- Platform secrets and recovery codes are stored in claim documents by SHA-256 hash.
- Recovery codes are 12 characters, single-use, rate-limited, and transactionally consumed.
  Existing 8-character codes remain valid for the cutover.
- Account bootstrap blocks economy materialization until the final UID is resolved.
- Old `migrated_to`/`superseded_by` chains resolve to their live successor; no new clones
  or tombstones are created by automatic recovery.
- Data deletion walks the entire old UID family, removes every leaderboard/session/claim/Auth
  record, anonymizes the UID on the purchase replay ledger, and leaves a retry job on failure.

## Required release order

1. Run all local gates:

   ```bash
   npm --prefix functions run lint
   npm --prefix functions run test:recovery-emulator
   npm run build:web
   ```

2. Deploy Functions and Firestore rules first. Confirm `resolveAccountCredential` can return
   a Custom Token and the client can sign into it; the runtime service account must be able
   to sign custom tokens.

3. Take a production Firestore backup. Then run the migration dry-run:

   ```bash
   npm --prefix functions run migrate:recovery:dry-run -- --project=snakeball-game
   ```

   Compare its counts with the latest audit. If there are duplicate live owners, unexpected
   non-test users, purchases, or invalid codes, stop. Only after review, apply:

   ```bash
   node functions/scripts/migrateRecoveryV2.cjs --project=snakeball-game --apply
   ```

   The apply step creates hashed legacy claims/codes and removes raw `stableId` fields. It is
   intentionally not run automatically by deployment.

4. Deploy Hosting/Toss web. Existing native binaries use the temporary legacy bridge shim;
   the server no longer clones data even on their old `recoverAccount` call.

5. Release the iOS/Android binaries. Verify in this order on test accounts:

   - update in place and retain UID/balance/leaderboard;
   - delete and reinstall on iOS;
   - Android device transfer or encrypted Auto Backup restore;
   - two concurrent calls with one platform credential;
   - two concurrent redemptions of one recovery code;
   - recover twice, then Delete My Data and confirm all historical UIDs are gone;
   - complete a purchase and a Toss pending-order recovery, then confirm the recovery-code prompt.

## Rollback boundary

Do not roll Functions back to the clone implementation after claims are live. Hosting/native
can be paused independently, but the server must keep the no-clone compatibility shim and
the V2 collections. The migration `--apply` step requires its own reviewed backup/restore plan.
