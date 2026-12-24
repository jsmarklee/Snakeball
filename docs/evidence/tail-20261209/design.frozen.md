# r2 설계 — 꼬리를 머리 길 위에 놓기 (rev2)

**기준.** `01_plan.md` rev2를 따른다.
- BASE: 설계 동결 시점의 `wt2` HEAD 커밋. 커밋 해시와 index.html SHA256을 meta.json에 기록한다.
- CAND: BASE 위에 얹은 커밋 1개.
- 줄번호는 모두 BASE 기준이다.

## 0. 접근 개요
**방식: 머리 위치 기록을 길 좌표로 색인한다.**
- 기록의 색인을 "프레임 순번"에서 **길 좌표 u(누적 전진 거리)** 로 바꾼다.
- 꼬리 공 i는 u_head − d_i 지점의 머리 (x,y)를 선형 보간해, 그 자리에 그대로 놓는다(lerp 없음).
- Z는 지금 식을 한 글자도 바꾸지 않는다.
- 정상 주행에서는 공 i가 "머리가 Z_i를 지날 때의 X/Y"에 놓인다. 그래서 길 편차가 0이 되고, 지연 거리 d_i가 주사율과 무관해진다.

**전진 0·후퇴 구간의 대체 동작.**
- 틱당 Δz가 0.5·12·dt보다 작으면 u를 12·dt만큼 전진시킨다.
- 그러면 S6과 밀려남(hit-back) 구간에서도 꼬리가 12 u/s로 흘러 머리 차선으로 모인다. 멈추거나 겹치지 않는다.

**버린 대안.**
| 대안 | 버린 이유 |
|---|---|
| ① 3D 호 길이 색인 | 전진 0에서 길이 접혀 공이 겹친다(S6 위반). Z 간격도 바뀐다 |
| ② 순수 Z 색인 | 전진 0에서 꼬리가 옛 차선에 멈춘다(S6 위반) |
| ③ 프레임을 초로 환산 | 속도에 따라 길 편차가 생긴다 |

**모듈 관점(codebase-design).**
- 꼬리 모듈의 인터페이스는 기존 `resetFollowerTrail()`·`moveFollowingBalls(dt)` 두 개 그대로다. 길 좌표·링 버퍼·보간은 모두 그 안에 숨긴다(깊은 모듈, 지역성).
- 링 버퍼는 삭제 테스트를 통과한다. 지우면 꼬리가 길을 잃는다.
- 프로브는 서빙 복사본에만 붙는 어댑터(테스트 seam)다. 저장소에는 들어가지 않는다.

## 1. 코드 변경 (index.html만, 이 범위만)
**허용 범위(BASE 줄번호).** 그 밖의 바이트는 모두 같아야 한다.
- 5174–5175: `snapToTrail` 주석과 대입 2줄을 삭제한다. 꼬리가 항상 길 위에 놓이므로 필요 없어진다.
- 5181–5234: 위치 기록과 `moveFollowingBalls` 전체를 교체한다.
- 이름·인자·호출부(5114, 5719, 6613)는 그대로 둔다.

**상수·상태 (5181 자리)**
```
const TRAIL_CAP = 128;                    // MASK = 127
const TRAIL_MIN_SAMPLE_DU = 0.05;
const TRAIL_FLOOR_SPEED = INITIAL_SPEED;  // 12 u/s
const trailU = new Float64Array(TRAIL_CAP), trailX = new Float64Array(TRAIL_CAP), trailY = new Float64Array(TRAIL_CAP);
let trailNewest = 0, trailLen = 0, trailLastZ = 0, trailLive = false;
function resetFollowerTrail() { trailLive = false; }
```

**moveFollowingBalls(dt)** — 이 순서 그대로 구현한다. 매 틱 메모리 할당은 0이다.
1. `!followingBalls[0].active`이면 `trailLive=false`로 두고 반환한다(기존과 같다).
2. hx, hy, hz를 `mainBallGroup.position`에서 읽는다.
3. 기록을 갱신한다.
   - `!trailLive`이면 버퍼를 다시 연다.
     - newest=0, len=1, U[0]=0, X[0]=hx, Y[0]=hy, lastZ=hz, live=true
   - 그 밖의 경우:
     - `dz=hz−lastZ; lastZ=hz; du = dz >= 0.5*TRAIL_FLOOR_SPEED*dt ? dz : TRAIL_FLOOR_SPEED*dt; uNow=U[newest]+du`
     - **덮어쓰기 조건(rev2):** `len>=2 && U[newest]−U[(newest−1)&MASK] < TRAIL_MIN_SAMPLE_DU`이면 newest 칸에 (uNow,hx,hy)를 덮어쓴다.
     - 아니면 `newest=(newest+1)&MASK; len=min(len+1,CAP)`으로 한 칸 넘긴 뒤 기록한다.
