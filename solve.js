// makefun-diff fast drop-in (solve.js).
//
// Original implementation, written from scratch for the diff-speed bounty.
// It returns exactly what makefun-diff 1.0.0's diffPatch returns for every
// { old, new } input, but much faster. The exactness contract it reproduces:
//
//  * Lines: a text is cut after every "\n" (the only separator; "\r" is part
//    of its line); a last line with no "\n" is a line too. The empty text has
//    no lines. Two lines are equal only when they are the same code units,
//    newline or its absence included.
//  * Edit script: longest common prefix of lines is kept, then the longest
//    common suffix of the lines left. Between them, Myers's greedy search
//    from the first lines: for d = 0, 1, 2, ... and each diagonal k = x - y
//    from -d to d in steps of 2, the furthest point of d edits on k is one
//    old line past the (d-1)-point on k-1 (a deletion) or one new line past
//    the (d-1)-point on k+1 (an insertion), whichever lies further into the
//    old text, the deletion when both reach the same point; a move past the
//    end of either text is no candidate; no edge diagonal is pruned. From
//    that point the path follows every run of lines equal in both as far as
//    it goes. The first path to reach both ends is the script.
//  * Patch: "makefun-diff/1 old=N new=M hunks=H deleted=D inserted=I", then
//    per hunk "@ os ol ns nl" and one line per line it covers ("=" kept,
//    "-" deleted, "+" inserted); each change run lists deletions before
//    insertions; up to 3 kept lines before and after each run; two runs at
//    most 6 kept lines apart share a hunk. A line that ends its text with no
//    newline is written with one and followed by a line "%". Identical texts
//    are the first line alone.
//
// How it is faster than the reference (which builds a fresh linked-list
// path object per diagonal per d and compares strings on every snake step):
//  1. Lines are interned once per case into small integer ids (one shared
//     Map for both texts), so every line comparison in the search is a
//     single integer compare. The only lines that can lack "\n" are the two
//     texts' last lines, so they get fresh ids outside the map's range
//     (shared between the texts only when their contents are equal).
//  2. The Myers search keeps its per-d furthest-x values in one flat
//     Int32Array (row d starts at index d*d, so row d holds 2d+1 values),
//     grown by doubling; no object is allocated per cell. The edit script
//     is recovered by walking the stored rows backwards and re-applying the
//     exact same candidate/tie-break rule the forward pass used, so the
//     recovered script is the forward pass's script.
//  3. The forward search is banded by an upper bound UB on the edit
//     distance (see upperBound below): at step d only diagonals with
//     |k - (N-M)| <= UB - d are visited. This is exact, not a heuristic:
//     the greedy path needs D* - d more edits from step d and must end on
//     diagonal N-M, so its diagonal always satisfies the band when
//     UB >= D*; and a pruned diagonal can only ever have been the losing
//     candidate for a cell on the greedy path (its reach is no further
//     than the winner's, and on a tie the deletion wins), so pruning it
//     cannot change any choice on that path. If the banded search ever
//     fails to reach the end, the unbanded search is run instead.

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;
const CONTEXT = 3;

// Split a text into its lines (without the "\n") and intern them.
// Returns { parts, ids, n, bare }: parts[i] is line i's content, ids[i] its
// integer id, n the line count, bare whether the last line lacks "\n".
function tokenize(text, map, nextId) {
  const parts = text.split('\n');
  let n = parts.length;
  let bare = false;
  if (n > 0 && parts[n - 1] === '') {
    // Text ends with "\n" (or is empty): the trailing empty piece is no line.
    n--;
  } else if (n > 0) {
    bare = true; // last line has no "\n"
  }
  const ids = new Int32Array(n);
  const last = n - 1;
  for (let i = 0; i < n; i++) {
    // The bare last line keeps its -1 placeholder; the caller gives it a
    // fresh id (see diffPatch). Every other line is interned here.
    if (i === last && bare) continue;
    const s = parts[i];
    let id = map.get(s);
    if (id === undefined) {
      id = nextId.value++;
      map.set(s, id);
    }
    ids[i] = id;
  }
  // Int32Array is zero-filled, so set the bare placeholder explicitly:
  // 0 is a live interned id and must never stand for "no id yet".
  if (bare) ids[last] = -1;
  return { parts, ids, n, bare };
}

