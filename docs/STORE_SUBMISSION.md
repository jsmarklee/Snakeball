# 스토어 콘솔 제출 확인

표기명은 **Balldozer / 볼도저**, Toss 설정의 `appName`은 `balldozer`다. 콘솔에 옮길 4개 언어 문구는 [store-listing.md](store-listing.md), 제출 이미지는 [store-screenshots.md](store-screenshots.md)에 있다. 무료 다운로드와 소비성 인앱 상품 4종이 제출안에 있다. 출시 국가, 상품 등록, 서명과 계정 상태는 실제 콘솔에서 확인한다. Toss 제출안은 한국 전용이다. [콘솔 관문](PRELAUNCH-RUNBOOK.md) · [상품과 오너 항목](../LAUNCH.md)

## 연령 등급 설문

이전 초안은 폭력·공포·성적 콘텐츠, 도박·유료 확률형 아이템, 사용자 간 채팅을 없음으로 분류했다. 공개 랭킹에는 사용자가 정한 1–16자 닉네임이 표시되며 서버 금칙어 검사를 거친다. 내장 구매와 랭킹 닉네임을 설문에 반영하고, 제출 빌드의 실제 광고·SDK 설정과 위치정보 항목을 확인한다. 주 체크아웃의 웹에서 광고 플래그는 꺼져 있으며, 개인정보처리방침에는 광고가 제공될 때 비개인화 방식이라고 명시돼 있다. 예전 예상 등급은 App Store 4+와 Play 전체이용가였고, 확정 등급은 콘솔 설문 결과를 기록한다.

## Play 데이터 보안 설문

제출 빌드의 수집·공유 항목을 [개인정보처리방침 소스](../static/privacy.html), [iOS 개인정보 매니페스트](../Mobile/iOS/Snakeball/PrivacyInfo.xcprivacy), 이 Mac의 작업본 `docs/audit/2026-09-04-account-recovery-implementation.md`와 대조한다. 운영 선언은 각 플랫폼 빌드와 실제 SDK 설정을 확인한 뒤 제출한다.

- 수집 항목을 익명 계정 ID, 앱별 복구 식별자, 게임 활동·진행 데이터, 공개 닉네임·점수, 구매 영수증, 보안용 IP 로그로 구분한다. Toss 앱별 사용자 키는 Toss 구매 흐름에서 해당된다. 복구 식별자는 앱별 값으로 설명한다.
- Firebase, 광고가 켜진 빌드의 AdMob, 선택형 네이티브 랭킹과 각 플랫폼 결제 서비스의 수집·공유 분류를 각각 확인한다. 기존 정책은 앱 간 추적을 하지 않는다고 명시한다. 전송 암호화, 계정 연결 여부, 삭제 후 거래 검증 기록의 처리도 제출 답변에 반영한다.
- 게임의 **Settings → Delete My Data** 경로, 외부 삭제 요청 경로 및 실제 삭제 결과는 제출 전에 확인한다. 세부 실기기 검증 목록은 이 Mac의 작업본 `docs/audit/2026-09-04-release-readiness.md`의 `Manual release tests`에 있다. [출시 런북](PRELAUNCH-RUNBOOK.md)
