# 사이클 1 기술 설계: 상대 비용 충전 + 피버 공 환급

기획: `c1-plan.md`(8절 우선, 채점표 불변). 줄 번호는 `index.html`(HEAD `43b8a83`) 기준이다. 상태: 설계 리뷰 전. **px와 균형 값은 정지 화면과 사전 시뮬레이션에서 계산한 추정이다. 구현 후 12절로 확인한다.**

## 1. 접근 개요

규칙은 두 함수에 모은다. `chargeFever()`가 충전을, `grantFeverBalls()`가 공 지급을 전담한다. 게임 규칙은 연출 상태를 읽지 않는다.

**핵심 결정: `ballCount`는 칸이 터지는 즉시 올린다. 꼬리와 표시 숫자만 공이 도착할 때 올린다.**

| 안 | 판정 |
|---|---|
| 즉시 가산 + 표시 지연(**채택**) | 충돌·칸 색·줄 생성·봇이 늘 같은 진짜 값을 쓴다. 비행 중 일시정지·퇴장·사망에도 유실이 없다. 화면 숫자는 최대 0.46초 동안 실제보다 적게 보이므로 "산다"고 잘못 알리지 않는다 |
| 도착 때 가산 | 피버 종료 직후 공이 덜 온 상태로 큰 칸에 닿아 죽을 수 있다. 전환마다 정산이 필요하고 사전 시험 Q1과도 달라진다 |
| 즉시 가산 + 즉시 표시 | 꼬리가 먼저 늘고 공이 나중에 와서 인과가 뒤집힌다 |

그 밖에 버린 안:
- `InstancedMesh` 비행 공: draw call은 1이지만 첫 피버에 새 셰이더 변형을 컴파일해, 전에 고친 첫 타격 멈춤이 되살아날 위험이 있다.
- 칸 색과 다른 별도 충전 경계: 보이는 색과 규칙이 갈라진다.
- 게이지 클래스: 호출자가 하나라 삭제 테스트를 통과하지 못한다.

## 2. 변경 대상

| 파일 | 구분 | 역할 |
|---|---|---|
| `index.html` CSS 81~101, 210~270 | 수정 | 메가 타이머·옛 게이지 제거, 새 게이지, 콤보·배너·팝업 위치 |
| `index.html` DOM 559~567 | 수정 | `#fever-charge`, `#mega-timer-wrap` 제거. `#fever-fx` 뒤에 `#fever-gauge`, `#charge-pips` 추가 |
| `index.html` 게임 모듈(2783~) | 수정 | 규칙·연출·소리. SB 모듈(703~2758)은 0줄 |
| `tools/play/check-loop.mjs` | 신규 | V1·V2·V5~V11과 되돌리기 자동 검사 |
| `docs/polish/README.md` | 수정 | 결과와 검사 명령 기록 |
| `public/index.html` | 생성물 | `npm run sync:public`(gitignore 대상) |

## 3. 인터페이스

### 3.1 상수 (2807줄 뒤. 되돌리기 지점은 여기 하나)

`FEVER_CHARGE`, `feverCharge` 이름은 `bot.js`가 읽으므로 유지하고 6204줄 선언은 지운다.

| 상수 | 값 | A 값 |
|---|---|---|
| `FEVER_CHARGE` | 12 | 10 |
| `FEVER_TIER_CHARGE` | `[1, 2, 5]`(초록·노랑·주황) | `[1, 1, 1]` |
| `FEVER_BALLS_PER_CUBE` | 2 | 0 |
| `FEVER_BALL_CAP` | 56 | 56(효과 없음) |
| `COMBO_BREAK_CLEARS_FEVER` | `false` | `true` |
| `AFFORD_CHEAP_MAX`, `AFFORD_FAIR_MAX` | 0.35, 0.70 | 같음 |
| `LOOP_FX` | `true` | `false` |

`LOOP_FX`는 비행 공·충전 조각·새 소리·주황 테두리·타격 차등·피버 발동 파티클·`+N`/`MAX`를 끈다. 게이지는 남는다. 규칙 상수와 독립이다.

### 3.2 함수

| 시그니처 | 반환 | 계약 |
|---|---|---|
| `affordTier(hp, balls)` | 0~3 | 기존 함수. 리터럴만 상수로 교체. 칸 색과 충전의 유일한 판정 |
| `chargeFever(n, cube, tier)` | 없음 | 메가 중이면 충전하지 않음. 가득 차면 0으로 비우고 피버 발동 |
| `grantFeverBalls(cube)` | 없음 | 칸당 최대 한 번. 상한 적용, `ballCount` 즉시 가산, 비행 시작. **`cube.ghost`를 세우기 전에 호출** |
| `shownBalls()` | 정수 | `ballCount - flyersInFlight` |
| `settleFlyers()` | 없음 | 비행 공을 즉시 꼬리에 반영. **공을 깎기 전에 호출** |
| `clearLoopFx()` | 없음 | 비행·조각·합계 대기·점멸을 버리고 비행 수를 0으로 한다. `ballCount`와 팔로워 표시는 건드리지 않는다 |
| `updateLoopFx(dt)` | 없음 | 비행·조각·합계·점멸·소리 간격 진행. **`moveFollowingBalls` 직전에 호출** |
| `updateFeverHUD()` | 없음 | 게이지 표시. 상태가 바뀐 프레임만 DOM에 쓴다 |
| `makeCubeTex(kind)` | `CanvasTexture` | `kind`는 `'plain'`, `'stripe'`, `'frame'` |
| `spawnShards(pos, color, n, size = 1)` | 없음 | 기존 무작위 크기에 `size`를 곱한다 |

