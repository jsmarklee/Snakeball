// node tools/play/sound.mjs <html> <out.json> <policy> <seed> <maxSeconds>
// 봇이 한 판을 하는 동안 게임이 내는 합성음을 게임 시각으로 기록한다(실제 재생 없음). 규칙과 난수는 건드리지 않는다.
// 출력: tones = [시각, 파형, 시작Hz, 끝Hz, 길이, 음량], breaks = [시각, 부순 칸의 화면 색, 낸 공, 피버/메가 중]
import { launch, open } from './lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out, pol, seed, maxT = 60] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
const b = await launch();
const g = await open(b, src, { virtual: false, storage: { sb_hintSeen_v4: '1' }, init: readFileSync(here + 'fastclock.js', 'utf8') });
await g.page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tick(); });
await g.T(readFileSync(here + 'bot.js', 'utf8') + ';0');
const r = await g.T(`(() => {
    renderer.render = () => {};
    const tones = [], breaks = [];
    const param = () => ({ e: [], setValueAtTime(v, t) { this.e.push([t, v]); return this; }, exponentialRampToValueAtTime(v, t) { this.e.push([t, v]); return this; }, linearRampToValueAtTime(v, t) { this.e.push([t, v]); return this; }, set value(v) { this.e.push([gameTimer, v]); }, get value() { return this.e.length ? this.e[this.e.length - 1][1] : 0; } });
    soundEnabled = true;
    audioCtx = { state: 'running', resume() { return Promise.resolve(); }, destination: {}, get currentTime() { return gameTimer; },
        createGain: () => ({ gain: param(), connect(d) { this.to = d; } }),
        createOscillator: () => ({ type: 'sine', frequency: param(), connect(d) { this.to = d; }, start(t) { this.t0 = t ?? gameTimer; }, stop(t) {
            const f = this.frequency.e, v = this.to.gain ? this.to.gain.e : [[0, 0]];
            tones.push([+this.t0.toFixed(3), this.type, Math.round(f[0][1]), Math.round(f[f.length - 1][1]), +(t - this.t0).toFixed(3), +Math.max(...v.map((x) => x[1])).toFixed(3)]); } }) };
    const bot = window.__botGen(${JSON.stringify(pol)}, ${+seed}, {}); bot.next();
    let done = false;
    while (!done && gameTimer < ${+maxT}) {
        const on = cubes.filter((c) => c.active).map((c) => [c, c.mesh.material.color.getHexString()]);
        const n = cubesBrokenThisRun, before = ballCount, mega = megaBallTimer > 0, t = gameTimer;
        window.__tick();
        if (cubesBrokenThisRun > n) for (const [c, hex] of on) if (!c.active && Math.abs(c.mesh.position.z - playerWorldZ) < 2.5) { breaks.push([+gameTimer.toFixed(3), hex, mega ? 0 : before - ballCount, mega]); break; }
        done = bot.next().done;
    }
    return { tones, breaks };
})()`);
writeFileSync(out, JSON.stringify(r)); console.log('tones', r.tones.length, 'breaks', r.breaks.length, 'errors', g.errors.length);
await b.close();
