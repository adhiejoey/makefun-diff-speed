// Builder-1 small fuzz: random tiny texts (incl. empty, bare last lines,
// CRLF, \r inside lines, NUL, unicode, repeated lines) vs the reference.
import { run as mine } from '../solve.js';
import * as lib from '/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
const ref = lib.diffPatch;
let s = 12345;
const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const vocab = ['', '', '}', '  }', 'x', 'yy', 'foo;', 'bar', 'a b', 'end', 'return;', '\r', 'a\rb', 'caf\u00e9', '\u0000x'];
function mutate(lines) {
  const a = lines.slice();
  const ops = Math.floor(rnd() * 6);
  for (let i = 0; i < ops; i++) {
    const k = Math.floor(rnd() * 4);
    const pos = a.length ? Math.floor(rnd() * a.length) : 0;
    if (k === 0 && a.length) a.splice(pos, 1);
    else if (k === 1) a.splice(pos, 0, pick(vocab));
    else if (k === 2 && a.length) a[pos] = pick(vocab);
    else if (k === 3 && a.length > 1) { const j = Math.min(a.length - 2, pos); [a[j], a[j + 1]] = [a[j + 1], a[j]]; }
  }
  return a;
}
let bad = 0, total = 0;
const cases = [];
cases.push({ old: '', new: '' }, { old: '', new: 'a\n' }, { old: 'a\n', new: '' }, { old: 'a', new: 'a' }, { old: 'a', new: 'a\n' }, { old: 'a\n', new: 'a' },
  { old: '\n', new: '' }, { old: '', new: '\n' }, { old: '\n', new: '\n' }, { old: 'a\nb\n', new: 'a\nb\n' }, { old: 'a\nb\nc\n', new: 'a\nc\n' },
  { old: 'x\nx\nx\n', new: 'x\nx\n' }, { old: '}\n}\n', new: '}\n' }, { old: 'a\rb\n', new: 'a\rb\n' }, { old: 'a\r\nb\r\n', new: 'a\nb\r\n' },
  { old: 'a\n'.repeat(50), new: 'a\n'.repeat(49) }, { old: 'a\nb\na\nb\n', new: 'b\na\nb\na\n' });
for (let t = 0; t < 3000; t++) {
  const n = Math.floor(rnd() * 14);
  const base = Array.from({ length: n }, () => pick(vocab));
  const bareO = rnd() < 0.3, bareN = rnd() < 0.3, crlf = rnd() < 0.2;
  const joinTxt = (ls, bare) => { let x = ls.map(l => crlf && rnd() < 0.9 ? l + '\r' : l).join('\n'); if (!bare && ls.length) x += '\n'; return ls.length ? x : ''; };
  const old = joinTxt(base, bareO);
  const neu = mutate(base);
  const nw = joinTxt(neu, bareN);
  cases.push({ old, new: nw });
}
for (const c of cases) {
  total++;
  let a, b, ea, eb;
  try { a = mine(c); } catch (e) { ea = e; }
  try { b = ref(c); } catch (e) { eb = e; }
  if ((ea && !eb) || (!ea && eb) || (!ea && !eb && a !== b)) {
    bad++;
    if (bad <= 5) console.log('MISMATCH', JSON.stringify(c), '\n mine:', ea ? ('ERR ' + ea.message) : JSON.stringify(a), '\n ref :', eb ? ('ERR ' + eb.message) : JSON.stringify(b));
  }
}
console.log(`b1_fuzz_small: ${total} cases, ${bad} mismatches`);
process.exit(bad === 0 ? 0 : 1);
