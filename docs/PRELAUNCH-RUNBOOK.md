# Snakeball — 출시 직전 런북 (2026-12-29)

[12월 29일 콘솔 등록 결과와 남은 게이트](STORE_SUBMISSION.md). 기존 로컬 준비 기록 이후 두 스토어 비공개 등록이 승인됐다. GPT-6 독립 기획 storeplan30, 설계 draftdesign, 로컬 캡처 구현 shotdeliver, 자산 검토 shotcheck30. Codex가 실콘솔 조작 및 재조회. 기준 aced227의 정상 게임 4언어·5장씩, 미공개 유지, 계정과 ID 대조 및 명시된 저장 상태 확인. 제출본·실제 판매 검증과 구분한다. Apple 중형 슬롯과 Play 휴대전화 슬롯 각 20장 저장, Apple 1.0 수동 출시, Google 9/12. 미디어 관리자 별도 규격 조회는 콘솔 탭 전환 실패로 미확인. 외부 심사와 공개는 실행하지 않았다.

<a id="ready29"></a>
## 12월 29일 · 출시 준비 구현 후 판정

**로컬 준비 완료, 스토어 제출 및 공개 보류.** [계정 소유자가 직접 할 일과 심사 메모](STORE_SUBMISSION.md). 아래 rc29는 구현 전 진단이다. 기준 46182f1에서 광고 OFF, 상품과 가격·서버 지급 규칙 보존, 실패 시 허위 취소 및 재구매 유도 방지, 기본 플레이와 무료 복귀, 한국어·영어·일본어·대만 번체의 화면과 고지 일치를 기준으로 삼았다.

- 기획 검토 plan29의 동시 요청·보류·종료 복구 요구와 설계 검토 design29의 영수증 병합·서버 잔액 대조를 반영했다. 이번 사용자 요청으로 번역과 출시 준비를 재개했다. GPT-6 역할을 분리해 native29, web29, listing29가 구현했다. Claude Opus 5.6은 기존 정책과 약관을 바탕으로 4개 언어 HTML 본문을 작성했다. CLI의 파일 쓰기 거절 후 텍스트 반환으로 전환했다. Codex가 원문과 서버 동작을 대조하고 정적 페이지·언어 연결·검증 및 수정 작업을 맡았다.
- 독립 검토 iapreview29, releaseaudit, legalcheck, delta29에서 발견한 StoreKit 미검증 승인, Android 응답 유실·복수 구매 시각 차이, 동일 상품의 복수 미완료 건과 토스 주문 잠금·로그인 시간 제한, 계정 연결 시각·미구매 연결 고지 및 피버 보유 상한을 수정했다. 마지막 검토에서 토스 인증 지연 후 재시도 모의 증거를 확인했다. 기존 서버 구조, 원격 설정, 광고 플래그와 과금액은 유지했다.
- 자체 화면과 로컬 StoreKit 테스트 상품은 4개 언어다. 앱 내 상품별 잠금은 확인 중에도 닫을 수 있다. 미처리 건이 없음을 스토어에서 직접 확인했을 때만 안내에 따라 잠금을 해제한다. 결제 의사가 불명확한 상황에서 자동 재구매하지 않는다. 구형 래퍼는 요청 ID가 없어 동일 상품 지연 응답 구분에 한계가 있다. Android 결제창 응답과 보유 조회가 모두 유실되면 앱 재시작 안내를 따른다. 토스는 SDK 주문이 남아 있으면 먼저 복구한다.
- 출시 시 광고는 사용하지 않는다. 나중에 선택 부활·두 배 코인을 검토한다면 무료 재시작률·정산 오류·이탈·젬 사용과 실제 광고 수익을 함께 비교한다. 무조건적인 광고 수익과 잔존율 개선은 가정하지 않는다. 활성화에는 별도 결정과 모바일 재고 확인이 필요하다.

| 기준 | 판정 | 현 후보 증거 및 다음 관문 |
|---|---|---|
| R1 빌드 | 일부 | Xcode 27.3 generic iOS Release 무서명, Android 오프라인 assembleDebug 및 별도 복사본 assembleRelease(R8·lintVital, 디버그 키 검증 전용), 토스 RN 0.84.0 / 0.72.6 로컬 패키징 성공. Apple 서명·Android 업로드 키와 실제 제출본 미확인 |
| R2 자동·플랫폼 | 일부 | npm run check 통과. 314개 4언어 호출, 스토어 필드 39개, 상품 4×4, 법적 페이지 8개, 토스 광고 모의 29건, 웹·iOS·Android·토스 결제 모의. Android 디버그 APK 광고 ID 권한 없음. SDK 실통신 미확인 |
| R3 여정 | 일부 | Chromium 320×568에서 모의 네이티브 4언어 설정 링크·주문 미검증→재실행→잠금→명시 해제. 한국어 일반 시작→사망→광고 없이 다시 하기 성공. 낮은 대비를 수정해 4언어 재검증. 아래 실기기 결과와 별도 |
| R4 성능 | 일부 | 최종 서명 앱의 프레임·통신 실패·일시정지 복귀 측정 필요 |
| R5 저장·복구 | 일부 | 모의 계정 전환·서버 검증 실패·중복 및 지연 성공·재시작·기존 미완료 주문을 검사했다. 로컬 메모리 DB 복구 테스트 7건 성공. 두 스토어 샌드박스 4상품, 실제 계정 이전·삭제 확인 필요 |
| R6 차단 | 보류 | 로컬 public/index.html SHA-256 c979b3241f64…, 운영 확인본 810080131661…. 운영과 동일 해시·규칙·지원 URL, 법무·개인정보 신고, 서명, 상품 및 기기 증거가 남았다 |
| R7 비교 | 참고 | 숫자 차감과 공을 모으는 규칙은 유사 작품이 있다. 5레인 점프·급강하와 색상별 +1/+2/+5 피버 선택, 사망 복기와 무보조 기록을 실제 플레이로 제시한다. 4.1·4.2 승인 보장은 없다 |
| R8 사람 경험 | 일부 | 이전 첫 조작 및 가끔 할 의향만 근거다. 신규 결제 안내 이해·잔존·매출은 미측정이다 |
| R9 종합 | 보류 | 별도 승인 전 외부 제출·공개 없음. 운영 반영 전 서버 호환·이전 호스팅 복귀 계획을 확보한다. 양 스토어 정식 공개 후 인정되는 등급 증빙 확인 전 토스 선제출 금지 |

### 12월 29일 추가 확인 · 기준 54dc4b0