4. 공 i=0..29를 `fb.active`가 거짓일 때까지 돈다.
   - 뒤로 걷는 포인터 k(시작값 newest)와 steps(시작값 0)는 공 사이에서 이어서 쓴다.
   - `d=0.1+0.3*ballScaleCur+0.12*i; uT=U[newest]−d`
   - `while (steps<len−1 && U[k]>uT) { k=(k−1)&MASK; steps++; }`
   - `U[k]>uT`이면 (X[k],Y[k])를 쓴다.
   - 아니면 `k1=(k+1)&MASK; span=U[k1]−U[k]; f=span>1e-9?(uT−U[k])/span:1;`로 x, y를 선형 보간한다.
   - `pos.x=x; pos.y=y; pos.z = mainBallGroup.position.z - 0.1 - 0.3 * ballScaleCur - 0.12 * i;`
   - pos.z 식은 BASE 5232와 같은 문자열이다.

**용량 증명(rev2).**
- 한 칸을 넘기는 시점은 직전 구간 U[newest]−U[newest−1]이 0.05 이상일 때뿐이다. 그래서 newest를 뺀 모든 구간은 0.05 이상이다.
- 필요한 길이 d_max = 0.1 + 0.3·1.7(시각 상한) + 3.48 = 4.09다.
- 필요한 칸 수는 4.09/0.05 + 2 = 84 이하로, 128보다 작다.
- 30/60/120Hz에서는 Δu가 0.1 이상이라 덮어쓰기가 일어나지 않는다.

**바꾸지 않는 것.**
- 충돌·점수·경제·콤보·피버·속도
- `Math.random` 호출(신규 0)
- 조향·카메라·FOV
- 스킨(6370), 굴림(6651), 사망 흩뿌리기(5748, 6717)
- 꼬리 개수 규칙(5170)
- script #1, functions/, rules

**실패·엣지 처리.** 모두 `moveFollowingBalls` 계층에서 처리한다.
| 상황 | 처리 | 보이는 결과 |
|---|---|---|
| 새 판·부활·꼬리 재등장 | 버퍼를 다시 열어 머리 X에 일직선 배치 | 날아드는 공 없음 |
| 판 중간에 공 추가 | 그 틱의 길 위 위치에 놓음 | 제자리에 생김 |
| 밀려남(Δz<0) | u를 바닥 속도로 전진 | 꼬리 모양 유지 |
| dt=0 | 덮어쓰기, 또는 span 가드 f=1 | NaN 없음 |
| 기록보다 뒤 | 가장 오래된 칸 값 사용 | 일직선 |

## 2. 사전 계산 (60Hz, 틱 양자화 +1/60 s 포함)
**재정렬 시간 T.**
- T = 0.095 (차선 이동 시간) + d_29/v + 0.017.
- d_29 = 0.1 + 0.3·s + 3.48.
- 무적 상태에서도 공을 주우면(index.html ~4914) 공 수와 크기 단계가 바뀐다. 그래서 s를 1.36·1.48·1.7 세 경우로 계산한다.

| v | s=1.36 (31–37개) | s=1.48 (38개 이상) | s=1.7 (상한) | BASE (31개) |
|---|---|---|---|---|
| 12 | 0.444 | 0.447 | 0.453 | ≈2.1 |
| 12.4 (조향 시점) | 0.433 | **0.437** | 0.441 | ≈2.1 |
| 28 / 45 | 0.255 / 0.200 | 0.257 / 0.200 | 0.258 / 0.202 | — |

**기준별 예측.**
- **B:** 최악이 0.453 s로 0.5 s 안이다. 공이 N개일 때 후보 T = 0.095 + (0.1+0.3s+0.12(N−2))/v이고, BASE는 4(N−1)/60 + 0.095다. 2개 이상이면 언제나 후보가 짧다.
- **A:** 이웃 사이 Δz = 0.12이고, |Δx| ≤ 0.10, |Δy| ≤ 0.18이다. 3D 거리는 0.12–0.24로 모든 한도 안이다.
- **C:** 하네스가 독립적으로 다시 구성한 값이며, 구현이 맞는지 확인하는 용도다. 예측은 |r| < 1e-6이다.
- **C 제외 비율(기대값):**
  - 리셋 1회당 제외량은 Σ d_i/12로, 꼬리 7개면 약 0.44 공·초, 15개면 약 1.55 공·초다.
  - 시드 1개의 S1–S5 전체 공·초는 약 957이고, 제외량은 약 10(시작 6회 + S5의 리셋 3회 + 밀려남)이다.
  - 합산하면 **약 1–2%** 로 예상한다. 문턱은 15%다.
