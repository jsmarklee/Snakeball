# 스토어 콘솔 제출 확인

## 2027-01-01 · Google Play 프로덕션 심사 제출

- 사용자 승인 후 [게시 개요](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/publishing)에서 15건 제출. Changes in review, 2 (1.0.0) Start full rollout 확인. 관리형 게시 꺼짐으로 승인 후 자동 공개 예정. 승인 또는 실제 판매 시작은 미확인.
- Apple 1.0.0 (2)와 인앱 4건은 이전 Waiting for Review 상태에서 변경하지 않음. 새 젬 스킨은 이번 제출·운영 웹에서 제외.

## 2027-01-01 · Google Play 인증 및 기기 테스트 결과

- 12/31 사용자 승인 후 snakeball-game의 Android Publisher API 활성화. 신규 전용 서비스 계정에 Play 볼도저 한 앱의 읽기·앱 품질 조회·재무 조회·주문 및 구독 관리만 확인. 프로젝트 IAM 역할이나 출시 권한을 추가하지 않았다. 키를 로컬 파일로 남기지 않고 Secret Manager에 전달. 서울 verifyAndFulfillPurchase만 00010-mob에서 00011-tuk로 전환. GOOGLE_PLAY_SERVICE_ACCOUNT v2, 다른 7개 바인딩 v1 유지. 원격 소스 일치, 사전 검사 통과, ACTIVE 최신 트래픽 확인. 이 인증은 일반 주문에도 쓰인다.
- 첫 기존 주문은 v1의 임시 문자열 파싱 실패, 전환 직후 두 번째는 Play 검증 401. 모두 원장 미생성·Play 환불 0원 확인. 앱 권한이 정확해 추가 권한 부여 없이 대기. 1/1 같은 v2 자격으로 이전 주문 조회 200 REFUNDED, 무효 주문 조회 200. 권한이 반영된 정확한 시각은 모름.
- 검증 기준은 무료 테스트 카드 표시, 테스트 UID 하나만 일시 허용, SKU별 고유 원장과 지급액·Play 구매/소비/승인 일치, 재실행 후 일치. Claude CLI Opus 5.6 medium 두 독립 세션이 사전 기준과 익명 결과를 검토했다. 로컬 모델명 경고가 있었지만 두 호출 최종 사용 모델 claude-opus-5-6 성공 확인. 기기 조작과 원장 조회는 Codex가 직접 수행. 실제 기기에서 결제·지급 증거가 없으면 다음 상품을 시도하지 않았다.
- Galaxy A16 로컬 debug 2 (229c64aa), 내부 테스트 참여 및 라이선스 테스터, 무료 승인 카드. 서버 초기 120코인·5젬. coins.5000 후 5,120, 재실행 유지, 별도 주문 재구매 10,120, coins.30000 후 40,120. gems.small 후 55젬, gems.big 복구 후 255젬. 거래 5건 모두 별도 주문 ID, Sandbox, 서버 소비 표시 존재. Play purchaseType 0, purchaseState 0, consumptionState 1, acknowledgementState 1 확인. 첫 주문은 즉시 조회 때 원장 0건이었으나 뒤이어 1건 확인. 지연 중 새 주문을 생성하지 않았다.
- 마지막 200젬 건에서 테스트 도구가 앱 복귀를 확인하지 못해 강제 종료 시도 전에 임시 권한부터 회수됐다. 운영 로그 11:29:03 KST 테스트 주문 차단, 4건·55젬 확인. 동일 UID 임시 재허용 후 앱 종료·재실행, 11:29:42 같은 상품 1건 지급. 재구매 없이 복구. 임시 허용 문서 버전 확인 후 제거, 부재 확인, 다시 실행해 홈·서버 동일 잔액 및 최고 184 확인. 기기 잠금 파일 해제. 이 한 건으로 모든 중단 상황의 복구를 보장하지 않는다.
- 11:37:02 KST, 첫 지급 10분 후 5건 모두 유효·소비·승인 유지, 40,120코인·255젬 재확인.
- 비공개 증거 docs/private/play55/deploy.log, play56/check.log와 current.png. 모의 중복 전달 등은 변경 없는 iapVerification.js의 play54/hosting3.log 32개 통과 근거 재사용. 운영 영수증 강제 재전송은 하지 않았다. 테스트 주문은 허용된 계정만 지급. Play 서명 설치판, 일반 유료 구매, 환불 후 회수, 심사자 환경 미확인. 첫 실판매 때 검증 오류·미소비 원장·중복 지급 관찰 필요. 심사 제출·공개 없음.

## 2026-12-31 20시 32분 KST · 운영 웹과 내부 테스트 버전 2

