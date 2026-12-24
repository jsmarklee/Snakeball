# Snakeball 문서

**Balldozer / 볼도저**는 5차선 3D 무한 러너다. 공을 모으고, 보유 공 수가 표시 숫자보다 큰 블록을 깨고, 벽과 철제 장애물을 피한다. 주 체크아웃의 [웹 게임](../index.html)에는 첫 주행 안내, 점프·급강하, 피버·콤보, 결과·재시작, 상점·랭킹·일일 보상 화면이 있다. 웹 게임을 iOS·Android·Toss 래퍼가 사용한다.

## 실행과 조작

저장소 루트에서 `python3 -m http.server 8799 --bind 127.0.0.1`을 실행하고 [로컬 웹 게임](http://127.0.0.1:8799/index.html)에서 **TAP TO PLAY**를 누른다. 일반 웹 실행은 CDN과 게임의 서버 설정을 사용한다. Toss 샌드박스는 의존성 설치 후 `npm run dev`를 사용한다. [프로젝트 실행 설정](../CLAUDE.md#build--deploy)

- 주 체크아웃의 터치·마우스 입력은 이동 거리만큼 차선을 지정하는 좌우 드래그다. 빠른 위 플릭은 점프하고, 공중에서 빠른 아래 플릭은 급강하한다.
- 키보드는 ←/→ 또는 A/D로 이동, ↑/W/Space로 점프, 공중에서 ↓/S로 급강하, Esc/P로 일시 정지한다.

## 다음 시작점

**출시 완성도 반복 개선(2026-12-23~24)은 사이클 1에서 멈췄다.** 마지막 채점 92.0(95 초과 필요, 미달). Mark 지시로 그 상태 그대로 main 에 병합했고 배포하지 않았다. 표시 결함 두 건이 남아 있다. [상태와 재개 순서](polish/README.md#현재-상태-2026-12-24-여기서-멈춤)

**물리 iPhone의 세로 Safari에서 약 6분간 블라인드 A/B.** 같은 기기에서 판마다 새 주소로 **TAP TO PLAY**를 연다. 처음 30초는 설명 없이 본다. 이후 한 차선씩 손을 떼며 옮길 때 누락과 오입력을 기록하고, 두 번 방향 전환 뒤 점프할 때 머리·공 수·다음 차선이 읽히는지 본다. 반복 누락은 조향 판정 각도·시간창을, B에서만 반복되는 판독 저하는 꼬리 간격·대비를 재검토할 조건이다. [이 Mac의 시험판 실행·초기화·질문 순서](/Users/mark/.codex/worktrees/snakeball-tail-evidence-20261209/Snakeball/docs/PLAYTEST-NEXT.md)

| 판 | 현재 상태 |
| --- | --- |
| 주 체크아웃 | 문서 정리 시작 시 로컬 `main`은 `c98f6f8`에 기존 미커밋 변경이 있는 상태였다. 당시 로컬의 `origin/main` 참조는 `da6fe10`이었다. 위 실행법은 현재 작업본 체험용이다. |
| A `73837f2` | 한 스와이프 한 차선 조향. 개선 라운드 채택, 독립 98/100. [PR #23](https://github.com/jsmarklee/Snakeball/pull/23) 병합·배포 결정 대기. |
| B `3505200` | A 조향에 꼬리 v2를 추가한 별도 후보. 승인된 G 판정 보정 기준 독립 100/100, 성능 H 5/5. 실제 사람·기기 관찰과 제품 반영 결정이 남아 있다. [이 Mac의 독립 판정과 원자료](/Users/mark/.codex/worktrees/snakeball-tail-evidence-20261209/Snakeball/docs/evidence/tail-20261209/controlled-h-final-score.md) |

## 문서 찾기

| 목적 | 문서 |
| --- | --- |
| 플레이 실험 이력과 현재 우선순위 | [정량 플레이 기록](../POLISH_LOG.md). 이 Mac의 주 체크아웃 작업본 `docs/FUN-AB-NEXT.md`에 이후 실험이 있다. [상위 Game 폴더의 12월 10일 이후 개선 우선순위와 플레이 원칙](../../Playtesting/HANDOFF-2026-12-08.md#2026-12-10-이후-게임-개선-우선순위) |
| 코드 구조·런타임과 네이티브 진입점 | [프로젝트 지침](../CLAUDE.md) · [iOS](../Mobile/iOS/README.md) · [Android](../Mobile/Android/README.md) · [경제 마이그레이션 계약](economy-migration-design.md) |
| 출시 준비와 미확인 관문 | [출시 런북](PRELAUNCH-RUNBOOK.md) · [오너 콘솔 확인 목록](../LAUNCH.md) · [과거 점검](../LAUNCH-AUDIT.md). 이 Mac의 작업본 근거는 `docs/audit/2026-09-04-release-readiness.md`에 있다. Toss 광고 [PR #24](https://github.com/jsmarklee/Snakeball/pull/24) 처리도 오너 결정 대기. |
| 제출 문구·설문·이미지 | [4개 언어 문구](store-listing.md) · [콘솔 제출 확인](STORE_SUBMISSION.md) · [스크린샷 원본과 생성법](store-screenshots.md) · [공유 마케팅 진입점](../MARKETING.md) |
| 출시 후 검토할 제안 | [초기 개선 전략과 검토 정정](ADDICTIVE_GAMEPLAY_IMPROVEMENT_PLAN.md) · 플레이 우선순위는 위 실험 인계와 실제 체험에서 정한다. |
