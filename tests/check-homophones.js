// node tests/check-homophones.js : every zh word/phrase accepts same-sound recognizer swaps
global.window = global; global.LANGS = {};
['words-zh.js','zh-l2.js','zh-l3.js','zh-l4.js','zh-l5.js','zh-l6.js','words-ko.js','nums.js','homophones-zh.js','heard.js'].forEach(f=>require('../'+f));
const {heardNum} = (typeof module!=='undefined' && require('../nums.js')) || {};
const PUN=/^[，。！？、,.!?]$/;
function align(plain,py){ const sy=py.split(' '), out=[]; let k=0;
  for(const c of plain){ if(c==='儿' && k>0 && /r$/.test(sy[k-1]) && !/^[éèe]r$/.test(sy[k-1])){ out.push(''); continue; } out.push(sy[k++]); }
  return k===sy.length && !out.includes(undefined) ? out : null; }
function mkLine(raw,py,en,img){ if(!/ /.test(raw)) return {hz:raw,plain:raw,py,en,img,tiles:[raw]};
  const toks=raw.split(' ').filter(Boolean), tiles=toks.filter(x=>!PUN.test(x)); return {hz:toks.join(''),plain:tiles.join(''),py,en,img,tiles}; }
function mkItem(t,e){ const base={theme:t.id,level:t.level||1,kind:t.kind||''};
  if(t.kind==='dlg'){ const r=e[e.length-1], it=mkLine(r[0],r[1],r[2],'💬'); return {...it,...base,id:'d:'+it.plain,ctx:e.slice(0,-1).map(l=>mkLine(...l))}; }
  const it=mkLine(...e); return {...it,...base,id:t.kind?it.plain:e[0]}; }

const zh=LANGS.zh, ko=LANGS.ko;
const WORDS=zh.themes.flatMap(t=>t.words.map(e=>mkItem(t,e)));
const ITEMS=[]; // every spoken line: vocab, phrases, and each dialogue line
zh.themes.forEach(t=>{
  if(t.kind==='dlg') t.words.flat().forEach(e=>ITEMS.push({...mkLine(...e),kind:'dlg',level:t.level||1}));
  else t.words.forEach(e=>ITEMS.push(mkItem(t,e)));
});
const NUMS={}; zh.digits.forEach((d,i)=>{ if(i) NUMS[d]=''+i; });

function buildCH2PY(useTable){
  const CH2PY={};
  WORDS.forEach(w=>[w,...(w.ctx||[])].forEach(x=>{ const a=align(x.plain,x.py); if(a) [...x.plain].forEach((c,k)=>{ if(a[k]) addPy(CH2PY,c,STRIP(a[k])); }); }));
  if(useTable) mergeHomophones(CH2PY, HOMOPHONES_ZH);
  return CH2PY;
}
const oldMap=buildCH2PY(false), newMap=buildCH2PY(true);
const v17={ta:'它塔踏塌榻沓',ni:'妳'};
const v17Map=buildCH2PY(false); mergeHomophones(v17Map, v17);

