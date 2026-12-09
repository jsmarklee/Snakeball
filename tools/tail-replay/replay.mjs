// Usage: node tools/tail-replay/replay.mjs [--perf-only] <new-output-dir> <local-three-r160.js> <playwright-index.mjs>
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, closeSync, constants, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus, loadavg, release, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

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
const knownOfflineError = 'console: Failed to load resource: net::ERR_FAILED';
const cpuSampleMs = 2000;
const processSampleMs = 5000;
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

function runtimeSource(source, playwright, three, perfOnly) {
    const replacements = [
        ["import { chromium } from '/Users/mark/repos/Game/ThreadMaze/node_modules/playwright/index.mjs';",
            'import { chromium } from ' + JSON.stringify(pathToFileURL(playwright).href) + ';'],
        ["const WT = join(dirname(ROUND), 'wt2');", 'const WT = ' + JSON.stringify(repo) + ';'],
        ["const head = git('rev-parse', 'HEAD').trim();", 'const head = ' + JSON.stringify(candRef) + ';'],
        ["const THREE_LOCAL = '/Users/mark/.codex/visualizations/2026/11/30/01a22c3d-98f5-7d20-8aca-6090caa73b66/balldozer-seed10-20261201/playable/three-r160.min.js';",
            'const THREE_LOCAL = ' + JSON.stringify(three) + ';'],
    ];
    if (perfOnly) {
        replacements.push(
            ["import { createHash, randomInt } from 'node:crypto';", "import { createHash, randomInt } from 'node:crypto';\nimport { cpus } from 'node:os';"],
            ['    const { walls, heap, info } = await runJob(browser, j, { perf: true, noSave: true });', [
                '    const sample = () => ({',
                '        utc: new Date().toISOString(),',
                '        monotonicNs: process.hrtime.bigint().toString(),',
                '        cpu: cpus().reduce((sum, { times }) => {',
                '            for (const key of Object.keys(sum)) sum[key] += times[key];',
                '            return sum;',
                '        }, { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 }),',
                '    });',
                '    const before = sample();',
                '    const { walls, heap, info } = await runJob(browser, j, { perf: true, noSave: true });',
                '    const after = sample();',
            ].join('\n')],
            ['errors: info.errors.length };',
                'errors: info.errors.length, wallSamples: walls, job: j, probe: { k0: info.k0, ticks: info.ticks, events: info.events }, errorMessages: info.errors, host: { before, after } };'],
        );
    }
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

const hostCommand = (command, ...args) => execFileSync(command, args, { encoding: 'utf8' }).trimEnd();
const runFile = promisify(execFile);

function fileIdentity(path) {
    const resolved = realpathSync(path);
    return { path: resolved, sha256: sha(readFileSync(resolved)) };
}

function runtimeIdentity(playwright) {
    const require = createRequire(playwright);
    const packageMeta = (name) => {
        const path = require.resolve(name + '/package.json');
        return { version: json(path).version, ...fileIdentity(path) };
    };
    const chromeBundle = resolve(dirname(chrome), '..');
    const browserVersion = hostCommand('/usr/libexec/PlistBuddy', '-c', 'Print :CFBundleShortVersionString', join(chromeBundle, 'Info.plist')).trim();
    return {
        arch: process.arch, os: hostCommand('/usr/bin/sw_vers'), kernel: release(),
        model: hostCommand('/usr/sbin/sysctl', '-n', 'hw.model').trim(),
        memoryBytes: totalmem(), cpu: cpus().map(({ model, speed }) => ({ model, speed })),
        node: { version: process.version, ...fileIdentity(process.execPath) },
        chrome: { version: browserVersion, ...fileIdentity(chrome) },
        playwright: { package: packageMeta('playwright'), entry: fileIdentity(playwright) },
        playwrightCore: { package: packageMeta('playwright-core'), entry: fileIdentity(require.resolve('playwright-core')) },
    };
}

function hostSample() {
    const cpu = { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };
    for (const { times } of cpus()) for (const key of Object.keys(cpu)) cpu[key] += times[key];
    return { utc: new Date().toISOString(), monotonicNs: process.hrtime.bigint().toString(), cpu, load: loadavg() };
}

async function processSnapshot(includeAll) {
    const utc = new Date().toISOString();
    const [processesResult, commandsResult, powerResult, settingsResult] = await Promise.all([
        runFile('/bin/ps', ['-axo', 'pid=,ppid=,pcpu=,comm=']),
        runFile('/bin/ps', ['-axww', '-o', 'pid=,command=']),
        runFile('/usr/bin/pmset', ['-g', 'batt']),
        runFile('/usr/bin/pmset', ['-g']),
    ]);
    const processes = processesResult.stdout.trimEnd().split('\n').map((line) => {
        const [, pid, ppid, cpu, name] = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
        return { pid: Number(pid), ppid: Number(ppid), cpu: Number(cpu), name };
    });
    const commands = new Map(commandsResult.stdout.trimEnd().split('\n').map((line) => {
        const [, pid, command] = line.match(/^\s*(\d+)\s+(.*)$/);
        return [Number(pid), command];
    }));
    const parents = new Map(processes.map(({ pid, ppid }) => [pid, ppid]));
    const competing = [];
    for (const { pid, name, cpu } of processes) {
        let ancestor = pid;
        while (ancestor && ancestor !== process.pid) ancestor = parents.get(ancestor);
        if (ancestor === process.pid) continue;
        const command = commands.get(pid) ?? '';
        const browser = name.endsWith('/Google Chrome') && /(?:^| )--headless(?:[ =]|$)/.test(command);
        const script = /(?:^|\/)(?:node|bun|deno)$/.test(name) &&
            /[ /](?:replay|run|benchmark|perf)\.[cm]?js(?:\s|$)|\/playwright\/(?:cli|test)/.test(command);
        const nativeWorker = cpu >= 5 &&
            /(?:^|\/)(?:Unity|UnityShaderCompiler|dotnet|MSBuild|testhost|xcodebuild|xctest|swift-test|ninja|clang|clang\+\+|rustc)$/i.test(name);
        if (browser || script || nativeWorker) {
            competing.push({ pid, name, cpu });
        }
    }
    const power = powerResult.stdout.trimEnd();
    const powerSource = power.match(/^Now drawing from '(AC Power|Battery Power)'$/m)?.[1] ?? null;
    const lowPowerMode = settingsResult.stdout.match(/^[ \t]*lowpowermode[ \t]+([01])[ \t]*$/m)?.[1] ?? null;
    return {
        utc, competing, power, powerSource, lowPowerMode,
        ...(includeAll ? { processes: processes.sort((a, b) => b.cpu - a.cpu) } : {}),
    };
}

async function hostSnapshot() {
    const sample = hostSample();
    const { utc: processesUtc, ...snapshot } = await processSnapshot(true);
    return {
        ...sample, ...snapshot, processesUtc,
        thermal: hostCommand('/usr/bin/pmset', '-g', 'therm'),
        swap: hostCommand('/usr/sbin/sysctl', '-n', 'vm.swapusage').trim(),
    };
}

function idlePercent({ before, after }) {
    const delta = Object.keys(before.cpu).map((key) => after.cpu[key] - before.cpu[key]);
    const total = delta.reduce((sum, value) => sum + value, 0);
    if (delta.some((value) => !Number.isFinite(value) || value < 0) || total <= 0) return null;
    return 100 * (after.cpu.idle - before.cpu.idle) / total;
}

function median(sorted) {
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function assessPerf(perf, host, threshold) {
    const failures = [];
    const require = (ok, message) => { if (!ok) failures.push(message); };
    const { before, after } = host;
    require(before.load[0] <= 10 && after.load[0] <= 10, 'Pre/post load1 exceeded 10');
    const processSnapshots = [before, ...host.processSamples, after];
    require(host.processSamples.length > 0, 'No in-block power/process sample');
    require(before.powerSource !== null && processSnapshots.every(({ powerSource }) => powerSource === before.powerSource),
        'Power source was unrecognized or changed between observations');
    require(before.lowPowerMode !== null && processSnapshots.every(({ lowPowerMode }) => lowPowerMode === before.lowPowerMode),
        'Low Power Mode was unrecognized or changed between observations');
    require(before.thermal === after.thermal && ['thermal warning level', 'performance warning level', 'CPU power status'].every(
        (status) => before.thermal.includes(`Note: No ${status} has been recorded`)), 'Stable unwarned thermal state was not observed');
    require(before.swap.length > 0 && before.swap === after.swap, 'Swap usage changed');
    require(host.processSamples.every(({ error }) => !error), 'In-block process sampling failed');
    require(processSnapshots.every(({ competing }) => competing?.length === 0),
        'Potential competing benchmark detected in process snapshots');
    require(perf.runs.length === 10, 'Expected ten complete alternating runs');
    const windows = perf.runs.map((run, i) => {
        const { build, idx, job, wallSamples, heap, probe, errorMessages } = run;
        const tag = `${build}/${idx}`;
        require(build === (i % 2 ? 'cand' : 'base') && idx === Math.floor(i / 2), `${tag} is out of alternating order`);
        require(job.build === build && job.rep === 'p' + idx && job.scen === 'S0' && job.N === 31 &&
            job.seed === 101 && job.hz === 60 && job.vp === viewport && probe.ticks === 3600 &&
            Number.isInteger(probe.k0) && probe.k0 >= 0, `${tag} job differs from the frozen case`);
        const validSamples = wallSamples.length === 3600 && wallSamples.every((wall) => Number.isFinite(wall) && wall >= 0);
        require(validSamples, `${tag} has invalid wall samples`);
        if (validSamples) {
            const sorted = [...wallSamples].sort((a, b) => a - b);
            require(run.med === median(sorted) && run.p95 === sorted[Math.ceil(sorted.length * 0.95) - 1], `${tag} wall aggregates disagree with raw samples`);
        }
        require([run.med, run.p95, run.dHeap, heap.at5s, heap.atEnd].every(Number.isFinite) &&
            heap.at5s >= 0 && heap.atEnd >= 0 && run.dHeap === heap.atEnd - heap.at5s, `${tag} has invalid heap or aggregate data`);
        require(run.errors === 4 && errorMessages.length === run.errors && errorMessages.every((message) => message === knownOfflineError),
            `${tag} differs from the four known offline console errors`);
        const start = BigInt(run.host.before.monotonicNs);
        const end = BigInt(run.host.after.monotonicNs);
        const earlier = BigInt(i ? perf.runs[i - 1].host.after.monotonicNs : before.monotonicNs);
        require(earlier <= start && start < end && end <= BigInt(after.monotonicNs), `${tag} window timestamps are out of block order`);
        const idle = idlePercent(run.host);
        require(idle !== null && idle >= 40, `${tag} host average idle fell below 40%`);
        return { build, idx, averageIdlePercent: idle };
    });
    const pairs = [];
    for (let i = 0; i + 1 < windows.length; i += 2) {
        const baseIdle = windows[i].averageIdlePercent;
        const candIdle = windows[i + 1].averageIdlePercent;
        const gap = baseIdle === null || candIdle === null ? null : Math.abs(baseIdle - candIdle);
        pairs.push({ idx: i / 2, idleGapPoints: gap });
        require(gap !== null && gap <= 15, `Pair ${i / 2} average idle difference exceeded 15 percentage points`);
        require(perf.runs[i].errors === perf.runs[i + 1].errors, `Pair ${i / 2} offline console error counts differ`);
    }
    for (const build of ['base', 'cand']) {
        const group = perf.runs.filter((run) => run.build === build);
        require(group.length === 5 && ['med', 'p95', 'dHeap'].every((key) => {
            const sorted = group.map((run) => run[key]).sort((a, b) => a - b);
            return Number.isFinite(perf[build][key]) && perf[build][key] === median(sorted);
        }), `${build} block aggregates disagree with the five runs`);
    }
    const wallMedianRatio = perf.cand.med / perf.base.med;
    const wallP95Ratio = perf.cand.p95 / perf.base.p95;
    const heapIncreaseBytes = perf.cand.dHeap - perf.base.dHeap;
    require([wallMedianRatio, wallP95Ratio, heapIncreaseBytes].every(Number.isFinite), 'Frozen H comparisons are not finite');
    return {
        mechanicalQualification: failures.length === 0, failures, windows, pairs,
        powerControl: { source: before.powerSource, lowPowerMode: before.lowPowerMode,
            inBlockSamples: host.processSamples.length, sampleIntervalMs: host.processSampleMs },
        contentionReview: 'Review process snapshots and whole-block CPU samples for other workloads before using this block.',
        frozenH: { wallMedianRatio, wallP95Ratio, heapIncreaseBytes, thresholds: threshold,
            pass: wallMedianRatio <= threshold.thr_m && wallP95Ratio <= threshold.thr_p && heapIncreaseBytes <= threshold.thr_h_bytes },
    };
}

async function controlledPerf(output, playwright, threshold) {
    const out = join(output, 'out');
    const host = {
        runtime: runtimeIdentity(playwright), cpuSampleMs, processSampleMs,
        samples: [], processSamples: [], before: await hostSnapshot(),
    };
    const timer = setInterval(() => host.samples.push(hostSample()), cpuSampleMs);
    let pendingProcesses;
    const processTimer = setInterval(() => {
        const utc = new Date().toISOString();
        if (pendingProcesses) {
            host.processSamples.push({ utc, error: 'Previous power/process sample still pending' });
            return;
        }
        pendingProcesses = processSnapshot(false)
            .then((result) => host.processSamples.push(result))
            .catch((error) => host.processSamples.push({ utc, error: error.message }))
            .finally(() => { pendingProcesses = undefined; });
    }, processSampleMs);
    try {
        await runStage(output, 'perf', 'perf');
    } finally {
        clearInterval(timer);
        clearInterval(processTimer);
        host.after = await hostSnapshot();
        await pendingProcesses;
        writeFileSync(join(out, 'perf-host.json'), JSON.stringify(host, null, 2) + '\n');
    }
    const assessment = assessPerf(json(join(out, 'perf.json')), host, threshold);
    writeFileSync(join(out, 'perf-qualification.json'), JSON.stringify(assessment, null, 2) + '\n');
    console.log(JSON.stringify(assessment.frozenH));
    if (!assessment.mechanicalQualification) console.error('H block unqualified: ' + assessment.failures.join(', '));
}

async function replay(outputArg, threeArg, playwrightArg, perfOnly) {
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
    const runtime = runtimeSource(originals.get('run.mjs').toString('utf8'), playwright, runtimeThree, perfOnly);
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
        node: process.version, concurrency: perfOnly ? 1 : 2, rendererArgs: process.env.GLARGS ?? null,
        performance: {
            classification: perfOnly ? 'controlled-H-only' : 'diagnostic', host: 'shared', runs: 'fresh alternating BASE/CAND2 ×5',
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
        if (perfOnly) {
            const recorded = readFileSync(join(evidence, 'fresh-run-summary.json'));
            const { source } = JSON.parse(recorded);
            for (const build of ['base', 'cand']) {
                const { commit, srcSha, servedSha } = source[build];
                check(meta[build].commit === commit && meta[build].srcSha === srcSha &&
                    meta[build].servedSha === servedSha &&
                    sha(readFileSync(join(output, 'serve', build, 'index.html'))) === servedSha,
                `Prepared ${build} source or served SHA differs from fresh-run-summary.json`);
            }
            meta.comparedSource = { name: 'fresh-run-summary.json', sha256: sha(recorded) };
        }
        meta.frozenThresholds = { sha: sha(thresholdData), writtenAt: threshold.writtenAt };
        writeFileSync(metaPath, JSON.stringify(meta, null, 2) + '\n');
    });
    if (perfOnly) {
        await stage('perf', () => controlledPerf(output, playwright, threshold));
        check(sha(readFileSync(join(out, 'frozen_thresholds.json'))) === sha(thresholdData), 'Frozen output threshold changed');
        return;
    }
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
    const perfOnly = args[0] === '--perf-only';
    if (perfOnly) {
        args.shift();
        delete process.env.GLARGS;
    }
    check(args.length === 3, 'Usage: node tools/tail-replay/replay.mjs [--perf-only] <new-output-dir> <local-three-r160.js> <playwright-index.mjs>');
    await replay(...args, perfOnly);
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