- **D (주사율 간 직접 비교):**
  - D1 — 후보는 λ_i = d_i(주운 공 때문에 크기 단계가 달라지면 0.036 이내로 차이). BASE는 λ = v·4(i+1)/Hz라서 30Hz 값이 120Hz 값의 4배다.
  - D2 — 꼬리의 꺾임점이 틱과 어긋나서 생기는 시간 보간 오차가 최대 10·dt/4이다. 30Hz에서 0.083이고, 크기 차이 0.03을 더하면 0.113 이하다. BASE는 공 3의 지연이 0.53 s(30Hz)에서 0.13 s(120Hz)까지 벌어져 |Δ|가 약 1로 실패한다.
- **E:** 점프 정점 Z 오차는 Δz/2 ≤ 0.2다.
- **S6:** T ≤ 0.453 s이고, 이웃 거리는 0.12 이상이다.
- **성장감:** 직진 정상 상태에서 두 빌드의 꼬리가 비트 단위로 같으므로 면적비는 1.000이다.

## 3. 하네스 명세 (`r2/harness/run.mjs`, 이전 회차 구조 재사용)
**브라우저·네트워크.**
- system Chrome을 `headless:true`로 띄운다. Playwright는 ThreadMaze node_modules의 것을 쓴다.
- three r160은 로컬 파일(이전 THREE_LOCAL)로 라우팅하고, 나머지 요청은 모두 abort한다.
- DPR 1, `reducedMotion:'no-preference'`. 수치 측정 런은 430x830이다.

**H0 init script** — `addInitScript`로 넣는다. 두 빌드가 같은 파일을 쓰고, SHA를 기록한다.
- 난수: `Math.random`을 mulberry32(시드)로 바꾸고 `__rngCalls`로 호출 수를 센다.
- 시계:
  - 가상 시각 vt를 쓴다. `performance.now = T0 + vt`, `Date.now = 1765152000000 + vt`.
  - 인자 없는 `new Date()`는 Date.now를 따른다.
  - rAF·cancelAF는 큐로 만든다.
  - setTimeout/setInterval/clear*는 가상 타이머 힙으로 바꾼다. 실행 순서는 (due, seq)다.
- 스텁:
  - AudioContext는 무음 Proxy다(`then`은 undefined, `currentTime`은 vt/1000).
  - `media.play`는 resolve, `navigator.vibrate`는 true를 돌려준다.
  - fetch는 reject, XHR.send와 WebSocket은 throw, sendBeacon은 false를 돌려준다.
- localStorage: clear한 뒤 `{sb_hintSeen_v3:'1', sb_hintSeen_v4:'1'}`만 넣는다.
- `__h.step(n, hz)` (async): 틱마다 아래를 순서대로 한다. 결과로 스냅과 틱별 실소요 시간을 돌려준다.
  1. vt = tick·1000/hz로 둔다.
  2. 기한이 된 타이머를 실행한다(틱당 최대 1000개).
  3. `__sbProbe.pre()`를 부른다.
  4. rAF 큐를 비우며 실행하고, 실제 시계로 소요 시간을 잰다.
  5. `snap()`을 찍는다.
  6. MessageChannel로 한 번 양보한다.

**부팅.**
1. goto → networkidle → 실제 500 ms 대기.
2. `SB.canShowRewardedAd=()=>true`로 바꿔 부활 화면이 뜨게 한다.
3. 모달을 숨긴다.
4. step 60.
5. `#tap-to-play`를 클릭하고 `playing`을 확인한다. 이 시점이 vt0이다.

**입력.**
- CDP `Input.dispatchKeyEvent`로 keyDown과 keyUp을 보낸다. L=ArrowLeft, R=ArrowRight, J=ArrowUp.
- 예정 시각 이후 첫 틱이 돌기 전, 배치 경계에서 await로 보낸다.

