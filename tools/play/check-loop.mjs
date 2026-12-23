// node tools/play/check-loop.mjs <audit|states|layout|perf|rollback> <후보.html> [A.html]
// 핵심 루프(상대 비용 충전 · 피버 공 환급) 검사. 제품 함수를 감싸 제품 계산과 따로 센다. 실패가 하나라도 있으면 종료 코드 1.
import { launch, open } from './lib.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [mode, src, base] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
// 기획에서 확정한 값. 제품 상수를 읽지 않고 여기 적은 값과 맞춘다.
const EXPECT = { tiers: [1, 2, 5], total: 12, per: 2, cap: 56, balls: 8 };
const POLICIES = 'cheap,surplus,greedy,random,cheap:novice,greedy:novice';
const SIZES = [[320, 568], [390, 844], [768, 1024]];
const REAL_CLOCK = 'window.__realNow = performance.now.bind(performance);';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === '' ? '' : ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); };

async function openFast(b, path, { render = false, ...o } = {}) {
    const g = await open(b, path, { virtual: false, dpr: 1, storage: { sb_hintSeen_v4: '1' }, init: REAL_CLOCK + readFileSync(here + 'fastclock.js', 'utf8'), ...o });
    await g.page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tick(); });
    if (!render) await g.T('renderer.render = () => {}; renderer.shadowMap.enabled = false; 0');
    await g.T(readFileSync(here + 'bot.js', 'utf8') + ';0');
    await g.T(STAGE_TOOLS + ';0');
    return g;
}
// 게임 모듈 스코프에서 상황을 직접 만드는 도구. 패턴 생성을 멈추고 필요한 칸만 놓는다.
const STAGE_TOOLS = `window.__S = {
    tick(n = 1) { for (let i = 0; i < n; i++) window.__tick(); },
    start(balls = 20) { if (gameState !== 'menu') goHome(); window.__reseed(7); startGame(); this.clear(); ballCount = balls; updateFollowingBalls(); this.tick(2); },
    clear() { for (const p of [cubes, walls, bars, freeBallItems, megaBallItems, coinItems]) for (const o of p) { o.active = false; o.mesh.visible = false; } nextPatternZ = 1e9; },
    row(dz, hps) { const id = ++smashRowSeq; return hps.map((hp, l) => { const c = spawnCube(playerWorldZ + dz, l, 0, 0); c.rowId = id; c.hp = c.score = hp; updateCubeText(c); paintCube(c); return c; }); },
    one(dz, hp) { const c = spawnCube(playerWorldZ + dz, currentLane, 0, 0); c.hp = c.score = hp; updateCubeText(c); paintCube(c); return c; },
    fever() { feverMegaActive = true; activateMegaBall(); },
    until(f, n = 240) { for (let i = 0; i < n; i++) { if (f()) return true; this.tick(); } return f(); },
    tail() { return followingBalls.filter((f) => f.mesh.visible).length; },
    settled() { return flyersInFlight === 0 && !flyers.some((f) => f.active || f.mesh.visible) && shownBalls() === ballCount && _lastSpriteBallCount === ballCount && ballCountDisplay.textContent.endsWith(' ' + ballCount) && this.tail() === Math.min(ballCount - 1, 30); },
    clean() { return flyersInFlight === 0 && !flyers.some((f) => f.active || f.mesh.visible) && !pips.some((p) => p.active || p.el.style.display === 'block'); },
    fly(balls = 20) { this.start(balls); this.fever(); this.row(4, [5, 5, 5, 5, 5]); this.until(() => flyersInFlight >= 6); return { balls: ballCount, flying: flyersInFlight }; },
}`;

