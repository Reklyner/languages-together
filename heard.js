// Transcript matching (browser global + Node). HOMOPHONES_ZH adds readings; vocab readings are never replaced, only extended.
(function(root){
  const STRIP = s => s.normalize('NFD').replace(/u[\u0308]/gi,'v').replace(/[\u0300-\u036f]/g,'').replace(/ü/g,'v').toLowerCase();
  function addPy(map, c, py){ if(!py) return; const cur=map[c]; if(!cur) map[c]=py; else if(!(','+cur+',').includes(','+py+',')) map[c]=cur+','+py; }
  const mergeHomophones = (ch2py, table) => { if(table) Object.entries(table).forEach(([py,cs])=>[...cs].forEach(c=>addPy(ch2py,c,py))); return ch2py; };
  const numpy = (LANG,d) => (LANG.digitRom&&LANG.digitRom[+d])||d;
  const firstPy = (ch2py,c,np) => (ch2py[c]&&ch2py[c].split(',')[0]) || (/\d/.test(c)?np(c):c);
  const toPy = (t,ch2py,np) => [...t].map(c=>firstPy(ch2py,c,np)).join('');
  const lcs = (a,b) => { const m=[...a], n=[...b], d=Array(n.length+1).fill(0);
    for(const x of m){ let prev=0; for(let j=1;j<=n.length;j++){ const t=d[j]; d[j]=x===n[j-1]?prev+1:Math.max(d[j],d[j-1]); prev=t; } } return d[n.length]; };
  const optsOf = (c,ch2py,np) => ch2py[c] ? ch2py[c].split(',') : (/\d/.test(c)?[np(c)]:[]);
  // Split romanization into known syllables (longest first) so "tai" is not a match for "ta".
  function segLatin(s, known){ const out=[]; let i=0;
    while(i<s.length){ let hit=null; for(let n=Math.min(6,s.length-i);n>=1;n--){ if(known.has(s.slice(i,i+n))){ hit=s.slice(i,i+n); break; } }
      out.push(hit||s[i]); i+=(hit||s[i]).length; } return out; }
  function pyMatch(heard, want, ch2py, np){
    if(!want.length) return false;
    const key=want.join('|'), chars=[...heard];
    for(let i=0;i<chars.length;i++){
      let k=0, ok=true;
      for(let j=i;j<chars.length && k<want.length;j++){
        const opts=optsOf(chars[j],ch2py,np);
        if(opts.includes(want[k])) k++;
        else { ok=false; break; }
      }
      if(ok && k===want.length) return true;
    }
    const known=new Set(want);
    Object.values(ch2py).forEach(v=>v.split(',').forEach(s=>known.add(s)));
    const latin=STRIP(heard).replace(/['\s]/g,'').replace(/\d+/g, n=>np(n));
    if(/[a-z]/.test(latin) && ('|'+segLatin(latin, known).join('|')+'|').includes('|'+key+'|')) return true;
    return false;
  }
  // w is a word/phrase item (plain, hz, py, kind). a is one recognizer transcript, punctuation already stripped.
  function matchHeard(w, a, ctx){
    const {LANG, CH2PY, NUMS, heardNum} = ctx, np=d=>numpy(LANG,d);
    const want=STRIP(w.py).replace(/'/g,'').split(/\s+/).filter(Boolean), plain=w.plain||w.hz;
    if(a.includes(plain)) return true;
    if(NUMS&&NUMS[w.hz]&&heardNum&&heardNum(a, NUMS[w.hz], LANG)) return true;
    if(LANG.tones){
      if(pyMatch(a, want, CH2PY, np)) return true;
      if(w.kind){ const target=want.join(''), h=toPy(a,CH2PY,np).replace(/\d+/g,np); if(lcs(h,target)>=0.8*target.length) return true; }
    } else if(a.includes(plain.replace(/\s/g,''))) return true;
    return false;
  }
  Object.assign(root, {STRIP, addPy, mergeHomophones, toPy, matchHeard, pyMatch, lcs});
})(typeof window!=='undefined' ? window : global);
