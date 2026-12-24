// r2 harness — tail path-following (03_design.frozen.md §3).
// usage:
//   node run.mjs prepare                 served copies + SHA + patch-body check (+ diff-scope when HEAD != BASE)
//   node run.mjs runs <base|cand|base,cand> [regex] [reps=2]   deterministic runs → out/runs/*.jsonl
//   node run.mjs aa                      A/A gate over all run pairs present → out/aa.json
//   node run.mjs noise                   BASE×BASE perf noise (2 pairs × 5-run groups) → out/frozen_thresholds.json
//   node run.mjs perf                    BASE/CAND alternating S0 ×5 → out/perf.json
//   node run.mjs shots                   G 12 pairs (blind) → out/shots/, out/blindkey.json
//   node run.mjs slice1                  D2 30Hz kink error + S3 pass counts (BASE) → out/slice1.json
//   node run.mjs metrics                 raw → out/metrics.json, console.json, table.md (deterministic)
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '/Users/mark/repos/Game/ThreadMaze/node_modules/playwright/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROUND = dirname(HERE);
const WT = join(dirname(ROUND), 'wt2');
const SERVE = join(HERE, 'serve');
const OUT = join(HERE, 'out');
const RUNS = join(OUT, 'runs');
const SHOTS = join(OUT, 'shots');
const BASE_REF = '73837f2';
const THREE_LOCAL = '/Users/mark/.codex/visualizations/2026/11/30/01a22c3d-98f5-7d20-8aca-6090caa73b66/balldozer-seed10-20261201/playable/three-r160.min.js';
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ANCHOR = '// Start render loop';
// cross-origin isolation → performance.now() resolution 5 µs instead of 100 µs (tick wall times for H)
const ISO_HEADERS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };
const H0_SRC = readFileSync(join(HERE, 'h0.js'), 'utf8');
const P_SRC = readFileSync(join(HERE, 'probe.txt'), 'utf8');
const SEEDS = [101, 202, 303];
const sha = (s) => createHash('sha256').update(s).digest('hex');
const git = (...a) => execFileSync('git', ['-C', WT, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
mkdirSync(RUNS, { recursive: true });
mkdirSync(SHOTS, { recursive: true });

// ---------------------------------------------------------------- prepare
function patch(src) {
    const n = src.split(ANCHOR).length - 1;
    if (n !== 1) throw new Error(`anchor found ${n}x (need exactly 1)`);
    return src.replace(ANCHOR, P_SRC + ANCHOR);
}
function patchBody(build, src, served) {
    const dir = join(HERE, 'tmpdiff'); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, build + '.src.html'), src);
    const r = spawnSync('diff', ['-u', join(dir, build + '.src.html'), join(SERVE, build, 'index.html')], { encoding: 'utf8', maxBuffer: 64 << 20 });
    const body = r.stdout.split('\n').filter((l) => !l.startsWith('---') && !l.startsWith('+++') && !l.startsWith('@@')).join('\n');
    return sha(body);
}
function diffScope(baseSrc, candSrc, baseHash, head) {
    const res = { ok: true, why: [] };
    const fail = (w) => { res.ok = false; res.why.push(w); };
    const names = git('diff', '--name-only', baseHash, head).trim().split('\n').filter(Boolean);
    res.names = names;
    if (names.length !== 1 || names[0] !== 'index.html') fail('changed files: ' + names.join(','));
    const hunks = git('diff', '-U0', baseHash, head, '--', 'index.html').split('\n').filter((l) => l.startsWith('@@'));
    res.hunks = hunks;
    const inAllowed = (a, b) => (a >= 5174 && b <= 5175) || (a >= 5181 && b <= 5234);
    for (const h of hunks) {
        const m = h.match(/^@@ -(\d+)(?:,(\d+))? \+/);
        const a = +m[1], cnt = m[2] === undefined ? 1 : +m[2];
        const lo = cnt === 0 ? a + 1 : a, hi = cnt === 0 ? a : a + cnt - 1; // cnt 0 = insertion after line a
        if (cnt === 0 ? !(inAllowed(a, a) || inAllowed(a + 1, a + 1)) : !inAllowed(lo, hi)) fail('hunk out of range: ' + h);
    }
    const bl = baseSrc.split('\n'), cl = candSrc.split('\n');
    for (let i = 0; i < 5173; i++) if (bl[i] !== cl[i]) { fail('prefix differs at line ' + (i + 1)); break; }
    const tail = bl.slice(5234), ctail = cl.slice(cl.length - tail.length);
    if (tail.join('\n') !== ctail.join('\n')) fail('suffix (BASE 5235..) differs');
    const mr = (s) => (s.match(/Math\.random/g) || []).length;
    res.mathRandom = { base: mr(baseSrc), cand: mr(candSrc) };
    if (res.mathRandom.base !== res.mathRandom.cand) fail('Math.random count changed');
    res.legacyIdents = candSrc.split('\n').filter((l) => /snapToTrail|xHistory|posHistory/.test(l)).length;
    if (res.legacyIdents !== 0) fail('legacy identifiers remain');
    res.lines = { base: bl.length, cand: cl.length };
    return res;
}
function prepare() {
    const baseHash = git('rev-parse', BASE_REF).trim();
    const head = git('rev-parse', 'HEAD').trim();
    try { execFileSync('git', ['-C', WT, 'diff', '--quiet', 'HEAD', '--', 'index.html']); }
    catch { throw new Error('wt2/index.html has uncommitted changes'); }
    const baseSrc = git('show', baseHash + ':index.html');
    const candSrc = git('show', head + ':index.html');
    const meta = existsSync(join(OUT, 'meta.json')) ? JSON.parse(readFileSync(join(OUT, 'meta.json'), 'utf8')) : {};
    meta.base = { commit: baseHash, srcSha: sha(baseSrc) };
    meta.cand = { commit: head, srcSha: sha(candSrc), sameAsBase: head === baseHash };
    for (const [b, src] of [['base', baseSrc], ['cand', candSrc]]) {
        const served = patch(src);
        mkdirSync(join(SERVE, b), { recursive: true });
        writeFileSync(join(SERVE, b, 'index.html'), served);
        meta[b].servedSha = sha(served);
        meta[b].patchBodySha = patchBody(b, src, served);
    }
    meta.patchBodyEqual = meta.base.patchBodySha === meta.cand.patchBodySha;
    meta.probeSha = sha(P_SRC);
    meta.h0Sha = sha(H0_SRC);
    meta.harnessSha = sha(readFileSync(fileURLToPath(import.meta.url)));
    meta.preparedAt = new Date().toISOString();
    if (head !== baseHash) {
        meta.diffScope = diffScope(baseSrc, candSrc, baseHash, head);
        meta.candCommitTime = git('show', '-s', '--format=%cI', head).trim();
    }
    writeFileSync(join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
    if (!meta.patchBodyEqual) throw new Error('patch body SHA differs between builds — abort');
    if (meta.diffScope && !meta.diffScope.ok) throw new Error('diff scope check failed: ' + meta.diffScope.why.join('; '));
    console.log(JSON.stringify(meta, null, 2));
    return meta;
}

// ---------------------------------------------------------------- scenarios
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const K = (key) => ({ kind: 'key', key });
const C = (call, arg) => ({ kind: 'probe', call, arg });
function scenario(id, N) {
    const ev = [[500, C('setBalls', N)]];
    let end, shield = true, dynamic = false;
    switch (id) {
        case 'S1': ev.push([1500, K('L')]); end = 6000; break;
        case 'S2': ev.push([1500, K('L')], [5500, C('mega')], [5800, K('R')]); end = 7500; break;
        case 'S3': for (const t of [1500, 1650]) ev.push([t, K('R')]);
            for (const t of [2800, 2950, 3100, 3250]) ev.push([t, K('L')]);
            for (const t of [4400, 4550, 4700, 4850]) ev.push([t, K('R')]);
            end = 6500; break;
        case 'S4': ev.push([1500, K('J')]); end = 4000; break;
        case 'S5': ev.push([1500, K('L')], [2500, K('R')]); shield = false; dynamic = true; end = 60000; break;
        case 'S6': ev.push([1500, C('setFreeze', true)], [2500, K('L')], [3500, K('R')], [4500, K('J')], [5500, K('L')], [6500, K('R')], [7500, K('J')]); end = 8500; break;
        case 'S0': { const r = mulberry32(7); const opts = ['L', 'R', 'J', null];
            for (let m = 1; 750 * m < 60000; m++) { const o = opts[Math.floor(r() * 4)]; if (o) ev.push([750 * m, K(o)]); }
            end = 60000; break; }
        default: throw new Error('bad scenario ' + id);
    }
    ev.sort((a, b) => a[0] - b[0]);
    return { id, N, ev, end, shield, dynamic };
}
const JOBS60 = [['S1', 8], ['S1', 16], ['S2', 25], ['S2', 31], ['S3', 31], ['S4', 31], ['S5', 16], ['S6', 31], ['S0', 31]];
const JOBSD = [['S2', 31], ['S3', 31]];
function allJobs(builds, reps) {
    const jobs = [];
    for (let rep = 1; rep <= reps; rep++) for (const b of builds) for (const seed of SEEDS) {
        for (const [s, N] of JOBS60) jobs.push({ build: b, scen: s, N, seed, hz: 60, vp: '430x830', rep });
        for (const hz of [30, 120]) for (const [s, N] of JOBSD) jobs.push({ build: b, scen: s, N, seed, hz, vp: '430x830', rep });
    }
    return jobs;
}
const runName = (j) => `${j.build}_${j.scen}-${j.N}_${j.seed}_${j.hz}hz_${j.vp}_r${j.rep}`;
const keyTick = (ms, hz) => Math.ceil(ms * hz / 1000 - 1e-9);
const KEYS = { L: ['ArrowLeft', 37], R: ['ArrowRight', 39], J: ['ArrowUp', 38] };

// ---------------------------------------------------------------- browser
async function launch() {
    return chromium.launch({ executablePath: CHROME, headless: true, args: process.env.GLARGS !== undefined ? process.env.GLARGS.split(' ').filter(Boolean) : [] });
}
async function openRun(browser, j) {
    const [W, H] = j.vp.split('x').map(Number);
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
    await context.route('**/*', async (route) => {
        const url = route.request().url();
        const m = url.match(/^http:\/\/(base|cand)\.localhost\/(.*)$/);
        if (m) {
            const f = join(SERVE, m[1], (m[2].split('?')[0] || 'index.html'));
            if (existsSync(f) && statSync(f).isFile()) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers: ISO_HEADERS, body: readFileSync(f) });
            return route.abort();
        }
        if (url === THREE_URL) return route.fulfill({ status: 200, contentType: 'application/javascript', headers: { 'Cross-Origin-Resource-Policy': 'cross-origin' }, body: readFileSync(THREE_LOCAL) });
        return route.abort();
    });
    await context.addInitScript({ content: `window.__H0_SEED = ${j.seed};` });
    await context.addInitScript({ content: H0_SRC });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + (e && e.message)));
    await page.goto(`http://${j.build}.localhost/index.html`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    const cdp = await context.newCDPSession(page);
    const hide = () => page.evaluate(() => {
        for (const id of ['daily-modal', 'shop-modal', 'missions-modal', 'settings-modal', 'leaderboard-modal']) {
            const el = document.getElementById(id); if (el) el.style.display = 'none';
        }
    });
    await page.evaluate(() => { window.SB.canShowRewardedAd = () => true; });
    await hide();
    await page.evaluate((hz) => window.__h.step(60, hz, { snap: false }), j.hz);
    await hide();
    await page.evaluate(() => document.getElementById('tap-to-play').click());
    const st = await page.evaluate(() => ({ gs: window.__sbProbe.snap().gs, tick: window.__h.tick }));
    if (st.gs !== 'playing') throw new Error(`${runName(j)}: not playing after tap (${st.gs})`);
    return { context, page, cdp, errors, W, H, k0: st.tick };
}
async function doEvent(env, e) {
    if (e.kind === 'key') {
        const [key, code] = KEYS[e.key];
        await env.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
        await env.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code });
    } else {
        await env.page.evaluate(([c, a]) => window.__sbProbe[c](a), [e.call, e.arg]);
    }
}