구현 내부 함수는 `launchFlyer(cube, slot, k)`와 `launchPips(cube, tier, from, n)`이다.

삭제 테스트: `grantFeverBalls`를 없애면 상한과 중복 방지가 두 호출 지점에 복제된다. `settleFlyers`를 없애면 정산이 두 곳에 복제된다. 둘 다 남긴다. 의존 방향은 충돌·칸 루프 → 충전·지급 → 연출 풀이며 역방향 호출은 없다.

## 4. 데이터와 상태

모두 메모리 값이다. 저장 형식과 서버 전송 형식은 바뀌지 않아 마이그레이션이 없다.

```
cube.fed: boolean                       // 풀 생성 때와 spawnCube 때 false
flyers[24] = { mesh, active, t, dur, x0, y0, rz0, slot, side }
pips[10]   = { el, active, t, dur, x0, y0, tx, ty }
followingBalls[i].pulse: number         // 부착 확대, 0~1
flyersInFlight = 0
gain = { n, row, t, max }               // 한 줄 합계 대기
feverMaxShown = false                   // MAX 는 피버당 한 번
gaugeFlash = { from, to, t }
gaugeGeo = null | { x, y0, step }       // 게이지 0번 칸 중심과 칸 간격(px)
countFlashT = 0, tierNoteT = 0, tierNote = ''
attachGap = 0, attachStep = 0
loopStats = { hit: [0,0,0], charge: [0,0,0], fed: 0, balls: 0, capped: 0, dup: 0 }
```

- `loopStats`는 계측 전용이다. 게임 규칙은 읽지 않고 `resetGameState`가 0으로 되돌린다.
  - `hit`: 등급별 직접 파괴 수. `charge`: 메가가 아닐 때 요청한 충전량(넘친 몫 포함).
  - `fed`: 지급을 처리한 칸. `balls`: 더해진 공. `capped`: 상한으로 버린 공. `dup`: 이미 처리한 칸에 다시 들어온 호출.
- 새 연출은 `Math.random()`을 쓰지 않는다. 기존 `showWorldPopup` 안의 호출만 예외다.

## 5. 규칙 구현

### 5.1 직접 파괴, `checkCollisions` 4738~4759

```
tier = affordTier(cube.hp, ballCount)      // 빼기 전. 이 분기에서는 항상 0~2
settleFlyers()
ballCount -= cost; addCombo()
chargeFever(FEVER_TIER_CHARGE[tier], cube, tier)
```
점수·`cubes`·`passedRowId`는 그대로 두고 타격 값만 8.2 표를 쓴다.

### 5.2 무적 파괴, 4697~4717

- 파편 생성 줄 앞에 `if (!cube.ghost && (isMega || cube.wipeT > 0)) grantFeverBalls(cube)`를 넣는다. `isMega`는 함수 첫머리의 기존 값이다.
- 메가가 아닌 무적(부활·실드)은 지급하지 않는다. 피버 때 번지기 시작한 칸(`wipeT > 0`)만 예외로 지급한다.
- ghost 칸은 이미 지급했으므로 점수와 콤보만 기존대로 준다.
- 철큐브도 이 경로라 같은 보상을 받는다. 벽·바·레이저 경로는 수정하지 않는다.

### 5.3 번진 칸

- `popWipedCube`(3642) 첫 줄에서 `grantFeverBalls(cube)`를 부른다. 피버가 끝났는지는 묻지 않는다. 점수·콤보·`cubes`는 주지 않는다.
- 4687줄의 통과 조건을 `!safe && (cube.ghost || (FEVER_BALLS_PER_CUBE > 0 && cube.wipeT > 0))`로 넓힌다. 이미 번지는 칸이 피버 종료 직후 공을 깎거나 죽이는 틈을 막는다. 상수가 0이면 A와 같다.
- 번짐은 1.6유닛 이동 안에 끝나므로 5유닛 뒤의 despawn보다 먼저 터진다.

### 5.4 지급과 충전

```
grantFeverBalls(cube):
  if FEVER_BALLS_PER_CUBE <= 0: return
  if cube.fed: loopStats.dup++; return
  cube.fed = true
  add = max(0, min(FEVER_BALLS_PER_CUBE, FEVER_BALL_CAP - ballCount))
  loopStats 갱신
  if LOOP_FX: 줄 합계에 add 누적, add == 0 이면 gain.max = true
  before = ballCount; ballCount += add
  for k in 0..add-1: launchFlyer(cube, before - 1 + k, k)
  updateFollowingBalls()

chargeFever(n, cube, tier):
  loopStats.hit[tier]++
  if megaBallTimer > 0: return
  loopStats.charge[tier] += n
  from = feverCharge; feverCharge = min(FEVER_CHARGE, from + n)
  launchPips(cube, tier, from, n); gaugeFlash = 새로 찬 칸 범위, 0.45초
  if feverCharge == FEVER_CHARGE: feverCharge = 0; 기존 발동 절차(배너 부제와 진입음만 교체)
  else: 등급별 충전음
  updateFeverHUD()
```
`activateMegaBall`은 꺼진 상태에서 켜질 때만 `feverMaxShown = false`로 한다. 속도와 시간 처리는 그대로다.