// Myers's edit distance of A[0..N) into B[0..M), two rows only (no path).
// ws is a reusable { v0, v1, budget } workspace, grown as needed; budget is
// shared across calls and caps the cells visited in total, returning -1
// when it runs out.
function myersDistance(A, B, N, M, ws) {
  if (N === 0) return M;
  if (M === 0) return N;
  const need = 2 * (N + M) + 3;
  if (ws.v0.length < need) {
    ws.v0 = new Int32Array(need);
    ws.v1 = new Int32Array(need);
  }
  const off = N + M + 1;
  let x = 0;
  while (x < N && x < M && A[x] === B[x]) x++;
  if (x === N && x === M) return 0;
  let prev = ws.v0;
  let cur = ws.v1;
  prev[off] = x;
  for (let d = 1; d <= N + M; d++) {
    for (let k = -d; k <= d; k += 2) {
      if (--ws.budget < 0) return -1;
      const pd = k > -d ? prev[k - 1 + off] : -1;
      const pi = k < d ? prev[k + 1 + off] : -1;
      const canDel = pd >= 0 && pd < N;
      const canIns = pi >= 0 && pi - k <= M;
      if (!canDel && !canIns) {
        cur[k + off] = -1;
        continue;
      }
      let xx = canDel && (!canIns || pd + 1 >= pi) ? pd + 1 : pi;
      // The snake runs while xx < N and xx - k < M: one limit, no y step.
      const lim = N < M + k ? N : M + k;
      while (xx < lim && A[xx] === B[xx - k]) xx++;
      cur[k + off] = xx;
      if (xx === N && xx - k === M) return d;
    }
    const tmp = prev;
    prev = cur;
    cur = tmp;
  }
  return N + M;
}

// An upper bound on the edit distance of A[0..N) into B[0..M), from the
// unique lines (occurring once in each text): their longest increasing
// subsequence (by B position) is a common subsequence, so keeping those
// lines and diffing each gap between consecutive anchors exactly gives a
// valid edit script, whose cost is the bound. Also returns the multiset
// lower bound LB = (N-C)+(M-C), C = sum of min counts per line id.
// Returns { ub, lb, anchors } or null when the gaps would cost too much to
// measure (the caller then just runs the unbanded search).
function upperBound(A, B, N, M, idCount) {
  const countA = new Int32Array(idCount);
  const countB = new Int32Array(idCount);
  for (let i = 0; i < N; i++) countA[A[i]]++;
  for (let j = 0; j < M; j++) countB[B[j]]++;
  // Multiset lower bound.
  let c = 0;
  for (let id = 0; id < idCount; id++) {
    const ca = countA[id];
    if (ca !== 0) {
      const cb = countB[id];
      if (cb !== 0) c += ca < cb ? ca : cb;
    }
  }
  const lb = (N - c) + (M - c);
  // B position of each line that is unique in B (-1 when not unique).
  const posB = new Int32Array(idCount);
  posB.fill(-1);
  for (let j = 0; j < M; j++) if (countB[B[j]] === 1) posB[B[j]] = j;
  // The unique lines of A, in A order, with their B position.
  const seqA = [];
  const seqB = [];
  for (let i = 0; i < N; i++) {
    if (countA[A[i]] !== 1) continue;
    const bp = posB[A[i]];
    if (bp >= 0) {
      seqA.push(i);
      seqB.push(bp);
    }
  }
  if (seqA.length < 1000) return null;
  // Longest strictly increasing subsequence of seqB (patience, with links).
  const piles = [];
  const prevLink = new Int32Array(seqA.length);
  for (let s = 0; s < seqA.length; s++) {
    const v = seqB[s];
    let lo = 0;
    let hi = piles.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seqB[piles[mid]] < v) lo = mid + 1;
      else hi = mid;
    }
    prevLink[s] = lo > 0 ? piles[lo - 1] : -1;
    if (lo === piles.length) piles.push(s);
    else piles[lo] = s;
  }
  const anchorsA = [];
  const anchorsB = [];
  let cur = piles.length > 0 ? piles[piles.length - 1] : -1;
  while (cur !== -1) {
    anchorsA.push(seqA[cur]);
    anchorsB.push(seqB[cur]);
    cur = prevLink[cur];
  }
  anchorsA.reverse();
  anchorsB.reverse();
  // Exact distance of every gap between consecutive anchors, sharing one
  // cell budget across all gaps so a pathological case cannot stall here.
  const ws = { v0: new Int32Array(64), v1: new Int32Array(64), budget: 2000000 };
  let ub = 0;
  let prevA = -1;
  let prevB = -1;
  const total = anchorsA.length;
  for (let g = 0; g <= total; g++) {
    const anA = g < total ? anchorsA[g] : N;
    const anB = g < total ? anchorsB[g] : M;
    const ga = anA - prevA - 1;
    const gb = anB - prevB - 1;
    if (ga > 0 || gb > 0) {
      const d = myersDistance(A.subarray(prevA + 1, anA), B.subarray(prevB + 1, anB), ga, gb, ws);
      if (d < 0) return null;
      ub += d;
    }
    prevA = anA;
    prevB = anB;
  }
  return { ub, lb, anchors: total };
}

