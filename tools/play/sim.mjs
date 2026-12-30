// JOBS=3 node tools/play/sim.mjs <index.html> <out.json> <N|시작-끝> <policy[:novice],...> [extraExpr] — 판마다 시드 고정
import { launch, open } from './lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out, N = 40, pol = 'cheap,greedy,surplus,random', extra = '', valueFn = ''] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
const [S0, S1] = String(N).includes('-') ? N.split('-').map(Number) : [1, +N];
const b = await launch(), pols = pol.split(','), rows = [], errors = []; const t0 = Date.now();
// 정책별로 별도 컨텍스트에서 동시에 돌린다(JOBS 개까지). 판 결과는 시드로만 정해진다: 판마다 새 저장소 상태.
const queue = [...pols];
await Promise.all(Array.from({ length: Math.min(pols.length, +(process.env.JOBS || 3)) }, async () => { for (let p; (p = queue.shift());) { // 정책마다 새 컨텍스트: 이전 정책의 잔여 상태가 섞이지 않아 재실행 결과가 같다
    const g = await open(b, src, { virtual: false, w: 390, h: 844, dpr: 1, storage: { sb_hintSeen_v4: '1', sb_tutorial_v1: '1' }, init: readFileSync(here + 'fastclock.js', 'utf8') });
    await g.page.evaluate(() => window.__tick());
    await g.T('renderer.render = () => {}; renderer.shadowMap.enabled = false; 0');
    await g.T(readFileSync(here + 'bot.js', 'utf8') + ';0');
    if (extra) await g.page.evaluate((e) => { window.__extra = e; }, extra);
    if (valueFn) await g.T('window.__botValue = ' + valueFn + ';0');
    {
        const [name, skill] = p.split(':'), opt = skill === 'novice' ? { look: 0.9, err: 0.12 } : {};
        for (let s = S0; s <= S1; s += 5) rows.push(...(await g.page.evaluate(([n, s, e, o, l]) => { const r = []; for (let i = s; i < Math.min(e + 1, s + 5); i++) r.push({ ...window.__runBot(n, i, o), label: l }); return r; }, [name, s, S1, opt, p])));
    }
    errors.push(...g.errors); await g.close();
} }));
const med = (a) => { a = [...a].sort((x, y) => x - y); return a.length ? +a[Math.floor(a.length / 2)].toFixed(1) : 0; };
const avg = (a) => +(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)).toFixed(1);
for (const p of pol.split(',')) {
    const r = rows.filter((x) => x.label === p), T = r.reduce((a, x) => a + x.t, 0);
    const at = (i) => med(r.filter((x) => x.balls.length > i).map((x) => x.balls[i]));
    const why = {}; for (const x of r) why[x.why.slice(0, 16)] = (why[x.why.slice(0, 16)] || 0) + 1;
    console.log(p.padEnd(15), JSON.stringify({ n: r.length, medT: med(r.map((x) => x.t)), avgT: avg(r.map((x) => x.t)), p90: med(r.map((x) => x.t).sort((a, b) => a - b).slice(-Math.ceil(r.length / 5))), medScore: med(r.map((x) => x.score)), spS: +(r.reduce((a, x) => a + x.score, 0) / T).toFixed(2), coinS: +(r.reduce((a, x) => a + x.coins, 0) / T).toFixed(2), brkMin: +(r.reduce((a, x) => a + x.breaks, 0) / T * 60).toFixed(1), bigPct: +(100 * r.reduce((a, x) => a + x.big, 0) / r.reduce((a, x) => a + x.breaks, 0)).toFixed(0), fevMin: +(r.reduce((a, x) => a + x.fevers, 0) / T * 60).toFixed(2), flush: +(100 * r.reduce((a, x) => a + x.tFlush, 0) / T).toFixed(0), peak: med(r.map((x) => x.peak)), p40: +(100 * r.filter((x) => x.peak >= 40).length / r.length).toFixed(0), 'b@5,10,20,30,45,60,90': [0, 1, 3, 5, 8, 11, 17].map(at).join('/'), why }));
}
console.log('errors', errors.slice(0, 3), 'sec', (Date.now() - t0) / 1000);
writeFileSync(out, JSON.stringify(rows)); await b.close();