### 5.5 상황별 처리

| 상황 | 처리 |
|---|---|
| 콤보 끊김, `resetCombo` 6194 | `if (COMBO_BREAK_CLEARS_FEVER) feverCharge = 0`. 새 판은 5696줄이 이미 0으로 만든다 |
| 부활, `doRevive` | 수정 없음. 공 최소 8, 콤보 0, 게이지 유지. 치운 칸은 지급 없음 |
| 실드 구제 | 수정 없음. `consumeShield`는 두 규칙 함수를 부르지 않는다 |
| 자비, `rowMercyCheck` | 수정 없음. 충전·지급 없음 |
| 메가볼 아이템 | 게이지 값 유지, 부순 칸은 지급. 피버 중 획득은 시간만 4초로 갱신하고 이름은 `FEVER` 유지 |
| 바 침식 | 4896줄 앞에서 `settleFlyers()`, 이후 기존 계산. 게이지 유지 |
| 상한 도달 | 피버 보상만 0. 픽업은 상한 없음. 56을 넘은 공은 깎지 않음 |
| `triggerDeath` | 중복 가드 직후 `clearLoopFx()`. `settleFlyers()`는 금지: 공이 0이라 꼬리가 숨어 결과 화면의 흩날림이 사라진다 |
| `pauseGame`, `resumeGame` | 수정 없음. 새 연출이 모두 게임 `dt`를 쓰므로 멈췄다 이어진다 |
| `goHome`, `resetGameState` | 첫머리에서 `clearLoopFx()` |
| `quitToMenu` | 수정 없음. 제출값은 즉시 가산된 `ballCountPeak`를 쓴다 |

- `shownBalls()`를 쓰는 곳: `updateSizeTier`, `updateBallCountSprite`, `BALLS:`, `updateFollowingBalls`.
- `ballCount`를 유지하는 곳: `ballCountPeak`, `refreshCubeColors`, 모든 판정과 생성.

## 6. 연출 풀

### 6.1 칸 → 꼬리 (월드 좌표)

- 메시 24개. `smallBallGeometry`와 `followingBalls[0].mesh.material` **같은 객체**를 공유해 장착 스킨을 자동으로 따른다. 그림자는 끈다.
- 앞뒤 위치는 머리 기준 상대값(`rz`)이다. 월드에 고정하면 피버 속도에서 공이 화면 뒤로 사라진다.
- 시작점은 이미 휜 `cube.mesh.position`이다. 이후 곡률 보정은 생략한다. 경로가 머리 앞 약 3유닛 안이라 오차가 가로 0.08, 세로 0.04 이하다.
- 0.42초 비행. 같은 칸의 두 번째 공은 0.04초 늦게 나오고 그동안 숨긴다. 총 0.46초 이내다.

```
s = t*t*(3-2t), a = 4*t*(1-t)
x  = mix(x0, 목표x, t^3) + side * 0.7 * a      // 주 공 옆으로 돌아간다. k 짝수 side=-1, 홀수 +1
y  = max(0.25, mix(y0, 목표y, s) + 1.1 * a)    // 도로를 뚫지 않는다
rz = mix(rz0, 목표rz, s) + 1.6 * a
scale = mix(1.25, 1, t);  z = 머리z + rz
```

| 새 공의 꼬리 번호 `slot` | 목표 |
|---|---|
| 0~21 | 실제 자리. `rz = -(0.1 + 0.3*ballScaleCur + 0.12*slot)` |
| 22~29 | 21번 자리. 그 뒤 꼬리 끝은 화면 아래다 |
| 30 이상 | 머리에 흡수. `rz = 0` |

목표 x·y는 그 번호의 팔로워가 켜져 있으면 그 값, 아니면 마지막으로 켜진 팔로워, 그것도 없으면 머리의 값이다.

도착하면 풀에 반납하고 `flyersInFlight--`, `updateFollowingBalls()`를 실행한다. 목표 공은 1.35배에서 0.15초 동안 1로 돌아오고, 공 수가 0.3초 밝아지고, 부착음이 난다. 머리 흡수는 `ballPunch`를 최소 0.10으로 한다. **`updateLoopFx`가 `moveFollowingBalls`보다 먼저라 새 꼬리 공이 같은 프레임에 제자리를 받는다.**

풀이 비었거나 `LOOP_FX`가 꺼졌거나 동작 줄이기면, 비행 수를 늘리지 않고 바로 꼬리에 반영한다.

### 6.2 칸 → 게이지 (화면 좌표)

- `#charge-pips` 안에 `span` 10개를 한 번만 만든다. 9px 사각형이고 칸 색을 따른다. 둥근 공과 구분된다.
- 부순 칸을 `project(camera)`로 px로 바꾼다. k번째 조각은 `min(from + k, FEVER_CHARGE - 1)`번 게이지 칸을 향한다. 개수는 충전량과 같다. 투영이 유효하지 않으면 조각만 생략한다.
- 2차 베지어의 조절점은 `(목표x, 시작y)`다. 옆으로 나간 뒤 화면 가장자리를 따라 올라가므로 앞줄 숫자를 가로지르지 않는다.
- 시간은 `0.34 + 0.02*k`초, 최대 0.42초. JS가 `dt`로 `transform`만 쓴다.
- 게이지 위치는 `gaugeGeo`가 null일 때만 잰다. `startGame`과 `resize`가 null로 만든다.

