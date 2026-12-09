// Usage: node tools/tail-replay/replay.mjs <new-output-dir> <local-three-r160.js> <playwright-index.mjs>
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, closeSync, constants, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
const evidence = join(repo, 'docs/evidence/tail-20261209');
const baseRef = '73837f2acd9e819e9beb0bd291d4752df8bf784e';
const cand1Ref = '4aa78ab97de6b6bdb9c79e48361c206d75c05bba';
const candRef = '3505200c1105decab574a97500319812444d0bf8';
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const threeR160Sha = '170c6789f43217c96b3170f4b42fafe135de7f7cd48497a4218f9757ee1d49fa';
const viewport = '430x830';
const seeds = [101, 202, 303];
const sha = (value) => createHash('sha256').update(value).digest('hex');
const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();

function check(ok, message) {
    if (!ok) throw new Error(message);
}

const frozenFiles = [
    ['run.mjs', here, 'b356a8cb4d60ac111fad8c4223881294c7b839c439d5accaf67a060fe1d83340'],
    ['h0.js', here, '60d82e8ed89c688ab552499864f42e98fe77ebdfabee8c0a485363ec50c483c7'],
    ['probe.txt', here, '2100e4d168696795a157a238b2286cc74a9512a7c84f0c2e1b435358a1363743'],
    ['design.frozen.md', evidence, '0853ca783a9db15e9637514c56fc9070e66ba4dd62e1c255c25b92b0bbd00d5d'],
    ['frozen_thresholds.json', evidence, '09c47ea1dccbc343e838d63053370286fbcf8e2ec2bdf2a334f85471374ca74c'],
];

function verifyRefs() {
    for (const ref of [baseRef, cand1Ref, candRef]) {
        check(git('rev-parse', '--verify', ref + '^{commit}') === ref, 'Unexpected commit: ' + ref);
    }
    check(git('show', '-s', '--format=%P', cand1Ref) === baseRef &&
        git('show', '-s', '--format=%P', candRef) === cand1Ref, 'Unexpected candidate ancestry');
    check(git('diff', '--name-only', cand1Ref, candRef) === 'index.html', 'Unexpected CAND2 files');
    const diff = git('diff', '--no-ext-diff', '--no-textconv', '-U0', cand1Ref, candRef, '--', 'index.html');
    const changed = diff.split('\n').filter((line) => /^[+-][^+-]/.test(line));
    const expected = [
        '-// 전진이 거의 없거나 밀려날 때(Δz < 0.5·12·dt)는 u 를 바닥 속도 12 u/s 로 흘려 꼬리가 머리 차선으로 모이게 한다.',
        '+// 전진이 거의 없거나 밀려날 때(Δz < 0.5·TRAIL_FLOOR_SPEED·dt — TRAIL_FLOOR_SPEED 는 이 판정 문턱 용도뿐)는 u 를 TRAIL_FALLBACK_FLOW 로 빠르게(최소 d0+최소 간격) 흘려 꼬리가 첫 틱부터 머리 차선으로 모이게 한다.',
        '+const TRAIL_FALLBACK_FLOW = 96;   // u/s — 전진 0·후퇴 시 길이 흐르는 속도 (8×INITIAL_SPEED)',
        '-        const du = dz >= 0.5 * TRAIL_FLOOR_SPEED * dt ? dz : TRAIL_FLOOR_SPEED * dt;',
        '+        const du = dz >= 0.5 * TRAIL_FLOOR_SPEED * dt ? dz : Math.max(TRAIL_FALLBACK_FLOW * dt, 0.1 + 0.3 * ballScaleCur + TRAIL_MIN_SAMPLE_DU);',
    ];
    check(JSON.stringify(changed) === JSON.stringify(expected), 'Unexpected CAND1 → CAND2 line changes');
    return git('show', '-s', '--format=%cI', candRef);
}

