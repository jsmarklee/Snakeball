// 게임 모듈 스코프에서 평가된다(window.__T). 봇 한 판이 내는 합성음을 게임 시각으로 기록하고(실제 재생 없음) 밀도를 잰다. 규칙과 난수는 건드리지 않는다.
// tones = [시각, 파형, 시작Hz, 끝Hz, 길이, 음량, 배경음악], breaks = [시각, 부순 칸의 화면 색, 낸 공, 피버/메가 중], fevers = [시작, 끝](메가 포함)
window.__recordTones = (pol, seed, maxT) => {
    const tones = [], breaks = [], fevers = [], ctx0 = audioCtx, on0 = soundEnabled;
    const param = () => ({ e: [], setValueAtTime(v, t) { this.e.push([t, v]); return this; }, exponentialRampToValueAtTime(v, t) { this.e.push([t, v]); return this; }, linearRampToValueAtTime(v, t) { this.e.push([t, v]); return this; }, cancelScheduledValues() { return this; }, setTargetAtTime(v, t) { this.e.push([t, v]); return this; }, set value(v) { this.e.push([gameTimer, v]); }, get value() { return this.e.length ? this.e[this.e.length - 1][1] : 0; } });
    soundEnabled = true; bgmGain = null;
    audioCtx = { state: 'running', resume() { return Promise.resolve(); }, suspend() { return Promise.resolve(); }, destination: {}, get currentTime() { return gameTimer; },
        createGain: () => ({ gain: param(), connect(d) { this.to = d; } }),
        createOscillator: () => ({ type: 'sine', frequency: param(), connect(d) { this.to = d; }, start(t) { this.t0 = t ?? gameTimer; }, stop(t) {
            const f = this.frequency.e, v = this.to.gain ? this.to.gain.e : [[0, 0]];
            tones.push([+this.t0.toFixed(3), this.type, Math.round(f[0][1]), Math.round(f[f.length - 1][1]), +(t - this.t0).toFixed(3), +Math.max(...v.map((x) => x[1])).toFixed(3), this.to.to === bgmGain]); } }) };
    try {
        const bot = window.__botGen(pol, seed, {}); bot.next();
        let done = false, was = false;
        while (!done && gameTimer < maxT) {
            const on = cubes.filter((c) => c.active).map((c) => [c, c.mesh.material.color.getHexString()]);
            const n = cubesBrokenThisRun, before = ballCount, mega = megaBallTimer > 0, t = gameTimer;
            window.__tick();
            if (cubesBrokenThisRun > n) for (const [c, hex] of on) if (!c.active && Math.abs(c.mesh.position.z - playerWorldZ) < 2.5) { breaks.push([+gameTimer.toFixed(3), hex, mega ? 0 : before - ballCount, mega]); break; }
            const now = megaBallTimer > 0;
            if (now && !was) fevers.push([+t.toFixed(3), Infinity]); else if (!now && was) fevers[fevers.length - 1][1] = +gameTimer.toFixed(3);
            was = now; done = bot.next().done;
        }
    } finally { bgmStop(); audioCtx = ctx0; soundEnabled = on0; bgmGain = null; }
    return { tones, breaks, fevers, end: +gameTimer.toFixed(3) };
};
// 효과음만 센다(배경음악은 늘 깔린 낮은 층이다). 1초 창 [t, t+1) 은 음이 시작할 때마다 연다.
// 창이 발동 뒤 1초나 종료 전후 1초에 걸치면 edge, 아니면 계속. 죽는 순간의 소리는 뺀다. gain = 어느 음이 시작하는 순간 울리고 있는 음들의 시작 음량 합.
window.__toneDensity = ({ tones, fevers, end }) => {
    const sfx = tones.filter((t) => !t[6] && t[0] < end - 0.02).sort((a, b) => a[0] - b[0]), R = { calm: 0, fever: 0, edge: 0, gain: 0, at: {} };
    const put = (k, v, t) => { if (v > R[k]) { R[k] = v; R.at[k] = t; } };
    for (const [t] of sfx) {
        const n = sfx.filter((o) => o[0] >= t && o[0] < t + 1).length;
        const edge = fevers.some(([a, b]) => (t < a + 1 && t + 1 > a) || (t < b + 1 && t + 1 > b - 1));
        put(edge ? 'edge' : fevers.some(([a, b]) => t >= a && t < b) ? 'fever' : 'calm', n, t);
        put('gain', +sfx.filter((o) => o[0] <= t && t < o[0] + o[4]).reduce((s, o) => s + o[5], 0).toFixed(3), t);
    }
    return R;
};