// ---------------------------------------------------------------- audit
const AUDIT = `(() => {
    const E = window.__E, A = window.__A = { runs: 0, hits: [0, 0, 0], colorBad: 0, chargeBad: 0, grants: 0, balls: 0, capped: 0, grantBad: 0, dup: 0, direct: 0, popped: 0, popBad: 0, safeCharge: 0, rail: 0, maxPerSec: 0, need: 0, safeDeath: 0, chargeNoteBad: 0, attach: 0, attachBad: 0, fevers: 0, sample: [] };
    const note = (k, o) => { if (A.sample.length < 8) A.sample.push([k, o]); };
    const hex = AFFORD_COLORS.map((c) => c.getHex());
    let notes = null, serial = 0, paid = new Set(), tick = 0, lastAttach = -1;
    const notes0 = playNotes; playNotes = function (f, ...r) { if (notes) notes.push(f.length); return notes0(f, ...r); };
    const charge0 = chargeFever; chargeFever = function (n, cube, tier) {
        const seen = hex.indexOf(cube.mesh.material.color.getHex()), was = feverCharge, mega = megaBallTimer > 0;
        A.hits[tier]++; notes = [];
        charge0(n, cube, tier);
        const want = mega ? was : was + E.tiers[seen], fired = !mega && want >= E.total;
        if (!mega && seen !== tier) { A.colorBad++; note('color', [seen, tier]); }
        if (feverCharge !== (fired ? 0 : want) || fired !== (!mega && megaBallTimer > 0)) { A.chargeBad++; note('charge', [seen, was, feverCharge]); }
        if (!mega && notes.join() !== (fired ? '4' : ['1', '2', '5,1'][seen])) { A.chargeNoteBad++; note('notes', notes); }
        notes = null;
    };
    const spawn0 = spawnCube; spawnCube = function (...a) { const c = spawn0(...a); if (c) c.__id = ++serial; return c; };
    const grant0 = grantFeverBalls; grantFeverBalls = function (cube) {
        const was = ballCount, fed = cube.fed, live = gameState === 'playing';
        grant0(cube);
        const got = ballCount - was, want = live && !fed ? Math.max(0, Math.min(E.per, E.cap - was)) : 0;
        if (got !== want) { A.grantBad++; note('grant', [was, got, want]); }
        if (!fed && cube.fed) A.grants++;
        if (got > 0) { if (paid.has(cube.__id)) A.dup++; paid.add(cube.__id); }
        if (live && !fed) A.capped += E.per - got;
        A.balls += got;
    };
    const pop0 = popWipedCube; popWipedCube = function (cube) {
        const was = [score, combo, cubesBrokenThisRun].join(); if (gameState === 'playing') A.popped++;
        pop0(cube);
        if ([score, combo, cubesBrokenThisRun].join() !== was) A.popBad++;
    };
    const hit0 = checkCollisions; checkCollisions = function () {
        const mega = megaBallTimer > 0, safe = mega || invulnTimer > 0, was = feverCharge;
        const live = cubes.filter((c) => c.active && !c.ghost && (mega || c.wipeT > 0));
        hit0();
        if (safe) { A.direct += live.filter((c) => !c.active).length; if (feverCharge > was) A.safeCharge++; }
    };
    const land0 = landFlyer; landFlyer = function (f) { notes = []; land0(f); if (notes.length) { A.attach++; if (lastAttach >= 0 && gameTimer - lastAttach < 0.07 - 1e-6 && gameTimer >= lastAttach) A.attachBad++; lastAttach = gameTimer; } notes = null; };
    const death0 = triggerDeath; triggerDeath = function () {
        if (!pendingDeathHandled && deathReason.startsWith('That cube')) { const c = cubes.find((c) => c.active && c.shakeTimer === 0.05); if (c && c.__safeTick === tick) { A.safeDeath++; note('safeDeath', [gameTimer, c.hp]); } }
        death0();
    };
    window.__audit = (policy, seed, opt) => {
        const g = window.__botGen(policy, seed, opt); paid = new Set(); lastAttach = -1; A.runs++;
        for (let r = g.next(); !r.done; r = g.next()) {
            window.__tick(); tick++;
            if (gameState === 'playing') {
                if (score >= Math.floor(220 * gameTimer + 100)) { A.rail++; note('rail', [score, gameTimer]); }
                A.need = Math.max(A.need, (score + Math.floor(gameTimer)) / (300 * gameTimer + 200));
                if (gameTimer > 5) A.maxPerSec = Math.max(A.maxPerSec, score / gameTimer);
                if (megaBallTimer > 0) for (const c of cubes) if (c.active && c.type !== IRON_CUBE_TYPE && feverSafe(c)) c.__safeTick = tick;
            }
        }
        A.fevers += feversThisRun;
    };
})()`;
async function audit(b) {
    const g = await openFast(b, src);
    await g.page.evaluate((e) => { window.__E = e; }, EXPECT);
    await g.T(AUDIT + ';0');
    for (const p of POLICIES.split(',')) for (let s = 1; s <= 20; s += 4) {
        await g.page.evaluate(([p, s]) => { const [n, k] = p.split(':'); for (let i = s; i < s + 4; i++) window.__audit(n, i, k ? { look: 0.9, err: 0.12 } : {}); }, [p, s]);
    }
    const A = await g.page.evaluate(() => window.__A);
    check('V1 색 등급 = 충전 등급', A.colorBad === 0 && A.runs >= 100 && Math.min(...A.hits) > 50, { runs: A.runs, hits: A.hits, bad: A.colorBad });
    check('V1 충전량 1/2/5, 넘친 몫 버림', A.chargeBad === 0, { bad: A.chargeBad, fevers: A.fevers });
    check('V1 칸당 공·상한', A.grantBad === 0 && A.balls > 100, { bad: A.grantBad, balls: A.balls, capped: A.capped });
    check('V1 증가 합 = 칸 수 × 2 − 상한', A.balls === A.grants * EXPECT.per - A.capped, { cubes: A.grants });
    check('V1 같은 칸 중복 지급 0', A.dup === 0, { dup: A.dup });
    check('V1 직접 파괴 + 번진 칸 = 지급 칸', A.direct + A.popped === A.grants, { direct: A.direct, popped: A.popped, granted: A.grants });
    check('V2 번진 칸의 점수·콤보·cubes 증가 0', A.popBad === 0 && A.popped > 50, { bad: A.popBad });
    check('V2 무적 중 충전 0', A.safeCharge === 0);
    check('V5 레일이 점수를 자른 프레임 0', A.rail === 0, { maxScorePerSec: +A.maxPerSec.toFixed(1), serverCapUse: (A.need * 100).toFixed(0) + '%' });
    check('V7 안전색 칸에서 사망 0', A.safeDeath === 0);
    check('소리: 등급별 음 수 1/2/5', A.chargeNoteBad === 0);
    check('소리: 부착음 간격 0.07초 이상', A.attachBad === 0 && A.attach > 50, { played: A.attach });
    if (A.sample.length) console.log('samples', JSON.stringify(A.sample));
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
}