function runtimeSource(source, playwright, three) {
    const replacements = [
        ["import { chromium } from '/Users/mark/repos/Game/ThreadMaze/node_modules/playwright/index.mjs';",
            'import { chromium } from ' + JSON.stringify(pathToFileURL(playwright).href) + ';'],
        ["const WT = join(dirname(ROUND), 'wt2');", 'const WT = ' + JSON.stringify(repo) + ';'],
        ["const head = git('rev-parse', 'HEAD').trim();", 'const head = ' + JSON.stringify(candRef) + ';'],
        ["const THREE_LOCAL = '/Users/mark/.codex/visualizations/2026/11/30/01a22c3d-98f5-7d20-8aca-6090caa73b66/balldozer-seed10-20261201/playable/three-r160.min.js';",
            'const THREE_LOCAL = ' + JSON.stringify(three) + ';'],
    ];
    for (const [before, after] of replacements) {
        check(source.split(before).length === 2, 'Runtime substitution did not match exactly once: ' + before);
        source = source.replace(before, () => after);
    }
    return source;
}

function expectedJobs(build) {
    const scenarios = [
        ['S1', 8, 60, 6000], ['S1', 16, 60, 6000],
        ['S2', 25, 60, 7500], ['S2', 31, 60, 7500],
        ['S3', 31, 60, 6500], ['S4', 31, 60, 4000],
        ['S5', 16, 60, null], ['S6', 31, 60, 8500], ['S0', 31, 60, 60000],
        ['S2', 31, 30, 7500], ['S3', 31, 30, 6500],
        ['S2', 31, 120, 7500], ['S3', 31, 120, 6500],
    ];
    return seeds.flatMap((seed) => scenarios.flatMap(([scen, N, hz, endMs]) =>
        [1, 2].map((rep) => ({
            name: `${build}_${scen}-${N}_${seed}_${hz}hz_${viewport}_r${rep}`,
            job: { build, scen, N, seed, hz, vp: viewport, rep },
            ticks: endMs === null ? null : endMs * hz / 1000,
        }))));
}

function verifyRuns(out, jobs, verifiedBuild) {
    const runs = join(out, 'runs');
    const expected = jobs.flatMap(({ name }) => [name + '.jsonl', name + '.info.json']).sort();
    const actual = readdirSync(runs).sort();
    check(JSON.stringify(actual) === JSON.stringify(expected), 'Run inventory differs from the frozen matrix');
    const worlds = {};
    for (const { name, job, ticks } of jobs) {
        if (job.build !== verifiedBuild) continue;
        const info = json(join(runs, name + '.info.json'));
        check(info.name === name && Object.entries(job).every(([key, value]) => info.job?.[key] === value) &&
            Number.isInteger(info.k0) && info.k0 >= 0 && Number.isInteger(info.ticks) && info.ticks > 0 &&
            Array.isArray(info.events) && info.events.every((event) => Number.isInteger(event.k) && event.k > 0 && event.k <= info.ticks) &&
            Array.isArray(info.errors) && info.errors.every((error) => typeof error === 'string') &&
            info.w === info.ticks && (ticks === null ? info.ticks <= 3600 : info.ticks === ticks), 'Malformed info: ' + name);
        const lines = readFileSync(join(runs, name + '.jsonl'), 'utf8').trimEnd().split('\n');
        check(lines.length === info.ticks, 'Incomplete trace: ' + name);
        let state;
        for (const [index, line] of lines.entries()) {
            const row = JSON.parse(line);
            state = row.s;
            check(row.k === index + 1 && row.ms === row.k * 1000 / job.hz && Number.isFinite(row.w) && row.w >= 0 &&
                typeof state?.gs === 'string' && Array.isArray(state.h) && state.h.length === 3 &&
                Array.isArray(state.tail) && state.tail.length === 30 &&
                state.tail.every((ball) => Array.isArray(ball) && ball.length === 4 && [0, 1].includes(ball[3])),
            `Malformed trace: ${name} tick ${index + 1}`);
            if (index === 0 && job.scen === 'S3' && job.hz === 60 && job.rep === 1) {
                check(Array.isArray(state.cubes) && state.cubes.length > 0, 'Missing first-tick cubes: ' + name);
                worlds[job.seed] = sha(JSON.stringify(state.cubes));
            }
        }
        if (job.scen === 'S5') {
            check(info.events.filter((event) => event.mark).map((event) => event.mark).join(',') === 'D1,D2,D3' &&
                state.gs === 'result', 'Incomplete death/revive/restart sequence: ' + name);
        }
    }
    check(seeds.every((seed) => typeof worlds[seed] === 'string') &&
        new Set(Object.values(worlds)).size === seeds.length, 'S3 first-tick worlds repeat across seeds: ' + verifiedBuild);
    return worlds;
}