// Myers's greedy search on the middle slices A[0..N), B[0..M) (integer ids).
// Returns the runs [{kind, count}] of the edit script, in order, or null
// when banded with ub and the search does not reach the end by d = ub.
function myersRuns(A, B, N, M, ub) {
  // Flat V snapshots: row d starts at d*d and holds diagonals -d..d at
  // index d*d + (k + d). A value is x (old lines consumed) or -1 (no path).
  let cap = 256;
  let V = new Int32Array(cap * cap);
  const ensure = (d) => {
    if ((d + 1) * (d + 1) > V.length) {
      while ((d + 1) * (d + 1) > cap * cap) cap *= 2;
      const nv = new Int32Array(cap * cap);
      nv.set(V);
      V = nv;
    }
  };
  const kf = N - M; // the diagonal the search must end on
  const banded = ub !== undefined && ub !== null;
  const dMax = banded ? ub : N + M;

  // d = 0: the snake from (0, 0).
  let x = 0;
  while (x < N && x < M && A[x] === B[x]) x++;
  V[0] = x;
  let D = 0;
  let kfnd = 0;
  let found = x === N && x === M;
  if (!found) {
    outer: for (let d = 1; d <= dMax; d++) {
      ensure(d);
      const row = d * d;
      const prev = (d - 1) * (d - 1);
      // Diagonals visited: [-d, d], clipped to the band when banded.
      let kLo = -d;
      let kHi = d;
      if (banded) {
        const w = ub - d;
        if (kf - w > kLo) kLo = kf - w;
        if (kf + w < kHi) kHi = kf + w;
        if (kLo > kHi) continue;
        if (((kLo + d) & 1) !== 0) kLo++; // k must match d's parity
        if (kLo > kHi) continue;
      }
      let cur = row + kLo + d;
      let delIdx = prev + kLo + d - 2; // (k-1) + (d-1) for k = kLo
      let insIdx = prev + kLo + d; // (k+1) + (d-1) for k = kLo
      for (let k = kLo; k <= kHi; k += 2, cur += 2, delIdx += 2, insIdx += 2) {
        const pd = k > -d ? V[delIdx] : -1; // furthest x on k-1 at d-1
        const pi = k < d ? V[insIdx] : -1; // furthest x on k+1 at d-1
        // A deletion is a candidate when its path has an old line left;
        // an insertion when its path has a new line left (pi - k <= M).
        const canDel = pd >= 0 && pd < N;
        const canIns = pi >= 0 && pi - k <= M;
        if (!canDel && !canIns) {
          V[cur] = -1;
          continue;
        }
        // Furthest into the old text wins; on a tie the deletion does:
        // deletion reaches pd + 1, insertion reaches pi.
        x = canDel && (!canIns || pd + 1 >= pi) ? pd + 1 : pi;
        // The snake runs while x < N and x - k < M: one limit, no y step.
        const lim = N < M + k ? N : M + k;
        while (x < lim && A[x] === B[x - k]) x++;
        V[cur] = x;
        if (x === N && x - k === M) {
          D = d;
          kfnd = k;
          found = true;
          break outer;
        }
      }
    }
  }
  if (!found) return null;

  // Walk the stored rows backwards, re-applying the forward rule at each
  // step, and collect the segments in reverse order.
  const revKind = [];
  const revCnt = [];
  x = N;
  let k = kfnd;
  for (let d = D; d >= 1; d--) {
    const prev = (d - 1) * (d - 1);
    const pd = k > -d ? V[prev + k + d - 2] : -1;
    const pi = k < d ? V[prev + k + d] : -1;
    const canDel = pd >= 0 && pd < N;
    const canIns = pi >= 0 && pi - k <= M;
    let isDel;
    let xPrev;
    let kPrev;
    if (canDel && (!canIns || pd + 1 >= pi)) {
      isDel = true;
      xPrev = pd;
      kPrev = k - 1;
    } else {
      isDel = false;
      xPrev = pi;
      kPrev = k + 1;
    }
    const xEdit = isDel ? xPrev + 1 : xPrev;
    const keep = x - xEdit;
    if (keep > 0) {
      revKind.push(KEEP);
      revCnt.push(keep);
    }
    revKind.push(isDel ? DELETE : INSERT);
    revCnt.push(1);
    x = xPrev;
    k = kPrev;
  }
  if (x > 0) {
    revKind.push(KEEP);
    revCnt.push(x);
  }

  // Reverse the segments, merging neighbours of the same kind.
  const runs = [];
  for (let i = revKind.length - 1; i >= 0; i--) {
    const kind = revKind[i];
    const count = revCnt[i];
    const last = runs.length > 0 ? runs[runs.length - 1] : undefined;
    if (last !== undefined && last.kind === kind) last.count += count;
    else runs.push({ kind, count });
  }
  return runs;
}

