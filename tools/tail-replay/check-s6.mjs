import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const runs = process.argv[2];
if (!runs) throw new Error('Usage: node check-s6.mjs <runtime out/runs>');
const results = {};
for (const build of ['base', 'cand']) {
    results[build] = [];
    for (const seed of [101, 202, 303]) {
        const name = join(runs, `${build}_S6-31_${seed}_60hz_430x830_r1`);
        const rows = readFileSync(name + '.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
        const { events } = JSON.parse(readFileSync(name + '.info.json', 'utf8'));
        const actions = events.filter(({ ev }) => ev?.kind === 'key' && ['L', 'R'].includes(ev.key));
        if (actions.map(({ k }) => k).join(',') !== '150,210,330,390') {
            throw new Error(`Missing S6 steering actions for ${build}/${seed}`);
        }
        for (const { k, ev } of actions) {
            const expectedLane = rows[k - 2].s.nl + (ev.key === 'L' ? 1 : -1);
            if (expectedLane < 0 || expectedLane > 4 || rows[k - 1].s.nl !== expectedLane) {
                throw new Error(`S6 ${build}/${seed}: ${ev.key} did not commit at tick ${k}`);
            }
            const target = expectedLane - 2;
            const stallTicks = [];
            let convergenceTick = null;
            for (let tick = k; tick <= k + 30; tick++) {
                const prev = rows[tick - 2].s;
                const row = rows[tick - 1];
                if (row?.k !== tick || row.s.gs !== 'playing' || !row.s.tail?.some((ball) => ball[3])) {
                    throw new Error(`S6 ${build}/${seed}: invalid playing trace at tick ${tick}`);
                }
                const now = row.s;
                const visible = now.tail.filter((ball) => ball[3]);
                if (Math.abs(now.h[0] - target) <= 0.05 &&
                    visible.every((ball) => Math.abs(ball[0] - now.h[0]) <= 0.05)) {
                    convergenceTick = tick;
                    break;
                }
                const moved = now.tail.some((ball, i) => ball[3] && Math.abs(ball[0] - prev.tail[i][0]) > 1e-4);
                if (!moved) stallTicks.push(tick);
            }
            results[build].push({ seed, key: ev.key, inputTick: k, convergenceTick, stallTicks });
        }
    }
}

console.log(JSON.stringify(results, null, 2));
if (results.cand.some(({ convergenceTick, stallTicks }) => convergenceTick === null || stallTicks.length)) {
    process.exitCode = 1;
}