### 6.3 `+N`과 `MAX`

- 지급마다 `gain.t = 0.12`로 갱신한다. 시간이 0이 되거나 다른 `rowId`의 지급이 오면 한 번 띄운다. `rowId`가 0인 칸은 0.12초 안이면 합친다.
- 글은 `+N`이다. 상한에 막힌 칸이 섞이면 `+N MAX`, 전부 막히면 `MAX`다. `MAX`는 피버당 한 번이다.
- `showWorldPopup(글, '#3dff8a', 1.75)`를 쓴다. 높이 1.75는 `HIT +N` 배지보다 위다.
- 피버 중 크기 단계 이름은 앞줄을 가린다. 그래서 월드 팝업 대신 `#ball-count`에 1초간 `COLOSSUS 46` 형태로 금색 표시한다. 피버가 아니거나 `LOOP_FX`가 꺼지면 기존 팝업이다.

### 6.4 동작 줄이기

- 비행 공과 조각을 만들지 않는다. 새 게이지 칸과 공 수의 밝아짐, `+N`은 유지한다.
- 월드 팝업과 점수 팝업은 이동 없이 표시한다.
- 준비 상태의 맥동과 끝 직전 깜빡임은 고정색으로 바꾼다.
- 타격은 8.2의 A 값을 쓴다.

## 7. 게이지와 HUD

### 7.1 위치: 오른쪽 세로 게이지

| 안 | 장점 | 문제 |
|---|---|---|
| 상단 가로 | 익숙하다 | 시선에서 멀고 조각이 앞줄 숫자를 가로지른다. 이미 메가 타이머·콤보·점수 팝업이 겹치는 자리다 |
| 하단 공 근처 | 공과 가깝다 | 엄지와 홈 표시줄에 가리고, 보상인 꼬리를 덮는다. 토스트(`bottom: 90px`)와 겹친다 |
| **오른쪽 세로(채택)** | 다음 줄을 고르는 높이에 있고, 도로 밖이라 숫자와 꼬리를 가리지 않는다 | 가로형보다 낯설다. 이름과 `7/12` 숫자로 보완한다 |

```
#fever-gauge  data-mode="charge|ready|fever|mega"
  .fg-name    FEVER | MEGA
  .fg-sub     7/12 | BIG HIT! | SMASH!
  .fg-cells   칸 FEVER_CHARGE 개. column-reverse(0번이 맨 아래). 모듈 시작 때 한 번 생성
```

- 전체: `top: 24%`, `right: max(8px, calc(50% - 230px))`, 오른쪽 정렬, `pointer-events: none`. DOM에서 `#fever-fx` 뒤라 피버 테두리보다 위에 보인다.
- 이름: 15px, 900, 자간 1px, 흰색. 보조 글: 12px, 800, `#ffd9a8`. 둘 다 `line-height: 1`, 아래 여백 3px, 검은 그림자 2px.
- 칸 상자: 폭 26px, 높이 `clamp(132px, 23.5vh, 240px)`, 안쪽 여백 4px, 반경 7px. 바탕 `rgba(8,8,24,.78)`, 테두리 1px `rgba(255,255,255,.35)`. 테두리는 높이에 포함된다.
- 칸: `flex: 1`, 간격 3px, 반경 3px.

| 화면 | 상자 x | 이름 시작 y | 칸 상자 y(약) | 칸 높이(약) |
|---|---|---|---|---|
| 320×568 | 286~312 | 136 | 169~303 | 7.5px |
| 390×844 | 356~382 | 203 | 236~434 | 13px |
| 768×1024 | 588~614 | 246 | 279~519 | 16px |

### 7.2 상태

| 모드 | 조건 | 칸 | 보조 글 |
|---|---|---|---|
| charge | 기본 | 찬 칸은 아래 `#ff8a2a`에서 위 `#ff3df0`까지. 빈 칸 `rgba(255,255,255,.13)` | `7/12` |
| ready | 메가가 아니고 남은 칸 ≤ `FEVER_TIER_CHARGE[2]` | 남은 칸에 `#fe8a4c` 2px 테두리와 0.5초 맥동 | `BIG HIT!` |
| fever | 메가 중이고 `feverMegaActive` | 켜진 칸 `ceil(남은 시간 / 4 * 칸 수)`개, `#ff5cf3` | `SMASH!` |
| mega | 메가 중이고 아이템 | 같은 식, `#ffd23f` | `SMASH!` |

- 게이지는 타격 즉시 찬다. 새 칸은 0.45초 동안 흰색이고 조각이 닿을 즈음 제 색이 된다. 점멸은 게임 `dt`로 진행한다.
- fever와 mega의 마지막 1초는 켜진 칸이 `#ff4444`와 원래 색을 초당 4번 오간다.
- mega가 끝나면 `feverCharge`를 다시 그리므로 저장된 충전이 돌아온다.
- `updateUI`의 메가 타이머 블록(5573~5583), `MEGA_BAR_*`, `_megaBarBg`, `megaTimerWrap`, `megaTimerBar`를 지우고 그 자리에서 `updateFeverHUD()`를 부른다. 막대는 항상 하나다.

