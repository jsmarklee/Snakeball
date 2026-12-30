// node tools/play/check-loop.mjs <audit|states|layout|perf|rollback|readability|legend> <후보.html> [A.html]
// node tools/play/check-loop.mjs occlude <후보.html> <320x568|390x844|768x1024>
// 핵심 루프(상대 비용 충전 · 피버 공 환급) 검사. 제품 함수를 감싸 제품 계산과 따로 센다. 실패가 하나라도 있으면 종료 코드 1.
import { launch, open } from './lib.mjs';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [mode, src, base] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
// 기획에서 확정한 값. 제품 상수를 읽지 않고 여기 적은 값과 맞춘다.
const EXPECT = { tiers: [1, 2, 5], total: 12, per: 2, cap: 56, balls: 8, ready: ['HIT ANY', 'HIT YELLOW+', 'HIT ORANGE'] };
const POLICIES = 'cheap,surplus,greedy,random,cheap:novice,greedy:novice';
const SIZES = [[320, 568], [390, 844], [768, 1024]];
const REAL_CLOCK = 'window.__realNow = performance.now.bind(performance);';
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail === '' ? '' : ' — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)))); };

async function openFast(b, path, { render = false, ...o } = {}) {
    const g = await open(b, path, { virtual: false, dpr: 1, storage: { sb_hintSeen_v4: '1', sb_tutorial_v1: '1' }, init: REAL_CLOCK + readFileSync(here + 'fastclock.js', 'utf8'), ...o });
    if (!render) await g.T('window.__rr = renderer.render.bind(renderer); renderer.render = () => {}; renderer.shadowMap.enabled = false; 0');
    await g.page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tick(); });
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
    settled() { return flyersInFlight === 0 && !flyers.some((f) => f.active || f.mesh.visible) && shownBalls() === ballCount && _lastSpriteBallCount === ballCount && /^BALLS: (\\d+)( [A-Z]+!| FULL)?$/.exec(ballCountDisplay.textContent)?.[1] === String(ballCount) && this.tail() === Math.min(ballCount - 1, 30); },
    clean() { return flyersInFlight === 0 && !flyers.some((f) => f.active || f.mesh.visible) && !pips.some((p) => p.active || p.el.style.display === 'block'); },
    fly(balls = 20) { this.start(balls); this.fever(); this.row(4, [5, 5, 5, 5, 5]); this.until(() => flyersInFlight >= 6); return { balls: ballCount, flying: flyersInFlight }; },
}`;

// 피버가 끝나는 자리 ±1.5유닛에 철 칸·치명 칸을 하나씩 놓고 직진·점프·차선 이동으로 닿는다. 한 번이라도 안전색이었던 칸에 공을 잃으면 harm.
// 남은 시간은 건드리지 않고 4초를 다 흘려 끝낸다(줄이면 이미 칠한 색이 거짓이 된다). 속도는 출발(12)과 최고(28), 피버 중에는 그 1.5배.
// inFever = 피버 중에 부순 수, hurt = 끝난 뒤 닿아 공을 잃은 수. 둘 다 있어야 장면이 경계 양쪽에 실제로 닿은 것이다.
const FEVER_END = `(() => {
    const S = window.__S, ro = reviveOptions, FEVER_TICKS = 240, R = { sample: [] };
    const moves = { 직진: [0], 점프: [], 차선: [] };
    for (let t = 34; t <= 48; t++) moves.점프.push(t);      // 끝나기 몇 틱 전에 뛰는지: 끝나는 즈음 칸 위에서 내려온다
    for (let t = -4; t <= 10; t++) moves.차선.push(t);      // 끝나기 몇 틱 전에 옆 차선에서 들어오는지
    reviveOptions = () => ({ any: false });
    try {
        for (const [move, at] of Object.entries(moves)) {
            const m = R[move] = { cases: 0, safe: 0, inFever: 0, hurt: 0, harm: 0 };
            for (const speed of [12, 28]) for (const iron of [true, false]) for (const t of at) for (let k = -15; k <= 15; k++) {
                S.start(20); velocity.z = speed; S.fever();
                const c = spawnCube(playerWorldZ + megaBallTimer * velocity.z + k / 10, currentLane + (move === '차선' ? 1 : 0), iron ? IRON_CUBE_TYPE : 0, 0);
                if (!iron) { c.hp = c.score = 90; updateCubeText(c); }
                paintCube(c); let safe = c.tier === 0, ended = false; m.cases++;
                for (let i = 0; i < FEVER_TICKS + 30; i++) {
                    if (move !== '직진' && i === FEVER_TICKS - t) { if (move === '점프') jump(); else steerBy(1); }
                    S.tick(); ended = megaBallTimer <= 0;
                    if (ballCount < 20) { m.hurt++; if (safe) { m.harm++; if (R.sample.length < 4) R.sample.push([move, t, k / 10, speed, iron ? '철' : '치명']); } break; }
                    if (!c.active) { if (!ended) m.inFever++; break; }
                    if (c.tier === 0) safe = true;
                }
                if (safe) m.safe++;
            }
        }
    } finally { reviveOptions = ro; }
    return R;
})()`;
// 코인을 주워 날아가는 동안 매 틱 HUD 코인과의 화면 거리가 줄고, 도로를 건너는 DOM 코인은 없어야 한다.
const COIN_FLY = `
    const on = () => coinFlies.filter((c) => c.active || c.mesh.visible), dom = () => document.querySelectorAll('body > .coin-ico').length, v = new THREE.Vector3();
    const far = (c) => { const b = document.querySelector('#run-coins .coin-ico').getBoundingClientRect(); v.copy(c.mesh.position).project(camera); return Math.hypot((v.x * 0.5 + 0.5) * innerWidth - b.left - b.width / 2, (0.5 - v.y * 0.5) * innerHeight - b.top - b.height / 2); };
    const pick = (lane) => { S.start(20); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.tick(60); const n = runCoins; spawnCoin(playerWorldZ + 1.5, lane); S.until(() => runCoins > n, 30); is(lane + ' picked', runCoins === n + 1); };
    let bumps = 0; const b0 = bumpRunCoins; bumpRunCoins = () => { bumps++; b0(); };
    try {
        for (let lane = 0; lane < 5; lane++) {
            pick(lane); bumps = 0; S.tick(); is(lane + ' flying', on().length === 1); if (!on().length) continue; const c = on()[0]; let last = far(c), n = 1; const first = last;
            while (c.active && n < 40) { S.tick(); if (!c.active) break; const d = far(c); is(lane + ' closer ' + d.toFixed(1), d < last + 0.01); if (c.t > 0.14 && c.t < 0.16) { const k = camera.projectionMatrix.elements[5] * innerHeight / 2 / COIN_FLY_DEPTH, px = 0.44 * c.mesh.scale.x * k; is(lane + ' size ' + px.toFixed(1), px > 8 && px < 14); } last = d; n++; is('dom', dom() === 0); }
            is(lane + ' time ' + n, n >= 16 && n <= 19); is(lane + ' arrives ' + last.toFixed(0) + '/' + first.toFixed(0), last < first * 0.15); is(lane + ' hidden', on().length === 0 && bumps === 1);
        }
        pick(2); S.tick(4); pauseGame(); const at = () => coinFlies.map((c) => c.active + c.t + c.mesh.position.toArray().join()).join('|'), p = at(); S.tick(30); is('frozen', at() === p && on().length === 1); resumeGame(); S.tick(30); is('resumed', on().length === 0);
        pick(2); S.tick(4); pauseGame(); quitToMenu(); is('quit', on().length === 0); pick(2); S.tick(4); is('again', on().length === 1); triggerDeath(); is('death', on().length === 0 && dom() === 0);
        S.start(20); for (let i = 0; i < 9; i++) spawnCoin(playerWorldZ + 1.5, currentLane); bumps = 0; const n = runCoins; S.until(() => runCoins === n + 9, 30); S.tick(2); is('pool ' + on().length + ' ' + bumps, on().length === 6 && bumps === 3);
        runCoins = 9; S.tick(30); pick(2); S.tick(3); is('geo', coinGeo && coinGeo.digits === String(runCoins).length); window.dispatchEvent(new Event('resize')); is('reset', coinGeo === null);
    } finally { bumpRunCoins = b0; }`;
// ---------------------------------------------------------------- audit
const AUDIT = `(() => {
    const E = window.__E, A = window.__A = { runs: 0, hits: [0, 0, 0], colorBad: 0, chargeBad: 0, grants: 0, balls: 0, capped: 0, grantBad: 0, dup: 0, direct: 0, popped: 0, popBad: 0, safeCharge: 0, rail: 0, maxPerSec: 0, need: 0, safeDeath: 0, safeIron: 0, chargeNoteBad: 0, thud: [0, 0, 0], thudBad: 0, chime: [0, 0, 0], chimeBad: 0, megaBad: 0, coins: 0, coinBad: 0, attach: 0, attachBad: 0, fevers: 0, sample: [] };
    const note = (k, o) => { if (A.sample.length < 8) A.sample.push([k, o]); };
    const hex = AFFORD_COLORS.map((c) => c.getHex());
    let notes = null, serial = 0, paid = new Set(), tick = 0, lastAttach = -1, hitTier = -1, hitAt = -1, chimed = false;   // hitTier = 이번 틱에 직접 깬 칸의 등급(타격음을 아직 못 들었으면)
    const notes0 = playNotes; playNotes = function (f, ...r) { if (notes) notes.push(f.length); return notes0(f, ...r); };
    const sound0 = playSound; playSound = function (type, ...r) {
        if (type === 'breakCube' && hitTier >= 0) { A.thud[hitTier]++; hitTier = -1; }
        if (type === 'getMega' && notes) A.megaBad++;
        if (type === 'coin') { A.coins++; if (hitAt >= 0 && gameTimer - hitAt < 0.3 - 1e-6) A.coinBad++; }
        return sound0(type, ...r);
    };
    const chime0 = playComboTone; playComboTone = function (n) { chimed = true; return chime0(n); };
    const charge0 = chargeFever; chargeFever = function (n, cube, tier) {
        const seen = hex.indexOf(cube.mesh.material.color.getHex()), was = feverCharge, mega = megaBallTimer > 0;
        A.hits[tier]++; notes = []; if (!mega) { if (hitTier === 0 || hitTier === 1) A.thudBad++; hitTier = tier; hitAt = gameTimer; if (chimed) A.chime[tier]++; if (chimed !== (tier < 2 && combo >= 2)) A.chimeBad++; } chimed = false;
        charge0(n, cube, tier);
        const want = mega ? was : was + E.tiers[seen], fired = !mega && want >= E.total;
        if (!mega && seen !== tier) { A.colorBad++; note('color', [seen, tier]); }
        if (feverCharge !== (fired ? 0 : want) || fired !== (!mega && megaBallTimer > 0)) { A.chargeBad++; note('charge', [seen, was, feverCharge]); }
        if (!mega && notes.join() !== (['1', '2', '5,1'][seen] + (fired ? ',4' : ''))) { A.chargeNoteBad++; note('notes', notes); }
        notes = null;
    };
    const spawn0 = spawnCube; spawnCube = function (...a) { const c = spawn0(...a); if (c) { c.__id = ++serial; c.__safe = false; } return c; };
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
    const land0 = landFlyer; landFlyer = function (f) { notes = []; land0(f); if (notes.length) { A.attach++; if (lastAttach >= 0 && gameTimer - lastAttach < 0.2 - 1e-6 && gameTimer >= lastAttach) A.attachBad++; lastAttach = gameTimer; } notes = null; };
    const death0 = triggerDeath; triggerDeath = function () {
        if (!pendingDeathHandled) {
            const p = mainBallGroup.position, iron = deathReason.startsWith('Iron'), by = iron ? cubes.find((c) => c.active && c.type === IRON_CUBE_TYPE && Math.abs(p.x - c.mesh.position.x) < 0.5 && Math.abs(p.y - c.mesh.position.y) < 0.75 && Math.abs(p.z - c.mesh.position.z) < 0.75) : deathReason.startsWith('That cube') ? cubes.find((c) => c.active && c.shakeTimer === 0.05) : null;
            if (iron) { A.ironDeaths = (A.ironDeaths || 0) + 1; if (!by) { A.safeDeath++; note('iron not found', gameTimer); } }
            if (by && by.__safe) { A.safeDeath++; note('safeDeath', [gameTimer, by.hp, iron]); }
        }
        death0();
    };
    window.__audit = (policy, seed, opt) => {
        const g = window.__botGen(policy, seed, opt); paid = new Set(); lastAttach = hitTier = hitAt = -1; A.runs++;
        for (let r = g.next(); !r.done; r = g.next()) {
            chimed = false; window.__tick(); tick++;
            if (hitTier === 0 || hitTier === 1) A.thudBad++; hitTier = -1;
            if (gameState === 'playing') {
                if (score >= Math.floor(220 * gameTimer + 100)) { A.rail++; note('rail', [score, gameTimer]); }
                A.need = Math.max(A.need, (score + Math.floor(gameTimer)) / (300 * gameTimer + 200));
                if (gameTimer > 5) A.maxPerSec = Math.max(A.maxPerSec, score / gameTimer);
                if (megaBallTimer > 0) for (const c of cubes) if (c.active && !c.__safe && (c.type === IRON_CUBE_TYPE ? c.tier === 0 : feverSafe(c))) { c.__safe = true; if (c.type === IRON_CUBE_TYPE) A.safeIron++; }   // 한 번이라도 안전색이었으면 끝까지 표시가 남는다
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
    check('V7 안전색으로 칠한 적 있는 칸(철 포함)에 의한 사망 0', A.safeDeath === 0 && A.safeIron > 20, { safeIron: A.safeIron, ironDeaths: A.ironDeaths || 0 });
    check('소리: 등급별 음 수 1/2/5, 발동 타격은 등급 음 뒤에 팡파르 4', A.chargeNoteBad === 0);
    check('소리: 타격음은 초록·노랑만(주황은 등급 음의 저음), 발동 때 getMega 없음', A.thudBad === 0 && A.thud[0] > 50 && A.thud[1] > 50 && A.thud[2] === 0 && A.megaBad === 0, { played: A.thud, getMega: A.megaBad });
    check('소리: 콤보음은 초록·노랑 타격에만(콤보 2부터)', A.chimeBad === 0 && A.chime[0] > 50 && A.chime[1] > 50 && A.chime[2] === 0, { played: A.chime, bad: A.chimeBad });
    check('소리: 등급 음 뒤 0.3초 동안 코인 소리 없음', A.coinBad === 0 && A.coins > 50, { coins: A.coins, bad: A.coinBad });
    check('소리: 부착음 간격 0.2초 이상', A.attachBad === 0 && A.attach > 50, { played: A.attach });
    if (A.sample.length) console.log('samples', JSON.stringify(A.sample));
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
    const t = await openFast(b, src);
    await t.T(readFileSync(here + 'tones.js', 'utf8') + ';0');
    for (const p of ['greedy', 'cheap']) for (let s = 1; s <= 3; s++) {
        const d = await t.page.evaluate(([p, s]) => window.__toneDensity(window.__recordTones(p, s, 60)), [p, s]);
        check(`소리 밀도 ${p} ${s}: 1초에 평소·피버 중간 ≤ 14음, 발동 뒤·종료 전후 ≤ 20음, 겹친 음량 ≤ 0.8`, d.calm > 3 && d.edge > 3 && d.calm <= 14 && d.fever <= 14 && d.edge <= 20 && d.gain <= 0.8, d);
    }
    check('V8 페이지 오류 0', t.errors.length === 0, t.errors.slice(0, 2)); await t.close();
}

// 제품 상수와 독립적으로 숫자와 칸 색, 주황 이중 테두리를 검사한다.
function legendVisible() {
    const sub = document.querySelector('#fever-gauge .fg-sub');
    const colors = ['rgb(6, 255, 176)', 'rgb(255, 210, 63)', 'rgb(254, 138, 76)'];
    return sub.parentElement.dataset.sub === 'legend' && sub.textContent === '+1+2+5' &&
        sub.children.length === 3 && [...sub.children].every((entry, i) => {
            const style = getComputedStyle(entry), cube = getComputedStyle(entry, '::before');
            return entry.textContent === ['+1', '+2', '+5'][i] && style.color === colors[i] &&
                style.fontSize === '14px' && entry.offsetWidth > 10 && cube.backgroundColor === colors[i] &&
                cube.width === '10px' && cube.height === '10px' && cube.content === '""' &&
                (i === 2 ? cube.border === '2px solid rgb(90, 44, 20)' && cube.boxShadow.includes(colors[i]) : cube.borderWidth === '0px');
        });
}

// ---------------------------------------------------------------- states
async function states(b) {
    const g = await openFast(b, src);
    const run = async (name, body) => {
        const r = await g.T(`(() => { const S = window.__S, legend = ${legendVisible}, bad = [], is = (k, v) => { if (!v) bad.push(k); }; ${body}; return JSON.stringify(bad); })()`).catch((e) => JSON.stringify([String(e).slice(0, 200)]));
        check('V6 ' + name, r === '[]', r === '[]' ? '' : r);
    };
    await run('피버 줄: 5칸 = +10, 도착 뒤 숫자·꼬리 일치', `S.fly(20); is('early', shownBalls() < ballCount && ballCountDisplay.textContent !== 'BALLS: ' + ballCount); S.tick(60); is('30', ballCount === 30); is('settled', S.settled()); is('score', cubesBrokenThisRun === 1)`);
    await run('비행 중 일시정지·복귀', `S.fly(20); pauseGame(); const pos = () => flyers.map((f) => f.active + f.mesh.position.toArray().join()).join('|') + gaugeFlash.t + gaugeEl.outerHTML; const p = pos(); S.tick(30); is('frozen', pos() === p && flyersInFlight > 0); resumeGame(); S.tick(60); is('30', ballCount === 30); is('settled', S.settled())`);
    await run('비행 중 퇴장·재시작', `S.fly(20); const best = ballCount; let sent = null; const o = SB.submitScore; SB.submitScore = (a, b, c) => { sent = c; }; pauseGame(); quitToMenu(); SB.submitScore = o; is('peak', sent.balls === best); is('clean', S.clean()); startGame(); is('fresh', ballCount === ${EXPECT.balls} && shownBalls() === ballCount && feverCharge === 0 && S.clean()); S.tick(2); is('settled', S.settled())`);
    await run('비행 중 사망 → 결과 → 다시', `S.fly(20); const t = S.tail(); triggerDeath(); is('clean', S.clean()); is('tail', S.tail() === t); S.tick(80); is('result', gameState === 'result' && resultScreen.style.display === 'flex'); startGame(); S.tick(2); is('settled', S.settled() && S.clean())`);
    await run('비행 중 사망 → 부활: 공 8·게이지 유지', `const ro = reviveOptions; reviveOptions = () => ({ gemCost: 5, adOk: true, gemOk: true, gemUpsell: false, any: true }); S.fly(20); feverCharge = 7; ballCount = 0; triggerDeath(); reviveOptions = ro; is('revive', gameState === 'revive' && S.clean()); megaBallTimer = 0; megaBallMesh.visible = false; doRevive(); S.one(3, 4); S.tick(40); is('8', ballCount === 8); is('charge', feverCharge === 7); is('settled', S.settled()); is('combo', combo === 1); clearInterval(reviveInterval); clearInterval(reviveShopWatch); reviveInterval = reviveShopWatch = null`);
    await run('실드 구제와 그 무적: 충전·지급 없음', `S.start(8); shieldActive = true; feverCharge = 3; S.one(2, 50); S.one(6, 5); S.tick(40); is('used', !shieldActive && gameState === 'playing'); is('8', ballCount === 8 && feverCharge === 3); is('broke', cubesBrokenThisRun === 1); is('settled', S.settled())`);
    await run('콤보 끊김: 콤보만 0', `S.start(20); S.one(2, 5); S.tick(30); is('charge1', feverCharge === 1 && combo === 1); S.tick(200); is('combo', combo === 0); is('charge', feverCharge === 1)`);
    await run('메가볼 획득: 게이지 보존, 칸은 지급', `S.start(20); feverCharge = 7; spawnMegaBall(playerWorldZ + 2, currentLane); S.until(() => megaBallTimer > 0); is('mega', gaugeEl.dataset.mode === 'mega' || (S.tick(), gaugeEl.dataset.mode === 'mega')); is('count', megasThisRun === 1 && feversThisRun === 0); S.row(4, [5, 5, 5, 5, 5]); S.tick(90); is('30', ballCount === 30 && S.settled()); is('kept', feverCharge === 7); S.tick(200); is('back', gaugeEl.dataset.mode === 'ready' && gaugeCells.filter((c) => c.classList.contains('on')).length === 7)`);
    await run('피버 중 메가볼: 시간만 갱신, 이름 FEVER', `S.start(20); S.fever(); S.tick(120); spawnMegaBall(playerWorldZ + 2, currentLane); const v = velocity.z; S.until(() => megasThisRun === 1); is('time', megaBallTimer > 3.9); is('speed', velocity.z === v); is('name', gaugeEl.dataset.mode === 'fever')`);
    await run('공 상한 55·56·60, MAX 는 피버당 한 번', `const seen = []; const w = showWorldPopup; showWorldPopup = (...a) => { seen.push(a[0]); w(...a); }; const go = (n) => { seen.length = 0; S.start(n); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.row(16, [5, 5, 5, 5, 5]); S.tick(130); is(n + 'settled', S.settled()); return ballCount + ':' + seen.filter((s) => !s.endsWith('!')).join(','); }; const r = [go(55), go(56), go(60)]; showWorldPopup = w; is(r.join(' / '), r.join(' / ') === '56:+1 MAX / 56:MAX / 60:MAX')`);
    await run('번지는 중 피버 종료: 공을 주고 깎지 않음', `S.start(20); S.fever(); S.row(4, [5, 5, 5, 5, 90]); S.until(() => cubes.some((c) => c.wipeT > 0)); megaBallTimer = 0.001; S.tick(); is('ended', megaBallTimer <= 0 && cubes.some((c) => c.active && c.wipeT > 0)); S.tick(60); is('30', ballCount === 30 && gameState === 'playing'); is('settled', S.settled())`);
    // 피버가 끝난 뒤에도 번지는 중인 칸을 공 자리에 겹쳐 둔다. 공보다 비싼 칸(90)과 싼 칸(5) 모두 닿지 않은 것으로 쳐야 한다.
    await run('번지는 칸과 겹침: 피버 뒤에도 부딪히지 않음', `for (const hp of [90, 5]) { S.start(20); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.until(() => cubes.some((c) => c.active && c.wipeT > 0)); S.tick(); const c = cubes.find((c) => c.active && c.wipeT > 0); for (const o of cubes) if (o !== c) { o.active = false; o.mesh.visible = false; } c.hp = c.score = hp; c.wipeT = 0.2; megaBallTimer = 0.001; S.tick(); const broke = cubesBrokenThisRun; c.originalPos.x = c.mesh.position.x = mainBallGroup.position.x; c.originalPos.z = c.mesh.position.z = playerWorldZ + 0.7; const n = ballCount; let over = 0; for (let i = 0; i < 6; i++) { S.tick(); if (c.wipeT > 0 && Math.abs(c.mesh.position.z - mainBallGroup.position.z) < 0.8) over++; is(hp + ' balls ' + i, ballCount === n); } is(hp + ' overlapped', over >= 3 && megaBallTimer <= 0 && invulnTimer <= 0); S.tick(30); is(hp + ' alive', gameState === 'playing' && cubesBrokenThisRun === broke); is(hp + ' granted', ballCount === n + ${EXPECT.per}); }`);
    await run('번지는 중 사망: 결과 화면에서 지급 없음', `S.start(20); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.until(() => cubes.some((c) => c.active && c.wipeT > 0)); const left = cubes.filter((c) => c.active && c.wipeT > 0).length; const ro = reviveOptions; reviveOptions = () => ({ any: false }); const n = ballCount; triggerDeath(); reviveOptions = ro; is('pending', left > 0 && gameState === 'result'); for (const c of cubes) if (c.active && c.wipeT > 0) popWipedCube(c); S.tick(60); is('balls', ballCount === n); is('clean', S.clean()); is('fed', !cubes.some((c) => c.active && c.ghost && c.fed && c.wipeN))`);
    await run('자비로 비운 칸: 충전·공 없음', `S.start(8); feverCharge = 3; S.row(28, [90, 90, 90, 90, 90]); S.until(() => rowMercyCount > 0, 30); is('mercy', rowMercyCount === 1); S.until(() => !cubes.some((c) => c.active), 240); is('passed', gameState === 'playing' && cubesBrokenThisRun === 0); is('charge', feverCharge === 3); is('balls', ballCount === 8 && S.settled())`);
    await run('게이지 문구: 정말로 가득 차는 가장 싼 칸', `const E = ${JSON.stringify(EXPECT)}; for (let n = 0; n < E.total; n++) { S.start(20); feverCharge = n; updateFeverHUD(); const k = E.tiers.findIndex((t) => n + t >= E.total), sub = gaugeEl.querySelector('.fg-sub'); const cnt = gaugeEl.querySelector('.fg-count'); is(n + ':' + sub.textContent, k < 0 ? legend() : !sub.children.length && sub.textContent === E.ready[k]); is(n + ' count ' + cnt.textContent, cnt.textContent === n + '/' + E.total && getComputedStyle(cnt).visibility === 'visible'); if (k >= 0) { is(n + ' swatch', getComputedStyle(sub, '::before').backgroundColor === 'rgb(' + AFFORD_COLORS[k].toArray().map((v, i) => [[6, 255, 176], [255, 210, 63], [254, 138, 76]][k][i]).join(', ') + ')'); for (const [tier, hp] of [[0, 2], [1, 10], [2, 18]]) { S.start(20); feverCharge = n; S.one(2, hp); S.until(() => cubesBrokenThisRun > 0); is(n + ' tier ' + tier, (megaBallTimer > 0) === (tier >= k)); } } }`);
    await run('쌓인 칸 숫자: 앞면, 다시 쓰이면 위로', `S.start(20); spawnTower(playerWorldZ + 9, 2, 3, 0); const a = cubes.filter((c) => c.active); is('front', a.length === 3 && a.every((c) => c.sprite.position.z < -0.4 && c.sprite.position.y === 0)); S.clear(); for (let i = 0; i < cubes.length; i++) spawnCube(playerWorldZ + 30, i % 5, 0, 0); is('reset', cubes.every((c) => !c.active || (c.sprite.position.y === 0.66 && c.sprite.position.z === 0)))`);
    // 난수를 한 값으로 고정하면 줄이 하나로 정해진다 → 다섯 칸을 기획 범위로 따로 계산해 맞춘다. 이어서 진짜 난수로 살 길을 본다.
    await run('10초 이후 줄: 싼 · 작은 8~18% · 중간 25~55% · 큰 70~90% · 치명/철, 살 길 하나 이상', `S.start(20); const r0 = Math.random, g0 = gameTimer; try { for (const [t, base, d] of [[10, 1, 2], [40, 2, 5], [100, 4, 7]]) for (const b of [2, 3, 8, 12, 30, 56, 100]) { gameTimer = t;
        for (const u of [0, 0.2, 0.25, 0.5, 0.75, 1 - 1e-9]) { Math.random = () => u; const at = (lo, hi) => Math.max(1, Math.min(b - 1, Math.round(b * (lo + u * (hi - lo))))), want = [b <= 2 ? 0 : Math.min(b - 1, base + Math.floor(u * (1 + Math.min(2, Math.floor(d / 3))))), at(0.08, 0.18), at(0.25, 0.55), at(0.7, 0.9), d >= 4 && u < 0.25 ? -1 : Math.max(b + 1, Math.round(b * (1.15 + u * 0.45)))], key = (v) => [...v].sort((x, y) => x - y).join(), got = rowHPs(b, d); is('t' + t + ' b' + b + ' u' + u + ' ' + key(got) + ' != ' + key(want), key(got) === key(want)); }
        Math.random = r0; let dead = 0; for (let i = 0; i < 300; i++) { const v = rowHPs(b, d); if (v.length !== 5 || !v.some((h) => h >= 0 && h < b)) dead++; } is('b' + b + ' no way out ' + dead, dead === 0); } } finally { Math.random = r0; gameTimer = g0; }`);
    await run('피버 득점: 도로 위 HIT 없이 점수 옆 한 자리', `S.start(20); S.fever(); S.row(4, [5, 5, 5, 5, 5]); let hit = 0, plain = 0; for (let i = 0; i < 60; i++) { S.tick(); for (const e of document.querySelectorAll('.score-popup')) { if (/HIT|^\\+5$/.test(e.textContent)) { if (e.classList.contains('plain')) plain++; else hit++; } } } is('hit', hit === 0); is('plain', plain > 10)`);
    await run('크기 이름: 공 수 옆에만, 숫자는 그대로', `for (const f of [false, true]) { S.start(26); S.tick(80); if (f) S.fever(); spawnFreeBall(playerWorldZ + 1.6, currentLane, 5); S.until(() => ballCount > 26); S.tick(2); is(f + ballCountDisplay.textContent, ballCountDisplay.textContent === 'BALLS: 31 GIANT!'); is(f + 'road', ![...document.querySelectorAll('.score-popup')].some((e) => e.textContent.endsWith('!'))); S.tick(80); is(f + 'back', ballCountDisplay.textContent === 'BALLS: 31'); }`);
    await run('피버 배너: 칸당 받는 공 수', `S.start(20); feverCharge = 11; S.one(2, 3); is('fired', S.until(() => megaBallTimer > 0)); is(document.querySelector('#stage-banner .s').textContent, document.querySelector('#stage-banner .t').textContent === 'FEVER!' && document.querySelector('#stage-banner .s').textContent === '+${EXPECT.per} BALLS PER CUBE')`);
    await run('피버 중 철 칸: 부서질 것은 안전색·X 없음, 끝난 뒤 닿을 것만 X', `S.start(20); S.fever(); const near = spawnCube(playerWorldZ + 10, 0, IRON_CUBE_TYPE, 0), far = spawnCube(playerWorldZ + megaBallTimer * velocity.z + 12, 0, IRON_CUBE_TYPE, 0), hex = (c) => c.mesh.material.color.getHex(); S.tick(2); is('near', hex(near) === AFFORD_COLORS[0].getHex() && !near.sprite.visible && near.mesh.scale.x === 1 && near.mesh.material.map === CUBE_PLAIN_TEX); is('far', hex(far) === IRON_BODY_COLOR.getHex() && far.sprite.visible); S.tick(30); is('steady', near.mesh.material.emissiveIntensity === 0.3 || !near.active); const f2 = spawnCube(playerWorldZ + 14, 4, IRON_CUBE_TYPE, 0); S.tick(); is('green', !f2.sprite.visible); megaBallTimer = 0.001; S.tick(2); is('back', hex(f2) === IRON_BODY_COLOR.getHex() && f2.sprite.visible)`);
    const end = await g.T(FEVER_END), kinds = Object.values(end).filter((m) => m.cases);
    check('V7 피버가 끝나는 자리 ±1.5: 안전색이었던 칸에 공을 잃는 일 0', kinds.length === 3 && kinds.every((m) => m.harm === 0 && m.safe > 0 && m.inFever > 0 && m.hurt > 0), end);
    await run('게이트 빔 조각은 흰색이 아님(번짐·피버 직접·침식)', `const white = () => particles.filter((p) => p.active && p.mesh.material.color.getHex() === 0xffffff).length, pink = () => particles.filter((p) => p.active && p.mesh.material.color.getHex() === 0xff66dd).length; for (const way of ['wipe', 'direct', 'erode']) { S.start(30); for (const p of particles) { p.active = false; p.mesh.visible = false; } const bar = spawnBar(playerWorldZ + (way === 'wipe' ? 4 : 0.3), BAR_OVERHEAD, { gate: true }); if (way !== 'erode') S.fever(); if (way === 'wipe') { bar.rowId = S.row(4, [5, 5, 5, 5, 5])[0].rowId; S.until(() => !bar.active, 60); } else { mainBallGroup.position.y = 1.9; checkCollisions(); } is(way + ' ' + white() + '/' + pink(), white() === 0 && pink() > 0); mainBallGroup.position.y = BALL_GROUND_Y; }`);
    await run('게이지 보조 글: 마지막 1초 ENDING!, 상한이면 BALLS FULL', `const sub = gaugeEl.querySelector('.fg-sub'); S.start(20); S.fever(); S.tick(2); is('reward ' + sub.textContent, sub.textContent === 'CUBES → BALLS'); S.until(() => megaBallTimer <= 1.02); is('before', sub.textContent === 'CUBES → BALLS'); S.tick(3); is('end ' + sub.textContent, sub.textContent === 'ENDING!' && getComputedStyle(sub).color === 'rgb(255, 68, 68)' && getComputedStyle(sub).animationName === 'none'); is('hidden', getComputedStyle(gaugeEl.querySelector('.fg-count')).visibility === 'hidden'); S.start(56); S.fever(); S.tick(2); is('full ' + sub.textContent, sub.textContent === 'BALLS FULL'); ballCount = 55; S.tick(); is('55', sub.textContent === 'CUBES → BALLS'); ballCount = 56; S.until(() => megaBallTimer <= 0.9); is('end wins', sub.textContent === 'ENDING!')`);
    await run('상한 이유: 피버·메가 중 공이 상한 이상이면 공 수 옆에 FULL', `const t = () => ballCountDisplay.textContent; for (const fever of [true, false]) { S.start(61); if (fever) S.fever(); else activateMegaBall(); S.tick(2); is(fever + t(), t() === 'BALLS: 61 FULL' && ballCountDisplay.classList.contains('tier')); S.until(() => megaBallTimer <= 0.5); is('last ' + t(), t() === 'BALLS: 61 FULL' && gaugeEl.querySelector('.fg-sub').textContent === 'ENDING!'); is('ends', S.until(() => megaBallTimer <= 0)); S.tick(); is('over ' + t(), t() === 'BALLS: 61' && !ballCountDisplay.classList.contains('tier')); } for (const [n, want] of [[20, 'BALLS: 20'], [55, 'BALLS: 55'], [56, 'BALLS: 56 FULL']]) { S.start(n); S.tick(80); S.fever(); S.tick(2); is(n + t(), t() === want); } ballCount = 50; updateFollowingBalls(); S.tick(80); is('below ' + t(), t() === 'BALLS: 50'); S.start(61); S.tick(80); is('no fever ' + t(), t() === 'BALLS: 61')`);
    await run('코인 비행: 다섯 차선에서 HUD 로 다가가 0.3초 안에 끝남, 일시정지·퇴장·사망', COIN_FLY);
    await run('게이지 조각: 옆이나 아래의 칸에서 떠나도 내 공 수를 지나지 않음', `for (const lane of [0, 2, 4]) for (const dz of [0.9, 0.3, -0.3]) for (const side of [-1, 0, 1]) { S.start(20); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.tick(40); const c = S.one(dz, 5); c.active = false; c.mesh.position.x += side * 0.6; launchPips(c, 2, 0, 5); let n = 0, over = 0; for (let i = 0; i < 20; i++) { S.tick(); const a = nearDigitRects().pop(); for (const p of pips) if (p.active) { n++; const b = p.el.getBoundingClientRect(); if (b.left < a[2] && b.right > a[0] && b.top < a[3] && b.bottom > a[1]) over++; } } is(lane + '/' + dz + '/' + side + ' ' + over + '/' + n, n > 50 && over === 0); }`);
    await run('피버 배너: 상한이면 공을 준다고 하지 않음', `S.start(60); feverCharge = 11; S.one(2, 3); is('fired', S.until(() => megaBallTimer > 0)); is(document.querySelector('#stage-banner .s').textContent, document.querySelector('#stage-banner .s').textContent === 'FULL · FREE SMASH')`);
    await run('충전량 +1·+2·+5: 칸 색으로 0.6초, 발동 타격 포함', `const sub = gaugeEl.querySelector('.fg-sub'), E = ${JSON.stringify(EXPECT)}; for (const from of [0, 11]) for (const [k, hp] of [[0, 2], [1, 10], [2, 18]]) { S.start(20); feverCharge = from; S.one(2, hp); S.until(() => cubesBrokenThisRun > 0); const at = gameTimer, id = from + '/' + k + ' '; is(id + sub.textContent, sub.textContent === '+' + E.tiers[k] && getComputedStyle(sub).color === ['rgb(6, 255, 176)', 'rgb(255, 210, 63)', 'rgb(254, 138, 76)'][k]); S.until(() => gameTimer - at > 0.55); is(id + 'stays', sub.textContent === '+' + E.tiers[k]); S.until(() => gameTimer - at > 0.65); is(id + 'gone', (from === 11 ? !sub.children.length && sub.textContent === 'CUBES → BALLS' : legend()) && (megaBallTimer > 0) === (from === 11)); } S.start(20); S.one(2, 2); S.until(() => cubesBrokenThisRun > 0); clearLoopFx(); updateFeverHUD(); is('cleared', legend())`);
    await run('소리: 발동은 등급 음 먼저, 팡파르 0.18초 뒤 · 코인·번짐·부착음·스테이지·콤보음', `const log = [], n0 = playNotes, s0 = playSound, ctx0 = audioCtx, on0 = soundEnabled; playNotes = (f, step, type, vol, d = 0) => { log.push([f.length, d, f[0]]); n0(f, step, type, vol, d); }; playSound = (t, d = 0) => { log.push([t, d]); s0(t, d); }; try { S.start(20); feverCharge = 11; S.one(2, 18); S.until(() => megaBallTimer > 0); const i5 = log.findIndex((l) => l[0] === 5), i4 = log.findIndex((l) => l[0] === 4), at = (k) => log.some((l) => l[0] === k); is('order ' + JSON.stringify(log), i5 >= 0 && i4 > i5 && log[i5][1] === 0 && log[i4][1] === 0.18 && !at('getMega') && !at('breakCube')); S.start(20); log.length = 0; S.one(2, 10); S.until(() => cubesBrokenThisRun > 0); is('thud', log.some((l) => l[0] === 'breakCube')); log.length = 0; collectCoin(1); S.tick(16); collectCoin(1); is('coin yields', !log.some((l) => l[0] === 'coin')); S.tick(4); collectCoin(1); is('coin back', log.some((l) => l[0] === 'coin'));
        S.start(20); log.length = 0; collectCoin(1); collectCoin(1); is('coin once', log.filter((l) => l[0] === 'coin').length === 1); S.tick(4); collectCoin(1); is('calm gap', log.filter((l) => l[0] === 'coin').length === 1); S.tick(4); collectCoin(1); is('coin again', log.filter((l) => l[0] === 'coin').length === 2); S.fever(); S.tick(9); collectCoin(1); is('fever gap', log.filter((l) => l[0] === 'coin').length === 2); S.tick(6); collectCoin(1); is('fever again', log.filter((l) => l[0] === 'coin').length === 3); is('no pickup sound', !log.some((l) => l[0] === 'getItem'));
        const vols = []; try { const param = { setValueAtTime(v) { vols.push(v); }, exponentialRampToValueAtTime() {} }; audioCtx = { state: 'running', currentTime: 0, createOscillator: () => ({ frequency: { ...param, setValueAtTime() {} }, connect() {}, start() {}, stop() {} }), createGain: () => ({ gain: param, connect() {} }) }; soundEnabled = true; S.start(20); vols.length = 0; s0('coin'); megaBallTimer = 1; s0('coin'); megaBallTimer = 0; } finally { audioCtx = ctx0; soundEnabled = on0; } is('coin volume ' + vols, vols.join() === '0.12,0.05');
        const c0 = playComboTone; let chimes = 0; playComboTone = (n) => { chimes++; c0(n); }; try { for (const [hp, want] of [[18, 0], [10, 1], [2, 1]]) { S.start(20); combo = 1; comboTimer = 3; chimes = 0; S.one(2, hp); S.until(() => cubesBrokenThisRun > 0); is('combo note ' + hp + ' ' + chimes, combo === 2 && chimes === want); } S.start(20); S.fever(); combo = 1; comboTimer = 3; chimes = 0; S.one(2, 18); S.until(() => cubesBrokenThisRun > 0); is('fever combo note ' + chimes, chimes === 1); } finally { playComboTone = c0; }
        for (const f of [false, true]) { S.start(20); if (f) S.fever(); log.length = 0; advanceStage(stageIndex + 1); is('stage ' + f + JSON.stringify(log), f ? log.length === 0 : log.length === 1 && log[0][0] === 2 && log[0][2] === 523.25); }
        S.start(20); S.fever(); log.length = 0; S.row(4, [5, 5, 5, 5, 5]); S.until(() => cubesBrokenThisRun > 0); S.tick(20); const wipe = log.filter((l) => l[0] === 1 && [1, 2].some((k) => Math.abs(l[2] - 260 * Math.pow(2, k * 3 / 12)) < 0.01)).length, two = log.filter((l) => l[0] === 2).length; is('wipe notes ' + wipe, wipe === 1); is('attach single ' + two, two === 0); } finally { playNotes = n0; playSound = s0; }`);
    await run('크기 이름: 바로 작아지면 거둠', `S.start(26); S.tick(80); spawnFreeBall(playerWorldZ + 1.6, currentLane, 5); S.until(() => ballCount > 26); S.tick(2); is('named', ballCountDisplay.textContent === 'BALLS: 31 GIANT!'); ballCount = 9; S.tick(2); is(ballCountDisplay.textContent, ballCountDisplay.textContent === 'BALLS: 9')`);
    await run('날아오는 공이 옆으로 튀지 않고 꼬리에 모임', `for (const lane of [0, 4]) { S.start(12); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.fever(); S.tick(30); S.row(4, [5, 5, 5, 5, 5]); S.until(() => flyersInFlight > 0); const last = new Map(); let jump = 0, end = 0; for (let i = 0; i < 40; i++) { S.tick(); for (const f of flyers) { if (!f.active) { last.delete(f); continue; } const x = f.mesh.position.x; if (last.has(f)) jump = Math.max(jump, Math.abs(x - last.get(f))); last.set(f, x); if (f.t / FLYER_TIME > 0.9) end = Math.max(end, Math.abs(x - mainBallGroup.position.x)); } } is(lane + ' jump ' + jump.toFixed(2), jump > 0 && jump < 0.5); is(lane + ' end ' + end.toFixed(2), end < 0.35); is(lane + ' settled', S.settled()); }`);
    await run('비행 중 바 침식: 정산 뒤 45%', `S.fly(20); feverCharge = 4; megaBallTimer = 0; megaBallMesh.visible = false; for (const c of cubes) { c.active = false; c.mesh.visible = false; } const n = ballCount; spawnBar(playerWorldZ + 1, BAR_HURDLE); S.until(() => ballCount !== n, 20); is('45', ballCount === n - Math.ceil(n * 0.45)); is('settled', S.settled()); is('charge', feverCharge === 4)`);
    await run('비행 중 일반 파괴·픽업', `S.fly(20); megaBallTimer = 0; megaBallMesh.visible = false; for (const c of cubes) { c.active = false; c.mesh.visible = false; } const n = ballCount, broke = cubesBrokenThisRun; is('flying', flyersInFlight > 0); S.one(0.9, 3); S.until(() => cubesBrokenThisRun > broke, 20); is('at once', cubesBrokenThisRun === broke + 1 && ballCount === n - 3 && S.settled()); spawnFreeBall(playerWorldZ + 3, currentLane, 4); S.tick(60); is('sum', ballCount === n - 3 + 4); is('settled', S.settled())`);
    await run('다 붙은 뒤 0.5초 안에 크기 반영 대기 0', `S.fly(20); is('pending', growPending > 0); is('landed', S.until(() => flyersInFlight === 0, 90)); is('beat', growPending > 0); let n = 0; while (growPending > 0 && n < 60) { S.tick(); n++; } is((n / 60).toFixed(2) + 's', n <= 30); is('zero', growPending === 0); S.tick(30); is('stays', growPending === 0 && S.settled())`);
    await run('비행 풀 고갈: 바로 붙음', `S.start(8); S.fever(); for (let i = 0; i < 4; i++) S.row(3 + i * 0.4, [1, 1, 1, 1, 1]); S.until(() => ballCount >= 48, 60); is('n', ballCount === 48); is('pool', flyersInFlight <= 24 && shownBalls() >= 24); S.tick(60); is('settled', S.settled())`);
    await run('꼬리 30개 초과: 머리에 흡수', `S.start(40); S.fever(); S.row(4, [5, 5, 5, 5, 5]); S.tick(90); is('50', ballCount === 50 && S.tail() === 30 && S.settled())`);
    await run('치명 칸 줄무늬·주황 테두리·피버 안전색', `S.start(20); const r = S.row(40, [3, 10, 16, 25, 5]); is('tex', r[3].mesh.material.map === CUBE_HAZARD_TEX && r[2].mesh.material.map === CUBE_HEAVY_TEX && r[1].mesh.material.map === CUBE_PLAIN_TEX && r[0].mesh.material.map === CUBE_PLAIN_TEX); is('distinct', new Set([CUBE_HAZARD_TEX, CUBE_HEAVY_TEX, CUBE_PLAIN_TEX]).size === 3); S.fever(); S.tick(2); is('safe', r[3].mesh.material.map === CUBE_PLAIN_TEX)`);
    await run('화면 크기 변경: 게이지 위치 다시 측정', `S.start(20); S.one(2, 5); S.tick(12); is('measured', !!gaugeGeo); window.dispatchEvent(new Event('resize')); is('reset', gaugeGeo === null)`);
    check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
}

// ---------------------------------------------------------------- layout
const LAYOUT = `((mode, balls) => {
    const S = window.__S, box = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const rect = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    megaBallTimer = mode === 'fever' || mode === 'mega' ? 2 : 0; feverMegaActive = mode === 'fever'; feverCharge = mode.startsWith('ready') ? +mode.slice(5) : 5; gaugeFlash.t = 0; chargeNote.t = 0; if (megaBallTimer > 0) ballCount = balls;
    updateFeverHUD();
    const $ = (s) => document.querySelector(s);
    scoreDisplay.textContent = '12345'; ballCountDisplay.textContent = 'BALLS: 56 BALLDOZER!'; ballCountDisplay.classList.add('tier');
    const c = $('#combo-display'); c.style.display = 'block'; c.style.transform = 'translateX(-50%)'; c.innerHTML = '99<span class="mult"> COMBO  x3.0</span>';
    showBanner('NEW RECORD!', '+2 BALLS PER CUBE', '#fff'); setChaseHUD('★ +1234 m'); $('#run-coins-amount').textContent = '999';
    showScorePopup(186);
    const R = { score: box(scoreDisplay), balls: box(ballCountDisplay), combo: box(c), title: box($('#stage-banner .t')), sub: box($('#stage-banner .s')), popup: box($('.score-popup.plain')), coins: rect($('#run-coins')), chase: box($('#best-chase')), pause: rect($('#pause-btn')), gaugeName: rect($('.fg-name')), gaugeSub: $('.fg-sub').textContent ? rect($('.fg-sub')) : [0, 0, 0, 0], gaugeBar: rect($('.fg-cells')), gaugeCount: megaBallTimer > 0 ? [0, 0, 0, 0] : rect($('.fg-count')) };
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
            if ([R.gaugeName, R.gaugeSub, R.gaugeBar, R.gaugeCount].some((g) => b[0] < g[2] && g[0] < b[2] && b[1] < g[3] && g[1] < b[3])) digits.push({ t, hx, sx, sy, tier, dz, l, px: b.map(Math.round) });
        }
    }
    camera.fov = keep.f; camera.position.copy(keep.p); camera.quaternion.copy(keep.q); camera.updateProjectionMatrix(); gameTimer = keep.t;
    return { hits, clipped, sub: $('.fg-sub').textContent, gauge: G.map(Math.round), digits: digits.length, worst: digits.sort((a, b) => a.px[1] - b.px[1]).slice(0, 3) };
})`;
// 진짜 봇 판의 피버에서: 날아오는 공과 팝업이 아직 닿지 않은 줄의 숫자를 가리는지, 길 안에 있는지, 피버가 끝난 뒤 얼마나 남는지.
const FLIGHT = `(() => {
    const v = new THREE.Vector3(), up = new THREE.Vector3(), W = innerWidth, H = innerHeight, R = { flyer: 0, digit: 0, badge: 0, road: 0, late: 0, pops: 0, popDigit: 0, popBadge: 0, popPop: 0, popOut: 0, both: 0, fevers: 0, sample: [] };
    const P = (x, y, z) => { v.set(x, y, z).project(camera); return [(v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H]; };
    const rect = (sp, digits, font, line, cw, ch) => { sp.updateWorldMatrix(true, false); up.setFromMatrixPosition(sp.matrixWorld); const px = Math.abs(P(up.x + 0.5, up.y, up.z)[0] - P(up.x - 0.5, up.y, up.z)[0]), c = P(up.x, up.y, up.z), hw = (digits * font * 0.556 + line) / cw / 2 * sp.scale.x * px, hh = (font * 0.72 + line) / ch / 2 * sp.scale.y * px; return [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh]; };
    const hit = (a, b, m = 0) => a[0] < b[2] - m && b[0] < a[2] - m && a[1] < b[3] - m && b[1] < a[3] - m;
    const note = (k, o) => { if (R.sample.length < 5) R.sample.push(k + ' ' + o); };
    for (const [policy, seeds] of [['greedy', 6], ['surplus', 4]]) for (let seed = 1; seed <= seeds; seed++) {
        const g = window.__botGen(policy, seed, { maxT: 50 }); let after = 0;
        for (let r = g.next(); !r.done; r = g.next()) {
            window.__tick(); if (gameState !== 'playing') continue;
            after = megaBallTimer > 0 ? 0 : after + 1 / 60;
            const pops = [...document.querySelectorAll('.score-popup.world')]; if (!flyersInFlight && !pops.length) continue;
            if (flyersInFlight && megaBallTimer <= 0) R.late = Math.max(R.late, after);
            camera.updateMatrixWorld();
            const z0 = playerWorldZ, digits = cubes.filter((c) => c.active && c.mesh.visible && c.sprite.visible && c.mesh.position.z > z0 + 0.75 && c.mesh.position.z < z0 + 30 && !(c.rowId && c.rowId === passedRowId)).map((c) => [rect(c.sprite, c.type === IRON_CUBE_TYPE ? 1 : String(c.hp).length, 84, 14, 128, 128), c]);
            const me = rect(ballCountSprite, String(shownBalls()).length, 46, 9, 128, 64), at = policy + seed + ' ' + gameTimer.toFixed(2);
            for (const f of flyers) { if (!f.active || !f.mesh.visible) continue; R.flyer++; const m = f.mesh.position, rad = 0.17 * f.mesh.scale.x, c = P(m.x, m.y, m.z), q = Math.abs(P(m.x + rad, m.y, m.z)[0] - c[0]), b = [c[0] - q, c[1] - q, c[0] + q, c[1] + q];
                for (const [d, k] of digits) if (hit(b, d, 1)) { R.digit++; note('flyer', at + ' hp' + k.hp + ' dz' + (k.mesh.position.z - z0).toFixed(1) + ' f' + (m.z - z0).toFixed(1)); }
                if (hit(b, me, 2)) R.badge++; if (Math.abs(m.x) > ROAD_WIDTH / 2) R.road++; }
            const box = pops.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom, e.textContent]; }); if (box.length > 1) R.both++;
            box.forEach((b, i) => { R.pops++; for (const [d, k] of digits) if (hit(b, d, 1)) { R.popDigit++; note('pop', at + ' ' + b[4] + ' hp' + k.hp + ' dz' + (k.mesh.position.z - z0).toFixed(1)); } if (hit(b, me, 1)) { R.popBadge++; note('badge', at + ' ' + b[4]); } if (b[0] < 0 || b[2] > W) R.popOut++; for (const o of box.slice(i + 1)) if (hit(b, o, -4)) { R.popPop++; note('pops', at + ' ' + b[4] + o[4]); } });
        }
        R.fevers += feversThisRun;
    }
    return R;
})()`;
// 옆 차선에 탑이나 숫자 칸을 두고 칸을 부수며 공을 줍는다. 켜진 칸 숫자(앞 0~8유닛, 탑 앞면 포함)를 팝업이 덮는 프레임을 센다. free = 양옆 자리(①②)에서 덮은 프레임(있으면 안 된다). 두 자리가 다 막히면 한 줄 아래(③)로 가고, 거기서는 잠깐 스칠 수 있다. both = 양옆에 다 칸이 있는 배치(참고).
const TOWERS = `(() => {
    const S = window.__S, v = new THREE.Vector3(), W = innerWidth, H = innerHeight, R = { frames: 0, over: 0, free: 0, moves: 0, badge: 0, pair: 0, out: 0, both: 0, bothOver: 0, sides: [0, 0], sample: [] };
    const rect = (sp, w, h, cw, ch) => { sp.updateWorldMatrix(true, false); v.setFromMatrixPosition(sp.matrixWorld).applyMatrix4(camera.matrixWorldInverse); const k = camera.projectionMatrix.elements[5] * H / 2 / -v.z, x = W / 2 + v.x * k, y = H / 2 - v.y * k, hw = w / cw / 2 * sp.scale.x * k, hh = h / ch / 2 * sp.scale.y * k; return [x - hw, y - hh, x + hw, y + hh]; };
    const hit = (a, b, m) => a[0] < b[2] - m && b[0] < a[2] - m && a[1] < b[3] - m && b[1] < a[3] - m;
    for (const lane of [0, 1, 2, 3, 4]) for (const side of ['left', 'right', 'both']) for (const tower of [true, false]) for (const fever of [false, true]) for (const pick of [false, true]) {
        S.start(24); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.tick(60); mainBallGroup.position.x = laneToX(lane); if (fever) S.fever(); S.tick(2);
        const dz = 2.6, z = playerWorldZ + dz; let placed = 0;
        for (const l of side === 'left' ? [lane + 1] : side === 'right' ? [lane - 1] : [lane - 1, lane + 1]) if (l >= 0 && l < 5) { placed++; for (let y = 0; y < (tower ? 3 : 1); y++) { const c = spawnCube(z + 0.4, l, 0, 0, tower ? y : undefined); c.hp = c.score = 12 + y; updateCubeText(c); paintCube(c); } }
        if (!placed) continue; const o = S.one(dz, 5); if (fever) o.rowId = 9e6 + lane; if (pick) spawnFreeBall(z + 0.6, lane, 7);
        let lastSide = '', at = lane + side + (tower ? ' 탑' : ' 칸') + (fever ? ' 피버' : '') + (pick ? ' 픽업' : '');
        for (let i = 0; i < 60; i++) { S.tick(); const pops = [...document.querySelectorAll('.score-popup.world')]; if (!pops.length) { lastSide = ''; continue; } camera.updateMatrixWorld();
            const boxes = pops.map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), me = rect(ballCountSprite, String(shownBalls()).length * 46 * 0.556 + 9, 42, 128, 64);
            const digits = cubes.filter((c) => c.active && c.mesh.visible && c.sprite.visible && c.mesh.position.z > playerWorldZ && c.mesh.position.z < playerWorldZ + 8).map((c) => rect(c.sprite, String(c.hp).length * 84 * 0.556 + 14, 84 * 0.72 + 14, 128, 128));
            const now = popupSpot.side + '/' + popupSpot.drop; if (lastSide && now !== lastSide) R.moves++; lastSide = now; R.sides[popupSpot.side > 0 ? 0 : 1]++;
            const n = boxes.some((b) => digits.some((d) => hit(b, d, 1))); if (side === 'both') { R.both++; if (n) R.bothOver++; } else { R.frames++; if (n) { R.over++; if (!popupSpot.drop) R.free++; if (R.sample.length < 6) R.sample.push(at + ' f' + i + ' ' + now); } }
            for (const b of boxes) { if (hit(b, me, 1)) R.badge++; if (b[0] < 0 || b[2] > W || b[3] > H) R.out++; } if (boxes.length > 1 && hit(boxes[0], boxes[1], -4)) R.pair++; }
    }
    return R;
})()`;
// 줄이 지나가는 동안 내 공 수(공에 붙은 스프라이트)와 칸 숫자를 화면에 투영해, 높이가 겹치는 순간의 가로 간격을 잰다. 팝업이 덮는지도 본다.
const BADGE = `(() => {
    const S = window.__S, v = new THREE.Vector3(), up = new THREE.Vector3(), R = { gap: 999, at: '', seen: 0, rows: 0, pops: 0, covered: 0, sample: '', live: 0, dark: 0 };
    // 스프라이트 글자 상자: 숫자 한 자 = 글자 크기 × 0.556, 높이 × 0.72, 외곽선 포함
    const rect = (sp, digits, font, line, cw, ch) => {
        sp.updateWorldMatrix(true, false); v.setFromMatrixPosition(sp.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
        const sx = up.setFromMatrixColumn(sp.matrixWorld, 0).length(), sy = up.setFromMatrixColumn(sp.matrixWorld, 1).length();
        const hw = (digits * font * 0.556 + line) / cw / 2 * sx, hh = (font * 0.72 + line) / ch / 2 * sy, p = (x, y) => { up.set(x, y, v.z).applyMatrix4(camera.projectionMatrix); return [(up.x * 0.5 + 0.5) * innerWidth, (-up.y * 0.5 + 0.5) * innerHeight]; };
        const a = p(v.x - hw, v.y + hh), b = p(v.x + hw, v.y - hh); return v.z < -0.2 ? [a[0], a[1], b[0], b[1]] : null;
    };
    const look = (name) => {
        camera.updateMatrixWorld(); const me = rect(ballCountSprite, String(shownBalls()).length, 46, 9, 128, 64); if (!me) return;
        // 아직 부딪힐 수 있는 칸의 숫자는 반드시 켜져 있다(지나친 칸 숨김이 과해지는 회귀를 잡는다)
        for (const c of cubes) { const dz = c.mesh.position.z - playerWorldZ; if (c.active && c.mesh.visible && !c.ghost && dz > -0.7 && dz < 30 && !(c.rowId && c.rowId === passedRowId)) { R.live++; if (!c.sprite.visible) R.dark++; } }
        for (const c of cubes) if (c.active && c.mesh.visible && c.sprite.visible) { const q = rect(c.sprite, String(c.hp).length, 84, 14, 128, 128); if (!q || q[2] < 0 || q[0] > innerWidth || q[1] > innerHeight) continue; R.seen++; if (q[1] > me[3] || me[1] > q[3]) continue; R.rows++; const gap = Math.max(q[0] - me[2], me[0] - q[2]); if (gap < R.gap) { R.gap = gap; R.at = name + ' z' + (c.mesh.position.z - playerWorldZ).toFixed(1) + ' hp' + c.hp; } }
        for (const e of document.querySelectorAll('.score-popup.world, .score-popup.award')) { const q = e.getBoundingClientRect(); if (!q.width || +getComputedStyle(e).opacity < 0.05) continue; R.pops++; if (q.left < me[2] && me[0] < q.right && q.top < me[3] - 2 && me[1] + 2 < q.bottom) { R.covered++; R.sample = name + ' ' + e.textContent; } }
    };
    for (const balls of [20, 56]) for (const fever of [false, true]) for (let lane = 0; lane < 5; lane++) for (const steer of [0, -1, 1]) for (const loose of [false, true]) {
        S.start(balls); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); if (fever) { S.fever(); S.tick(20); }
        const hps = [10, 20, 11, 25, 18]; hps[lane] = 3; const row = S.row(6, hps); if (loose) { row.forEach((c) => { c.rowId = 0; }); row[lane].active = false; row[lane].mesh.visible = false; } let turned = false;
        for (let i = 0; i < 60 && gameState === 'playing'; i++) { if (steer && !turned && cubes.some((c) => c.active && c.mesh.position.z - playerWorldZ < 0.2)) { turned = true; steerBy(steer); } S.tick(); look((fever ? 'fever' : 'run') + balls + ' lane' + lane + ' steer' + steer + (loose ? ' loose' : '')); }
    }
    return R;
})()`;
// 스테이지 문 이름이 배너·콤보 줄과 겹치는지. 콤보 줄을 띄워 둔 채 평지·오르막·내리막 한계에서, 그려진 스프라이트의 실제 위치로 잰다(제품 식을 베끼지 않는다).
const GATE = `(() => {
    const S = window.__S, el = document.getElementById('stage-banner'), v = new THREE.Vector3(), R = [];
    for (const fever of [false, true]) for (const k of [-1, 0, 1]) {
        S.start(20); hideBanner(); gameTimer = STAGE_SECONDS * (stageIndex + 1) - 2.95;
        curveY = curveTargetY = k * (0.002 + getDifficulty() * 0.0008) / 2; curveTimerY = 1e9; combo = 3; addCombo(); comboTimer = 1e9;
        const o = { fever, k, beamFull: 0, beamNear: 0, beamMax: 0, near: 0, nearMax: 0, clearFrames: 0, far: 0, shown: 0, banner: 0, combo: 0, worst: 0 };
        for (let i = 0; i < 260 && (stageGate.active || i < 5); i++) {
            if (fever && i === 60) { S.fever(); showBanner('FEVER!', 'x', '#fff'); }
            S.tick(); const s = archLabel.sprite;
            if (stageGate.active && stageArch.visible) {   // 빔: 멀리서는 또렷하고, 그려진 자리가 콤보 줄 높이와 겹치는 동안은 흐리다
                camera.updateMatrixWorld(); const beam = stageArch.children.find((m) => m.material === archBeamMat), c = comboDisplay().getBoundingClientRect(), y = (d) => { beam.getWorldPosition(v); v.y += d; v.project(camera); return v.z < 1 ? (-v.y * 0.5 + 0.5) * innerHeight : NaN; };
                // 기둥·빔의 꼭짓점을 투영한 사각형이 게이지 칸 상자와 겹치는 동안 불투명도
                const cell = gaugeEl.querySelector('.fg-cells').getBoundingClientRect(), over = stageArch.children.filter((m) => m.isMesh).filter((m) => { m.updateWorldMatrix(true, false); const b = [1e9, 1e9, -1e9, -1e9], q = m.geometry.parameters; for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { v.set(i * q.width / 2, j * q.height / 2, k * q.depth / 2).applyMatrix4(m.matrixWorld).project(camera); if (v.z >= 1) return false; const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b[0] < cell.right && cell.left < b[2] && b[1] < cell.bottom && cell.top < b[3]; });
                if (over.length) { o.near++; o.nearMax = Math.max(o.nearMax, archMat.opacity, archBeamMat.opacity); } if (archMat.opacity === 1) o.far++;
                if (archBeamMat.opacity === 1) o.beamFull++; if (y(0.175) < c.bottom && y(-0.175) > c.top) { o.beamNear++; o.beamMax = Math.max(o.beamMax, archBeamMat.opacity); }
            }
            if (!stageGate.active || !stageArch.visible || !s.visible || s.material.opacity <= 0.02) continue;
            o.shown++; if (el.classList.contains('show')) o.banner++;
            camera.updateMatrixWorld(); s.getWorldPosition(v); v.y += s.scale.y / 2; v.project(camera);
            const c = comboDisplay().getBoundingClientRect(), over = c.bottom - (-v.y * 0.5 + 0.5) * innerHeight;
            if (!(c.height > 10)) o.noCombo = 1; if (over > 0) { o.combo++; o.worst = Math.max(o.worst, Math.round(over)); }
        }
        o.passed = !stageGate.active; R.push(o);
    }
    return R;
})()`;
// 쌓인 칸의 맨 아래 숫자를 껐다 켜며 바뀐 픽셀 수를, 윗칸이 없을 때와 비교한다(가려지면 비율이 떨어진다).
const TOWER = `(() => {
    const S = window.__S, gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, out = [];
    const shot = () => { renderer.render(scene, camera); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const seen = (c) => { c.sprite.visible = true; const a = shot(); c.sprite.visible = false; const b = shot(); c.sprite.visible = true; let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++; return n; };
    for (const dz of [4, 8, 12, 20]) { S.start(20); S.tick(60); const t = [22, 5, 9].map((hp, i) => { const c = spawnCube(playerWorldZ + dz, 2, undefined, 0, i); c.hp = c.score = hp; updateCubeText(c); paintCube(c); return c; }); S.tick(1);
        const px = seen(t[0]); for (const c of t.slice(1)) c.mesh.visible = false; const free = seen(t[0]); out.push({ dz, px, ratio: +(px / free).toFixed(2), tex: t[0].mesh.material.map === CUBE_HAZARD_TEX }); }
    return out;
})()`;
// 꼬리와 날아오는 공이 실제로 그려지는지. 자리표의 visible 만 보면 옮겨 적기(drawBalls)가 빠져도 모른다. 묶음을 끄고 켠 두 렌더의 다른 픽셀 수와 count 를 본다(같은 칸의 두 번째 공은 0.03초 늦게 나온다: t < 0 은 뺀다).
const BATCH = `(() => {
    const S = window.__S, gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, R = [];
    const shot = () => { renderer.render(scene, camera); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n; };
    const look = (at) => { const on = shot(), same = diff(on, shot()), hide = (m) => { m.visible = false; const n = diff(on, shot()); m.visible = true; return n; }; R.push({ at, same, tail: tailBatch.count, wantTail: Math.min(ballCount - flyersInFlight - 1, 30), fly: flyerBatch.count, wantFly: flyers.filter((f) => f.active && !f.landed && f.t >= 0).length, tailPx: hide(tailBatch), flyPx: hide(flyerBatch) }); };
    S.start(8); S.tick(30); look('8');
    S.fly(20); look('flying'); S.tick(6); look('flying+6'); S.tick(60); look('landed');
    S.start(40); S.tick(30); look('40');
    return R;
})()`;
// 다음 줄 숫자의 흰 픽셀이 파편·입자를 켜고 껐을 때 바뀌는지 실제 렌더로 센다. under = 숫자를 끄면 그 자리에 파편·입자가 보이는 픽셀(검사가 비어 있지 않다는 근거).
// 작은 입자는 이 장면들에서 다음 줄까지 가지 않으므로, 숫자와 카메라 사이에 직접 놓고 그리는 순서만 확인한다.
const DEBRIS = `(() => {
    const S = window.__S, gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, R = {};
    const shot = () => { renderer.render(scene, camera); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    const far = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60;
    const pools = { shards, particles }; for (const k in pools) R[k] = { under: 0, covered: 0 };
    for (const lane of [0, 1, 2]) for (const gap of [2, 4, 8]) {
        S.start(24); S.tick(70); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.fever(); S.tick(30); S.row(4, [5, 5, 5, 5, 5]); const next = S.row(4 + gap, [34, 21, 13, 2, 2]); S.until(() => flyersInFlight > 0);
        for (let i = 0; i < 12; i++) {
            S.tick(3); if (next.some((c) => !c.active || c.mesh.position.z < playerWorldZ + 0.75)) break;
            next.forEach((c, n) => { const p = particles[n]; p.active = true; p.mesh.material.opacity = 1; p.mesh.scale.setScalar(1); c.sprite.getWorldPosition(p.mesh.position).lerp(camera.position, 0.3); });
            const show = (k, digits) => { for (const n in pools) for (const o of pools[n]) o.mesh.visible = o.active && n === k; for (const c of next) c.sprite.visible = digits; return shot(); };
            const on = show('', true), off = show('', false);
            for (const k in pools) { const a = show(k, true), b = show(k, false); for (let j = 0; j < on.length; j += 4) if (Math.min(on[j], on[j + 1], on[j + 2]) > 235 && far(on, off, j) && far(b, off, j)) { R[k].under++; if (far(a, on, j)) R[k].covered++; } }
            for (const n in pools) for (const o of pools[n]) o.mesh.visible = o.active; for (const c of next) c.sprite.visible = true;
        }
    }
    return R;
})()`;
// 주황 타격 뒤 12틱: 파편을 켜고 끈 머리 픽셀의 차이. 머리 = 연출을 끈 화면에서 두 머리 메시를 껐다 켤 때 바뀌는 픽셀(원의 0.9배 안, 내 공 수 제외).
// 대조로 두 머리의 renderOrder 를 0 으로 두면 0 보다 커야 한다(장면이 정말로 겹친다는 뜻).
const SHARD_HEAD = `(() => {
    const S = window.__S, gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, heads = [mainBallMesh, megaBallMesh], order = heads.map((m) => m.renderOrder), v = new THREE.Vector3(), R = { shards: [], size: HIT_FEEL[2].size, pixels: 0, over: 0, control: 0 };
    const far = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60;
    const shot = () => { renderer.render(scene, camera); const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); return p; };
    for (const lane of [0, 2, 4]) for (const seed of [1, 2, 3]) {
        S.start(40); currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane); S.tick(60); window.__reseed(seed); S.one(2, 34); S.until(() => cubesBrokenThisRun > 0); R.shards.push(shards.filter((s) => s.active).length);
        for (let i = 0; i < 12; i++) {
            S.tick(); const live = shards.filter((s) => s.active), show = (on) => { for (const s of live) s.mesh.visible = on; }, shown = heads.filter((m) => m.visible);
            for (const p of particles) p.mesh.visible = false; ballCountSprite.visible = false;
            show(false); const off = shot(); for (const m of shown) m.visible = false; const none = shot(); for (const m of shown) m.visible = true;
            show(true); const on = shot(); heads.forEach((m) => { m.renderOrder = 0; }); const zero = shot(); heads.forEach((m, k) => { m.renderOrder = order[k]; });
            ballCountSprite.visible = true; for (const p of particles) p.mesh.visible = p.active;
            const m = shown[shown.length - 1]; v.setFromMatrixPosition(m.matrixWorld).applyMatrix4(camera.matrixWorldInverse); const k = camera.projectionMatrix.elements[5] * H / 2 / -v.z, x = W / 2 + v.x * k, y = H / 2 + v.y * k, r = 0.9 * k * m.scale.x * (m === megaBallMesh ? 0.55 : BALL_RADIUS);
            for (let b = Math.floor(y - r); b <= y + r; b++) for (let a = Math.floor(x - r); a <= x + r; a++) { const j = (b * W + a) * 4; if (Math.hypot(a + 0.5 - x, b + 0.5 - y) > r || !far(off, none, j)) continue; R.pixels++; if (far(on, off, j)) R.over++; if (far(zero, off, j)) R.control++; }
        }
    }
    return R;
})()`;
const BLINK = `(() => {
    const S = window.__S, flips = (a) => a.filter((x, i) => i && x !== a[i - 1]).length, uniq = (a) => new Set(a).size;
    // 보이는 머리 반지름을 피버가 끝난 뒤까지 재서, 꺼지는 순간 크기가 튀지 않는지 본다.
    const head = () => megaBallMesh.visible ? 0.55 * megaBallMesh.scale.x : BALL_RADIUS * mainBallMesh.scale.x, jumps = [], off = []; let was = 0;
    const size = () => { const h = head(), y = megaBallMesh.visible ? megaBallMesh.position.y : mainBallMesh.position.y; if (was) jumps.push(Math.abs(h / was - 1)); was = h; off.push(Math.abs(ballCountSprite.position.z + h) + Math.abs(ballCountSprite.position.y - y)); };
    S.start(20); S.tick(40); S.fever(); S.tick(2); megaBallTimer = 2.2; const vis = [], col = [], warn = []; let turnAt = 0;
    while (megaBallTimer > 0.03) { S.tick(); size(); vis.push(megaBallMesh.visible); const c = megaBallMesh.material.emissive.getHex(); if (col.length && c !== col[col.length - 1]) turnAt = megaBallTimer; col.push(c); warn.push(gaugeEl.classList.contains('warn')); }
    const last = uniq(col.slice(-50)); for (let i = 0; i < 6; i++) { S.tick(); size(); } const over = !megaBallMesh.visible;
    S.start(20); invulnTimer = 1; const glow = []; for (let i = 0; i < 50; i++) { S.tick(); glow.push(mainBallMesh.material.emissiveIntensity); }
    S.start(20); invulnTimer = 0; const o = SB.activeSkin, skin = { ...o(), color: 0xff2d55 }; SB.activeSkin = () => skin; applyActiveSkin(); flickerTimer = 0.4; const flick = []; for (let i = 0; i < 20; i++) { S.tick(); flick.push(mainBallMesh.material.color.getHex()); }
    SB.activeSkin = () => ({ ...skin, rainbow: true }); applyActiveSkin(); S.tick(30); const rainbow = []; for (let i = 0; i < 60; i++) { S.tick(); rainbow.push(mainBallMesh.material.color.getHex()); } SB.activeSkin = o; applyActiveSkin();
    return { megaFlips: flips(vis), over, last, jump: +Math.max(...jumps).toFixed(3), badgeOff: +Math.max(...off).toFixed(3), megaColors: uniq(col), turnAt: +turnAt.toFixed(2), warnFlips: flips(warn), glow: uniq(glow), flick: uniq(flick), rainbow: uniq(rainbow) };
})()`;
async function rewardLayout(g, tag) {
    for (const m of ['fever', 'mega']) for (const [balls, want] of [[20, 'CUBES → BALLS'], [60, 'BALLS FULL']]) {
        const r = await g.T(LAYOUT + `('${m}', ${balls})`);
        check(`${tag} ${m} ${balls} 보상 문구·HUD·도로 숫자 겹침·잘림 0`, r.sub === want && !r.hits.length && !r.clipped && !r.digits, r);
    }
}
async function layout(b) {
    for (const [w, h] of SIZES) {
        const g = await openFast(b, src, { w, h });
        await g.T('window.__S.start(20); 0');
        await g.page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
        for (const m of ['charge', 'ready7', 'ready10', 'ready11']) {
            const r = await g.T(LAYOUT + `('${m}')`);
            check(`V10 ${w}x${h} ${m} HUD 겹침·잘림 0`, r.hits.length === 0 && !r.clipped, { sub: r.sub, gauge: r.gauge, hits: r.hits });
            check(`V10 ${w}x${h} ${m} 도로 숫자와 게이지 겹침 0`, r.digits === 0, r.digits ? { count: r.digits, worst: r.worst } : '');
        }
        await rewardLayout(g, `V10 ${w}x${h}`);
        const f = await g.T(FLIGHT);
        const why = { fevers: f.fevers, sample: f.sample };
        check(`V10 ${w}x${h} 날아오는 공이 다음 줄 숫자를 가리지 않고 길 안에 있음`, f.flyer > 1000 && f.digit === 0 && f.road === 0, { flyerFrames: f.flyer, onDigit: f.digit, offRoad: f.road, onMyCount: (100 * f.badge / f.flyer).toFixed(1) + '%', ...why });
        check(`V10 ${w}x${h} 피버가 끝나고 0.12초 안에 다 붙음`, f.fevers > 5 && f.late <= 0.12 + 1 / 60 + 1e-6, { late: +f.late.toFixed(3) });
        check(`V10 ${w}x${h} +N·−N 이 다음 줄 숫자·내 공 수와 겹치지 않고 서로 4px 이상 떨어짐`, f.pops > 500 && f.popDigit + f.popBadge + f.popPop + f.popOut === 0, { popFrames: f.pops, both: f.both, digit: f.popDigit, myCount: f.popBadge, eachOther: f.popPop, offscreen: f.popOut, ...why });
        const tw = await g.T(TOWERS);
        check(`V10 ${w}x${h} 탑·옆 칸 곁에서도 +N·−N 이 숫자·내 공 수를 덮지 않음`, tw.frames > 500 && tw.free === 0 && tw.over <= tw.frames * 0.005 && tw.badge + tw.pair + tw.out === 0, tw);
        const gate = await g.T(GATE);   // 320x568 에서 출발 직후 속도로 평지·오르막이면 문이 처음부터 콤보 줄 높이라 이름이 거의 안 보인다(배너가 단계를 알린다) → 그 화면만 내리막에서만 보임을 요구
        check(`V10 ${w}x${h} 스테이지 문 이름이 배너·콤보 줄과 겹치지 않음`, gate.every((o) => (o.k > 0 || (o.k === 0 && w < 390) || o.shown > 10) && !o.noCombo && o.banner === 0 && o.combo === 0 && o.passed), gate.map((o) => `${o.fever ? '피버' : '평소'} 오르막${o.k}: 보임 ${o.shown} 배너 ${o.banner} 콤보 ${o.combo}(${o.worst}px)${o.noCombo ? ' 콤보줄없음' : ''}`).join(' · '));
        check(`V10 ${w}x${h} 문의 빔이 콤보 줄 높이에서는 흐려짐`, gate.some((o) => o.beamFull > 10) && gate.reduce((n, o) => n + o.beamNear, 0) > 10 && gate.every((o) => o.beamMax <= 0.3), gate.map((o) => `${o.fever ? '피버' : '평소'} 오르막${o.k}: 또렷 ${o.beamFull} 겹침 ${o.beamNear} 최대 ${o.beamMax.toFixed(2)}`).join(' · '));
        check(`V10 ${w}x${h} 문의 기둥·빔이 게이지 뒤에서는 흐려짐`, gate.reduce((n, o) => n + o.near, 0) > 10 && gate.some((o) => o.far > 10) && gate.every((o) => o.nearMax <= 0.25), gate.map((o) => `${o.k}: 겹침 ${o.near} 최대 ${o.nearMax.toFixed(2)} 또렷 ${o.far}`).join(' · '));
        check(`V10 ${w}x${h} 배너 부제와 +N·−N 에 어두운 외곽선, 부제는 흰 글자`, await g.T(`(() => { showWorldPopup('+7', '#3dff8a', 'gain'); const css = [document.querySelector('#stage-banner .s'), worldPopups.gain.el].map((e) => getComputedStyle(e)), rim = (c) => c.textShadow.split(/,(?![^(]*\\))/).filter((t) => /rgb\\(8, 8, 26\\)/.test(t) && !/ 0px 0px 6px/.test(t)).length; return css[0].color === 'rgb(255, 255, 255)' && css.every((c) => rim(c) >= 8); })()`));
        check(`V10 ${w}x${h} 게이지 글에 어두운 바탕`, await g.T(`(() => { feverCharge = 11; megaBallTimer = 0; chargeNote.t = 0; updateFeverHUD(); return ['.fg-name', '.fg-sub', '.fg-count'].every((s) => getComputedStyle(gaugeEl.querySelector(s)).backgroundColor === 'rgba(8, 8, 24, 0.78)'); })()`));
        const n = await g.T(BADGE);
        check(`V10 ${w}x${h} 내 공 수와 칸 숫자 간격 ≥ 10px`, n.seen > 5000 && n.gap >= 10, { gap: n.rows ? +n.gap.toFixed(1) : '높이가 겹친 적 없음', at: n.at, seen: n.seen, level: n.rows });
        check(`V7 ${w}x${h} 부딪힐 수 있는 칸의 숫자는 켜져 있음`, n.live > 5000 && n.dark === 0, { live: n.live, dark: n.dark });
        check(`V10 ${w}x${h} 내 공 수를 팝업이 덮지 않음`, n.pops > 100 && n.covered === 0, { popups: n.pops, covered: n.covered, sample: n.sample });
        check('V8 페이지 오류 0', g.errors.length === 0, g.errors.slice(0, 2)); await g.close();
        const r = await openFast(b, src, { w, h, render: true });
        const s = await r.T(TOWER);
        check(`V10 ${w}x${h} 쌓인 칸: 맨 아래 숫자가 가려지지 않음`, s.every((x) => x.ratio >= 0.9 && x.px >= 25), s);
        const bt = await r.T(BATCH);
        check(`V6 ${w}x${h} 꼬리·날아오는 공이 실제로 그려지고 수가 맞음`, bt.every((o) => o.same === 0 && o.tail === o.wantTail && o.fly === o.wantFly && o.tailPx > 50 && (o.wantFly > 0 ? o.flyPx > 50 : o.flyPx === 0)) && bt.filter((o) => o.wantFly > 0).length >= 2, bt);
        const d = await r.T(DEBRIS);
        check(`V10 ${w}x${h} 칸 파편·입자가 다음 줄 숫자를 덮지 않음`, d.shards.under > 50 && d.particles.under > 50 && d.shards.covered + d.particles.covered === 0, d);
        const o = await r.T(SHARD_HEAD);
        check(`V10 ${w}x${h} 주황 파편이 머리를 덮지 않음(파편 12개·1.5배 그대로)`, o.pixels > 5000 && o.over === 0 && o.control > 0 && o.size === 1.5 && o.shards.every((n) => n === 12), o);
        check('V8 페이지 오류 0', r.errors.length === 0, r.errors.slice(0, 2)); await r.close();
    }
    for (const reduced of [false, true]) {
        const g = await openFast(b, src, { reduced });
        const r = await g.T(BLINK);
        check(`V11 ${reduced ? '동작 줄이기' : '보통'}: 큰 공을 껐다 켜지 않고, 주 공 크기로 이어지며, 마지막 1초 경고색 고정`, r.megaFlips === 0 && r.over && r.last === 1 && r.jump <= 0.04 && r.badgeOff < 0.001, r);
        if (reduced) check('V11 동작 줄이기: 큰 공·무적 빛·스킨 색이 깜빡이지 않고, 끝나기 1초 전 색이 한 번 바뀜', r.megaFlips === 0 && r.megaColors === 2 && r.turnAt > 0.9 && r.turnAt <= 1 && r.warnFlips === 1 && r.glow === 1 && r.flick === 1 && r.rainbow === 1, r);
        else check('V11 대조: 보통 설정에서는 게이지·무적 빛·스킨 색이 움직이고, 게이지 경고는 초당 3번 이하', r.megaColors > 5 && r.warnFlips > 3 && r.warnFlips <= 6 && r.glow === 2 && r.flick === 2 && r.rainbow > 10, r);
        await g.close();
    }
    const g = await openFast(b, src, { reduced: true });
    const r = await g.T(`(() => { const S = window.__S; S.start(20); S.one(2, 15); let moving = 0, pop = '', anim = ''; const watch = (n) => { for (let i = 0; i < n; i++) { S.tick(); if (!S.clean()) moving++; const e = [...document.querySelectorAll('.score-popup.world')].find((e) => /^\\+/.test(e.textContent)); if (e) { pop = e.textContent; anim = getComputedStyle(e).animationName; } } };
        watch(30); const lit = gaugeCells.filter((c) => c.classList.contains('on')).length; S.fever(); S.row(4, [5, 5, 5, 5, 5]); watch(70); S.row(4, [1, 1, 1, 1, 1]);
        return { moving, pop, anim, lit, balls: ballCount, ok: S.settled(), coins: (() => { let n = 0; const had = runCoins; spawnCoin(playerWorldZ + 1.5, currentLane); for (let i = 0; i < 40; i++) { S.tick(); n += coinFlies.filter((c) => c.active || c.mesh.visible).length + document.querySelectorAll('body > .coin-ico').length; } return runCoins === had + 1 ? n : -1; })(), plain: getComputedStyle(document.querySelector('.score-popup.plain') || (showScorePopup(5), document.querySelector('.score-popup.plain'))).animationName }; })()`);
    check('V11 동작 줄이기: 이동 연출 0, 칸 수·+N 유지', r.moving === 0 && r.coins === 0 && r.pop === '+10' && r.anim === 'none' && r.lit === 5 && r.balls === 15 && r.ok && r.plain === 'popupFade', r);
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
    // A·후보를 번갈아 11쌍, 쌍마다 먼저 재는 쪽을 바꾼다(기계 부하가 한쪽에만 실리지 않게). 중앙값끼리 비교하고 표본은 모두 찍는다.
    const PAIRS = 11, a = [], c = [];
    for (let i = 0; i < PAIRS; i++) for (const own of i % 2 ? [true, false] : [false, true]) (own ? c : a).push(await measure(own ? src : base));
    const mid = (v, k) => v.map((x) => x[k]).sort((x, y) => x - y)[(PAIRS - 1) / 2], ratio = mid(c, 'cpu') / mid(a, 'cpu');
    check('V9 피버 프레임 시간 ≤ A × 1.3', ratio <= 1.3, { A: a.map((x) => +x.cpu.toFixed(3)), B: c.map((x) => +x.cpu.toFixed(3)), ratio: +ratio.toFixed(2), syncRatio: +(mid(c, 'sync') / mid(a, 'sync')).toFixed(2), medians: [+mid(a, 'cpu').toFixed(3), +mid(c, 'cpu').toFixed(3)], syncA: a.map((x) => +x.sync.toFixed(2)), syncB: c.map((x) => +x.sync.toFixed(2)) });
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
        for (const [name, value] of [['FEVER_CHARGE', '10'], ['FEVER_TIER_CHARGE', '[1, 1, 1]'], ['FEVER_BALLS_PER_CUBE', '0'], ['COMBO_BREAK_CLEARS_FEVER', 'true'], ['ROW_SMALL_RANGE', '[0.25, 0.55]'], ['LOOP_FX', 'false']]) {
            const re = new RegExp(`(const ${name} = )[^;]+;`); if (!re.test(html)) throw new Error(name + ' 선언을 찾지 못했다'); html = html.replace(re, `$1${value};`);
        }
        writeFileSync(join(dir, 'b.html'), html);
        // 정책마다 새 페이지에서 20판을 한 번에(동기로) 돌린다. 예전에 A 끼리도 가끔 달랐던 원인(정렬 JIT)은 fastclock.js 에서 고정했다.
        // A 를 두 번 돌려 측정 자체가 재현되는지도 함께 본다.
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

// ---------------------------------------------------------------- occlude
// 도구 확인: 다음 줄 숫자 위 18px DOM 원과 머리 앞 파편을 놓으면 둘 다 잡히고, 치우면 0 이어야 한다(시작 때의 크기 단계 입자가 사라진 뒤에 놓는다).
const OCCL_PROOF = `(() => {
    const S = window.__S, O = window.__occl; O.rest(); S.start(20); S.tick(70); S.row(9, [3, 10, 16, 25, 5]); S.tick(3);
    const see = () => { const all = O.measure(), worst = (k) => all.filter((m) => m.o.kind === k).reduce((a, m) => m.ratio > a.ratio ? m : a), d = worst('숫자'), h = worst('머리'); return { digit: +d.ratio.toFixed(2), head: +h.ratio.toFixed(2), by: h.solid.length ? O.blame(h) : '', seen: all.filter((m) => m.o.kind === '숫자' && m.total >= 20).length, mine: all.find((m) => m.o.kind === '내 공 수').total, all }; };
    const clean = see(), t = clean.all.find((m) => m.o.kind === '숫자' && m.total >= 20).o;
    const el = document.createElement('div'); el.style.cssText = 'position:absolute;width:18px;height:18px;border-radius:50%;background:#ffd23f;left:' + (t.x - 9) + 'px;top:' + (t.y - 9) + 'px'; document.body.appendChild(el);
    const s = shards[0].mesh, was = s.position.clone(); megaBallMesh.getWorldPosition(s.position).lerp(camera.position, 0.3); s.scale.setScalar(1.5); s.visible = true; s.renderOrder = 5;
    const put = see(); el.remove(); s.visible = false; s.renderOrder = shards[1].mesh.renderOrder; s.position.copy(was);
    const gone = see(); for (const r of [clean, put, gone]) delete r.all; return { clean, put, gone };
})()`;
const OCCL_RUNS = [['greedy', 101], ['greedy', 1], ['surplus', 3], ['cheap', 101], ['cheap', 202], ['greedy:novice', 2]];
async function occlude(b) {
    const size = /^(\d+)x(\d+)$/.exec(base || ''); if (!size) throw new Error('occlude 의 세 번째 인자는 화면 크기다(예: 390x844)');
    const [w, h] = [+size[1], +size[2]], t0 = Date.now(), MAX_T = 55, late = () => Date.now() - t0 > 540000;
    const page = async () => { const g = await openFast(b, src, { w, h, init: REAL_CLOCK + readFileSync(here + 'fastclock.js', 'utf8') + readFileSync(here + 'domclock.js', 'utf8') }); await g.T(readFileSync(here + 'occlusion.js', 'utf8') + ';0'); return g; };
    const dir = mkdtempSync(join(tmpdir(), 'occlude-')), shots = {};   // 종류별로 가장 나쁜 3장만 남긴다
    const keep = async (g, { kind, ratio, name }) => {
        const list = shots[kind] ||= [], run = name.split('-')[0], old = list.find((s) => s.run === run); if (old ? old.ratio >= ratio : list.length >= 3 && list[2].ratio >= ratio) return;
        const file = join(dir, `${kind}-${name}`.replace(/[^\p{L}\p{N}.]+/gu, '_') + '.png'); await g.page.screenshot({ path: file, scale: 'css' });
        if (old) { list.splice(list.indexOf(old), 1); rmSync(old.file, { force: true }); }
        list.push({ run, ratio, file }); list.sort((a, b) => b.ratio - a.ratio); for (const s of list.splice(3)) rmSync(s.file, { force: true });
    };
    // 한 판. DOM 이 가린 표본은 그 요소를 껐다 켠 화면으로 실제 획을 확인한다.
    const play = async (g, [pol, seed], on) => {
        await g.T(`window.__occl.start('${pol}', ${seed}, ${MAX_T}); 0`);
        while (!late()) {
            const r = await g.T(`window.__occl.step(100, ${on})`);
            if (r.done) return g.T('window.__occl.end()');
            if (r.shot) await keep(g, r.shot);
            if (r.confirm) {
                const clip = r.confirm.clip, shot = async () => (await g.page.screenshot({ clip, scale: 'css' })).toString('base64'), a = await shot();
                await g.T('window.__occl.hide(true); 0'); const c = await shot(); await g.T('window.__occl.hide(false); 0');
                const v = await g.page.evaluate(([a, c, clip]) => window.__occl.stroke(a, c, clip), [a, c, clip]); if (v.ev) await keep(g, v.ev.shot);
            }
        }
        return null;
    };
    const plain = await page(), off = await play(plain, ['greedy', 1], false); await plain.close();
    const g = await page(), ends = {}; for (const r of [OCCL_RUNS[1], OCCL_RUNS[0], ...OCCL_RUNS.slice(2)]) { ends[r.join(' ')] = await play(g, r, true); console.log(`  ${r.join(' ')}: ${((Date.now() - t0) / 1000).toFixed(0)}초`); }
    const R = await g.T('window.__occl.S'), proof = await g.T(OCCL_PROOF), at = `${w}x${h}`;
    const long = (o) => o.kind === '머리' ? o.samples >= 3 : o.ratio >= 0.25 || o.samples >= 2, bad = R.hits.filter(long), of = (k) => bad.filter((o) => o.kind === k);
    R.head.runs = of('머리').length; const { hits, ...sum } = R; console.log(JSON.stringify(sum));
    for (const o of bad) console.log('  ' + JSON.stringify({ run: o.run, t: o.t, target: o.target, ratio: o.ratio, dur: +(o.samples * 0.05).toFixed(2), by: o.by }));
    console.log(`  기준 아래로 스친 것 ${hits.length - bad.length}건`); for (const k in shots) for (const s of shots[k]) console.log(`  화면 ${k} ${s.ratio}: ${s.file}`);
    check(`가림 ${at} 도구: 놓으면 잡히고 치우면 0`, proof.clean.seen >= 3 && proof.clean.mine >= 20 && proof.put.digit >= 0.25 && proof.put.head >= 0.15 && proof.put.by === '파편' && [proof.clean, proof.gone].every((o) => o.digit === 0 && o.head === 0), proof);
    check(`가림 ${at} 측정을 켜도 판이 같다`, !!off && JSON.stringify(off) === JSON.stringify(ends['greedy 1']), { off, on: ends['greedy 1'] });
    check(`가림 ${at} 여섯 판을 모두 쟀다`, Object.values(ends).every(Boolean) && Object.keys(ends).length === 6, `${((Date.now() - t0) / 1000).toFixed(0)}초`);
    check(`가림 ${at} 표본 수: 숫자 3,000 · 피버 6 · 주황 타격 10 이상`, R.digits >= 3000 && R.fevers >= 6 && R.orange >= 10, { digits: R.digits, small: R.small, fevers: R.fevers, orange: R.orange });
    check(`가림 ${at} 다음 줄 숫자`, of('숫자').length === 0, `${of('숫자').length}건`);
    check(`가림 ${at} 내 공 수`, of('내 공 수').length === 0, `${of('내 공 수').length}건`);
    check(`가림 ${at} 머리`, of('머리').length === 0, `${of('머리').length}건, 최대 ${R.head.worst}`);
    check('V8 페이지 오류 0', g.errors.length + plain.errors.length === 0, g.errors.concat(plain.errors).slice(0, 2)); await g.close();
}

async function readability(b) {
    const init = REAL_CLOCK + readFileSync(here + 'fastclock.js', 'utf8') + readFileSync(here + 'domclock.js', 'utf8');
    for (const [w, h] of SIZES) for (const reduced of [false, true]) {
        const g = await openFast(b, src, { w, h, reduced, init });
        const r = await g.T(readFileSync(here + 'readability.js', 'utf8'));
        const [a, low, c] = r.reversal, tag = w + 'x' + h + (reduced ? ' reduced' : '');
        check(tag + ' 공 수 획', !r.clipped && r.minGap >= 0 && !r.stale && r.centered && r.jumps && r.megas, r);
        check(tag + ' 배너 퇴장·복귀', !r.overlaps && r.fade && r.back && (w !== 390 || reduced || (r.fade44 && r.back44)));
        check(tag + ' CSS 전환 재지정', 1 > a && a > low && low > 0 && c > low);
        check(tag + ' page errors', !g.errors.length, g.errors);
        await g.close();
    }
}
async function legend(b) {
    for (const [w, h] of SIZES) for (const reduced of [false, true]) {
        const g = await openFast(b, src, { w, h, reduced });
        const tag = w + 'x' + h + (reduced ? ' reduced' : '');
        const bad = await g.T(`(() => {
            const S = window.__S, visible = ${legendVisible}, failures = [];
            S.start(8);
            const sub = gaugeEl.querySelector('.fg-sub'), entries = [...sub.children];
            const bar = () => JSON.stringify(gaugeEl.querySelector('.fg-cells').getBoundingClientRect());
            const initial = bar();
            function expect(name, ok) {
                if (!ok || bar() !== initial || sub.getBoundingClientRect().height !== 16) failures.push(name);
            }
            const restored = () => visible() && entries.every((node, i) => node === sub.children[i]);
            const hidden = () => invulnTimer > 0 && sub.childNodes.length === 0;
            expect('start', visible());
            shieldActive = true; S.one(2, 50); S.tick(20);
            expect('shield', !shieldActive && hidden());
            S.until(() => invulnTimer <= 0);
            expect('shield expiry', restored());
            const old = reviveOptions;
            reviveOptions = () => ({ gemCost: 5, adOk: true, gemOk: true, gemUpsell: false, any: true });
            ballCount = 0; triggerDeath(); reviveOptions = old;
            if (gameState !== 'revive' || gaugeEl.getClientRects().length) failures.push('death HUD hidden');
            doRevive(); clearInterval(reviveInterval); reviveInterval = null;
            expect('revive', hidden());
            S.until(() => invulnTimer <= 0);
            expect('revive expiry', restored());
            feverCharge = 6; S.one(2, 2);
            S.until(() => gaugeEl.dataset.sub === 'plus', 30);
            expect('plus', !sub.children.length && sub.textContent === '+1');
            S.tick(40);
            expect('ready', !sub.children.length && sub.textContent === 'HIT ORANGE');
            activateMegaBall(); S.tick();
            expect('mega', !sub.children.length && sub.textContent === 'CUBES → BALLS');
            for (const mode of ['mega', 'fever']) {
                S.start(20);
                if (mode === 'fever') S.fever(); else activateMegaBall();
                S.tick();
                const match = text => gaugeEl.dataset.mode === mode && !sub.children.length && sub.textContent === text;
                expect(mode + ' reward', match('CUBES → BALLS'));
                ballCount = 56; S.tick();
                expect(mode + ' cap', match('BALLS FULL'));
                megaBallTimer = 1; S.tick();
                expect(mode + ' ending', match('ENDING!'));
                chargeNote.text = '+2'; chargeNote.t = 0.6; S.tick();
                expect(mode + ' charge', match('+2'));
                S.tick(40);
                expect(mode + ' ending again', match('ENDING!'));
            }
            S.start(8);
            expect('restart', feverCharge === 0 && restored());
            return failures;
        })()`);
        check(tag + ' 충전 안내 복귀·위치 고정', !bad.length, bad);
        await g.page.addStyleTag({ content: '*{transition:none!important;animation:none!important}' });
        const r = await g.T(LAYOUT + "('charge')");
        check(tag + ' 충전 안내 HUD·도로 숫자 겹침·잘림 0', r.sub === '+1+2+5' && !r.hits.length && !r.clipped && !r.digits, r);
        await rewardLayout(g, tag);
        check(tag + ' page errors', !g.errors.length, g.errors);
        await g.close();
    }
}
const modes = { audit, states, layout, perf, rollback, occlude, readability, legend };
if (!modes[mode] || !src) { console.error('사용법: node tools/play/check-loop.mjs <audit|states|layout|perf|rollback|readability|legend> <후보.html> [A.html] | occlude <후보.html> <화면 크기>'); process.exit(2); }
const b = await launch();
try { await modes[mode](b); } finally { await b.close(); }
console.log(failed ? `${mode}: ${failed}건 실패` : `${mode}: 전부 통과`);
process.exit(failed ? 1 : 0);
