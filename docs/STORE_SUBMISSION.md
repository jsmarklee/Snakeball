# 스토어 콘솔 제출 확인

## 2026-12-29 · 서명과 결제 검사 후 보류

- **Apple** 기존 인증서와 일치하는 전용 프로필 Balldozer App Store 20261229를 발급했다. Release 배포 아카이브 및 [IPA](private/sign31/AppStore/Snakeball.ipa) 1.0.0 (1) 내보내기 성공. codesign 엄격 검사, 번들 ID, Game Center, 디버깅 비활성 확인. SHA-256 `85d080d149f7c573a30117395f0815fdee5b4ceec25cb4e68d269e0298ab87ac`. 콘솔 버전과 메모를 1.0.0으로 맞췄다. 상품 4종에 각각 4언어와 175개 지역 표시 확인. 앱 자체 판매 지역과 별개다. 상품 심사용 스크린샷은 등록 확인이 안 됐다. 최종 iOS 상점에서 4개 상품이 보이는 화면을 확보해 연결한다. TestFlight 빌드와 내부 그룹 없음. 업로드·Apple 서버 검증·제출 미실행.
- **Google** Play 앱 서명은 관리 중이나 업로드 인증서와 이전 번들을 확인하지 못했다. 앱 서명 키를 업로드 키로 간주하지 않는다. 이 프로젝트에 릴리스 키 설정이 없고 기존 AAB는 디버그 키라 사용 금지. 기존 키 경로 또는 전용 키 생성과 비공개 초안 업로드 승인 후 서명 검증 → 내부 테스트 초안 → 상품 4종 → 승인된 테스터 순서. 테스트 배포는 별도다.
- **로컬 결제** [StoreKitTest](private/sign31/sk/README.md)에서 macOS 테스트 호스트로 4종 직접 구매와 생성 거래 총 8건, 오입력 ID 보류, 미완료 재전달, 정상 및 반복 종료, 취소 확인. 취소 결과가 unknown이면 실패하도록 강화 후 [재검사 통과](private/sign31/sk/strict.log). iOS 앱 재시작이나 실제 스토어·서버 지급 증거는 아니다.
- **필수 수정** `node tools/check-iap-grants.cjs`의 실제 서버 모듈과 모의 DB·상점 검사 23건 중 22건 통과. Android 최초 소비 실패 뒤 같은 영수증을 보내도 소비 성공 0회. 동시 요청은 장부 및 지급 한 번이나 두 응답이 모두 신규 처리로 표시된다. [웹 연결 모의](private/sign31/join.log)에서 네 상품 모두 재진입 시 네이티브 종료 요청은 나갔다. 기기 자체 소비 성공은 미확인이다. CLAUDE.md 보호 대상인 functions/iapVerification.js 수정 승인 후 동일 소유자·동일 상품 재시도, 중복 지급 방지, 동시 요청 결과를 검증한다. 운영 반영은 별도 승인이다.
- **실제 결제 검증 순서** 테스트 전용 계정에서 기존 잔액 기록 → 각 상품 승인과 잔액 증가 1회 → 취소 시 변화 없음 → 검증 중 중단·재실행 후 중복 지급 없음 → 같은 상품 재구매 가능 → 무료 재도전. 실결제 수단이면 중지한다. 서버와 운영 웹이 로컬 코드와 일치하는지도 확인한다.

## 2026-12-29 · 스토어에 저장한 결과

