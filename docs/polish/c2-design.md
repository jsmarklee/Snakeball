# 사이클 2 기술 설계: "야간 철거반" 화면과 세계

기획: `c2-plan.md`(9절 최우선). 기준 A = `index.html` HEAD `9b5eac9`이고, 줄 번호도 모두 이 커밋 기준이다. 상태: 독립 설계 리뷰 '수정 후 PASS'. **마지막 절 「설계 리뷰 확정 수정문」이 앞의 모든 절보다 우선한다.**
**코드와 화면을 읽고 계산한 설계다. 실행해서 잰 값은 없다.** "추정"으로 적은 값은 12절 절차로 확인한다.

## 1. 접근 개요

규칙 코드는 그대로 두고 세 곳만 바꾼다: CSS와 정적 HTML, 게임 모듈의 표시 함수, SB의 정해진 문자열.

핵심 결정 네 가지:

1. **카메라는 그리는 순간에만 바꾼다.** 게임 카메라 `camera`는 모든 틱에서 A와 같은 값으로 계산한다. 메뉴 구도와 출발 전환은 `renderView()`가 렌더 직전에 덮고 직후에 되돌린다. 규칙과 난수가 카메라 위치에 영향받을 길이 없다(`showWorldPopup`은 투영이 유효할 때만 난수를 쓴다).
2. **메뉴 장면은 판과 다른 물체다.** `menuGroup` 하나를 켜고 끈다. 판의 풀, 주 공, 꼬리를 빌리지 않는다. 재질만 공유해 스킨이 저절로 맞는다.
3. **공의 "맞닿은 자리 음영"은 재질 셰이더 한 줄로 낸다.** 공은 구르므로 텍스처에 음영을 그리면 같이 돈다. 카메라를 향한 정도로 가장자리를 어둡게 하면 겹친 공마다 윤곽이 생긴다. 위치, 크기, 개수는 A와 같다.
4. **배경은 한 번 만든 정점 버퍼를 셰이더에서 휜다.** 네 장소를 버퍼 하나에 담고 그릴 범위만 바꾼다. 판 도중 생성, 업로드, 셰이더 추가가 없다.

| 버린 대안 | 이유 |
|---|---|
| 메뉴에서 실제 풀에 칸을 놓기 | 풀 상태가 첫 줄에 섞인다. V6 위반 위험 |
| 별도 메뉴 카메라 객체로 교체 | `project(camera)` 호출자가 어느 카메라인지 알아야 한다 |
| 꼬리 공 크기를 번갈아 바꿔 구슬처럼 보이기 | 작은 공이 큰 공 안에 숨어 보이는 간격이 바뀐다. 9.1-1 위반 |
| `InstancedMesh` 배경 | 재질 변형이 늘고, 장소마다 도형이 달라 얻는 것이 적다 |
| 배경을 CPU에서 매 프레임 변형 | 정점 수천 개를 매 프레임 올린다 |
| 스킨 견본을 WebGL로 렌더 | 부팅 때 그리기 14회와 동기 읽기가 든다. 2D 계산이면 충분하다 |

새 모듈과 삭제 테스트:

| 모듈 | 인터페이스 | 없애면 |
|---|---|---|
| 그리기 구도 | `renderView()` | 저장·덮기·복원이 메뉴와 출발 두 곳에 복제된다 |
| 메뉴 장면 | `enterMenu()`, `leaveMenu()`, `updateMenu(dt)` | 물체 정리 순서를 부팅, 집, 시작이 각각 알아야 한다 |
| 배경 | `showPlaces(from, to)`, `placeScenery()` | 주기, 휨, 겹쳐 바꾸기를 `applyPalette`와 도로 코드가 알아야 한다 |
| 도형 합치기 | `mergeGeos(list)` | 차선, 경계, 문, 메가볼, 배경 다섯 곳에 복제된다 |

의존 방향: 규칙 → 표시 상태 → 위 모듈 → three.js. 역방향 호출은 없다.

## 2. 변경 대상

| 파일 | 구분 | 역할 |
|---|---|---|
| `index.html` | 수정 | 아래 단계표 |
| `tools/font/build.py` | 신규 | 글꼴 추리기, 이름 바꾸기, 용량 출력(개발 때만) |
| `tools/font/dozer-display.woff2`, `tools/font/OFL.txt` | 신규 | 넣은 글꼴의 원본과 라이선스 |
| `static/OFL.txt` | 신규 | 배포본에 함께 나가는 라이선스 |
| `tools/play/lib.mjs` | 수정 | `mutate`, `three`, `ready` 옵션 |
| `tools/play/sim.mjs` | 수정 | `REDUCED=1` 환경변수 |
| `tools/play/check-screens.mjs` | 신규 | 사이클 2 검사 |
| `tools/play/shots.mjs` | 신규 | 전체 화면·상태 결정적 캡처 |
| `tools/play/check-loop.mjs` | 수정 | HUD 글꼴 변경에 맞춘 상자 계산, 프레임 시간 상한 인자 |
| `docs/polish/README.md` | 수정 | 결과와 명령 |
| `public/` | 생성물 | `npm run sync:public` |

`functions/`, `firestore.rules`, `Mobile/`은 0줄이다.

### 2.1 단계별 함수 목록

각 단계는 커밋 하나다. 되돌릴 때는 **뒤 단계부터** `git revert`한다.

**① 글꼴·토큰·메뉴·결과·HUD**

| 대상(현재 줄) | 변경 |
|---|---|
| CSS 14~63, 73~91, 95~109, 115~121 | 토큰으로 다시 쓴다. `pulse`, `tutPulse`, `#sound-toggle`, `#main-menu h1` 그라데이션, `#result-screen h2`는 삭제 |
| CSS 129~198, 202~207, 214~215, 252~262, 304~324, 426~435, 457~463, 545~554 | 같은 방식. `.rx-*`는 삭제하고 `.rz-*`로 대체 |
| HTML 566~586, 609, 622~634 | 6절 구조 |
| HTML 709 뒤 | SVG 기호 묶음 `<svg id="icons">` |
| 안내 스크립트 2799~2812 | `bootFail()`과 `DOMContentLoaded` 확인 |
| SB 837~839, 846~847, 1456, 1461, 1495~1497, 1583 | 7절 |
| `updateBallCountSprite` 3286 | 색 `#F2EDE0`, 글꼴 `NUM_FACE` |
| `setLabel` 3774, `updateCubeText` 4136 | `Arial` → `NUM_FACE`(철큐브 `✕`는 그대로) |
| `setChaseHUD` 호출 3870, 3873 | `'TO BEST ' + d + ' m'`, `'BEST +' + gain + ' m'` |
| `resetF2RunState` 3890 | `deathInfo = null` |
| `checkCollisions` 4793, 4836, 4953, 4962 | 기존 `deathReason` 바로 뒤에 `deathInfo` 대입 |
| `updateBestScoreDisplay` 5822, `showFirstRunHint` 5838 | 6.1, 6.2 문구 |
| `startGame` 5858, `goHome` 5885 | `leaveMenu()`, `enterMenu()` 호출 |
| `finalizeGameOver` 6004 | 6037줄 삭제, `DOUBLE` 라벨만 교체 |
| `__reconcileRunCoins` 5989 | `DOUBLE` 라벨만 교체 |
| `renderResultExtra` 6102 | 전체 교체(6.3) |
| `comboTier` 6405 | 두 단계: 10 미만 `#F2EDE0`, 이상 `#FFC61A`. `glow: 'none'` |
| `update` 6970~6980, 7070 | 무지개 블록을 `cycleRainbow()`로 옮김. `renderer.render` → `renderView()` |
| 신규(`startShaderWarm` 앞) | `mergeGeos`, 메뉴 장면, `renderView`, 부팅 마무리 |

**② 공·꼬리·코인·도로**

| 대상 | 변경 |
|---|---|
| `ROAD_BASE_HEX`, `ROAD_RUNG_HEX` 3133, `makeRoadTexture` 3136, `roadMaterial` 3153 | 5.4 |
| `borderMaterial` 3161, 도로 띠 3344~3361 | 띠 6개 → 합친 2개, 반사판 텍스처 |
| `PALETTES[*].border` 3067~3070 | 넷 다 `0xe9e4d4` |
| `megaItemGeometry` 3192, `coinGeometry` 3501, `coinMaterial` 3503 | 5.3 |
| `makeCubeTex('plain')` 3373 | 64px, 얕은 모서리 음영 |
| `setFeverLook` 3703 | 경계 밝기 2.0 |
| `updateBallItemText` 4215 | `+N`, 1개도 표시 |
| `applyRoadCurve` 6213 | 경계 텍스처 오프셋 한 줄 |
| `updateCoins` 6327 | `rotation.z` → `rotation.y` |
| `getSkinTexture` 6605, `applyActiveSkin` 6681 | 5.1, 5.2 |
| `update` 6960 | `baseEi` → `ballEi` |
| `#sparkle-layer` CSS 525~542 | 평소 `display:none`, `.disco`만 `block` |

**③ 스테이지 배경**

| 대상 | 변경 |
|---|---|
| `PALETTES` top·horizon·accent, `skyMesh` 셰이더 3076 | 5.5 |
| `stageArch` 3751~3791 | 합친 문 1개 + 표지판 1개 |
| `applyRoadCurve` 끝, `setStageInstant` 6571, `advanceStage` 6579 | `placeScenery()`, `showPlaces()` |
| 신규 | 배경 모듈 |

**④ 모달·일시정지·부활**

| 대상 | 변경 |
|---|---|
| CSS 327~423, 438~454, 475~521, 555~560 | 시트로 다시 쓴다 |
| HTML 611~620, 636~706 | 6.4~6.6 구조 |
| SB 1525~1531, 1540, 1648 | 7절 |
| `pauseGame` 5727 | `#pause-stat` 문구 |
| `showReviveScreen` 5077 | 아이콘 문자열, 주 행동 클래스 |
| 신규 | `paintSwatches()` |

