// Run under the shared heavy-work lock. PLAYWRIGHT points at an installed index.mjs.
// Local web builds, fresh contexts, no account, no injected game state or overlays.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'docs/store/out/current');
const html = readFileSync(join(root, 'index.html'));
const cdn = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js';
const three = process.env.THREE_R160 ? readFileSync(process.env.THREE_R160)
    : execFileSync('curl', ['-fsS', '--max-time', '30', cdn]);
assert.equal(createHash('sha256').update(three).digest('hex'),
    '170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa');
const formats = [['play-phone', 360, 640], ['appstore-6.9', 440, 956]];
const languages = ['en', 'ko', 'ja', 'zh-Hant'];
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
async function capture(format, width, height, locale) {
    const folder = join(out, format, locale);
    mkdirSync(folder, { recursive: true });
    const lang = locale === 'zh-Hant' ? 'zh-TW' : locale;
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 3,
        locale: lang, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const entry = 'http://capture.test/';
    await context.route('**/*', route => {
        const url = route.request().url();
        if (url === entry) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
        if (url === cdn) return route.fulfill({ contentType: 'application/javascript', body: three });
        return route.abort();
    });
    await page.addInitScript(value => { localStorage.setItem('sb_language', value); localStorage.setItem('sb_tutorial_v1', '1'); }, lang);
    await page.clock.install({ time: new Date('2026-12-28T01:00:00Z') });
    await page.clock.pauseAt(new Date('2026-12-28T01:00:01Z'));
    await page.goto(entry);
    const tick = ms => page.clock.runFor(ms);
    await tick(160);
    assert.equal(await page.locator('html').getAttribute('lang'), lang);
    async function tap(selector) {
        const box = await page.locator(selector).boundingBox();
        assert(box, selector);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    async function shot(n, selector) {
        assert(await page.locator(selector).isVisible(), selector);
        assert.deepEqual(errors, []);
        const path = join(folder, '0' + n + '.png');
        const png = await page.screenshot({ path });
        assert.equal(png.readUInt32BE(16), width * 3);
        assert.equal(png.readUInt32BE(20), height * 3);
        assert.equal(png[25], 2, 'RGB');
        console.log(format, locale, n, (await page.locator(selector).innerText()).slice(0, 100));
    }
    await shot(5, '#tap-to-play');
    await tap('#tap-to-play');
    await tick(400);
    await page.keyboard.press('ArrowLeft');
    await tick(1408);
    await page.keyboard.press('ArrowUp');
    await tick(272);
    await shot(2, '#score-display');
    await tick(1376);
    await shot(1, '#score-display');
    for (let i = 0; i < 60 && !await page.locator('#result-screen').isVisible(); ++i) {
        if (await page.locator('#revive-no').isVisible()) await tap('#revive-no');
        await tick(480);
    }
    await tick(320);
    await shot(3, '#result-screen');
    await tap('#back-home');
    await tick(160);
    await tap('#btn-shop');
    await tick(320);
    await shot(4, '#shop-modal');
    await context.close();
}
try {
    for (const format of formats) for (const locale of languages) {
        if (process.argv.length > 2 && !process.argv.slice(2).includes(format[0] + '/' + locale)) continue;
        await capture(...format, locale);
    }
} finally { await browser.close(); }
if (process.argv.length === 2) {
    execFileSync('python3', ['-c', `
from PIL import Image
from pathlib import Path
import sys
root = Path(sys.argv[1])
sheet = Image.new('RGB', (900, 8 * 390), '#171726')
for row, directory in enumerate(sys.argv[2:]):
    for col in range(5):
        with Image.open(root / directory / f'0{col+1}.png') as frame:
            frame.thumbnail((176, 386), Image.Resampling.LANCZOS)
            sheet.paste(frame, (180*col + 2, row*390 + (390-frame.height)//2))
sheet.save(root / 'preview.jpg', quality=90)
`, out, ...formats.flatMap(([name]) => languages.map(locale => name + '/' + locale))]);
}
