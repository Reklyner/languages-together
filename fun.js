// v16: Characters track, growing panda, sticker book. Loaded after app.js (uses its globals: P, WORDS, mark, say, ...).
// ---- Characters (generic: LANG.charInfo = char -> "radical|components" for look-alikes and tips; LANG.trace = stroke tracing) ----
const RAD = {'口':'mouth','女':'woman','木':'tree / wood','水':'water','氵':'water','人':'person','亻':'person','日':'sun / day','月':'moon / body',
  '心':'heart','忄':'heart','手':'hand','扌':'hand','言':'speech','讠':'speech','金':'metal','钅':'metal','火':'fire','灬':'fire','土':'earth',
  '艹':'grass / plant','门':'door','食':'food','饣':'food','车':'vehicle','糸':'silk / thread','纟':'silk / thread'};
const hasChars = () => !!LANG.charInfo;
const charOpen = w => star(w.id,'say')>=2 || star(w.id,'hear')>=2;   // a word's characters unlock at 2+ stars in say or hear
const charWords = () => WORDS.filter(w=>!w.kind);
const cinfo = c => { const v=(LANG.charInfo||{})[c]; if(!v) return {rad:'',parts:[]}; const [r,p]=v.split('|'); return {rad:r, parts:[...new Set([r,...p])].filter(Boolean)}; };
const radTip = w => { const out=[]; for(const c of new Set(w.plain)){ const r=cinfo(c).parts.find(x=>RAD[x] && x!==c); if(r) out.push(`<b>${c}</b> has ${r} (${RAD[r]})`); }
  return out.length ? `<div class="tip">🧩 ${out.slice(0,2).join(' · ')}</div>` : ''; };
// look-alikes: same length, sharing a character, radical or component where possible
function lookAlikes(w, n=3){ const A=[...w.plain], sc=x=>{ const B=[...x.plain]; let s=B.length===A.length?4:0;
    A.forEach((c,k)=>{ const b=B[k]; if(!b) return; if(b===c) s+=2; const ci=cinfo(c), bi=cinfo(b); if(ci.rad && ci.rad===bi.rad) s+=3; s+=ci.parts.filter(p=>bi.parts.includes(p)).length*2; });
    return s+Math.random()*2; };
  return charWords().filter(x=>x.plain!==w.plain && x.py!==w.py).map(x=>[sc(x),x]).sort((a,b)=>b[0]-a[0]).slice(0,n).map(x=>x[1]); }
function charStats(){ const all=new Set(), open=new Set(), learned=new Set();
  charWords().forEach(w=>{ const cs=[...w.plain]; cs.forEach(c=>all.add(c)); if(charOpen(w)) cs.forEach(c=>open.add(c)); if(star(w.id,'read')>=2) cs.forEach(c=>learned.add(c)); });
  return {all:all.size, open:open.size, learned:learned.size}; }
function chars(){ stopGame(); header(); const ws=charWords().filter(charOpen), s=charStats(), none=!ws.length;
  app.innerHTML=`<div class="card"><h2>✍️ Characters</h2><div class="score">🔓 ${s.open} of ${s.all} unlocked · ✅ ${s.learned} learned</div>
   <div class="row"><button class="big c1" id="cM" ${none?'disabled':''}>1️⃣ Match</button><button class="big c2" id="cP" ${none?'disabled':''}>2️⃣ Pick</button>
   ${LANG.trace?`<button class="big c3" id="cT" ${none?'disabled':''}>3️⃣ Trace</button>`:''}</div>
   <p class="note">${none?'🔒 Get a word to 2 stars in Practice or Listen &amp; tap and its characters unlock here.':'Match: read the character, tap its picture. Pick: find the right character among look-alikes. Trace: write it stroke by stroke. A character is learned at 2 reading stars.'}</p>
   <div class="cgrid">${ws.map(w=>`<button class="cw" data-id="${w.id}">${w.hz}<small>${starTxt(w.id,'read')}</small></button>`).join('')}</div></div>`;
  if(none) return; $('#cM').onclick=()=>charQuiz('match'); $('#cP').onclick=()=>charQuiz('pick');
  if($('#cT')) $('#cT').onclick=()=>trace(); app.querySelectorAll('.cw').forEach(b=>b.onclick=()=>LANG.trace?trace(WORDS.find(w=>w.id===b.dataset.id)):charQuiz('match')); }