### 7.3 주변 HUD와 문구

| 요소 | 변경 |
|---|---|
| `#combo-display` | `top`을 130px에서 98px로(안전 영역 더함) |
| 일반 점수 팝업 | 점수 오른쪽 `left: calc(50% + 56px)`, `top: calc(42px + 안전 영역)`, 18px, 글 `'+' + 점수`. 0.7초 투명도 애니메이션만. 새로 띄우기 전에 이전 일반 팝업을 지운다. 기존 난수 1회는 순서대로 소비한다 |
| `#stage-banner .t` | `font-size: min(44px, 9.6vw)`. `NEW RECORD!`가 320·390에서 게이지에 닿지 않게 |
| `#stage-banner .s` | `min(16px, 4vw)`, 자간 `.2em` |
| `#ball-count` 단계 이름 | 17px |

- 피버 배너: `FEVER!` / `CUBES BECOME BALLS`.
- 첫 판 힌트(5610~5612, 저장 키 유지): 1줄 `◀ Swipe = one lane ▶`, 2줄 15px `Bigger smash = more FEVER`, 3줄 13px `Avoid striped red · flick ▲ jump · ▼ drop`. 색 이름을 충전과 묶지 않아 초록·노랑만 나오는 첫 구간에서도 맞다.

## 8. 칸 단서, 타격, 소리

### 8.1 주황 칸

- `makeCubeTex('frame')`: 64px 흰 바탕, 네 변에 두께 8px `#262626` 테두리. 가운데는 비운다. 이방성 필터 최대, 반복 없음. 상수는 `CUBE_HEAVY_TEX`이고 `LOOP_FX`가 꺼지면 `CUBE_PLAIN_TEX`다.
- `paintCube` 4141: 등급 3은 줄무늬, 2는 테두리, 나머지는 민무늬. 모든 칸이 이미 `map`을 가져 셰이더를 다시 컴파일하지 않는다. 피버 안전 칸과 철큐브는 민무늬다.
- 테두리만큼 어두워지므로 등급 2의 `emissiveIntensity`를 0.3에서 0.45로 올린다(`LOOP_FX`일 때).
- 숫자는 칸 위 스프라이트라 가리지 않는다. 칸이 28px이면 테두리 3.5px, 18px이면 2.2px로 추정한다. 흑백에서는 민무늬, 바깥 테두리, 안쪽 사선으로 갈린다.
- 버린 안: 위 화살표(멀리서 사선 줄무늬와 비슷해짐), 가운데 점(작을 때 뭉개짐).

### 8.2 타격 차등

| 등급 | 파티클 | 파편(크기) | 공 펀치 | 흔들림 |
|---|---|---|---|---|
| 초록 | 8 | 4(0.8) | 0.10 | 0.06 |
| 노랑 | 12 | 7(1.0) | 0.18 | 0.10 |
| 주황 | 20 | 12(1.5) | 0.30 | 0.22 |
| A(`LOOP_FX` 끔, 동작 줄이기) | 12 | 6(1.0) | 0.16 | 0.10 |

흔들림은 기존처럼 더하지 않고 대입한다. 피버 발동 때 머리에서 `#ff3df0` 파티클 16개를 뿌리고 `ballPunch`를 최소 0.3으로 한다. 이 둘은 `LOOP_FX`가 켜지고 동작 줄이기가 아닐 때만 한다. 햅틱 차등은 넣지 않는다(선택 항목이고 여기서 실기기 확인이 불가능하다).

### 8.3 소리: `playNotes(주파수, 간격, 파형, 음량)`

| 사건 | 값 |
|---|---|
| 충전 1 | `[523]`, 0.06, sine, 0.05 |
| 충전 2 | `[523, 698]`, 0.06, sine, 0.05 |
| 충전 5 | `[392, 523, 659, 784, 1047]`, 0.05, triangle, 0.06. 여기에 저음 `[98]`, 0.12, sine, 0.14 |
| 공 부착 | `[f, f*1.5]`, 0.03, square, 0.03. `f = 620 * 2^(attachStep/12)` |
| 피버 진입 | 기존 `getMega` + `[262, 392, 523, 784]`, 0.07, sawtooth, 0.045. 충전음은 생략 |
| 피버·메가 종료 | `[523, 392, 262]`, 0.07, triangle, 0.05 |

- 음의 수가 곧 기본 충전 칸 수다.
- 부착음은 0.07초에 한 번 이하다. `attachStep`은 울릴 때마다 0~7로 오르고 0.4초 쉬면 0이 된다. 한 번이 약 0.1초라 부착 발진기는 동시에 4개를 넘지 않는다.
- 충전음은 일반 파괴당 한 번이다.
- 소리 끔은 `playNotes`가 이미 검사한다. 일시정지는 오디오 컨텍스트를 멈춘다.

## 9. 성능 예산

