// 제품의 measureText와 독립적으로 캔버스의 실제 알파 경계를 매 틱 화면에 투영한다.
(() => {
    const S = window.__S, v = new THREE.Vector3(), el = document.getElementById('stage-banner');
    let frames = 0, clipped = 0, minGap = Infinity, stale = 0, overlaps = 0, last, ink;
    function frame() {
        S.tick();
        if (gameState !== 'playing') throw Error('early end ' + gameTimer);
        frames++;
        if (_lastSpriteBallCount !== shownBalls()) stale++;
        if (last !== ballCountTexture.version) {
            last = ballCountTexture.version;
            const { width: w, height: h } = ballCountCanvas;
            const data = ballCountCtx.getImageData(0, 0, w, h).data;
            let l = w, r = 0, t = h, b = 0;
            for (let i = 0; i < w * h; i++) if (data[i * 4 + 3]) {
                const x = i % w, y = Math.floor(i / w);
                l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1);
            }
            if (l >= r) throw Error('no ink');
            ink = [l / w - 0.5, 0.5 - r / w, t / h - 0.5, 0.5 - b / h];
        }
        camera.updateMatrixWorld();
        ballCountSprite.getWorldPosition(v).applyMatrix4(camera.matrixWorldInverse);
        const k = -innerHeight * camera.projectionMatrix.elements[5] / (2 * v.z);
        const x = innerWidth / 2 + k * v.x, y = innerHeight / 2 - k * v.y;
        const w = k * ballCountSprite.scale.x, h = k * ballCountSprite.scale.y;
        const gap = Math.min(x + ink[0] * w, innerWidth - x + ink[1] * w, y + ink[2] * h, innerHeight - y + ink[3] * h);
        minGap = Math.min(gap, minGap);
        if (gap < 0) clipped++;
        const label = stageGate.active && stageArch.visible && archLabel.sprite.visible && archLabel.sprite.material.opacity > 0;
        const opacity = +getComputedStyle(el).opacity;
        if (label && (el.classList.contains('show') || opacity > 0)) overlaps++;
        return { label, opacity, gap };
    }

    // film.mjs random 44. 시각 49초 전후의 퇴장과 복귀를 포함한다.
    const gen = window.__botGen('random', 44);
    let fade44 = 0, back44 = 0;
    while (!gen.next().done && gameTimer < 49.3) {
        const { label, opacity } = frame();
        if (gameTimer > 48.8 && !el.classList.contains('show') && stageGate.active) {
            if (opacity > 0) fade44++;
            else if (fade44 && label) back44++;
        }
    }
    const overlap44 = overlaps;
    goHome();
    window.__reseed(103); document.getElementById('tap-to-play').click();
    const keys = [3.15, 3.3];
    let hand;
    do {
        if (gameTimer >= keys[0]) { keys.shift(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); }
        hand = frame();
    } while (gameTimer < 3.4);

    let centered = true, jumps = 0, megas = 0;
    for (const lane of [0, 4]) {
        S.start(9);
        currentLane = nextLane = lane; mainBallGroup.position.x = laneToX(lane);
        for (let i = 0; i < 100; i++) {
            if (i === 1) ballCount = 10;
            if (i === 3) jump();
            if (i === 16) S.fever();
            if (i === 48) { currentLane = nextLane = 2; mainBallGroup.position.x = laneToX(2); }
            frame();
            if (mainBallGroup.position.y > 1) jumps++;
            if (megaBallMesh.visible) megas++;
            if (i === 99) centered &&= ballCountSprite.position.x === 0 && ballCountSprite.position.y === megaBallMesh.position.y
                && Math.abs(ballCountSprite.position.z + 0.55 * megaBallMesh.scale.x) < 1e-8;
        }
    }
    S.start(10); hideBanner();
    for (let i = 0; i < 15; i++) frame();
    showBanner('FEVER!');
    for (let i = 0; i < 15; i++) frame();
    hideBanner();
    const a = frame().opacity, b = frame().opacity;
    showBanner('STAGE');
    const c = frame().opacity;
    for (let i = 0; i < 15; i++) frame();
    hideBanner();
    // 320x568에서도 콤보 줄을 피할 수 있는 내리막(V10).
    gameTimer = STAGE_SECONDS - 2.95;
    curveY = curveTargetY = -(0.002 + getDifficulty() * 0.0008) / 2; curveTimerY = 1e9;
    let fade = 0, back = 0;
    for (let i = 0; i < 25; i++) {
        const { label, opacity } = frame();
        if (opacity > 0) fade++; else if (label) back++;
    }
    return { frames, clipped, minGap, stale, hand: hand.gap, centered, jumps, megas, overlaps, overlap44, fade44, back44, fade, back, reversal: [a, b, c] };
})()
