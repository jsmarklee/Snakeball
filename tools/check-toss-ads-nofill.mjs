#!/usr/bin/env node
// Toss 광고 no-fill 관문 — 광고가 안 채워져도(누적 유입 500명 미만, 2026-12-26~) 게임이 멈추거나
// 죽은 ▶ 버튼을 보이지 않는지 판정한다.
//
//   node tools/check-toss-ads-nofill.mjs      (npm run check:ads)
//
// [A] index.html 의 createTossAdController 블록(@@toss-ad-controller 마커)만 떼어 가짜 SDK·가짜
//     시계로 돌린다: load 오류 / load 침묵(타임아웃) / 미지원 / SDK import 실패 / show 실패 /
//     show 침묵 / 보상 없이 닫기 / 재시도 스로틀 / 문턱 통과 후 자동 복귀.
// [B] DOM 에 묶인 게임 쪽 흐름(부활·더블코인·미션)은 소스 계약으로 본다 — 버튼 노출이 전부
//     canShowRewardedAd 하나를 거치는지, 실패 경로가 멈춤 없이 빠지는지.
// 실제 화면 흐름은 tools/make-toss-ad-harness.mjs 로 만든 하네스를 브라우저에서 돌려 확인한다.

import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };

// ── [A] 컨트롤러 동작 ───────────────────────────────────────────────────
const m = /\/\/ @@toss-ad-controller:begin\n([\s\S]*?)\/\/ @@toss-ad-controller:end/.exec(html);
if (!m) { console.error('check:ads 중단 — @@toss-ad-controller 마커를 못 찾았다(통과 아님)'); process.exit(1); }
const createTossAdController = new Function(m[1] + '\nreturn createTossAdController;')();

function fakeClock() {
  let t = 0, id = 0; const timers = new Map();
  return {
    now: () => t,
    setTimeout: (fn, ms) => { const k = ++id; timers.set(k, { at: t + (ms || 0), fn }); return k; },
    clearTimeout: (k) => { timers.delete(k); },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        await flush();
        let next = null;
        for (const [k, v] of timers) if (v.at <= end && (!next || v.at < next[1].at)) next = [k, v];
        if (!next) break;
        timers.delete(next[0]); t = next[1].at; next[1].fn();
      }
      t = end; await flush();
    },
  };
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

// 가짜 SDK. loadMode: 'error' | 'silent' | 'loaded' | 'loadedSync' | 'errorSync'
//            showMode: 'reward' | 'noReward' | 'failed' | 'silent' | 'onError' | 'lateReward'
function fakeSdk(clock, cfg) {
  const calls = { load: 0, show: 0, loadCleanup: 0, showCleanup: 0 };
  function loadFullScreenAd({ onEvent, onError }) {
    calls.load++;
    const mode = typeof cfg.loadMode === 'function' ? cfg.loadMode(calls.load) : cfg.loadMode;
    if (mode === '1005') { onError({ code: 1005 }); onEvent({ type: 'loaded' }); }
    else if (mode === 'loadedSync') onEvent({ type: 'loaded' });
    else if (mode === 'errorSync') onError(new Error('no fill'));
    else if (mode === 'loaded') clock.setTimeout(() => onEvent({ type: 'loaded' }), 300);
    else if (mode === 'error') clock.setTimeout(() => onError({ code: 3, message: 'No fill' }), 300);
    return () => { calls.loadCleanup++; };
  }
  loadFullScreenAd.isSupported = () => cfg.supported !== false;
  function showFullScreenAd({ onEvent, onError }) {
    calls.show++;
    const e = (type, ms) => clock.setTimeout(() => onEvent({ type }), ms);
    switch (cfg.showMode) {
      case 'reward': e('requested', 50); e('show', 100); e('impression', 150); e('userEarnedReward', 5000); e('dismissed', 5100); break;
      case 'lateReward': e('show', 100); e('dismissed', 5000); e('userEarnedReward', 5500); break;
      case 'noReward': e('show', 100); e('dismissed', 3000); break;
      case 'failed': e('failedToShow', 200); break;
      case 'onError': clock.setTimeout(() => onError(new Error('x')), 200); break;
      case 'orphan': e('show', 100); e('impression', 80000); e('userEarnedReward', 122000); break;
      case 'earnedOnly': e('userEarnedReward', 100); break;
      case 'duplicate': for (const type of ['userEarnedReward','userEarnedReward','dismissed','dismissed']) onEvent({ type }); break;
      case 'silent': break;
    }
    return () => { calls.showCleanup++; };
  }
  showFullScreenAd.isSupported = () => cfg.showSupported !== false;
  return { calls, sdk: { loadFullScreenAd, showFullScreenAd } };
}