// Match: see the character, tap the picture. Pick: see/hear the picture, tap the character.
function charQuiz(mode){ header(); const g=gameId, ws=charWords().filter(charOpen); if(!ws.length) return chars();
  const {w}=pickQ(ws,'read','chars:'+mode), opts = mode==='match' ? optsFor(w) : shuffle([w,...lookAlikes(w)]);
  app.innerHTML=`<div class="card">${mode==='match'?`<p class="note">📖 What does this say?</p><div class="hzbig cq">${w.hz}</div>`
   :`<p class="note">👀 Which characters are these?</p><div class="pic sm">${w.img}</div><div class="en">${w.en}</div><div class="row"><button class="big c1" id="n">🔊</button></div>`}
   <div class="grid">${opts.map(o=>`<button class="choice ${mode==='pick'?'hzc':''}" data-id="${o.id}">${mode==='match'?`${o.img}<small class="opt">${o.en}</small>`:o.hz}</button>`).join('')}</div>
   <div class="msg" id="msg"></div><p class="note">📖 ${starTxt(w.id,'read')}</p></div>`;
  if($('#n')){ $('#n').onclick=()=>say(w.hz); say(w.hz); }
  let done=false; app.querySelectorAll('.choice').forEach(b=>b.onclick=()=>{ if(done) return; done=true; const ok=b.dataset.id===w.id;
    b.classList.add(ok?'right':'wrong'); app.querySelector(`.choice[data-id="${CSS.escape(w.id)}"]`).classList.add('right');
    mark(w.id,'read',ok); header(); ding(ok); setTimeout(()=>say(w.hz),250);
    $('#msg').innerHTML=`${ok?'🎉':'💪'} <b class="hz">${w.hz}</b> ${pyHTML(w.py)} <div class="en">${w.en}</div>${radTip(w)}<div class="row"><button class="big c2" id="nx">➡️ Next</button></div>`;
    $('#nx').onclick=()=>charQuiz(mode); setTimeout(()=>{ if(g===gameId && $('#nx')) charQuiz(mode); }, ok?3500:6000); }); }
// Trace: Hanzi Writer quiz per character (hint after 2 misses); words trace each character in turn
let HWp=null; const HW_URL='https://cdn.jsdelivr.net/npm/hanzi-writer@3.7/dist/hanzi-writer.min.js';
const loadHW = () => HWp = HWp || new Promise((res,rej)=>{ if(window.HanziWriter) return res(); const s=document.createElement('script'); s.src=HW_URL;
  s.onload=()=>res(); s.onerror=()=>{ HWp=null; rej(new Error('load')); }; document.head.appendChild(s); });
