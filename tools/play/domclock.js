// fastclock.js 뒤에 붙인다. 제품이 틱 안에서 읽는 CSS 상태와 틱 뒤 캡처가 같은 시각을 보도록 한다.
(() => {
    const seen = new WeakMap(), tick0 = window.__tick;
    const register = (an, now) => {
        an.pause(); an.currentTime = 0; seen.set(an, now);
    };
    window.__tick = (ms = 1000 / 60) => {
        const now = performance.now();
        for (const an of document.getAnimations()) {
            if (an.playState === 'finished') continue;
            if (!seen.has(an)) register(an, now);
            const t = now + ms - seen.get(an), end = an.effect.getComputedTiming().endTime;
            if (t >= end) an.finish(); else an.currentTime = t;
        }
        tick0(ms);
        for (const an of document.getAnimations()) {
            if (!seen.has(an) && an.playState !== 'finished') register(an, now + ms);
        }
    };
})();
