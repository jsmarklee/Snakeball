// Pure generator check. No renderer, device or network required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const source = name => {
    const start = html.indexOf('function ' + name + '(');
    assert.ok(start >= 0, name);
    return html.slice(start, html.indexOf('\n}', start) + 2);
};
const math = Object.create(Math);
let seed = 3117;
math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32);
const {roll, arrange, tier} = Function('Math', `
    let gameTimer;
    ${html.match(/const AFFORD_CHEAP_MAX[^;]+;/)[0]}
    ${html.match(/const ROW_SMALL_RANGE[^;]+;/)[0]}
    ${source('rowHPs')}
    ${source('arrangeRouteRow')}
    ${source('affordTier')}
    return {roll(b,d,t){gameTimer=t; return rowHPs(b,d)}, arrange:arrangeRouteRow, tier:affordTier};
`)(math);
const lanes = [0,1,2,3,4];
const sorted = xs => xs.slice().sort((a,b) => a-b);
let checks = 0;
const mirrors = new Set();
function check(raw, balls) {
    const legal = sorted(raw.filter(x => x >= 0 && x < balls));
    function row(slot, prior, unchanged = false) {
        const hps = raw.slice(), route = {slot};
        const before = seed;
        arrange(hps, balls, route, prior);
        assert.equal(seed, before);
        assert.deepEqual(sorted(hps), sorted(raw));
        if (unchanged) {
            assert.deepEqual(hps, raw);
            assert.deepEqual(route, {slot});
        }
        checks++;
        return {route,hps};
    }
    const first = row(1,null).hps;
    if (legal.some(x => x > legal[0])) {
        assert.ok([first[1],first[3]].includes(legal[0]));
        assert.ok(first[2] > legal[0] && first[2] < balls);
    }
    row(10,{slot:9,pickup:2},true);
    row(13,{slot:3,pickup:2,gap:4},true);
    row(14,{slot:13},true);
    for (const gap of [...lanes,undefined]) {
        const exit = row(17,{slot:16,gap},gap === undefined).hps;
        if (gap !== undefined) assert.equal(exit[gap],legal[0]);
        for (const pickup of lanes) {
            row(58,{slot:57,gap,pickup},true);
            row(59,{slot:58,pair:{cheap:2,spend:1}},true);
            const a = row(13,{slot:12,gap,pickup});
            const b = row(14,a.route);
            if (gap !== undefined) assert.equal(a.hps[gap],legal[0]);
            if (legal.length < 2) continue;
            const {cheap, spend} = a.route.pair;
            assert.equal(Math.abs(cheap - spend),1);
            assert.ok([cheap,spend].includes(pickup));
            assert.ok(lanes.includes(cheap) && lanes.includes(spend));
            assert.deepEqual(b.route.pair,{cheap:spend, spend:cheap});
            if (gap === undefined && pickup === 2 && new Set(legal).size >= 3)
                mirrors.add([cheap,spend].join('/'));
            for (const [r,wall] of [[a,gap],[b,undefined]]) {
                const pair = r.route.pair;
                const options = legal.slice(wall !== undefined && wall !== pair.cheap ? 1 : 0);
                assert.equal(r.hps[pair.cheap],options[0]);
                const higher = options.filter(h => h > options[0]);
                const upper = higher.filter(h => tier(h,balls) > tier(options[0],balls));
                if (higher.length) assert.equal(r.hps[pair.spend],upper[0] ?? higher[0]);
            }
        }
    }
}
check([2,2,2,2,2],5);
for (const balls of [1,2,3,7,19,40,85])
    for (const [difficulty,time] of [[1,0],[3,32],[7,91],[9,420]])
        for (let i=0;i<12;i++) check(roll(balls,difficulty,time),balls);
assert.equal(mirrors.size,4);
console.log('Route permutations OK:',checks,'rows,',mirrors.size,'center orientations');
