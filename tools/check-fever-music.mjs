// Verify the actual game scheduler without an audio device or running the game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const catalog = src.slice(src.indexOf('const SKINS = ['), src.indexOf('const POWERUPS = ['));
const ids = [...catalog.matchAll(/id:'([^']+)'/g)].map(m => m[1]);
const music = src.slice(src.indexOf('const BGM_BASS'), src.indexOf('function bgmScheduler'));
const events = [];
const scores = vm.runInNewContext(music + '\nFEVER_SCORES');
assert.deepEqual(Object.keys(scores).sort(), ids.filter(id => id !== 'white').sort());
const signatures = new Set();
for (const [id, score] of Object.entries(scores)) {
    assert.deepEqual(Array.from(score.slice(0, 5), part => part.length), [16, 16, 8, 16, 16], id);
    assert.match(score.slice(0, 4).join(''), /^[.0-9]+$/);
    assert.match(score[4], /^[x.]+$/);
    assert.match(score[0], /^[0-9]/);
    events.length = 0;
    vm.runInNewContext(music + `
        bgmNote = capture;
        for (let i = 0; i < 40; i++) feverStep(score, i, i * .1, .1);
    `, { score, capture: (...args) => events.push(args) });
    for (const [hz, time, duration, volume, wave] of events) {
        assert(hz >= 65 && hz <= 392 && time >= 0 && time < 4, id);
        assert(duration > .05 && duration < .4 && volume > 0 && volume <= .085, id);
        assert(['sine', 'triangle'].includes(wave), id);
    }
    signatures.add(JSON.stringify(events.filter(([hz, t]) => hz >= 130 && t < 1.6)));
}
assert.equal(signatures.size, ids.length - 1);
console.log('Distinct first bars and pitch, envelope and gain limits OK:', signatures.size);
