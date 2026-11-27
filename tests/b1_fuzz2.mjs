import { run as mine } from '/home/hatch/workspace/make-fun/diff-speed/builder-1/solve.js';
import * as lib from '/home/hatch/workspace/make-fun/diff-speed/diff-speed-01-run-20261126-kit/baselines/makefun-diff/vendor/makefun-diff/index.js';
const ref = lib.diffPatch;
let s = 987654321;
const rnd = () => { s ^= s<<13; s ^= s>>>17; s ^= s<<5; s>>>=0; return s/4294967296; };
const pick = (a) => a[Math.floor(rnd()*a.length)];
const vocab = ['', '', '', '}', '  }', '    }', '};', 'end', 'x', 'foo;', 'bar baz;', '  return x;', 'if (a) {', '  break;', '#', 'a b c', 'long line with several words here;'];
let bad=0, total=0;
for (let t=0;t<120;t++){
  const n = 200 + Math.floor(rnd()*800);
  const base = [];
  for (let i=0;i<n;i++){
    if (rnd()<0.1) { const pat=[pick(vocab),pick(vocab)]; const times=4+Math.floor(rnd()*8); for(let k=0;k<times;k++) base.push(...pat); }
    else base.push(pick(vocab));
  }
  const neu = base.slice();
  const edits = 20 + Math.floor(rnd()*120);
  for (let e=0;e<edits;e++){
    const k = Math.floor(rnd()*6); const pos = neu.length? Math.floor(rnd()*neu.length):0;
    if (k===0 && neu.length) neu.splice(pos, 1+Math.floor(rnd()*3));
    else if (k===1) { const c=1+Math.floor(rnd()*3); for(let j=0;j<c;j++) neu.splice(pos,0,pick(vocab)); }
    else if (k===2 && neu.length) neu[pos]=pick(vocab);
    else if (k===3 && neu.length>1) { const j=Math.min(neu.length-2,pos); [neu[j],neu[j+1]]=[neu[j+1],neu[j]]; }
    else if (k===4 && neu.length>30) { const len=4+Math.floor(rnd()*20); const from=Math.floor(rnd()*(neu.length-len)); const blk=neu.splice(from,len); const to=Math.max(0,Math.min(neu.length, from+Math.floor(rnd()*400)-200)); neu.splice(to,0,...blk); }
    else if (k===5 && neu.length) neu.splice(pos,0,neu[pos]);
  }
  const crlf = t%5===0, bareO = t%4===1||t%4===3, bareN = t%4===2||t%4===3;
  const txt = (ls,bare)=>{ let a=ls.map(l=>crlf&&rnd()<0.99?l+'\r':l); let x=a.join('\n'); if(!bare&&a.length) x+='\n'; return a.length?x:''; };
  const c = { old: txt(base,bareO), new: txt(neu,bareN) };
  total++;
  const a = mine(c), b = ref(c);
  if (a!==b){ bad++; if(bad<=3) console.log('MISMATCH case',t,'oldLines',base.length,'newLines',neu.length); }
}
console.log(`fuzz2: ${total} cases, ${bad} mismatches`);