## 3. 렌더 전용 보장

### 3.1 난수를 쓰는 곳

three.js r160은 물체, 도형, 재질, 텍스처, 텍스처의 `Source`를 만들 때마다 고유번호에 `Math.random`을 4번 쓴다. `Vector3`와 `Color`는 쓰지 않는다.

| 위험 | A에서 | 후보 규칙 |
|---|---|---|
| 새 메뉴·배경·문 물체 | 없음 | 모듈 로드 중에만 만든다. 자리는 `buildSparkleLayer` 뒤다. 그래야 꼬리 초기 각도와 `rollSpeed`가 A와 같은 난수를 받는다 |
| 스킨 텍스처 | **첫 판의 `resetGameState` 안에서** 처음 만든다 | 부팅에서 7장을 모두 만든다. 무늬 스킨 첫 판의 난수열은 A와 달라진다. 비교할 때는 A에서 한 판을 먼저 돌려 캐시를 채운다 |
| 그림자 렌더 대상 | 첫 메뉴 렌더 | 그대로. 메뉴에서 첫 렌더를 하므로 판 전에 끝난다 |
| 반짝이 DOM | 부팅에서 난수 사용 | 생성 코드를 그대로 두고 CSS로만 숨긴다 |
| `showScorePopup`의 빈 호출 4696 | 1회 소비 | 지우지 않는다 |
| `showWorldPopup` 지터 3665 | 1회 소비 | 그대로 |
| `resetGameState` 5964 | 2회 소비 | 그대로 |
| 배경 배치, 창문, 견본 | 없음 | 고정 표. `Math.random` 0 |

### 3.2 판정이 읽는 위치와 시간

- 판정은 `cube/wall/bar/item/coin.mesh.position`, `mainBallGroup.position`, `playerWorldZ`를 읽는다. 새 코드는 판 중에 이 값을 쓰지 않는다.
- 코인은 회전축만 바꾼다. 메가볼 고리는 같은 메시의 도형에 합친다. 판정 거리는 상수라 도형 크기를 읽지 않는다.
- `curveX/Y`, 목표, 타이머는 **판 사이에도 이어진다**. 메뉴에서는 잠깐 0으로 바꿔 도로를 펴고 바로 되돌린다.
- `camera.fov`와 `camera.position.x`도 이어진다. 그래서 `goHome`의 `hideRunMarkers()`를 먼저 부르고 그 뒤에 `enterMenu()`를 부른다.
- `enterMenu()`가 바꾸는 판 변수는 `playerWorldZ`, `mainBallGroup.position`, 풀의 `active/visible`이다. 모두 `resetGameState()`가 다시 쓰고, 그 사이에 읽는 코드는 없다.
- `gameTimer`, `dt`, `setTimeout` 간격은 바꾸지 않는다. 죽음→결과 700ms도 그대로다.
- 글꼴 로드 완료는 실시간 사건이다. 그때 하는 일은 캔버스 다시 그리기뿐이다.

### 3.3 확인 방법

1. `sim.mjs`를 A 두 번, 후보 한 번 돌려 JSON을 바이트로 비교한다. A끼리 다르면 판정하지 않는다.
2. `check-screens.mjs parity`가 A와 후보를 같은 시드로 돌리며 매 틱의 상태를 해시한다. 첫 차이의 정책, 시드, 틱, 항목을 출력한다.
3. `check-loop.mjs audit`와 `states`가 게이지, 비행 공, 정산을 그대로 통과해야 한다.
4. ①~④ 각 커밋 뒤 1~3을 실행한다.

## 4. 디자인 토큰

### 4.1 CSS 변수(129줄 `:root` 교체)

```
--ink:#14161B; --plate:#22262E; --edge:#3A404B; --ivory:#F2EDE0; --dim:#A7ADB8;
--act:#FFC61A; --act-edge:#B78500; --bad:#F9327C; --bad-text:#FF7AA8;
--mint:#F2EDE0; --gold:#FFD23F; --gem:#5AC8FA; --bg:#14161B;
--fd:'Dozer Display','AvenirNext-Heavy','sans-serif-black','Arial Black',system-ui,sans-serif;
--fb:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif,'Apple Color Emoji','Noto Color Emoji';
--st:env(safe-area-inset-top,0px); --sb:env(safe-area-inset-bottom,0px);
--blade:4px 4px 14px 14px; --press:80ms; --sheet:220ms; --ease:cubic-bezier(.2,.8,.2,1);
```

- `--mint`는 SB의 인라인 스타일이 쓰므로 이름을 남기고 상아색으로 바꾼다. SB 인라인 `#8a8aa8`은 판 위 대비가 약 4.5(계산)라 그대로 통과한다.
- `env(safe-area-inset-*)`를 쓰는 기존 규칙은 모두 `--st`, `--sb`로 바꾼다. 검사가 이 두 변수로 안전 영역을 흉내 낸다.
- 글자 크기: 56 / 32 / 22 / 16 / 14 / 12. HUD 점수 34, 콤보 26, 배너는 예외다.

### 4.2 글꼴