function trace(w0, k=0, miss=0){ stopGame(); header(); const g=gameId, ws=charWords().filter(charOpen); if(!ws.length) return chars();
  const w = w0 || pickQ(ws,'read','chars:trace').w, cs=[...w.plain], c=cs[k], size=Math.min(300, Math.round(innerWidth*0.75));
  app.innerHTML=`<div class="card"><p class="note">✍️ Trace it stroke by stroke${cs.length>1?` · character ${k+1} of ${cs.length}`:''}</p>
   <div class="pic sm">${w.img}</div><div class="py">${pyHTML(w.py)}</div><div class="en">${w.en}</div>
   <div class="hzw">${cs.map((x,i)=>`<span class="${i===k?'on':i<k?'dn':''}">${i<=k?x:'?'}</span>`).join('')}</div>
   <div id="hw" class="hwbox" style="width:${size}px;height:${size}px"></div>${radTip({plain:c})}
   <div class="row"><button class="big c1" id="n">🔊</button><button class="big c5" id="show">👀 Show me</button><button class="big c2" id="skip">➡️ Next word</button></div>
   <div class="msg" id="msg">Loading…</div><p class="note">📖 ${starTxt(w.id,'read')}</p></div>`;
  $('#n').onclick=()=>say(w.hz); $('#skip').onclick=()=>trace(); say(c);
  const finishChar=m=>{ if(g!==gameId) return; const tot=miss+m; if(k+1<cs.length) return setTimeout(()=>g===gameId&&trace(w,k+1,tot),900);
    const ok=tot<=2*cs.length; mark(w.id,'read',ok); header(); ding(ok); say(w.hz);
    $('#msg').innerHTML=ok?`<span class="ok">✔</span><div class="en">Beautiful writing!</div>`:`<span class="no">Good try! Trace it again for a star.</span>`;
    $('#skip').textContent='➡️ Next'; };
  loadHW().then(()=>{ if(g!==gameId) return; $('#msg').textContent='';
    const wr = window.__hw = HanziWriter.create('hw', c, {width:size, height:size, padding:12, showCharacter:false, showOutline:true, showHintAfterMisses:2,
      highlightOnComplete:true, drawingWidth:28, strokeColor:'#333', outlineColor:'#e4e4e4', radicalColor:'#2a9d8f',
      onLoadCharDataError:()=>{ if(g===gameId){ $('#msg').innerHTML='<span class="no">No stroke data for this one, skipping</span>'; finishChar(0); } } });
    wr.quiz({onComplete:r=>finishChar(r.totalMistakes||0)});
    $('#show').onclick=()=>{ wr.cancelQuiz(); wr.animateCharacter({onComplete:()=>g===gameId&&wr.quiz({onComplete:r=>finishChar((r.totalMistakes||0)+1)})}); }; })
  .catch(()=>{ if(g===gameId) $('#msg').innerHTML='<span class="no">Tracing needs internet. Try Match or Pick.</span>'; }); }

// ---- growing panda (per user per language): stage by total stars, fed once per day of practice ----
const STAGES=[{min:0,n:'Egg',e:'🥚',a:'',sz:60},{min:10,n:'Baby panda',e:'🐼',a:'🍼',sz:56},{min:50,n:'Kid panda',e:'🐼',a:'🎒',sz:72},
  {min:150,n:'Grown-up panda',e:'🐼',a:'🎋',sz:88},{min:400,n:'Master panda',e:'🐼',a:'🎓🏅',sz:100}];
const dayNo = () => Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5);
const petStage = () => { const s=stars(); let i=0; STAGES.forEach((x,k)=>{ if(s>=x.min) i=k; }); return i; };
function feed(){ const p=P().pet, d=dayNo(); if(p.last===d) return;
  p.streak = p.last===d-1 ? (p.streak||0)+1 : 1; p.last=d; p.days=(p.days||0)+1;
  if(p.streak%7===0) award(true, p.streak+'-day streak'); }
function petHTML(){ const p=P().pet, d=dayNo(), i=petStage(), st=STAGES[i], nx=STAGES[i+1], fed=p.last===d, sleepy=!fed && p.last && p.last<d-1;
  const streak = p.last>=d-1 ? p.streak||0 : 0, nm=S.profiles[S.cur].name;
  const line = sleepy ? `Zzz… 😴 I missed you, ${nm}! One answer will wake me up.`
    : i===0 ? (fed?'Wiggle wiggle! Keep earning stars to help me hatch!':`I'm an egg! Earn ⭐${nx.min} to help me hatch.`)
    : fed ? ['Yum, bamboo! 🎋 See you tomorrow!','Thanks for practising with me! 💛','I feel bigger already! 💪'][streak%3]
    : `I'm hungry, ${nm}! Answer a question to feed me 🎋`;
  return `<div class="pet" id="pet"><div class="petimg ${sleepy?'zz':''}" style="font-size:${st.sz}px">${st.e}${st.a?`<span class="acc">${st.a}</span>`:''}</div>
   <div><div class="bubble">${line}</div><div class="note">${st.n} · 🔥 ${streak}-day streak${nx?` · grows at ⭐${nx.min}`:''}</div></div></div>`; }