// Runs one job. hooks.onTick(rel, snapObj) may return true to stop early (used by shots).
async function runJob(browser, j, hooks = {}) {
    const sc = scenario(j.scen, j.N);
    const env = await openRun(browser, j);
    const { page } = env;
    const hz = j.hz;
    const lines = [], walls = [], evlog = [], heap = {};
    const snapOn = !hooks.perf;
    let rel = 0; // ticks completed since tap
    if (sc.shield) await page.evaluate(() => window.__sbProbe.setShield(true));
    const step = async (n) => {
        const r = await page.evaluate(([n, hz, s]) => window.__h.step(n, hz, { snap: s }), [n, hz, snapOn]);
        const out = [];
        for (let i = 0; i < n; i++) {
            rel++;
            walls.push(r.walls[i]);
            if (snapOn) { lines.push(`{"k":${rel},"ms":${rel * 1000 / hz},"w":${r.walls[i]},"s":${r.snaps[i]}}`); out.push(r.snaps[i]); }
        }
        return out;
    };
    const fire = async (e, label) => { await doEvent(env, e); evlog.push({ k: rel + 1, ms: (rel + 1) * 1000 / hz, ev: label || e }); };
    const endTick = keyTick(sc.end, hz);
    const queue = sc.ev.map(([ms, e]) => ({ k: keyTick(ms, hz), e }));
    if (!sc.dynamic) {
        const heapAt = hooks.perf ? [keyTick(5000, hz), endTick] : [];
        while (rel < endTick) {
            while (queue.length && queue[0].k === rel + 1) await fire(queue.shift().e);
            let next = endTick;
            if (queue.length) next = Math.min(next, queue[0].k - 1);
            for (const h of heapAt) if (h > rel) { next = Math.min(next, h); break; }
            if (hooks.onTick) next = Math.min(next, rel + 1);
            const n = Math.max(1, next - rel);
            const snaps = await step(n);
            if (heapAt.includes(rel)) {
                await env.cdp.send('HeapProfiler.collectGarbage');
                heap[rel === heapAt[0] ? 'at5s' : 'atEnd'] = (await env.cdp.send('Runtime.getHeapUsage')).usedSize;
            }
            if (hooks.onTick && snapOn && (await hooks.onTick(rel, JSON.parse(snaps[snaps.length - 1]), env))) break;
        }
    } else {
        // S5 — state-guarded event sequence, one tick per batch.
        const T = (ms) => keyTick(ms, hz);
        let phase = 'pre', D1 = -1, R1 = -1, D2 = -1, RS = -1, D3 = -1, resEnd = -1, killAt = T(3000);
        let last = null;
        const err = (m) => { throw new Error(`${runName(j)} S5 harness error: ${m}`); };
        while (true) {
            const k = rel + 1;
            while (queue.length && queue[0].k === k) await fire(queue.shift().e);
            const gs = last ? last.gs : 'playing';
            if (phase === 'pre' && k === killAt && gs === 'playing') await fire(C('kill'), 'kill@3000');
            if (phase === 'd1' && k === D1 + T(500)) { if (gs === 'revive') { await fire(C('revive'), 'revive'); R1 = k; phase = 'r1'; } else err('D1+500 not revive: ' + gs); }
            if (phase === 'r1' && k === R1 + T(2500) && gs === 'playing') await fire(C('kill'), 'kill@R1+2500');
            if (phase === 'd2' && k === D2 + T(500)) { await fire(C('restart'), 'restart'); RS = k; phase = 'rs'; }
            if (phase === 'rs' && k === RS + T(2000) && gs === 'playing') await fire(C('kill'), 'kill@RS+2000');
            if (phase === 'd3' && k === D3 + 1) { if (gs === 'revive') await fire(C('decline'), 'decline'); phase = 'res'; resEnd = k + T(1000); }
            const [s] = await step(1);
            last = JSON.parse(s);
            if (phase === 'pre' && last.gs !== 'playing') { D1 = rel; if (last.gs !== 'revive') err('D1 state ' + last.gs); phase = 'd1'; evlog.push({ k: rel, mark: 'D1', gs: last.gs }); }
            else if (phase === 'r1' && last.gs !== 'playing') { D2 = rel; phase = 'd2'; evlog.push({ k: rel, mark: 'D2', gs: last.gs }); }
            else if (phase === 'rs' && last.gs !== 'playing') { D3 = rel; phase = 'd3'; evlog.push({ k: rel, mark: 'D3', gs: last.gs }); }
            else if (phase === 'res') { if (last.gs !== 'result') err('not result after decline: ' + last.gs); if (rel >= resEnd) break; }
            if (rel > T(60000)) err('timeout in phase ' + phase);
        }
    }
    await page.evaluate(() => 0).catch(() => {});
    const info = { name: runName(j), job: j, k0: env.k0, ticks: rel, events: evlog, errors: env.errors, heap, w: walls.length };
    if (snapOn && !hooks.noSave) writeFileSync(join(RUNS, runName(j) + '.jsonl'), lines.join('\n') + '\n');
    if (!hooks.noSave) writeFileSync(join(RUNS, runName(j) + '.info.json'), JSON.stringify(info));
    await env.context.close();
    return { info, walls, heap };
}

