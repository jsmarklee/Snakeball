// fastclock.js 뒤에 붙인다. CSS 전환·애니메이션을 가상 시계에 맞춘다 — 두면 화면의 글과 배너가 실제 시간으로 움직여, 게임 시각과 어긋난 채 찍힌다.
(() => {
    const seen = new WeakMap(), tick0 = window.__tick;   // 애니메이션 → 처음 본 가상 시각
    window.__tick = (...a) => {
        tick0(...a);
        const now = performance.now();
        for (const an of document.getAnimations()) {
            if (an.playState === 'finished') continue;
            if (!seen.has(an)) { an.pause(); an.currentTime = 0; seen.set(an, now); }
            const t = now - seen.get(an), end = an.effect.getComputedTiming().endTime;
            if (t >= end) an.finish(); else an.currentTime = t;
        }
    };
})();
