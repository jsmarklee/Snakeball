#!/usr/bin/env node
// Toss 광고 화면 흐름 하네스 생성기 — 실제 index.html 을 복사해 Toss 플랫폼 + 가짜 광고 SDK 로 띄운다.
//
//   node tools/make-toss-ad-harness.mjs <outDir>
//   (cd <outDir> && python3 -m http.server 8811) → http://localhost:8811/?ad=nofill
//
// ?ad= 모드: 1005(노출 제한) | nofill(load onError) | silent(load 무응답 → 15초 타임아웃) | unsupported |
//            fill(보상까지) | failshow(로드 OK, show 실패) | fill-after-1(첫 로드 no-fill, 재시도부터 fill)
// 하네스 전용 변경(원본은 안 건드림): ADS_ENABLED=true, TOSS_AD_GROUP_ID='ait-ad-test-rewarded-id',
// window.ReactNativeWebView 스텁, import map 으로 '@apps-in-toss/web-framework' → 가짜 모듈,
// 게임 모듈에 window.__t(테스트 훅: triggerDeath/state) 노출. 배포물에는 들어가지 않는다.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) { console.error('usage: node tools/make-toss-ad-harness.mjs <outDir>'); process.exit(1); }
mkdirSync(out, { recursive: true });

let html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// 가짜 광고로 운영 세션·잔액을 건드리지 않도록 Firebase를 로드하지 않는다.
html = html.replace(/<script src="https:\/\/www\.gstatic\.com[^>]*><\/script>/g, '');
const sub = (a, b) => {
  if (!html.includes(a)) { console.error('harness: 치환 대상 없음 — ' + a.slice(0, 60)); process.exit(1); }
  html = html.replace(a, b);
};
sub('const ADS_ENABLED = false;', 'const ADS_ENABLED = true; /* harness */');
sub("const TOSS_AD_GROUP_ID = '';", "const TOSS_AD_GROUP_ID = 'ait-ad-test-rewarded-id'; /* harness */");
sub('<head>', `<head>
<script>localStorage.setItem('sb_tutorial_v1', '1'); window.ReactNativeWebView = { postMessage() {} }; window.__adLog = [];</script>
<script type="importmap">{ "imports": { "@apps-in-toss/web-framework": "./toss-sdk-mock.js" } }</script>`);
sub("// Button handlers\ndocument.getElementById('tap-to-play')",
  `SB.hasRunSession = () => true;
SB.submitScore = (score, picked, stats, epoch) => window.__reconcileRunCoins(lastRunBaseCoins, epoch);
SB.rewardFromAd = async (token, context) => {
  window.__adLog.push('reward:' + context);
  return { ok: true, granted: context === 'double_coins' ? lastRunBaseCoins : 0 };
};
window.__t = { triggerDeath: () => { score = 300; triggerDeath(); }, state: () => gameState, coins: () => lastRunBaseCoins, setCoins: (n) => { lastRunBaseCoins = n; } };\n// Button handlers\ndocument.getElementById('tap-to-play')`);
writeFileSync(join(out, 'index.html'), html);

writeFileSync(join(out, 'toss-sdk-mock.js'), `// 가짜 Apps in Toss 광고 SDK (하네스 전용)
const mode = new URLSearchParams(location.search).get('ad') || 'nofill';
const log = (m) => { window.__adLog.push(m); console.log('[mock-ad]', m); };
let loads = 0;
export function loadFullScreenAd({ onEvent, onError }) {
  loads++; log('load#' + loads);
  const fill = mode === 'fill' || mode === 'failshow' || (mode === 'fill-after-1' && loads > 1);
  if (mode === 'silent') return () => log('load-cleanup');
  setTimeout(() => fill ? onEvent({ type: 'loaded' }) : onError({ code: mode === '1005' ? 1005 : 3, message: 'No fill' }), 300);
  return () => log('load-cleanup');
}
loadFullScreenAd.isSupported = () => mode !== 'unsupported';
export function showFullScreenAd({ onEvent }) {
  log('show');
  if (mode === 'failshow') { setTimeout(() => onEvent({ type: 'failedToShow' }), 200); return () => log('show-cleanup'); }
  setTimeout(() => onEvent({ type: 'show' }), 100);
  setTimeout(() => onEvent({ type: 'userEarnedReward', data: { unitType: 'x', unitAmount: 1 } }), 600);
  setTimeout(() => onEvent({ type: 'dismissed' }), 700);
  return () => log('show-cleanup');
}
showFullScreenAd.isSupported = () => true;
export function generateHapticFeedback() { return Promise.resolve(); }
export const IAP = { getPendingOrders: async () => ({ orders: [] }) };

// --- 하네스 흐름 러너 (브라우저 콘솔: await __run({...}); await __result({...})) ---
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const vis = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null; };
window.__run = async (opts = {}) => {
  const out = { platform: SB.platform };
  await sleep(opts.wait || 1200);
  out.readyAtBoot = SB.canShowRewardedAd();
  SB.state.gems = opts.gems || 0;
  document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open'));
  document.getElementById('tap-to-play').click();
  await sleep(300);
  out.afterStart = window.__t.state();
  // 실제 결과 계산은 사망 시점 점수를 사용한다.
  window.__t.triggerDeath();
  await sleep(150);
  out.afterDeath = window.__t.state();
  out.reviveScreen = window.__t.state() === 'revive' && vis('result-screen'); out.reviveAdBtn = vis('revive-ad'); out.reviveGemBtn = vis('revive-gem');
  if (opts.tapReviveAd && out.reviveAdBtn) {
    document.getElementById('revive-ad').click();
    await sleep(opts.adWait || 2500);
    out.afterReviveAd = window.__t.state(); out.reviveAdBtnAfter = vis('revive-ad');
    if (out.afterReviveAd === 'revive') { await sleep(5600); out.afterIdle = window.__t.state(); }
  }
  return out;
};
window.__result = async (opts = {}) => {
  if (opts.die) { window.__t.triggerDeath(); }
  for (let i = 0; i < 100 && window.__t.state() !== 'result'; i++) await sleep(100);
  await sleep(900);
  const o = { state: window.__t.state(), resultVisible: vis('result-screen'), doubleBtn: vis('double-coins'), canShow: SB.canShowRewardedAd() };
  if (opts.tapDouble && o.doubleBtn) {
    document.getElementById('double-coins').click();
    await sleep(opts.adWait || 2500);
    o.doubleBtnAfter = vis('double-coins'); o.doubleDisabledAfter = document.getElementById('double-coins').disabled;
  }
  o.adLog = window.__adLog.slice();
  return o;
};
`);
console.log('harness → ' + out);