- 사용자 요청으로 연결된 기기에만 별도 식별자로 격리 설치했다. GPT-6 독립 기획·설계 검토(deviceplan, devicedesign, drc29)의 기존 데이터 보호 기준을 적용했다. 사전 준비된 동일 게임 본문에 로컬 Three.js, 외부 통신 차단, 광고·결제 대역과 계측을 사용했다. 운영 계정·상품·결제·삭제·최종 서명 앱 검증은 제외한다. 기기별 잠금을 순차 획득하고 각 시험 직후 전용 앱 제거와 기존 설치 상태 대조 후 해제했다. 원시 자료는 로컬 전용 `docs/private/device29`에 보관한다.
- Galaxy A16 Android 16, WebView 159에서 MotionEvent 입력. 45° 이동 후 2→2 유지, 수평 2→1→2, 점프 잠금과 착지 해제, 보유 3개에 4개 필요 안내, 결과 12점→무료 재시작 8개→백그라운드 일시정지→복귀. 시스템 하단 135px 제외 확인. 재실행 후 일본어·최고 12점과 모의 미검증 coins.5000 확인 상태 유지. 주행 중 rAF 634구간 중앙 11.1ms, p95 22.2ms. 화면 캡처 및 계측 포함 단일 표본이다.
- iPad Pro 11형 2세대의 첫 시험 앱은 실행 오류 10004로 제거했다. 테스트용 Debug dylib를 끈 새 빌드에서 WKWebView DOM 입력으로 방향 반전, 점프 y 2.37→착지 0.35, 사망 직후 버튼 표시 전→약 0.92초 뒤 PLAY AGAIN→8개 재출발, 재실행 영어·최고 12점 확인. 5.832초 rAF 320표본 약 54.7Hz. 기존 앱 빌드 2026112701 유지. 사람의 조작감·장시간 성능 및 iPhone 전용 제출 타깃 검증은 남았다.
- 로컬 Android 업로드 키 설정 없음. 설치된 Apple 배포 프로필과 배포 인증서 지문 불일치. 콘솔과 관리형 서명 상태 미확인. 스토어 이미지 44장 규격과 상품 아이콘 4장 확인. 예전 플레이 장면은 최종 후보와 대조 후 교체한다.
- 광고 OFF인데도 iOS 이전 아카이브에는 기기 ID 추적을 선언한 광고 프레임워크가 남았다. 실제 추적 여부와 별개로 이번 후보에서 제거했다. 독립 기획 adsplan29·설계 adsdesign29 검토 후 XcodeGen, 프로젝트, 패키지 핀, 앱 설정과 4언어 정책·약관을 맞췄다. 기각 조건은 SDK 링크·번들 잔존, 구 캐시 브리지 무응답 또는 허위 보상, 결제 회귀, 언어 고지 차이다. ATS·서명·운영은 유지한다.
- Xcode 27.3 무서명 Release 아카이브 성공. 링크 명령, otool, 번들, Info.plist를 대조해 GoogleMobileAds·UMP와 광고 키가 없고 개인정보 매니페스트가 앱 자체 1개만 남았음을 확인했다. AppIntents 미사용과 기존 Swift 비동기 대안 경고가 있었다. Android R8 매핑에 purchase/recoverPurchases/finishTransaction 유지. 의존성이 없던 서버 검사는 오프라인 격리 설치 후 lint·복구 7건 통과. npm run check 전체 성공, static과 public HTML 일치. 구버전 광고 콜백은 소스 검사이며 실기기에서 이전 웹을 로드하지 않았다. 문서 사전 검토 launchdocs29와 독립 사후 검토 submissionreview29를 거쳐 iOS README의 이전 광고 키 안내도 제거했다.
- 다음 순서는 서명과 콘솔 상품·권한 확인 → 승인된 비공개 환경에서 동일 웹·서버와 서명 앱 연결 → 양 스토어 4상품별 성공·취소·중단·복구·중복 방지와 테스트 계정 이전·삭제, 최종 화면·통신·실기기 확인 → 심사 자료 확정이다. 미검증 주문의 지급·중복 청구, 무료 재시작 차단, 계정 유실, 운영과 검증본 불일치가 있으면 제출하지 않는다.


검증 자료는 이 Mac의 docs/private/rc29b에 있다. 호스팅은 public을 사용한다. 루트의 기존 .ait와 dist는 이번 후보가 아니다. 기존 출시 워크플로에서 운영 반영은 승인 후 Hosting과 규칙을 함께 검토하고 서버 컷오프와 기존 정산을 건드리지 않는다.

<a id="rc29"></a>
## 12월 29일 · 오늘 제출할 수 있는가

**심사 제출과 공개 모두 보류.** 오늘 목표는 심사 후보를 정하고 아래 증거를 확보하는 것이다. 계정과 빌드를 먼저 확인한다. 검증을 마쳐도 심사 완료일은 보장할 수 없다. 공개일은 수동으로 관리한다. 운영 변경·테스트 업로드·심사·공개는 각각 별도 승인 대상이다.

### 오늘 처리 순서

