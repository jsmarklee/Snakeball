// Trusted browser input through the normal title entry. This is outside the frozen tail score.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [playwright, threeFile] = process.argv.slice(2);
if (!playwright || !threeFile) {
    throw new Error('Usage: node check-swipe.mjs <Playwright index.mjs> <Three r160 file>');
}
const { chromium } = await import(pathToFileURL(playwright));
const three = readFileSync(threeFile);
const h0 = readFileSync(new URL('./h0.js', import.meta.url), 'utf8');
const probe = readFileSync(new URL('./probe.txt', import.meta.url), 'utf8');
const repository = new URL('../../', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = [];

try {
    for (const ref of ['73837f2', '3505200']) {
        const source = execFileSync('git', ['show', `${ref}:index.html`], { cwd: repository, encoding: 'utf8' });
        assert.equal(source.split('// Start render loop').length, 2);
        const html = source.replace('// Start render loop', probe + '// Start render loop');
        for (const kind of ['mouse', 'touch']) {
            const context = await browser.newContext({
                viewport: { width: 430, height: 830 },
                hasTouch: kind === 'touch',
                serviceWorkers: 'block',
            });
            try {
                await context.route('**/*', (route) => {
                    const url = route.request().url();
                    if (url === 'http://swipe.localhost/') {
                        return route.fulfill({ contentType: 'text/html', body: html });
                    }
                    if (url === 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js') {
                        return route.fulfill({ contentType: 'application/javascript', body: three });
                    }
                    return route.abort();
                });
                await context.addInitScript({ content: 'window.__H0_SEED = 101;\n' + h0 });
                const page = await context.newPage();
                const pageErrors = [];
                page.on('pageerror', (error) => pageErrors.push(error.message));
                await page.goto('http://swipe.localhost/');
                await page.waitForFunction(() => !!window.__sbProbe);
                const start = page.locator('#tap-to-play');
                if (kind === 'touch') await start.tap();
                else await start.click();
                const snapshot = () => page.evaluate(() => window.__sbProbe.snap());
                const step = (ticks) => page.evaluate((count) => window.__h.step(count, 60, { snap: false }), ticks);
                const initial = await snapshot();
                assert.equal(initial.gs, 'playing');
                assert.equal(initial.nl, 2);
                const cdp = await context.newCDPSession(page);
                const coordinates = kind === 'mouse'
                    ? [
                        () => page.mouse.move(100, 500),
                        () => page.mouse.down(),
                        () => page.mouse.move(155, 500),
                        () => page.mouse.move(280, 500),
                        () => page.mouse.up(),
                    ]
                    : [
                        async () => {},
                        () => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: 500 }] }),
                        () => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 155, y: 500 }] }),
                        () => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 280, y: 500 }] }),
                        () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
                    ];
                const observed = [initial.nl];
                for (let swipe = 0; swipe < 2; swipe++) {
                    for (const action of coordinates) {
                        await action();
                        await step(1);
                    }
                    await step(12);
                    const state = await snapshot();
                    assert.equal(state.gs, 'playing');
                    assert.equal(state.cl, 1 - swipe);
                    observed.push(state.nl);
                }
                assert.deepEqual(observed, [2, 1, 0]);
                assert.deepEqual(pageErrors, []);
                results.push({ ref, kind, observed, pageErrors });
            } finally {
                await context.close();
            }
        }
    }
    console.log(JSON.stringify({ chrome: browser.version(), width: 430, height: 830, results }, null, 2));
} finally {
    await browser.close();
}