**프로브 패치 P** — 두 서빙 복사본의 `// Start render loop` 바로 앞에 같은 텍스트를 넣는다. 앵커가 정확히 1회가 아니면 중단한다.
```
// __SB_PROBE__ served copies only
window.__sbProbe = (() => { let freeze = false, shield = false; const v3 = (p) => [p.x, p.y, p.z];
  return {
    pre() { if (freeze) velocity.z = 0; if (shield && gameState === 'playing') invulnTimer = Math.max(invulnTimer, 5); },
    snap() { return { gs: gameState, sc: score, bc: ballCount, rc: runCoins, cb: combo, cl: currentLane, nl: nextLane,
      pz: playerWorldZ, h: v3(mainBallGroup.position), v: v3(velocity), mt: megaBallTimer, it: invulnTimer,
      cbr: cubesBrokenThisRun, bsc: ballScaleCur, rng: window.__rngCalls,
      cubes: cubes.map((c, i) => c.active ? [i, c.hp, c.type, c.mesh.position.x, c.mesh.position.z] : null).filter(Boolean),
      walls: walls.map((w, i) => w.active ? i : -1).filter((i) => i >= 0),
      bars: bars.map((b, i) => b.active ? i : -1).filter((i) => i >= 0),
      coins: coinItems.map((c, i) => c.active ? i : -1).filter((i) => i >= 0),
      cam: [...camera.projectionMatrix.elements, ...camera.matrixWorldInverse.elements, camera.near],
      tail: followingBalls.map((f) => [f.mesh.position.x, f.mesh.position.y, f.mesh.position.z, f.mesh.visible ? 1 : 0]) }; },
    setBalls(n) { ballCount = n; updateFollowingBalls(); updateUI(); },
    setFreeze(on) { freeze = !!on; }, setShield(on) { shield = !!on; },
    kill() { triggerDeath(); }, decline() { declineRevive(); }, mega() { activateMegaBall(); },
    revive() { clearInterval(reviveInterval); clearInterval(reviveShopWatch); reviveShopWatch = null;
      document.getElementById('revive-screen').style.display = 'none'; doRevive(); },
    restart() { clearInterval(reviveInterval); clearInterval(reviveShopWatch); reviveShopWatch = null; startGame(); } }; })();
```

**해시.**
- `full` = sha256(snap).
- `game` = sha256(snap에서 tail을 뺀 것). cam이 들어 있어 카메라가 바뀌지 않았는지도 함께 확인된다.
- `vis` = 보이는 꼬리 공 수.
- `bc` 변화 목록(tick, 값)은 런마다 `bcChanges`로 보고한다.

**meta.json에 기록하는 것.**
- BASE/CAND 커밋 해시.
- src·served 파일의 SHA256 4개.
- P·H0의 SHA.
- 패치 동일성: `diff -u src served`에서 `---`, `+++`, `@@` 줄을 뺀 본문 SHA가 두 빌드에서 같아야 한다. 다르면 중단한다.

**시나리오.**
- 시각은 탭 이후 가상 ms다. 기본 60Hz, 시드는 {101, 202, 303} 세 개다.
- `setBalls(N)`은 500 ms에 부른다.
- 무적(shield)은 S5를 뺀 모든 시나리오에서 켠다. 무적이어도 공을 주우면 bc가 늘어나며, 이 변화는 bcChanges에 남긴다.

| ID | N | 입력(ms) | 끝 | 용도 |
|---|---|---|---|---|
| S1 | 8, 16 | L@1500 | 6000 | A,B,C,F, 정상 상태 [4100,6000] |
| S2 | 25, 31 | L@1500 · mega()@5500 · R@5800 | 7500 | A,B,C,D,F, 정상 상태 [4100,5490], G |
| S3 | 31 | R@1500,1650 · L@2800,2950,3100,3250 · R@4400,4550,4700,4850 | 6500 | A,C,D,F,G |
| S4 | 31 | J@1500 | 4000 | A,C,E,F,G |
| S5 | 16 | L@1500 · R@2500 · 아래 사건 순서 | — | A,C,F |
| S6 | 31 | setFreeze(true)@1500 · L@2500 · R@3500 · J@4500 · L@5500 · R@6500 · J@7500 | 8500 | S6, F |
| S0 | 31 | 750 ms마다 mulberry32(7)로 뽑은 {L, R, J, 없음} 고정 목록 | 60000 | H, F |

**S5 사건 순서 (rev2: 단계마다 상태 가드).**
- 3000 ms에 아직 `playing`이면 kill()을 부른다.
- D1: gs가 처음 `playing`을 벗어난 틱. 이때 gs가 `revive`여야 하고, 아니면 하네스 오류다.
- D1+500에 gs가 `revive`이면 revive()를 부른다.
- R1(부활 틱)+2500에 gs가 `playing`이면 kill()을 부른다.
- D2: R1 이후 gs가 처음 `playing`을 벗어난 틱(자연사 포함).
- D2+500에 restart()를 부른다. revive·result 어느 상태에서든 동작한다.
- 재시작 후 2000 ms에 gs가 `playing`이면 kill()을 부른다.
- D3: 재시작 이후 처음 `playing`을 벗어난 틱.
- D3 다음 틱에 gs가 `revive`이면 decline()을 부른다.
- 그 뒤 gs가 `result`인 상태로 1000 ms를 진행한다. `result`가 아니면 하네스 오류다.

