import { run as mine } from '/home/hatch/workspace/make-fun/diff-speed/builder-1/solve.js';
import * as lib from '/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
const ref = lib.diffPatch;
let s = 424242;
const rnd = () => { s ^= s<<13; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; };
const pick = (a) => a[Math.floor(rnd()*a.length)];
// word-ish vocab to get many unique lines like the real generator
const SYL=['ka','lo','mi','ne','ru','ta','shi','vo','zen','pa','qui','dor','el','fa','gu','hy','jo','ix','bra','ost','um','wy','cel','ser'];
const WORDS=[]; const seen=new Set();
while(WORDS.length<2000){ let w=''; const n=1+Math.floor(rnd()*4); for(let i=0;i<n;i++) w+=SYL[Math.floor(rnd()*SYL.length)]; if(!seen.has(w)){seen.add(w);WORDS.push(w);} }
const REP=['','','','}','  }','    }','};','end','---','    return;','  break;','#','  ]','    pass','</div>'];
const END=['',';',';',',','.',' {',':',')',' =>'];
function fresh(){ if(rnd()<0.25) return pick(REP); const n=2+Math.floor(rnd()*8); let s='  '.repeat(Math.floor(rnd()*5))+pick(WORDS); for(let i=1;i<n;i++) s+=(rnd()<0.15?'_':' ')+pick(WORDS); return s+pick(END); }
let bad=0,total=0;
for(let t=0;t<24;t++){
  const total_lines=4000+Math.floor(rnd()*4000);
  const old=[]; const runs=[];
  while(old.length<total_lines){
    if(old.length>0 && rnd()<1/800){ const pat=Array.from({length:1+Math.floor(rnd()*3)},()=>pick(REP)); const times=4+Math.floor(rnd()*9); runs.push({at:old.length,pat,times}); for(let k=0;k<times;k++) old.push(...pat); }
    else old.push(fresh());
  }
  old.length=total_lines;
  const target=800+Math.floor(rnd()*800);
  const moveBudget=Math.round(target/6), runBudget=Math.round(target/10);
  const pointBudget=Math.max(1,target-moveBudget-runBudget);
  const runAt=new Map(runs.map(r=>[r.at,r])); let runSpent=0;
  const neu=[];
  for(let i=0;i<old.length;i++){
    const run=runAt.get(i);
    if(run!==undefined && runSpent<runBudget){ const delta=(1+Math.floor(rnd()*3))*(rnd()<0.5?1:-1); const times=Math.max(1,run.times+delta); for(let k=0;k<times;k++) neu.push(...run.pat); i+=run.times*run.pat.length-1; runSpent+=Math.abs(times-run.times)*run.pat.length; continue; }
    if(rnd()>=pointBudget/old.length/0.85){ neu.push(old[i]); continue; }
    const op=Math.floor(rnd()*10);
    if(op<=3){ neu.push(fresh()); if(rnd()<0.3) neu.push(fresh()); }
    else if(op<=5){ i+=Math.floor(rnd()*3); }
    else if(op<=7){ const nn=1+Math.floor(rnd()*3); for(let k=0;k<nn;k++) neu.push(fresh()); neu.push(old[i]); }
    else if(op===8){ neu.push(old[i],old[i]); }
    else if(i+1<old.length){ neu.push(old[i+1],old[i]); i+=1; } else neu.push(old[i]);
  }
  let moved=0;
  while(moved<moveBudget && neu.length>100){ const len=Math.min(4+Math.floor(rnd()*27), moveBudget-moved+4); const from=Math.floor(rnd()*(neu.length-len)); const blk=neu.splice(from,len); const span=Math.floor(rnd()*1951+50)*(rnd()<0.5?1:-1); const to=Math.max(0,Math.min(neu.length,from+span)); neu.splice(to,0,...blk); moved+=len; }
  const crlf=t%5===0, bareO=t%4===1||t%4===3, bareN=t%4===2||t%4===3;
  const txt=(ls,bare)=>{ let a=ls.map(l=>crlf&&rnd()<0.998?l+'\r':l); let x=a.join('\n'); if(!bare&&a.length) x+='\n'; if(bare&&a[a.length-1]==='') a[a.length-1]='end', x=a.join('\n'); return a.length?x:''; };
  const c={old:txt(old,bareO), new:txt(neu,bareN)};
  total++;
  const a=mine(c), b=ref(c);
  if(a!==b){ bad++; console.log('MISMATCH case',t,'oldLines',old.length,'newLines',neu.length); }
  else if(t<3||t%6===0) console.log(`case ${t} ok oldLines=${old.length} newLines=${neu.length}`);
}
console.log(`fuzz3 (generator-like, banded): ${total} cases, ${bad} mismatches`);
