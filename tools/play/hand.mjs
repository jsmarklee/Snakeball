// 직접 조작 도구: 멈춤 → 화면 확인 → 입력 추가 → 재실행. 같은 시드·입력이면 항상 같은 판이 된다.
// node tools/play/hand.mjs <html> <seed> <outPrefix> "<입력>" <찍을 시각,...> [w h] [storageJson] [reduced]
// 입력 예: "1.20L 2.35R 3.1J 3.5D" (게임 시각+L왼쪽/R오른쪽/J점프/D급강하). 화면과 공 수·줄 정보를 출력한다.
import { launch, open } from './lib.mjs';
import { readFileSync } from 'node:fs';
const [src, seed, out, input, times, w = 390, h = 844, st = '{}', red = ''] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
const ev = (input.match(/[\d.]+[LRJD]/g) || []).map((x) => ({ t: parseFloat(x), k: { L: 'ArrowLeft', R: 'ArrowRight', J: 'ArrowUp', D: 'ArrowDown' }[x.slice(-1)] })).sort((a, b) => a.t - b.t);
const b = await launch();
const g = await open(b, src, { virtual: false, w: +w, h: +h, reduced: !!red, storage: { sb_hintSeen_v4: '1', sb_tutorial_v1: '1', ...JSON.parse(st) }, init: readFileSync(here + 'fastclock.js', 'utf8') + readFileSync(here + 'domclock.js', 'utf8') });
await g.page.evaluate((s) => { for (let i = 0; i < 5; i++) window.__tick(); window.__reseed(s); document.getElementById('tap-to-play').click(); window.__tick(); }, +seed);
await g.T('window.__rr = renderer.render.bind(renderer); renderer.render = () => {}; 0');
await g.page.evaluate((e) => { window.__ev = e; }, ev);
for (const t of times.split(',').map(Number)) {
    const s = await g.T(`(() => { while (gameState === 'playing' && gameTimer < ${t}) { while (window.__ev.length && window.__ev[0].t <= gameTimer) document.dispatchEvent(new KeyboardEvent('keydown', { key: window.__ev.shift().k })); window.__tick(); }
        if (gameState !== 'playing') for (let i = 0; i < 70; i++) window.__tick();
        window.__rr(scene, camera);
        return JSON.stringify({ t: +gameTimer.toFixed(2), state: gameState, lane: 5 - nextLane, balls: ballCount, score, combo, speed: +velocity.z.toFixed(1), fever: megaBallTimer > 0 ? +megaBallTimer.toFixed(2) : 0, why: gameState === 'playing' ? '' : deathReason }); })()`);
    const f = `${out}-${t.toFixed(2).padStart(6, '0')}.png`; await g.page.screenshot({ path: f, scale: 'css' }); console.log(s, f);
    if (JSON.parse(s).state !== 'playing') break;
}
if (g.errors.length) console.log('errors', g.errors); await b.close();
