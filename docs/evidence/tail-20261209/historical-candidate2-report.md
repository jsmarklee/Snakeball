# Historical candidate 2 execution report

The full locked rerun on CAND2 (commit 3505200) is done. A/A passed and S6 no longer stalls. But the speed check came out worse this time: CAND's median tick time is 1.30× BASE, against the frozen threshold of 1.10.

- **Commit:** 3505200 "fix(tail): zero-forward fallback flow…" on top of 4aa78ab. Not pushed.
- **Scope, BASE→CAND2:** passed. Only `index.html` changed, with 7 hunks all inside [5174,5175] ∪ [5181,5234]. `Math.random` count is 82 in both, the old trail names are gone, and the patch-body SHAs match.
- **CAND1→CAND2 diff:** exactly the 3 lines from 03c: the comment at 5181, the new `TRAIL_FALLBACK_FLOW` constant, and the `du` line with floor `0.1 + 0.3*ballScaleCur + TRAIL_MIN_SAMPLE_DU`. `npm run check` passes all 4 checks.
- **SHAs unchanged:** yes, run.mjs b356a8cb…, h0.js 60d82e8e…, probe.txt 2100e4d1…, `frozen_thresholds.json` 09c47ea1…, compared before and after the run.
- **Snapshot:** `out_cand1/`; the SHA of its sorted per-file SHA list is 2a996f23….
- **A/A:** 78/78 run pairs identical. One locked run, no harness crash, nothing rerun.

| Key | BASE | CAND2 |
|---|---|---|
| A ratio ≤0.5 / worst | 0.962 / 0.677 | 1.0 / 0.178 |
| B S2-31 T max / all T_cand ≤ T_base | 2.117 s / — | 0.400 s / true |
| C ratio ≤0.10 / max \|r\| / excluded | 0.709 / 4.0 / 0.59% | 1.0 / 7.1e-15 / 0.59% |
| D1 max \|Δλ\| / D2 max \|Δe\| | 39.98 / 1.0 | 0.0086 / 0.0809 |
| E order / max dz | false / 11.91 | true / 0.117 |
| **S6** NaN / min neighbour / max conv T / no-motion ticks | 0 / 0.12 / never / 9 | **0 / 0.12 / 0.133 s / 0** |
| F.game / F.count mismatches | — | 0 / 0 |
| F.scatter / F.console new / F.nofly new-ball outside | — / — / 0.95 | ok / 0 / 0 |
| G steady-state area / visible ratio / max clusters | — / — / 2 | 1.000 / 1.000 / 1 |
| G shots: CAND frames failing (a)/(b) (rule from the frozen design, not the 03b erratum) | — | 8 of 12, same frames as CAND1 |
| H median / p95 / Δheap | 0.265 ms / 0.83 ms / 1.154 MB | 0.345 ms / 0.875 ms / 1.108 MB |

H as ratios: median 1.302 against thr_m 1.10, p95 1.054 against thr_p 1.127, heap −46 KB. In this run BASE's own per-run medians ranged 0.25–0.43 ms, much wider than the 0.18–0.23 ms in the noise measurement. On that same machine, CAND1's perf run gave a ratio of 1.026.

**compare_cand1 (reference only):** all 33 S1–S4/S0 runs (60/30/120 Hz, rep 1) have identical per-tick `full` hashes for CAND1 and CAND2. So the fallback branch never ran there, as 03c claimed.

**Deviations:** none from 03c, with two notes:
- The "TRAIL_FLOOR_SPEED is now only the detection threshold" note went into the line-5181 comment. Editing the constant's own comment would have made it a 4th changed line.
- `compare_cand1.mjs` writes its result to `out/compare_cand1.json` and not into `table.md`; filling `table.md` would have meant editing run.mjs, which was frozen.

Files are in /private/tmp/claude-501/s/842907888246/scratchpad/r2/harness/:
- out/metrics.json
- out/table.md
- out/perf.json
- out/aa.json
- out/compare_cand1.json
- out_cand1/
- compare_cand1.mjs

## Recovered terminal values

The archived tool result at 2026-12-08 18:30:49 KST reported these values after checking the frozen file digests.

- `H.med_ratio = 1.3018867457706567`
- `H.p95_ratio = 1.0542168129613525`
- `H.dheap_diff_bytes = -46292`
- Alternating per-run median milliseconds, rounded by the original terminal printout: `BASE 0.250, CAND2 0.290, BASE 0.265, CAND2 0.415, BASE 0.265, CAND2 0.305, BASE 0.430, CAND2 0.345, BASE 0.330, CAND2 0.370`.

These are recovered report and terminal values. The original raw traces and performance JSON were not recovered.