/** make.fun's own patch of input.old into input.new, as one string. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const map = new Map();
  const nextId = { value: 0 };
  const a = tokenize(input.old, map, nextId);
  const b = tokenize(input.new, map, nextId);
  const n = a.n;
  const m = b.n;

  // The bare last lines: ids outside the map's range, shared only when the
  // two bare contents are equal (no "\n"-terminated line can equal them).
  if (a.bare) {
    if (b.bare && a.parts[n - 1] === b.parts[m - 1]) {
      a.ids[n - 1] = nextId.value;
      b.ids[m - 1] = nextId.value;
      nextId.value++;
    } else {
      a.ids[n - 1] = nextId.value++;
    }
  }
  if (b.bare && b.ids[m - 1] === -1) b.ids[m - 1] = nextId.value++;

  const A = a.ids;
  const B = b.ids;

  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && A[prefix] === B[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && A[n - 1 - suffix] === B[m - 1 - suffix]) suffix++;

  const runs = [];
  if (prefix > 0) runs.push({ kind: KEEP, count: prefix });
  const midN = n - prefix - suffix;
  const midM = m - prefix - suffix;
  if (midN > 0 || midM > 0) {
    const Am = A.subarray(prefix, n - suffix);
    const Bm = B.subarray(prefix, m - suffix);
    let mid = null;
    // Band the search when the anchor bound certifies a useful band.
    const bounds = upperBound(Am, Bm, midN, midM, nextId.value);
    if (bounds !== null && bounds.ub > 0 && bounds.ub <= 2.2 * bounds.lb) {
      mid = myersRuns(Am, Bm, midN, midM, bounds.ub);
    }
    if (mid === null) mid = myersRuns(Am, Bm, midN, midM);
    for (const r of mid) runs.push(r);
  }
  if (suffix > 0) runs.push({ kind: KEEP, count: suffix });

  // The change runs: each a stretch of deletions and insertions between two
  // kept lines, at old line o and new line p.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (const r of runs) {
    if (r.kind === KEEP) {
      o += r.count;
      p += r.count;
      continue;
    }
    let c = changes.length > 0 ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (r.kind === DELETE) {
      c.dels += r.count;
      o += r.count;
      deleted += r.count;
    } else {
      c.ins += r.count;
      p += r.count;
      inserted += r.count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (const c of changes) {
    const h = hunks.length > 0 ? hunks[hunks.length - 1] : undefined;
    const prev = h !== undefined ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }

  const out = [`makefun-diff/1 old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  const aParts = a.parts;
  const bParts = b.parts;
  for (const h of hunks) {
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (const c of h) {
      for (; at < c.o; at++) {
        out.push(at === n - 1 && a.bare ? `=${aParts[at]}\n%\n` : `=${aParts[at]}\n`);
      }
      for (let i = 0; i < c.dels; i++) {
        const idx = c.o + i;
        out.push(idx === n - 1 && a.bare ? `-${aParts[idx]}\n%\n` : `-${aParts[idx]}\n`);
      }
      for (let i = 0; i < c.ins; i++) {
        const idx = c.p + i;
        out.push(idx === m - 1 && b.bare ? `+${bParts[idx]}\n%\n` : `+${bParts[idx]}\n`);
      }
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) {
      out.push(at === n - 1 && a.bare ? `=${aParts[at]}\n%\n` : `=${aParts[at]}\n`);
    }
  }
  return out.join('');
}