- 추가 draw call: 비행 공 최대 24, 비행 중에만. 새 재질·지오메트리·그림자·셰이더 변형 0. 텍스처 1장.
- 풀은 모듈 시작 때 한 번 만든다. 새 매 프레임 경로에서 `new`, 배열·객체 리터럴, `querySelector`, 클로저를 만들지 않는다.
- 예외: 조각이 나는 동안 `transform` 문자열을 프레임당 최대 10개 쓴다. `+N`은 기존 팝업 DOM을 줄당 1개 만든다. 소리 노드는 기존 방식대로 사건마다 만든다.
- 게이지 DOM은 모드·켜진 칸·점멸·깜빡임 위상이 바뀔 때만 쓴다.

## 10. 실패와 경계

| 상황 | 처리 위치 | 보이는 결과 |
|---|---|---|
| 번지는 칸에 직접 닿음 | 5.2, `fed` | 공은 한 번, 점수는 기존대로 |
| ghost 칸에 직접 닿음 | 5.2 조건 | 점수만 |
| 비행 중 일반 파괴나 침식 | `settleFlyers` | 꼬리와 숫자가 먼저 맞춰진 뒤 줄어듦 |
| 비행 중 픽업 | 별도 처리 없음 | 둘 다 더해짐 |
| 비행 중 사망·퇴장·새 판 | `clearLoopFx` | 잔상 없음 |
| 번짐 대기 중 사망·퇴장 | 지급하지 않음 | 끝난 판에는 보상 없음 |
| 비행 풀 고갈 | `launchFlyer` | 공 수와 꼬리가 즉시 맞음 |
| 피버 발동과 같은 프레임에 다른 칸도 맞음 | 기존 비무적 판정 유지 | 충전·지급 없음. A에도 있는 드문 경계 |
| 게이지 DOM 없음 | `updateFeverHUD` 조기 반환 | 규칙은 계속 동작 |
| 화면 크기 변경 | `gaugeGeo = null` | 다음 조각부터 새 위치 |
| 소리 끔, 오디오 없음 | `playNotes` | 무음 |

## 11. 구현 순서

각 단계 끝에서 `npm run check`와 `sim.mjs` 6정책 5판의 페이지 오류 0을 확인한다. **모든 단계가 단독으로 실행되는 상태여야 한다.**

1. **규칙 틀, A 값**: 3.1 상수, `chargeFever`, `grantFeverBalls`, `fed`, `loopStats`를 A 값과 `LOOP_FX = false`로 넣는다. A와 판 결과가 완전히 같아야 한다.
2. **규칙 값 적용**: 3.1의 규칙 값으로 바꾸고 시드 1~300을 돌린다. 이 단계의 공은 비행 없이 즉시 붙는다.
3. **게이지와 HUD**: 7절. 옛 막대 두 개 제거.
4. **비행 공**: `LOOP_FX = true`, `shownBalls`, 정산과 정리, `+N`/`MAX`.
5. **나머지 피드백**: 충전 조각, 주황 테두리, 타격, 소리, 문구, 동작 줄이기.
6. **검사와 기록**: `check-loop.mjs`, 전체 검사, `npm run sync:public`, README.

**튜닝**은 시드 1~300에서 기획 5절의 순서와 2절의 허용 범위로만 한다. 사전 시험 Q1(120판)은 1·2번 항목 기준을 모두 넘지만, 2c가 약 1.39로 기준 1.35에 가깝다. 2c가 미달이면 주황 5→6을 먼저 시험한다. 값을 확정한 뒤 채점 시드 301~900을 한 번만 돌린다.

## 12. 검증

`node tools/play/check-loop.mjs <mode> <후보.html> [A.html]`. 실패가 하나라도 있으면 종료 코드 1이다. `lib.mjs`, `fastclock.js`, `bot.js`를 재사용한다. `window.__T`로 게임 모듈의 함수 선언을 감싸 제품 카운터와 **따로** 센다.

