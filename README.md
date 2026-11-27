# Diff two texts faster

[![Bounty](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![Rank](https://make.fun/badge/diff-speed-01-run-20261126/adhiejoey/makefun-diff-speed/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)
[![Reward](https://make.fun/badge/diff-speed-01-run-20261126/adhiejoey/makefun-diff-speed/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126)

A faster drop-in for make.fun's own `makefun-diff` 1.0.0, written for the
[Diff two texts faster](https://make.fun/bounty/diff-speed-01-run-20261126)
bounty ($100, 27 November 2026). For every case's input `{ old, new }` it
returns exactly the patch `makefun-diff` 1.0.0 returns — same lines, same
Myers edit script with make.fun's deletion-on-tie rule, same patch format —
only faster. On the kit's practice set it runs about **3x faster** than the
house baseline (median ~530 ms vs ~1,670 ms CPU for the 4 cases).

## How it works

`solve.js` exports `run(input)`, and `main.ts` is the program the harness
runs (`node main.ts`): it reads every case from `/input/cases.json`, answers
each one alone with `run`, and writes `/output/answers.json`.

The speed comes from three ideas, all original code written for this bounty:

1. **Line interning.** Each text's lines are interned once per case into
   small integer ids (one shared `Map` for both texts), so every line
   comparison inside the search is a single integer compare. The only lines
   that can lack a trailing `\n` are the two texts' last lines, so they get
   fresh ids outside the map's range (shared only when their contents are
   equal).
2. **Flat Myers snapshots.** The greedy search keeps its per-`d` furthest-`x`
   values in one flat `Int32Array` (row `d` starts at index `d*d`), grown by
   doubling — no object is allocated per cell, unlike the reference, which
   builds a fresh linked-list path object per diagonal per `d`. The script
   is recovered by walking the stored rows backwards and re-applying the
   exact same candidate and tie-break rule the forward pass used.
3. **Banded search from an anchor bound.** Lines occurring exactly once in
   each text, taken in increasing order, are anchors; the exact Myers
   distance of every gap between anchors (two-row search, no snapshots)
   gives a valid upper bound `UB` on the edit distance. The forward search
   then only visits diagonals with `|k - (N-M)| <= UB - d`. This is exact,
   not a heuristic: the greedy path needs `D* - d` more edits from step `d`
   and must end on diagonal `N-M`, so it is never pruned, and a pruned
   diagonal can only ever have been the losing candidate for a cell on that
   path. On the practice set the bound equals the true edit distance on
   every case, so the search visits about half the cells. If the banded
   search ever fails to reach the end, the unbanded search runs instead.

## Run it

```sh
node main.ts
```

Reads `/input/cases.json` (or `$MAKEFUN_INPUT_DIR/cases.json` outside a
container) and writes `/output/answers.json` (or `$MAKEFUN_OUTPUT_DIR`).
Node 22, standard library only, no dependencies.

## Verify it

```sh
node tests/b1_fuzz_small.mjs   # 3,017 tiny/edge cases vs the reference
node tests/b1_fuzz2.mjs        # 120 medium cases vs the reference
node tests/b1_fuzz3.mjs        # 24 generator-like large cases vs the reference
node tests/b1_bench.mjs        # head-to-head CPU benchmark vs the reference
```

All fuzzers compare byte-for-byte against `makefun-diff` 1.0.0 on every
case, including empty texts, identical texts, bare last lines (no trailing
newline), CRLF texts, `\r` inside lines, and heavily repeated lines.

## License

MIT — see [LICENSE](LICENSE).