// ---------------------------------------------------------------- states
async function states(b) {
    const g = await openFast(b, src);
    const run = async (name, body) => {
        const r = await g.T(`(() => { const S = window.__S, bad = [], is = (k, v) => { if (!v) bad.push(k); }; ${body}; return JSON.stringify(bad); })()`).catch((e) => JSON.stringify([String(e).slice(0, 200)]));
        check('V6 ' + name, r === '[]', r === '[]' ? '' : r);
    };
    await run('피버 줄: 5칸 = +10, 도착 뒤 숫자·꼬리 일치', `S.fly(20); is('early', shownBalls() < ballCount && ballCountDisplay.textContent !== 'BALLS: ' + ballCount); S.tick(60); is('30', ballCount === 30); is('settled', S.settled()); is('score', cubesBrokenThisRun === 1)`);
    await run('비행 중 일시정지·복귀', `S.fly(20); pauseGame(); const pos = () => flyers.map((f) => f.active + f.mesh.position.toArray().join()).join('|') + gaugeFlash.t + gaugeEl.outerHTML; const p = pos(); S.tick(30); is('frozen', pos() === p && flyersInFlight > 0); resumeGame(); S.tick(60); is('30', ballCount === 30); is('settled', S.settled())`);
    await run('비행 중 퇴장·재시작', `S.fly(20); const best = ballCount; let sent = null; const o = SB.submitScore; SB.submitScore = (a, b, c) => { sent = c; }; pauseGame(); quitToMenu(); SB.submitScore = o; is('peak', sent.balls === best); is('clean', S.clean()); startGame(); is('fresh', ballCount === ${EXPECT.balls} && shownBalls() === ballCount && feverCharge === 0 && S.clean()); S.tick(2); is('settled', S.settled())`);
    await run('비행 중 사망 → 결과 → 다시', `S.fly(20); const t = S.tail(); triggerDeath(); is('clean', S.clean()); is('tail', S.tail() === t); S.tick(80); is('result', gameState === 'result' && resultScreen.style.display === 'flex'); startGame(); S.tick(2); is('settled', S.settled() && S.clean())`);
    await run('비행 중 사망 → 부활: 공 8·게이지 유지', `const ro = reviveOptions; reviveOptions = () => ({ gemCost: 5, adOk: true, gemOk: true, gemUpsell: false, any: true }); S.fly(20); feverCharge = 7; ballCount = 0; triggerDeath(); reviveOptions = ro; is('revive', gameState === 'revive' && S.clean()); megaBallTimer = 0; megaBallMesh.visible = false; doRevive(); S.one(3, 4); S.tick(40); is('8', ballCount === 8); is('charge', feverCharge === 7); is('settled', S.settled()); is('combo', combo === 1)`);
    await run('실드 구제와 그 무적: 충전·지급 없음', `S.start(8); shieldActive = true; feverCharge = 3; S.one(2, 50); S.one(6, 5); S.tick(40); is('used', !shieldActive && gameState === 'playing'); is('8', ballCount === 8 && feverCharge === 3); is('broke', cubesBrokenThisRun === 1); is('settled', S.settled())`);
    await run('콤보 끊김: 콤보만 0', `S.start(20); S.one(2, 5); S.tick(30); is('charge1', feverCharge === 1 && combo === 1); S.tick(200); is('combo', combo === 0); is('charge', feverCharge === 1)`);
    await run('메가볼 획득: 게이지 보존, 칸은 지급', `S.start(20); feverCharge = 7; spawnMegaBall(playerWorldZ + 2, currentLane); S.until(() => megaBallTimer > 0); is('mega', gaugeEl.dataset.mode === 'mega' || (S.tick(), gaugeEl.dataset.mode === 'mega')); is('count', megasThisRun === 1 && feversThisRun === 0); S.row(4, [5, 5, 5, 5, 5]); S.tick(90); is('30', ballCount === 30 && S.settled()); is('kept', feverCharge === 7); S.tick(200); is('back', gaugeEl.dataset.mode === 'ready' && gaugeCells.filter((c) => c.classList.contains('on')).length === 7)`);
    await run('피버 중 메가볼: 시간만 갱신, 이름 FEVER', `S.start(20); S.fever(); S.tick(120); spawnMegaBall(playerWorldZ + 2, currentLane); const v = velocity.z; S.until(() => megasThisRun === 1); is('time', megaBallTimer > 3.9); is('speed', velocity.z === v); is('name', gaugeEl.dataset.mode === 'fever')`);
    await run('공 상한 55·56·60, MAX 는 피버당 한 번', `const seen = []; const w = showWorldPopup; showWorldPopup = (...a) => { seen.push(a[0]); w(...a); }; const go = (n) => { seen.length = 0; S.start(n); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.row(16, [5, 5, 5, 5, 5]); S.tick(130); is(n + 'settled', S.settled()); return ballCount + ':' + seen.filter((s) => !s.endsWith('!')).join(','); }; const r = [go(55), go(56), go(60)]; showWorldPopup = w; is(r.join(' / '), r.join(' / ') === '56:+1 MAX / 56:MAX / 60:MAX')`);
    await run('번지는 중 피버 종료: 공을 주고 깎지 않음', `S.start(20); S.fever(); S.row(4, [5, 5, 5, 5, 90]); S.until(() => cubes.some((c) => c.wipeT > 0)); megaBallTimer = 0.001; S.tick(); is('ended', megaBallTimer <= 0 && cubes.some((c) => c.active && c.wipeT > 0)); S.tick(60); is('30', ballCount === 30 && gameState === 'playing'); is('settled', S.settled())`);
    await run('비행 중 바 침식: 정산 뒤 45%', `S.fly(20); feverCharge = 4; megaBallTimer = 0; megaBallMesh.visible = false; for (const c of cubes) { c.active = false; c.mesh.visible = false; } const n = ballCount; spawnBar(playerWorldZ + 1, BAR_HURDLE); S.until(() => ballCount !== n, 20); is('45', ballCount === n - Math.ceil(n * 0.45)); is('settled', S.settled()); is('charge', feverCharge === 4)`);
    await run('비행 중 일반 파괴·픽업', `S.fly(20); megaBallTimer = 0; megaBallMesh.visible = false; for (const c of cubes) { c.active = false; c.mesh.visible = false; } const n = ballCount; S.one(0.9, 3); spawnFreeBall(playerWorldZ + 3, currentLane, 4); S.tick(60); is('sum', ballCount === n - 3 + 4); is('settled', S.settled())`);
    await run('비행 풀 고갈: 바로 붙음', `S.start(8); S.fever(); for (let i = 0; i < 4; i++) S.row(3 + i * 0.4, [1, 1, 1, 1, 1]); S.until(() => ballCount >= 48, 60); is('n', ballCount === 48); is('pool', flyersInFlight <= 24 && shownBalls() >= 24); S.tick(60); is('settled', S.settled())`);
    await run('꼬리 30개 초과: 머리에 흡수', `S.start(40); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.tick(90); is('50', ballCount === 50 && S.tail() === 30 && S.settled())`);
    await run('치명 칸 줄무늬·주황 테두리·피버 안전색', `S.start(20); const r = S.row(40, [3, 10, 16, 25, 5]); is('tex', r[3].mesh.material.map === CUBE_HAZARD_TEX && r[2].mesh.material.map === CUBE_HEAVY_TEX && r[1].mesh.material.map === CUBE_PLAIN_TEX && r[0].mesh.material.map === CUBE_PLAIN_TEX); is('distinct', new Set([CUBE_HAZARD_TEX, CUBE_HEAVY_TEX, CUBE_PLAIN_TEX]).size === 3); S.fever(); S.tick(2); is('safe', r[3].mesh.material.map === CUBE_PLAIN_TEX)`);
    await run('화면 크기 변경: 게이지 위치 다시 측정', `S.start(20); S.one(2, 5); S.tick(12); is('measured', !!gaugeGeo); window.dispatchEvent(new Event('resize')); is('reset', gaugeGeo === null)`);
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
}

