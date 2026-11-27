import { readFileSync } from 'node:fs';
const { run } = await import('/home/hatch/workspace/make-fun/diff-speed/builder-1/solve.js');
const cases = JSON.parse(readFileSync('/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/practice/input/cases.json','utf8'));
const exp = JSON.parse(readFileSync('/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/practice/reference/expected.json','utf8'));
for (let r=0;r<3;r++){
  for (let i=0;i<cases.length;i++){
    const t0=performance.now(); const c0=process.cpuUsage();
    const out=run(cases[i].input);
    const c1=process.cpuUsage(c0); const t1=performance.now();
    console.log(`round${r} ${cases[i].id} wall=${(t1-t0).toFixed(0)}ms cpu=${((c1.user+c1.system)/1000).toFixed(0)}ms ok=${out===exp.cases[i].output}`);
  }
}
