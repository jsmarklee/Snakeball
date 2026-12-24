// 오프라인 플레이 하네스: 운영 요청 차단, 시드 난수 + 가상 시계, 게임 모듈 스코프 평가(window.__T).
// 게임 규칙·물리·생성은 건드리지 않는다. 기본 브라우저는 Playwright 전용 Chromium.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const PW = process.env.PLAYWRIGHT || '/Users/mark/repos/Game/SkyRuins/node_modules/playwright/index.mjs';
const THREE_JS = process.env.THREE_R160 || '/Users/mark/.codex/visualizations/2026/11/23/01a207fc-b708-7632-9010-ae54b49ac1d1/snakeball-hurdle-dive/three-r160.min.js';
const { chromium } = await import(PW);
const h0 = readFileSync(here + '../tail-replay/h0.js', 'utf8');
export function buildHtml(path) {
    let html = readFileSync(path, 'utf8');
    html = html.replace(/<script src="https:\/\/www\.gstatic\.com[^>]*><\/script>/g, '');
    html = html.replace('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js', '/three.js');
    const end = html.lastIndexOf('</script>');
    return html.slice(0, end) + '\nwindow.__T = (c) => eval(c);\n' + html.slice(end);
}
export async function launch() {
    return chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
}
export async function open(browser, path, { seed = 1, w = 390, h = 844, dpr = 2, virtual = true, storage = {}, touch = true, reduced = false, query = '', init = '' } = {}) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    const html = buildHtml(path), three = readFileSync(THREE_JS, 'utf8');
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.stack || e)));
    await page.route('**/*', (r) => {
        const u = new URL(r.request().url());
        if (u.hostname !== 'play.test') return r.abort();
        if (u.pathname === '/three.js') return r.fulfill({ contentType: 'text/javascript', body: three });
        if (u.pathname === '/') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
        return r.fulfill({ status: 204, body: '' });
    });
    if (virtual) await page.addInitScript(`window.__H0_SEED=${seed};` + h0);
    if (init) await page.addInitScript(init);
    await page.addInitScript(`for (const [k,v] of Object.entries(${JSON.stringify(storage)})) localStorage.setItem(k, v);`);
    await page.goto('http://play.test/' + query);
    await page.waitForFunction('window.__T');
    const T = (c) => page.evaluate((c) => window.__T(c), c);
    const step = (n, hz = 60) => page.evaluate(([n, hz]) => window.__h.step(n, hz, { snap: false }).then(() => 0), [n, hz]);
    return { ctx, page, errors, T, step, close: () => ctx.close() };
}