// ---- stickers: one per 10 answers in a session; gold for each level passed and each 7-day streak ----
const SETS = {animals:'🐶 🐱 🦊 🐻 🐨 🐯 🦁 🐸 🐵 🐧 🦉 🦄 🐢 🦋 🐞 🐰', food:'🍎 🍌 🍇 🍓 🍉 🍑 🍒 🥝 🍕 🍔 🍩 🍪 🍦 🧁 🍭 🥟',
  space:'🚀 🛸 🌙 ⭐ 🪐 🌍 👽 🛰️ 🌞 🌟 ☄️ 🔭', sea:'🐳 🐬 🐠 🐟 🦈 🦀 🐚 🐙 🦑 🪼 🦭 🐡', nature:'🌸 🌻 🌈 🍀 🌵 🍄 🌴 🌷 🌹 🍁 🌼 ❄️'};
const GOLD = '🏆 🥇 👑 💎 🌟 🎖️'.split(' ');
let sessN = 0;
function onMark(){ feed(); if(++sessN>=10){ sessN=0; award(false,'10 answers'); } }
function award(gold, why){ const sets=Object.keys(SETS), set=gold?'gold':sets[Math.floor(Math.random()*sets.length)], pool=gold?GOLD:SETS[set].split(' ');
  const s={e:pool[Math.floor(Math.random()*pool.length)], s:set, g:gold?1:0, t:Date.now(), w:why}; P().stk.push(s); save(); celebrate(s); return s; }
function celebrate(s){ const box=document.createElement('div'); box.className='fx';
  box.innerHTML=Array.from({length:36},(_,i)=>`<i style="left:${Math.random()*100}%;background:hsl(${i*37%360},90%,60%);animation-delay:${Math.random()*.4}s"></i>`).join('')
   +`<div class="toast ${s.g?'gold':''}"><span>${s.e}</span>${s.g?'Gold sticker!':'New sticker!'}<small>${s.w}</small></div>`;
  document.body.appendChild(box); setTimeout(()=>box.remove(), 2600); }
function stickers(){ stopGame(); header(); const st=P().stk, n=Math.max(24, Math.ceil((st.length+1)/12)*12);
  app.innerHTML=`<div class="card"><h2>📒 ${S.profiles[S.cur].name}'s Sticker Book</h2><div class="score">${st.length} stickers · 🥇 ${st.filter(x=>x.g).length} gold</div>
   <div class="sgrid">${Array.from({length:n},(_,i)=>st[i]?`<div class="stk ${st[i].g?'gold':''}" title="${st[i].w}">${st[i].e}</div>`:'<div class="stk empty"></div>').join('')}</div>
   <p class="note">Earn a sticker for every 10 answers. Gold stickers come from passing a level and every 7-day streak.</p></div>`; }

// ---- Home additions ----
function funHome(){ const s=hasChars()?charStats():null;
  return `${petHTML()}<div class="row">${s?`<button class="big c3" id="mChars">✍️ Characters · ${s.open} unlocked · ${s.learned} learned</button>`:''}
   <button class="big c5" id="mStk">📒 Sticker Book · ${P().stk.length}</button></div>`; }
function funWire(){ if($('#mChars')) $('#mChars').onclick=chars; $('#mStk').onclick=stickers; }
LANGS.zh.trace = 'hanzi';
