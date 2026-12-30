// node tools/play/sound.mjs <html> <out.json> <policy> <seed> <maxSeconds>
// 봇이 한 판을 하는 동안 게임이 내는 합성음을 게임 시각으로 기록한다(실제 재생 없음). 규칙과 난수는 건드리지 않는다.
// 출력 모양과 밀도의 뜻은 tones.js 에 있다.
import { launch, open } from './lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const [src, out, pol, seed, maxT = 60] = process.argv.slice(2);
const here = new URL('.', import.meta.url).pathname;
const b = await launch();
const g = await open(b, src, { virtual: false, storage: { sb_hintSeen_v4: '1', sb_tutorial_v1: '1' }, init: readFileSync(here + 'fastclock.js', 'utf8') });
await g.page.evaluate(() => { for (let i = 0; i < 5; i++) window.__tick(); });
await g.T(readFileSync(here + 'bot.js', 'utf8') + ';0');
await g.T("renderer.render = () => {}; 0");
await g.T(readFileSync(here + 'tones.js', 'utf8') + ';0');
const r = await g.T(`(() => { const r = window.__recordTones(${JSON.stringify(pol)}, ${+seed}, ${+maxT}); return { ...r, density: window.__toneDensity(r) }; })()`);
writeFileSync(out, JSON.stringify(r)); console.log(pol, seed, 'tones', r.tones.length, 'breaks', r.breaks.length, 'density', JSON.stringify(r.density), 'errors', g.errors.length);
await b.close();