function make(cfg) {
  const clock = fakeClock();
  const f = fakeSdk(clock, cfg);
  const changes = []; let fills = 0;
  const ctrl = createTossAdController({
    adGroupId: cfg.adGroupId === undefined ? 'ait-ad-test-rewarded-id' : cfg.adGroupId,
    sdk: cfg.sdk || (cfg.sdkReject ? () => Promise.reject(new Error('import failed')) : async () => f.sdk),
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    onChange: (v) => changes.push(v), onFill: () => { fills++; },
  });
  return { clock, ctrl, sdk: f.sdk, calls: f.calls, changes, fills: () => fills };
}

let count = 0;
async function scenario(name, fn) {
  count++;
  try { await fn(); } catch (e) { fails.push(`[A] ${name}: 예외 ${e && e.message}`); }
}

await scenario('load onError (no-fill)', async () => {
  const s = make({ loadMode: 'error' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  ok(s.ctrl.getState() === 'unavailable', 'no-fill: load onError 뒤 unavailable 이어야 한다');
  ok(!s.ctrl.isReady(), 'no-fill: isReady=false (▶ 버튼 숨김)');
  ok(s.calls.loadCleanup === 1, 'no-fill: load 콜백을 해제해야 한다');
  const t0 = s.clock.now();
  const r = await s.ctrl.show();
  ok(r.rewarded === false && r.reason === 'not_ready', 'no-fill: show 는 즉시 not_ready');
  ok(s.clock.now() === t0 && s.calls.show === 0, 'no-fill: show 가 SDK 를 부르거나 기다리면 안 된다');
  ok(s.fills() === 0, 'no-fill: onFill 이 불리면 안 된다(미션 게이트 오염)');
});

await scenario('load errorSync', async () => {
  const s = make({ loadMode: 'errorSync' });
  await s.ctrl.prepare(true);
  ok(s.ctrl.getState() === 'unavailable', '동기 onError: unavailable');
  ok(s.calls.loadCleanup === 1, '동기 onError: cleanup 이 늦게라도 불려야 한다');
});

await scenario('load silent → timeout', async () => {
  const s = make({ loadMode: 'silent' });
  let resolved = false; s.ctrl.prepare(true).then(() => { resolved = true; });
  await s.clock.advance(14000);
  ok(!resolved && s.ctrl.getState() === 'loading', '침묵: 15초 전엔 loading');
  await s.clock.advance(1500);
  ok(resolved && s.ctrl.getState() === 'unavailable', '침묵: 15초 뒤 unavailable 로 끝나야 한다(멈춤 금지)');
});

await scenario('isSupported false', async () => {
  const s = make({ loadMode: 'loaded', supported: false });
  await s.ctrl.prepare(true);
  ok(s.ctrl.getState() === 'unavailable' && s.calls.load === 0, '미지원: load 를 부르지 않고 unavailable');
});

await scenario('SDK import 실패', async () => {
  const s = make({ sdkReject: true });
  await s.ctrl.prepare(true);
  ok(s.ctrl.getState() === 'unavailable', 'import 실패: unavailable');
});

await scenario('adGroupId 없음', async () => {
  const s = make({ loadMode: 'loaded', adGroupId: '' });
  await s.ctrl.prepare(true);
  ok(s.ctrl.getState() === 'unavailable' && s.calls.load === 0, 'adGroupId 없음: unavailable');
});

await scenario('loaded → 보상 → 다음 광고 재로드', async () => {
  const s = make({ loadMode: 'loaded', showMode: 'reward' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  ok(s.ctrl.isReady() && s.fills() === 1, 'loaded: ready + onFill 1회');
  ok(s.changes.join() === 'true', 'loaded: onChange(true) 1회');
  const p = s.ctrl.show(); await s.clock.advance(1);
  ok(s.ctrl.getState() === 'showing' && !s.ctrl.isReady(), 'show 중: ready 아님(중복 탭 방지)');
  await s.clock.advance(6000); const r = await p;
  ok(r.rewarded === true && r.reason === 'rewarded', '보상: rewarded=true');
  ok(s.calls.showCleanup === 1, '보상: show 콜백 해제');
  await s.clock.advance(1000);
  ok(s.calls.load === 2 && s.ctrl.isReady(), 'load → show → load: 다음 광고를 미리 로드해야 한다');
});

await scenario('dismissed 뒤 늦은 보상', async () => {
  const s = make({ loadMode: 'loaded', showMode: 'lateReward' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  const p = s.ctrl.show(); await s.clock.advance(7000); const r = await p;
  ok(r.rewarded === true, '늦은 보상(1.5초 유예 안): rewarded=true');
});

await scenario('보상 없이 닫기', async () => {
  const s = make({ loadMode: 'loaded', showMode: 'noReward' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  const p = s.ctrl.show(); await s.clock.advance(6000); const r = await p;
  ok(r.rewarded === false && r.reason === 'dismissed', '닫기: dismissed(안내 토스트 없음)');
});

for (const mode of ['failed', 'onError']) {
  await scenario(`show ${mode}`, async () => {
    const s = make({ loadMode: (n) => (n === 1 ? 'loaded' : 'error'), showMode: mode });
    s.ctrl.prepare(true); await s.clock.advance(1000);
    const p = s.ctrl.show(); await s.clock.advance(1000); const r = await p;
    ok(r.rewarded === false && r.reason === 'failed', `show ${mode}: failed 로 즉시 끝`);
    await s.clock.advance(1000);
    ok(s.ctrl.getState() === 'unavailable', `show ${mode} 후 재로드가 no-fill 이면 unavailable(버튼 숨김)`);
  });
}

await scenario('show 침묵 → no_show', async () => {
  const s = make({ loadMode: 'loaded', showMode: 'silent' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  const p = s.ctrl.show(); await s.clock.advance(10500); const r = await p;
  ok(r.rewarded === false && r.reason === 'no_show', 'show 침묵: 10초 뒤 no_show 로 끝(멈춤 금지)');
});

await scenario('재시도 스로틀 + 문턱 통과 후 자동 복귀', async () => {
  let fill = false;
  const s = make({ loadMode: () => (fill ? 'loaded' : 'error'), showMode: 'reward' });
  s.ctrl.prepare(true); await s.clock.advance(1000);
  ok(s.calls.load === 1 && s.ctrl.getState() === 'unavailable', '스로틀: 첫 실패');
  s.ctrl.prepare(false); await s.clock.advance(1000);
  ok(s.calls.load === 1, '스로틀: 30초 안 재시도는 load 를 부르지 않는다');
  fill = true; await s.clock.advance(30000);
  s.ctrl.prepare(false); await s.clock.advance(1000);
  ok(s.calls.load === 2 && s.ctrl.isReady(), '문턱 통과: 다음 prepare 에서 ready 로 복귀(광고 연동 유지)');
  ok(s.changes.join() === 'true', '문턱 통과: onChange(true) → 화면이 ▶ 버튼을 되살린다');
});

for (const cfg of [{ loadMode: '1005' }, { loadMode: 'loadedSync', showSupported: false }]) {
  await scenario('1005 / show unsupported', async () => {
    const s = make(cfg);
    await s.ctrl.prepare(true);
    ok(!s.ctrl.isReady() && s.fills() === 0 && s.calls.load === (cfg.showSupported === false ? 0 : 1),
       '1005 / 미지원: 버튼과 fill 기록 없음');
  });
}
for (const duringShow of [false, true]) {
  await scenario('SDK import timeout', async () => {
    let resume, calls = 0, result;
    const s = make({ loadMode: 'loadedSync', sdk: () => ++calls === (duringShow ? 2 : 1)
      ? new Promise(resolve => { resume = resolve; }) : s.sdk });
    if (duringShow) await s.ctrl.prepare(true);
    (duringShow ? s.ctrl.show() : s.ctrl.prepare(true)).then(x => { result = x; });
    await s.clock.advance(duringShow ? 10000 : 15000);
    ok(duringShow ? result?.reason === 'no_show' : result === 'unavailable', 'SDK import 시간도 제한에 포함');
    resume(s.sdk); await flush();
    ok(s.calls.show === 0 && s.calls.load === (duringShow ? 2 : 0), '늦은 import는 SDK 호출 금지');
  });
}
for (const mode of ['orphan', 'earnedOnly', 'duplicate']) {
  await scenario(mode, async () => {
    const s = make({ loadMode: 'loadedSync', showMode: mode });
    await s.ctrl.prepare(true);
    let result;
    s.ctrl.show().then(r => { result = r; });
    ok((await s.ctrl.show()).reason === 'not_ready', '동시 show 차단');
    await s.clock.advance(120100);
    ok(result?.rewarded === (mode !== 'orphan') && s.calls.showCleanup === 1, mode + ': 보상 이벤트만 인정, 정리 1회');
    await s.clock.advance(3000);
    ok(s.calls.load === 2 && s.ctrl.isReady() && s.calls.showCleanup === 1, mode + ': 늦은 콜백 격리');
  });
}

// ── [B] 게임 흐름 소스 계약 ─────────────────────────────────────────────
const fnBody = (name) => {
  const r = new RegExp(`(?:async )?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`).exec(html);
  if (!r) fails.push(`[B] ${name} 를 못 찾았다(파서 실패 — 통과 아님)`);
  return r ? r[0] : '';
};
const gate = fnBody('canShowRewardedAd');
ok(/platform === 'toss'\) return !!tossAds && tossAds\.isReady\(\)/.test(gate), '[B] canShowRewardedAd(toss) 는 미리 로드된 광고가 있을 때만 true');
const showAd = fnBody('showRewardedAd');
ok(/if \(!tossAds\) return Promise\.resolve\(false\)/.test(showAd), '[B] showRewardedAd(toss): 컨트롤러 없으면 즉시 false');
ok(!/loadFullScreenAd\(/.test(html.replace(m[0], '')), '[B] 컨트롤러 밖에서 loadFullScreenAd 를 직접 부르면 안 된다(탭 시 로드 → 멈춤 위험)');
ok(/r\.reason !== 'dismissed'\) toast\(L\('No ad available right now/.test(showAd), '[B] 광고 못 띄움: 차분한 안내 1줄, 사용자가 닫은 경우는 조용히');
ok(/import\('@apps-in-toss\/web-framework'\)/.test(html) &&
   /if \(platform === 'toss' && ADS_ENABLED && TOSS_AD_GROUP_ID\) \{\s*\n\s*tossAds = createTossAdController/.test(html),
   '[B] SDK import 는 toss 분기 안에서만');

const reviveOpt = fnBody('reviveOptions');
ok(/adOk = !!\(window\.SB && SB\.canShowRewardedAd\(\)\)/.test(reviveOpt), '[B] 부활: 광고 경로 가용성은 canShowRewardedAd');
ok(/any: adOk \|\| gemOk \|\| gemUpsell/.test(reviveOpt), '[B] 부활: 광고가 없으면 젬 경로만으로 판정(없으면 화면 생략)');
const reviveScr = fnBody('showReviveScreen');
ok(/if \(!opt\.any\) \{ declineRevive\(\); return; \}/.test(reviveScr), '[B] 부활: 가용 경로가 없으면 결과로 직행(멈춤 금지)');
ok(/adBtn\.style\.display = \(window\.SB && SB\.canShowRewardedAd\(\)\) \? '' : 'none'/.test(reviveScr), '[B] 부활: ▶ 버튼은 광고 로드됐을 때만 노출');
const reviveVia = fnBody('reviveVia');
ok(/if \(!rewarded\) \{ showReviveScreen\(\); return; \}/.test(reviveVia), '[B] 부활: 광고 실패 → 부활 화면 재판정(광고 없으면 젬/결과로)');
ok(/rewardFromAd\(adToken, 'revive'\)/.test(reviveVia) && reviveVia.indexOf('if (!rewarded)') < reviveVia.indexOf("rewardFromAd(adToken, 'revive')"),
   '[B] 부활: 광고 보상 없이는 서버 지급 호출 금지');

const fin = fnBody('finalizeGameOver');
ok(fin.includes('dbl.style.display = canOfferDouble()') && fin.includes('}, epoch, queueOnly);') &&
   html.includes('window.__reconcileRunCoins?.(res.data.earned, resultEpoch)'), '[B] 현재 결과의 서버 지급 확인 연결');
ok(/window\.__onRewardedAdAvailability = \(\) => \{/.test(html), '[B] 광고 로드 완료/실패 시 열린 화면의 ▶ 버튼 재판정 훅');
ok(/SB\.prepareRewardedAd && SB\.prepareRewardedAd\(\)/.test(fnBody('startGame')), '[B] 판 시작 때 no-fill 재시도');

ok(/MISSION_POOL\.filter\(m => !m\.needsAds \|\| rewardedAdsLikelyAvailable\(\)\)/.test(html), '[B] 미션: 광고 의존 미션은 최근 실제 fill 이 있을 때만');
const likely = fnBody('rewardedAdsLikelyAvailable');
ok(/AD_LAST_FILL_KEY/.test(likely) && /AD_FILL_FRESH_MS/.test(likely), '[B] 미션 게이트: Toss 는 최근 fill 기록 기반');

// [C] Run actual handlers with a tiny DOM and controllable SDK/server responses.
const between = (a,b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));
function game(overrides = {}) {
  const els = {}, events = [];
  const document = { getElementById: id => els[id] ??= { style: {}, disabled: false, classList: { contains: () => false } } };
  const SB = { platform:'toss', state:{gems:5}, hasRunSession:()=>true, reviveGemCost:()=>5, canShowRewardedAd: () => true, newAdToken: () => 'token',
    showRewardedAd: async () => true, toast: m => events.push(m), vibrate: () => {}, ...overrides };
  return new Function('document','SB','events','els', `
    const window = { SB };
    const L = en => en;
    let revivesUsed = 0, gemSpendFailed = false;
    ${reviveOpt}
    let gameState = 'result', lastRunBaseCoins = 10, reviveShopWatch;
    let reviveEpoch = 0, reviveBusy = false, gemSent = false;
    function doRevive() { events.push('revived'); gameState = 'playing'; }
    let commits = 0; function finalizeGameOver() { commits++; gameState = 'result'; }
    function showReviveScreen() { events.push('retry'); }
    ${between('let resultEpoch =', 'function showRunResult(')}
    ${fnBody('doubleCoins')}
    ${reviveVia}
    ${fnBody('declineRevive')}
    ${fnBody('leaveResult')}
    ${between('window.__onRewardedAdAvailability = () =>', '// Button handlers')}
    return { events, els, leave: () => leaveResult(() => { gameState = "playing"; }), commits: () => commits, reviveOptions, doubleCoins, reviveVia, declineRevive, canOfferDouble,
      ack: window.__reconcileRunCoins, refresh: window.__onRewardedAdAvailability,
      nextResult() { resultEpoch++; baseConfirmed = doubleBusy = coinsDoubled = false; },
      revive() { gameState = 'revive'; reviveEpoch++; reviveBusy = gemSent = false; },
      state: () => gameState };
  `)(document, SB, events, els);
}
for (const grant of [{ granted: 0, alreadyGranted: true }, { granted: 0 }, { granted: 7 }]) {
  await scenario('double acknowledgement', async () => {
    let n = 0;
    const g = game({ rewardFromAd: async () => { n++; return { ok:true, ...grant }; } });
    g.refresh(); g.ack(11, -1);
    ok(!g.canOfferDouble() && g.els['double-coins'].style.display === 'none', '과거 응답 거부');
    g.ack(10, 0);
    ok(g.canOfferDouble(), '같은 금액도 현재 지급 확인 인정');
    await Promise.all([g.doubleCoins(),g.doubleCoins()]);
    ok(n === 1 && !g.canOfferDouble() && g.els['result-coins-amount'].textContent === 10 + grant.granted,
      '실제 지급액만 1회 반영');
  });
}
for (const step of ['showRewardedAd','rewardFromAd']) {
  await scenario('replay during ' + step, async () => {
    let resume;
    const g = game({ [step]: () => new Promise(r => { resume = r; }) });
    g.ack(10,0);
    const p = g.doubleCoins(); await flush();
    g.nextResult(); g.ack(20,1);
    resume(step === 'showRewardedAd' ? true : { ok:true, granted:10 }); await p;
    ok(g.events.length === 0 && g.els['result-coins-amount'].textContent === 20 && g.canOfferDouble(), '다음 결과 보호');
  });
}
await scenario('single result without a timed transition', async () => {
  const preview = fnBody('showReviveScreen');
  ok(preview.includes('showRunResult(') && fin.includes('showRunResult(') &&
     !/setInterval|setTimeout|finalizeGameOver/.test(preview) && !html.includes('id="revive-screen"'),
     '부활과 정산에 단일 결과창 사용, 자동 전환 없음');
  const g = game();
  g.revive(); g.leave(); g.leave();
  ok(g.state() === 'playing' && g.commits() === 1, '연속 재시작은 한 번만 정산');
});
await scenario('decline during ad', async () => {
  let resume, charges = 0;
  const g = game({ showRewardedAd: () => new Promise(r => { resume = r; }), spendCurrency: async () => { charges++; } });
  g.revive();
  const p = g.reviveVia('ad'); await g.reviveVia('gem'); g.declineRevive();
  ok(g.state() === 'result', '광고 중 무료 포기');
  g.revive(); resume(true); await p;
  ok(!charges && !g.events.length, '중복 젬 차감과 다른 판 부활 차단');
});
await scenario('gem session and uncertain debit', async () => {
  for (const gems of [1,5]) {
    const offline = game({state:{gems}, hasRunSession:()=>false, gemsPurchasable:()=>true, canShowRewardedAd:()=>false});
    ok(!offline.reviveOptions().any, '세션 없으면 젬 제안과 상점 유도 생략');
  }
  const g = game({canShowRewardedAd:()=>false, spendCurrency: async (_, start) => {
    ok(start(), '젬 소비 시작');
    throw new Error('response lost');
  }});
  g.revive();
  await g.reviveVia('gem');
  ok(!g.reviveOptions().any && g.events.includes('retry'), '불명확한 차감 뒤 재청구 제안 차단');
});
for (const sent of [true,false]) {
  await scenario('gem cancellation', async () => {
    let begin, resume;
    const g = game({ spendCurrency: (_, start) => new Promise(r => { begin = start; resume = r; }) });
    g.revive(); const p = g.reviveVia('gem');
    if (sent) ok(begin(), '젬 소비 시작');
    g.declineRevive();
    if (!sent) ok(!begin(), '취소 후 젬 소비 차단');
    resume({ ok:sent }); await p;
    ok(g.state() === (sent ? 'playing' : 'result'), '결제 전만 취소 가능');
  });
}

if (fails.length) {
  console.error(`check:ads 실패 ${fails.length}건`);
  for (const f of fails) console.error('  ✗ ' + f);
  process.exit(1);
}
console.log(`check:ads 통과 — Toss 광고 시나리오 ${count}개 + 게임 흐름 계약`);