| 조건 | 모드와 절차 |
|---|---|
| V1 | `audit`, 6정책 × 시드 1~20(120판). ① `chargeFever`를 감싸, 호출 시점의 칸 재질 색을 `AFFORD_COLORS`와 대조하고 기대 충전 1/2/5와 실제 변화량을 비교한다(메가 중은 0, 넘친 몫은 버림). ② `grantFeverBalls`를 감싸 증가량을 `max(0, min(2, 56 - 이전 공))`과 비교한다. ③ `spawnCube`를 감싸 칸에 일련번호를 붙이고 같은 번호의 두 번째 증가가 0인지 본다. ④ 무적 직접 파괴와 `popWipedCube`를 따로 세어 `loopStats.fed`와 맞춘다 |
| V2 | `audit`: `popWipedCube` 전후의 점수·콤보·`cubes` 차이 0. 무적 중 `feverCharge` 증가 0 |
| V3, V4 | A와 후보를 `sim.mjs`로 돌리고 `agg.mjs 301-900`으로 비교 |
| V5 | `audit`: 매 틱 `score < floor(220 * gameTimer + 100)`이면 레일 미접촉으로 판정. 판별 최대 `score/t` 기록. `git diff`로 SB 모듈·`functions/`·`firestore.rules` 변경 0줄 확인 |
| V6 | `states`: 상황마다 변수를 직접 놓고 실행한다. 비행 중 일시정지 30틱(위치 불변)과 복귀, 퇴장, 재시작, 사망 뒤 `doRevive`, 실드, 콤보 만료, 메가 획득, 공 55·56·60, 번짐 중 피버 종료. 정착 뒤 비행 수 0, 표시 수 = `ballCount`, 주행 중 꼬리 수 = `min(공 - 1, 30)`인지 본다 |
| V7 | `audit`: 매 틱 끝에 `feverSafe` 칸을 기록하고, 그 색으로 칠한 칸에 의한 `triggerDeath`가 0인지 본다. `states`: 등급 3 칸의 재질이 `CUBE_HAZARD_TEX`인지 확인 |
| V8 | 모든 모드와 `tour.mjs`의 `errors`가 빈 배열 |
| V9 | `perf`: `fastclock.js` 주입 전에 실제 `performance.now`를 `__realNow`로 저장한다. 렌더를 켠 피버 240프레임을 A와 후보 교대로 3회 재서 프레임당 중앙값을 비교한다(1.3배 이하). 10판 뒤 `renderer.info.memory`, `scene.children.length`, 풀 DOM 수 증가 0 |
| V10 | `layout`: 세 화면에서 게이지 네 모드를 모두 본다. 최장 글(`12345`, `BALLDOZER 56`, `99 COMBO x3.0`, `NEW RECORD!`, `CUBES BECOME BALLS`, `+186`, 코인 `999`, `★ +1234 m`)을 넣고 사각형 교차 0, 게이지 잘림 0 |
| V11 | `layout`을 `reduced: true`로 실행. 활성 비행 공과 조각 0, 게이지 칸 수와 `+N` 존재, 팝업 이동 애니메이션 없음 |
| V12 | `tour.mjs`의 메뉴·모달을 A와 비교. `npm run check`를 A와 후보에서 비교. `sync:public` 뒤 두 파일의 바이트 일치 |
| 되돌리기 | `rollback`: 후보 사본에 3.1의 A 값을 넣고 6정책 × 20시드의 판 결과 JSON이 A와 완전히 같은지 확인 |

- 소리: `audit`에서 `playNotes` 인자를 기록해 등급별 음 수 1/2/5와 부착음 간격 0.07초 이상을 확인한다. 청감은 미확인으로 남긴다.
- 화면: `film.mjs` 연속 프레임과 흑백 변환본을 본다. 기존 팝업과 배너의 CSS 애니메이션은 실시간이라 가상 시계 녹화와 어긋날 수 있다. 등장 순서는 실시간 녹화로도 확인한다.

## 13. 수용 기준 대응

| 기획 3절 필수 | 설계 |
|---|---|
| 1 게이지, 4 한 방 전, 5 피버 중 | 7.1, 7.2 |
| 2 인과 연결 | 6.2 |
| 3 큰 칸 표시 | 8.1 |
| 6 칸이 공이 된다 | 5.4, 6.1, 6.3 |
| 7 소리, 8 타격 | 8.3, 8.2 |
| 9 배너, 10 힌트 | 7.3 |
| 11 동작 줄이기 | 6.4 |
| 2절 규칙표와 8절 추가 규칙 | 5절, 10절 |
| V1~V12 | 12절 |

## 14. 결정 기록과 되돌리기

| 결정 | 근거와 대가 |
|---|---|
| `ballCount`는 즉시, 표시는 도착 때 | 1절 |
| 오른쪽 세로 게이지 | 7.1. 익숙함을 일부 포기하고 시선과 가림을 우선했다. 3번 채점에서 게이지를 찾지 못하면 다음 수정에서 상단 가로로 바꾼다 |
| 비행 공은 일반 메시 24개 | 셰이더 멈춤 위험을 피하는 대신 draw call이 는다. V9로 확인 |
| 번지는 칸은 비무적 공을 통과시킴 | "피버가 끝난 뒤 터져도 공을 준다"를 지키는 최소 판정 변경 |
| 새 연출은 게임 `dt`로 진행 | 일시정지와 재현 가능한 녹화 |

- **규칙만 되돌리기**: 3.1의 규칙 상수를 A 값으로 바꾼다. **연출만 끄기**: `LOOP_FX = false`. **전체**: 해당 커밋을 revert한다. 저장 데이터가 바뀌지 않아 복구 절차는 없다.
- 미확인: 실제 사람의 이해도·재미·청감, 실기기 GPU, 실제 결제 부활.

## 15. 설계 리뷰 반영 (이 절이 앞 절보다 우선)

판정 "수정 후 PASS". 아래를 확정한다.
1. **게이지 높이** `clamp(120px, 20vh, 200px)`. `layout` 검사에 도로 숫자 교차를 넣는다: 공을 양 끝 차선, 곡률 ±최대, 시야각 60도와 최고 속도 값으로 놓고 앞 4~20유닛 줄의 숫자 사각형과 게이지(이름 포함)의 교차 0. 교차하면 게이지를 위로 올리거나 줄인다.
2. `grantFeverBalls` 첫머리에 `if (gameState !== 'playing') return;`.
3. 값 확정은 5단계가 끝난 `LOOP_FX = true` 최종본으로 시드 1~300을 다시 돌린 뒤 한다. 그다음 301~900을 한 번 채점한다.
4. 단계 이름은 `이름 + ' ' + shownBalls()`를 매번 조합(16px). `MAX`를 이미 띄운 피버에서 합계 0이면 아무것도 띄우지 않는다. 공 수 밝아짐은 `#63f8cf` → `#ffffff` → 원래 색.
5. `clearLoopFx()`는 `followingBalls[i].pulse`와 크기, `countFlashT`, `tierNoteT`, `attachStep`도 되돌린다.
6. 충전 조각이 오른쪽 두 차선의 숫자를 가리면 9px → 6px.
7. `loopStats`는 제품 코드에 넣지 않는다. 검사는 함수를 감싸 따로 센다(④는 `cube.fed` 전후 비교).
8. `ready` 보조 글은 `BIG HIT!`(칸으로 남은 수가 읽힌다).