function verifyAA(out, expected) {
    const result = json(join(out, 'aa.json'));
    check(result.pass === true && result.pairs === expected && result.ok === expected &&
        Array.isArray(result.bad) && result.bad.length === 0, 'A/A gate did not pass for all ' + expected + ' pairs');
}

function verifySlice(out) {
    const slice = json(join(out, 'slice1.json'));
    for (const seed of seeds) {
        const counts = slice.passCounts?.[`S3-31_${seed}`];
        check(Number.isInteger(counts?.[60]) && counts[60] > 0 && counts[30] === counts[60] &&
            counts[120] === counts[60], 'Missing or mismatched S3 crossings for seed ' + seed);
        for (const pair of ['30-60', '60-120', '30-120']) {
            check(Number.isFinite(slice.d2HeadKink?.[`${seed}_${pair}`]), `Missing D2 kink error for ${seed} at ${pair} Hz`);
        }
    }
    check(Number.isFinite(slice.d2HeadKink30), 'Missing 30 Hz D2 kink error');
}

async function runStage(root, name, ...args) {
    const file = openSync(join(root, name + '.log'), 'wx');
    const child = spawn(process.execPath, [join(root, 'run.mjs'), ...args], {
        cwd: root,
        env: { ...process.env, CONC: '2' },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const failureLines = [];
    try {
        for (const [input, output] of [[child.stdout, process.stdout], [child.stderr, process.stderr]]) {
            let partial = '';
            input.setEncoding('utf8');
            input.on('data', (chunk) => {
                writeSync(file, chunk);
                output.write(chunk);
                const lines = (partial + chunk).split('\n');
                partial = lines.pop();
                failureLines.push(...lines.filter((line) => /^FAIL\s/.test(line)));
            });
            input.on('end', () => {
                if (/^FAIL\s/.test(partial)) failureLines.push(partial);
            });
        }
        const outcome = await new Promise((accept, reject) => {
            child.on('error', reject);
            child.on('close', (code, signal) => accept({ code, signal }));
        });
        check(outcome.code === 0, `${name} failed (${outcome.signal || 'exit ' + outcome.code}). See ${name}.log`);
        check(failureLines.length === 0, `${name} reported ${failureLines.length} terminal failures. See ${name}.log`);
    } finally {
        closeSync(file);
    }
}

async function replay(outputArg, threeArg, playwrightArg) {
    const originals = new Map(frozenFiles.map(([name, folder, hash]) => {
        const data = readFileSync(join(folder, name));
        check(sha(data) === hash, 'Frozen SHA-256 mismatch: ' + name);
        return [name, data];
    }));
    const commitTime = verifyRefs();
    const thresholdData = originals.get('frozen_thresholds.json');
    const threshold = JSON.parse(thresholdData);
    check(threshold.baseCommit === baseRef && threshold.headAtWrite === baseRef &&
        Date.parse(threshold.writtenAt) < Date.parse(git('show', '-s', '--format=%cI', cand1Ref)), 'Invalid threshold provenance');
    const three = realpathSync(threeArg);
    const threeData = readFileSync(three);
    const threeSha = sha(threeData);
    check(threeSha === threeR160Sha, 'Three.js SHA-256 differs from the frozen harness CDN asset');
    const playwright = realpathSync(playwrightArg);
    const { chromium } = await import(pathToFileURL(playwright).href);
    check(typeof chromium?.launch === 'function', 'Playwright module must export chromium');
    accessSync(chrome, constants.X_OK);
    const output = resolve(outputArg);
    const out = join(output, 'out');
    const runtimeThree = join(output, 'three-r160.min.js');
    const runtime = runtimeSource(originals.get('run.mjs').toString('utf8'), playwright, runtimeThree);
    mkdirSync(output);
    mkdirSync(out);
    writeFileSync(join(output, 'run.mjs'), runtime);
    writeFileSync(runtimeThree, threeData);
    for (const name of ['h0.js', 'probe.txt']) writeFileSync(join(output, name), originals.get(name));
    writeFileSync(join(out, 'frozen_thresholds.json'), thresholdData);

    const manifest = {
        base: baseRef, cand1: cand1Ref, cand2: candRef, cand2CommitTime: commitTime,
        sourceSha256: Object.fromEntries(frozenFiles.map(([name, , hash]) => [name, hash])),
        runtimeSha256: sha(runtime), three: { path: three, stagedPath: runtimeThree, sha256: threeSha }, playwright, chrome,
        node: process.version, concurrency: 2, rendererArgs: process.env.GLARGS ?? null,
        performance: {
            classification: 'diagnostic', host: 'shared', runs: 'fresh alternating BASE/CAND2 ×5',
            threshold: 'historical frozen; not recalculated',
        },
        stages: {},
    };
    const save = () => writeFileSync(join(output, 'replay.json'), JSON.stringify(manifest, null, 2) + '\n');
    const stage = async (name, action) => {
        manifest.stages[name] = { status: 'running', startedAt: new Date().toISOString() };
        save();
        try {
            await action();
            manifest.stages[name].status = 'completed';
        } catch (error) {
            Object.assign(manifest.stages[name], { status: 'failed', error: error.message });
            throw error;
        } finally {
            manifest.stages[name].finishedAt = new Date().toISOString();
            save();
        }
    };

    const baseJobs = expectedJobs('base');
    const allJobs = [...baseJobs, ...expectedJobs('cand')];
    await stage('prepare', async () => {
        await runStage(output, 'prepare', 'prepare');
        const metaPath = join(out, 'meta.json');
        const meta = json(metaPath);
        check(meta.base?.commit === baseRef && meta.cand?.commit === candRef && meta.diffScope?.ok === true &&
            meta.patchBodyEqual === true, 'Prepare metadata does not match pinned inputs');
        meta.frozenThresholds = { sha: sha(thresholdData), writtenAt: threshold.writtenAt };
        writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
    });
    await stage('baseline', async () => {
        await runStage(output, 'runs-base', 'runs', 'base', '-', '2');
        manifest.firstTickWorlds = { base: verifyRuns(out, baseJobs, 'base') };
        await runStage(output, 'aa-base', 'aa');
        verifyAA(out, 39);
        writeFileSync(join(out, 'aa-base.json'), readFileSync(join(out, 'aa.json')));
        await runStage(output, 'slice1', 'slice1');
        verifySlice(out);
    });
    await stage('candidate', async () => {
        await runStage(output, 'runs-cand', 'runs', 'cand', '-', '2');
        const worlds = manifest.firstTickWorlds;
        worlds.cand = verifyRuns(out, allJobs, 'cand');
        check(seeds.every((seed) => worlds.base[seed] === worlds.cand[seed]), 'S3 first-tick worlds differ across builds for the same seed');
        await runStage(output, 'aa-all', 'aa');
        verifyAA(out, 78);
    });

    // Keep independent diagnostics available when a later measurement fails.
    const failures = [];
    for (const name of ['shots', 'perf', 'metrics']) {
        try {
            await stage(name, () => runStage(output, name, name));
        } catch (error) {
            console.error(error.message);
            failures.push(name);
        }
    }
    check(sha(readFileSync(join(out, 'frozen_thresholds.json'))) === sha(thresholdData), 'Frozen output threshold changed');
    check(failures.length === 0, 'Failed stages: ' + failures.join(', '));
}

try {
    const args = process.argv.slice(2);
    check(args.length === 3, 'Usage: node tools/tail-replay/replay.mjs <new-output-dir> <local-three-r160.js> <playwright-index.mjs>');
    await replay(...args);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
