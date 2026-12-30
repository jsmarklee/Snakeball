// H0 init script (r2 design §3). Identical for BASE and CAND. Seed comes from window.__H0_SEED
// (set by a one-line init script added just before this one).
(() => {
    const SEED = (window.__H0_SEED >>> 0) || 1;
    // ---- RNG: mulberry32 ----
    let a = SEED;
    window.__rngCalls = 0;
    Math.random = function () {
        window.__rngCalls++;
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };

    // ---- virtual clock ----
    const T0 = 1000;
    const EPOCH = 1765152000000;
    let vt = 0;
    const perfNow = () => T0 + vt;
    try { Object.defineProperty(performance, 'now', { value: perfNow, configurable: true, writable: true }); } catch (e) { performance.now = perfNow; }
    const RealDate = Date;
    function FakeDate(...args) {
        if (!new.target) return new RealDate(EPOCH + vt).toString();
        return args.length ? new RealDate(...args) : new RealDate(EPOCH + vt);
    }
    FakeDate.prototype = RealDate.prototype;
    FakeDate.now = () => EPOCH + vt;
    FakeDate.parse = RealDate.parse;
    FakeDate.UTC = RealDate.UTC;
    window.Date = FakeDate;

    // rAF queue
    let rafQ = [], rafId = 0;
    window.requestAnimationFrame = (cb) => { const id = ++rafId; rafQ.push({ id, cb }); return id; };
    window.cancelAnimationFrame = (id) => { rafQ = rafQ.filter((r) => r.id !== id); };

    // timer heap ordered by (due, seq)
    let timers = [], seq = 0;
    const live = new Map(); // id -> timer
    const push = (t) => {
        let lo = 0, hi = timers.length;
        while (lo < hi) { const m = (lo + hi) >> 1; const o = timers[m]; if (o.due < t.due || (o.due === t.due && o.seq < t.seq)) lo = m + 1; else hi = m; }
        timers.splice(lo, 0, t);
    };
    const add = (fn, delay, args, repeat) => {
        const id = ++seq;
        const d = Math.max(0, Number(delay) || 0);
        const t = { id, seq: id, due: vt + d, fn, args, repeat: repeat ? d : -1 };
        live.set(id, t); push(t);
        return id;
    };
    const clear = (id) => { const t = live.get(id); if (!t) return; live.delete(id); timers = timers.filter((x) => x !== t); };
    window.setTimeout = (fn, delay, ...args) => add(fn, delay, args, false);
    window.setInterval = (fn, delay, ...args) => add(fn, delay, args, true);
    window.clearTimeout = clear;
    window.clearInterval = clear;

    // ---- stubs ----
    const silent = () => {
        const target = function () {};
        const handler = {
            get(_, k) {
                if (k === 'then') return undefined;
                if (k === 'currentTime') return vt / 1000;
                if (k === Symbol.toPrimitive) return () => 0;
                if (k === 'state') return 'running';
                return proxy;
            },
            set() { return true; },
            apply() { return proxy; },
            construct() { return proxy; },
        };
        const proxy = new Proxy(target, handler);
        return proxy;
    };
    const SilentCtx = function () { return silent(); };
    window.AudioContext = SilentCtx;
    window.webkitAudioContext = SilentCtx;
    try { HTMLMediaElement.prototype.play = function () { return Promise.resolve(); }; } catch (e) {}
    try { Object.defineProperty(navigator, 'vibrate', { value: () => true, configurable: true }); } catch (e) {}
    window.fetch = () => Promise.reject(new TypeError('h0: network blocked'));
    try { XMLHttpRequest.prototype.send = function () { throw new Error('h0: network blocked'); }; } catch (e) {}
    window.WebSocket = function () { throw new Error('h0: network blocked'); };
    try { Object.defineProperty(navigator, 'sendBeacon', { value: () => false, configurable: true }); } catch (e) {}

    // ---- storage ----
    try { localStorage.clear(); localStorage.setItem('sb_hintSeen_v3', '1'); localStorage.setItem('sb_hintSeen_v4', '1'); localStorage.setItem('sb_tutorial_v1', '1'); } catch (e) {}

    // ---- stepper ----
    let tick = 0;
    const yieldOnce = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
    const realNow = Performance.prototype.now.bind(performance);
    window.__h = {
        get vt() { return vt; },
        get tick() { return tick; },
        async step(n, hz, opts) {
            const wantSnap = !opts || opts.snap !== false;
            const snaps = [], walls = [];
            for (let s = 0; s < n; s++) {
                tick++;
                vt = tick * 1000 / hz;
                let ran = 0;
                while (timers.length && timers[0].due <= vt && ran < 1000) {
                    const t = timers.shift();
                    ran++;
                    if (t.repeat >= 0) { t.due += Math.max(1, t.repeat); t.seq = ++seq; push(t); } else live.delete(t.id);
                    try { if (typeof t.fn === 'function') t.fn(...t.args); } catch (e) { reportError(e); }
                }
                if (window.__sbProbe) window.__sbProbe.pre();
                const q = rafQ; rafQ = [];
                const w0 = realNow();
                for (const r of q) { try { r.cb(T0 + vt); } catch (e) { reportError(e); } }
                walls.push(realNow() - w0);
                snaps.push(wantSnap && window.__sbProbe ? JSON.stringify(window.__sbProbe.snap()) : null);
                await yieldOnce();
            }
            return { tick, vt, snaps, walls };
        },
    };
})();