## 16. 두 번째 채점 뒤 표시·소리 수정 (앞 절보다 우선)

근거: [c1-plan.md 9.3](c1-plan.md)의 감점과 화면. **규칙, 난수 호출 수와 순서, 시드별 판 결과는 바꾸지 않는다.** 그래서 1·2번 봇 점수(시드 901~1500)는 그대로 유효하다. 상한에서의 정체(감점 1)와 1e(감점 2)는 규칙 문제라 다음 규칙 사이클로 넘긴다.

1. **피버 끝의 위험을 미리 보인다.** 원인: 철 칸은 피버 중 부술 수 있는데도 늘 빨간 X라, 끝난 뒤 죽는 철 칸과 똑같이 보인다. 피버 중 닿을 철 칸(`feverSafe`)은 안전색으로 칠하고 X를 끈다. 피버가 끝난 뒤 닿을 철 칸만 빨간 X로 남긴다. 경계와 보수적 여유는 일반 칸과 같다. V7(안전색으로 칠한 칸에서 사망 0)의 대상에 철 칸을 넣는다.
2. **끝나는 신호.** 마지막 1초에 게이지 보조 글을 `ENDING!`(경고색)으로 바꾸고, 짧은 음 3개를 1.0·0.67·0.33초 전에 낸다. 끝나는 순간의 하강음은 유지한다.
3. **상한에서 거짓말하지 않는다.** 공이 상한 이상이면 배너 부제는 `BALLS FULL · FREE SMASH`, 피버 중 게이지 보조 글은 `BALLS FULL`. 상한 미만이면 지금 문구. `MAX` 팝업은 피버마다 한 번을 유지한다.
4. **게이지 문구.** `n/12`를 항상 보인다. 한 방이면 차는 상태에서는 그 아래 줄에 견본 칸과 지시를 쓴다: `HIT ORANGE` · `HIT YELLOW+` · `HIT ANY`. `BIG HIT!` 계열은 없앤다. 줄이 늘어난 만큼 칸 높이나 위치를 조정해 기존 `layout` 검사(도로 숫자와 교차 0)를 지킨다.
5. **충전량.** 칸을 부순 뒤 0.6초 동안 `n/12` 옆에 `+1`·`+2`·`+5`를 그 칸 색으로 보인다. 발동시킨 타격도 보인다.
6. **팝업이 숫자를 덮지 않는다.** 위치 후보는 가까운 길가 쪽 옆, 반대쪽 옆, 공 위 순서다. 보이는 모든 칸 숫자(탑의 앞면 숫자 포함)·내 공 수·HUD와 겹치지 않는 첫 자리를 쓰고, 없으면 그 팝업을 숨긴다. `+N`과 `−N` 사이는 4px 이상 띄운다.
7. **스테이지 문과 게이지.** 게이지 이름·글·칸을 어두운 판 하나로 감싸고, 문의 기둥과 빔은 화면에서 게이지와 겹치는 동안 불투명도 0.2로 흐린다.
8. **하얀 조각.** 피버 중 줄이 터질 때 나오는 흰 입자의 출처를 찾아, 공과 헷갈리지 않는 색(부서진 물체의 색)으로 바꾸거나 작게 한다.
9. **탑의 두 숫자.** 위아래로 쌓인 칸은 바닥을 구를 때 아래 칸만 맞는다. 지금 부딪힐 층의 숫자는 그대로, 다른 층의 숫자는 70% 크기와 60% 불투명도로 줄인다. 위 칸이 내려오거나 함께 맞는 경우가 코드에 있으면 이 항목은 하지 않고 보고한다.
10. **발동 소리.** 발동시킨 칸의 등급 음(초록·노랑·주황)을 먼저 내고 팡파르는 0.18초 뒤에 시작한다.
11. **피버 소리 밀도.** 측정된 과밀의 주원인은 0.25초에 7번까지 겹치는 코인 음(이득 0.12)과 같은 높이로 두 번씩 나는 번짐 음이다. 코인 음은 0.12초에 한 번, 피버 중 이득 0.05로 줄인다. 번짐 음은 거리마다 하나로 합친다. 공 부착음은 한 음으로 한다. 목표: `sound.mjs` greedy·cheap 시드 1~3에서 1초 최대 14음 이하, 동시 이득 합 0.8 이하(A 25음, 1.31). 등급별 파괴음의 구분은 유지한다.

**검증**: c56c542와 시드 1~20 × 6정책 판 동일(난수 호출 수 포함), audit·states·layout·rollback 통과, 위 항목마다 되돌리면 실패하는 검사, 9.2의 perf 기준 통과. 동작 줄이기에서 새 움직임 없음.
