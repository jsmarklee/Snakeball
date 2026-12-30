# Snakeball — Android app

A Kotlin WebView loads the hosted Balldozer game. It supports haptics, Play
Billing consumables and an app-specific recovery credential. Firebase runs in
the web game. Play Games sign-in is skipped while its ID is a placeholder.
Rewarded ads are disabled. Keep the reviewed web version stable during review.

## Layout
```
Mobile/Android/
  settings.gradle.kts                  # rootProject.name = "Snakeball", :app
  build.gradle.kts                     # top-level: android-application plugin only
  gradle/libs.versions.toml            # version catalog (core-ktx, activity, webkit, billing, ads)
  keystore.properties.example          # copy → keystore.properties (gitignored) for release signing
  app/
    build.gradle.kts                   # namespace/appId studio.hodgepodge.snakeball, v1.0.0 (code 2)
    proguard-rules.pro                 # keeps the JS bridge and Room startup constructor
    src/main/
      AndroidManifest.xml              # portrait, INTERNET, AdMob app-id, https-only
      java/studio/hodgepodge/snakeball/
        MainActivity.kt                # WebView + AndroidBridge + rewarded ad flow
        BillingManager.kt              # Play Billing wrapper (consumables only)
      res/                             # icons, strings (app_name=Balldozer), dark theme, ad-services xml
```

## Open & build
```bash
# Android Studio: File → Open → Mobile/Android, let Gradle sync, pick a device, Run.
# CLI debug build:
cd Mobile/Android
./gradlew assembleDebug                 # APK → app/build/outputs/apk/debug/
# Uploadable release bundle (fails closed unless keystore.properties exists):
./gradlew bundleRelease                 # AAB → app/build/outputs/bundle/release/
# R8/release validation only; in a copy without keystore.properties this uses debug signing. Never upload this validation build.
./gradlew bundleRelease -PallowDebugReleaseSigning=true
```
Requires a local Android SDK (set `sdk.dir` in `local.properties`, or open in
Android Studio which writes it for you). The Gradle wrapper (`gradlew`) pins the
Gradle version, so no system Gradle install is needed.

## Bridge contract (what the web `window.SB` layer calls)
The web side calls `window.AndroidBridge[action](JSON.stringify(data))`; native
replies via `window.__bridgeCallbacks(name, data)` on the UI thread.

| JS call | payload | native → web callback |
|---|---|---|
| `AndroidBridge.vibrate` | `{type, pattern}` (type ∈ light/medium/heavy/success/error) | — |
| `AndroidBridge.showRewardedAd` | `{customData}` | `__bridgeCallbacks('adReward', {success, type:'reward', amount:1})` / `{success:false}` |
| `AndroidBridge.purchase` | `{productId, requestId}` | `iapPurchase` with product ID, request ID, success and purchase token or error |
| `AndroidBridge.recoverPurchases` | `{}` | Unconsumed purchases return via `iapDeferredTransaction`, separate from the active request |
| `AndroidBridge.finishTransaction` | `{purchaseToken, productId}` | Consume only after server confirmation |
| `AndroidBridge.getRecoveryCredential` | — | `__bridgeCallbacks('recoveryCredential', {credential, kind, credentialVersion})` (random Auto Backup secret) |

`showInterstitial` and `restorePurchases` are intentionally **not** implemented —
the Snakeball web layer no longer calls them.

## Before shipping to Google Play — pre-launch checklist
1. Follow the [release checks](../../docs/PRELAUNCH-RUNBOOK.md#ready29).
   Verify the exact candidate served by https://snakeball-game.web.app/ in the
   signed WebView. Publishing Hosting and rules requires separate authorization.
2. Leave ads disabled. Missing inventory must never delay a free retry.
3. **Google Play Console IAP**: create these **consumable** products; ids must match
   exactly (also in `BillingManager.PRODUCT_IDS` and the web `STORE`):
   `coins.5000`, `coins.30000`, `gems.small`, `gems.big`.
4. **Signing**. Check the registered upload certificate in Play Console first.
   Use the existing approved key in Studio or via the ignored `keystore.properties`.
   Never create or replace a key merely because this checkout lacks that file.
5. Verify the adaptive launcher icon and four localized store listings.
6. **Package name** is `studio.hodgepodge.snakeball` (applicationId) — must match the
   Play Console app and the AdMob/IAP product setup.
7. **Server-side purchase verification: already shipped — do not "add" it.**
   Billing success does NOT grant. The purchase token goes to the web layer, which
   calls `verifyAndFulfillPurchase`; the server verifies with Google Play and writes
   the grant, and only then does the client consume. Consuming before the grant
   would turn a dropped response into "paid, got nothing".

## Notes
- Portrait-only, full screen, status bar hidden, edge-to-edge, hardware accelerated.
- WebView background is `#0a0a1a` (matches the game) to avoid a white flash on launch.
- `usesCleartextTraffic=false` — HTTPS only. Zoom and long-press selection disabled.
- Hardware back navigates WebView history if possible, else sends the task to the
  background (does not kill the activity / lose game state).
- WebView JS timers + media pause/resume on `onPause`/`onResume`.
- Ads are launch-disabled with `NATIVE_ADS_ENABLED=false`. The manifest also removes
  AdMob's automatic init provider, ad-ID/Privacy Sandbox permissions, and ad-services
  config, so no build initializes or preloads the SDK. Before a later rewarded-ad
  release, register devices in `testDeviceIds`, enable the web/iOS/Android flags
  together, and test signed internal builds; debug then uses Google's test unit and
  Play-installed release builds use the real unit.