// Old matcher: concatenated toPy substring (the pre-v18 behaviour)
function matchOld(w, a, ch2py){
  const target=STRIP(w.py).replace(/[\s']/g,''), plain=w.plain||w.hz, np=d=>(zh.digitRom&&zh.digitRom[+d])||d;
  const py=toPy(a,ch2py,np).replace(/\d+/g,np);
  return a.includes(plain) || (NUMS[w.hz]&&heardNum(a,NUMS[w.hz],zh)) || py.includes(target);
}

const altsFor = py => { const s=HOMOPHONES_ZH[py]||''; return [...s]; };

// For each item, swap each character for same-sound alternatives (and one all-at-once swap)
function variants(w){
  const a=align(w.plain,w.py); if(!a) return [];
  const chars=[...w.plain], out=[];
  const firstAlts=chars.map((c,i)=>{ const py=a[i]&&STRIP(a[i]); if(!py) return c; const alts=altsFor(py).filter(x=>x!==c); return alts[0]||c; });
  if(firstAlts.join('')!==w.plain) out.push({label:firstAlts.join(''), text:firstAlts.join('')});
  chars.forEach((c,i)=>{
    const py=a[i]&&STRIP(a[i]); if(!py) return;
    altsFor(py).filter(x=>x!==c).forEach(alt=>{
      const next=chars.slice(); next[i]=alt; out.push({label:`${c}->${alt} in ${w.plain}`, text:next.join('')});
    });
  });
  return out;
}

let fail=0; const bad=(m)=>{ fail++; console.log('FAIL', m); };
const ok=(c,m)=>{ if(!c) bad(m); };

const newCtx={LANG:zh, CH2PY:newMap, NUMS, heardNum};
const koNUMS={}; ko.digits.forEach((d,i)=>{ if(i) koNUMS[d]=''+i; });
const koCtx={LANG:ko, CH2PY:{}, NUMS:koNUMS, heardNum};

let withAlts=0, riskVocab=0, riskV17=0, still=0, varTotal=0, varOldFail=0, varV17Fail=0, varNewFail=0;
const riskExamples=[], stillExamples=[];
ITEMS.forEach(w=>{
  const vs=variants(w);
  if(!vs.length) return;
  withAlts++; varTotal+=vs.length;
  const oldMiss=vs.filter(v=>!matchOld(w,v.text,oldMap));
  const v17Miss=vs.filter(v=>!matchOld(w,v.text,v17Map));
  const newMiss=vs.filter(v=>!matchHeard(w,v.text,newCtx));
  varOldFail+=oldMiss.length; varV17Fail+=v17Miss.length; varNewFail+=newMiss.length;
  if(oldMiss.length){ riskVocab++; if(riskExamples.length<12) riskExamples.push(`${w.plain} (${w.py}): e.g. ${oldMiss[0].label} -> “${oldMiss[0].text}”`); }
  if(v17Miss.length) riskV17++;
  if(newMiss.length){ still++; stillExamples.push(`${w.plain}: ${newMiss[0].label} -> “${newMiss[0].text}”`); }
  vs.forEach(v=>{ if(!matchHeard(w,v.text,newCtx)) { if(fail<25) bad(`accept ${v.label} for ${w.plain}`); else fail++; } });
});

// Targeted cases
const ta=WORDS.find(w=>w.plain==='他'), ni=WORDS.find(w=>w.plain==='你'), nihao=WORDS.find(w=>w.plain==='你好');
ok(ta && ni && nihao, 'found 他/你/你好');
['它','塔','踏','塌','榻','她','ta','tā'].forEach(t=>ok(matchHeard(ta,t,newCtx), `他 accepts ${t}`));
['哈','太','tai','hao','好','你','ha'].forEach(t=>ok(!matchHeard(ta,t,newCtx), `他 rejects ${t}`));
ok(matchHeard(ni,'妳',newCtx), '你 accepts 妳');
ok(matchHeard(nihao,'妳好',newCtx), '你好 accepts 妳好');
ok(matchHeard(ta,'是他',newCtx), '他 accepts 是他 (syllable in a short phrase)');
ok(matchHeard(ta,'wo ta',newCtx), '他 accepts romanization “wo ta”');

// Korean must not use the Chinese table
const koHi=ko.themes[0].words[0];
const koItem=mkItem(ko.themes[0], koHi);
ok(!matchHeard(koItem,'它',koCtx) || koItem.plain.includes('它'), `Korean ignores Chinese homophones (heard 它 for ${koItem.plain})`);
ok(!matchHeard(ta,'안녕',newCtx), '他 rejects Korean text');

// Numbers still work through heardNum
const one=WORDS.find(w=>w.plain==='一');
ok(one && matchHeard(one,'衣',newCtx) && matchHeard(one,'1',newCtx), '一 accepts 衣 and 1');

console.log(`items checked: ${ITEMS.length}, with at least one sound-alike swap: ${withAlts}, variants: ${varTotal}`);
console.log(`at risk before (vocab-only CH2PY + substring match): ${riskVocab} items, ${varOldFail} variants`);
console.log(`still at risk after v17 extras only: ${riskV17} items, ${varV17Fail} variants`);
console.log(`still failing after v18 table + syllable match: ${still} items, ${varNewFail} variants`);
if(riskExamples.length){ console.log('examples of words at risk before:'); riskExamples.forEach(x=>console.log('  ', x)); }
if(stillExamples.length){ console.log('remaining failures:'); stillExamples.slice(0,20).forEach(x=>console.log('  ', x)); }
console.log(fail ? fail+' failures' : 'homophones OK');
process.exit(fail?1:0);
