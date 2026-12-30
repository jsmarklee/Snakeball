// node tools/play/tour.mjs <index.html> <outdir> [w] [h] : 메뉴→주행→결과 화면 캡처
import { launch, open } from './lib.mjs';
import { mkdirSync } from 'node:fs';
const [src, out, w = 390, h = 844] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await launch();
const g = await open(b, src, { seed: 6, w: +w, h: +h, storage: { sb_tutorial_v1: '1' } });
const shot = (n) => g.page.screenshot({ path: `${out}/${n}.png`, scale: 'css' });
await g.step(60); await shot('01-menu');
for (const id of ['btn-shop', 'btn-missions', 'btn-daily', 'btn-settings', 'btn-leaderboard']) {
    await g.page.evaluate((i) => document.getElementById(i).click(), id); await g.step(30); await shot('02-' + id);
    await g.page.evaluate(() => document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'))); await g.step(5);
}
await g.page.evaluate(() => document.getElementById('tap-to-play').click());
let n = 0;
for (let t = 0; t < 60 * 60; t += 10) {
    await g.page.evaluate(() => window.__bot ? window.__bot() : 0);
    await g.step(10);
    const s = await g.T('gameState'); if (t % 120 === 30 && n < 12) { await shot('03-play' + String(n++).padStart(2, '0')); }
    if (s !== 'playing') break;
}
await g.step(20); await shot('04-dead'); await g.step(90); await shot('05-result');
console.log(await g.T('[gameTimer,score,ballCount,gameState,deathReason].join("|")'), g.errors);
await b.close();
