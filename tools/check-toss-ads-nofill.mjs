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
    if (mode === 'loadedSync') onEvent({ type: 'loaded' });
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
      case 'silent': break;
    }
    return () => { calls.showCleanup++; };
  }
  return { calls, sdk: { loadFullScreenAd, showFullScreenAd } };
}

function make(cfg) {
  const clock = fakeClock();
  const f = fakeSdk(clock, cfg);
  const changes = []; let fills = 0;
  const ctrl = createTossAdController({
    adGroupId: cfg.adGroupId === undefined ? 'ait-ad-test-rewarded-id' : cfg.adGroupId,
    sdk: cfg.sdkReject ? () => Promise.reject(new Error('import failed')) : async () => f.sdk,
    now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    onChange: (v) => changes.push(v), onFill: () => { fills++; },
  });
  return { clock, ctrl, calls: f.calls, changes, fills: () => fills };
}

async function scenario(name, fn) {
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
ok(/r\.reason !== 'dismissed'\) toast\('No ad available right now/.test(showAd), '[B] 광고 못 띄움: 차분한 안내 1줄, 사용자가 닫은 경우는 조용히');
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
ok(/dbl\.style\.display = \(lastRunBaseCoins > 0 && window\.SB && SB\.canShowRewardedAd\(\)\) \? '' : 'none'/.test(fin), '[B] 더블코인: 광고 로드됐을 때만 노출');
const dbl = fnBody('doubleCoins');
ok(/if \(!rewarded\) \{[\s\S]*?dbl\.disabled = false;[\s\S]*?dbl\.style\.display = \(window\.SB && SB\.canShowRewardedAd\(\)\) \? '' : 'none';[\s\S]*?return;/.test(dbl),
   '[B] 더블코인: 광고 실패 → 버튼 재활성 + 가용성 재판정(숨김)');
ok(dbl.indexOf('if (!rewarded)') < dbl.indexOf("rewardFromAd(adToken, 'double_coins')"), '[B] 더블코인: 광고 보상 없이 무료 지급 금지');
ok(/window\.__onRewardedAdAvailability = \(\) => \{/.test(html), '[B] 광고 로드 완료/실패 시 열린 화면의 ▶ 버튼 재판정 훅');
ok(/SB\.prepareRewardedAd && SB\.prepareRewardedAd\(\)/.test(fnBody('startGame')), '[B] 판 시작 때 no-fill 재시도');

ok(/MISSION_POOL\.filter\(m => !m\.needsAds \|\| rewardedAdsLikelyAvailable\(\)\)/.test(html), '[B] 미션: 광고 의존 미션은 최근 실제 fill 이 있을 때만');
const likely = fnBody('rewardedAdsLikelyAvailable');
ok(/AD_LAST_FILL_KEY/.test(likely) && /AD_FILL_FRESH_MS/.test(likely), '[B] 미션 게이트: Toss 는 최근 fill 기록 기반');

if (fails.length) {
  console.error(`check:ads 실패 ${fails.length}건`);
  for (const f of fails) console.error('  ✗ ' + f);
  process.exit(1);
}
console.log('check:ads 통과 — Toss 광고 no-fill 시나리오 13개 + 게임 흐름 계약');