// ---------------------------------------------------------------- layout
const LAYOUT = `((mode) => {
    const S = window.__S, box = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const rect = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    megaBallTimer = mode === 'fever' || mode === 'mega' ? 2 : 0; feverMegaActive = mode === 'fever'; feverCharge = mode === 'ready' ? 9 : 5; gaugeFlash.t = 0;
    updateFeverHUD();
    const $ = (s) => document.querySelector(s);
    scoreDisplay.textContent = '12345'; ballCountDisplay.textContent = 'BALLDOZER 56'; ballCountDisplay.classList.add('tier');
    const c = $('#combo-display'); c.style.display = 'block'; c.style.transform = 'translateX(-50%)'; c.innerHTML = '99<span class="mult"> COMBO  x3.0</span>';
    showBanner('NEW RECORD!', 'CUBES BECOME BALLS', '#fff'); setChaseHUD('★ +1234 m'); $('#run-coins-amount').textContent = '999';
    showScorePopup(186);
    const R = { score: box(scoreDisplay), balls: box(ballCountDisplay), combo: box(c), title: box($('#stage-banner .t')), sub: box($('#stage-banner .s')), popup: box($('.score-popup.plain')), coins: rect($('#run-coins')), chase: box($('#best-chase')), pause: rect($('#pause-btn')), gaugeName: box($('.fg-name')), gaugeSub: box($('.fg-sub')), gaugeBar: rect($('.fg-cells')) };
    const keys = Object.keys(R), hits = [];
    for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { const a = R[keys[i]], b = R[keys[j]]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) hits.push(keys[i] + '×' + keys[j]); }
    const G = rect(gaugeEl), clipped = G[0] < 0 || G[1] < 0 || G[2] > innerWidth || G[3] > innerHeight || gaugeCells.some((e) => e.getBoundingClientRect().height < 4);
    // 도로 숫자: 진행 시각마다의 속도·시야각·곡률 한계에서, 공을 양 끝 차선에 두고 앞 4~20유닛 줄의 숫자 사각형과 게이지를 겹쳐 본다.
    const digits = [], keep = { f: camera.fov, p: camera.position.clone(), q: camera.quaternion.clone(), t: gameTimer };
    const v = new THREE.Vector3();
    for (const t of [0, 5, 12, 22, 35, 50, 70]) for (const hx of [-2, 2]) for (const sx of [-1, 0, 1]) for (const sy of [-1, 0, 1]) for (const tier of [0, 5]) {
        gameTimer = t; const lim = 0.002 + getDifficulty() * 0.0008;
        camera.fov = 60 + 20 * Math.min(1, t / 60); camera.updateProjectionMatrix();
        camera.position.set(hx * 0.4, 4.5 + 0.16 * tier, -5.5 - 0.24 * tier); camera.lookAt(hx * 0.3, 0.5, 12); camera.updateMatrixWorld();
        for (let dz = 4; dz <= 20; dz++) for (let l = 0; l < 5; l++) {
            const x = laneToX(l) + sx * lim * dz * dz, y = 1.06 + sy * lim / 2 * dz * dz;
            let b = [1e9, 1e9, -1e9, -1e9];
            for (const ox of [-0.3, 0.3]) for (const oy of [-0.27, 0.27]) { v.set(x + ox, y + oy, dz).project(camera); const px = (v.x * 0.5 + 0.5) * innerWidth, py = (-v.y * 0.5 + 0.5) * innerHeight; b = [Math.min(b[0], px), Math.min(b[1], py), Math.max(b[2], px), Math.max(b[3], py)]; }
            if ([R.gaugeName, R.gaugeSub, R.gaugeBar].some((g) => b[0] < g[2] && g[0] < b[2] && b[1] < g[3] && g[1] < b[3])) digits.push({ t, hx, sx, sy, tier, dz, l, px: b.map(Math.round) });
        }
    }
    camera.fov = keep.f; camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.updateProjectionMatrix(); gameTimer = keep.t;
    return { hits, clipped, gauge: G.map(Math.round), digits: digits.length, worst: digits.sort((a, b) => a.px[1] - b.px[1]).slice(0, 3) };
})`;
async function layout(b) {
    for (const [w, h] of SIZES) {
        const g = await openFast(b, src, { w, h });
        await g.T('window.__S.start(20); 0');
        await g.page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
        for (const m of ['charge', 'ready', 'fever', 'mega']) {
            const r = await g.T(LAYOUT + `('${m}')`);
            check(`V10 ${w}x${h} ${m} HUD 겹침·잘림 0`, r.hits.length === 0 && !r.clipped, { gauge: r.gauge, hits: r.hits });
            if (m === 'charge') check(`V10 ${w}x${h} 도로 숫자와 게이지 겹침 0`, r.digits === 0, r.digits ? { count: r.digits, worst: r.worst } : '');
        }
        check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
    }
    const g = await openFast(b, src, { reduced: true });
    const r = await g.T(`(() => { const S = window.__S; S.start(20); S.one(2, 15); let moving = 0, pop = '', anim = ''; const watch = (n) => { for (let i = 0; i < n; i++) { S.tick(); if (!S.clean()) moving++; const e = [...document.querySelectorAll('.score-popup.world')].find((e) => /^\\+/.test(e.textContent)); if (e) { pop = e.textContent; anim = getComputedStyle(e).animationName; } } };
        watch(30); const lit = gaugeCells.filter((c) => c.classList.contains('on')).length; S.fever(); S.row(4, [5, 5, 5, 5, 5]); watch(70); S.row(4, [1, 1, 1, 1, 1]);
        return { moving, pop, anim, lit, balls: ballCount, ok: S.settled(), plain: getComputedStyle(document.querySelector('.score-popup.plain') || (showScorePopup(5), document.querySelector('.score-popup.plain'))).animationName }; })()`);
    check('V11 동작 줄이기: 이동 연출 0, 칸 수·+N 유지', r.moving === 0 && r.pop === '+10' && r.anim === 'none' && r.lit === 5 && r.balls === 15 && r.ok && r.plain === 'popupFade', r);
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
}

