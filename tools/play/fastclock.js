// 시뮬레이션 전용 시계: 렌더·yield 없이 동기 틱. 난수는 판마다 다시 시드한다.
(() => {
    let a = 1; window.__reseed = (s) => { a = s >>> 0; };
    Math.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    // 기준판 A 는 차선을 sort(() => Math.random() - 0.5) 로 섞는다. Chromium 156 은 이 정렬의 비교 순서를 JIT 시점에 바꿔 같은 시드도 갈린다.
    // 인자 없는 비교 함수(= 무작위 섞기)만 후보의 shuffledLanes() 와 같은 균등 섞기로 바꾼다. 다른 정렬은 그대로다.
    const sort0 = Array.prototype.sort;
    Array.prototype.sort = function (cmp) {
        if (typeof cmp !== 'function' || cmp.length) return sort0.call(this, cmp);
        for (let i = this.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this[i], this[j]] = [this[j], this[i]]; }
        return this;
    };
    let vt = 0; const EP = 1765152000000;
    performance.now = () => 1000 + vt; Date.now = () => EP + vt;
    let q = []; window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; }; window.cancelAnimationFrame = () => {};
    let tm = [], id = 0;
    window.setTimeout = (f, d = 0, ...x) => { tm.push({ id: ++id, at: vt + d, f, x }); return id; };
    window.setInterval = (f, d = 0, ...x) => { tm.push({ id: ++id, at: vt + d, f, x, every: Math.max(1, d) }); return id; };
    window.clearTimeout = window.clearInterval = (i) => { tm = tm.filter((t) => t.id !== i); };
    const h = { get: (_, k) => k === 'then' ? undefined : k === 'currentTime' ? vt / 1000 : k === 'state' ? 'running' : k === Symbol.toPrimitive ? () => 0 : px, set: () => true, apply: () => px, construct: () => px };
    const px = new Proxy(function () {}, h);
    window.AudioContext = window.webkitAudioContext = function () { return px; };
    window.fetch = () => Promise.reject(new Error('blocked'));
    window.__tick = (ms = 1000 / 60) => {
        vt += ms;
        for (const t of tm.filter((t) => t.at <= vt)) { if (!tm.includes(t)) continue; if (t.every) t.at += t.every; else tm = tm.filter((o) => o !== t); if (typeof t.f === 'function') t.f(...t.x); }
        const r = q; q = []; for (const f of r) f(1000 + vt);
    };
})();
