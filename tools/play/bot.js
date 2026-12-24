// 게임 모듈 스코프에서 평가된다(window.__T). 화면에 보이는 정보(칸 HP·공 수·위치)만 쓴다.
// 정책: cheap=가장 싼 칸, greedy=부술 수 있는 가장 비싼 칸, surplus=여유분만 비싸게, random=살 칸 아무거나,
// gauge=평소 싸게·게이지가 한 방 남으면 비싼 칸, poor=공을 일부러 10개 이하로 유지.
window.__runBot = (p, s, o) => { const g = window.__botGen(p, s, o); let r; do { r = g.next(); if (!r.done) window.__tick(); } while (!r.done); return r.value; };
window.__botGen = function* (policy, seed, opt = {}) {
    const look = opt.look ?? 1.5, err = opt.err ?? 0, maxT = opt.maxT ?? 240, jitter = opt.jitter ?? 0;
    window.__reseed(seed); let ra = seed * 7919 + 13;
    const R = () => { ra = (ra * 1103515245 + 12345) & 0x7fffffff; return ra / 0x7fffffff; };
    document.getElementById('tap-to-play').click();
    for (let i = 0; i < 5 && gameState !== 'playing'; i++) yield;
    const m = { policy, seed, balls: [], breaks: 0, big: 0, small: 0, rows: 0, rowOpts: 0, fever: 0, peak: 0, tFlush: 0 };
    let fb0 = -1, lastBroken = 0, prevBalls = ballCount, nextMark = 5, jumpKey = null, skip = new Map();
    while (gameState === 'playing' && gameTimer < maxT) {
        const v = velocity.z, z0 = playerWorldZ, inv = megaBallTimer > 0 || invulnTimer > 0;
        const G = [];
        const add = (z, o) => { const dz = z - z0; if (dz < 0.6 || dz > v * look * 1.8) return; let g = G.find((g) => Math.abs(g.z - z) < 1.3); if (!g) G.push(g = { z, it: [] }); g.it.push(o); };
        for (const c of cubes) if (c.active && !c.ghost && !(c.rowId && c.rowId === passedRowId) && c.originalPos.y < 1.2) add(c.mesh.position.z, { k: 'c', c, x: laneX(c) });
        for (const w of walls) if (w.active) add(w.mesh.position.z, { k: 'w', x: laneX(w) });
        for (const b of freeBallItems) if (b.active) add(b.mesh.position.z, { k: 'b', n: b.count, x: laneX(b) });
        for (const b of megaBallItems) if (b.active) add(b.mesh.position.z, { k: 'm', x: laneX(b) });
        for (const b of coinItems) if (b.active) add(b.mesh.position.z, { k: 'o', x: laneX(b) });
        for (const b of bars) if (b.active && !b.hit) add(b.mesh.position.z, { k: b.kind, bar: b, x: b.mesh.position.x });
        G.sort((a, b) => a.z - b.z);
        const cost = (g, lane, balls) => {
            let s = 0, spend = 0; const lx = laneToX(lane);
            for (const o of g.it) {
                if (o.k === BAR_SWEEPER) { if (!inv && Math.abs(o.x - lx) < o.bar.halfW + 0.4) s += 8 + balls * 0.4; continue; }
                if (Math.abs(o.x - lx) > 0.3) continue;
                if (o.k === 'c') {
                    const hp = o.c.type === IRON_CUBE_TYPE ? 1e9 : o.c.hp;
                    if (inv) s -= 2; else if (hp >= balls) s += 1000;
                    else { spend = hp;
                        const row = !!o.c.rowId, f = hp / balls;
                        s += policy === 'cheap' ? hp : policy === 'greedy' ? (row ? -hp * 1.5 : -hp * 0.5) : policy === 'random' ? 0 : policy === 'gauge' ? (FEVER_CHARGE - feverCharge <= FEVER_CHARGE * 0.42 && f >= 0.7 ? -30 : hp) : policy === 'poor' ? (balls - hp >= 1 && balls > 10 ? -hp * 1.5 : -hp) : (balls - hp >= 10 ? -hp * 1.2 : hp * 2);
                        if (window.__botValue) s += window.__botValue(o.c, balls, policy); }
                } else if (o.k === 'w') s += 25; else if (o.k === 'b') s -= o.n * 2.2; else if (o.k === 'm') s -= 40; else if (o.k === 'o') s -= 0.4;
            }
            return [s, spend];
        };
        const g1 = G[0] && (G[0].z - z0) / v < look ? G[0] : null;
        if (g1) {
            const tta = (g1.z - z0 - 0.7) / v; const key = Math.round(g1.z);
            const near = G.slice(0, 4).filter((g) => (g.z - z0) / v < look * 1.6);
            const cur = nextLane; let best = null;
            const rec = (i, lane, balls, zc) => { if (i >= near.length) return 0; let b = 1e12; for (let l = 0; l < 5; l++) { const need = Math.abs(l - lane) * (LANE_WIDTH / SIDE_SPEED + 0.02); const have = (near[i].z - zc - (i ? 0 : 0.7)) / v; if (need > have && l !== lane) continue; const [s, sp] = cost(near[i], l, balls); const t = s + Math.abs(l - lane) * 0.15 + (i < 2 ? 0.85 * rec(i + 1, l, balls - sp, near[i].z) : 0); if (t < b) { b = t; if (i === 0) best = l; } } return b; };
            rec(0, cur, ballCount, z0);
            if (err && !skip.has(key)) skip.set(key, R() < err ? Math.floor(R() * 5) : -1);
            if (err && skip.get(key) >= 0) best = skip.get(key);
            const tgt = steerTarget !== null ? steerTarget : nextLane;
            if (best !== null && best !== tgt && tta > 0.1) steerBy(best > tgt ? 1 : -1);
        }
        for (const b of bars) if (b.active && !b.hit && (b.kind === BAR_HURDLE || b.kind === BAR_LASER) && canJump) {
            const t = (b.mesh.position.z - z0) / v; const k = b.mesh.position.z.toFixed(1);
            if (t > 0.05 && t < 0.24 && jumpKey !== k) { jumpKey = k; if (R() >= err) jump(); }
        }
        const pb = ballCount, cb = cubesBrokenThisRun, mt = megaBallTimer > 0;
        yield;
        if (cubesBrokenThisRun > cb && !mt) { m.breaks++; const f = (pb - ballCount) / pb; if (f >= 0.45) m.big++; if (f <= 0.2) m.small++; }
        if (ballCount >= 22) m.tFlush += 1 / 60;
        if (megaBallTimer > 0) m.fever += 1 / 60;
        if (megaBallTimer > 0 && fb0 < 0) fb0 = ballCount; if (megaBallTimer <= 0 && fb0 >= 0) { if (gameTimer > 20 && ballCount - fb0 >= 8) m.feverGain = (m.feverGain || 0) + 1; fb0 = -1; }
        m.peak = Math.max(m.peak, ballCount);
        if (gameTimer >= nextMark) { m.balls.push(ballCount); nextMark += 5; }
    }
    if (m.feverGain === undefined) m.feverGain = 0; m.t = gameTimer; m.score = score + Math.floor(gameTimer); m.coins = runCoins; m.fevers = feversThisRun; m.cubes = cubesBrokenThisRun; m.combo = bestComboThisRun; m.dist = Math.round(maxDistThisRun); m.why = deathReason.slice(0, 28);
    if (window.__extra) m.x = eval(window.__extra);
    for (let i = 0; i < 120 && document.getElementById('result-screen').style.display !== 'flex'; i++) { const rv = document.getElementById('revive-screen'); if (rv.style.display === 'flex') declineRevive(); if (gameState === 'playing') { ballCount = 0; triggerDeath(); } yield; }
    return m;
    function laneX(o) { return o.originalPos ? o.originalPos.x : o.mesh.position.x; }
};