**D 측정 런.** S2-31과 S3을 30Hz·120Hz에서도 같은 ms 일정으로 돌린다.
- 틱 수가 다르면 난수 소비가 달라져 Hz마다 월드가 다르다.
- 그래서 D는 런 안에서 계산한 거리·시간 프로필만 서로 비교한다.

**A/A 관문.**
- 모든 조합(빌드, 시나리오, N, 시드, Hz)을 2회씩 돌린다. 틱별 `full` 해시가 100% 같아야 하며, 어긋나면 채점 무효다.
- 게임을 고치기 전(슬라이스 1)에 BASE끼리 먼저 검증한다.

**측정 정의.** 모두 node에서 원시 jsonl로 계산한다.
- **공통:** `gs==='playing'`인 틱과 `vis` 공만 대상으로 한다.
- **C 적격 표본:**
  - Z_i가 마지막 리셋(판 시작·부활·재시작·tail[0] 꺼짐→켜짐) 이후의 머리 기록 안에 있어야 한다.
  - 그 지점부터 지금까지 모든 틱에서 Δz ≥ 6·dt여야 한다.
  - r_i = X_i − interp(Z_i에서의 머리 x)이고, y도 같은 방식으로 구한다.
  - 제외 비율 = 60Hz S1–S5 × N변형 × 3시드 **전체를 합친** 제외 표본 수 ÷ 전체 표본 수.
- **D1 지연 거리 λ:**
  - 머리가 차선 중간(x0 ± 0.5)을 지나는 시각 t_h를 틱 사이 선형 보간으로 구한다.
  - 공 i가 같은 x 값을 처음 지나는 시각 t_i도 같은 방식으로 구한다.
  - λ_{c,i} = 머리 z(t_i) − 머리 z(t_h). 머리 z는 시간 보간으로 구한다.
  - Hz 쌍(30-60, 60-120, 30-120)마다 같은 (시나리오, 시드, 통과 번호 c, 공 i)끼리 비교한다. 두 런 모두에 있는 공만 쓴다.
  - 통과 횟수가 런마다 다르면 미측정으로 처리한다.
- **D2 프로필:**
  - S2-31의 첫 조향만 쓴다. t=0은 머리가 차선 중간을 지나는 시각(보간값)이다.
  - 1/30 s 격자 t ∈ [−0.1, 0.6]에서 e_i(t) = X_i − 머리 x를 각 런의 틱 값으로 시간 보간한다.
  - Hz 쌍 사이의 max|Δe_i|를 잰다.
- **화면 지표:**
  - 깊이 = −(V·p).z이고, 투영 반지름 r_px = 0.25·P[5]·(H/2)/깊이다.
  - 깊이 < near+0.25이거나, 중심이 뷰포트 밖으로 r_px보다 더 나가면 그 공은 제외한다.
  - 면적은 원판을 픽셀 래스터로 합친 넓이다.
  - 보이는 공은 더 가까운 꼬리 원판에 가려지지 않은 픽셀이 1개 이상인 공이다.
  - 클러스터는 원판이 겹치는(중심 거리 ≤ r_a+r_b) 연결 요소다.
  - 제외가 50%를 넘는 프레임은 화면 지표에서 빼고 보고한다.
- **정상 상태 프레임:**
  - S1/S2 창 안에서 BASE 꼬리 전부가 |x−hx| ≤ 0.01인 틱이다.
  - 같은 틱끼리 CAND/BASE 면적비와 보이는 공 수 비를 구하고, 그 최소값으로 채점한다.
  - 조향 직후 0.3 s의 비는 참고용으로만 남긴다.
- **G 12쌍:**
  - 320x568과 430x830 두 화면, 시드 101.
  - 순간 6개: ①S2-31 1550 ②S2-31 1900 ③S3 3150 ④S4 머리 vy 부호가 바뀐 틱 ⑤S2-25 5000 ⑥S2-31 5850.
  - 파일 이름은 `G_{순간}_{vp}_{X|Y}.png`이고 X/Y 배정은 crypto 난수로 정한다. 키는 blindkey.json에 저장한다.
  - 같은 틱의 지표 JSON을 함께 남긴다.
  - **근평면 판정(rev2):**
    - (a)·(b)는 제외되지 않은 공만, (a)는 둘 다 포함된 연속 이웃 쌍만 본다.
    - (c)는 월드 좌표라 모든 공을 본다.
    - 제외가 50%를 넘는 G 프레임은 (a)·(b) 실패로 친다.