async function pool(jobs, conc, fn) {
    const browsers = await Promise.all(Array.from({ length: conc }, launch));
    let i = 0, done = 0;
    const t0 = Date.now();
    await Promise.all(browsers.map(async (b) => {
        while (i < jobs.length) {
            const j = jobs[i++];
            for (let attempt = 1; ; attempt++) {
                try { await fn(b, j); break; }
                catch (e) { if (/harness error|not playing/.test(String(e)) || attempt >= 2) { console.error('FAIL', runName(j), e.message); break; } console.error('retry', runName(j), e.message); }
            }
            done++;
            if (done % 5 === 0 || done === jobs.length) console.log(`${done}/${jobs.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
        }
    }));
    await Promise.all(browsers.map((b) => b.close()));
}

// ---------------------------------------------------------------- loading / hashing
function loadRun(name) {
    const f = join(RUNS, name + '.jsonl');
    if (!existsSync(f)) return null;
    const txt = readFileSync(f, 'utf8').trim().split('\n');
    const rows = txt.map((l) => {
        const i = l.indexOf(',"s":');
        const sstr = l.slice(i + 5, -1);
        const head = JSON.parse(l.slice(0, i) + '}');
        return { k: head.k, ms: head.ms, w: head.w, sstr, s: JSON.parse(sstr) };
    });
    const info = JSON.parse(readFileSync(join(RUNS, name + '.info.json'), 'utf8'));
    return { rows, info };
}
const fullHash = (r) => sha(r.sstr);
function gameHash(r) { const o = { ...r.s }; delete o.tail; return sha(JSON.stringify(o)); }
const visCount = (s) => s.tail.reduce((a, t) => a + (t[3] ? 1 : 0), 0);

function aa() {
    const names = readdirSync(RUNS).filter((f) => f.endsWith('_r1.jsonl')).map((f) => f.slice(0, -'_r1.jsonl'.length));
    const res = { pairs: 0, ok: 0, bad: [] };
    for (const n of names) {
        const a = loadRun(n + '_r1'), b = loadRun(n + '_r2');
        if (!b) { res.bad.push({ run: n, why: 'missing r2' }); continue; }
        res.pairs++;
        let mism = -1;
        if (a.rows.length !== b.rows.length) mism = Math.min(a.rows.length, b.rows.length);
        for (let i = 0; i < Math.min(a.rows.length, b.rows.length) && mism < 0; i++) if (a.rows[i].sstr !== b.rows[i].sstr) mism = i;
        if (mism < 0) res.ok++; else res.bad.push({ run: n, firstMismatchTick: mism + 1, ticks: [a.rows.length, b.rows.length] });
    }
    res.pass = res.bad.length === 0 && res.pairs > 0;
    writeFileSync(join(OUT, 'aa.json'), JSON.stringify(res, null, 2));
    console.log(JSON.stringify({ pairs: res.pairs, ok: res.ok, bad: res.bad.slice(0, 10), pass: res.pass }));
    return res;
}

// ---------------------------------------------------------------- perf
const median = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]; };
async function perfRun(browser, build, idx) {
    const j = { build, scen: 'S0', N: 31, seed: 101, hz: 60, vp: '430x830', rep: 'p' + idx };
    const { walls, heap, info } = await runJob(browser, j, { perf: true, noSave: true });
    const w = walls.slice(0); // walls only recorded after tap
    return { build, idx, med: median(w), p95: pct(w, 0.95), dHeap: heap.atEnd - heap.at5s, heap, errors: info.errors.length };
}
async function noise() {
    const browser = await launch();
    const groups = [];
    for (let pair = 0; pair < 2; pair++) {
        const A = [], B = [];
        for (let i = 0; i < 5; i++) {
            A.push(await perfRun(browser, 'base', `n${pair}A${i}`));
            B.push(await perfRun(browser, 'base', `n${pair}B${i}`));
            console.log('noise', pair, i, A[i].med.toFixed(3), B[i].med.toFixed(3));
        }
        const agg = (g) => ({ med: median(g.map((r) => r.med)), p95: median(g.map((r) => r.p95)), dHeap: median(g.map((r) => r.dHeap)) });
        const a = agg(A), b = agg(B);
        groups.push({ pair, A, B, aggA: a, aggB: b, noise_m: Math.abs(a.med / b.med - 1), noise_p: Math.abs(a.p95 / b.p95 - 1), noise_h: Math.abs(a.dHeap - b.dHeap) });
    }
    await browser.close();
    const nm = Math.max(...groups.map((g) => g.noise_m)), np = Math.max(...groups.map((g) => g.noise_p)), nh = Math.max(...groups.map((g) => g.noise_h));
    const MB = 1024 * 1024;
    const thr = { thr_m: Math.max(1.05, 1 + 2 * nm), thr_p: Math.max(1.05, 1 + 2 * np), thr_h_bytes: Math.max(MB, 2 * nh),
        noise: { noise_m: nm, noise_p: np, noise_h_bytes: nh }, formula: 'thr_m=max(1.05,1+2·noise_m) thr_p=max(1.05,1+2·noise_p) thr_h=max(1MB,2·noise_h); noise=max over 2 pairs of 5-run groups',
        writtenAt: new Date().toISOString(), baseCommit: git('rev-parse', BASE_REF).trim(), headAtWrite: git('rev-parse', 'HEAD').trim() };
    writeFileSync(join(OUT, 'perf_noise.json'), JSON.stringify(groups, null, 2));
    const txt = JSON.stringify(thr, null, 2);
    writeFileSync(join(OUT, 'frozen_thresholds.json'), txt);
    const meta = JSON.parse(readFileSync(join(OUT, 'meta.json'), 'utf8'));
    meta.frozenThresholds = { sha: sha(txt), writtenAt: thr.writtenAt };
    writeFileSync(join(OUT, 'meta.json'), JSON.stringify(meta, null, 2));
    console.log(txt);
}
async function perf() {
    const browser = await launch();
    const runs = [];
    for (let i = 0; i < 5; i++) for (const b of ['base', 'cand']) { runs.push(await perfRun(browser, b, i)); console.log('perf', b, i, runs[runs.length - 1].med.toFixed(3)); }
    await browser.close();
    const agg = (b) => { const g = runs.filter((r) => r.build === b); return { med: median(g.map((r) => r.med)), p95: median(g.map((r) => r.p95)), dHeap: median(g.map((r) => r.dHeap)) }; };
    const res = { runs, base: agg('base'), cand: agg('cand') };
    writeFileSync(join(OUT, 'perf.json'), JSON.stringify(res, null, 2));
    console.log(JSON.stringify({ base: res.base, cand: res.cand }));
}

// ---------------------------------------------------------------- geometry
const LANE_X = (lane) => (lane - 2) * 1.0;
const R_BALL = 0.25;
function dist3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function lerp(a, b, f) { return a + (b - a) * f; }
// reset ticks (row indices) for C eligibility / nofly
function resetFlags(rows) {
    const out = new Array(rows.length).fill(false);
    for (let n = 0; n < rows.length; n++) {
        const s = rows[n].s;
        if (s.gs !== 'playing') continue;
        if (n === 0) { out[n] = true; continue; }
        const p = rows[n - 1].s;
        if (p.gs !== 'playing' || !p.tail[0][3]) out[n] = true;
    }
    return out;
}
// residual of tail ball (X,Y,Z) against head path recorded since reset tick R, up to tick n. null = ineligible
function residual(rows, R, n, X, Y, Z, dt) {
    const h = (m) => rows[m].s.h;
    if (Z > h(n)[2]) return null;
    let j = n;
    while (j > R && h(j - 1)[2] > Z) {
        if (h(j)[2] - h(j - 1)[2] < 6 * dt) return null;
        j--;
    }
    if (j === R) return null; // Z before the record (or equal to the reset point: no segment)
    const z0 = h(j - 1)[2], z1 = h(j)[2];
    if (z1 - z0 < 6 * dt || Z < z0) return null;
    const f = (Z - z0) / (z1 - z0);
    return [X - lerp(h(j - 1)[0], h(j)[0], f), Y - lerp(h(j - 1)[1], h(j)[1], f)];
}
// per-run residual table: res[n][i] = [rx, ry] | null (only playing & vis)
function runResiduals(run, hz) {
    const rows = run.rows, dt = 1 / hz, rf = resetFlags(rows);
    let R = -1;
    const res = new Array(rows.length);
    for (let n = 0; n < rows.length; n++) {
        if (rf[n]) R = n;
        const s = rows[n].s;
        if (s.gs !== 'playing') { res[n] = null; continue; }
        res[n] = s.tail.map((t) => (t[3] ? residual(rows, R, n, t[0], t[1], t[2], dt) : undefined));
    }
    return res;
}
// screen projection
function project(s, p, W, H) {
    const P = s.cam.slice(0, 16), V = s.cam.slice(16, 32), near = s.cam[32];
    const mul = (M, v) => [0, 1, 2, 3].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r] * v[3]);
    const ve = mul(V, [p[0], p[1], p[2], 1]);
    const depth = -ve[2];
    const c = mul(P, ve);
    const cx = (c[0] / c[3] + 1) / 2 * W, cy = (1 - c[1] / c[3]) / 2 * H;
    const r = R_BALL * P[5] * (H / 2) / depth;
    const excluded = depth < near + 0.25 || cx < -r || cx > W + r || cy < -r || cy > H + r;
    return { cx, cy, r, depth, excluded };
}
function screen(s, W, H, wantArea) {
    const discs = [];
    let nvis = 0, nex = 0;
    s.tail.forEach((t, i) => { if (!t[3]) return; nvis++; const d = project(s, t, W, H); d.i = i; if (d.excluded) nex++; else discs.push(d); });
    const out = { n: nvis, excluded: nex, skip: nvis > 0 && nex / nvis > 0.5 };
    // clusters
    const par = discs.map((_, i) => i);
    const find = (x) => (par[x] === x ? x : (par[x] = find(par[x])));
    for (let a = 0; a < discs.length; a++) for (let b = a + 1; b < discs.length; b++) {
        if (Math.hypot(discs[a].cx - discs[b].cx, discs[a].cy - discs[b].cy) <= discs[a].r + discs[b].r) par[find(a)] = find(b);
    }
    out.clusters = new Set(discs.map((_, i) => find(i))).size;
    // consecutive-neighbour overlap (both non-excluded, consecutive indices)
    const byI = new Map(discs.map((d) => [d.i, d]));
    out.pairs = 0; out.pairsOverlap = 0;
    for (const d of discs) { const e = byI.get(d.i + 1); if (!e) continue; out.pairs++; if (Math.hypot(d.cx - e.cx, d.cy - e.cy) <= d.r + e.r) out.pairsOverlap++; }
    if (wantArea) {
        const mask = new Uint8Array(W * H);
        let area = 0, visible = 0;
        for (const d of [...discs].sort((a, b) => a.depth - b.depth)) {
            let any = false;
            const x0 = Math.max(0, Math.floor(d.cx - d.r)), x1 = Math.min(W - 1, Math.ceil(d.cx + d.r));
            const y0 = Math.max(0, Math.floor(d.cy - d.r)), y1 = Math.min(H - 1, Math.ceil(d.cy + d.r));
            for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                const dx = x + 0.5 - d.cx, dy = y + 0.5 - d.cy;
                if (dx * dx + dy * dy > d.r * d.r) continue;
                const idx = y * W + x;
                if (!mask[idx]) { mask[idx] = 1; area++; any = true; }
            }
            if (any) visible++;
        }
        out.area = area; out.visible = visible;
    }
    return out;
}

// ---------------------------------------------------------------- D helpers
// crossings of half-integer lines by head x (playing ticks only). returns [{t, line, n}] with t in seconds since tap
function headPasses(rows, hz) {
    const out = [];
    for (let n = 1; n < rows.length; n++) {
        const a = rows[n - 1].s, b = rows[n].s;
        if (a.gs !== 'playing' || b.gs !== 'playing') continue;
        const x0 = a.h[0], x1 = b.h[0];
        const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
        const lines = [];
        for (let L = Math.ceil(lo - 0.5) + 0.5; L <= hi; L += 1) if ((x0 - L) * (x1 - L) < 0 || (x1 === L && x0 !== L)) lines.push(L);
        lines.sort((p, q) => (x1 > x0 ? p - q : q - p));
        for (const L of lines) { const f = (L - x0) / (x1 - x0); out.push({ t: (rows[n - 1].k + f) / hz, line: L, n }); }
    }
    return out;
}
function timeInterp(rows, hz, t, get) {
    const k = t * hz; // fractional tick (rows[i].k == i+1)
    const i = Math.floor(k) - 1;
    if (i < 0 || i + 1 >= rows.length) return null;
    const a = get(rows[i].s), b = get(rows[i + 1].s);
    if (a === null || b === null || a === undefined || b === undefined) return null;
    return lerp(a, b, k - Math.floor(k));
}
function lambdas(run, hz) {
    const rows = run.rows, passes = headPasses(rows, hz);
    return passes.map((p, c) => {
        const th = p.t;
        const zh = timeInterp(rows, hz, th, (s) => s.h[2]);
        const lam = [];
        for (let i = 0; i < 30; i++) {
            let ti = null;
            for (let n = p.n; n < rows.length && ti === null; n++) {
                const a = rows[n - 1].s, b = rows[n].s;
                if (a.gs !== 'playing' || b.gs !== 'playing' || !a.tail[i][3] || !b.tail[i][3]) continue;
                const x0 = a.tail[i][0], x1 = b.tail[i][0];
                if (!((x0 - p.line) * (x1 - p.line) < 0 || (x1 === p.line && x0 !== p.line))) continue;
                const t = (rows[n - 1].k + (p.line - x0) / (x1 - x0)) / hz;
                if (t >= th - 1e-12) ti = t;
            }
            if (ti === null) { lam.push(null); continue; }
            const zi = timeInterp(rows, hz, ti, (s) => s.h[2]);
            lam.push(zi === null ? null : zi - zh);
        }
        return { c, line: p.line, t: th, lam };
    });
}
const D2_GRID = Array.from({ length: 22 }, (_, j) => -0.1 + j / 30);
function d2Profile(run, hz) {
    const rows = run.rows, p = headPasses(rows, hz)[0];
    if (!p) return null;
    const e = [], hx = [];
    for (const g of D2_GRID) {
        const t = p.t + g;
        const h = timeInterp(rows, hz, t, (s) => s.h[0]);
        hx.push(h);
        e.push(Array.from({ length: 30 }, (_, i) => { const x = timeInterp(rows, hz, t, (s) => (s.tail[i][3] ? s.tail[i][0] : null)); return x === null || h === null ? null : x - h; }));
    }
    return { t0: p.t, e, hx };
}
function dCompare(build) {
    const HZ = [30, 60, 120], pairsHz = [[30, 60], [60, 120], [30, 120]];
    const out = { D1: { maxAbs: 0, n: 0, unmeasured: [], passCounts: {} }, D2: { maxAbs: 0, n: 0, headKink: {} } };
    for (const [scen, N] of JOBSD) for (const seed of SEEDS) {
        const L = {}, P = {};
        for (const hz of HZ) { const r = loadRun(runName({ build, scen, N, seed, hz, vp: '430x830', rep: 1 })); if (!r) continue; L[hz] = lambdas(r, hz); if (scen === 'S2') P[hz] = d2Profile(r, hz); }
        const key = `${scen}-${N}_${seed}`;
        out.D1.passCounts[key] = Object.fromEntries(HZ.map((hz) => [hz, L[hz] ? L[hz].length : null]));
        const counts = HZ.map((hz) => (L[hz] ? L[hz].length : -1));
        if (counts.some((c) => c !== counts[0]) || counts[0] < 0) { out.D1.unmeasured.push(key); continue; }
        for (const [a, b] of pairsHz) for (let c = 0; c < L[a].length; c++) for (let i = 0; i < 30; i++) {
            const la = L[a][c].lam[i], lb = L[b][c].lam[i];
            if (la === null || lb === null) continue;
            out.D1.n++; out.D1.maxAbs = Math.max(out.D1.maxAbs, Math.abs(la - lb));
        }
        if (scen === 'S2') for (const [a, b] of pairsHz) {
            if (!P[a] || !P[b]) continue;
            let hk = 0;
            for (let g = 0; g < D2_GRID.length; g++) {
                if (P[a].hx[g] !== null && P[b].hx[g] !== null) hk = Math.max(hk, Math.abs(P[a].hx[g] - P[b].hx[g]));
                for (let i = 0; i < 30; i++) { const ea = P[a].e[g][i], eb = P[b].e[g][i]; if (ea === null || eb === null) continue; out.D2.n++; out.D2.maxAbs = Math.max(out.D2.maxAbs, Math.abs(ea - eb)); }
            }
            out.D2.headKink[`${seed}_${a}-${b}`] = hk;
        }
    }
    return out;
}

// ---------------------------------------------------------------- metrics
const r6 = (x) => (x === null || x === undefined || !Number.isFinite(x) ? x : Math.round(x * 1e6) / 1e6);
function hasNaN(s) { return s.tail.some((t) => t.slice(0, 3).some((v) => v === null || !Number.isFinite(v))); }
function metricsFor(build) {
    const M = { A: {}, B: {}, C: {}, E: {}, S6: {}, screen: {}, bcChanges: {} };
    // ---------- A, C, clusters, NaN over S1–S5 60Hz
    let aTot = 0, aOk = 0, aWorst = 0, aOver1 = 0;
    let cTot = 0, cEx = 0, cOk = 0, cMax = 0, cOver05 = 0, nan = 0, clMax = 0, clFrames = 0, clSkipped = 0;
    for (const [scen, N] of JOBS60) {
        if (!['S1', 'S2', 'S3', 'S4', 'S5'].includes(scen)) continue;
        for (const seed of SEEDS) {
            const run = loadRun(runName({ build, scen, N, seed, hz: 60, vp: '430x830', rep: 1 }));
            if (!run) { M.missing = (M.missing || []).concat(`${scen}-${N}_${seed}`); continue; }
            M.bcChanges[`${scen}-${N}_${seed}`] = bcChanges(run);
            const res = runResiduals(run, 60);
            run.rows.forEach((row, n) => {
                const s = row.s;
                if (s.gs !== 'playing') return;
                if (hasNaN(s)) nan++;
                const vis = s.tail.map((t, i) => (t[3] ? i : -1)).filter((i) => i >= 0);
                for (const i of vis) {
                    if (s.tail[i + 1] && s.tail[i + 1][3]) { const d = dist3(s.tail[i], s.tail[i + 1]); aTot++; if (d <= 0.5) aOk++; if (d > aWorst) aWorst = d; if (d > 1.0) aOver1++; }
                    cTot++;
                    const r = res[n][i];
                    if (!r) { cEx++; continue; }
                    const m = Math.max(Math.abs(r[0]), Math.abs(r[1]));
                    if (m <= 0.10) cOk++;
                    if (m > cMax) cMax = m;
                    if (m > 0.5) cOver05++;
                }
                const sc = screen(s, 430, 830, false);
                if (sc.skip) { clSkipped++; return; }
                clFrames++; if (sc.clusters > clMax) clMax = sc.clusters;
            });
        }
    }
    M.A = { ratio_le_050: aOk / aTot, worst: aWorst, n: aTot, over_1_0: aOver1 };
    M.C = { ratio_le_010: cOk / (cTot - cEx), max_abs_r: cMax, excluded_ratio: cEx / cTot, n_eligible: cTot - cEx, n_total: cTot, over_0_5: cOver05 };
    M.nan_ticks_S1_S5 = nan;
    M.screen.max_clusters_S1_S5_430 = clMax; M.screen.frames = clFrames; M.screen.frames_skipped_gt50pct_excluded = clSkipped;
    // ---------- B
    M.B.T = {};
    for (const [scen, N] of [['S1', 8], ['S1', 16], ['S2', 25], ['S2', 31]]) for (const seed of SEEDS) {
        const run = loadRun(runName({ build, scen, N, seed, hz: 60, vp: '430x830', rep: 1 }));
        if (!run) continue;
        M.B.T[`${N}_${seed}`] = realignT(run, 60);
    }
    // ---------- E (S4)
    M.E.runs = {};
    for (const seed of SEEDS) {
        const run = loadRun(runName({ build, scen: 'S4', N: 31, seed, hz: 60, vp: '430x830', rep: 1 }));
        if (run) M.E.runs[seed] = jumpWave(run, 60);
    }
    // ---------- S6
    M.S6.runs = {};
    for (const seed of SEEDS) {
        const run = loadRun(runName({ build, scen: 'S6', N: 31, seed, hz: 60, vp: '430x830', rep: 1 }));
        if (run) M.S6.runs[seed] = s6(run, 60);
    }
    // ---------- D
    M.D = dCompare(build);
    return M;
}
function bcChanges(run) {
    const out = []; let prev = null;
    for (const r of run.rows) { if (r.s.bc !== prev) { out.push([r.k, r.s.bc]); prev = r.s.bc; } }
    return out;
}
function realignT(run, hz) {
    const rows = run.rows, info = run.info;
    const keys = info.events.filter((e) => e.ev && e.ev.kind === 'key');
    const L = keys.find((e) => e.ev.key === 'L');
    const nextIn = info.events.find((e) => e.k > L.k && e.ev && (e.ev.kind === 'key' || e.ev.call === 'mega'));
    const res = runResiduals(run, hz);
    const start = L.k - 1; // row index of the input tick (first tick after the key)
    const lastIdx = Math.min(rows.length - 1, (nextIn ? nextIn.k - 1 : rows.length) - 1);
    const target = LANE_X(rows[start].s.nl);
    const ok = (n) => {
        const s = rows[n].s;
        if (s.gs !== 'playing') return false;
        for (let i = 0; i < 30; i++) {
            if (!s.tail[i][3]) continue;
            if (Math.abs(s.tail[i][0] - target) > 0.05) return false;
            const r = res[n][i];
            if (r && (Math.abs(r[0]) > 0.05 || Math.abs(r[1]) > 0.05)) return false;
        }
        return true;
    };
    const holdTicks = hz; // 1 s
    for (let m = start; m <= lastIdx; m++) {
        const until = Math.min(lastIdx, m + holdTicks);
        let good = true;
        for (let n = m; n <= until && good; n++) good = ok(n);
        if (good) return { T: (m - start) / hz, startK: rows[start].k, endK: rows[m].k, targetX: target, balls: visCount(rows[start].s) };
    }
    return { T: null, inf: true, startK: rows[start].k, targetX: target };
}
function jumpWave(run, hz) {
    const rows = run.rows, J = run.info.events.find((e) => e.ev && e.ev.key === 'J');
    const a = J.k - 1, b = Math.min(rows.length - 1, a + Math.round(1.5 * hz));
    let hb = a;
    for (let n = a; n <= b; n++) if (rows[n].s.h[1] > rows[hb].s.h[1]) hb = n;
    const zApex = rows[hb].s.h[2];
    const ticks = [], dz = [];
    for (let i = 0; i < 30; i++) {
        if (!rows[a].s.tail[i][3]) break;
        let m = a;
        for (let n = a; n <= b; n++) if (rows[n].s.tail[i][3] && rows[n].s.tail[i][1] > rows[m].s.tail[i][1]) m = n;
        ticks.push(rows[m].k); dz.push(Math.abs(rows[m].s.tail[i][2] - zApex));
    }
    let order = true;
    for (let i = 1; i < ticks.length; i++) if (ticks[i] < ticks[i - 1]) order = false;
    return { orderNonDecreasing: order, maxDz: Math.max(...dz), apexTicks: ticks, headApexK: rows[hb].k };
}
function s6(run, hz) {
    const rows = run.rows, ev = run.info.events;
    let nan = 0, minNb = Infinity;
    rows.forEach((r) => {
        if (r.s.gs !== 'playing') return;
        if (hasNaN(r.s)) nan++;
        for (let i = 0; i + 1 < 30; i++) if (r.s.tail[i][3] && r.s.tail[i + 1][3]) minNb = Math.min(minNb, dist3(r.s.tail[i], r.s.tail[i + 1]));
    });
    const steers = ev.filter((e) => e.ev && e.ev.kind === 'key' && e.ev.key !== 'J' && e.k > (ev.find((x) => x.ev && x.ev.call === 'setFreeze') || { k: 0 }).k);
    const per = steers.map((e) => {
        const start = e.k - 1;
        const target = LANE_X(rows[start].s.nl);
        let conv = null, stall = 0, stallAfterFirstMove = 0, moved = false;
        for (let n = start; n < rows.length; n++) {
            const s = rows[n].s;
            const allIn = s.tail.every((t) => !t[3] || Math.abs(t[0] - s.h[0]) <= 0.05);
            if (allIn && Math.abs(s.h[0] - target) <= 0.05) { conv = n; break; }
            if (n > start) {
                const p = rows[n - 1].s;
                const any = s.tail.some((t, i) => t[3] && Math.abs(t[0] - p.tail[i][0]) > 1e-4);
                if (!any) { stall++; if (moved) stallAfterFirstMove++; } else moved = true;
            }
        }
        return { key: e.ev.key, k: e.k, convT: conv === null ? null : (conv - start) / hz, stallTicks: stall, stallTicksAfterFirstMove: stallAfterFirstMove };
    });
    return { nanTicks: nan, minNeighbour: minNb, steers: per };
}
function fMetrics() {
    const F = { game: { runs: 0, ticks: 0, mismatches: 0, bad: [] }, count: { ticks: 0, mismatches: 0, bad: [] } };
    for (const seed of SEEDS) for (const [scen, N] of JOBS60) {
        const jb = { scen, N, seed, hz: 60, vp: '430x830', rep: 1 };
        const a = loadRun(runName({ ...jb, build: 'base' })), b = loadRun(runName({ ...jb, build: 'cand' }));
        const key = `${scen}-${N}_${seed}`;
        if (!a || !b) { F.game.bad.push({ key, why: 'missing' }); F.game.mismatches++; continue; }
        F.game.runs++;
        if (a.rows.length !== b.rows.length) { F.game.mismatches++; F.game.bad.push({ key, why: 'tick count', n: [a.rows.length, b.rows.length] }); }
        let first = -1, cnt = 0, cfirst = -1;
        for (let n = 0; n < Math.min(a.rows.length, b.rows.length); n++) {
            F.game.ticks++; F.count.ticks++;
            if (gameHash(a.rows[n]) !== gameHash(b.rows[n])) { cnt++; if (first < 0) first = n + 1; }
            if (visCount(a.rows[n].s) !== visCount(b.rows[n].s)) { F.count.mismatches++; if (cfirst < 0) { cfirst = n + 1; F.count.bad.push({ key, k: cfirst }); } }
        }
        F.game.mismatches += cnt;
        if (cnt) F.game.bad.push({ key, firstK: first, ticks: cnt });
    }
    // scatter (S5): displacement since D3 tick
    F.scatter = { seeds: {} };
    let scatterOk = true;
    for (const seed of SEEDS) {
        const jb = { scen: 'S5', N: 16, seed, hz: 60, vp: '430x830', rep: 1 };
        const per = {};
        for (const build of ['base', 'cand']) {
            const r = loadRun(runName({ ...jb, build }));
            if (!r) { scatterOk = false; continue; }
            const d3 = r.info.events.find((e) => e.mark === 'D3').k;
            const s0 = r.rows[d3 - 1].s, s1 = r.rows[r.rows.length - 1].s;
            per[build] = { n: s1.tail.filter((t) => t[3]).length, disp: s1.tail.map((t, i) => (t[3] ? [t[0] - s0.tail[i][0], t[1] - s0.tail[i][1], t[2] - s0.tail[i][2]] : null)) };
        }
        let maxD = 0, nEq = per.base && per.cand && per.base.n === per.cand.n;
        if (per.base && per.cand) per.base.disp.forEach((d, i) => { const e = per.cand.disp[i]; if (!d || !e) { if (d !== e) nEq = false; return; } for (let c = 0; c < 3; c++) maxD = Math.max(maxD, Math.abs(d[c] - e[c])); });
        F.scatter.seeds[seed] = { nBase: per.base && per.base.n, nCand: per.cand && per.cand.n, maxAbsDispDiff: maxD };
        if (!nEq || !(maxD < 1e-9)) scatterOk = false;
    }
    F.scatter.ok = scatterOk;
    // nofly (CAND and BASE, all 60Hz runs)
    F.nofly = {};
    for (const build of ['base', 'cand']) {
        const nf = { resets: 0, resetWorst: 0, newBalls: 0, newWorstOutside: 0, zWorst: 0, zWorstTickBsc: 0 };
        for (const seed of SEEDS) for (const [scen, N] of JOBS60) {
            const run = loadRun(runName({ build, scen, N, seed, hz: 60, vp: '430x830', rep: 1 }));
            if (!run) continue;
            const rows = run.rows, rf = resetFlags(rows);
            for (let n = 0; n < rows.length; n++) {
                const s = rows[n].s;
                if (s.gs !== 'playing') continue;
                // zWorst: literal (bsc read after the tick). ballScaleCur is eased at index.html ~6678, AFTER moveFollowingBalls,
                // so zWorstTickBsc also accepts the previous tick's bsc (the value moveFollowingBalls actually saw).
                const pb = n > 0 ? rows[n - 1].s.bsc : s.bsc;
                s.tail.forEach((t, i) => { if (!t[3]) return; const e = (b) => Math.abs(t[2] - (s.h[2] - (0.1 + 0.3 * b + 0.12 * i)));
                    nf.zWorst = Math.max(nf.zWorst, e(s.bsc)); nf.zWorstTickBsc = Math.max(nf.zWorstTickBsc, Math.min(e(s.bsc), e(pb))); });
                if (rf[n]) {
                    nf.resets++;
                    s.tail.forEach((t) => { if (t[3]) nf.resetWorst = Math.max(nf.resetWorst, Math.abs(t[0] - s.h[0])); });
                } else {
                    const p = rows[n - 1].s;
                    s.tail.forEach((t, i) => {
                        if (!t[3] || p.tail[i][3]) return;
                        nf.newBalls++;
                        let lo = Infinity, hi = -Infinity;
                        for (let m = Math.max(0, n - 30); m < n; m++) { lo = Math.min(lo, rows[m].s.h[0]); hi = Math.max(hi, rows[m].s.h[0]); }
                        const out = Math.max(0, lo - 0.05 - t[0], t[0] - hi - 0.05);
                        nf.newWorstOutside = Math.max(nf.newWorstOutside, out);
                    });
                }
            }
        }
        F.nofly[build] = nf;
    }
    return F;
}
function consoleMetrics() {
    const ms = { base: new Map(), cand: new Map() };
    for (const f of readdirSync(RUNS).filter((f) => f.endsWith('.info.json'))) {
        const info = JSON.parse(readFileSync(join(RUNS, f), 'utf8'));
        const b = info.job.build;
        if (!ms[b]) continue;
        for (const e of info.errors) ms[b].set(e, (ms[b].get(e) || 0) + 1);
    }
    const newOnly = [];
    for (const [m, c] of ms.cand) { const bc = ms.base.get(m) || 0; if (c > bc) newOnly.push({ msg: m, cand: c, base: bc }); }
    const res = { base: Object.fromEntries(ms.base), cand: Object.fromEntries(ms.cand), newInCand: newOnly, newPageErrors: newOnly.filter((x) => x.msg.startsWith('pageerror')).length };
    writeFileSync(join(OUT, 'console.json'), JSON.stringify(res, null, 2));
    return res;
}
function steadyState() {
    // S1/S2 windows; BASE all |x-hx|<=0.01; CAND/BASE area & visible ratios at same tick
    const out = { frames: 0, areaMin: Infinity, areaMax: -Infinity, visMin: Infinity, visMax: -Infinity, skipped: 0, post03: { areaMin: Infinity, areaMax: -Infinity, visMin: Infinity, visMax: -Infinity, frames: 0 } };
    for (const seed of SEEDS) for (const [scen, N, lo, hi] of [['S1', 8, 4100, 6000], ['S1', 16, 4100, 6000], ['S2', 25, 4100, 5490], ['S2', 31, 4100, 5490]]) {
        const jb = { scen, N, seed, hz: 60, vp: '430x830', rep: 1 };
        const a = loadRun(runName({ ...jb, build: 'base' })), b = loadRun(runName({ ...jb, build: 'cand' }));
        if (!a || !b) continue;
        const L = a.info.events.find((e) => e.ev && e.ev.key === 'L');
        for (let n = 0; n < Math.min(a.rows.length, b.rows.length); n++) {
            const ra = a.rows[n], rb = b.rows[n];
            const inWin = ra.ms >= lo && ra.ms <= hi;
            const post = ra.k >= L.k && ra.k < L.k + 18;
            if (!inWin && !post) continue;
            if (ra.s.gs !== 'playing') continue;
            if (inWin && !ra.s.tail.every((t) => !t[3] || Math.abs(t[0] - ra.s.h[0]) <= 0.01)) continue;
            const sa = screen(ra.s, 430, 830, true), sb = screen(rb.s, 430, 830, true);
            if (sa.skip || sb.skip) { out.skipped++; continue; }
            const ar = sb.area / sa.area, vr = sb.visible / sa.visible;
            const tgt = inWin ? out : out.post03;
            tgt.frames++;
            tgt.areaMin = Math.min(tgt.areaMin, ar); tgt.areaMax = Math.max(tgt.areaMax, ar);
            tgt.visMin = Math.min(tgt.visMin, vr); tgt.visMax = Math.max(tgt.visMax, vr);
        }
    }
    return out;
}
function metrics() {
    const meta = JSON.parse(readFileSync(join(OUT, 'meta.json'), 'utf8'));
    const thr = existsSync(join(OUT, 'frozen_thresholds.json')) ? JSON.parse(readFileSync(join(OUT, 'frozen_thresholds.json'), 'utf8')) : null;
    const base = metricsFor('base'), cand = metricsFor('cand');
    const F = fMetrics();
    const con = consoleMetrics();
    const ss = steadyState();
    const g = existsSync(join(OUT, 'shots_metrics.json')) ? JSON.parse(readFileSync(join(OUT, 'shots_metrics.json'), 'utf8')) : null;
    const pf = existsSync(join(OUT, 'perf.json')) ? JSON.parse(readFileSync(join(OUT, 'perf.json'), 'utf8')) : null;
    const aaj = existsSync(join(OUT, 'aa.json')) ? JSON.parse(readFileSync(join(OUT, 'aa.json'), 'utf8')) : null;
    const bT = (M, N, seed) => M.B.T[`${N}_${seed}`] && M.B.T[`${N}_${seed}`].T;
    const Bcmp = [];
    for (const N of [8, 16, 25, 31]) for (const seed of SEEDS) {
        const tc = bT(cand, N, seed), tb = bT(base, N, seed);
        Bcmp.push({ N, seed, T_cand: tc, T_base: tb, cand_le_base: tc !== null && tc !== undefined && (tb === null || tb === undefined || tc <= tb + 1e-12) });
    }
    const s6c = Object.values(cand.S6.runs);
    const m = {
        meta: { base: meta.base, cand: meta.cand, patchBodyEqual: meta.patchBodyEqual, diffScopeOk: meta.diffScope ? meta.diffScope.ok : null },
        'AA.pass': aaj ? aaj.pass : null, 'AA.pairs': aaj ? aaj.pairs : null,
        'A.ratio_le_0.5': cand.A.ratio_le_050, 'A.worst': cand.A.worst, 'A.n_pairs': cand.A.n, 'A.over_1.0': cand.A.over_1_0,
        'B.T_s2_31': Object.fromEntries(SEEDS.map((s) => [s, bT(cand, 31, s)])), 'B.T_s2_31_max': Math.max(...SEEDS.map((s) => bT(cand, 31, s) ?? Infinity)),
        'B.all_cand_le_base': Bcmp.every((x) => x.cand_le_base), 'B.table': Bcmp,
        'C.ratio_le_0.10': cand.C.ratio_le_010, 'C.max_abs_r': cand.C.max_abs_r, 'C.excluded_ratio': cand.C.excluded_ratio, 'C.n_eligible': cand.C.n_eligible, 'C.over_0.5': cand.C.over_0_5,
        'D.D1_max_abs_dlambda': cand.D.D1.maxAbs, 'D.D1_n': cand.D.D1.n, 'D.D1_unmeasured': cand.D.D1.unmeasured, 'D.D2_max_abs_de': cand.D.D2.maxAbs, 'D.D2_n': cand.D.D2.n,
        'D.pass_counts': cand.D.D1.passCounts, 'D.D2_head_kink': cand.D.D2.headKink,
        'E.order_ok_all': Object.values(cand.E.runs).every((r) => r.orderNonDecreasing), 'E.max_dz': Math.max(...Object.values(cand.E.runs).map((r) => r.maxDz)),
        'S6.nan_ticks': s6c.reduce((a, r) => a + r.nanTicks, 0), 'S6.min_neighbour': Math.min(...s6c.map((r) => r.minNeighbour)),
        'S6.max_conv_T': Math.max(...s6c.flatMap((r) => r.steers.map((x) => (x.convT === null ? Infinity : x.convT)))),
        'S6.stall_ticks_total': s6c.reduce((a, r) => a + r.steers.reduce((b, x) => b + x.stallTicks, 0), 0),
        'S6.stall_ticks_after_first_move_total': s6c.reduce((a, r) => a + r.steers.reduce((b, x) => b + x.stallTicksAfterFirstMove, 0), 0),
        'F.game': { mismatches: F.game.mismatches, runs: F.game.runs, ticks: F.game.ticks, bad: F.game.bad }, 'F.count': F.count, 'F.scatter': F.scatter, 'F.nofly': F.nofly,
        'F.console': { newInCand: con.newInCand.length, newPageErrors: con.newPageErrors },
        'G.shots': g, 'G.ss_area_ratio_min': ss.areaMin, 'G.ss_area_ratio_max': ss.areaMax, 'G.ss_vis_ratio_min': ss.visMin, 'G.ss_vis_ratio_max': ss.visMax, 'G.ss_frames': ss.frames, 'G.ss_skipped': ss.skipped, 'G.post_steer_0.3s_ref': ss.post03,
        'G.max_clusters_S1_S5_430': cand.screen.max_clusters_S1_S5_430, 'G.cluster_frames': cand.screen.frames, 'G.cluster_frames_skipped': cand.screen.frames_skipped_gt50pct_excluded,
        'H.thresholds': thr, 'H.base': pf && pf.base, 'H.cand': pf && pf.cand,
        'H.med_ratio': pf && pf.cand.med / pf.base.med, 'H.p95_ratio': pf && pf.cand.p95 / pf.base.p95, 'H.dheap_diff_bytes': pf && pf.cand.dHeap - pf.base.dHeap,
        'veto.nan_ticks': cand.nan_ticks_S1_S5 + s6c.reduce((a, r) => a + r.nanTicks, 0),
        bcChanges: cand.bcChanges,
        base: { A: base.A, C: base.C, B: base.B.T, E: base.E, S6: base.S6, D1_max: base.D.D1.maxAbs, D2_max: base.D.D2.maxAbs, D_pass_counts: base.D.D1.passCounts, D2_head_kink: base.D.D2.headKink, max_clusters: base.screen.max_clusters_S1_S5_430 },
        cand_detail: { B: cand.B.T, E: cand.E, S6: cand.S6 },
    };
    writeFileSync(join(OUT, 'metrics.json'), JSON.stringify(m, null, 2));
    // table.md
    const fmt = (x) => (typeof x === 'number' ? (Number.isFinite(x) ? +x.toPrecision(5) : String(x)) : JSON.stringify(x));
    const rows = [
        ['A.ratio_le_0.5', base.A.ratio_le_050, cand.A.ratio_le_050], ['A.worst', base.A.worst, cand.A.worst],
        ['B.T S2-31 max', Math.max(...SEEDS.map((s) => bT(base, 31, s) ?? Infinity)), m['B.T_s2_31_max']], ['B.all_cand_le_base', '', m['B.all_cand_le_base']],
        ['C.ratio_le_0.10', base.C.ratio_le_010, cand.C.ratio_le_010], ['C.max_abs_r', base.C.max_abs_r, cand.C.max_abs_r], ['C.excluded_ratio', base.C.excluded_ratio, cand.C.excluded_ratio],
        ['D.D1 max|Δλ|', base.D.D1.maxAbs, cand.D.D1.maxAbs], ['D.D2 max|Δe|', base.D.D2.maxAbs, cand.D.D2.maxAbs],
        ['E.order_ok', Object.values(base.E.runs).every((r) => r.orderNonDecreasing), m['E.order_ok_all']], ['E.max_dz', Math.max(...Object.values(base.E.runs).map((r) => r.maxDz)), m['E.max_dz']],
        ['S6.min_neighbour', Math.min(...Object.values(base.S6.runs).map((r) => r.minNeighbour)), m['S6.min_neighbour']], ['S6.max_conv_T', Math.max(...Object.values(base.S6.runs).flatMap((r) => r.steers.map((x) => x.convT ?? Infinity))), m['S6.max_conv_T']],
        ['S6.stall_ticks_total', Object.values(base.S6.runs).reduce((a, r) => a + r.steers.reduce((b, x) => b + x.stallTicks, 0), 0), m['S6.stall_ticks_total']],
        ['F.game mismatches', '', F.game.mismatches], ['F.count mismatches', '', F.count.mismatches], ['F.scatter ok', '', F.scatter.ok],
        ['F.nofly resetWorst', F.nofly.base.resetWorst, F.nofly.cand.resetWorst], ['F.nofly newWorstOutside', F.nofly.base.newWorstOutside, F.nofly.cand.newWorstOutside], ['F.nofly zWorst', F.nofly.base.zWorst, F.nofly.cand.zWorst],
        ['F.console new', '', con.newInCand.length],
        ['G.ss area ratio min/max', '', `${fmt(ss.areaMin)} / ${fmt(ss.areaMax)}`], ['G.ss vis ratio min/max', '', `${fmt(ss.visMin)} / ${fmt(ss.visMax)}`],
        ['G.max clusters S1–S5', base.screen.max_clusters_S1_S5_430, cand.screen.max_clusters_S1_S5_430],
        ['H.med (ms)', pf && pf.base.med, pf && pf.cand.med], ['H.p95 (ms)', pf && pf.base.p95, pf && pf.cand.p95], ['H.Δheap (B)', pf && pf.base.dHeap, pf && pf.cand.dHeap],
    ];
    const md = ['| key | BASE | CAND |', '|---|---|---|', ...rows.map(([k, a, b]) => `| ${k} | ${fmt(a)} | ${fmt(b)} |`)].join('\n') + '\n';
    writeFileSync(join(OUT, 'table.md'), md);
    console.log(md);
}

// ---------------------------------------------------------------- shots (G)
const MOMENTS = [
    { id: 1, scen: 'S2', N: 31, ms: 1550 }, { id: 2, scen: 'S2', N: 31, ms: 1900 }, { id: 3, scen: 'S3', N: 31, ms: 3150 },
    { id: 4, scen: 'S4', N: 31, apex: true }, { id: 5, scen: 'S2', N: 25, ms: 5000 }, { id: 6, scen: 'S2', N: 31, ms: 5850 },
];
async function shots() {
    const browser = await launch();
    const key = {}, gm = { pairs: [] };
    for (const vp of ['320x568', '430x830']) {
        const [W, H] = vp.split('x').map(Number);
        for (const mo of MOMENTS) {
            const xIsBase = randomInt(2) === 0;
            const per = {};
            for (const build of ['base', 'cand']) {
                const j = { build, scen: mo.scen, N: mo.N, seed: 101, hz: 60, vp, rep: 'g' + mo.id };
                const hist = [];
                let prevVy = null, shotK = null, shotSnap = null;
                const label = (build === 'base') === xIsBase ? 'X' : 'Y';
                const file = `G_${mo.id}_${vp}_${label}.png`;
                await runJob(browser, j, {
                    noSave: false,
                    onTick: async (rel, s, env) => {
                        hist.push([rel, s.h[0]]);
                        let take = false;
                        if (mo.apex) { const jk = keyTick(1500, 60); if (rel > jk && prevVy !== null && prevVy > 0 && s.v[1] <= 0) take = true; prevVy = rel >= jk ? s.v[1] : null; }
                        else take = rel === keyTick(mo.ms, 60);
                        if (!take) return false;
                        await env.page.screenshot({ path: join(SHOTS, file) });
                        shotK = rel; shotSnap = s;
                        return true;
                    },
                });
                const lo = Math.min(...hist.filter(([k]) => k > shotK - 24 && k <= shotK).map((h) => h[1]));
                const hi = Math.max(...hist.filter(([k]) => k > shotK - 24 && k <= shotK).map((h) => h[1]));
                const sc = screen(shotSnap, W, H, true);
                const cOut = Math.max(0, ...shotSnap.tail.filter((t) => t[3]).map((t) => Math.max(0, lo - 0.05 - t[0], t[0] - hi - 0.05)));
                per[build] = { file, k: shotK, a_pairs: sc.pairs, a_overlap: sc.pairsOverlap, a_ok: !sc.skip && sc.pairs === sc.pairsOverlap, b_clusters: sc.clusters, b_ok: !sc.skip && sc.clusters === 1, c_outside: cOut, c_ok: cOut === 0, excluded: sc.excluded, n: sc.n, skip: sc.skip, area: sc.area, visible: sc.visible };
                writeFileSync(join(SHOTS, file.replace('.png', '.json')), JSON.stringify({ moment: mo, vp, k: shotK, metrics: { a_pairs: sc.pairs, a_overlap: sc.pairsOverlap, clusters: sc.clusters, c_outside: cOut, excluded: sc.excluded, n: sc.n, area: sc.area, visible: sc.visible }, snap: shotSnap }));
                key[file] = build;
            }
            gm.pairs.push({ moment: mo.id, vp, cand: per.cand, base: per.base });
            console.log('shot', vp, mo.id, per.base.k, per.cand.k);
        }
    }
    await browser.close();
    gm.cand_fail_count = gm.pairs.reduce((a, p) => a + (!p.cand.a_ok) + (!p.cand.b_ok) + (!p.cand.c_ok), 0);
    gm.cand_frames_failing = gm.pairs.filter((p) => !(p.cand.a_ok && p.cand.b_ok && p.cand.c_ok)).map((p) => `${p.moment}_${p.vp}`);
    writeFileSync(join(OUT, 'blindkey.json'), JSON.stringify(key, null, 2));
    // shots_metrics keeps no build→file mapping beyond the blindkey; per-pair results labelled by build for the scorer
    writeFileSync(join(OUT, 'shots_metrics.json'), JSON.stringify(gm, null, 2));
}

// ---------------------------------------------------------------- slice1 report (BASE)
function slice1() {
    const d = dCompare('base');
    const res = { passCounts: d.D1.passCounts, passCountsEqual: d.D1.unmeasured.length === 0, unmeasured: d.D1.unmeasured, d2HeadKink: d.D2.headKink,
        d2HeadKink30: Math.max(...Object.entries(d.D2.headKink).filter(([k]) => k.includes('30-')).map(([, v]) => v)), baseD1max: d.D1.maxAbs, baseD2max: d.D2.maxAbs };
    writeFileSync(join(OUT, 'slice1.json'), JSON.stringify(res, null, 2));
    console.log(JSON.stringify(res, null, 2));
}

// ---------------------------------------------------------------- main
const [cmd, ...args] = process.argv.slice(2);
if (cmd === 'prepare') prepare();
else if (cmd === 'runs') {
    const builds = args[0].split(','), re = args[1] && args[1] !== '-' ? new RegExp(args[1]) : null, reps = +(args[2] || 2);
    const jobs = allJobs(builds, reps).filter((j) => !re || re.test(runName(j)));
    console.log('jobs', jobs.length);
    await pool(jobs, +(process.env.CONC || 4), (b, j) => runJob(b, j));
} else if (cmd === 'aa') aa();
else if (cmd === 'noise') await noise();
else if (cmd === 'perf') await perf();
else if (cmd === 'shots') await shots();
else if (cmd === 'slice1') slice1();
else if (cmd === 'metrics') metrics();
else console.log('commands: prepare | runs | aa | noise | perf | shots | slice1 | metrics');