- ad7d206 기준 운영 HTML은 aa1f3a1과 일치. acorn 부재로 첫 배포 전 검사 중단 후 격리 설치. 정적 사전 검사 8종 통과. Firebase Hosting만 배포해 실제 루트와 SHA256 39239862dc0d718a73ee3e784c6d4c206dac54acdaf9c396bbdb910bf27a33f3 일치. 규칙·함수 미변경.
- Play 2 (1.0.0) 내부 트랙에서 Hodgepodge Studio 1명만 선택, Friends 미선택. Available to internal testers 확인. 게시 개요에서 프로덕션 포함 미제출 15건 재확인. Galaxy A16에서 [테스터 초대](https://play.google.com/apps/internaltest/4701702927585456070) 수락, 처음에는 스토어에서 찾지 못했으나 약 10분 뒤 테스트 앱 노출. Play 서명판과 교체하지 않고 기존 229c64aa 로컬판에서 테스트. Play 설치판 실측과 구분.
- coins.5000 취소 시 원장 0건. Google Play가 테스트 카드·항상 승인·청구되지 않음을 표시한 주문으로만 원탭 구매. 임시 UID 1개 조건부 등록. 서버 검증에서 HTTP 500. 앱 검증 미완료, 해당 계정 거래 0건, 코인 120·젬 5. 결제 전용 임시 허용 문서 생성 버전 일치 조건으로 제거 후 부재 확인. 기기 락 해제. 주문 자동 환불 여부 미확인. 나머지 SKU·소비·재지급 방지 실거래 통과 처리 금지.
- 서울 리비전 00010-mob 소스와 로컬 변경 전 파일 대조. 시크릿 8종 모두 v1. GOOGLE_PLAY_SERVICE_ACCOUNT 유일 버전이 JSON 파싱 불가한 임시값, Android Publisher API 미활성. play54audit가 오류 객체의 구매 토큰 노출 위험 지적. iap54pre 기획·설계 검토 후 Android 비예상 오류만 고정 문구와 HTTP 정수 상태로 제한. iap54post 구현 검토, 모의 토큰·상태·기존 예외 및 functions lint 통과. 세 검토 모두 gpt-6.3-astra medium 독립 문맥. 로컬 수정이며 운영 적용 전.
- 다음은 명시 승인 후 게임 전용 서비스 계정과 [Google Play 결제 권한](https://developers.google.com/android-publisher/getting_started) 앱 한정 부여, API 활성화, 인증 설정, 다른 7개 바인딩 불변 확인 후 결제 함수 하나만 반영. 실제 구매 검증도 이 설정을 공유한다. 기존 테스트 주문부터 조회 후 기기 복구·한 번 지급·소비·재실행을 대조하고 임시 권한 회수.

## 2026-12-31 07시 16분 KST · 결과창 로컬 검증

- 광고·상품·서버 규칙 유지. 점수·부족한 공·예상 코인과 다시 하기, 조건부 부활, 홈을 한 화면에 배치. 부활 시 같은 판 유지, 다음 판 또는 홈을 고르면 한 번만 정산. 복귀 가능한 이탈은 대기 유지, 일반 pagehide는 제출 큐 사용. OS 강제 종료나 젬 전송 중 종료의 복구는 미확인.
- 격리 Chromium 영어 320×568, 일본어 360×640, 대만식 중국어 390×844, 한국어 360×780. 한국어는 시작 후 실제 충돌, 나머지는 조건 주입. 모의 세션·잔액·서버에서 12초 경과 및 복귀 후 버튼 좌표 일치, 젬 성공과 실패, 중복 탭, 재시작·홈, 이탈 큐 플래그 통과. 별도 모의 저장소에서 처리 중 추가한 제출이 다음 flush에 한 번 전달됨. 언어 294개 호출, 광고 30개 시나리오, 경제 검사와 변경 도구 문법 통과. 마지막 주석 수정 뒤 APK 재빌드, 서명 검증 및 내장 HTML과 원본 일치.
- 비공개 docs/private/result53/Balldozer-result53.apk (debug 버전 2, SHA256 229c64aabade8e6e79d5a73ec388d952fd979b79add1432bd465b540212755ee). 격리 Android 사본에서만 기본 URL의 메인 문서를 로컬 HTML로 응답. 기존 네이티브와 저장 출처 유지. 운영 Hosting·Play 미변경. USB 대상 미인식. 다음은 Galaxy A16 연결 뒤 기기 잠금 파일 획득, 기존 로컬판 확인 후 삭제 없이 adb install -r, BD53 로그 및 화면 확인. 내부 테스트 그룹 지정과 트랙 게시 구분. Play 결제 코드 4 재검증은 별개.

## 2026-12-30 22시 56분 KST · Google Play 버전 2, 결제 함수 수정 반영

- 사용자 승인으로 verifyAndFulfillPurchase 한 개만 배포했다. 최초 사전 검사에서 firebase-admin 부재로 중단, 잠금 파일 기반 npm ci 후 같은 검사를 통과했다. 운영 리비전 00009-pey → 00010-mob ACTIVE, 트래픽 100%, 비밀 바인딩 8개 버전 동일. 배포된 모듈과 로컬 바이트 일치. 이전에 장애 주입을 포함한 Android 모의 검사에서 7/20이던 구버전이 20/20으로 개선됐다. 실제 결제 증거와 구분한다.
- 버전 1은 Play 사전 검사를 통과했지만 Galaxy A16에서 첫 실행 시 InitializationProvider → WorkDatabase 생성 오류로 종료됐다. 기존 APK DEX와 R8 usage에서 WorkDatabase_Impl 공개 무인자 생성자 제거 확인. 이름과 생성자만 보존하는 규칙 적용. 기존 Studio 서명도 올바른 AAB 생성 후 별도 서명 파일 부재로 실패 표시되던 문제를 수정했다. Studio 주입값을 확인하고 일반 CLI는 서명 설정이 없으면 packageReleaseBundle에서 패키징 전에 중단한다. 격리 음성 검사로 실패와 AAB 미생성 확인.
- Studio 42초 빌드 성공. 같은 업로드 인증서, 버전 코드 2, 1.0.0, 공개 ()V 생성자 확인. AAB SHA-256 3751f61b0c0c64fcddee06f2a6f6f743cf2c9bfa3abc859657380f664698dcb9. 이전 AAB 및 오류 증거는 docs/private/play51에 보존. Play 내부 초안과 프로덕션 대기 목록에서 1을 제외하고 2로 교체했다. 노트 4개 언어 원문 일치. [게시 개요](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/publishing)에서 2 (1.0.0) 포함 변경 15건 미제출. 테스터 배포도 하지 않았다.
- 버전 2 Play 서명 APK의 패키지·서명·공개 생성자 확인 후 Galaxy A16에 1→2 업데이트. 이전 기동 예외는 재발하지 않았으나 Play가 스토어 설치를 요구해 해당 APK에서 게임 진입 미검증. 사용자는 내부 테스트 배포를 보류하고 직접 설치했던 이 앱만 로컬판으로 교체하도록 승인했다. 테스트 트랙 양쪽 그룹 미선택, 배포·보안 변경 없음.
- 23시 Galaxy 로컬 debug 버전 2, 운영 웹과 새 Android 복구 계정 1개 확인. 코인 0·젬 5. 기본판에서 coins.5000 및 gems.small 모두 Google Play에서 상품을 찾지 못했다. [공식 테스트 안내](https://developer.android.com/google/play/billing/test)에 따라 라이선스 테스트 방식만 사용. 계정·서명·패키지와 저장을 유지하고 구매 옵션 전달을 바꾼 격리판을 비교했다. coins.5000 → coins.30000 → gems.big → gems.small 순으로 각각 조회 0, buy 1개와 토큰 일치, launch 0, 최종 callback 4. 증거 docs/private/play51/billing52.log에는 민감정보를 피하고자 순서와 결과 코드만 남겨 상품별 매핑은 기기 조작 기록 기준이다. 동일 오류로 실험 변경 채택 안 함.
- [ITEM_UNAVAILABLE](https://developer.android.com/google/play/billing/errors) 원인 미확정. 4종 활성, 각 한국 가격, 한국 Targeted는 확인했으나 실제 공개 전 상태다. 테스트 결제수단이 뜨지 않아 결제 확인 버튼을 누르지 않았고 서버 거래 0건, 코인 0·젬 5 유지. 계정 허용 문서 생성 없음. 앱의 확인 중 잠금은 거래 없음 대조 후 기본 UI로 해제했다. 진단판을 제거하고 기존 로컬판을 데이터 유지 재설치해 홈과 잔액 확인, 기기 잠금 해제. 실결제·내부 배포·심사 제출 없음. 승인·취소·재구매·강제 종료 후 지급은 Play 실거래 경로 미검증.

## 2026-12-30 22시 40분 KST · Android 1.0.0 (1) 제출 전

- 사용자 지시에 따라 Android 출시 준비와 라이선스 테스트만 진행. [게시 개요](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/publishing)에 프로덕션 버전 1과 노트 4개 언어를 저장했다. 심사·테스터 배포·출시 미실행. 이전 iOS 접수 상태는 건드리지 않았다. 제출 후 승인 시 전체 출시로 설정되어 있으므로 제출 전 결제 결과 확인 필수.
- Play Games SDK 21 자동 시작 provider 제거, ID 설정 시 명시 초기화 유지. 격리 debug·release APK와 AAB 빌드 통과(검증 전용 키). 최소 24·대상 36, BILLING, HTTPS 전용, 광고 ID 권한 및 자동 초기화 없음. 사용자 생성 키로 Studio에서 서명한 Mobile/Android/app/release/app-release.aab만 업로드. SHA-256 26ad2bf6034f7dd60bdb9e91aedf35c677f806846e2f26d66f5cc4df00fb21a4. jarsigner 검증 성공, 자체 서명 체인 경고. Play에서 1 (1.0.0)로 처리. 키·비밀번호는 저장소 외부 백업 필요.
- 기존 사업자 지위와 약관, [IARC 약관](https://web.iarcservices.com/terms) 동의 및 지원 주소 제공, 설문 완료(디지털 상품 있음, 유료 랜덤 상품 없음, 한국 전체이용가·PEGI 3·ESRB Everyone). Apple과 같이 중국 본토·베트남 제외, Rest of World 제외한 명시 지역 175개 Targeted. 실제 판매 가능 지역 수와 다를 수 있다.
- 데이터 보안에 User IDs, Purchase history(선택), App interactions, Other actions, Diagnostics, Device or other IDs 및 전송 암호화, 서비스 제공자 처리, 익명 인증과 전체 [계정 삭제](https://snakeball-game.web.app/privacy.html#delete) 경로 저장. 광고 ID 선언 누락 차단 1건을 미사용으로 해결해 15건 제출 버튼 활성 확인. 자동 검사는 당시 진행 중.
- [일회성 상품](https://play.google.com/console/u/0/developers/6547580467865214861/app/4972603284685851589/one-time-products) 4종 4개 언어, 각각 buy 옵션 Active 174개 지역. coins.5000 USD 0.99 / KRW 1,300, coins.30000 4.99 / 6,500, gems.small 2.99 / 4,000, gems.big 9.99 / 13,000. Play 환산가 기준. 상품 활성화와 결제 성공은 별개다.

- 운영 verifyAndFulfillPurchase 리비전 00009-pey의 영수증 모듈은 0950ddd와 동일. 웹과 운영 함수 **소스**에 모의 Play 응답을 붙인 4종 테스트에서 취소 무지급, 재구매, 커밋 전후 앱 중단 및 재전달 복구 확인. 신규 서버 전용 Android 검사 20건에 구버전을 넣으면 7건 성공, 13건 실패(신규 소비 시각 필드 기대 등 포함). 별도 장애 주입에서 coins.30000 지급 후 첫 소비 실패 → 동일 토큰 재요청 후 잔액 30,037 유지, 서버 소비 시도 1회 및 완료 0회. 실제 앱의 별도 소비 시도는 모의하지 않았다. ecd7b4a가 포함된 로컬 서버 검사 32/32는 이전 동일 소스 근거. 운영 반영과 갤럭시 실결제 없는 테스트는 별도 확인 필요.

## 2026-12-30 22시 13분 KST · Apple 심사 접수 및 승인 후 자동 출시

이전 제출 보류와 방침 초안 상태를 대체한다. 사용자 요청으로 4개 언어 방침 게시, iOS 심사 제출 및 출시 진행. Google Play와 토스는 이번 대상에 포함하지 않았다.

- 운영 Hosting de162fddddc238ff → 7835573eb3f93ffb. 배포 전 11개 파일 및 Firestore 규칙 일치 확인. 검토한 방침 4개만 static과 public에 복사하고 Hosting과 규칙을 함께 배포했다. npm run check 통과(서버 모의 32/32). 규칙은 동일해 업로드 생략, 적용 ID와 본문 불변. 배포 후 11개 URL 모두 200·원본과 동일. 변경은 [영어](https://snakeball-game.web.app/privacy.html), [한국어](https://snakeball-game.web.app/privacy.ko.html), [일본어](https://snakeball-game.web.app/privacy.ja.html), [대만 번체](https://snakeball-game.web.app/privacy.zh-TW.html) 4개뿐이며 각 삭제 앵커와 문의 경로 확인. 로컬 근거 docs/private/publish50. 임시 acorn과 링크, 빈 오류 파일 제거 확인.
- 실제 기존 심사 메모에는 과거 개발 이력 없음. 공동 개발 이력과 메일은 유사성 질문이 있을 때만 검토하도록 보류했다. 인터넷 필요, 블록 비용과 피버 선택, 주행 통계, 닉네임 금칙어 검사를 명확히 했다. 수동에서 승인 후 자동 출시로 변경하고 다시 열어 메모·버전 1.0.0 빌드 2·자동 선택을 확인했다.
- [Apple 접수 상세](https://appstoreconnect.apple.com/apps/6785495008/distribution/reviewsubmissions/details/4e34ed6e-d3d2-43d4-8d0b-0e77e21a567f). 한 번만 제출, 5 Items Submitted 확인. iOS App 1.0.0 (2), 200 Gems, 30,000 Coins, 5,000 Coins, 50 Gems 각 Waiting for Review. 심사 승인·스토어 공개 미확인. 다음은 접수 상세 또는 Apple 메일에서 결과 확인. 반려 시 원문부터 확인하고 필요할 때만 관련 자료로 소명. 기존 매니페스트와 신고 범위 차이는 아래 기록 참조.

## 2026-12-30 22시 · Apple 판매 지역 저장 및 앱 개인정보 게시

아래 판매 지역 0개와 10종 광고 신고 상태를 대체한다. 사용자 승인 범위는 기존 출시 게임과 같은 판매 지역 및 실제 수집에 맞춘 Apple 신고다. 심사 제출·출시·가격 변경 없음.

- [판매 지역](https://appstoreconnect.apple.com/apps/6785495008/distribution/pricing/availability)에서 같은 개발사 출시 게임 3개의 선택 목록을 읽기 전용 비교했다. 세 목록의 173개 이름이 모두 일치했고 중국 본토와 베트남만 제외했다. 기존 게임 두 개에서 아프가니스탄·모로코는 선택됐어도 Cannot Sell App으로 나타났다. 볼도저에서 저장 후 173개 행이 Available on App Release였고 나머지 두 곳은 Not Available이었다. 향후 새 지역 자동 선택은 비교작마다 달라 기존 꺼짐을 유지했다. 실제 승인·판매 보장은 아니다.
- [앱 개인정보](https://appstoreconnect.apple.com/apps/6785495008/distribution/privacy) 변경 게시 후 재조회. 사용자 ID·게임 플레이 콘텐츠·제품 상호 작용·기타 진단은 앱 기능 및 분석, 기기 ID·구매 내역·성능은 앱 기능. 모두 연결됨으로 신고했다. 타사 광고 목적과 광고 데이터·대략적 위치·충돌 데이터 제외, 추적 없음. 성능 항목 저장 도중 연결 표시가 풀려 명시적으로 수정 후 7개 연결 표시를 재확인했다. [심사 초안](https://appstoreconnect.apple.com/apps/6785495008/distribution/reviewsubmissions)은 1.0.0 (2) 및 인앱 4개, 총 5개 제출 가능. 제출 버튼 활성만 확인했다.
- 근거는 [Apple 신고 기준](https://developer.apple.com/app-store/app-privacy-details/), [Firebase 보관 안내](https://firebase.google.com/support/privacy), 배포된 startRun·submitScore의 소스 아카이브 확인, Cloud Run POST 로그의 필드명(remoteIp·userAgent·status·latency), 기본 로그 버킷 30일 설정이다. IP를 위치 추정에 사용한 근거는 없고 인증·보안·호스팅 트래픽 분석과 장애 진단으로 분류했다. 계정 ID와 주행 기록을 서버에 연결한다. getNativeRecoveryCredential이 시간 초과하면 iOS WebView의 getDeviceId를 통해 복구용 IDFV 전송 가능. 현 Android 네이티브 콜백은 빈 값. 자사 추천 활성 후보 0개로 확인했으며 추후 활성화 전 재검토한다. 실제 개인 값이나 거래 내역은 기록하지 않았다.
- 빌드 2의 PrivacyInfo.xcprivacy는 앱 기능 4종만 기재돼 있다. Apple 신고의 7종과 차이가 남으며 서명본은 변경하지 않았다. 다음 네이티브 갱신 전 분석·진단을 대조한다. 운영 방침 4개 언어 보완본은 로컬 docs/private/privacy49에 보관. HTML 구조와 기존 링크 일치 확인. 별도 게시 승인 전 운영 사이트는 유지한다.

## 2026-12-30 21시 · Apple 심사 초안 준비, 미제출

- [심사 초안](https://appstoreconnect.apple.com/apps/6785495008/distribution/reviewsubmissions) 한 건. TestFlight 1.0.0 (2) Ready to Submit 확인 후 버전 저장 및 재조회. 기존 출시작의 심사 담당자 이름 표기까지 맞춰 성·이름·전화·이메일 네 필드 일치 확인. 개인정보 값은 기록하지 않는다. 로그인 불필요, 수동 출시 유지. 문의 URL에 지원 이메일 확인. 미국 앱 가격 $0.00. 기존 콘텐츠 권리 답변 있음, 한국 12+, 172개 지역 13+ 표시.
- [Apple의 첫 상품 연결 안내](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-in-app-purchase/)에 따라 Add for Review로 앱 버전과 200 Gems, 30,000 Coins, 5,000 Coins, 50 Gems를 같은 초안에 저장했다. 기존 4개 언어·각 아이콘·심사 화면 확인. 상품 추가 때마다 동일 초안 항목 수 1→2→3→4→5 확인. 상세 로딩 중 버튼 비활성, 심사 목록에서 다시 연 뒤 Items Ready to Submit (5), 1.0.0 (2), In-App Purchases (4), Submit for Review 활성 확인. 최종 버튼 클릭·심사 전송·출시 없음.
- [판매 설정](https://appstoreconnect.apple.com/apps/6785495008/distribution/pricing)에서 Availability (0 Countries or Regions)와 선택 0을 확인했다. 앱 가격 설정과 별개다. 국가 선택은 별도 결정. 공개·약관·계약·등급 변경 없음.
- [개인정보 표시](https://appstoreconnect.apple.com/apps/6785495008/distribution/privacy)는 4개월 전 게시된 10종에 타사 광고 목적이 남아 있다. 빌드 2에는 AdMob 없음. UID·게임 기록·상품 상호작용 분석은 일괄 삭제 금지. index.html submitScore와 functions/index.js game_sessions에는 플랫폼·앱 버전과 주행 시간·점수·수집·부활·콤보·종료 사유가 계정과 연결된다. 서명본 PrivacyInfo.xcprivacy의 4개 유형은 앱 기능 목적만 표기. 운영 서버의 실제 저장과 추가 진단 수집은 미확인. 자사 홍보 코드가 있으나 games.json에서 현재 유효한 타 iOS 후보 0개. 활성화 전 설치 감지·보상 신청 기록도 재검토. 소유자 확인 후 정책·신고와 차기 매니페스트를 일치시킬 것. 이번에 정책·신고를 게시하지 않았다.
- 정책 보완안은 실제 분석용 저장 확인을 전제로 한다. 네 언어 모두 기존 게임 데이터 항목 뒤에 추가하는 초안이며 승인 전 미적용이다.
  - 한국어 — 게임 난이도와 플레이 흐름을 분석하기 위해 익명 계정 ID에 플랫폼, 앱 버전, 플레이 시간, 점수, 최대 보유 공 수, 수집한 코인, 파괴한 블록, 부활, 콤보, 종료 사유를 연결해 저장합니다.
  - English — To analyze game difficulty and how runs unfold, we link your platform, app version, run duration, score, peak ball count, coins collected, blocks broken, revives, combos and how each run ended to your anonymous account ID.
  - 日本語 — 難易度やプレイの流れを分析するため、プラットフォーム、アプリのバージョン、プレイ時間、スコア、ボールの最大所持数、獲得したコイン、壊したブロック、復活、コンボ、終了理由を匿名アカウントIDに紐づけて保存します。
  - 繁體中文 — 為了分析遊戲難度和每局的遊玩過程，我們會將平台、應用程式版本、遊玩時間、分數、持有球數的最高紀錄、收集的金幣、擊破的方塊、復活、連擊及結束原因與匿名帳號 ID 連結並儲存。

## 2026-12-30 19시 54분 · 스킨 개선 뒤 운영판과 Apple 업로드

이 기록은 아래의 운영판 불일치, 상품 이미지 미등록, 업로드 보류를 대체한다. 근거는 로컬 docs/private/finish46.

- 운영 Hosting 97b16def4f2bb22e → de162fddddc238ff. 규칙 본문·ID와 함수 유지. 11개 URL 모두 200·바이트 일치. /?v=1 SHA-256 3274d8fc440848e3d2363a3825fccd33fcd2932db1bbf04ac9eaadac273f4cc2. 차선 표시 제거 포함. Android 소비 수정은 이번 함수 배포 대상에서 제외.
- 사용자 샌드박스 4종 지급 및 5천 재구매 중 종료 후 1만 잔액 확인. 취소·실거래 미실시. iPhone 15 개발판 2026123001에서 촬영한 4종 상점 화면을 폭 한 픽셀 패딩해 1179×2556으로 사용했다. [상품 4종](https://appstoreconnect.apple.com/apps/6785495008/distribution/iaps)에 각각 심사용 화면과 1024 정사각형 새 아이콘 등록. gems.small은 첫 재진입에서 누락돼 재첨부했다. 처리 오류 표시 후 전체 재로드에서 다른 세 상품과 마찬가지로 1024 아이콘과 1179 심사 원본 모두 확인했다. 가격·노출·프로모션 설정 그대로. 목록은 Prepare for Submission.
- 기존 3f58380 이후 네이티브 코드 차이 없음. TestFlight 빌드와 테스트 그룹 없음, 수동 출시 확인 후 RC42 Balldozer-store.xcarchive를 Apple Distribution 수동 서명으로 전송. 1.0.0 (2) 자동 번호 변경 끔. 19:54:49 Xcode Upload succeeded, 처리 시작. 19:59 TestFlight No Builds, 버전 초안 빌드 선택 미표시. 기기 결제 테스트판은 올리지 않았다. 미노출 시 중복 전송하지 말고 처리 결과와 Apple 안내를 확인한다.
- 심사 제출·출시 금지. 이전 공개 개인정보 표기의 광고 등 10개 항목과 실제 수집, 앱 175개 지역 Not Available과 가격·계약·권리·등급을 소유자가 확인해야 한다. 중국 본토 유통 선택 시 콘솔의 별도 신고 안내 확인. Apple 초안 저장과 첫 인앱 4종 연결은 별개다.

## 2026-12-30 19시 · 운영 웹 반영과 샌드박스 설치

이 기록이 아래 RC42의 운영 웹 불일치와 설치 보류를 대체한다. `docs/private/live43`에 근거 보존.

- Hosting 39f94be90feb7ff9 → 97b16def4f2bb22e. 배포 전 11개 파일을 RC42와 대조하고 Hosting과 Firestore 규칙을 함께 배포했다. 기존 규칙과 내용 및 규칙 ID 동일. 배포 검사 통과. 운영 /?v=1 및 4개 언어 약관·방침 등 11개 응답 모두 200과 바이트 일치. 이상 시 이전 Hosting 버전이 복구 지점이다.
- 함수 17종 활성. 구매 함수는 9월 5일 버전 그대로이며 별도 배포하지 않았다. 로컬의 이후 Android 소비 재처리와 동시 응답 수정은 운영 반영 근거가 없다. 실기기 결제 오류가 있으면 해당 거래 검증 로그를 먼저 확인한다.
- iPhone 15 기존 개발판 2026122502를 삭제 없이 2026123001 **볼도저 결제**로 업데이트하고 이름·서명·설치 버전 확인. 오프라인 볼도저 테스트 6 유지. 정식 배포용과 다른 개발 전용 복사본이다. 전용 WebKit 저장소·키체인, IDFV 대체 및 Game Center 비활성, 4개 SKU와 Sandbox·전용 거래 토큰이 일치한 거래만 웹으로 전달한다. 기존 데이터가 보이지 않는 것이 정상이다. 원래 계정 복구 코드를 입력하지 않는다. 서버는 운영 환경이므로 테스트 게임 계정에 실제 재화 기록이 남을 수 있다.
- [등록된 한국 테스터](https://appstoreconnect.apple.com/access/users/sandbox)를 사용한다. [Apple 개발 서명 안내](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox)에 따라 설정 → 개발자에서 Sandbox Apple 계정으로 로그인한다. 항목이 없으면 상점 → 코인 구매에서 한 번 시도하고 취소 후 확인한다. 일반 계정 로그아웃 불필요. 테스트 환경이 확인되지 않으면 승인하지 않는다. 취소 후 5천 코인 한 번부터 잔액 확인. 오류 또는 확인 중이면 재구매하지 않는다. 일반판 복귀 전에 미완료 거래가 없는지 확인한다.
- 사용자 직접 로그인·구매 확인 전이다. 구매 화면 확보 후 상품 심사 이미지 등록, RC42 판매 지역·가격·개인정보 신고·권리 확인이 남았다. 스토어 빌드 업로드·심사 제출·공개 보류.
## 2026-12-30 18시 · iOS 로컬 후보 1.0.0 (2) — 제출 보류

- 3f58380 기준. 로컬 전용 `docs/private/rc42/` 아래에 개발용 Balldozer-dev.xcarchive, 배포용 Balldozer-store.xcarchive, AppStore/Snakeball.ipa (SHA-256 e10bfe9234c1d35bfd1d1a513b5ee416bf50a3ab3e8b66322b4574eb892cc009), web.zip과 검사 기록을 보관했다. 기존 정식용 1과 구별하려고 로컬 빌드 번호만 2로 지정했다. 프로젝트 기본값 1과 기기 체험판 6·7은 별개다. 업로드 직전 번호 중복과 자동 배포 설정 재확인.
- Apple 콘솔 읽기 확인. 1.0.0 수동 출시, 빌드 미연결. **앱 자체 175개 지역 모두 Not Available.** 소비 상품 4개는 모두 Prepare for Submission, 4개 언어, 전체 지역 선택 및 현행 가격표가 있으나 금액은 미대조. 상품별 Review Information 스크린샷은 비어 있다. 선택형 상품 이미지와 구분한다. 현재 개인정보 신고에는 제3자 광고 목적이 남아 있다. 광고 비활성판의 실제 데이터 처리와 대조해 소유자 확인 후 정정 필요.
- 운영 웹을 읽은 결과 /?v=1 해시 81008013…와 로컬 0b269c77… 불일치. 영어 약관·방침도 다르고 한국어·일본어·번체 6개 URL은 404다(web.log). 앱은 개발용 Release도 운영 URL을 연다. 운영 함수·규칙 버전은 미확인. **빌드만 올려도 최신 게임이 되지 않는다.**
- npm run check 통과(서버 모의 32/32 포함). functions lint는 firebase-admin 누락으로 중단 후 잠금 파일 기준 오프라인 설치본을 연결해 통과. WebKit에서 로컬 iOS 브리지 모의로 상점 → 코인 구매를 열어 4개 언어 × 4개 상품의 버튼과 위치 확인. drafts/iphone-layout은 비교용으로만 사용한다. 실제 StoreKit에 연결한 최신 아이폰에서 상품·수량이 보이는 심사용 화면을 다시 찍는다.

### 실기기 구매 확인 순서

1. 운영 변경 승인 전에는 운영 원장에 쓰지 않는다. [Apple 샌드박스 안내](https://developer.apple.com/help/app-store-connect/test-in-app-purchases/overview-of-testing-in-sandbox/)에 따라 TestFlight 업로드 없이도 개발 서명 정식 ID 앱과 Sandbox Apple Account로 확인 가능하다. 오프라인 체험판은 제외. Apple 샌드박스라도 현 서버 소스는 iOS 검증 성공 시 일반 계정에도 지급한다. 격리된 게임 계정과 승인된 테스트 환경, 최신 웹·서버, 결제창의 테스트 환경을 먼저 확인한다. 일반 계정 또는 실과금 의심 시 즉시 중단한다.
2. 직접 확인 권장량은 코인만 5회, 젬 포함 9회다. 구매 전 잔액을 기록하고 결제창 취소 1회 후 잔액 불변 및 무료 플레이 확인. 5천과 3만 코인을 각각 두 번 승인해 합계 +70,000, 젬 50과 200도 각각 두 번 승인해 +500 확인. 통화·금액과 상품 일치, 각 승인 직후와 재실행 후 같은 잔액 확인. 사이에 보상을 받거나 소비하지 않는다.
3. 별도 기술 검증은 상품마다 지급 전 통신 중단과 지급 후 완료 통지 전 응답 유실을 구분한다. 재실행 시 미완료 거래 재전달 → 같은 거래 지급 1회, 완료 요청과 대기 해제, 새 거래 구매 가능 확인. matrix.cjs와 matrix.log에서 양 플랫폼 각 4종에 취소·서로 다른 거래 두 건·두 중단·재전달을 웹 처리기와 서버 모의로 검증했다. 기존 sign31/sk 검사는 로컬 StoreKit 근거다. 실제 샌드박스·서버 지급·강제 종료 복구·네이티브 거래 완료는 별도 미확인.
4. 음악과 첫 실습 확인, 판매 지역·가격·권리·계약·개인정보 확정, 승인 후 운영 반영과 일치 검사, 실기기 검증, 별도 업로드 승인 후 내부 빌드 재확인과 첫 상품 4종 연결 순이다. 오지급·미지급·중복·무료 진행 불가·정책 링크 오류가 하나라도 남으면 중단한다. 심사 제출과 실제 공개는 각각 별도 승인. iOS부터 Android까지 모바일 선출시 후 인정 등급 증빙을 확인하고 토스로 진행한다.

## 2026-12-30 17시 · 스토어 현지화 반영 후

사용자 지시로 빌드 업로드는 음악 확인 및 별도 지시까지 보류한다. Apple과 Google 모두 영어·한국어·일본어·대만 번체 4종 설명을 업데이트했다. 호지포지 프로필에서 원문과 비교해 실패 이유 및 인터넷 요구 사항을 수정했다. Apple 심사 메모도 수정했다. Apple 1.0.0은 Prepare for Submission, 수동 출시 유지. 기등록 스크린샷은 보관함에 두고 중형·대형 각 언어 5장씩 40장을 교체했다. Google은 Save as draft로 휴대전화 각 언어 5장씩 20장을 교체했다. 두 콘솔 모두 설명과 언어별 파일 순서를 다시 확인했다. 이전 로그인·이미지 교체 보류는 해소됐다. 아래 기록은 당시 기준이다.

iPhone 15 오프라인 테스트 빌드 2 설치 및 menu-d9bd3aa 응답 확인. 로컬 4개 언어 호출 300개와 이미지 60개 규격·CRC 확인. 기기 청취와 StoreKit 실거래는 확인하지 않았다. 빌드 업로드·운영 변경·심사 제출·공개 없음.

## 2026-12-30 · iOS 우선 준비, 제출 보류

- 사용자가 앞서 보고한 결제 오류 수정을 지시해 보호된 검증 모듈의 지급 후 소비 복구와 동시 응답만 수정했다. 정책·재화·검증 권한·가격은 그대로다. Android 소비가 실패해도 원장에 지급 결과를 남기며 같은 소유자·등록 상품·토큰 재전달에서만 [Google 구매 상태](https://developers.google.com/android-publisher/api-ref/rest/v3/purchases.products)를 다시 확인한다. 미소비면 재시도, 이미 소비됐으면 완료 표시만 저장한다. 재전달이 없을 때 자동 복구나 환불 회수는 없다. 동시에 재전달하면 소비 요청이 겹칠 수 있다. 한 번만 보장하는 것은 지급이다.
- 로컬 서버 모의 32/32 통과. 기존 22/23 진단은 트랜잭션 결과·완료 필드·소비 상태를 지원하지 않아 원본을 보존하고 별도 `node tools/check-iap-recovery.cjs`로 확장했다. 웹 구매 모의와 서버 연계 8건에서 잔액 한 번, 재시작 전후 종료 요청 확인. Android 4종 모두 소비 2회 시도 중 1회 성공. 연계 도구의 iOS에 Android 전용 표시를 요구한 오류를 고쳐 재검증했다. 실스토어와 운영 DB는 사용하지 않았다. 실제 iOS 샌드박스 검증은 이전 StoreKitTest와 별개다.
- [배포본](private/sign31/AppStore/Snakeball.ipa) 1.0.0(1), SDK 27.3, iPhone. 이전 해시·서명·번들 유지. 웹은 Release 주소에서 실시간으로 읽는다. 12월 30일 조회한 운영 웹 SHA-256은 810080131661…로 로컬 d9bd3aa75ad1…와 다르고 공개 방침은 9월 4일 광고 안내가 남았다. 광고 꺼짐인 로컬 웹·방침·서버는 운영 반영하지 않았다. 매니페스트는 사용자 ID, 기기 ID, 게임 플레이 콘텐츠, 구매 내역을 기능용·연결됨·추적 없음으로 선언한다. 기존 광고 목적 신고와 실제 서비스 파트너 처리 내역을 대조해 소유자 확인 후 수정한다.
- [등록 문구 후보](store-listing.md)와 [화면 후보](store-screenshots.md), 아래 심사 메모는 새 결과 화면에 맞춘 로컬 초안이다. 문구 39필드와 약관·방침 8페이지 검사 통과. 브라우저 두 곳 모두 재인증 필요. 로그인 후 기존 자동 배포 설정·빌드 중복 확인 → [비공개 빌드 업로드](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/) 및 처리 확인 → 상품 4개 심사 화면·설명·빌드 연결 → 내부 테스트에서 실제 지급·취소·복구·재구매 검증. 상품 심사 이미지는 스킨 화면으로 대체하지 않는다. 심사 제출 및 출시는 별도 보류한다.
- 직접 결정할 내용은 Apple 로그인, 판매 지역과 가격, 공동 자료 권리와 사업자·공시 확인, 필요한 경우 계약·정산 입력, 운영 반영 승인이다. 스토어 입력과 검증은 인증 후 계속할 작업이다. 12월 29일 콘솔 상태는 재조회 전까지 과거 근거로만 사용한다.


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


표기명은 **Balldozer / 볼도저**, Toss 설정의 `appName`은 `balldozer`다. 콘솔에 저장한 문구를 최신 내용으로 수정한 4개 언어 초안은 [store-listing.md](store-listing.md), 제출 이미지와 교체 후보는 [store-screenshots.md](store-screenshots.md)에 있다. 무료 다운로드와 소비성 인앱 상품 4종이 제출안에 있다. 출시 국가, 상품 등록, 서명과 계정 상태는 실제 콘솔에서 확인한다. Toss 제출안은 한국 전용이다. [콘솔 관문](PRELAUNCH-RUNBOOK.md) · [상품과 오너 항목](../LAUNCH.md)

## 12월 29일 · 계정 소유자가 처리할 일

1. **계정과 서명.** [App Store Connect](https://appstoreconnect.apple.com/)의 계약·세금·은행 정보와 서명 팀과 빌드 번호를 확인한다. 이 Mac의 Apple 배포 서명은 해결됐다. [Play Console](https://play.google.com/console/)에서 프로덕션 접근 가능 여부와 기존 업로드 키 유무를 확인한다. 현재 로컬 Android 업로드 서명 설정이 없다. 기존 키가 있다면 교체하지 않는다. 인증 정보는 공식 화면 또는 로컬 보안 저장소에만 입력한다.
2. **판매와 권리.** 판매 국가·등급 설문·상품 가격·지원 메일 수신 및 삭제 요청 처리 가능 여부를 확정한다. 함께 만든 자료의 현 버전 사용·출시 권한, 아래 개인정보 고지와 실제 운영 주체·보존 기간을 확인한다. 오래된 자료는 필요할 때만 개인 정보를 가린 사본을 쓴다. 원본·개인 이메일 링크·기기 식별자를 심사 메모에 넣지 않는다.
3. **검증 접근과 승인.** Apple 샌드박스와 Play 라이선스 테스트 계정 접근, Android 테스트용 UID 승인과 테스트 기기 사용 범위를 정한다. 테스트 업로드, Hosting 및 규칙 운영 반영, 심사 제출, 공개는 해당 시점별로 승인한다. 12월 30일 사용자가 iPhone 테스트 앱 설치를 요청해 해당 설치에 한해 이전 보류를 해제했다. 실제 결제는 필요 없다.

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
> Swipe left or right to change one of five lanes, up to jump, and down to land early. Your ball count must exceed the number on a cube. A cheap lane preserves your tail. A more costly break can fill the Fever meter faster. Green, yellow and orange breaks add 1, 2 and 5 segments respectively. At 12, Fever lets you clear rows and recover balls. Plan the landing before it ends. If a revive is offered, you can decline it. On the results screen, a failed numbered cube shows the balls required and the balls you had. Tap PLAY AGAIN to retry for free.
>
> SHOP → Get Coins contains four consumables. Purchases are verified on the server. Unfinished purchases are rechecked. To transfer an account, open SETTINGS → Recovery Code on the original device and enter that code under SETTINGS → Restore from Code on the new device. SETTINGS → Delete My Data starts permanent deletion. Advertising is disabled in this version.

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