- **성능 (rev2, 방식 (a)로 동결):**
  - S0를 교대로 5회씩 돌린다. 틱 실소요의 중앙값과 p95를 구하고, 런별 값의 중앙값을 쓴다.
  - 힙은 CDP `HeapProfiler.collectGarbage` 다음에 `Runtime.getHeapUsage().usedSize`로 잰다. vt 5 s와 60 s 사이 증가분이다.
  - **슬라이스 1에서 BASE×BASE 잡음을 먼저 잰다.** 두 그룹 각 5회를 교대로 돌린다.
    - noise_m = |med_A/med_B − 1|, noise_p = |p95_A/p95_B − 1|, noise_h = |Δheap_A − Δheap_B|.
  - 문턱은 `thr_m = max(1.05, 1+2·noise_m)`, `thr_p = max(1.05, 1+2·noise_p)`, `thr_h = max(1 MB, 2·noise_h)`다.
  - 문턱은 `frozen_thresholds.json`에 쓰고, SHA와 작성 시각을 meta에 남긴다. 작성 시각은 CAND 커밋보다 앞서야 한다.
- **콘솔:** console error와 pageerror 메시지를 다중집합으로 모은다. CAND에만 있는 메시지를 "신규"로 친다.

**산출물** (`r2/harness/out/`): meta.json, aa.json, frozen_thresholds.json, runs/*.jsonl, metrics.json, shots/, blindkey.json, perf.json, console.json, table.md.
- `node run.mjs metrics`는 원시 데이터에서 metrics.json을 결정론적으로 다시 만든다.

## 4. 동결 루브릭 (100점)
**채택 조건.** 셋을 모두 만족해야 한다.
- 총점 > 95
- 모든 항목이 최소 점수 이상
- veto 0건

**채점 규칙.**
- 아래 표의 수치는 모두 CAND 기준이고 3시드 전부에 적용된다.
- **항목의 만점 조건 중 하나라도 놓치면 그 항목은 "부분" 칸 조건으로 판정한다. 부분 조건도 놓치면 0점이다. 표에 적힌 점수 외의 중간 점수는 없다.**
- 키나 런이 빠진 항목(미측정)은 0점이고, 최소 점수 미달로 본다.

| 항목 | 점 | 만점 (metrics.json 키) | 부분 | 최소 |
|---|---:|---|---|---:|
| A 연결성 | 20 | S1–S5 playing 프레임에서 이웃 꼬리 공 중심 사이 3D 거리가 모두 ≤0.5인 비율 ≥99%, 최악 ≤0.75 (`A.*`) | 17: 비율 ≥97%, 최악 ≤0.9 | 17 |
| B 재정렬 | 15 | 두 조건 모두: S2-31의 T ≤ 0.50 s(모든 시드), 그리고 모든 (N∈{8,16,25,31}, 시드)에서 T_cand ≤ T_base (`B.*`). T의 정의는 아래 | 12: S2-31 T ≤0.60 s, 그리고 모든 (N, 시드)에서 T_cand ≤ T_base | 12 |
| C 길 충실도 (하네스의 독립 재구성으로 구현을 검증) | 15 | 적격 표본에서 \|r_x\|·\|r_y\| ≤0.10인 비율 ≥99%, 최대 ≤0.25, 합산 제외 비율 ≤15% (`C.*`) | 12: 비율 ≥97%, 최대 ≤0.35, 제외 ≤15% | 12 |
| D 주사율 직접 비교 | 10 | D1: 모든 \|Δλ\| ≤0.10 u, D2: max\|Δe\| ≤0.15 (`D.*`) | 8: D1 ≤0.15, D2 ≤0.20 | 8 |
| E 점프 파도 | 5 | S4 [J, J+1500 ms] 창에서: 공별 최대 y를 처음 찍은 틱이 i 순서대로 비감소, 그 틱의 Z_i와 머리 최고점 Z의 차 ≤0.3 (`E.*`) | 4: 순서 유지, 차 ≤0.45 | 4 |
| S6 전진 0 | 5 | NaN 0, 모든 틱에서 이웃 거리 ≥0.10, 조향 4회 각각 0.5 s 안에 모든 공 \|x−hx\| ≤0.05, 수렴 전 틱마다 어떤 공이든 \|Δx\| > 1e-4 (`S6.*`) | 없음 | 5 |
| F 비회귀 | 20 | 아래 하위 5개 모두 충족 | 없음 | 20 |
| | (10) | 60Hz 모든 런·틱에서 `game` 해시가 BASE와 같음 (`F.game`) | | |
| | (3) | 60Hz 모든 런·틱에서 `vis`가 BASE와 같음 (`F.count`) | | |
| | (3) | S5 결과 화면: 흩어진 공 수, 그리고 공마다 사망 틱 대비 변위가 BASE와 \|Δ\| <1e-9 (`F.scatter`) | | |
| | (2) | 부활·재시작 후 첫 playing 틱에 모든 공 \|x−hx\| ≤0.05. 판 도중 새로 생긴 공은 첫 틱 x가 직전 0.5 s 머리 x 범위 ±0.05 안. z 조건 \|z−(hz−d_i)\| ≤1e-6은 가드(거의 자명) (`F.nofly`) | | |
| | (2) | 신규 console error·pageerror 0 (`F.console`) | | |
| G 화면 판독 | 5 | 12쌍 모두에서 CAND가 (a) 이웃 꼬리 원판끼리 겹침 (b) 클러스터 1개 (c) 모든 공 x가 직전 0.4 s 머리 x 범위 ±0.05 안. 그리고 정상 상태 최소 면적비·보이는 공 수 비 ∈ [0.95, 1.05]: 가드(거의 자명) (`G.*`) | 4: 한 프레임에서 (a)/(b)/(c) 중 하나만 실패, 나머지 조건 충족 | 4 |
| H 성능 | 5 | 중앙값 ≤ BASE×thr_m, p95 ≤ BASE×thr_p, 힙 증가 ≤ BASE + thr_h (`H.*`) | 4: 각 문턱 +0.05(배수), 힙 +1 MB | 4 |

**B의 T 정의.**
- 시작은 L 입력 틱이다.
- 끝은, 그 시점부터 1 s 동안 또는 다음 입력 전까지 모든 공이 |x − 새 차선 중심| ≤0.05와 적격 |r| ≤0.05를 계속 지키는 첫 틱이다.
- 다음 입력 전까지 그런 틱이 없으면 T = ∞다.
- 무적 중 공을 주워 N이 늘어난 런도 그대로 측정하고, 실제 공 수는 bcChanges로 보고한다.

**Veto.** 하나라도 해당하면 채택하지 않는다.
- A/A 불일치, 또는 패치 본문 SHA 불일치
- `F.game` 불일치 1건 이상
- 허용 범위 밖 diff, HARD GATE·script #1 변경, `Math.random` 개수 변화
- 이웃 거리 >1.0
- 적격 \|r\| >0.5
- 화면 클러스터 >2 (S1–S5 playing 전 틱, 430x830, 제외 >50% 프레임 빼고)
- 정상 상태 면적비 <0.90
- 꼬리 좌표 NaN
- 신규 pageerror

**항목 간 충돌 점검.**
- S6과 밀려남 구간은 C에서 빼고 A·S6에서만 본다.
- D는 Hz 간 직접 비교라 C와 겹치지 않는다.
- 면적은 정상 상태 최소값만 채점한다.
- G(c)의 0.4 s 창은 최대 지연 0.341 s보다 길다.

## 5. 구현 슬라이스 (각 단계 끝에서 게임이 부팅된다)
1. **하네스 골격.**
   - H0, P, prepare(서빙 복사본·SHA·패치 본문 비교)를 만든다.
   - CAND=BASE로 S1·S5·S6 A/A를 돌린다.
   - 성능 잡음을 재서 `frozen_thresholds.json`을 동결한다. 이 단계에서 게임 코드는 바꾸지 않는다.
2. **게임 변경.**
   - wt2에서 §1을 커밋 1개로 만든다. 메시지는 `feat(fun r2): 꼬리를 머리 길 위에 놓기 (길 좌표 링 버퍼)`.
   - `npm run sync:public`을 실행한다. 배포는 하지 않는다.
3. **전체 실행.** A/A → metrics → shots → perf → console 순서로 돌리고 table.md를 만든다.
4. **채점.** 별도 채점자가 원시 데이터로 다시 계산해 대조한다.

**diff 범위 검사.** prepare가 자동으로 돌리고, 하나라도 어긋나면 중단한다.
- `git -C wt2 diff --name-only $BASE HEAD`가 `index.html` 하나뿐이어야 한다.
- `git -C wt2 diff -U0 $BASE HEAD -- index.html | grep '^@@'`의 옛 범위가 모두 [5174,5175] ∪ [5181,5234] 안이어야 한다.
- 1–5173줄이 같아야 하고, BASE 5235줄 이후와 CAND의 꼬리 부분이 같아야 한다(줄 수 차이는 보정).
- `grep -o 'Math.random' | wc -l` 값이 BASE와 CAND에서 같아야 한다.
- CAND에서 `grep -c 'snapToTrail\|xHistory\|posHistory'`가 0이어야 한다.

**롤백.**
- `git -C wt2 revert --no-edit HEAD`. wt2 안에서만 하며 push·merge는 하지 않는다.
- 채택되지 않으면 main으로 가져가지 않는다.
- 채택되더라도 `deploy:web`은 따로 승인받는다.

## 6. 기획 수용 기준 대응
| 기획 항목 | 설계 위치 |
|---|---|
| 한 줄 꼬리·주사율 무관 | §1, §2, C·D |
| 전진 0 | §1 바닥 속도, S6 |
| 성장감 95–105% | §2, G 가드 |
| 결정론·A/A·프로브 | §3 |
| 근평면 | §3 화면 지표, G |
| 링 버퍼·성능 | §1 용량, H |
| 루브릭 | §4 |

## 7. 결정 기록
| 결정 | 근거 |
|---|---|
| u 색인 + 바닥 속도 12 u/s | r=0과 S6 수렴(0.453 s)을 함께 만족한다. 플레이 중 속도는 항상 12 이상이다 |
| 바닥 문턱 0.5·12·dt | 속도가 정확히 12일 때 부동소수 오차로 분기가 흔들리는 것을 막는다 |
| lerp 제거 | lerp는 프레임 수에 의존하고 지연을 만든다. 날아드는 공은 리셋 시 일직선 배치로 막는다 |
| Z 식 원문 유지 | 정상 상태가 비트 단위로 같아진다. Z 간격은 범위 밖이다 |
| **S3 간격 150 ms (기획의 100 ms에서 변경)** | 100 ms는 차선 이동 시간과 같아서, 다음 입력이 도착 틱과 겹친다. 그러면 큐잉 순서가 Hz마다 달라져 D의 통과 순서가 흔들린다. 150 ms면 모든 Hz에서 도착 후 최소 1틱 뒤에 입력이 들어간다 |
| 키보드 CDP 입력 | 같은 `steerBy` 경로를 타면서 제스처 상태와 무관하다 |
| shield는 S5만 끔 | 시나리오 길이를 고정한다. 밀려남·사망은 S5가 맡는다 |
| canShowRewardedAd 런타임 스텁 | 오프라인에서 부활 화면을 결정론적으로 띄운다. 소스는 바꾸지 않는다 |
| G는 수치로 판정, 이미지는 블라인드 보관 | 새 채점자가 파일만으로 확인할 수 있다 |
| F.count는 BASE와 일치 여부로 판정 | 사망 시 `ballCount=0`은 updateFollowingBalls를 거치지 않는다. 그래서 절대 규칙으로는 BASE도 어긋날 수 있다 |
| D를 λ(거리)와 프로필로 측정 | Hz마다 월드가 다르므로(난수 소비 차이) 속도에 덜 민감한 지연 거리와, 첫 조향 시점의 시간 프로필로 비교한다 |
| H는 잡음 측정 후 문턱 동결 (방식 a) | 함수 하나가 µs 단위라 샘플링 프로파일러(b)로는 분해능이 모자란다 |

## rev2 변경 기록 (설계 리뷰 FAIL 대응)
| 지적 | 반영 |
|---|---|
| 필수 1: D가 동어반복 | 반영: C에 "독립 재구성으로 구현 검증" 라벨을 붙였다. D를 D1 λ(통과 시각 기반)와 D2(1/30 s 격자 프로필)로 다시 정의했다. 예측은 §2 |
| 필수 2: H 측정 | 반영: `Runtime.getHeapUsage`로 바꿨다. BASE×BASE 잡음으로 문턱을 사전 동결한다(방식 a) |
| 필수 3: 채점자가 판정할 수 없는 문구 | 반영: B는 T_cand > T_base면 부분·만점 모두 불가(0점). C 제외 비율은 합산 기준이고 기대값은 약 1–2%. G 근평면 규칙을 넣었다. "부분 조건도 놓치면 0점" 규칙을 전역으로 명시했다 |
| 필수 4: 공 수가 고정되지 않음 | 반영: bcChanges를 기록한다. s=1.48(0.437 s) 행을 추가했다 |
| 권장: 덮어쓰기 조건·용량 증명 | 반영(§1) |
| 권장: S5 상태 가드 | 반영 |
| 권장: E 동률 규칙 | 반영: 최대 y를 처음 찍은 틱 |
| 권장: S3 150 ms를 기획 이탈로 기록 | 반영(§7) |
| 취향: 가드 표기 | 반영: G 면적비와 F.nofly z 조건에 "가드" 표기 |

## 동결 직전 부록 (설계 리뷰 2차 PASS 의 권장 3건 반영, 코디네이터)
- H 잡음: BASE×BASE 를 5회 그룹 2쌍으로 재고 그 최대 잡음으로 문턱 계산(공식 동일). frozen_thresholds.json 은 후보 커밋 전 생성.
- 슬라이스 1(기준판만)에서 D2 30Hz 꺾임점 오차 실측 기록, S3 통과 횟수가 30/60/120Hz 에서 같은지 확인. 다르면 하네스 문제로 보고 후보 측정 전에 멈추고 코디네이터에 보고(루브릭 변경 없음).