| 항목 | 결정 |
|---|---|
| 획득 | `npm pack @fontsource/bowlby-one@5.2.8`을 스크래치에 풀고 `files/bowlby-one-latin-400-normal.woff2` 사용 |
| 추리기 | 스크래치 가상환경에 `fonttools brotli`. `pyftsubset --unicodes=U+0020-007E,U+00B7,U+00D7,U+2212 --layout-features=kern --no-hinting --flavor=woff2` |
| **이름** | **예약 이름이 있다.** 배포본 저작권 문구가 `Bowlby`, `Bowlby One`, `Bowlby One SC`를 예약한다고 표시한다([Font Squirrel](https://www.fontsquirrel.com/license/bowlby-one)). 추린 파일은 수정본이므로 이름표 1·3·4·6·16을 **`Dozer Display`**로 바꾼다. 0(저작권)·13·14(라이선스)는 유지한다. 원본 `OFL.txt`는 받지 못해 구현 때 대조하되, 예약이 없더라도 이름은 바꾼다 |
| 상한 | woff2 20,480B, base64 27,648B. `build.py`가 넘으면 종료 코드 1 |
| 넣기 | `@font-face{font-family:'Dozer Display';font-weight:400 900;font-display:swap;src:url(data:font/woff2;base64,…) format('woff2')}`. 바로 위에 저작권, 예약 이름, `OFL.txt` 안내 주석 |
| 가짜 굵게 | `font-synthesis:none` |
| 실패 | 획득 실패나 상한 초과면 `@font-face`를 넣지 않는다. `--fd`의 다음 글꼴이 쓰이고 로고는 도형이라 그대로다 |

제목·숫자·버튼은 `--fd`, 닉네임·설명·상점 이름은 `--fb`다.

**캔버스 숫자 `NUM_FACE`**: 개발 때 한 번 재서 상수로 확정한다.

- `check-screens.mjs font`가 `Dozer Display`에서 `88`과 `188`의 숫자 높이를 A(`900 84px Arial`, 세 자리는 64px)와 같게 맞춘 뒤 폭을 잰다. 폭은 외곽선 14px을 포함한다.
- 폭 120px 이하이고 높이 95% 이상이면 `NUM_FACE = "'Dozer Display', Arial"`이다. 글꼴 크기는 측정값을 쓰고 `redrawNumbers()`를 넣는다.
- **하나라도 어기면 `NUM_FACE = 'Arial'`이고 `redrawNumbers()`를 만들지 않는다.** 폭이 넓은 글꼴이라 두 자리에서 넘을 것으로 추정한다. 이 경우가 기본 예상이다.
- `redrawNumbers()`: `document.fonts.load("84px 'Dozer Display'", '0123456789')`가 끝나면 활성 칸과 픽업을 다시 그린다. `_lastSpriteBallCount = -1`과 라벨의 `text = ''`로 기억값도 비운다.

### 4.3 아이콘

`<svg id="icons" width="0" height="0" aria-hidden="true">` 안의 `<symbol viewBox="0 0 24 24">`다. 쓰는 곳은 `<svg class="ic"><use href="#i-이름"/></svg>`이다.
`.ic{width:1em;height:1em;fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.125em}`

| 이름 | 경로 |
|---|---|
| `i-gear` | `<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M5.3 18.7l2.5-2.5M16.2 7.8l2.5-2.5"/>` |
| `i-bag` | `M4 8h16l-1.5 12h-13zM8.5 8a3.5 3.5 0 0 1 7 0` |
| `i-rank` | `M4 20v-7h5v7M9.5 20V5h5v15M15 20v-10h5v10` |
| `i-list` | `<circle cx="5" cy="6" r="1.8"/><circle cx="5" cy="12" r="1.8"/><circle cx="5" cy="18" r="1.8"/><path d="M10.5 6H20M10.5 12H20M10.5 18H20"/>` |
| `i-gift` | `M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-6-4.5-3-4.5S12 7 12 7s0-4.5 3-4.5S17 7 12 7` |
| `i-rocket` | `M12 3v11M6.5 8.5 12 3l5.5 5.5M7 19l5-4 5 4` |
| `i-magnet` | `M5 4v8a7 7 0 0 0 14 0V4h-4.5v8a2.5 2.5 0 0 1-5 0V4zM5 8h4.5M14.5 8H19` |
| `i-shield` | `M12 3l8 3v6c0 5-3.5 7.8-8 9.5C7.5 19.8 4 17 4 12V6z` |
| `i-gem` | `<path fill="#5AC8FA" stroke="none" d="M7 4h10l5 6-10 11L2 10z"/><path stroke="#14161B" stroke-width="1.5" d="M2 10h20M9 10l3 11 3-11"/>` |
| `i-check` / `i-x` | `M4.5 12.5l5 5L19.5 7` / `M6 6l12 12M18 6L6 18` |
| `i-play` / `i-pause` | `<path fill="currentColor" d="M8 5l11 7-11 7z"/>` / `M8.5 5v14M15.5 5v14` |
| `i-home` / `i-left` | `M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z` / `M15 5l-7 7 7 7` |
| `i-flag` | `M6 21V3M6 4h12l-3 4 3 4H6` |
| `i-iron` | `<rect x="4" y="4" width="16" height="16" fill="#2A2D36" stroke="#A7ADB8"/><path stroke="#FF3B3B" d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>` |
| `i-laser` | `<path stroke="#FF2222" stroke-width="4" d="M2 14h20"/><path stroke="#A7ADB8" d="M3 9v10M21 9v10"/>` |
| `i-hurdle` | `<path stroke="#FFCC00" stroke-width="5" d="M3 12h18"/><path stroke="#A7ADB8" d="M6 15v5M18 15v5"/>` |
| `i-bar` | `<path stroke="#FF44CC" stroke-width="5" d="M2 7h20"/><circle cx="12" cy="17" r="3.5" stroke="#F2EDE0"/>` |
| `i-sweep` | `<path stroke="#33DDFF" stroke-width="5" d="M3 12h9"/><path stroke="#A7ADB8" d="M15 12h6M18 9l3 3-3 3"/>` |

경로만 적힌 칸은 `<path d="…"/>` 하나다. 죽음 그림의 색은 해당 장애물의 기존 색이다.

### 4.4 로고

`<h1 aria-label="Balldozer"><svg viewBox="0 -7 360 53">`. 채움은 `--ivory`, `fill-rule="evenodd"`이다. 비율 6.8:1, 폭 `min(84vw, 400px)`.
`O`는 굴러가는 공이고 `Z E R`은 오른쪽 아래 모서리를 축으로 6·8·10도 밀려 있다.

| 글자 | 변환 | 경로 |
|---|---|---|
| B | `translate(0 0)` | `M2 0H25a10 10 0 0 1 10 10v2a10 10 0 0 1-4 8a11 11 0 0 1 5 9v4a11 11 0 0 1-11 11H7a7 7 0 0 1-7-7V2a2 2 0 0 1 2-2ZM12 9h11a3 3 0 0 1 3 3v1a3 3 0 0 1-3 3H12ZM12 26h12a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H12Z` |
| A | `translate(39 0)` | `M13 0h12a4 4 0 0 1 3.8 2.8L38 38a5 5 0 0 1-4.8 6H27l-2.2-8H13.2L11 44H4.8A5 5 0 0 1 0 38L9.2 2.8A4 4 0 0 1 13 0ZM19 11l4 16h-8Z` |
| L, L | `translate(80 0)`, `translate(111 0)` | `M2 0H12V34H26a2 2 0 0 1 2 2v1a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V2a2 2 0 0 1 2-2Z` |
| D | `translate(142 0)` | `M2 0H20a17 17 0 0 1 17 17V27a17 17 0 0 1-17 17H7a7 7 0 0 1-7-7V2a2 2 0 0 1 2-2ZM12 10H19a7 7 0 0 1 7 7V27a7 7 0 0 1-7 7H12Z` |
| O | 없음 | `<circle cx="207" cy="20" r="24"/>`와 띠 `<path d="M185 11C195 24 219 26 230 15" stroke="#14161B" stroke-width="7" fill="none"/>` |
| Z | `translate(236 0) rotate(6 34 44)` | `M2 0H32a2 2 0 0 1 2 2V10L14 34H32a2 2 0 0 1 2 2v1a7 7 0 0 1-7 7H2a2 2 0 0 1-2-2V34L20 10H2A2 2 0 0 1 0 8V2A2 2 0 0 1 2 0Z` |
| E | `translate(277 0) rotate(8 30 44)` | `M2 0H28a2 2 0 0 1 2 2V8a2 2 0 0 1-2 2H12V17H25V27H12V34H28a2 2 0 0 1 2 2v1a7 7 0 0 1-7 7H7a7 7 0 0 1-7-7V2a2 2 0 0 1 2-2Z` |
| R | `translate(314 0) rotate(10 37 44)` | `M2 0H24a12 12 0 0 1 12 12v4a12 12 0 0 1-6 10.4L37 40a2.7 2.7 0 0 1-2.4 4H26.5L19.5 29H12V42a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2ZM12 10H22a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H12Z` |

글자 획의 위는 각지고 아래는 둥글다. 버튼의 밀판과 같은 규칙이다. `O`의 굵은 띠는 게임의 Classic 공과 같은 무늬다.

### 4.5 밀판, 시트, 움직임

```
.big-btn{min-height:56px;border-radius:var(--blade);background:var(--ivory);color:var(--ink);
  box-shadow:0 4px 0 #A79F8B;font:400 22px/1.1 var(--fd);transition:transform var(--press),box-shadow var(--press)}
.big-btn.act{background:var(--act);box-shadow:0 4px 0 var(--act-edge)}
.big-btn.ghost{background:var(--plate);color:var(--ivory);box-shadow:0 4px 0 var(--edge);min-height:44px;font-size:16px}
.big-btn:active{transform:translateY(4px);box-shadow:0 0 0 transparent}
.sheet{width:100%;max-width:480px;max-height:88dvh;margin:auto auto 0;background:var(--ink);
  border-top:4px solid var(--edge);border-radius:4px 4px 0 0;padding:0 16px max(20px,var(--sb))}
```

- `88dvh` 앞에 `88vh`를 먼저 적는다(구형 WebView 대비).
- 노란 `.act`는 화면마다 하나다: 메뉴 PLAY, 결과 AGAIN, 일시정지 RESUME, 부활의 첫 가능 수단, 일일 CLAIM. 미션은 받을 수 있는 행의 CLAIM이다.
- 시트 진입: `translateY(24px)`+투명 → 제자리, 220ms, `--ease`, 한 번. 닫힘은 즉시.
- 결과 화면: 투명도 120ms. 첫 프레임부터 눌린다.
- 남는 반복 애니메이션은 `gaugeReady` 하나다. `feverFx`는 고정으로 바꾼다. Disco는 기획의 예외다.
- 동작 줄이기: 시트와 결과는 투명도 120ms, 버튼은 이동 없이 날 색만 바뀐다. 메뉴 공은 정지하고 출발은 즉시 바뀐다. `*` 전체 규칙은 쓰지 않는다(기존 `popupFade` 검사가 깨진다).

## 5. 세계

### 5.1 메뉴 장면(①)

**물체**: 모두 로드 때 한 번 만들어 `menuGroup`에 넣는다.

| 공 | 위치 (x, y, z) | 도형·재질 |
|---|---|---|
| 앞공 | (0, .56, 0) | `ballGeometry` ×1.6, `mainBallMesh.material` |
| 더미 8 | (±.86, .30, −.10) (±.62, .30, −1.05) (0, .30, −1.00) (±.38, .82, −.75) (0, 1.33, −.35) | `smallBallGeometry` ×1.2, `followingBalls[i].mesh.material`(i = 0~7) |

- 칸 5개: x = −2~2, y = .4, z = 3.2. HP는 `[4, 2, 12, 6, 1]`이다. 색과 무늬는 `affordTier(hp, 8)`로 정한다. 공 8개 기준으로 노랑, 초록, 줄무늬 빨강, 주황, 초록이다. 카메라가 +z를 보므로 화면에서는 좌우가 반대다.
- 숫자는 512×128 캔버스 한 장의 스프라이트다. 배율 (5, 1.25), 위치 (0, 1.2, 3.2), 글자 간격 102.4px. **화면 순서에 맞춰 HP를 역순으로 그린다.**
- 공과 칸은 그림자를 드리운다. 공은 `rotateOnWorldAxis(WORLD_X, .6 * dt)`로 천천히 구른다.

```
enterMenu():                               // 부팅 끝, goHome 의 hideRunMarkers() 뒤
  모든 풀의 active=false, visible=false; followingBalls visible=false; stageArch 숨김
  playerWorldZ = 0; mainBallGroup.position.set(0, BALL_GROUND_Y, 0); mainBallGroup.visible = false
  dirLight.position.z = 10; dirLight.target.position.z = 0; dirLight.target.updateMatrixWorld()
  setStageInstant(0); applyActiveSkin(); menuGroup.visible = true
  cx = curveX, cy = curveY; curveX = curveY = 0; applyRoadCurve(); curveX = cx; curveY = cy
  menuPose = null
leaveMenu():                               // startGame 첫 줄. 메뉴가 아니었으면 아무것도 하지 않는다
  if !menuGroup.visible return
  menuGroup.visible = false; mainBallGroup.visible = true
  introT = reducedMotion() ? INTRO_TIME : 0          // INTRO_TIME = 0.35
updateMenu(dt):                            // update() 에서 gameState === 'menu' 일 때
  if reducedMotion() return
  공 9개 회전; cycleRainbow(); if skinFx === 'disco' updateSkinFx(dt)
```

- `goHome`은 `gameState = 'menu'`를 먼저 세우므로 `updateSkinFx`의 박자 소리는 나지 않는다.
- 결과 → `AGAIN`은 메뉴를 거치지 않아 전환이 없다. 일시정지 → 메뉴는 `goHome` 경로다.

**메뉴 카메라**: 부제 아래와 파워업 위 사이의 빈 영역에 장면을 맞춘다. `menuPose`가 null일 때만 계산하고 `resize`에서 null로 만든다.

```
H = innerHeight, f = H/2 / tan(30°)
top = (.subtitle 아래) + 6, bot = (#powerup-row 위) - 6
for D = max(2.7 / (tan30° * aspect), 8); D < 24; D += .5
  cy = .6 + .375*D;  cz = 3.2 - .927*D
  aTop = atan((cy - 1.5) / (3.2 - cz));  aBot = atan(cy / (-1.35 - cz))     // 숫자 위, 더미 앞바닥
  p = aTop + atan((H/2 - top) / f);  yBot = H/2 + f * tan(aBot - p)
  if yBot <= bot: 중단
slack = max(0, bot - yBot);  p = aTop + atan((H/2 - top - slack/2) / f)
pose = { x:0, y:cy, z:cz, pitch:p, fov:60 }
```

**그리기**

```
renderView():
  k = gameState === 'menu' ? 0 : introT / INTRO_TIME
  if k >= 1: renderer.render(scene, camera); return
  camera 의 position, quaternion, fov 와 skyMesh.position 저장
  e = 1 - (1-k)^3;  position, quaternion(slerp), fov 를 메뉴 구도에서 저장값으로 e 만큼 섞음
  skyMesh.position = camera.position; updateProjectionMatrix(); render
  finally: 저장값 복원; updateProjectionMatrix(); updateMatrixWorld()
```
`introT`는 `update()`가 `gameState === 'playing'`일 때 `dt`를 더한다. 초기값은 `INTRO_TIME`이다. 0.35초가 지나면 저장값과 정확히 같으므로 V6의 카메라 조건은 구조로 성립한다. 첫 줄은 z=20이라 전환 중 팝업이 뜨지 않는다.

**로딩과 실패**

- `#main-menu`의 첫 자식 `#boot-scene`은 인라인 SVG다. 도로 사다리꼴, 상아 경계선 2개, 이음매 3개, 칸 5개(줄무늬 하나), 공 6개를 그린다. 세계 영역을 채운다.
- 시작 버튼은 HTML에서 `disabled`이고 글자는 `LOADING`이다. `#powerup-row`는 `min-height:52px`로 자리를 잡아 둔다.
- 모듈 맨 끝: `enterMenu(); startShaderWarm(); update();` 뒤에 `#boot-scene` 제거, `disabled` 해제, `PLAY`, `window.__gameReady = true`. `update()`가 동기로 첫 프레임을 그리므로 "첫 렌더 뒤"가 지켜진다.
- 안내 스크립트의 `bootFail()`: 부제를 `Could not load — check your connection`으로 바꾸고, 버튼을 활성 `RETRY`(새로고침)로, 파워업 줄을 `visibility:hidden`으로 한다. 두 번 불려도 한 번만 동작한다.
- 부르는 때: `THREE`가 없으면 즉시, 그리고 `DOMContentLoaded`에서 `__gameReady`가 없을 때. 뒤의 것이 WebGL 생성 실패와 모듈 예외도 잡는다.

### 5.2 공과 꼬리(②)

- `getSkinTexture('ivory')`: 바탕 `#F2EDE0`, 적도에 폭 44px 띠 `#4A463E`. 기존 `cy`를 중심으로 그린다.
- 8-Ball 바탕은 `#0d0d10` → `#1c1d24`(두 곳). 어두운 노면에서 검게 뭉개지는 것을 막는다.
- 부팅에서 `ivory`와 기존 6종을 미리 만든다.

`applyActiveSkin`은 `check:skins`가 문장 모양을 검사한다. 첫 두 문장, `const m = mainBallMesh.material`, `m.color.setHex(s.color)`를 그대로 둔다.

```
classic = s.id === 'white'
tex = classic ? ivory : s.tex ? getSkinTexture(s.tex) : null
lift = !!tex && !s.fx                          // 빛을 등진 카메라 쪽 면을 살린다
주 공:  map = emissiveMap = tex; color = s.color
        emissive = lift ? 0xffffff : s.emissive;  ballEi = lift ? .34 : s.ei
        metalness = classic ? 0 : s.metal;  roughness = classic ? .5 : s.rough
꼬리 i: map = emissiveMap = classic ? null : tex
        color = classic ? 0xf2ede0 : s.color;  emissive = classic ? 0xf2ede0 : 주 공과 같은 값
        tone = i % 2 ? .58 : 1;  color *= tone;  emissiveIntensity = ballEi * .7 * tone
```

- `ballEi`는 모듈 변수다. 무적이 끝날 때 복원하는 `baseEi`(6960)가 이 값을 읽는다.
- `SKINS`는 0줄 바뀐다. Classic 꼬리에 띠를 넣지 않는 이유는 초승달마다 무늬가 달라 낱개를 세기 어려워서다.

맞닿은 자리 음영은 주 공과 꼬리 30개 재질의 `onBeforeCompile = shadeBall`이다. r160의 `#include <opaque_fragment>` 바로 앞에 넣는다(원본 파일에서 위치 확인함).

```
float bf = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
outgoingLight *= mix(0.38, 1.08, smoothstep(0.05, 0.62, bf));
```

- 같은 함수를 쓰므로 프로그램을 공유한다. 메뉴 더미가 같은 재질로 그려져 판 전에 컴파일된다. 비행 공은 `followingBalls[0]` 재질이라 자동으로 같다.
- 꼬리 간격 0.12는 390×844에서 초승달 하나 약 10px, 320×568에서 약 7px로 추정한다.

### 5.3 코인, 픽업, 메가볼, 칸(②)

| 대상 | 값 |
|---|---|
| 코인 도형 | `LatheGeometry`, 12분할. 점 (r, y): (0,−.018)(.14,−.018)(.155,−.034)(.22,−.034)(.22,.034)(.155,.034)(.14,.018)(0,.018). `toNonIndexed()`, `computeVertexNormals()`, `rotateX(π/2)` |
| 코인 재질 | `metalness` .9→.2, `roughness` .2→.35, `emissiveIntensity` .5→.9. 색 두 개는 그대로 |
| 코인 회전 | A는 자기 축으로 돌아 회전이 보이지 않았다. `rotation.y = c.spin` |
| 픽업 | `'+' + count`, 1개도 표시. `bold 30px`, 외곽선 `rgba(0,0,0,.85)` 6px |
| 메가볼 | 기존 구 + `TorusGeometry(.56, .05, 6, 20)`을 x축 70도 기울여 합침. 그리기 호출 추가 0 |
| 칸 민무늬 | 64px 흰 바탕, 네 변 3px `#B4B4B4`, 윗변 안쪽 3px `#DCDCDC`, 이방성 최대. 주황 테두리(8px `#262626`)보다 훨씬 약하다. 변수 `CUBE_PLAIN_TEX`는 유지 |
| 벽, 바, 레이저, 철큐브 | 변경 없음 |

### 5.4 도로(②)

- `ROAD_BASE_HEX '#1B1D22'`, `ROAD_RUNG_HEX '#7A7F8A'`. 대비 4.2(계산, 기준 3.0). `roadMaterial.color 0x74767c`.
- 텍스처 4×64: 이음매 0~8px, 그 뒤 2px `#101116`. **이음매 폭 12.5%**(A는 18.75%, 하한 10%). 속도감이 약하다는 지적이 나오면 12px로 되돌린다.
- 차선 4개를 `mergeGeos`로 하나, 경계 2개(폭 .1→.16)를 하나로 합친다. x 위치를 도형에 넣고 `roadStrips`에는 `baseX: 0`으로 등록한다. `borderMats` 배열과 `applyPalette`의 반복문은 `check:road`가 검사하므로 남긴다.
- 반사판: `borderTexture` 4×64, 바탕 `#8C8C8C`, 0~22px 흰색. `map`과 `emissiveMap`에 같이 쓴다. 반복은 도로와 같고 `applyRoadCurve`에서 `borderTexture.offset.y = roadTexture.offset.y`로 맞춘다. 경계는 이어진 빛의 선이고 3유닛마다 밝은 판이 지나간다.
- 피버: 차선 1.3 그대로, 경계 1.3→2.0. `#fever-fx`는 `inset 0 0 36px 8px rgba(255,61,240,.5)`, 고정.

### 5.5 배경과 문(③)

**하늘**: A의 하늘 셰이더는 출력 색 변환이 없어 지정한 색보다 훨씬 어둡게 나온다. `#include <colorspace_fragment>`를 넣어 표의 색이 그대로 보이게 하고, 지평선 빛 계수를 .45→.2로 낮춘다.

| 장소 | top / horizon / accent | 몸체 / 빛 / 지면 |
|---|---|---|
| NEON CITY | `10151f` / `2e5a6e` / `4be1ff` | `0f141b` / `d9c38a` / `12161b` |
| SUNSET | `1d1518` / `c4552f` / `ffb347` | `1a1113` / `ff9a5a` / `191416` |
| TOXIC | `101a17` / `4e7f45` / `b6ff3d` | `0e1713` / `a9d46a` / `121815` |
| GLACIER | `101a28` / `5c8fb5` / `bfe9ff` | `16263a` / `dff1ff` / `141c26` |

`lane` 값은 A와 같다. `PALETTES`에는 새 키를 넣을 수 없으므로(`check:road`) 뒤 세 색은 별도 표 `PLACE_COLORS`에 둔다.

**버퍼와 메시**

- 가까운 층과 먼 층 버퍼가 하나씩이다. 속성은 `position`과 `lit`(0 몸체, 1 빛, 2 지면). 네 장소를 이어 붙이고 `placeRange[층][장소] = {start, count}`를 기억한다.
- 층마다 메시 2개(지금, 다음)다. 두 도형은 속성을 공유하고 `drawRange`만 다르다. 다음 메시는 전환 중에만 보인다. `frustumCulled = false`, 그림자 없음.
- 재질은 `ShaderMaterial` 4개이고 소스가 같아 프로그램은 하나다. `transparent: true`, `depthWrite: true`.

```
정점: w = modelMatrix * position;  d = w.z - uBall;  b = d > 0 ? d*d : 0;  w.xy += uCurve * b
화소: c = lit>1.5 ? uGround : lit>.5 ? uLight : uBody;  c = mix(c, uHaze, smoothstep(20., 85., d) * .55)
      a = uAlpha * (1 - smoothstep(uFade.x, uFade.y, d));  colorspace_fragment
```

- `uHaze`는 `skyUniforms.horizonColor.value`를 참조로 공유한다.
- **가까운 층**: 주기 40유닛 × 4 = 로컬 z −20~140. 메시 z = `floor(playerWorldZ / 40) * 40`. `uFade` (72, 88)이라 먼 끝이 투명에서 서서히 나타난다. 주기가 같은 모양이라 이동이 보이지 않는다.
- **먼 층**: 카메라 앞 고정 거리 120의 납작한 도형, x −110~110. 메시 z = `playerWorldZ`. `uCurve = (curveX * .111, curveY * .028)`이라 도로가 휘는 쪽으로 최대 약 16유닛 움직인다. `uFade` (200, 201).
- 전환: `uAlpha`는 지금 `1 - paletteT`, 다음 `paletteT`다. 기존 1.2초 팔레트 전환을 그대로 읽으므로 새 타이머가 없다.
- `showPlaces(from, to)`: 색과 범위를 정한다. `setStageInstant(i)`는 (i, i), `advanceStage(i)`는 (이전, i)로 부른다. 나머지 연산 4를 쓴다.
- `placeScenery()`: 메시 z와 uniform 갱신. `applyRoadCurve` 끝에서 부른다.

**가까운 층 도형**: 왼쪽 값이다. 오른쪽은 x 부호를 뒤집고 z에 20을 더해 40으로 나눈 나머지를 쓴다. 상자는 `(x, z, w, h, d)`이고 바닥이 y = −.25다. 키 큰 물체는 |x| ≥ 8, 모든 물체는 |x| ≥ 4.5다(도로 끝 2.75에서 1.75 이상).

| 장소 | 구성 |
|---|---|
| 공통 지면 | 좌우 각각 x 2.95~60, y −.25, z 방향 28칸 |
| NEON CITY | 빌딩 (10,4,4,7,6) (11,14,5,11,7) (9.5,23,3,5,5) (12,33,6,9,8). 창문 .45×.6은 앞면(−z)에 가로 3 × 세로 h/1.4칸, `(행 + 2*열 + 번호) % 3 == 0`인 칸만. 크레인은 왼쪽만: 기둥 (15,28,.5,17,.5), 팔 중심 (13, 16.5) 길이 11, 평형추 1.6×1.4, 줄 .12×4 |
| SUNSET | 굴뚝 8각 기둥 (x9.5, z6, r1.1→.8, h13), (x12, z11, r.9→.7, h16). 꼭대기 .5 높이 빛 띠. 철골 문 2개 z 20, 30: 기둥 .35×6 x 8.5·13, 들보, 대각재 2. 건물 (11,35,6,3.5,7) |
| TOXIC | 구형 탱크 10×6분할 r2.6 중심 y3.4 (x10, z8), (x13, z15). 다리 4개씩 .25. 드럼 12각 r2 h4.5 + 반구 (x10.5, z28), 가운데 빛 띠. 배관 6각 r.3, x6.2, y1.1, 길이 40, 받침 10마다 |
| GLACIER | 얼음 절벽 5각 뿔대 (x10,z5,r3.6→.4,h9), (x13,z15,r4.6→.6,h13), (x9.5,z24,r2.6→.3,h6). 각각 y축 .4, 1.1, 2.0 회전. 앞 모서리에 빛 조각. 송전탑 z34, x11: 기울인 기둥 4, 가로대 3, h14 |

**먼 층 도형**: `(종류, x, 폭, 높이)`. r 네모, t 세모, d 반원(10각). 바닥 y = −3.

| 장소 | 목록 |
|---|---|
| NEON CITY | r: (−104,9,14)(−92,7,22)(−82,11,12)(−69,6,26)(−60,9,17)(−48,7,11)(−38,10,20)(−26,6,14)(−17,8,24)(−6,7,12)(5,9,18)(16,6,27)(25,10,13)(37,7,21)(47,9,15)(58,6,24)(67,11,12)(80,7,19)(91,9,25)(103,8,14) |
| SUNSET | r: (−96,4,24)(−84,3,29)(−40,4,22)(−31,3,27)(28,4,25)(38,3,30)(88,4,23). 톱니 지붕 t: −74~−50, −16~18, 50~78에 폭 8 높이 7을 이어서, 아래 r 높이 6 |
| TOXIC | d: (−95,24,12)(−66,18,9)(−38,28,14)(−4,20,10)(24,26,13)(56,18,9)(84,28,14). r: (−52,2,20)(9,2,23)(70,2,19) |
| GLACIER | t: (−100,34,22)(−78,26,15)(−54,40,28)(−24,30,18)(2,36,25)(32,28,16)(58,42,29)(90,34,20). r 송전탑: (−40,1.5,19)(18,1.5,20)(74,1.5,18) |

**문**: 다리 (.36×6×.36) 2개, 받침 (.8×.3×.8) 2개, 들보 (y 6, 높이 .35), 표지판 테두리 4개, 들보 위 등 4개(.3)를 합쳐 `archMat` 하나로 그린다. 표지판은 4.2×1.1×.12, y 6.8, 재질 `#14161B`. 글자는 기존 스프라이트(y 6.8, 표지판보다 .1 앞). `ARCH_H`, `ARCH_HALF_W`, `stageGate`, 통과 시점은 그대로다.

### 5.6 예산

그리기 호출은 코드에서 센 추정이다. 부팅 메뉴 A = 하늘 1, 도로 1, 띠 6, 공 2(그림자 포함), 숫자 1 = 11.

| 항목 | 호출 | 삼각형 | 새 텍스처 |
|---|---|---|---|
| 도로 띠 합치기 | −4 | 0 | 반사판 4×64 |
| 배경(전환 1.2초) | +2 (+4) | 약 +2,900 (+5,800) | 0 |
| 문(보일 때) | −1 | +150 | 0 |
| 코인(40개 모두 활성) | 0 | +4,200 | 0 |
| 메가볼(5개) | 0 | +1,200 | 0 |
| Classic | 0 | 0 | 512×256 |
| 칸 민무늬 | 0 | 0 | 4px → 64px |
| 메뉴 전용 | 공 18, 칸 10, 숫자 1 | 약 +4,300 | 512×128 |
| **주행 합계** | **중앙값 −2, 최대 0** (상한 +16 / +24) | **최대 약 +11,400** (상한 +15,000) | **새 3장 + 확대 1장, 약 1.1MB** (상한 6장, 2MB) |
| **메뉴 합계** | **35, A 대비 +24** (상한 +30). ①만 적용하면 37, +26 | 약 +7,300 | |

HTML(압축 전 추정, 상한 90KB):

| 글꼴 | 로고·아이콘·대체 그림 | CSS 순증 | 게임 모듈 순증 | 정적 HTML | SB | 합계 |
|---|---|---|---|---|---|---|
| ≤27KB | 7KB | 5KB | 17KB | 4KB | 1KB | **약 61KB** |

광원, 그림자를 드리우는 판 중 물체, 후처리, `backdrop-filter` 추가는 모두 0이다.

## 6. 화면

공통: 내용 폭 `min(100vw - 32px, 480px)`, 가운데 정렬. **지금 있는 모든 id와 `data-*`를 유지한다.** 핸들러 등록 코드는 바꾸지 않는다.

### 6.1 메뉴

```
#top-bar      #coins-pill #gems-pill (여백) #btn-settings
#main-menu
  #boot-scene
  h1(로고)  .subtitle "Push through."
  (빈 공간)
  #powerup-row
  button#tap-to-play disabled   span.lb "LOADING" + span#best-score-display
  #home-actions   #btn-shop #btn-leaderboard #btn-missions(#missions-badge) #btn-daily(#daily-badge)
```

- `#btn-settings`는 `#top-bar`로 옮긴다. 판 중에는 상단 바와 함께 숨는다.
- 그늘: 위 `linear-gradient(#14161Bcc, transparent)` 높이 26%, 아래 높이 38%. 가운데는 비운다.
- 다음 목표: 기록이 없으면 `Smash your first row`. 있으면 `BEST 328 · NEXT: STAGE N`, N = `max(1, records.stage) + 1`.
- 외부 게임 카드: 부제 아래 4px, 오른쪽 12px, 폭 124px.

아래 묶음은 파워업 52 + 10 + PLAY 68 + 8 + 띠 56 + 8 = 202px이다. 안전 영역이 있으면 마지막 8px 대신 `max(8px, --sb)`이다.

| 화면 | 상단 바 y | 로고 y (폭×높이) | 부제 끝 | 세계 y | 세계 비율 | PLAY y |
|---|---|---|---|---|---|---|
| 320×568 | 10~54 | 58 (269×40) | 122 | 122~366 | 43% | 428~496 |
| 320×568, 59/34 | 59~103 | 107 | 171 | 171~340 | 30% | 402~470 |
| 390×844 | 10~54 | 84 (328×48) | 156 | 156~642 | 58% | 704~772 |
| 390×844, 59/34 | 59~103 | 107 | 179 | 179~616 | 52% | 678~746 |
| 768×1024 | 10~54 | 102 (400×59) | 185 | 185~822 | 62% | 884~952 |

로고 top = `max(calc(max(10px, --st) + 48px), 10vh)`.

**파워업**: 3칸 같은 폭, 높이 52, 아이콘 22 + 이름 12 + 상태 14.

| 상태 | 클래스 | 모양 |
|---|---|---|
| 없음 | `.empty` | 점선 테두리, `+` |
| 보유 | 없음 | 판 바탕, `×2` |
| 장착 | `.armed` | 상아 바탕, 잉크 글자, 체크 |

### 6.2 HUD

| 요소 | 값 |
|---|---|
| `#score-display` | top 16+st, `--fd` 34px. `.best`는 노랑 |
| `#ball-count` | top 62+st, 20px, 상아. `.tier` 노랑 14px, `.gain` 흰색. 문구 `BALLS: N` 유지(검사가 읽는다) |
| `.score-popup.plain` | left `calc(50% + 80px)`, 흰색, 글자 빛 제거 |
| `#combo-display` | top 98+st, 26px, 배율 16px |
| `#stage-banner` | 제목 `min(40px, 7.6vw, 9vh)`, 부제는 `--fb` 800. 1300ms 유지 |
| `#fever-gauge` | 위치, 칸, 상태, 문구 그대로. 이름만 `--fd` 14px, 상자는 위 4px 아래 8px 모서리 |
| `#pause-btn` | 50×50 밀판, `i-pause`, 흐림 제거 |
| `#best-chase` | 14px, 노랑 |

첫 판 힌트: 의미는 그대로 두고 `◀ ▶ ▲ ▼`를 `i-left`와 회전 클래스로 바꾼다. 최소 14px, 깜빡임 없음.

### 6.3 결과

```
#result-screen
  .rz-top      #result-why · #final-score · .rz-best(#new-best, #best-score-result)
               #result-extra(거리 줄) · .rz-take(#result-coins > #result-coins-amount, #result-chips)
  .rz-bottom   #result-buttons: #double-coins · #play-again("AGAIN" + #result-goal) · #back-home
```

위와 아래 묶음에만 그늘을 깐다. 가운데로 죽은 자리가 보인다. `h2`는 삭제한다.

| 묶음 | 높이(px) |
|---|---|
| 원인 / 점수 / 최고 기록 줄 | 56 / 56 / 20 |
| 거리 줄 / 수확(코인 + 칩) | 44 / 50 |
| DOUBLE(광고가 켜질 때만) / AGAIN / HOME | 44 / 68 / 44 |
| 여백 | 위 8, 사이 8·0·10·8, 버튼 사이 8·8, 아래 8 |
| **합계** | **440 (DOUBLE 없으면 388)** |

320×568에서 안전 영역을 빼면 475px이므로 스크롤이 없다. 390×844와 768×1024는 남는 높이가 모두 가운데 빈 공간이 된다. AGAIN y: 320×568은 440~508, 390×844는 716~784, 768×1024는 896~964.

**자료 출처**

| 표시 | 출처 |
|---|---|
| 필요한 공, 내 공 | `deathInfo = { kind:'cube', need: cube.hp + 1, had: ballCount }`. **HP와 공을 깎기 전에** 대입. 부족분 = `need - had` |
| 다른 원인 | `deathInfo.kind`: `iron`, `laser`, `hurdle`, `sweeper`, `bar`(일반 분홍 바와 줄 위 바). 아이콘과 기존 `deathReason` 문장 |
| 점수 | `finalScore` |
| 이전 최고 | `prevBest`. `finalizeGameOver`가 덮어쓰기 전에 잡는 기존 지역 변수 |
| 거리 | `rec.cur.dist`, `rec.prev.dist`. 축 = 둘 중 큰 값, 위치는 4~96%로 제한. 이전 기록이 없으면 깃발 없음 |
| 다음 스테이지 | 번호 `stageIndex + 2`, 초 = `ceil(STAGE_SECONDS * (stageIndex + 1) - gameTimer)`. 0 이하면 `STAGE N NEXT` |
| 코인 | `lastRunBaseCoins`. 서버 응답은 `__reconcileRunCoins`가 덮는다 |
| 칩(최대 2) | `rec.isNew`의 dist, stage, combo, balls, cubes 순 |

- `deathReason` 문자열은 한 글자도 바꾸지 않는다. 봇 결과와 검사가 읽는다.
- 치명적이지 않은 침식도 `deathInfo`를 바꾸지만, 죽는 순간 마지막 원인이 다시 덮는다. 새 판에서 null이 된다.

**문구**: 같은 목표를 두 번 쓰지 않는다.

| 경우(위에서부터) | 최고 기록 줄 | 거리 줄 끝 | AGAIN 아래 |
|---|---|---|---|
| 첫 기록(`prevBest === 0`, 점수 > 0) | `NEW BEST` | `STAGE 2 · 21s` | `BEAT 12` |
| 점수 0 | 비움 | `STAGE 2 · 21s` | `Smash your first row` |
| 신기록 | `NEW BEST` `+35` | 비움 | `STAGE 4 · 21s` |
| 85% 이상 | `BEST 328` | `STAGE 4 · 21s` | `35 TO BEAT YOUR BEST` |
| 그 밖 | `212 to beat your best` | 비움 | `STAGE 4 · 21s` |

점수 차이는 A와 같이 `prevBest - finalScore + 1`이다(넘어서는 데 필요한 점수). 상수 `SO_CLOSE_RATIO`는 유지하고 `SO_CLOSE_MIN_BEST`는 삭제한다.
거리 줄은 상아 경계 2줄과 이음매가 있는 14px 도로 띠, 18px 공, `i-flag`다. 아래에 `YOU 1058 m`, `BEST 1201 m`과 줄 끝 글을 둔다.

### 6.4 일시정지, 부활

- `#pause-screen`: 바탕 투명, `.sheet` 안에 `PAUSED`(32px), `#pause-stat`(`SCORE 128 · BALLS 21`), `#pause-resume.act`, `#pause-quit.ghost`. `pauseGame`이 문구를 한 번 쓴다. 바로 재개는 그대로다.
- `#revive-screen`: `.sheet` 안에 `CONTINUE?`, `.rsub`, `.revive-ring`, 버튼 3개. 링은 80px, 상아 원추 그라데이션, 안쪽 잉크. `--p`와 5초는 그대로다.
- 부활의 노란 버튼: `adOk`면 `#revive-ad`, 아니면 `#revive-gem`. 표시 조건, 비용, 호출 순서는 바꾸지 않는다. `💎`과 `▶`만 아이콘으로 바꾼다.
- 320×568 시트 높이: 일시정지 약 220, 부활 약 370(버튼 3개).

### 6.5 모달 공통

```
.modal-backdrop > .modal.sheet
  .sheet-head(위에 고정, 높이 56)   h2 · button.modal-close[data-close] 44×44 i-x
  .sub · 본문
```
`.modal-close`를 `h2` 뒤로 옮긴다. `[data-close]`는 `closest('.modal-backdrop')`를 쓰므로 그대로 동작한다. 바탕은 `rgba(20,22,27,.45)`라 위로 세계와 로고가 보인다. 제목의 이모지는 지운다.

### 6.6 모달별

| 화면 | CSS와 정적 HTML |
|---|---|
| 상점 | 2열, 카드 테두리 없음, 공 84px. 가격 버튼 최소 44px. 살 수 있음: 상아. 살 수 없음: 투명 바탕, `--dim` 글자, `--edge` 테두리, `opacity:1`. 장착: CSS로 그린 체크 + `EQUIPPED`. 인라인 10px인 `BEST VALUE`는 `.card .name span{font-size:12px!important}` |
| 미션 | 행 구분선만. `.pmeta`를 `order`로 막대 위에 두고 `.pcount` 16px. 받을 수 있는 버튼만 노랑, 진행 중은 글자만, 완료는 체크 |
| 일일 | 7열 `repeat(6,1fr) 1.35fr`, 공 뒤로 연결선. 359px 이하는 4+3. 공은 `.day::before` 34px(7일째 46px). 받음: 채운 상아 + 체크. 오늘: 노란 고리와 굵은 테두리. 앞으로: 빈 테두리. SB 마크업 0줄 |
| 설정 | `SOUND & FEEL`(소리·음악·진동) / `ACCOUNT`(닉네임·복구 코드·코드로 복원) / `ABOUT`(개인정보·약관·지원·More Games·버전) / 24px 띄우고 `Delete My Data`. 행 48px 이상. 토글은 `::before{inset:-8px 0}`으로 44px 이상 |
| 랭킹 | CSS만. 1위 행 56px 점수 22px, 2위 52px 18px, 3위 48px 16px, 나머지 44px. `.lb-state` 최소 높이 180px. `.lb-edit`는 안쪽 여백으로 44px |

320×568의 시트 최대 높이는 500px, 390×844는 743px, 768×1024는 901px이다.

**스킨 견본** `paintSwatches()`: 텍스처 7장을 96×96 공으로 2D 계산해 `<style>` 하나로 넣는다. 화소마다 법선을 구하고 z축 .4 회전 뒤 three.js 구의 UV로 색을 읽어 명암을 곱한다. 규칙은 `.swatch[data-skin="이름"]{background:url(…) center/cover!important}`이다. 단색 스킨은 기존 인라인 색에 CSS 명암, Rainbow는 기존 원추 그라데이션이다. 부팅 때 한 번, 추정 15ms다. `getSkinTexture`의 캔버스는 `willReadFrequently: true`로 만든다.

## 7. SB 모듈 변경 전체

아래가 전부다. 메인 체크아웃에도 이전 문자열이 같은 내용으로 있음을 확인했다(2026-12-23). 병합 직전에 다시 대조한다.

| 줄 | 이전 | 이후 |
|---|---|---|
| 837 | `em:'🚀'` | `em:'<svg class="ic"><use href="#i-rocket"/></svg>'` |
| 838 | `em:'🧲'` | `em:'<svg class="ic"><use href="#i-magnet"/></svg>'` |
| 839 | `em:'🛡️'` | `em:'<svg class="ic"><use href="#i-shield"/></svg>'` |
| 846, 847 | `em:'💎'` | `em:'<svg class="ic"><use href="#i-gem"/></svg>'` |
| 1456 | `parts.push('💎 ' + r.gems)` | `parts.push('<svg class="ic"><use href="#i-gem"/></svg> ' + r.gems)` |
| 1461 | `return '💎 ' + c.gems;` | `return '<svg class="ic"><use href="#i-gem"/></svg> ' + c.gems;` |
| 1583 | `p.grant.gems ? '💎 ' + p.grant.gems : ''` | `p.grant.gems ? '<svg class="ic"><use href="#i-gem"/></svg> ' + p.grant.gems : ''` |
| 1495 | `'pu-slot' + (armed ? ' armed' : '')` | `'pu-slot' + (armed ? ' armed' : owned > 0 ? '' : ' empty')` |
| 1496 | `<span>${p.name.split(' ')[0]}</span>` | `<span class="nm">${p.name.replace('Coin ', '')}</span>` |
| 1497 | ``(owned > 0 ? `<span class="cnt">${owned}</span>` : '');`` | ``(armed ? '<span class="cnt"><svg class="ic"><use href="#i-check"/></svg></span>' : `<span class="cnt">${owned > 0 ? '×' + owned : '+'}</span>`);`` |
| 1525 | `const TEX_EMOJI = { … };` | 삭제 |
| 1528~1530 | `: s.tex` / `? 'background:radial-gradient(…);font-size:26px'` / ``: `background:${hex}`;`` | ``: `background:${hex}`;`` |
| 1531 | `const swInner = s.tex ? (TEX_EMOJI[s.tex] \|\| '') : '';` | 삭제 |
| 1540 | `<div class="swatch" style="${sw}">${swInner}</div>` | `<div class="swatch" data-skin="${s.tex \|\| s.id}" style="${sw}"></div>` |
| 1648 | `'LOCKED'` | `'IN PROGRESS'` |

- 1450줄(토스트 전용 `rewardText`)과 1456줄은 이전 문자열이 같다. **1456줄(`rewardHtml`)만 바꾼다.**
- 이모지는 토스트, 외부 게임 카드, 랭킹 메달, 네이티브 랭킹 버튼에만 남는다.
- 합계: 삭제 4줄, 수정 13줄. 게임 모듈은 `SB.SKINS`를 볼 수 없으므로 견본 식별은 `data-skin`으로만 한다.

## 8. 인터페이스

| 시그니처 | 반환 | 계약 |
|---|---|---|
| `mergeGeos(list)` | `BufferGeometry` | 첫 도형의 속성 이름을 기준으로 이어 붙인다. 색인이 없으면 만든다. 로드 중에만 호출 |
| `enterMenu()` / `leaveMenu()` | 없음 | 5.1. 여러 번 불러도 안전 |
| `updateMenu(dt)` | 없음 | 메뉴에서만 |
| `menuCamera()` | `{x, y, z, pitch, fov}` | `menuPose`가 null일 때만 다시 계산 |
| `renderView()` | 없음 | 끝난 뒤 `camera`와 `skyMesh`는 호출 전과 같다 |
| `cycleRainbow()` | 없음 | 기존 조건과 식을 그대로 옮김 |
| `shadeBall(shader)` | 없음 | 셰이더 문자열 한 곳 교체 |
| `showPlaces(from, to)` | 없음 | 장소 번호 0~3 |
| `placeScenery()` | 없음 | `playerWorldZ`, `curveX/Y`, `paletteT`를 읽기만 한다 |
| `paintSwatches()` | 없음 | 부팅 때 한 번 |
| `redrawNumbers()` | 없음 | `NUM_FACE`가 Dozer일 때만 존재 |
| `bootFail()` | 없음 | 안내 스크립트 안. 한 번만 동작 |

모듈 상태:

```
menuGroup: Group, menuPose: null | {x,y,z,pitch,fov}, introT = 0.35, ballEi = 0
deathInfo: null | { kind: 'cube'|'iron'|'laser'|'hurdle'|'sweeper'|'bar', need: number, had: number }
SHOW_SCENERY = true          // 배경만 끄는 상수. false 면 메시를 숨긴다
```
저장 형식 변경이 없어 마이그레이션이 없다. 새 함수는 모두 `function` 선언으로 쓴다(검사가 감싸려면 필요하다).

## 9. 실패와 경계

| 상황 | 처리 위치 | 보이는 결과 |
|---|---|---|
| three.js 지연 | HTML 초기값 | 대체 그림과 `LOADING`. 눌러도 반응 없는 PLAY 없음 |
| three.js 차단, WebGL 실패, 모듈 예외 | `bootFail` | 대체 그림, 안내, `RETRY` |
| 글꼴 없음 | `--fd`, `NUM_FACE` | 시스템 굵은 글꼴 |
| SB 없음 | 기존 `window.SB` 확인 | 흰 공, 판은 동작 |
| 판 도중 화면 크기 변경 | `resize` | `menuPose = null`, 다음 메뉴에서 새 구도 |
| 전환 0.35초 안에 일시정지 | `introT`가 멈춤 | 중간 구도로 정지, 재개하면 이어짐 |
| 전환 중 퇴장 | `enterMenu` | 메뉴 구도로 바뀜 |
| 상점에서 스킨 변경 | `__applySkin` | 더미가 바로 바뀜(재질 공유) |
| 렌더 예외 | `renderView`의 `finally` | 카메라가 복원됨 |
| 스테이지 5 이상 | 나머지 연산 4 | 장소가 다시 돈다. 팔레트와 같다 |
| 아주 긴 값 | 글자 크기 고정, 줄바꿈 금지, `ellipsis`(닉네임) | 잘림 없음 |

## 10. 구현 순서

각 단계가 끝나면 게임이 완전히 실행되고 `npm run check`가 통과해야 한다.

| 단계 | 순서 | 끝날 때 확인 |
|---|---|---|
| 0 | 도구: `lib`, `sim`, `check-screens`, `shots`. A 캡처와 A 대 A 비교를 먼저 저장 | A가 재현된다 |
| ① | 글꼴 → 토큰과 아이콘 → SB 문자열 → 메뉴 장면과 `renderView` → HUD → 결과 | parity, states, menu, layout, fail |
| ② | 공과 꼬리 → 코인·픽업·메가볼·칸 → 도로 | parity, audit, layout, skins, `check` |
| ③ | 하늘 → 배경 → 문 | parity, perf, layout, 판독성 장면 |
| ④ | 시트 공통 → 상점과 견본 → 나머지 모달 → 일시정지·부활 | 전체 |

①의 결과 화면은 독립적이고 모달은 A의 구조에 새 토큰만 적용된 상태다. ②까지는 경계 색만 바뀌고 하늘은 A다. ④에서 `sync:public`과 README를 마친다.

## 11. 도구

**`lib.mjs`의 `open` 추가 옵션**: `mutate(html) → html`, `three: 'ok' | 'block' | 밀리초`, `ready = true`(false면 `__T`를 기다리지 않음).

**`shots.mjs <html> <out> [320x568,390x844,768x1024] [--safe]`**: `fastclock.js`, 시드 고정, CSS 애니메이션은 끝난 상태로 찍는다. 시작 직전에 `__reseed`. 파일 이름은 `크기/번호-이름.png`이며, A와 후보가 같은 이름을 쓴다.

| 묶음 | 상태 |
|---|---|
| 메뉴 | 처음, 기록 있음, 파워업 세 상태, 외부 게임 카드(iOS 흉내), 로딩, 3D 실패 |
| 모달 | 상점 세 탭, `Store coming soon`, 미션(진행·받기·완료), 일일(1일째·4일째·받은 뒤), 설정, More Games, 랭킹(오프라인·불러오기·비어 있음·목록) |
| 주행 | 첫 판 힌트, 보통, 최고 속도, 피버, 게이지 준비, 메가볼, 스테이지 1~4, 문 접근, 스테이지 전환 중간 |
| 끝 | 일시정지, 부활(젬 충분·젬 부족·광고 켬), 결과(첫 판·신기록·아까운 판·보통·철·레이저·바, DOUBLE) |
| 변환 | 흑백, 적색각, 녹색각: 스테이지 1~4와 피버 |
| 판독 | 320×568 최고 속도 10장, 피버 10장. A와 같은 시드·틱. 정답(HP, 등급)은 별도 `answers.json` |

연속 프레임은 기존 `film.mjs`를 쓴다. 움직임 시간은 실시간 녹화로 잰다.

**`check-screens.mjs <모드> <후보> [A]`**: `parity`, `menu`, `layout`, `access`, `skins`, `perf`, `fail`, `font`. 실패가 있으면 종료 코드 1.

## 12. 검증

| 조건 | 방법 |
|---|---|
| V1 | 3.3. `sim.mjs` 6정책 × 시드 1~100, A 2회 + 후보 1회 바이트 비교. `parity` 6정책 × 20시드: 매 틱 점수·공 수·게이지·위치·속도·활성 물체의 `originalPos`와 `mesh.position`·카메라·난수 호출 수. `REDUCED=1` 5시드 |
| V2 | 새 코드 `Math.random` 0(소스 검색). `menu`가 `Object3D`, 재질, 텍스처의 첫 시작 뒤 생성 0을 난수 호출 수로 확인 |
| V3 | A와 후보의 의미색 HEX와 `spawnBar`를 문자열로 비교. 사선 무늬는 칸, 메뉴 칸, 결과의 치명 칸, 로딩 그림의 치명 칸에만 있다 |
| V4 | `git diff`를 7절 표와 대조. 보호 경로 0줄 |
| V5 | `parity`에 꼬리 30개와 비행 공 위치 포함. 완전히 같아야 한다 |
| V6 | `menu`: 첫 시작, 결과→재시도, 일시정지→메뉴→시작. 다음 틱에 `menuGroup.visible === false`, 21틱 뒤까지 상태·카메라·시야각이 A와 같다. `renderView` 전후 카메라가 같다 |
| V7 | `layout`: 다섯 크기 + 안전 영역 두 가지(`--st`, `--sb` 주입). 6절 요소의 겹침, 넘침, 잘림. 점수 12345, 코인 99,999, 16자 닉네임, 콤보 99 |
| V8 | `access`: 보이는 버튼과 `onTap` 대상 44×44 이상. 글자색과 실제 바탕의 대비. 세계 위 글자는 찍은 화면의 바탕으로 잰다 |
| V9 | `menu`를 `reduced: true`로. 30틱 사이 화면 변화 0, 전환 0, 이동 애니메이션 0 |
| V10 | 죽음부터 `#play-again`이 눌리는 틱까지 800ms 이하. 클릭 다음 틱에 `playing` |
| V11 | `skins`: 14종 메뉴·주행·상점 캡처. 주 공의 카메라 쪽 면 평균 밝기가 A 이상이고 노면과 구분된다. Rainbow 색 변화, Disco 층 표시 |
| V12 | `mutate`로 글꼴을 뺀 뒤 `layout` 통과. 요청 주소 목록이 A와 같음 |
| V13 | `perf`: 잠금 상태에서 A와 후보 교대 3회 중앙값 ≤ 1.15배. 호출·삼각형을 5.6 표와 비교. 네 스테이지와 피버를 지나는 동안 `renderer.info.programs` 증가가 A 이하. 10판 뒤 누적 0 |
| V14 | `fail`: three.js 3초 지연, 차단, WebGL 생성 예외. 모든 id의 기존 동작, 부활과 광고 조건 |
| V15 | `npm run check` A와 비교, `sync:public` 뒤 바이트 비교 |

`check-loop.mjs` 수정: `perf`에 상한 인자(기본 1.3, 이번 1.15). `layout`의 글자 폭 계수 0.556은 `NUM_FACE`가 Dozer일 때만 측정값으로 바꾼다. `★ +1234 m` 예시는 `BEST +1234 m`로 바꾼다. 나머지 검사는 그대로 통과해야 한다.

배경과 숫자: `layout`이 곡률 한계에서 앞 4~20유닛 숫자 뒤의 배경 밝기를 재서, 흰 숫자와의 대비가 4.5 이상인지 본다.

### 수용 기준 대응

| 기획 | 설계 |
|---|---|
| 3.1, 9.1-4 | 5.1, 6.1 |
| 3.2 / 3.3 | 6.1, 7 / 6.2 |
| 3.4, 9.1-1·5·6·7·8 | 4.2, 5.2~5.5 |
| 3.5 / 3.6, 9.1-3 | 6.4 / 6.3 |
| 3.7, 9.1-2·12 | 6.5, 6.6, 7 |
| 6절, 9.1-9 / 9.1-10 | 5.6 / 10절 |
| 9.2 촬영 목록 | 11절 |

## 13. 위험

| 위험 | 신호 | 대응(순서대로) |
|---|---|---|
| 꼬리가 여전히 척추로 보임 | 윤곽 6개 미만 | 어두운 톤 .58→.45, 음영 상한 .62→.72. 위치와 크기는 건드리지 않는다 |
| 상아 공 숫자를 칸 숫자로 착각 | 판독 오답 | 공 숫자만 노랑 `#FFC61A` |
| 숫자 글꼴이 규칙을 어김 | `font` 실패 | 이미 정함: `Arial` |
| 배경이 숫자와 경쟁 | 대비 4.5 미만 | 빛 색 30% 감소 → 창문 절반 → `SHOW_SCENERY = false` |
| 하늘이 밝아져 네온 느낌이 약함 | 1번 항목 | 지평선 밝기 .8배. 의미색은 그대로 |
| 메뉴 더미가 칸을 가림 | 칸 4색이 다 보이지 않음 | 더미 전체를 z −.4 이동 |
| 배너·점수가 새 글꼴로 넘침 | `layout` 실패 | 점수 34→30, 배너 7.6vw→6.8vw |
| 셰이더 문자열 위치가 다름 | 공이 A처럼 보임 | 교체 전후 문자열이 같으면 `check-screens skins` 실패로 처리 |
| 소유자의 미커밋 SB 변경과 충돌 | 병합 충돌 | 7절 문자열을 한 줄씩 다시 적용 |

## 14. 결정 기록

| 결정 | 근거 |
|---|---|
| 글꼴 이름을 `Dozer Display`로 변경 | 예약 이름 조항. 이름 변경은 비용이 없다 |
| 메뉴는 늘 NEON CITY | 첫 줄과 같은 장소라야 출발이 이어진다 |
| 출발하면 메뉴 칸 줄은 즉시 사라짐 | V6이 물체 0을 요구한다. 카메라 이동이 이를 덮는다 |
| 반짝이 생성 코드는 유지, CSS로 숨김 | 난수 순서와 Disco 효과를 함께 지킨다 |
| 스테이지 색 전환은 기존 1.2초 | 새 타이머가 없고 A와 같은 박자다 |
| 거리 줄 끝의 스테이지는 버튼이 말할 때 비움 | 9.1-3의 "줄 끝 표시"와 "두 번 쓰지 않음"이 충돌한다. 중복 금지를 우선한다 |
| 토스트 위치는 화면 아래 90px + `--sb` | 1.8초 표시이고 누름을 막지 않는다 |
| 상점 구매 버튼은 상아색 | 노랑은 화면당 하나 |

기획과 부딪힌 점:

- **글꼴 이름을 그대로 쓰면서 추리기**는 라이선스상 안 된다. 이름을 바꿔 해결했다.
- **"매 틱 A와 같음"은 무늬 스킨의 첫 판에서 성립하지 않는다.** A가 판 안에서 텍스처를 만들며 난수를 쓰기 때문이다. A를 한 판 돌려 캐시를 채운 뒤 비교한다. 기본 스킨은 영향이 없다.
- **하늘 색 값**은 A의 셰이더로는 지정한 대로 나오지 않는다. 출력 변환을 넣었다.
- **Classic을 텍스처만으로 상아색으로 만들기**는 금속성 .5와 역광 때문에 부족하다. `SKINS`는 그대로 두고 표시 함수에서 Classic의 금속성만 0으로 덮는다.

미확인: 글꼴의 실제 용량과 폭, 라이선스 원문, 실제 그리기 호출, 실기기 GPU, 사람의 첫인상.

## 16. 설계 리뷰 확정 수정문 (2026-12-23, 최우선)

### 필수
- **R1 기준 A**: 사이클 1 최종 채택 커밋이다. 0단계에서 해시와 `A.html` 사본을 README에 기록한다. 줄 번호는 참고용이며 함수명으로 찾는다.
- **R2 배경 그리기**: 배경 재질은 `transparent:false, depthWrite:true`다. 화소에서 4×4 Bayer 값 `b`(0~1)로 버린다. 지금 메시는 `b < uMix`, 다음 메시는 `b >= uMix`이면 `discard`. 거리 페이드도 `b >= 1 - smoothstep(uFade.x, uFade.y, d)`이면 `discard`. `uMix = paletteT < 1 ? paletteT : 0`. `paletteT`가 1이 되면 지금 메시의 범위와 색을 `to`로 바꾸고 다음 메시를 숨긴다. 5.5의 `uAlpha` 규칙은 폐기한다.
- **R3 메뉴 카메라**: `cy = .6 + .24*D; cz = 3.2 - .97*D`. 더미 맨 위 공 (0, 1.33, −.35)을 빼고 더미는 7개다. 검사: 지평선 y가 0 초과이고 세계 영역 위끝 이하이며, 칸 5개의 앞면이 각각 60% 이상 보인다.
- **R4 스킨 밝기**: `emissiveMap = lift ? tex : null`(주 공과 꼬리 모두). V11의 밝기는 투영된 공 중심에서 반지름 60% 안의 평균으로 재고 A와 비교한다.
- **R5 빠진 값**: 메뉴 숫자 `900 84px Arial`, 외곽선 `rgba(0,0,0,.85)` 14px. 상점 탭 `min-height:44px`, 바탕 없음, `--dim` 14px, 활성은 상아 글자와 아래 3px 상아 선. `#toast`는 ①에서 `--plate` 바탕, `--edge` 1px, 모서리 `--blade`, `bottom: calc(90px + var(--sb))`. 게이지 상자 CSS도 ①에 포함한다. `.xp-x` 44×44. `paintSwatches`의 키는 `white`(ivory), `beachball`, `basketball`, `eightball`, `watermelon`, `eyeball`, `disco`.
- **R6 연속 모드**: `parity`에 첫 판만 시드를 정하고 `판 → goHome → 메뉴 30틱 → 판`을 3회 잇는 모드를 더한다. 일시정지 → 퇴장도 한 번 넣는다. 매 틱 `curveX/Y`, 곡률 목표와 타이머, 시야각, 카메라, 난수 호출 수까지 A와 같아야 한다. 6정책 × 5시드. 회전값은 비교에서 뺀다(3.1의 난수 설명 중 "꼬리 초기 각도가 A와 같다"는 틀렸다. 판 규칙은 읽지 않는다).

### 채택한 권장
1. 꼬리가 갈비뼈처럼 읽히면 더 어둡게 하지 않는다. 3개마다 하나를 밝은 공으로 하고, 정점 셰이더에서 그 공의 깊이만 약 .26유닛 앞당겨 온전한 원으로 보이게 한다. **구현자는 두 안을 같은 프레임으로 비교해 공으로 더 잘 읽히는 쪽을 쓴다.** 위치·크기·개수는 A 그대로.
2. 메뉴 전용 공은 24×16 구. 앞공 노출이 절반 미만이면 (±.38, .82, −.75) 두 개를 옆으로 벌린다.
3. `enterMenu()`에서 `flickerTimer`와 `invulnTimer`를 0으로 둔다. `resize`에서 `gameState !== 'menu'`이면 `introT = INTRO_TIME`.
4. **캔버스 숫자는 `Arial`로 확정한다.** `NUM_FACE`, `redrawNumbers()`, `font` 모드를 만들지 않는다.
5. `uHaze`는 `scene.fog.color`를 참조한다. 배너 부제는 상아색과 잉크 그림자. `:focus-visible`은 3px 상아 외곽선.
6. 외부 게임 카드가 보이는 320×568도 캡처해 칸 숫자를 가리면 옮긴다.
7. 검사: 44px은 중심 ±22px을 `elementFromPoint`로 찍는다. 대상 선택자는 목록으로 적는다. V10은 실제 마우스 좌표로 누른다. `perf`에 일반 주행을 더하고 GPU 동기 시간도 기록한다.
8. 배경 가까운 층은 장소당 2~3종이면 충분하다. 흑백 실루엣 구분이 기준이다.