// ---------------------------------------------------------------- perf
async function perf(b) {
    if (!base) throw new Error('perf 에는 A.html 이 필요하다');
    // 렌더를 켠 피버 240프레임. 줄을 0.75초마다 놓아 비행·파편이 계속 있게 한다. 브라우저 시계가 0.1ms 단위라 전체 시간을 프레임 수로 나눈다.
    // cpu = 화면 갱신 한 번의 메인 스레드 시간(판정 기준), sync = 1픽셀을 읽어 GPU 완료까지 기다린 시간(참고).
    const measure = async (path) => {
        const g = await openFast(b, path, { render: true, dpr: 2 });
        const r = await g.T(`(() => { const S = window.__S, gl = renderer.getContext(), px = new Uint8Array(4), film = (sync) => { S.start(20); S.fever(); S.row(6, [5, 5, 5, 5, 5]); S.tick(60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            const t = window.__realNow();
            for (let i = 0; i < 240; i++) { if (i % 45 === 0) { ballCount = 20; megaBallTimer = 4; S.row(6, [5, 5, 5, 5, 5]); } window.__tick(); if (sync) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
            return (window.__realNow() - t) / 240; }; film(false); return { cpu: film(false), sync: film(true) }; })()`);
        if (g.errors.length) check('V8 페이지 오류 0', false, g.errors.slice(0, 2));
        await g.close(); return r;
    };
    const a = [], c = [];
    for (let i = 0; i < 3; i++) { a.push(await measure(base)); c.push(await measure(src)); }
    const mid = (v, k) => v.map((x) => x[k]).sort((x, y) => x - y)[1], ratio = mid(c, 'cpu') / mid(a, 'cpu');
    check('V9 피버 프레임 시간 ≤ A × 1.3', ratio <= 1.3, { A: a.map((x) => +x.cpu.toFixed(3)), B: c.map((x) => +x.cpu.toFixed(3)), ratio: +ratio.toFixed(2), syncRatio: +(mid(c, 'sync') / mid(a, 'sync')).toFixed(2), sync: [+mid(a, 'sync').toFixed(2), +mid(c, 'sync').toFixed(2)] });
    const g = await openFast(b, src, { render: true });
    // 풀의 숫자 텍스처는 처음 보일 때 올라간다 — 미리 다 올려 두고 그 뒤의 증가만 본다.
    await g.T('scene.traverse((o) => { if (o.material && o.material.map) renderer.initTexture(o.material.map); }); renderer.initTexture(CUBE_HAZARD_TEX); renderer.initTexture(CUBE_HEAVY_TEX); 0');
    const count = () => g.T(`(() => ({ ...renderer.info.memory, programs: renderer.info.programs.length, scene: scene.children.length, pips: document.querySelectorAll('#charge-pips span').length, cells: gaugeCells.length, popups: document.querySelectorAll('.score-popup').length }))()`);
    await g.T('window.__rr = renderer.render.bind(renderer); window.__n = 0; renderer.render = (s, c) => { if (window.__n++ % 12 === 0) window.__rr(s, c); }; 0');
    const play = (from, to) => g.page.evaluate(([a, z]) => { for (let s = a; s <= z; s++) window.__runBot('greedy', s, { maxT: 45 }); for (let i = 0; i < 120; i++) window.__tick(); }, [from, to]);
    await play(1, 3); const m0 = await count(); await play(4, 13); const m1 = await count();
    check('V9 10판 뒤 객체 증가 0', JSON.stringify(m0) === JSON.stringify(m1), { before: m0, after: m1 });
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
}

