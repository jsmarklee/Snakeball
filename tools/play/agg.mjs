// node tools/play/agg.mjs <시드a-b|all> <A.json> <B.json> ... — 고정 집계식(사이클 채점 공용)
import { readFileSync } from 'node:fs';
const [range, ...files] = process.argv.slice(2);
const [a, b] = range === 'all' ? [0, 1e9] : range.split('-').map(Number);
const med = (v) => { v = [...v].sort((x, y) => x - y); return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : 0; };
const f = (x, d = 2) => Number.isFinite(x) ? +x.toFixed(d) : null;
export function agg(rows) {
    const out = {}, by = {};
    for (const r of rows) if (r.seed >= a && r.seed <= b) (by[r.label] ??= []).push(r);
    for (const [p, r] of Object.entries(by)) {
        const T = r.reduce((s, x) => s + x.t, 0), sum = (k) => r.reduce((s, x) => s + x[k], 0), at = (i) => r.filter((x) => x.balls.length > i).map((x) => x.balls[i]);
        out[p] = { n: r.length, medT: med(r.map((x) => x.t)), medScore: med(r.map((x) => x.score)), spS: sum('score') / T, coinS: sum('coins') / T, econ: 0.1 * sum('score') / T + sum('coins') / T,
            brkMin: sum('breaks') / T * 60, fevMin: sum('fevers') / T * 60, big: sum('big') / sum('breaks'), b: [1, 3, 5, 8, 11].map((i) => med(at(i))), b3: (med(at(5)) + med(at(8)) + med(at(11))) / 3, n45: at(8).length, n60: at(11).length,
            early: r.filter((x) => x.t < 10).length / r.length, p40: r.filter((x) => x.peak >= 40).length / r.length, s500: r.filter((x) => x.score >= 500).length / r.length, c15: r.filter((x) => x.combo >= 15).length / r.length, cubes: sum('cubes') / r.length, maxSpT: Math.max(...r.map((x) => x.score / x.t)) };
    }
    return out;
}
const all = files.map((p) => [p.split('/').pop(), agg(JSON.parse(readFileSync(p)))]);
for (const [name, o] of all) {
    console.log('== ' + name);
    for (const [p, m] of Object.entries(o)) console.log(p.padEnd(14), `n${m.n} T${f(m.medT, 1)} S${f(m.medScore, 0)} s/s ${f(m.spS)} fev ${f(m.fevMin)} brk ${f(m.brkMin, 1)} big ${f(m.big * 100, 0)}% b10/20/30/45/60 ${m.b.join('/')} b3 ${f(m.b3, 1)} early ${f(m.early * 100, 1)}% p40 ${f(m.p40 * 100, 0)} s500 ${f(m.s500 * 100, 0)} c15 ${f(m.c15 * 100, 0)} cubes ${f(m.cubes, 0)} econ ${f(m.econ)}` + (o !== all[0][1] && all[0][1][p] ? ` | A대비 T×${f(m.medT / all[0][1][p].medT)} econ×${f(m.econ / all[0][1][p].econ)} brk×${f(m.brkMin / all[0][1][p].brkMin)}` : ''));
    const c = o.cheap, g = o.greedy, s = o.surplus, r = o.random; if (!c || !g || !s || !r) continue;
    console.log('  1a g/c spS', f(g.spS / c.spS), '1b g/c S', f(g.medScore / c.medScore), '1c s/c S', f(s.medScore / c.medScore), '1d c/max(g,s) T', f(c.medT / Math.max(g.medT, s.medT)), '1e r/max(s,g) S', f(r.medScore / Math.max(s.medScore, g.medScore)), '2a', f(g.b3, 1), '2b', f(s.b3, 1), '2c g/c fev', f(g.fevMin / c.fevMin));
}
