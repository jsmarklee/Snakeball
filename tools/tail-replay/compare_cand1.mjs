// Reference only (03c): per-tick `full` hash of CAND1 (out_cand1/runs) vs CAND2 (out/runs)
// for runs where the zero-forward fallback branch should never execute: S1–S4 and S0, 60 Hz + D 30/120 Hz, rep 1.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const A = join(HERE, 'out_cand1', 'runs'), B = join(HERE, 'out', 'runs');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const snaps = (f) => readFileSync(f, 'utf8').trim().split('\n').map((l) => l.slice(l.indexOf(',"s":') + 5, -1));

const names = readdirSync(A).filter((f) => /^cand_S[0-4]-\d+_\d+_\d+hz_430x830_r1\.jsonl$/.test(f)).sort();
const res = { runs: 0, identical: 0, differ: [] };
for (const f of names) {
    if (!existsSync(join(B, f))) { res.differ.push({ run: f, why: 'missing in CAND2' }); continue; }
    const a = snaps(join(A, f)), b = snaps(join(B, f));
    res.runs++;
    let first = -1;
    if (a.length !== b.length) first = Math.min(a.length, b.length);
    for (let i = 0; i < Math.min(a.length, b.length) && first < 0; i++) if (sha(a[i]) !== sha(b[i])) first = i;
    if (first < 0) res.identical++; else res.differ.push({ run: f, firstMismatchTick: first + 1, ticks: [a.length, b.length] });
}
writeFileSync(join(HERE, 'out', 'compare_cand1.json'), JSON.stringify(res, null, 2));
console.log(JSON.stringify(res));