// ---------------------------------------------------------------- rollback
async function rollback(b) {
    if (!base) throw new Error('rollback 에는 A.html 이 필요하다');
    const dir = mkdtempSync(join(tmpdir(), 'check-loop-'));
    try {
        let html = readFileSync(src, 'utf8');
        for (const [name, value] of [['FEVER_CHARGE', '10'], ['FEVER_TIER_CHARGE', '[1, 1, 1]'], ['FEVER_BALLS_PER_CUBE', '0'], ['COMBO_BREAK_CLEARS_FEVER', 'true'], ['LOOP_FX', 'false']]) {
            const re = new RegExp(`(const ${name} = )[^;]+;`); if (!re.test(html)) throw new Error(name + ' 선언을 찾지 못했다'); html = html.replace(re, `$1${value};`);
        }
        writeFileSync(join(dir, 'b.html'), html);
        // 정책마다 새 페이지에서 20판을 한 번에(동기로) 돌린다. 나눠 부르면 그 사이 SB 의 비동기 작업이 난수를 써서
        // A 끼리 비교해도 가끔 달라진다(sim.mjs 가 그렇다). A 를 두 번 돌려 측정 자체가 재현되는지도 함께 본다.
        const runs = async (path) => {
            const rows = [];
            for (const p of POLICIES.split(',')) {
                const g = await openFast(b, path);
                rows.push(...(await g.page.evaluate((p) => { const [n, k] = p.split(':'), r = []; for (let s = 1; s <= 20; s++) r.push(JSON.stringify(window.__runBot(n, s, k ? { look: 0.9, err: 0.12 } : {}))); return r; }, p)));
                if (g.errors.length) check('V8 페이지 오류 0', false, g.errors.slice(0, 2)); await g.close();
            }
            return rows;
        };
        const a = await runs(base), a2 = await runs(base), c = await runs(join(dir, 'b.html')), diff = (x, y) => x.filter((r, i) => r !== y[i]).length;
        check('측정 재현성: A 두 번이 같다', a.length === 120 && diff(a, a2) === 0, { diff: diff(a, a2) });
        check('되돌리기: 6정책 × 20시드 판 결과가 A 와 같다', c.length === 120 && diff(a, c) === 0, { runs: c.length, diff: diff(a, c) });
    } finally { rmSync(dir, { recursive: true, force: true }); }
}

const modes = { audit, states, layout, perf, rollback };
if (!modes[mode] || !src) { console.error('사용법: node tools/play/check-loop.mjs <audit|states|layout|perf|rollback> <후보.html> [A.html]'); process.exit(2); }
const b = await launch();
try { await modes[mode](b); } finally { await b.close(); }
console.log(failed ? `${mode}: ${failed}건 실패` : `${mode}: 전부 통과`);
process.exit(failed ? 1 : 0);
