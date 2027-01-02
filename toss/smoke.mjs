import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}, hasTouch:true, isMobile:true});
  page.setDefaultTimeout(6000);
  const errors = [], external = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== 'http://localhost' || !/^\/(?:assets\/[\w.-]+\.js)?$/.test(url.pathname)) {
      external.push(url.href);
      return route.abort();
    }
    const file = url.pathname === '/' ? '/index.html' : url.pathname;
    await route.fulfill({path:fileURLToPath(new URL('./dist/web' + file, import.meta.url))});
  });
  await page.addInitScript(() => {
    window.calls = [];
    window.ReactNativeWebView = {postMessage: value => calls.push(value)};
    window.__appsInTossConstants = {safeAreaInsets:{top:27,bottom:17,left:0,right:0}};
    window.firebase = {initializeApp() { calls.push('firebase'); }};
    if (localStorage.length) return;
    localStorage.setItem('sb_settings', '{"sound":false}');
    localStorage.setItem('sb_toss_pending_v1','[{"orderId":"protected"}]');
    localStorage.setItem('snakeball_best', '1234567');
  });
  await page.goto('http://localhost/');
  await page.waitForFunction(() => window.SB && window.THREE && document.documentElement.style.getPropertyValue('--host-top') === '27px');
  assert.deepEqual(await page.evaluate(() => [SB.platform,THREE.REVISION,SB.soundOn(),SB.canShowRewardedAd(),SB.gemsPurchasable(),SB.lbAvailable()]),['toss','160',true,false,false,false]);
  const tap = id => page.locator(id).tap();
  const shop = await page.locator('#btn-shop').isVisible();
  assert.ok(shop, 'skin previews must remain reachable');
  {
    await tap('#btn-shop');
    await page.waitForSelector('#shop-body .swatch');
    assert.equal(await page.locator('#shop-body .swatch').count(), 14);
    assert.equal(await page.locator('#shop-body [data-buyiap]').count(), 0);
    assert.equal(await page.locator('[data-shop-tab="store"]').isVisible(), false);
    assert.deepEqual(await page.evaluate(() => SB.state.owned), ['white']);
    await tap('#shop-modal [data-close]');
  }
  await tap('#btn-settings');
  for (const id of ['#set-recovery-show','#set-delete-data','#set-name-row','#xpromo-header']) assert.equal(await page.locator(id).isVisible(),false);
  await tap('#set-sound');
  await tap('#set-bgm');
  await tap('#settings-modal [data-close]');
  const firstCalls = await page.evaluate(() => calls);
  await page.reload();
  await page.waitForFunction(() => window.SB && !SB.soundOn() && !SB.bgmOn());
  await page.evaluate(() => {
    // Keep the unattended run reproducible without changing gameplay state.
    let seed = 1;
    Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  });
  await tap('#tap-to-play');
  await tap('#tutorial-skip');
  await page.waitForSelector('#pause-btn');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true})));
  await tap('#pause-resume');
  await page.waitForSelector('#pause-btn');
  const top = (await page.locator('#pause-btn').boundingBox()).y;
  assert.ok(top >= 83);
  assert.ok((await page.locator('#run-coins').boundingBox()).y >= 83);
  for (const hidden of [true,false]) await page.evaluate(value => {
    Object.defineProperty(document,'hidden',{value, configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await tap('#pause-resume');
  await page.waitForSelector('#play-again',{timeout:75000});
  for (const id of ['#double-coins','#revive-ad','#revive-gem']) assert.equal(await page.locator(id).isVisible(),false);
  const score = await page.locator('#final-score').innerText();
  await tap('#play-again');
  await page.waitForSelector('#pause-btn');
  const evidence = await page.evaluate(() => ({
    legacy:Object.fromEntries(Object.keys(localStorage).filter(k => !k.startsWith('balldozer:toss-qa:v1:')).map(k => [k,localStorage[k]])),
    calls, muted: !SB.soundOn() && !SB.bgmOn()
  }));
  assert.deepEqual(evidence.legacy,{sb_settings:'{"sound":false}', sb_toss_pending_v1:'[{"orderId":"protected"}]', snakeball_best:'1234567'});
  assert.doesNotMatch(firstCalls.concat(evidence.calls).join(' '), /firebase|appLogin|purchase|pendingOrder|ProductItem|fullScreenAd|loadAd/i);
  assert.ok(evidence.muted);
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log({top,score,shop,muted:evidence.muted,external,errors,freeRetry:true});
} finally { await browser.close(); }
