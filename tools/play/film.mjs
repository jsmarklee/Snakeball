// node tools/play/film.mjs <html> <outdir> <policy> <seed> <t1,t2,...|a-b@dt> [w h] [storageJson] — 봇 주행 중 지정 게임 시각의 화면
import { launch, open } from './lib.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
const [src, out, pol, seed, times, w = 390, h = 844, st = '{}'] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname; mkdirSync(out, { recursive: true });
const m = times.match(/^([\d.]+)-([\d.]+)@([\d.]+)$/); const ts = m ? Array.from({ length: Math.round((m[2] - m[1]) / m[3]) + 1 }, (_, i) => +m[1] + i * m[3]) : times.split(',').map(Number);
const b = await launch();
const g = await open(b, src, { virtual: false, w: +w, h: +h, storage: { sb_hintSeen_v4: '1', sb_tutorial_v1: '1', ...JSON.parse(st) }, init: readFileSync(here + 'fastclock.js', 'utf8') + readFileSync(here + 'domclock.js', 'utf8') });
await g.page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tick(); });
await g.T(readFileSync(here + 'bot.js', 'utf8') + ';0');
// 렌더는 찍기 직전 몇 틱만 켠다
await g.T('window.__rr = renderer.render.bind(renderer); renderer.render = () => {}; 0');
await g.page.evaluate(([p, s]) => { window.__g = window.__botGen(p, s, {}); window.__g.next(); }, [pol, +seed]);
for (const t of ts) {
    const done = await g.T(`(() => { let d = false; while (!d && gameTimer < ${t}) { window.__tick(); d = window.__g.next().done; } window.__rr(scene, camera); return d ? 'end' : [gameTimer.toFixed(2), 'balls', ballCount, 'score', score, 'st', stageIndex, 'mega', megaBallTimer.toFixed(1)].join(' '); })()`);
    await g.page.screenshot({ path: `${out}/t${String(t.toFixed(2)).padStart(6, '0')}.png`, scale: 'css' });
    console.log(t.toFixed(2), done); if (done === 'end') break;
}
console.log('errors', g.errors); await b.close();