[Apple 1.0.0](https://appstoreconnect.apple.com/apps/6785495008/distribution/ios/version/inflight) · [Google Play 대시보드](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/app-dashboard) · [Google 등록정보](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/store-listings)

사용자가 이번에 승인한 범위는 두 모바일 스토어 비공개 등록이다. 두 콘솔 모두 Hodgepodge Studio, studio.hodgepodge.snakeball 확인. **심사 미제출, 출시·운영 변경 없음.** 전체 출시 승인이나 서명 완료로 해석하지 않는다.

- Apple에서 9월 30일 제거된 기존 앱을 Limited Access로 복원했다. 개별 접근은 현재 사용자만 선택했고 기존 관리 역할의 기본 권한은 유지된다. 1.0.0 Prepare for Submission, 수동 출시 선택을 재확인했다. 기본 영어 및 한국어·일본어·중국어 번체의 이름·부제와 홍보 문구·설명·키워드, iPhone 중형 각 5장 확인. 심사 메모의 AdMob 포함 설명을 수정하고 피버·실패 복기를 추가했다. 기존 4개 소비성 상품 모두 Prepare for Submission이다. 가격·지급·심사 연결은 미검증이다.
- Google은 등록정보 Ready to send for review, 설정 9/12. 영어·한국어·일본어·대만 번체별 이름·짧은 설명·상세 설명·배너와 휴대전화 5장을 저장하고 재조회했다. 기본 아이콘, 공식 지원 이메일·웹사이트, 방침 URL, Game/Casual, 광고 없음, 로그인이나 결제 전용 콘텐츠 없음, 비정부·비금융·비건강 게임으로 입력했다. 기존 일반 대상 방침에 맞춰 13–15, 16–17, 18세 이상을 선택했다. 선택 구매는 소모성 재화만 제공한다. 데이터 보안은 수집 있음과 자동 익명 계정 방식만 임시 저장했다.

### 이번에 확인된 출시 차단점

1. **소유자 결정** · 판매 국가를 정한다. Apple 175개 지역 전체가 Not Available이다. Apple 설문 결과는 172개 지역 13+, 한국 등 일부 12+이며 위치 공유·데이트 모두 없음으로 저장 후 재조회했다. 기존 예상 4+를 사용하지 않는다. Play 콘텐츠 등급은 IARC 약관에 동의해야 진행된다. 사업자 지위는 계정의 사업자 선언을 이 게임에도 적용할지와 약관 URL을 확정한다. 앱 등급 결과와 마케팅 대상 연령은 별개다.
2. **개인정보** · Apple의 기존 공개 신고에 제3자 광고 목적이 남았다. 현재 iOS 광고 SDK 제외와 일치하도록 실제 수집과 제휴사 사용 목적을 확인한 뒤 정정한다. 기존 공시를 임의로 재게시하지 않았다. Play 데이터 보안은 Android SDK·전송 암호화·계정 복구·삭제 후 보존 항목을 확인한다. 현행 공개 방침은 9월 4일판이다. 운영 반영 승인 후 4언어 정책·약관과 외부 삭제 링크를 검증하고 신고를 마친다.
3. **빌드와 결제** · Apple 제출 빌드 미연결. Play 일회성 상품 0개. 콘솔이 BILLING 포함 빌드를 요구한다. 현재 AndroidManifest.xml에는 이미 권한이 있으므로 서명한 AAB를 승인된 비공개 경로에 먼저 올린 뒤 4개를 등록한다. 아래 서명·샌드박스 관문 및 운영 웹 불일치 해소 전 심사 금지. Apple 대형 등 별도 기기 슬롯의 이전 이미지 노출도 확인한다. 기존 이미지 파일은 삭제하지 않았다.


표기명은 **Balldozer / 볼도저**, Toss 설정의 `appName`은 `balldozer`다. 콘솔에 저장한 4개 언어 문구는 [store-listing.md](store-listing.md), 제출 이미지는 [store-screenshots.md](store-screenshots.md)에 있다. 무료 다운로드와 소비성 인앱 상품 4종이 제출안에 있다. 출시 국가, 상품 등록, 서명과 계정 상태는 실제 콘솔에서 확인한다. Toss 제출안은 한국 전용이다. [콘솔 관문](PRELAUNCH-RUNBOOK.md) · [상품과 오너 항목](../LAUNCH.md)

## 12월 29일 · 계정 소유자가 처리할 일

1. **계정과 서명.** [App Store Connect](https://appstoreconnect.apple.com/)의 계약·세금·은행 정보와 서명 팀과 빌드 번호를 확인한다. 이 Mac의 Apple 배포 서명은 해결됐다. [Play Console](https://play.google.com/console/)에서 프로덕션 접근 가능 여부와 기존 업로드 키 유무를 확인한다. 현재 로컬 Android 업로드 서명 설정이 없다. 기존 키가 있다면 교체하지 않는다. 인증 정보는 공식 화면 또는 로컬 보안 저장소에만 입력한다.
2. **판매와 권리.** 판매 국가·등급 설문·상품 가격·지원 메일 수신 및 삭제 요청 처리 가능 여부를 확정한다. 함께 만든 자료의 현 버전 사용·출시 권한, 아래 개인정보 고지와 실제 운영 주체·보존 기간을 확인한다. 오래된 자료는 필요할 때만 개인 정보를 가린 사본을 쓴다. 원본·개인 이메일 링크·기기 식별자를 심사 메모에 넣지 않는다.
3. **검증 접근과 승인.** Apple 샌드박스와 Play 라이선스 테스트 계정 접근, Android 테스트용 UID 승인과 테스트 기기 사용 범위를 정한다. 테스트 업로드, Hosting 및 규칙 운영 반영, 심사 제출, 공개는 해당 시점별로 승인한다. iPhone 사용은 현재 보류다. 실제 결제는 필요 없다.

### 준비된 스토어 입력 자료

[앱 소개 4개 언어](store-listing.md) · [이미지 목록](store-screenshots.md) · [출시 검증](PRELAUNCH-RUNBOOK.md#ready29). 현행 게임을 캡처한 첫 세 장은 주행, 점프, 실패 복기다. 공개 전 최종 후보와 기기별 노출 화면을 맞춘다. 현지 가격은 스토어 결제창에서 확인한다. 아래 표는 표시 이름과 지급 설명이며 가격 변경은 없다.

| 상품 ID | English | 한국어 | 日本語 | 繁體中文 |
|---|---|---|---|---|
| coins.5000 | Pouch of Coins · 5,000 coins | 코인 주머니 · 코인 5,000개 | コインの袋 · コイン5,000枚 | 金幣袋 · 5,000 枚金幣 |
| coins.30000 | Chest of Coins · 30,000 coins | 코인 상자 · 코인 30,000개 | コインの宝箱 · コイン30,000枚 | 金幣寶箱 · 30,000 枚金幣 |
| gems.small | Handful of Gems · 50 gems | 젬 한 줌 · 젬 50개 | ひと握りのジェム · ジェム50個 | 一把寶石 · 50 顆寶石 |
| gems.big | Bag of Gems · 200 gems | 젬 주머니 · 젬 200개 | ジェムの袋 · ジェム200個 | 寶石袋 · 200 顆寶石 |

### App Review Notes 초안

> Tap TAP TO PLAY on the home screen. No manual sign-in or purchase is required to run. An internet connection is needed to load the game and verify purchases.
>
> Swipe left or right to change one of five lanes, up to jump, and down to land early. Your ball count must exceed the number on a cube. A cheap lane preserves your tail. A more costly break can fill the Fever meter faster. Green, yellow and orange breaks add 1, 2 and 5 segments respectively. At 12, Fever lets you clear rows and recover balls. Plan the landing before it ends. After a collision, check the lane recap and tap PLAY AGAIN to try another route for free.
>
> SHOP → Get Coins contains four consumables. Purchases are verified on the server. Unfinished purchases are rechecked. SETTINGS → Recovery Code transfers an existing account. SETTINGS → Delete My Data starts permanent deletion. Advertising is disabled in this version.

[Apple 4.1 및 4.2](https://developer.apple.com/app-store/review/guidelines/#design) 대응은 직접 조작 가능한 선택과 결과를 우선한다. 별도 소명 시 공동 개발한 과거 시제품을 다시 만들었다는 설명과 검증 가능한 개발 자료를 준비한다. 장르 최초나 경쟁작보다 앞섰다는 주장은 하지 않는다. 승인 여부는 Apple의 판단이다.

### 방침과 삭제 URL

- 공개 예정 기준 주소는 https://snakeball-game.web.app/privacy.html 이며 앱 밖 삭제 요청은 https://snakeball-game.web.app/privacy.html#delete 로 연결한다. 새 앵커와 다국어는 배포 후 공개 주소에서 재확인하고 콘솔에 입력한다.
- 로컬 [English](../static/privacy.html) · [한국어](../static/privacy.ko.html) · [日本語](../static/privacy.ja.html) · [繁體中文](../static/privacy.zh-TW.html). 각 페이지에서 같은 언어의 약관과 삭제 요청 이메일을 연다. [Apple 자동 생성 계정 삭제](https://developer.apple.com/support/offering-account-deletion-in-your-app/)와 [Play 외부 요청 경로](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)를 대조한다. 이메일은 앱 밖의 추가 수단이며 앱 내 삭제에는 이메일을 요구하지 않는다.

## 연령 등급 설문

이전 초안은 폭력·공포·성적 콘텐츠, 도박·유료 확률형 아이템, 사용자 간 채팅을 없음으로 분류했다. 공개 랭킹에는 사용자가 정한 1–16자 닉네임이 표시되며 서버 금칙어 검사를 거친다. 내장 구매와 랭킹 닉네임을 설문에 반영하고, 제출 빌드의 실제 광고·SDK 설정과 위치정보 항목을 확인한다. 이번 후보는 웹과 양 앱 모두 광고를 끄고 방침에 SDK 연결 상태를 기재했다. Apple 현재 표시는 상단 기록을 따른다. Play는 IARC 결과가 나오면 기록한다.

## Play 데이터 보안 설문

제출 빌드의 수집·공유 항목을 [개인정보처리방침 소스](../static/privacy.html), [iOS 개인정보 매니페스트](../Mobile/iOS/Snakeball/PrivacyInfo.xcprivacy), 이 Mac의 작업본 `docs/audit/2026-09-04-account-recovery-implementation.md`와 대조한다. 운영 선언은 각 플랫폼 빌드와 실제 SDK 설정을 확인한 뒤 제출한다.

- 수집 항목을 익명 계정 ID, 앱별 복구 식별자, 게임 활동·진행 데이터, 공개 닉네임·점수, 구매 영수증, 보안용 IP 로그로 구분한다. 토스에서는 첫 계정 연결·복구 및 주문 확인 시 구매 없이도 앱별 사용자 키와 연결 시각을 저장할 수 있다. 복구 식별자는 앱별 값으로 설명한다.
- Firebase, Android에 연결된 비활성 AdMob SDK, 선택형 네이티브 랭킹과 각 플랫폼 결제 서비스의 수집·공유 분류를 각각 확인한다. 이번 iOS 후보는 광고 SDK를 제외했다. [Apple 개인정보 공개 기준](https://developer.apple.com/app-store/app-privacy-details/)에 따라 실제 전송과 제휴사 처리를 점검한다. iOS 미디어·웹 콘텐츠 ATS 예외의 필요성과 심사 설명도 확인한다. 전송 암호화, 계정 연결 여부, 삭제 후 거래 검증 기록의 처리도 제출 답변에 반영한다.
- 게임의 **Settings → Delete My Data** 경로, 외부 삭제 요청 경로 및 실제 삭제 결과는 제출 전에 확인한다. 세부 실기기 검증 목록은 이 Mac의 작업본 `docs/audit/2026-09-04-release-readiness.md`의 `Manual release tests`에 있다. [출시 런북](PRELAUNCH-RUNBOOK.md)
