# Snakeball — iOS app

A SwiftUI + WKWebView wrapper that hosts the Snakeball web game and bridges it to
native **haptics** and **StoreKit 2 IAP**. This target omits the ad SDK.
Generated from `project.yml` with [XcodeGen](https://github.com/yonaskolb/XcodeGen).

## Layout
```
Mobile/iOS/
  project.yml                     # XcodeGen source of truth (bundle id and settings)
  Snakeball.xcodeproj             # generated — run `xcodegen generate` to recreate
  Snakeball/
    SnakeballApp.swift            # @main, ads disabled
    ContentView.swift             # WebView(url: https://snakeball-game.web.app)
    WebView.swift                 # JS↔native bridge, including legacy ad callbacks
    StoreKitManager.swift         # StoreKit 2 (SKUs match index.html STORE)
    Info.plist                    # Locales, ATS, portrait
    PrivacyInfo.xcprivacy         # app data disclosures and accessed APIs
    Snakeball.storekit            # local IAP testing config
    Assets.xcassets               # AppIcon + colors
```

## Build & run
```bash
brew install xcodegen          # one-time
cd Mobile/iOS
xcodegen generate              # (re)create Snakeball.xcodeproj from project.yml
open Snakeball.xcodeproj        # then pick a simulator and Run
```
CLI build (what CI uses):
```bash
xcodebuild build -project Snakeball.xcodeproj -scheme Snakeball \
  -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO
```

## Bridge contract (what the web `window.SB` layer calls)
- `hapticHandler.vibrate {type}` → UIKit haptics
- `adHandler.showRewardedAd {customData}` → immediate failure → `window.__bridgeCallbacks('adReward', {success:false})`
- `adHandler.showInterstitial` → immediate close → `window.__bridgeCallbacks('interstitialClosed', {})`
- `iapHandler.purchase {productId, requestId}` → StoreKit → `iapPurchase` with product ID, request ID, success and transaction ID or error
- `iapHandler.recoverPurchases` replays verified unfinished orders through `iapDeferredTransaction`. A pending or unverified order is distinct from cancellation.
- `iapHandler.finishTransaction {transactionId}` runs only after server confirmation.
- `iapHandler.restorePurchases` → `window.__bridgeCallbacks('iapRestore', {success, productIds:[...]})`
- `authHandler.getRecoveryCredential` → `window.__bridgeCallbacks('recoveryCredential', {credential, kind, credentialVersion})` (random Keychain secret)

## Before shipping to the App Store — required edits
1. Follow the [release checks](../../docs/PRELAUNCH-RUNBOOK.md#ready29).
   Verify the signed wrapper loads the candidate at https://snakeball-game.web.app/?v=1.
   Publishing Hosting and rules requires separate authorization.
2. Keep ads disabled on both sides of the bridge.
3. **App Store Connect IAP**: create exactly these four, all **Consumable** (ids must
   match character for character): `coins.5000`, `coins.30000`, `gems.small`,
   `gems.big`. Do **not** create `remove.ads` or `starter.pack` — they exist in
   neither the client STORE nor the server PRODUCTS map, so a purchase of one could
   never be fulfilled. For local simulator testing, attach `Snakeball.storekit` in the
   scheme: Edit Scheme → Run → Options → StoreKit Configuration.
4. **Signing**: confirm that the distribution profile includes the installed signing identity and Game Center entitlement. Verify the build number in App Store Connect. Bundle ID is
   `studio.hodgepodge.snakeball`.
5. **App icon**: done — `Assets.xcassets/AppIcon.appiconset/icon-1024.png`
   (generated from `docs/icon-src.png`).
6. **Server-side receipt verification: implemented, verify in sandbox before release.**
   StoreKit success does NOT grant. The token goes to the web layer, which calls
   `verifyAndFulfillPurchase`; only after the server verifies the receipt and writes
   the grant does the client call `finishTransaction`. Anything that grants on
   StoreKit success alone would be a regression.

## Notes
- Portrait-only, full screen, status bar hidden, scroll/bounce disabled.
- The store sells 4 consumables only: `coins.5000`, `coins.30000`, `gems.small`,
  `gems.big`. There is no `remove.ads` or Starter Pack. The old ad handler remains available to cached clients. Re-enabling ads requires a separate review and restoring dependencies and metadata from the pre-removal revision 54dc4b0.
- StoreKit 2 + `persistentSystemOverlays` require iOS 16+ (deployment target).
