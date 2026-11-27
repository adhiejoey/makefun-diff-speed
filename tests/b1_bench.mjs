// Builder-1 head-to-head benchmark: reference vs mine, median CPU over rounds.
import { readFileSync } from 'node:fs';
const mine = await import('../solve.js');
const ref = await import('/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/baselines/makefun-diff/solve.js');
const cases = JSON.parse(readFileSync('/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/practice/input/cases.json', 'utf8'));
const exp = JSON.parse(readFileSync('/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/practice/reference/expected.json', 'utf8'));
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const ROUNDS = 5;
const mineTimes = [], refTimes = [];
let mineOk = 0, refOk = 0;
for (let r = 0; r < ROUNDS; r++) {
  let t0 = cpu(); for (let i = 0; i < cases.length; i++) { if (mine.run(cases[i].input) === exp.cases[i].output) mineOk++; } mineTimes.push(cpu() - t0);
  t0 = cpu(); for (let i = 0; i < cases.length; i++) { if (ref.run(cases[i].input) === exp.cases[i].output) refOk++; } refTimes.push(cpu() - t0);
  console.log(`round ${r}: mine total CPU=${mineTimes[r].toFixed(0)}ms ref total CPU=${refTimes[r].toFixed(0)}ms`);
}
const mMed = med(mineTimes), rMed = med(refTimes);
console.log(`mine: median total CPU ${mMed.toFixed(0)}ms (per case ${(mMed / 4).toFixed(0)}ms), correct ${mineOk}/${ROUNDS * 4}`);
console.log(`ref : median total CPU ${rMed.toFixed(0)}ms (per case ${(rMed / 4).toFixed(0)}ms), correct ${refOk}/${ROUNDS * 4}`);
console.log(`speedup: ${(rMed / mMed).toFixed(2)}x`);