1. **콘솔 자격과 일정부터 확인.** Play Console에서 이 앱의 프로덕션 접근을 확인한다. [2023-11-13 이후 개설한 개인 계정](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)이 대상이고 요건을 아직 못 채웠다면 최소 12명이 연속 14일 비공개 테스트에 참여한 후 접근 신청이 가능하다. 그 경우 Android는 테스트 준비, iOS는 별도로 심사 준비를 이어간다. 양쪽 서명·빌드 번호·판매 국가·계약·정산·연령 설문·지원 연락처와 [콘솔 문안](STORE_SUBMISSION.md)을 확인한다. Apple [첫 인앱 상품은 새 앱 버전과 함께 제출](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)한다.
2. **검증할 게임 고정.** 기준 0c5484b. 08:06 KST에 iOS ContentView.swift가 여는 [주소](https://snakeball-game.web.app/?v=1)와 Android MainActivity.kt의 [주소](https://snakeball-game.web.app/)가 모두 HTTP 200, SHA-256 앞 12자리 810080131661, 282422바이트였다. 로컬 index.html과 public/index.html은 서로 같고 5d1e17b09f9a, 458495바이트다. 운영 응답에는 로컬의 sb_language·zh-TW·renderDeathReview가 없다. 래퍼만 빌드하면 이 차이가 남는다. iOS는 Debug 전용 SB_DEV_URL로 격리판에 진입할 수 있다. Android는 운영 주소 고정이라 격리판은 전용 테스트 빌드에만 주소 주입 경로를 마련해야 한다. 격리판은 최종 서명판 검증에 포함하지 않는다. 승인된 격리 주소에서 후보와 서버 호환성·기존 저장 이전·롤백을 먼저 검증하고, 운영 반영 승인 후 두 URL과 이전 캐시를 가진 앱에서도 동일 후보가 뜨는지 다시 본다. 심사 중 고정한다. deploy:web은 rules도 변경하므로 일괄 실행하지 않는다.
3. **게임과 무료판 동선.** 같은 후보의 서명 빌드에서 OS별 첫 실행 → 한 칸·대각 조향 → 긴 꼬리 점프·착지 → 피버 종료 직후 싼 길과 고비용 길 → 사망 원인 → 젬 부활 거절/젬 0 → 무료 재시작 두 판을 녹화한다. 시작 전 통신 실패 후 재접속, 주행 중 일시정지·백그라운드 복귀, 저장 후 재실행, 기록과 서버 랭킹도 확인한다. Android games_app_id는 임시 값이라 Play Games 로그인을 건너뛴다. 자체 랭킹과 구분한다. 첫 화면 정지·입력 누락·판정 불일치·광고 대기·무료 재시작 제한·저장 손실이면 중단한다.
4. **인앱과 보유권.** coins.5000/30000과 gems.small/big는 각각 코인 5천/3만, 젬 50/200이다. Android 라이선스 테스트 전 functions/iapVerification.js의 config/test_accounts에 승인된 테스트 UID가 있는지 확인한다. 미등록이면 테스트를 멈추고 운영 설정은 변경하지 않는다. 양 OS에서 각 상품의 스토어 테스트 결제창 통화·금액과 서버 잔액 증분을 대조한다. 모바일 버튼은 번역된 구매 문구이며 실제 가격은 결제창에 나온다. 승인 건당 지급 1회, 취소·보류 중 0회, 승인 뒤 지급 전 종료와 지급 뒤 거래 완료 전 종료·재전송에도 총 1회여야 한다. 테스트 계정으로 복구 코드·잔액·상품 사용·환불 처리와 구매 거절 뒤 무료 재도전을 점검한다. 미지급 거래 재처리와 소비한 재화의 재지급을 구분한다. 실제 결제 및 사용자 데이터 삭제 금지. 실패하면 제출을 보류한다.
5. **언어와 개인정보.** 기기 언어 자동 감지와 미지원 시 영어 적용을 확인한다. 영어, 한국어, 일본어, 대만 번체로 설정 변경·재실행·작은 화면·상점·오류·데이터 삭제·결과와 [스토어 문안](store-listing.md)·[이미지](store-screenshots.md)를 맞춘다. 번체 공용 문안은 대만 용어를 검수한다. [방침](https://snakeball-game.web.app/privacy.html)과 [약관](https://snakeball-game.web.app/terms.html)은 200, 로컬과 동일한 영어본이다. 나머지 세 언어 안내와 법무 검토가 남았다. 방침은 선택 광고와 AdMob을 설명한다. 현재 비활성 상태와 실제 SDK 통신, 익명 ID·구매·복구·삭제 후 보존 항목, 지원 메일을 [Apple 개인정보](https://developer.apple.com/app-store/app-privacy-details/)와 [Play 데이터 보안](https://support.google.com/googleplay/android-developer/answer/10144311?hl=ko)에 대조한다. 테스트 계정에서만 설정 삭제 결과를 검증한다. [계정 생성 앱의 외부 삭제 요청 요건](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) 적용 여부와 앱 없이 삭제를 요청할 수 있는 공개 경로를 확인한다.
6. **광고와 토스.** 웹·Swift·Kotlin 플래그를 계속 끈다. 광고 재고가 0이어도 기본 정산과 무료 재시작은 횟수 제한 없이 유지한다. iOS·Android 모두 정식 공개 → 등급 결과와 토스 인정 증빙 확인 → 토스 검수·공개 순서다. [토스 기준](https://techchat-apps-in-toss.toss.im/t/topic/5373)은 미니앱별 누적 자연 유입 순방문자 500명이다. 이는 광고 조건이다. 추후 광고를 별도 승인할 때 [미충전 표](toss-ads-nofill.md)대로 500명 미만·1005·재고 없음·미지원·시간 초과 시 버튼·빈칸 없이 진행하고 취소·실패 시 추가 지급 0회, 정상 완료 시 1회만 허용한다. 토스는 로드 완료 후에만 노출한다. 모바일은 index.html의 canShowRewardedAd가 활성화 시 네이티브 재고를 확인하지 않으므로 켜기 전에 준비 상태 전달과 실패 복귀를 양쪽에서 검증해야 한다.

### 인앱에서 먼저 고칠 문제

**심사 전 필수 수정.** index.html 1683~1708, 2099~2105에서 네이티브 결제 승인 후 서버 검증 실패와 120초 무응답이 모두 false로 끝나며 버튼이 다시 열리고 ‘구매가 취소됐어요’가 뜬다. 미완료 거래는 이후 재처리될 수 있어 재구매를 유도할 위험이 있다. 소스에서 확인한 흐름이며 실제 이중 결제 관측은 없다. 실제 취소만 취소로 표시하고 승인 여부가 불명확하면 확인 중 안내와 복구 경로를 4개 언어로 제공한다. 기존 거래 확인 전 같은 상품 재구매를 유도하지 않고 상점 닫기와 무료 진행은 유지한다. 승인 후 검증 응답 유실·재실행·지연 콜백에서 한 번만 지급되는지 확인한다.

### 출시 판단 근거

| 관문 | 상태 | 확인 근거와 남은 조건 |
|---|---|---|
| R1 재현 빌드 | 차단 | 운영과 로컬 불일치. 서명 후보·해시·설정 일치 필요 |
| R2 자동·플랫폼 | 일부 | npm run check 통과. 문안 39필드, 4언어 호출 299건, 광고 모의 29건. 실제 스토어·SDK 미검증 |
| R3 실제 여정 | 미확인 | 이전 [G28](polish/fever-retry-plan.md#G28-통합-판정) 자동 80판과 후속 복기 비교는 최신 서명판 증거로 대체할 수 없음 |
| R4 성능 | 일부 | 양 OS 꼬리가 길 때 프레임 지연·입력과 백그라운드 복귀 확인 필요 |
| R5 저장·복구 | 일부 | check-powerup-stock 모의 계정 전환·저장 차단·복구 통과. 테스트 결제·복구 코드 미확인 |
| R6 차단 결함 | 차단 | 결제 결과 오안내 수정 필요. 1~5의 필수 미확인 항목 해소 후 재판정. 공통 결함은 양쪽 중단 |
| R7 비교 기준 | 참고 | 기존 피버 경로 선택과 실패 후 전략 비교 유지. check-route-rows 43810개 순열 통과는 실제 난이도 증거와 구별 |
| R8 사람 경험 | 일부 | 이전 반응은 가끔 플레이할 의향. 이번 후보의 자발적 재시작과 반복 동기는 미측정 |
| R9 종합 | 보류 | Claude Opus 5.6에 제공한 요약 기반 협의와 Codex의 소스·GET·자동 검사 대조. 콘솔 직접 확인 없음 |

Claude가 제안한 구매 제외판은 상품·권리·문안에 영향을 주므로 채택하지 않았다. 재시작은 탭당 새 판 한 번이며 총횟수 제한은 없다. 로컬 근거는 docs/private/ready29에 보존했다. 독립 기획 검토(GPT-6)에서 지적한 Android 주소 고정·테스트 계정 제한·결제 결과 오안내를 소스 대조 후 반영했다. 이 회차는 출시 협의로 기능 변경은 하지 않았다. 아래 과거 작업은 당시 기준으로만 참조한다.

<a id="rc26"></a>
## 2026-12-26 · 볼도저 출시 순서와 중단 기준

**출시 보류. iOS와 Android 모두 정식 출시 → 등급 결과와 토스가 인정하는 제출 증빙 확인 → 토스.** [C1 기록](polish/c1-plan.md#rc-readability)과 [이전 전환 근거](audit/2026-09-04-release-readiness.md)를 구분한다. 아래 7월 절차와 9월 배포는 이력이다. 경제 초기화·백필·컷오프 변경을 반복하지 않는다.

1. **로컬 후보 고정.** 한 번의 스와이프로 한 칸 이동하고 공을 모아, 공보다 작은 숫자 칸을 부수고, 비싼 칸으로 피버를 앞당기는 5차선 무한 주행이다. 25초 단위 스테이지, 점프·급강하·콤보·피버, 최고 기록·랭킹, 일일 미션 3개와 7일 보상이 구현돼 있다. C1 총점과 모든 필수 검사를 통과해야 한다. 후반 반복과 무작위 선택의 경쟁력은 관찰 대상으로 둔다. 이전에 멈춘 C2 리스킨은 미구현이며 이번 출시 차단 근거가 없어 제외한다.
2. **실제 첫 세션.** Galaxy A16에서 [약 6분 비교](PLAYTEST-NEXT.md)는 조향이 같은 과거 두 판으로 꼬리만 비교한다. 이후 현재 후보에서도 새 저장 상태로 설명 없이 첫 30초와 첫 결과 뒤 15초를 본다. 시작 버튼 발견, 첫 획득·첫 직접 파괴까지 시간, 첫 사망 직전 숫자와 보유량, 유도 없이 PLAY AGAIN을 눌렀는지를 기록한 뒤 “무엇을 보고 길을 골랐나요?”, “왜 끝났나요?”, “다음에는 어떻게 하겠어요?”를 묻는다. 양끝 4회 연속 스와이프와 방향 전환 두 번 후 점프에서 의도한 대각 누락·세로 오입력, 머리·공 수·다음 차선 판독을 분리한다. 같은 문제가 두 번 재현되면 해당 조향 또는 꼬리 조건만 재개한다. 기기별 입력 불능, 잘림, 재시작 막힘은 한 번이라도 중단한다.
3. **모바일 스토어 검증.** 승인된 테스트 계정과 안전한 샌드박스에서만 SKU 4종의 가격·결제 중 종료·단건 지급과 복구를 확인한다. 사용자 데이터 삭제는 금지한다. iOS와 Android는 운영 Hosting을 읽으므로 새 래퍼 빌드만으로 새 게임을 검증할 수 없다. 별도 승인된 테스트 주소 또는 승인된 Hosting+rules 반영 뒤 같은 해시로 WKWebView·Android WebView의 화면 복귀·안전 영역·권한·약관을 확인한다. 배포 전 직전 운영 버전과 호환 규칙을 보존하고 구버전 계정 잔액도 대조한다. TestFlight → Play 내부 테스트 순으로 [수동 관문](audit/2026-09-04-release-readiness.md#manual-release-tests)을 각자 통과시킨다. Play Games ID는 자리표시자이므로 네이티브 순위를 홍보하지 않는다.
4. **모바일 심사와 정식 공개.** [스토어 설문](STORE_SUBMISSION.md), 서명·상품·현지 가격·지원 링크·삭제·개인정보·실제 화면을 채널별 대조한다. 계정 유실, 중복·누락 지급, 구매 불능, 무한 대기, 크래시, 필수 증거 누락 시 해당 제출과 확대를 중단한다. 공통 경제 결함이면 전 채널을 멈춘다. 심사 중 서버 변경은 동결한다. 테스트 업로드·운영 변경·심사·공개 각각 명시 승인 후 진행한다.
5. **증빙 대조.** 두 스토어의 공개 URL과 공개일·버전·앱 ID, 등급 결과 원본과 발급 주체를 기록한다. TestFlight·Play 내부 테스트·로컬 빌드는 공개나 등급 확보의 증거로 쓰지 않는다. 토스가 해당 게임에 인정하는 증빙 형식과 비용을 최신 공식 안내 또는 서면 답변으로 확인하고 출처·확인일을 남긴다. 한 곳이라도 미출시거나 증빙 인정이 불명확하면 여기서 멈춘다. 무료 발급도 미확인이다.
6. **토스.** 앞 단계 통과와 별도 승인 뒤에만 국내 미니앱 인증·상품·서버 설정을 대조하고 테스트 업로드와 실제 앱 QR 검증을 진행한다. 로그인·상품 4종의 샌드박스 지급과 복구·무료 재시작을 확인한 뒤 검수 제출과 공개를 각각 승인받는다. 선제출과 선출시는 금지한다.

### 무료 경험과 매출 가설

기본 공과 무료 재시작으로 횟수 제한 없이 도전한다. 일반 스킨 최저 300코인, 출발 +8·자석·실드는 200/250/300코인이다. 코인 5천/3만은 획득 시간을 줄이며 젬 50/200은 특수 스킨과 부활에 쓴다. 부활은 기본 5/10/15젬으로 한 판 최대 세 번이며 서버 설정을 대조한다. 보유량이 부족해도 거절 후 새 판이 가능해야 한다. 가격·구매 의사와 점수 경쟁의 공정성은 미확인이다. 무구매자와 구매자의 부활 없는 기록도 함께 본다.

웹·양 네이티브 광고 플래그는 꺼져 있고 Toss 광고 그룹은 비어 있다. 출시 예상 광고 수익은 0으로 둔다. [미니앱별 누적 자연 유입 순방문자 500명 조건](toss-ads-nofill.md)은 광고 노출 조건이다. 출시·무료 플레이에는 적용하지 않는다. 향후 부활·코인 두 배는 선택형으로만 검토한다. 공통 플래그 영향과 실제 광고 종료·지연·취소·미충전에서 무지급/단건 지급, 다음 판 복귀를 검증하기 전 활성화하지 않는다.

### 측정안 · 신규 수집은 미적용

- 동의와 개인정보 검토 후 채널·버전별 최초 실행자 100명 이상 및 첫 7일을 첫 검토 단위로 제안한다. 처음 실행→시작, 시작→첫 직접 파괴, 최초 결과→15초 내 무료 새 판은 각각 직전 단계의 고유 이용자 수가 분모다. 결과 전 종료와 관찰 누락을 별도 표기한다. 부활을 재시작으로 세지 않는다. 10초 내 사망 원인·시간 중앙값, 30/60초 도달, 첫 피버, 첫 스킨까지 판 수도 본다.
- 유입일 다음날과 7일째 재방문율은 해당 날짜까지 관찰 가능한 신규 이용자 기준으로 계산한다. 구매 전환은 결제 가능 상점을 본 고유 이용자 중 검증 지급자 비율, 일 매출은 환불·수수료를 반영한 순액과 일 활성 이용자당 순액을 본다. 광고를 켠 뒤에는 요청→로드→노출→완료→지급과 미충전 후 재시작을 분리한다. 광고가 꺼진 기간은 전환율 산정에서 제외한다.
- 내부 판단용 잠정선으로 첫 직접 파괴 70% 미만이면 첫 길과 규칙 안내, 무료 재시작 30% 미만이면 실패 이유와 다음 목표부터 점검하며 유료 유입 확대를 보류한다. 표본 부족·수집 누락·불확실한 차이는 성공 판정에서 제외한다. 대조 버전보다 무구매자 재시작·D1이 5%p 이상 악화되면 수익화 확대를 멈추고 유입 경로와 표본 오차를 확인한다. 관찰 기준이며 수요 예측이 아니다.

<a id="mobile26"></a>
### 2026-12-26 모바일 우선 후보

- 목표는 기존 C1의 조향·꼬리·무료 재시작을 실기기로 확인하고 광고 미충전과 이전 판 응답을 격리하는 것이다. 동일 Codex 기본 모델의 새 문맥으로 기획·설계·구현을 각각 독립 검토했다. 화면별 응답 구분, 중복 지급 표시 방지, 차감 직전 세션 확인을 반영했다. 구현 리뷰에서 세션 없는 젬 제안과 응답 유실 후 재청구 위험을 지적해 수정·재검토했다. 조작·규칙·서버·광고 설정은 유지했다. 사람의 반복 오입력 근거가 없어 재미 회차는 재개하지 않았다.
- 최종 index.html SHA-256 `65ed70451f788cd7d527de047358b56c187bc04e57c8744c999c8cee6a26f1fc`. npm run check 통과, sync:public 후 내용 일치. 로컬 모바일 웹 묶음은 docs/private/rc-20261226/mobile-web.tar.gz다. 별도 출력의 로컬 토스 호환성 빌드 balldozer-mobile-rc-20261226.ait SHA-256 `4196ecc4b9a4cafafb60c2c9825af7d6f1300f005156c8f3192dc5a21f284b42`. 이전 파일은 보존한다. 두 웹 출력 모두 Chromium 384×832, 외부 요청 차단 및 플랫폼 스텁으로 시작·자연 사망(각 35점·123점)·광고 버튼 미노출·무료 재시작 통과. [가짜 광고 시나리오](toss-ads-nofill.md) 별도. 테스트 빌드·파일은 공개·등급 증빙이 아니다.
- Galaxy A16 Android 16, WebView 159, 384×832. 전용 앱에 AndroidBridge 스텁과 로컬 Three.js를 넣고 운영 통신을 차단했다. 첫 관찰 49표본 뒤 하단 겹침을 확인하려고 상태 표시줄 숨김과 투명 내비게이션을 반영했다. 첫 재현 앱은 로그가 없어 인셋 제어를 뷰 부착 뒤로 옮겼다. 최종 MotionEvent 합성 입력은 45° 2→2, 긴 가로 2→1, 반전 1→2 뒤 점프. 주행 100/100 표본에서 렌더 꼬리 수와 활성 수가 공 수−1이다. 지상 꼬리 일부가 하단 135 물리 픽셀 영역과 겹쳐 판독 관문은 열어 둔다. 16개 필요·9개 보유, 최종 41점 → PLAY AGAIN 터치 뒤 8개·꼬리 7개. 재시작 직후 캡처는 이전 프레임이므로 상태 로그 기준이다.
- iPad Pro 11형 2세대 WKWebView 834×1194. 첫 계측 앱은 파일 회수 실패, 장면 기반 앱으로 전환해 콘솔과 앱 내부 기록을 확보했다. 웹 모드에서 JS 합성 입력 45° 유지, 2→1→2와 점프, 8→4→3→0, 6점 결과 뒤 버튼 중심 노출과 클릭 복귀 8개를 확인했다. 양 기기별 단독 잠금 아래 전용 앱만 설치·실행·제거하고 부재 확인 후 해제했다. 로컬 기록은 docs/private/rc-20261226 아래 a16-first·a16·ipad다. iPhone은 사용하지 않았다.
- **다음 관문**은 Galaxy A16 참가자 관찰과 모바일 서명·실제 래퍼 검증이다. 자동 입력은 실제 엄지·첫 성공 이해·자발적 재시도·선호 증거가 아니다. 안전한 결제 테스트 계정과 격리 서버가 확인되지 않아 결제·복구·사용자 삭제는 실행하지 않았다. 광고는 계속 끈다. 서버의 마지막 판 귀속과 실제 제한 응답 확인 전 활성화 금지. 운영 변경·심사·공개 없음.

### 이전 로컬 빌드와 차단점

- **7차 후보.** `balldozer-rc-20261226.ait` 로컬 파일의 SHA-256은 `7828fc85e8d3cfb664d548d2541501694a3fae923b6ddb93a105511b532f7cb9`이다. 별도 빈 출력에서 npm run check 후 toss:build 통과. 번들 검사용 임시 스크립트를 줄일 때 생긴 구문 오류를 수정한 뒤 dist/web에서 첫 파괴·14점 사망·무료 재시작을 확인했다. 실제 토스 앱 실행·업로드·심사 증거는 없다.
- **6차 후보.** [충전량 사전 표시와 검증](polish/c1-plan.md#97-충전-전-선택-정보--개발-전-동결). 별도 빈 출력에서 아래와 같은 빌드·웹 재시작 검사를 통과했다. 최초 8개, 첫 파괴 뒤 4개, 결과 14점, 무료 재시작 성공. 새 balldozer.ait SHA-256 `cacff8bfdc505d9ed33bfcfb7cfe2b8a65e738f2dec5b1ae57faa2c54a89f5c5`. 기존 루트의 오래된 balldozer.ait·snakeball.ait를 제출하지 않는다.

- [5차 판독성 후보와 증거](polish/c1-plan.md#12월-26일-검증-기록). 루트의 이전 .ait·dist와 분리한 빈 폴더에 후보, 잠금 파일, package.json, vite.config.js, granite.config.ts를 복사하고 잠금 설치를 연결했다. npm run toss:build에서 Vite 5.4.21 및 RN 0.84.0/0.72.6 통과. balldozer.ait SHA-256 `c5d8434ca1faf18153963e63420295e4eb509018d408a1940dcb826e6e15facc`. dist/web을 Chromium 390×844에서 가상 시계 기본 시드 1, ReactNativeWebView 스텁과 외부 요청 차단으로 실행했다. TAP TO PLAY → 무입력 8→4개 → 14점, 5개 필요·보유 1개 사망과 +9 표시 → PLAY AGAIN 탭 후 주행. 페이지 오류 0. 표시 코인은 서버 정산 증거가 아니다.
- make-toss-ad-harness.mjs, 모의 사망 직전 score=300. off / nofill / nofill+5젬 거절 / failshow / 보상 이벤트 없는 dismiss / fill-after-1 모두 보상 호출 0, 두 배 지급 없음, 젬 보존, PLAY AGAIN 후 터치로 한 차선 이동. 실패·닫기는 부활과 두 배 양쪽을 탭했다. 재충전은 부팅 뒤 Date.now 교체 시 기존 참조 때문에 타임아웃, 모듈 전 가상 시계를 설치해 31초 이동 후 두 번째 로드와 버튼 복귀를 확인했다. 실제 SDK·광고·로그인·결제 미검증.
- 26075ba 래퍼의 별도 소스 사본에서 iOS 1.0.0(1) generic simulator 무서명 xcodebuild 성공. 기존 SwiftPM 캐시 사본에 예전 경로가 남아 첫 실행 실패, 사본의 XCFramework 경로만 교정했다. Apple Distribution 신원 1개가 보이지만 팀·프로파일·내보내기 미검증. Android 1.0.0(1) Gradle offline assembleDebug 성공. keystore.properties 부재로 정식 업로드 서명 차단, 디버그 키 대체 금지. iPhone 15는 unavailable, ADB 실기기 0. 실제 기기와 테스트 계정으로 로그인·구매·복구·삭제를 채널별 20~30분 확보한다.

---

대상: **iOS · Android + Toss(공통 Firebase 서버 배포 완료, 실기기 E2E 전 제출 비활성)**.
이 패스에서 **코드로 끝낸 것**과 **형 손이 필요한 것**, 그리고 **배포 순서(순서 틀리면 기존
유저 잔액이 날아감)**를 정리한다. 상위 콘솔 체크리스트는 `LAUNCH.md` 참조(중복 최소화).

전문가 3인(결제 무결성 / Firestore 마이그레이션 / 아키텍처) 적대 검토 + LessonLearned
31 §6·40·45 대조로 설계 확정 후 구현함.

---

## 0. ✅ 배포 게이트 순서 — **이미 완료됨 (2026-07). 다시 실행하지 말 것.**

> 아래 1~5 는 **서버권위 경제의 최초 배포 1회**를 위한 절차였고, 그 배포는 끝났다.
> 확인법: `node functions/scripts/backfill-createdAt.js` 가
> `✋ REFUSING: a users doc already has economy_initialized` 로 거부한다.
>
> **이후의 functions 재배포에서는 `MIGRATION_CUTOFF_MS` 를 절대 갱신하지 마라.**
> 지금 "현재 시각"으로 올리면 2026-07-11 이후 생성된 모든 계정이 preCutoff 로 오인돼
> localStorage-seed 임포트 파세트가 다시 열린다. 재배포는 그냥
> `firebase deploy --only functions` 만 하면 된다.
>
> <details><summary>최초 마이그레이션 절차 (역사 기록용 — 실행 금지)</summary>

### (완료됨) 원래의 배포 게이트 순서

기존 라이브 웹 유저(snakeball-game.web.app) 잔액/스킨을 첫 접속에 0으로 초기화하지 않기
위한 순서. **1→5를 분 단위로 좁혀서** 한 번에 진행.

```
1) node functions/scripts/backfill-createdAt.js            # DRY-RUN — missing 카운트 확인
2) node functions/scripts/backfill-createdAt.js --commit   # 실제 백필(createdAt sentinel)
3) node functions/scripts/backfill-createdAt.js --commit   # 재실행 → "written: 0" (완전성 게이트)
4) functions/coinSystem.js 의 MIGRATION_CUTOFF_MS 를 "지금(배포 직전) 시각"으로 갱신
5) firebase deploy --only functions                        # 즉시
```

- **왜 백필이 먼저?** `getEconomyStatus` import 게이트는 `createdAt<CUTOFF`(preCutoff)이거나
  `bestScore/recoveryCode` 보유(legacyNoCreatedAt)여야 localStorage 잔액을 임포트한다. 라이브
  코드는 createdAt 을 안 써서, 백필로 모든 레거시 doc 을 preCutoff 자격화해야 확실히 보존된다.
- **왜 컷오프 = 배포 직전 시각?** 미래/배포후로 잡으면 배포 후 신규 uid 가 preCutoff 로 오인돼
  localStorage-seed faucet 이 열린다. sentinel(2026-06-01)보다는 뒤여야 레거시 전원 preCutoff.
- 백필 스크립트 안전장치: projectId!=='snakeball-game' 이면 거부, dry-run 기본, identity-only
  (createdAt 만 set, 경제필드 미접촉), **배포 후 재실행 거부**(economy_initialized doc 발견 시).
- 자격증명: `firebase login`(gcloud ADC) 또는 `GOOGLE_APPLICATION_CREDENTIALS=<서비스계정.json>`.
  `firebase-admin` 은 `functions/node_modules` 에서 resolve → 리포 루트에서 위 명령 실행.
- ⚠️ **functions 배포는 아래 §2 시크릿 8개 설정 후에만** 성공(IAP 검증 함수가 시크릿 바인딩).
- LessonLearned 45 §5 "결제 심사 중 배포 금지" — App Review 진행 중엔 functions 배포 미루기.

> </details>
>
> **지금 유효한 규칙**: 결제 심사 중에는 functions 배포를 미룰 것(LessonLearned 45 §5).
> 그 외에는 `firebase deploy --only functions` 만. 컷오프는 건드리지 않는다.

---

## 1. ✅ 이 패스에서 코드로 끝낸 것 (2026-09-05 서버·Rules·Hosting 배포 완료)

**경제 import 하드닝 (`functions/coinSystem.js`)**
- FC2 정합: 임포트에서 `max(existingCoins,…)` 제거 → `min(client, cap)`. (이미-소비 IAP 코인
  재발행 + cap 우회 차단. 이번 배포엔 잠복이나 latent 결함 제거.)
- `import_cap_gems` 300 → 120 (레거시 계정당 1회 무료 젬 민팅 여지 축소).
- 신규 계정만 시작 젬 5개(첫 부활 1회)를 지급. 이미 존재하거나 경제 초기화가 끝난 계정에는
  소급 지급하지 않고, Toss 로그인 전용 bootstrap 문서만 신규 계정으로 인정한다.

**Toss IAP — 클라이언트 (`index.html`)**
- `createOneTimePurchaseOrder` 흐름: `processProductGrant` 는 orderId 를 **charge 전
  localStorage pending 큐에 적고 즉시 true**(네트워크 금지, LL31 §6 자동환불 방지).
- 서버검증·지급은 `onEvent 'success'` 에서. 성공 시 **`completeProductGrant`(Toss 판
  finish/consume)** + 큐 dequeue. **`onError` + 120s 워치독** 추가(취소/에러 시 hang 방지 —
  기존 코드엔 둘 다 없어 취소 시 상점이 영구 잠기는 버그였음).
- **부팅 복구 루프 `flushTossPending()`**: SDK `getPendingOrders()` + 로컬 큐 재검증 →
  성공 dequeue / 영구실패(terminal) dequeue / 트랜지언트 유지. sku→내부id 역참조 포함.
- **fail-closed 게이팅**: SKU 미매핑 상품은 상점에서 숨김(죽은 버튼 금지), 하나도 없으면
  "Store coming soon". 광고는 `TOSS_AD_GROUP_ID` 빈값이면 ▶버튼 숨김(기존 유지).
- web 데모 결제는 상점에서 숨김(공개 URL 무료코인 노출 방지).

**Toss IAP — 서버 (`functions/iapVerification.js`)**
- 지급 tier 를 **Toss 가 검증해준 실제 sku 로 역참조**(`TOSS_SKU_TO_INTERNAL`) → 클라 주장
  productId 불신(LL40 rule7). "싼 결제로 비싼 상품" 차단 + getPendingOrders(sku만) 복구 가능.
  (기존 `sku!==내부id` 비교는 콘솔 SKU 가 `ait.xxx` 라 **정상 결제도 전건 거부**하는 버그였음.)
- `already_processed` early-return 이 **원장에 저장된 grant** 반환(클라 주장 echo 금지).

**privacy/terms (`static/privacy.html`, `static/terms.html`)**
- 현재 수집·복구·결제 흐름을 반영한 실제 문구로 작성. `LEGAL` 을 앱 도메인
  (`snakeball-game.web.app/privacy.html·terms.html`)으로 리포인트 → `sync:public` 배포처와 일치.
- 2026-09-04 검증: 두 공개 URL 모두 HTTP 200. 수집 항목이 바뀌면 스토어 선언과 함께 갱신.

**빌드 검증**: functions 3파일 `node --check` OK, index.html 모듈 2개 syntax OK,
`vite build`(build:web) OK, Toss 회귀가드(processProductGrant 내부 무네트워크) 통과.

---

## 2. ✋ 형이 콘솔에서 발급 → 어느 파일/변수에 넣는지

### Toss (Apps in Toss) — 발급처 → 대상
| 값 | 발급처 | 넣는 곳 |
|---|---|---|
| **광고 ad group id** | Toss 개발자 콘솔 → 광고 | `index.html` 상단 `const TOSS_AD_GROUP_ID = ''` |
| **IAP SKU 4종** (`ait.xxx`) | Toss 콘솔 → 상품 (등록 + ON) | ① 클라: `index.html` `TOSS_SKU_BY_ID = { 'coins.5000':'ait…', 'coins.30000':'ait…', 'gems.small':'ait…', 'gems.big':'ait…' }` ② 서버: `functions/iapVerification.js` `TOSS_SKU_TO_INTERNAL = { 'ait…':'coins.5000', … }` (**역방향**) |
| `TOSS_IAP_API_KEY` | Toss 콘솔 | `firebase functions:secrets:set TOSS_IAP_API_KEY` |
| `TOSS_IAP_BASE_URL` | 고정값 `https://apps-in-toss-api.toss.im` | `firebase functions:secrets:set TOSS_IAP_BASE_URL` |
| `TOSS_MTLS_CERT` | Toss 콘솔 → mTLS 인증서 (client cert `.crt` PEM) | `firebase functions:secrets:set TOSS_MTLS_CERT` |
| `TOSS_MTLS_KEY` | Toss 콘솔 → mTLS 인증서 (key `.key` PEM) | `firebase functions:secrets:set TOSS_MTLS_KEY` |
| ait 토큰 | Toss 콘솔 API 키 | `npx ait token add --api-key <키>` (빌드/배포용) |

> ⚠️ **클라 `TOSS_SKU_BY_ID` 와 서버 `TOSS_SKU_TO_INTERNAL` 은 같은 SKU 를 양쪽에 채우고
> 반드시 같은 커밋에서 함께 배포**한다(한쪽만 채우면 결제됨/미지급 또는 죽은버튼). 두 맵은
> 서로 역방향(클라=내부→sku, 서버=sku→내부). 채우기 전엔 양쪽 fail-closed 라 죽은 결제는 없음.
> **Toss 제출은 실토스앱 E2E(§4) 전까지 활성화 금지.**

### Apple / Google 시크릿 (IAP 검증) — `firebase functions:secrets:set <NAME>`
| 값 | 발급처 |
|---|---|
| `APP_STORE_KEY_ID` / `APP_STORE_ISSUER_ID` / `APP_STORE_PRIVATE_KEY` | ASC → Users and Access → Integrations → **In-App Purchase 키**(.p8 내용 + Key ID + Issuer ID) |
| `GOOGLE_PLAY_SERVICE_ACCOUNT` | GCP 서비스계정 JSON (Play 연결, `androidpublisher` 권한) |

### IAP 상품 등록 (SKU 4종 전부 소비성) — `LAUNCH.md §D`
`coins.5000` / `coins.30000` / `gems.small` / `gems.big` 를 ASC · Play Console 에 정확히 등록.
(Toss 는 위 표대로 `ait.xxx` 자동생성 SKU 를 매핑.)

### AdMob — **출시 빌드에서 완전 OFF**

iOS는 SDK·UMP와 광고 메타데이터를 제외했다. 복원에는 별도 승인과 54dc4b0의 의존성·설정 검토가 필요하다. Android는 SDK를 유지한다. 현재는 웹
`ADS_ENABLED=false`, iOS `nativeAdsEnabled=false`, Android `NATIVE_ADS_ENABLED=false`라
네이티브 SDK 초기화·광고 선로드·요청이 없다. 구버전 웹 캐시가 브리지를 호출해도
즉시 실패 콜백을 보낸다. Android는 라이브러리가 자동으로 합치는
`MobileAdsInitProvider`와 AD_ID/AdServices 권한도 출시 매니페스트에서 제거한다.

나중에 광고를 켜기 전 **testDeviceIds 채우기**(계정 정지 방지, internal-test QA 전 필수):
| 값 | 넣는 곳 |
|---|---|
| iOS 테스트기기 해시 | `Mobile/iOS/Snakeball/SnakeballApp.swift` `testDeviceIdentifiers` 배열 |
| Android 테스트기기 해시 | `Mobile/Android/app/.../MainActivity.kt` `testDeviceIds` 리스트 |
> 해시는 광고를 켠 개발 빌드의 Xcode 콘솔 / logcat 에 SDK 가 출력. internal-test 빌드는
> DEBUG=false 라, **광고 플래그를 켜기 전** 본인 기기를 등록해야 실광고 노출·계정 정지를 막을 수 있다.
> (포트폴리오 공유 퍼블리셔라 1게임 사고 = 전 게임 광고 수익 0). LAUNCH.md §E 참조.
> iOS interstitial 은 아직 테스트 ID(ADS_ENABLED=false 라 무영향 — 켤 때 교체).

### 서명 / 콘솔 나머지 — `LAUNCH.md §F/§G/§H`
Game Center / Play Games 리더보드, iOS 프로비저닝, Android 키스토어.

---

## 3. 🟡 배포 후 광고 켜기 (별도 게이트)

**실기기 부활+더블코인 E2E 통과 후에만** 아래 3개를 함께 true 로 바꾸고
새 네이티브 빌드를 배포한다.

- `index.html`: `ADS_ENABLED`
- `Mobile/iOS/Snakeball/SnakeballApp.swift`: `nativeAdsEnabled`
- `Mobile/Android/.../MainActivity.kt`: `NATIVE_ADS_ENABLED`

- adReward 콜백 별칭(`__bridgeCallbacks('adReward',…)`)은 이미 배선됨. 다만 네이티브
  플래그도 꺼져 있으므로 광고 활성화는 웹 배포만으로 되지 않고 새 앱 빌드가 필요하다.
- 켜기 전 확인: 실기기에서 광고 끝까지 시청 → 부활/더블코인 실지급, dismiss-후-보상 레이스 OK.

---

## 4. 📱 실기기 E2E 절차 (제출 전 필수 — 코드로 검증 불가)

### 공통 (iOS/Android)
1. TestFlight / Play 내부테스트 빌드 설치(실기기).
2. **IAP 결제 손실 테스트**: coins.30000 구매 → 지급 확인. **네트워크 끊고** 구매 → 복구 →
   재접속 시 지급되는지(pending 큐/재전달). Ask-to-Buy(iOS)/미소비(Android) 승인분 지급 확인.
3. **광고**: 부활 + 더블코인 실광고 시청 → 실지급. (testDeviceIds 등록 후 테스트 유닛으로.)
4. **경제 마이그레이션**: 배포 전 잔액 있던 계정으로 첫 접속 → 잔액/스킨 보존 확인.
5. **복구코드**: 발급 → 새 기기/재설치에서 redeem → 경제+리더보드 신원 이전.
6. **데이터 삭제**: 설정 → Delete my data → 서버 doc/계정 삭제 확인.

### Toss · 코드 검증과 제출 전 남은 일

현재 범위는 **로컬 검증 전용**이다. 루트의 예전 SDK 2.x 빌드·배포 명령과 기존 .ait는 사용하지 않는다. Node 24에서 아래 명령으로 분리한 SDK 3.9.0과 Playwright Chromium을 사용한다. Chromium이 없는 환경에서는 toss 폴더에서 설치된 playwright-core 버전에 맞춰 Chromium을 먼저 준비한다.

```sh
npm --prefix toss ci --ignore-scripts --no-audit --no-fund
npm run toss:qa
```

- `toss/balldozer-local-qa.ait`는 임시 이름으로 만든 패키징 검사본이다. 업로드하지 않는다. 모의 호스트에서 스킨 미리보기와 무료 주행을 확인하며, 저장 공간을 분리하고 외부 연동·광고·실결제를 차단한다. 루트의 웹과 네이티브는 이 구성을 사용하지 않는다.
- 개선판 업데이트 후 모바일 출시·등급 결과 및 토스가 인정하는 증빙, 실제 앱 이름·아이콘·개인정보처리방침을 확인한다. 별도 승인 전 등록·업로드·제출하지 않는다.
- 온라인 후보에서는 로컬 QA 전용 차단 코드를 배포하지 않는다. 새 SDK의 호스트 설정과 안전 영역을 유지하고, 사용자가 선택한 연동 시점에만 토스 로그인하도록 기존 자동 로그인과 재시도를 분리한다. 취소 후에도 무료 주행과 재시작이 가능해야 한다.
- 기존 네 상품의 양쪽 SKU 매핑과 실제 콘솔 상품 소속을 확인한다. 승인된 테스트 환경에서 mTLS와 주문 상태·상품·사용자 검증, 지급 직전 종료 후 복구, 취소·반복 콜백 및 중복 지급 방지를 확인한다. 모의 검사만으로 실결제 연동을 통과 처리하지 않는다. 광고는 계속 끈다.
- 실제 토스 앱에서 상단 버튼·하단 인셋, 이탈과 복귀, 스킨별 피버 및 성능을 검증한다.

### (선택) E2E 전 에뮬레이터/유닛 검증 — 권장
Firestore 에뮬레이터로 `verifyWithToss` 케이스표(sku 일치/불일치/누락/REFUNDED/매핑없음),
멱등(동일 txId 2회 → 1회 지급, already_processed), 백필 dry-run 을 돌려두면 실기기 리스크 축소.

---

## 5. 후속 (출시 후)
Android `:consume` void 스윕(RTDN), AdMob SSV, KST 날짜 키 잔여, targetSdk 36,
IAP 가격 현지화(`getProducts` 브릿지), Toss 프로모션 포인트, 문서 드리프트 정리.

<a id="mobile-locales"></a>
## 12월 26일 추가 · 언어와 모바일 검증

현재 진행 원칙은 [인계](../NEXT_HANDOFF.md)와 [모바일 우선 순서](#rc26)를 따른다. 단일 저장소의 일회성 작업이며 공개·심사·운영 변경은 계속 보류한다.

- 기본은 영어, 기기 언어 ko·ja·zh-TW·zh-Hant 계열을 자동 적용한다. 설정에서 선택한 언어는 다음 실행부터 적용한다. 기기 기본으로 되돌릴 수 있다. 설계 리뷰에서 홈 진입 직후 서버 정산이 끝나지 않았을 수 있어 즉시 재로딩을 제외했다. 네이티브 연결 오류와 iOS 확인 버튼은 기기 언어 기준이다. 실제 스토어 가격·코드·닉네임과 게임 수치, 계정·결제 인터페이스는 번역 대상에서 제외했다. 약관과 개인정보 페이지 본문, 콘솔 언어별 상품은 별도 확인한다.
- 기획 검토 langplanreview, 설계 검토 langdesignreview, 구현 localeeconomy·localegame 및 주 세션, 구현 검토 langpost. 모두 동일 계열 기본 Codex로 프로젝트 컨텍스트가 필요한 구현과 독립 검토를 분리했다. 긴 알림을 줄바꿈하고 복구 코드·젬 용어를 통일했다. 스킨과 가격의 영문 리터럴 길이를 가정한 검사기가 번역을 읽지 못해 네 언어 이름과 동일 상품 행의 가격을 검사하도록 갱신했다. 팔레트의 이름 키는 기존 계약 그대로 두고 표시명만 분리했다.
- 언어 검사 277개 호출의 인수 수와 자동 선택·미지원·저장된 값·저장소 차단·다음 실행 적용 확인. Chromium에서 ko 360×740, ja 320×640, zh-Hant-TW 384×784, 영어 폴백 390×844로 시작·상점 3탭·출석·미션·설정·순위 실패·알림·첫 안내·정지·부활 거절·결과·다시 하기를 확인했다. 광고와 서버는 연결하지 않고 부활 조건과 300점 사망을 주입했다. 320px 일본어 시작 버튼과 구매 탭이 두 줄이던 문제를 수정하고 해당 화면을 재확인했다. 출석 배지의 오른쪽 돌출 6px는 기존 디자인이다. 현지 사용자·상용 결제·실서비스·실물 번역 품질 검수는 미확인이다.
- Android 프로젝트의 별도 사본에서 offline assembleDebug, iOS 소스와 보존된 SwiftPM 캐시 사본에서 generic iOS Simulator 무서명 빌드 통과. 모바일 스토어 업로드 파일이나 등급 증빙은 아니다.
- 콘텐츠는 25초 단위 4개 팔레트와 무한 생성이다. 원본과 변경본에서 generatePattern을 같은 난수 입력 0~0.999(0.001 간격), 9개 단위로 호출해 0·5·6·12·22·35·50·70·95·125초를 비교했다. 생성 시각 6·12·22·35초부터 변주 슬롯의 서로 다른 유형은 9·14·17·18개다. 35초 이후 새 유형 수는 늘지 않고 9회마다 스매시 줄 4·수집 3·변주 2의 틀은 고정된다. 선행 스폰이 있어 실제 조우 시각이나 사람의 반복 체감은 이 검사로 알 수 없다. 다음 콘텐츠 결정은 35초 이상 도달자의 같은 선택 반복과 최초 실패 원인을 분리 관찰한 뒤 내린다. [장면별 음향 계획](polish/c1-plan.md)만 남기고 제작은 하지 않았다.
- 최종 로컬 HTML SHA-256 `bc230f3fd35f4b285e6be0532d232c027742b6c30d2918df15a3d45b305a6a8e`. sync:public과 빈 출력 토스 빌드의 입력 파일이 일치한다. docs/private/mobile-safe-26/rc 아래 mobile-web.tar.gz와 balldozer.ait(후자 SHA-256 `8f6ece689acd8059b7f6214bb3ec0ea3a5ef1a24766d2b730445b0d46332ba2d`)를 로컬에서 보존했다. Chromium 384×784에서 외부 통신을 차단하고 토스 dist/web 한국어, public의 iOS 일본어·Android 번체·웹 영어로 각각 자연 패배 26·90·36·11점과 무료 재시작 탭, 두 광고 버튼 미노출, 페이지 오류 0건을 확인했다. 플랫폼 식별자는 모의 값이다.
