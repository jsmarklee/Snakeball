# Apps in Toss submission assets

- `app-icon-600.png`: console app logo (600×600 PNG, opaque background)
- `thumbnail-1932x828.png`: game thumbnail (1932×828 PNG)
- `screenshots/01-gameplay.png`, `02-shop.png`, `03-ranking.png`: optional vertical preview screenshots (636×1048 PNG)

The four consumable IAP products were created and enabled on 2026-08-31. Their generated Toss IDs are mapped in both `index.html` (`TOSS_SKU_BY_ID`) and `functions/iapVerification.js` (`TOSS_SKU_TO_INTERNAL`).

| Internal product | Toss product ID | Supply price | Customer price |
| --- | --- | ---: | ---: |
| `coins.5000` | `ait.0000071055.783d7b34.e54a61b13a.8127368372` | ₩1,360 | ₩1,496 |
| `coins.30000` | `ait.0000071055.bcafd4eb.478eb30331.8127462034` | ₩6,820 | ₩7,502 |
| `gems.small` | `ait.0000071055.feea461e.1fc4c74ffa.8127488326` | ₩4,090 | ₩4,499 |
| `gems.big` | `ait.0000071055.4c0242d7.15224ab1cd.8127512930` | ₩13,640 | ₩15,004 |

Console draft created on 2026-08-31:

- Workspace: `13311`
- App name / appName: `볼도저` / `balldozer`
- Category: `게임 > 액션`
- Search keywords: `볼`, `러너`, `아케이드`, `공굴리기`, `캐주얼게임`
- Support email: `support@hodgepodge.studio`
- The console currently limits the detailed description to 500 characters; the submitted 431-character copy is in `docs/store-listing.md`.
- App icon, thumbnail, and three vertical screenshots are uploaded to the draft.
- Toss login is configured with only the mandatory name scope; all optional profile scopes are disabled. The partner terms URL is `https://snakeball-game.web.app/terms.html`.
- The client/server login flow stores only the app-scoped Toss `userKey`; name and OAuth tokens are discarded after exchange.
- Latest SKU-linked Toss artifact: `balldozer.ait` (`deploymentId: 01a054b5-5447-749e-9dbb-b758e7d435e2`). Firebase Functions were deployed on 2026-09-05. Keep this as the prepared submission artifact until the real-app mTLS/IAP end-to-end test passes.
- Game rating review and mTLS issuance remain blocked until the public App Store URL and Apple self-rating record are available.

Apple App Store Connect status confirmed on 2026-09-05: all four matching consumable IAPs are already registered as drafts. Only their review screenshots/remaining metadata and inclusion with the first iOS app submission remain.

Company details for the post-iOS game-rating form are kept outside this public repository, in the local git-ignored `docs/private/toss-console-and-company.md`.
