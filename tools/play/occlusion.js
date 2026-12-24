// 게임 모듈 스코프에서 평가된다(window.__T). 연출이 다음 줄 숫자·내 공 수·머리를 가린 비율을 잰다. 규칙과 난수는 건드리지 않는다.
// 같은 프레임을 두 번 그린다: R = 코스 물체·머리·꼬리만, A = 전부. 코스 목록에 없는 물체는 모르는 것까지 연출로 친다(새 연출도 자동으로 걸린다).
// 먼저 harness 가 window.__rr(진짜 렌더)을 두고 renderer.render 를 비워 둔다. 화면 배율은 1이어야 한다(DOM px = 렌더 px).
window.__occl = (() => {
    const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, N = W * H * 4;
    const buf = { R: new Uint8Array(N), A: new Uint8Array(N), X: new Uint8Array(N) }, v = new THREE.Vector3();
    const SKIP = ['sparkle-layer', 'fever-fx'];   // A 에도 있는 배경 효과(별 · 가장자리 빛)
    const course = new Set([skyMesh, tailBatch, roadMesh, stageArch, bestLineGroup, mainBallMesh, megaBallMesh, ballCountSprite, ...roadStrips.map((s) => s.mesh)]);
    for (const pool of [cubes, walls, bars, freeBallItems, megaBallItems, coinItems]) for (const o of pool) course.add(o.mesh);
    const names = new Map([[flyerBatch, '날아오는 공'], ...shards.map((s) => [s.mesh, '파편']), ...particles.map((p) => [p.mesh, '입자']), ...(typeof coinFlies === 'undefined' ? [] : coinFlies.map((c) => [c.mesh, '날아가는 코인']))]);
    const effects = () => [...scene.children, ...mainBallGroup.children].filter((o) => o !== mainBallGroup && !o.isLight && !course.has(o) && o.visible);
    const rgb = (p, q, i) => Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 60;
    const pale = (p, i) => p[i] >= 150 && p[i + 1] >= 150 && p[i + 2] >= 150;   // 칸 숫자는 흰색, 내 공 수는 옅은 민트
    // 측정 렌더가 난수를 써도 판의 난수열은 그대로다
    const draw = (to, hidden = []) => {
        const r0 = Math.random; Math.random = () => 0.5; for (const o of hidden) o.visible = false;
        try { window.__rr(scene, camera); if (to) gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf[to]); } finally { for (const o of hidden) o.visible = true; Math.random = r0; }
    };
    // 월드 점과 반크기 → 화면 사각형(px, 위가 0)
    const rectAt = (p, hw, hh) => {
        v.copy(p).applyMatrix4(camera.matrixWorldInverse); const k = camera.projectionMatrix.elements[5] * H / 2 / -v.z;
        const x = W / 2 + v.x * k, y = H / 2 - v.y * k; return { x, y, k, l: x - hw * k, r: x + hw * k, t: y - hh * k, b: y + hh * k };
    };
    const pixels = (o, keep) => {   // 사각형 안에서 keep 인 픽셀의 [버퍼 위치, x, y]
        const out = []; for (let y = Math.max(0, Math.floor(o.t)); y < Math.min(H, Math.ceil(o.b)); y++) for (let x = Math.max(0, Math.floor(o.l)); x < Math.min(W, Math.ceil(o.r)); x++) { const i = ((H - 1 - y) * W + x) * 4; if (keep(i, x, y)) out.push([i, x, y]); } return out;
    };
    const targets = () => {
        const out = [], at = new THREE.Vector3();
        const row = cubes.filter((c) => { const dz = c.mesh.position.z - playerWorldZ; return c.active && c.mesh.visible && c.sprite.visible && c.type !== IRON_CUBE_TYPE && c.hp > 0 && dz >= 1.5 && dz <= 24; });
        const z = Math.min(...row.map((c) => c.mesh.position.z));
        for (const c of row) if (c.mesh.position.z < z + 1.3) {
            const n = String(c.hp).length, font = n >= 3 ? 64 : 84;
            out.push({ kind: '숫자', key: 'c' + cubes.indexOf(c), name: '숫자 ' + c.hp, sprites: [c.sprite], cube: c, ...rectAt(c.sprite.getWorldPosition(at), n * font * 0.556 / 256 * 0.72 + 0.01, (font * 0.72 + 8) / 256 * 0.72) });
        }
        out.push({ kind: '내 공 수', key: 'balls', name: '내 공 수 ' + shownBalls(), sprites: [ballCountSprite], ...rectAt(ballCountSprite.getWorldPosition(at), String(shownBalls()).length * 26 / 256 * 1.1 + 0.01, 36 / 256 * 0.55) });
        const head = megaBallMesh.visible ? megaBallMesh : mainBallMesh, rad = 0.9 * (megaBallMesh.visible ? 0.55 : BALL_RADIUS) * head.scale.x;
        out.push({ kind: '머리', key: 'head', name: '머리', round: true, ...rectAt(head.getWorldPosition(at), rad, rad) });
        return out;
    };
    const label = (el) => el.id ? '#' + el.id : (el.parentElement && el.parentElement !== document.body ? label(el.parentElement) + ' ' : 'body>') + el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '');
    // 칠한 것이 있고 조상까지 곱한 불투명도가 0.2 를 넘는 상자. 글자는 글자 사각형, 반경 50% 는 타원
    const domBoxes = () => {
        const out = [], alpha = (c) => c === 'transparent' ? 0 : (c.match(/^rgba\((?:[^,]+,){3}\s*([\d.]+)\)/) || [0, 1])[1] * 1;
        const put = (el, b, oval) => { if (b.width > 0 && b.height > 0) out.push({ el, l: b.left, r: b.right, t: b.top, b: b.bottom, oval }); };
        const walk = (el, op) => {
            if (el === renderer.domElement || SKIP.includes(el.id) || /^(SCRIPT|STYLE)$/.test(el.tagName)) return;
            const s = getComputedStyle(el); if (s.display === 'none') return; op *= +s.opacity; if (op <= 0.2) return;
            if (s.visibility === 'visible') {
                const border = ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(s[`border${k}Width`]) > 0 && alpha(s[`border${k}Color`]) * op > 0.2);
                if (alpha(s.backgroundColor) * op > 0.2 || s.backgroundImage !== 'none' || border) put(el, el.getBoundingClientRect(), s.borderTopLeftRadius === '50%');
                if (alpha(s.color) * op > 0.2) for (const n of el.childNodes) if (n.nodeType === 3 && n.data.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) put(el, b, false); }
            }
            for (const c of el.children) walk(c, op);
        };
        for (const c of document.body.children) walk(c, 1);
        return out;
    };
    const inBox = (b, x, y) => { x += 0.5; y += 0.5; if (x < b.l || x >= b.r || y < b.t || y >= b.b) return false; if (!b.oval) return true; const u = (x - (b.l + b.r) / 2) / (b.r - b.l) * 2, w = (y - (b.t + b.b) / 2) / (b.b - b.t) * 2; return u * u + w * w <= 1; };
    // 한 프레임. 기준 가까이 가린 대상은 숫자(머리)를 끈 렌더로 진짜 획만 남겨 다시 센다. 결과: [{ 대상, total, by3d(가린 픽셀), dom }]
    const measure = () => {
        const fx = effects(); draw('R', fx); draw('A'); const boxes = domBoxes(), out = [];
        for (const o of targets()) {
            const near = boxes.filter((b) => b.l < o.r && b.r > o.l && b.t < o.b && b.b > o.t), round = (x, y) => !o.round || Math.hypot(x + 0.5 - o.x, y + 0.5 - o.y) <= (o.r - o.l) / 2;
            let px = pixels(o, (i, x, y) => o.round ? round(x, y) : pale(buf.R, i));
            const count = () => { const solid = px.filter(([i]) => rgb(buf.R, buf.A, i)), dom = px.filter(([, x, y]) => near.some((b) => inBox(b, x, y))); return { solid, dom, ratio: new Set([...solid, ...dom]).size / Math.max(1, px.length) }; };
            let c = count();
            if (px.length >= 20 && c.ratio >= (o.round ? 0.1 : 0.05)) {
                draw('X', [...fx, ...(o.round ? [mainBallMesh, megaBallMesh].filter((m) => m.visible) : o.sprites)]);
                px = pixels(o, (i, x, y) => rgb(buf.R, buf.X, i) && (o.round ? round(x, y) : pale(buf.R, i))); c = count();
            }
            out.push({ o, total: px.length, solid: c.solid, dom: c.dom, ratio: c.ratio, els: [...new Set(near.filter((b) => c.dom.some(([, x, y]) => inBox(b, x, y))).map((b) => b.el))], fx });
        }
        return out;
    };
    // 연출을 종류별로 하나씩 꺼서 가장 많이 돌아온 것
    const blame = (m) => {
        const kinds = new Map(); for (const o of m.fx) { const k = names.get(o) || '모르는 물체 ' + (o.name || o.type); kinds.set(k, [...(kinds.get(k) || []), o]); }
        let best = ['', 0]; for (const [k, list] of kinds) { draw('X', list); const n = m.solid.filter(([i]) => !rgb(buf.R, buf.X, i)).length; if (n > best[1]) best = [k, n]; }
        return best[0] || '여러 연출';
    };

    const S = { frames: 0, digits: 0, small: 0, perspective: 0, fevers: 0, orange: 0, head: { worst: 0, runs: 0 }, coinOnFace: 0, hits: [], skip: SKIP.map((s) => '#' + s) };
    const charge0 = chargeFever; chargeFever = function (n, cube, tier) { if (tier === 2 && !(megaBallTimer > 0)) S.orange++; charge0(n, cube, tier); };
    const mega0 = activateMegaBall; activateMegaBall = function () { if (feverMegaActive && !(megaBallTimer > 0)) S.fevers++; mega0(); };
    let gen = null, run = '', max = 55, n = 0, queue = [], open = new Map(), cur = null;
    const limit = (o) => o.kind === '머리' ? 0.15 : 0.1;
    const close = () => { for (const [k, h] of open) if (h.last < n) { open.delete(k); delete h.last; S.hits.push(h); } };
    const settle = (m, ratio, by) => {   // 확정된 비율을 이어진 표본끼리 묶는다. 새 최댓값이면 화면을 남기라고 알린다
        if (m.o.kind === '머리') S.head.worst = Math.max(S.head.worst, +ratio.toFixed(3));
        if (ratio < limit(m.o)) return null;
        let h = open.get(m.o.key); if (!h) open.set(m.o.key, h = { run, t: +gameTimer.toFixed(2), target: m.o.name, kind: m.o.kind, ratio: 0, samples: 0, by });
        h.samples++; h.last = n; if (ratio <= h.ratio) return null;
        h.ratio = +ratio.toFixed(3); h.by = by; return { shot: { kind: h.kind + '-' + by, ratio: h.ratio, name: `${run}-${gameTimer.toFixed(2)}` } };
    };
    // 다음 확정 대상까지 처리한다. DOM 이 가린 대상은 harness 가 그 요소를 껐다 켠 화면을 찍어 stroke() 로 획을 확인한다.
    const drain = () => {
        while (queue.length) {
            const m = cur = queue.shift();
            if (m.dom.length) { draw(null); return { confirm: { clip: { x: Math.max(0, Math.floor(m.o.l)), y: Math.max(0, Math.floor(m.o.t)), width: Math.ceil(m.o.r - m.o.l) + 2, height: Math.ceil(m.o.b - m.o.t) + 2 } } }; }
            const ev = settle(m, m.ratio, m.solid.length ? blame(m) : ''); if (ev) { draw(null); return ev; }
        }
        return null;
    };
    return {
        S, measure, blame, draw,
        // 앞 판의 결과 화면 타이머·입자가 다음 장면에 남지 않게 다 흘려보내고 메뉴로 간다
        rest() { if (gameState !== 'menu') { if (gameState === 'playing') goHome(); for (let i = 0; i < 240; i++) window.__tick(); goHome(); } },
        start(p, seed, t) { const [pol, k] = p.split(':'); run = p + ' ' + seed; max = t; n = 0; open.clear(); this.rest(); gen = window.__botGen(pol, seed, k ? { look: 0.9, err: 0.12 } : {}); gen.next(); },
        // 표본 count 개까지 진행. on = false 면 재지 않고 판만 돌린다
        step(count, on = true) {
            let ev = drain(); if (ev) return ev;
            for (let s = 0; s < count; s++) {
                close();
                for (let i = 0; i < 3; i++) { window.__tick(); if (gen.next().done || gameState !== 'playing' || gameTimer >= max) { n += 2; close(); return { done: true }; } }
                n++; if (!on) continue;
                S.frames++; const all = measure();
                for (const m of all) {
                    if (m.o.kind !== '머리') { if (m.total < 20) { S.small++; if ((m.o.r - m.o.l) * (m.o.b - m.o.t) >= 120) S.perspective++; continue; }   // perspective = 화면에서는 큰데 앞의 코스 물체나 화면 끝에 가려 안 보이는 것
                        if (m.o.kind === '숫자') S.digits++; }
                    if (m.ratio >= limit(m.o)) queue.push(m); else settle(m, m.ratio, '');
                }
                // 날아가는 코인이 다음 줄 칸의 면을 덮는 시간(판정에는 쓰지 않는다)
                if (typeof coinFlies !== 'undefined') { const at = new THREE.Vector3(), face = all.filter((m) => m.o.cube).map((m) => rectAt(m.o.cube.mesh.getWorldPosition(at), 0.45, 0.45)); if (coinFlies.some((c) => c.active && (() => { const q = rectAt(c.mesh.position, 0, 0); return face.some((f) => q.x > f.l && q.x < f.r && q.y > f.t && q.y < f.b); })())) S.coinOnFace = +(S.coinOnFace + 0.05).toFixed(2); }
                ev = drain(); if (ev) return ev;
            }
            return {};
        },
        hide(on) { for (const e of cur.els) { if (on) { e.__vis = e.style.visibility; e.style.setProperty('visibility', 'hidden', 'important'); } else e.style.visibility = e.__vis; } },
        // 켠 화면과 끈 화면(PNG base64)이 다른 픽셀 = 실제 획
        async stroke(a, b, clip) {
            const read = async (s) => { const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); c.drawImage(bmp, 0, 0); return c.getImageData(0, 0, bmp.width, bmp.height); };
            const p = await read(a), q = await read(b), m = cur, solid = new Set(m.solid), hit = (x, y) => { const i = ((y - clip.y) * p.width + x - clip.x) * 4; return i >= 0 && i < p.data.length && rgb(p.data, q.data, i); };
            const dom = m.dom.filter(([, x, y]) => hit(x, y)); for (const d of dom) solid.add(d);
            const ratio = solid.size / Math.max(1, m.total), by = dom.length >= m.solid.length ? [...new Set(m.els.map(label))].join(', ') : blame(m);
            const ev = settle(m, ratio, by); if (ev) draw(null); return { ratio, ev };
        },
        end() { return { score, balls: ballCount, coins: runCoins, t: gameTimer, cubes: cubesBrokenThisRun, combo: bestComboThisRun, dist: maxDistThisRun, next: Math.random() }; },
        set cur(m) { cur = m; }, get cur() { return cur; },
    };
})();
