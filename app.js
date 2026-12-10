const $ = s => document.querySelector(s), app = $('#app');
const GUEST_KEY = 'mandarin-family-v1';
let KEY = GUEST_KEY, S;
// ---- languages: LANGS[code] from words-*.js; switch with setLang ----
let LANG, THEMES, WORDS, LEVELS, DIG, NUMS={}, CH2PY={};
function setLang(c){ LANG=LANGS[c]||LANGS.zh; THEMES=LANG.themes; DIG=LANG.digits;
  WORDS=THEMES.flatMap(t=>t.words.map(e=>mkItem(t,e)));
  LEVELS=[...new Set(THEMES.map(t=>t.level||1))]; NUMS={}; DIG.forEach((d,i)=>{ if(i) NUMS[d]=''+i; }); CH2PY={};
  if(LANG.tones){ WORDS.forEach(w=>[w,...(w.ctx||[])].forEach(x=>{ const a=align(x.plain,x.py); if(a) [...x.plain].forEach((c,k)=>{ if(a[k]) addPy(CH2PY,c,STRIP(a[k])); }); }));
    mergeHomophones(CH2PY, typeof HOMOPHONES_ZH!=='undefined'&&HOMOPHONES_ZH); }
  pickVoice(); document.documentElement.lang='en'; }
// Items: vocab words keep id = hz (unchanged progress keys). Phrases (kind 'phr') and dialogues (kind 'dlg') are written with
// spaces between words (= sentence tiles) and punctuation as separate tokens; a dialogue is lines whose LAST line is the user's reply.
const PUN=/^[，。！？、,.!?]$/;
function mkLine(raw,py,en,img){ if(!/ /.test(raw)) return {hz:raw,plain:raw,py,en,img,tiles:[raw]};
  const toks=raw.split(' ').filter(Boolean), tiles=toks.filter(x=>!PUN.test(x)); return {hz:toks.join(''),plain:tiles.join(''),py,en,img,tiles}; }
function mkItem(t,e){ const base={theme:t.id,level:t.level||1,kind:t.kind||''};
  if(t.kind==='dlg'){ const r=e[e.length-1], it=mkLine(r[0],r[1],r[2],'💬'); return {...it,...base,id:'d:'+it.plain,ctx:e.slice(0,-1).map(l=>mkLine(...l))}; }
  const it=mkLine(...e); return {...it,...base,id:t.kind?it.plain:e[0]}; }
// pinyin syllable per character (erhua: 儿 after a syllable ending in r takes none); null if they don't line up
function align(plain,py){ const sy=py.split(' '), out=[]; let k=0;
  for(const c of plain){ if(c==='儿' && k>0 && /r$/.test(sy[k-1]) && !/^[éèe]r$/.test(sy[k-1])){ out.push(''); continue; } out.push(sy[k++]); }
  return k===sy.length && !out.includes(undefined) ? out : null; }
const tilePy = w => { const a=align(w.plain,w.py)||[]; let i=0; return w.tiles.map(t=>{ const p=a.slice(i,i+[...t].length).filter(Boolean).join(' '); i+=[...t].length; return p; }); };
const isSent = w => !!w.kind;
const newId = () => Math.random().toString(36).slice(2,10);
function load(key){ KEY=key; try { S = JSON.parse(localStorage.getItem(KEY)); } catch(e){ S=null; }
  S = S || {cur:0, profiles:[], prog:{}}; S.prog = S.prog || {}; fixProg(); }
// progress is keyed by profile and language: S.prog[pid+'_'+lang] = {w:{wordId:{say:{box,due},hear:{box,due}}}, passed:{}, boss:{}}
function fixProg(){ const old=S.prog, np={}, curP=S.profiles[S.cur];
  S.profiles.forEach(p=>{ p.id = p.id || newId(); });
  const conv = o => { if(!o || o.w) return o; const w={}; for(const k in o) w[k] = o[k].say||o[k].hear ? o[k] : {say:{box:o[k].box||0,due:o[k].due||0}}; return {w}; };
  const legacy = Object.keys(old).some(k=>/^\d+$/.test(k) && !S.profiles.some(p=>p.id===k));
  // pre-v13 progress (keyed by profile id only) was all Mandarin: it becomes {pid}_zh
  S.profiles.forEach((p,i)=>{ const z = p.id+'_zh';
    np[z] = conv(old[z]) || conv(old[p.id]) || (legacy && p===curP ? conv(old[i]) : null) || {w:{}};
    Object.keys(LANGS).forEach(l=>{ const k=p.id+'_'+l, o=np[k]=np[k]||conv(old[k])||{w:{}}; o.w=o.w||{}; o.passed=o.passed||{}; o.boss=o.boss||{}; o.pet=o.pet||{last:0,streak:0,days:0}; o.stk=o.stk||[]; }); });
  S.prog = np; }
load(GUEST_KEY);
const save = () => { localStorage.setItem(KEY, JSON.stringify(S)); window.onLocalSave && window.onLocalSave(); };
// hooks for sync.js (cloud mode); guest mode needs none of this
window.App = { get S(){return S;}, set S(v){S=v; fixProg();}, load, save:()=>localStorage.setItem(KEY, JSON.stringify(S)), home:()=>home(), GUEST_KEY };
const P = () => { const p=S.profiles[S.cur], k=p&&p.id+'_'+LANG.code, o=p ? (S.prog[k] = S.prog[k] || {w:{},passed:{},boss:{}}) : {w:{},passed:{},boss:{}};
  o.pet=o.pet||{last:0,streak:0,days:0}; o.stk=o.stk||[]; return o; };
const shuffle = a => a.map(x=>[Math.random(),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);

// ---- tones ----
const TONES = {1:'āēīōūǖĀĒĪŌŪ',2:'áéíóúǘÁÉÍÓÚ',3:'ǎěǐǒǔǚǍĚǏǑǓ',4:'àèìòùǜÀÈÌÒÙ'};
const tone = syl => { for (const t in TONES) if ([...syl].some(c=>TONES[t].includes(c))) return t; return 0; };
const pyHTML = py => !LANG.tones ? `<b class="t0">${py}</b>` : py.split(' ').map(s=>`<b class="t${tone(s)}">${s}</b>`).join('');

// ---- speech ----
let zhVoice = null;
const pickVoice = () => { const v = speechSynthesis.getVoices();
  if(!LANG) return; const L=LANG.locale; zhVoice = v.find(x=>x.lang.replace('_','-').toLowerCase()===L.toLowerCase()) || v.find(x=>x.lang.toLowerCase().startsWith(LANG.code)) || null; };
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function say(text, slow){ if(!('speechSynthesis' in window) || (typeof recState!=='undefined' && recState!=='idle')) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text);
  u.lang=LANG.locale; if(zhVoice) u.voice=zhVoice; u.rate = slow?0.5:0.9; speechSynthesis.speak(u); }
let actx;
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
// Release all app audio so iOS can hand the audio session to the mic.
function releaseAudio(){ let busy=false;
  if('speechSynthesis' in window && (speechSynthesis.speaking||speechSynthesis.pending)){ busy=true; speechSynthesis.cancel(); }
  if(actx){ busy=busy||actx.state==='running'; try{actx.close();}catch(e){} actx=null; } return busy; }
function ding(good){ if(typeof recState!=='undefined' && recState!=='idle') return; try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); const o=actx.createOscillator(), g=actx.createGain();
  o.connect(g); g.connect(actx.destination); const t=actx.currentTime; o.frequency.setValueAtTime(good?660:300,t); if(good) o.frequency.setValueAtTime(990,t+.12);
  g.gain.setValueAtTime(.2,t); g.gain.exponentialRampToValueAtTime(.001,t+.4); o.start(t); o.stop(t+.4);}catch(e){} }
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
// Speech recognition, tuned for iPad/iPhone Safari:
// - fresh recognizer per attempt (reusing one after onend is flaky on iOS)
// - if it ends within 1.5s with nothing heard (permission warm-up / busy audio session), auto-restart up to 2 times
// Hands-free drills on iOS try to keep one recognizer alive between words so Safari is less likely to re-show
// the "microphone in use" bar. We skip the ding/auto-speak in that mode (they steal the audio session).
// getUserMedia-held streams often block webkitSpeechRecognition on iOS, so we do not use that workaround.
let rec = null, recState = 'idle', lastTap = 0, cur = null, t0 = 0;
let flow = {on:false, pause:false, timer:0, retry:0, gen:0};
function stopFlow(){ flow.gen++; flow.on=false; flow.pause=false; flow.retry=0; clearTimeout(flow.timer); flow.timer=0; if(cur) cur.finish(null,'left'); }
function pauseFlow(){ flow.pause=true; clearTimeout(flow.timer); if(cur) cur.finish(null,'left');
  const mic=$('#mic'); if(mic){ mic.classList.remove('listening'); mic.innerHTML='🎤 Say it'; }
  const m=$('#msg'); if(m) m.innerHTML='<span class="no">Paused</span><div class="en">Tap 🎤 or ▶️ to go again</div>';
  const b=$('#flowBtn'); if(b) b.textContent='▶️ Continue'; }
const flowBtn = () => `<button class="big c2" id="flowBtn">${flow.pause?'▶️ Continue':'⏸ Pause'}</button>`;
function wireFlow(resume){ const b=$('#flowBtn'); if(!b) return;
  b.onclick=()=>{ if(flow.on && !flow.pause) pauseFlow(); else { flow.on=true; flow.pause=false; flow.retry=0; b.textContent='⏸ Pause'; resume(); } }; }
const status = t => { const s=document.getElementById('srstat'); if(!s) return;
  const line = ((Date.now()-t0)/1000).toFixed(1)+'s '+t; s.textContent = t==='tap' ? line : (s.textContent ? s.textContent+' → ' : '')+line; };
// Diagnostics: log any abort/stop/cancel/speak that happens while the mic is active, with the caller.
const caller = () => ((new Error().stack||'').split('\n')[3]||'').trim().replace(/^at /,'').replace(/\(?https?:\/\/[^/]+\//,'').slice(0,40);
let allowStop = false;
if(SR){ ['abort','stop'].forEach(m => { const o = SR.prototype[m]; if(!o) return;
  SR.prototype[m] = function(){ if(!allowStop && recState!=='idle') status(m+' called by '+caller()); return o.apply(this, arguments); }; }); }
if('speechSynthesis' in window){ ['cancel','speak'].forEach(m => { const o = speechSynthesis[m].bind(speechSynthesis);
  speechSynthesis[m] = (...x) => { if(recState!=='idle') status('tts.'+m+' called by '+caller()); return o(...x); }; }); }
function listen(w, done, stay){
  let target=w, cb=done;
  const match = a => matchHeard(target, a, {LANG, CH2PY, NUMS, heardNum});
  let finished=false, restarts=0, startedAt=0, heardAny=false, last=[], silence, settle;
  const c = cur = {};
  const abortRec = () => { const r=rec; rec=null; recState='idle'; cur=null;
    if(r){ r.onend=r.onresult=r.onerror=null; allowStop=true; try{r.abort();}catch(e){} allowStop=false; } };
  const finish = (ok, heard) => { if(cur!==c) return;
    if(heard==='left' || heard==='test'){ finished=true; clearTimeout(silence); clearTimeout(settle); abortRec(); return; }
    if(finished) return; finished=true; clearTimeout(silence); clearTimeout(settle);
    // Keep the iOS recognizer running between words in a hands-free drill (avoids a new permission banner).
    if(stay && rec && ok===true){ recState='holding'; cb(true, heard, last.slice()); return; }
    if(stay && rec && ok===false){ recState='listening'; finished=false; last=[]; heardAny=false; armSilence(8000); cb(false, heard, last.slice()); return; }
    abortRec(); cb(ok, heard, last.slice()); };
  c.finish = finish; c.stay = !!stay;
  c.retarget = (nw, ndone) => { if(cur!==c) return false; target=nw; cb=ndone; finished=false; last=[]; heardAny=false; recState='listening'; armSilence(8000); return true; };
  const judge = () => {
    if(stay && flow.on && !flow.pause && !last.length){ status('still listening'); heardAny=false; armSilence(8000); return; }
    last.length ? finish(last.some(match), last[0]) : finish(null,'no-speech'); };
  const armSilence = ms => { clearTimeout(silence); silence=setTimeout(()=>{ status('timeout'); judge(); }, ms); };
  function start(){
    const r = rec = new SR(); r.lang=LANG.locale; r.maxAlternatives=5; r.continuous=!!stay; r.interimResults = stay || restarts<2;
    r.onstart = () => { status('start'); if(recState!=='holding') recState='listening'; startedAt=Date.now(); };
    r.onaudiostart = () => status('audio');
    r.onspeechstart = () => { status('speech'); heardAny=true; armSilence(5000); };
    r.onresult = e => { if(recState==='holding') return; heardAny=true; let fin=false; last=[];
      for(let k=e.resultIndex;k<e.results.length;k++){ const res=e.results[k]; if(res.isFinal) fin=true;
        for(const x of res) last.push(x.transcript.replace(/[\s。，！？、.,!?]/g,'')); }
      status((fin?'final: ':'heard: ')+(last[0]||''));
      if(last.some(match)) return finish(true, last[0]);
      if(fin) return finish(false, last[0]);
      clearTimeout(settle); settle=setTimeout(()=>{ status('settled'); judge(); }, 1500); };   // iOS rarely marks final
    r.onerror = e => { status('error: '+e.error);
      if(e.error==='not-allowed'||e.error==='service-not-allowed') finish(null, e.error); };   // others: let onend decide
    r.onend = () => { status('end'); if(cur!==c || rec!==r) return;
      if(stay && flow.on && !flow.pause){
        const quick = !startedAt || Date.now()-startedAt < 1500;
        if(!heardAny && quick && IOS && !finished) return finish(null,'cutoff');
        setTimeout(()=>{ if(rec!==r || !flow.on || flow.pause) return;
          try{ r.start(); status('keep'); if(recState!=='holding') recState='listening'; }
          catch(e){ status('keep failed: '+(e.name||e.message)); if(!finished) finish(null,'start-failed'); } }, 80);
        return; }
      if(finished) return;
      const quick = !startedAt || Date.now()-startedAt < 1500;
      if(!heardAny && quick && IOS){ return finish(null,'cutoff'); }
      if(!heardAny && quick && restarts<2){ restarts++; status('restart '+restarts); startedAt=0; setTimeout(()=>{ if(cur===c) start(); }, 250); return; }
      judge(); };
    status('start() called (cont='+(stay?'on':'off')+', interim='+(r.interimResults?'on':'off')+')');
    try { r.start(); } catch(e){ status('start failed: '+(e.name||e.message)); finish(null,'start-failed'); }
  }
  recState='starting';
  // Never speak while listening. Cancel any speech, then start synchronously inside the tap (iOS gesture rule);
  // if the audio session was still busy, the quick-end auto-restart covers it.
  const busy = releaseAudio(); if(busy) status('audio released, wait 300ms');
  armSilence(stay?8000:7000);
  if(busy) setTimeout(()=>{ if(cur===c) start(); }, 300); else start();
}

// ---- progress: stars per word per direction ('say' | 'hear'), spaced repetition ----
const GAP = [0, 1, 5, 30, 180, 1440, 4320]; // minutes per box
const rec0 = (id,d) => ((P().w[id]||{})[d]) || {box:0,due:0};
function mark(id, d, ok){ const w = P().w[id] = P().w[id] || {}, p = w[d] || {box:0,due:0};
  p.box = ok ? Math.min(p.box+1, GAP.length-1) : Math.max(0, p.box-1); p.due = Date.now()+GAP[p.box]*60000; w[d]=p; if(typeof onMark==='function') onMark(); save(); }
function seen(){}
const star = (id,d) => Math.min(3, rec0(id,d).box);
const stars = () => Object.values(P().w).reduce((n,w)=>n+['say','hear','read'].reduce((m,d)=>m+Math.min(3,(w[d]||{}).box||0),0),0);
const EXPLAIN = 'Stars: 1 per correct answer (say, listen and read are counted separately), 3 = mastered; a miss drops one.';
const topicPct = t => { const ws=wordsOf(t.id); return Math.round(100*ws.filter(w=>star(w.id,'say')>=2&&star(w.id,'hear')>=2).length/ws.length); };
const levelReady = L => THEMES.filter(t=>(t.level||1)===L).every(t=>topicPct(t)>=80);
// vocab first: a level's Phrases & Conversation topics unlock once 80% of that level's vocab has 2+ stars both ways
const vocabPct = L => { const ws=WORDS.filter(w=>w.level===L && !w.kind); return ws.length ? Math.round(100*ws.filter(w=>star(w.id,'say')>=2&&star(w.id,'hear')>=2).length/ws.length) : 100; };
const vocabReady = L => vocabPct(L)>=80;
const unlocked = w => !w.kind || vocabReady(w.level);
const LOCKMSG = '🔒 Learn the words first';
const curLevel = () => LEVELS.find(L=>!P().passed[L]) || LEVELS[LEVELS.length-1];
// practice pool: topic words + ~25% review from earlier levels
const reviewPick = {};
function withReview(ws, key){ const L=curLevel(), old=WORDS.filter(w=>(w.level||1)<L && unlocked(w) && !ws.some(x=>x.id===w.id)); if(!old.length) return ws;
  const ck = (key||'')+'|'+L+'|'+LANG.code;
  if(!reviewPick[ck]) reviewPick[ck] = shuffle(old).slice(0, Math.ceil(ws.length/3)).map(w=>w.id);
  return ws.concat(reviewPick[ck].map(id=>WORDS.find(w=>w.id===id)).filter(Boolean)); }

// ---- screens ----
function header(){ const p=S.profiles[S.cur]; if(!p){ $('#who').textContent=''; return; } $('#who').textContent = LANG.flag+' '+p.av+' ⭐'+stars(); $('#who').title=EXPLAIN; }
function home(){ stopFlow(); stopGame(); sessN=0; if(!window.signedIn) return window.showSignIn && window.showSignIn(); if(!S.profiles.length) return addPlayer(true);
  const pr=S.profiles[S.cur]; if(!pr.lang) return langPick(); setLang(pr.lang); header();
  app.innerHTML = `<div class="row">${S.profiles.map((p,i)=>`<button class="prof ${i==S.cur?'on':''}" data-i="${i}">
    <span class="av">${p.av}</span><input value="${p.name}" data-i="${i}" aria-label="name"><span class="del" data-i="${i}">✖</span></button>`).join('')}
   <button class="prof add" id="add"><span class="av">➕</span>Add user</button></div>
   <div class="row"><button class="big c1" id="mLearn">📚 Learn</button><button class="big c2" id="mPrac">🎯 Practice (say)</button>
   <button class="big c5" id="mHear">👂 Listen &amp; tap</button><button class="big c3" id="mPlay">👨‍👧‍👧 Play Together</button>
   <button class="big c4" id="mLvl">🏆 Level ${curLevel()}</button></div>
   ${funHome()}
   <div class="row"><button class="big c2" id="mLang">${LANG.flag} ${LANG.name} · change language</button></div><p class="note">${EXPLAIN}</p>`;
  app.querySelectorAll('.prof').forEach(b=>b.onclick=e=>{ if(e.target.tagName==='INPUT') return; S.cur=+b.dataset.i; save(); home(); });
  app.querySelectorAll('.del').forEach(d=>d.onclick=e=>{ e.stopPropagation(); const i=+d.dataset.i;
    if(!confirm('Delete '+S.profiles[i].name+' and their progress?')) return;
    Object.keys(S.prog).forEach(k=>{ if(k.startsWith(S.profiles[i].id+'_')) delete S.prog[k]; }); S.profiles.splice(i,1);
    S.cur=Math.max(0,Math.min(S.cur>i?S.cur-1:S.cur, S.profiles.length-1)); save(); home(); });
  $('#add').onclick=()=>addPlayer();
  app.querySelectorAll('.prof input').forEach(inp=>inp.onchange=()=>{ S.profiles[inp.dataset.i].name=inp.value.trim()||'?'; save(); });
  $('#mLearn').onclick=()=>themes(learn); $('#mPrac').onclick=()=>themes(practice); $('#mHear').onclick=()=>themes(hearTap);
  $('#mPlay').onclick=()=>themes(playSetup); $('#mLvl').onclick=level; $('#mLang').onclick=langPick; funWire(); }
function langPick(){ const p=S.profiles[S.cur]; $('#who').textContent=p.av+' '+p.name;
  app.innerHTML=`<div class="card"><h2>${p.name}, what are you learning?</h2><div class="row">${Object.values(LANGS).map(l=>
   `<button class="big c1 lang" data-l="${l.code}">${l.flag} ${l.name}<br><small>${l.native}</small></button>`).join('')}</div></div>`;
  app.querySelectorAll('.lang').forEach(b=>b.onclick=()=>{ p.lang=b.dataset.l; save(); home(); }); }
const AVS=['🧔','👩','👧','👦','👶','🧒','👴','👵','🐼','🐯','🐰','🦄','🐶','🐱','🦊','🐸'];
function addPlayer(first){ let av=AVS[8];
  app.innerHTML=`<div class="card"><h2>${first?'👋 Welcome! Add a user to start':'New user'}</h2><input id="nm" class="nm" placeholder="Name" maxlength="16">
   <div class="grid avs">${AVS.map(a=>`<button class="choice av1" data-a="${a}">${a}</button>`).join('')}</div>
   <div class="row"><button class="big c1" id="ok">✔ Add</button>${first?'':'<button class="big c4" id="cx">Cancel</button>'}</div></div>`;
  const pick=a=>{ av=a; app.querySelectorAll('.av1').forEach(b=>b.classList.toggle('right',b.dataset.a===a)); }; pick(av);
  app.querySelectorAll('.av1').forEach(b=>b.onclick=()=>pick(b.dataset.a));
  if($('#cx')) $('#cx').onclick=home;
  $('#ok').onclick=()=>{ const n=$('#nm').value.trim(); if(!n) return $('#nm').focus();
    const id=newId(); S.profiles.push({name:n,av,id}); S.cur=S.profiles.length-1; fixProg(); save(); home(); }; }
function themes(next){ stopFlow(); header(); const L=curLevel();
  const lk = t => t.kind && !vocabReady(t.level||1);
  app.innerHTML = `<div class="msg" id="msg"></div>${LEVELS.filter(l=>l<=L).reverse().map(l=>`<h3 class="lvh">Level ${l}</h3><div class="grid">${THEMES.filter(t=>(t.level||1)===l).map(t=>`<button class="theme ${lk(t)?'locked':''}" style="background:${t.color}" data-id="${t.id}" data-lk="${lk(t)?1:''}">
   <span>${lk(t)?'🔒':t.icon}</span>${t.name}<small class="pct">${lk(t)?'Learn the words first':topicPct(t)+'%'}</small></button>`).join('')}</div>`).join('')}
   <div class="grid" style="margin-top:14px"><button class="theme" style="background:#555" data-id="all"><span>🌈</span>All</button></div>
   <p class="note">% = words with 2+ stars both ways. Phrases &amp; Conversation open when 80% of that level's words have 2+ stars. ${EXPLAIN}</p>`;
  app.querySelectorAll('.theme').forEach(b=>b.onclick=()=>{ if(b.dataset.lk){ $('#msg').innerHTML=`<span class="no">${LOCKMSG}: get 80% of Level ${THEMES.find(t=>t.id===b.dataset.id).level}'s words to 2+ stars (now ${vocabPct(THEMES.find(t=>t.id===b.dataset.id).level)}%).</span>`; return scrollTo(0,0); } resetDecks(); for(const k in reviewPick) delete reviewPick[k]; next(b.dataset.id); }); }
const wordsOf = id => id==='all' ? WORDS.filter(w=>(w.level||1)<=curLevel() && unlocked(w)) : WORDS.filter(w=>w.theme===id);
const pyTxt = py => `<span class="pys">${py}</span>`;
const ctxHTML = w => (w.ctx||[]).length ? `<div class="dlg">${w.ctx.map((l,i)=>`<div class="ln ${(w.ctx.length-i)%2?'them':'me'}"><b>${(w.ctx.length-i)%2?'🧑':'🙋'}</b> ${l.hz}<br>${pyTxt(l.py)}<br><i>${l.en}</i></div>`).join('')}</div>` : '';
// play a dialogue's earlier lines, then (optionally) the reply
async function playItem(w, withReply=true){ const g=gameId; for(const l of (w.ctx||[])){ if(g!==gameId) return; await sayAsync(l.hz); await wait(250); } if(withReply && g===gameId) say(w.hz); }
const starTxt = (id,d) => '★'.repeat(star(id,d))+'☆'.repeat(3-star(id,d));

// mic button helper (Learn, Practice, Challenge). kind 'flow' enables hands-free keep-alive on iOS.
function sayDone(w, onRes, how){ const mic=$('#mic'), msg=$('#msg');
  return (ok, heard) => {
    if(heard==='left'||heard==='test') return;
    const keeping=cur&&cur.stay&&rec;
    if(!keeping && mic){ mic.classList.remove('listening'); mic.innerHTML='🎤 Say it'; }
    if(ok){ if(msg) msg.innerHTML=`<span class="ok">✔</span>`; if(!(IOS&&keeping)) ding(true); onRes(true); }
    else if(ok===false){ if(msg) msg.innerHTML=`<span class="no">Try again</span><div class="en">heard: ${heard}</div>`; if(!(IOS&&keeping)){ ding(false); setTimeout(()=>say(w.hz,true),400); } onRes(false); }
    else {
      if(how==='auto' && (heard==='cutoff'||heard==='start-failed'||heard==='no-speech')){
        if(msg) msg.innerHTML=`<button class="big c4" id="cont">🎤 Tap to continue</button>`;
        if($('#cont')) $('#cont').onclick=()=>startSay(w,onRes,'tap');
      } else if(msg) msg.innerHTML = heard==='not-allowed'||heard==='service-not-allowed'
        ? `<span class="no">Microphone blocked: allow it in Settings › Safari › Microphone</span>`
        : heard==='cutoff' ? `<span class="no">Mic was cut off: check Siri is on, then tap again</span>`
        : `<span class="no">Didn't hear you, tap 🎤 to try again</span>`;
      onRes(null);
    }
  }; }
function startSay(w, onRes, how){
  const mic=$('#mic'), msg=$('#msg'); if(!mic) return;
  if(!SR){ if(how==='auto') return; if(msg) msg.innerHTML=`<button class="big c5" id="ok">🙋 I said it (self-check)</button>`; if($('#ok')) $('#ok').onclick=()=>{ flow.on=true; onRes(true); }; return; }
  if(how==='auto' && cur && cur.retarget){ mic.classList.add('listening'); mic.innerHTML='🎤 Listening…'; if(msg) msg.textContent=''; cur.retarget(w, sayDone(w,onRes,how)); return; }
  if(recState!=='idle'){ if(how!=='auto' && flow.on) pauseFlow(); return; }
  if(how!=='auto'){ const now=Date.now(); if(now-lastTap<800) return; lastTap=now; }
  if(how!=='challenge'){ flow.on=true; flow.pause=false; const b=$('#flowBtn'); if(b) b.textContent='⏸ Pause'; }
  mic.classList.add('listening'); mic.innerHTML='🎤 Listening…'; if(msg) msg.textContent=''; t0=Date.now(); status(how);
  try { listen(w, sayDone(w,onRes,how), IOS && how!=='challenge'); }
  catch(e){ recState='idle'; cur=null; mic.classList.remove('listening'); mic.innerHTML='🎤 Say it';
    status('start failed: '+(e.name||e.message)); if(how==='auto') sayDone(w,onRes,how)(null,'start-failed');
    else if(msg) msg.innerHTML=`<span class="no">Didn't hear you, tap 🎤 to try again</span>`; }
}
function micBtn(w, onRes, kind){ const mic=$('#mic'); if(!mic) return;
  mic.onclick=()=>startSay(w, onRes, kind==='challenge'?'challenge':'tap');
  window.drill={ id:w.id, hz:w.hz, n:(window.drill&&window.drill.n||0)+1, answer(ok){ if(cur) cur.finish(null,'test'); onRes(!!ok); }, pause:pauseFlow }; }

function later(fn, ms){ const t=flow.gen; clearTimeout(flow.timer); flow.timer=setTimeout(()=>{ if(flow.gen!==t || flow.pause) return; fn(); }, ms); }

function learn(tid, i=0, auto=false){ if(cur && !(auto && cur.retarget)) cur.finish(null,'left'); header();
  const ws=wordsOf(tid), idx=(i+ws.length)%ws.length, w=ws[idx];
  app.innerHTML = `<div class="card" data-id="${w.id}">${ctxHTML(w)}<div class="pic ${isSent(w)?'sm':''}" id="pic">${w.img}</div>${w.ctx?'<div class="note">🙋 You reply:</div>':''}<div class="py ${isSent(w)?'long':''}">${pyHTML(w.py)}</div>
   <div class="hz">${w.hz}</div><div class="en">${w.en}</div>
   <div class="row"><button class="big c1" id="n">🔊</button><button class="big c5" id="s">🐢</button>
   <button class="big c4" id="mic">🎤 Say it</button></div><div class="msg" id="msg"></div><div id="srstat" class="srstat"></div>
   <div class="row"><button class="big c2" id="prev">⬅️</button>${flowBtn()}<button class="big c2" id="next">➡️</button></div></div>
   ${LANG.tones?`<p class="legend"><b class="t1">ˉ1</b> <b class="t2">ˊ2</b> <b class="t3">ˇ3</b> <b class="t4">ˋ4</b> <b class="t0">· neutral</b></p>`:''}`;
  const onRes = ok => {
    if(ok){ flow.on=true; flow.pause=false; mark(w.id,'say',true); header(); flow.retry=0; later(()=>learn(tid, idx+1, !flow.pause), 1000); }
    else if(ok===false){ if(flow.on && !flow.pause && flow.retry++<1) later(()=>startSay(w,onRes,'auto'), 800); }
    else if(auto && flow.on && !flow.pause && flow.retry++<1) later(()=>startSay(w,onRes,'auto'), 400); };
  micBtn(w, onRes); wireFlow(()=>startSay(w,onRes,'tap'));
  const go = d => { flow.gen++; clearTimeout(flow.timer); flow.retry=0;
    if(cur && !(flow.on && !flow.pause && cur.retarget)) cur.finish(null,'left');
    learn(tid, idx+d, flow.on && !flow.pause); };
  $('#n').onclick=$('#pic').onclick=()=>w.ctx?playItem(w):say(w.hz); $('#s').onclick=()=>say(w.hz,true);
  $('#prev').onclick=()=>go(-1); $('#next').onclick=()=>go(1);
  if(auto && flow.on && !flow.pause) startSay(w, onRes, 'auto');
  if(!IOS && !auto) w.ctx?playItem(w):say(w.hz); }

// Question deck: each session/topic deals a shuffled deck so every word appears before any repeat.
// Later rounds still include every word once, plus extra copies of low-star words (spaced apart).
// Never the same word twice in a row (unless the pool has only one word).
const decks = {};
const resetDecks = () => { for (const k in decks) delete decks[k]; };
function arrangeDeck(bag, last){
  const counts = new Map();
  bag.forEach(id => counts.set(id, (counts.get(id)||0)+1));
  const out = []; let prev = last;
  while(out.length < bag.length){
    let best = null, bestN = -1;
    for(const [id,n] of counts){ if(n>0 && id!==prev && n>bestN){ best=id; bestN=n; } }
    if(best==null) for(const [id,n] of counts){ if(n>0){ best=id; break; } }
    out.push(best); counts.set(best, counts.get(best)-1); prev = best;
  }
  return out;
}
function makeBag(ids, round, d, last){
  const bag = ids.slice();
  if(round>0) ids.forEach(id=>{ const extra=Math.max(0, 2-star(id,d)); for(let i=0;i<extra;i++) bag.push(id); });
  return arrangeDeck(shuffle(bag), last);
}
function drawDeck(key, pool, d){
  const ids = [...new Set(pool.map(w=>w.id))];
  const sig = ids.join('\u0001');
  let dk = decks[key];
  if(!dk || dk.sig!==sig) dk = decks[key] = {sig, ids, bag:[], round:0, last:null};
  if(!dk.bag.length){ dk.bag = makeBag(dk.ids, dk.round, d, dk.last); dk.round++; }
  const id = dk.bag.shift(); dk.last = id;
  return pool.find(w=>w.id===id) || WORDS.find(w=>w.id===id);
}
function pickQ(ws, d, key){ const w = drawDeck(key || ('q:'+d), ws, d); return {w, opts: optsFor(w)}; }
const optsFor = (w, n=3) => shuffle([w,...shuffle(WORDS.filter(x=>x.id!==w.id && (isSent(w)?x.en!==w.en:x.img!==w.img) && x.py!==w.py && x.theme===w.theme)).slice(0,n)]);
// choice face: picture for words, English meaning for phrases, the reply (characters + pinyin) for dialogues
const face = (o, mode) => mode==='hz' || o.ctx ? `<span class="opt">${o.hz}<br>${pyTxt(o.py)}</span>` : isSent(o) || mode==='en' ? `<span class="opt">${o.en}</span>` : o.img;
// Listen & tap: hear the word, tap the picture ('hear' stars). Correct (and misses, after a peek) auto-advance; Pause stops that.
function quiz(ws, onAnswer, extra='', deckKey){ const {w,opts}=pickQ(ws,'hear', deckKey);
  app.innerHTML = `${extra}<div class="row"><button class="big c1" id="n">🔊</button><button class="big c5" id="s">🐢</button>${flowBtn()}</div>
   ${w.ctx?ctxHTML(w)+'<p class="note">🙋 Pick your reply:</p>':isSent(w)?'<p class="note">What does it mean?</p>':''}
   <div class="grid ${isSent(w)?'wide':''}">${opts.map(o=>`<button class="choice" data-id="${o.id}">${face(o)}</button>`).join('')}</div>
   <div class="msg" id="msg"></div><p class="note">👂 ${starTxt(w.id,'hear')}</p>`;
  const play=()=>w.ctx?playItem(w,false):say(w.hz);
  $('#n').onclick=play; $('#s').onclick=()=>say(w.ctx?w.ctx[w.ctx.length-1].hz:w.hz,true); play();
  let done=false, answered=null;
  window.drill={ id:w.id, hz:w.hz, n:(window.drill&&window.drill.n||0)+1, pause:pauseFlow, answer(){} };
  wireFlow(()=>{ if(done) onAnswer(w, answered); });
  app.querySelectorAll('.choice').forEach(b=>b.onclick=()=>{ if(done) return; done=true; const ok=b.dataset.id===w.id; answered=ok;
    b.classList.add(ok?'right':'wrong'); app.querySelector(`[data-id="${w.id}"]`).classList.add('right');
    $('#msg').innerHTML = (ok?'🎉 ':'💪 ')+`${w.hz} ${pyHTML(w.py)}`; ding(ok); if(!ok) setTimeout(()=>say(w.hz),300);
    later(()=>onAnswer(w,ok), ok?1200:2200); }); }
function hearTap(tid){ flow.on=true; header(); quiz(withReview(wordsOf(tid), tid), (w,ok)=>{ mark(w.id,'hear',ok); if(!flow.pause) hearTap(tid); }, '', 'hear:'+tid); }
// Practice (say): see the picture, say the word ('say' stars)
function practice(tid, auto=false){ if(cur && !(auto && cur.retarget)) cur.finish(null,'left'); header(); const {w}=pickQ(withReview(wordsOf(tid), tid),'say','say:'+tid);
  app.innerHTML = `<div class="card" data-id="${w.id}">${ctxHTML(w)}${w.ctx?'<p class="note">🙋 Say your reply:</p>':''}<div class="pic ${isSent(w)?'sm':''}">${w.img}</div><div class="en">${w.en}</div><p class="note">🗣️ ${starTxt(w.id,'say')}</p>
   <div class="row">${w.ctx?'<button class="big c1" id="pl">🔊</button>':''}<button class="big c4" id="mic">🎤 Say it</button><button class="big c5" id="show">👀 Show</button>${flowBtn()}<button class="big c2" id="skip">➡️</button></div>
   <div class="msg" id="msg"></div><div id="srstat" class="srstat"></div></div>`;
  const onRes = ok => {
    if(ok){ flow.on=true; flow.pause=false; mark(w.id,'say',true); header(); flow.retry=0; later(()=>practice(tid, !flow.pause), 1000); }
    else if(ok===false){ if(flow.on && !flow.pause && flow.retry++<1) later(()=>startSay(w,onRes,'auto'), 800); }
    else if(auto && flow.on && !flow.pause && flow.retry++<1) later(()=>startSay(w,onRes,'auto'), 400); };
  micBtn(w, onRes); wireFlow(()=>startSay(w,onRes,'tap'));
  $('#skip').onclick=()=>{ flow.gen++; clearTimeout(flow.timer); flow.retry=0;
    if(cur && !(flow.on && !flow.pause && cur.retarget)) cur.finish(null,'left'); practice(tid, flow.on && !flow.pause); };
  if(w.ctx){ $('#pl').onclick=()=>playItem(w,false); if(!IOS && !auto) playItem(w,false); }
  $('#show').onclick=()=>{ if(cur) cur.finish(null,'left'); say(w.hz);
    $('#msg').innerHTML=`<div class="hz">${w.hz}</div><div class="py">${pyHTML(w.py)}</div>
     <div class="row"><button class="big c1" id="y">✔ I knew it</button><button class="big c4" id="x">✖ Not yet</button></div>`;
    $('#y').onclick=()=>onRes(true); $('#x').onclick=()=>{ mark(w.id,'say',false); header(); }; };
  if(auto && flow.on && !flow.pause) startSay(w, onRes, 'auto'); }

function playSetup(tid){ const sc=S.profiles.map(()=>0); playTurn(tid, sc, 0, 0); }
function playTurn(tid, sc, turn, round){ const n=S.profiles.length, ROUNDS=5;
  if(round>=ROUNDS*n){ const max=Math.max(...sc);
    app.innerHTML=`<div class="card"><div class="pic">🏆</div><div class="score">${S.profiles.map((p,i)=>`${p.av} ${p.name}: ${sc[i]} ${sc[i]===max?'👑':''}`).join('<br>')}</div>
     <div class="row"><button class="big c1" id="again">🔁</button><button class="big c2" id="h">🏠</button></div></div>`;
    $('#again').onclick=()=>playSetup(tid); $('#h').onclick=home; return; }
  const p=S.profiles[turn];
  const bar=`<div class="score">${S.profiles.map((q,i)=>`<span class="${i===turn?'cur':''}">${q.av} ${q.name} ${sc[i]}</span>`).join(' · ')}</div>
   <div class="msg">${p.av} ${p.name}!</div>`;
  quiz(wordsOf(tid), (w,ok)=>{ if(ok) sc[turn]++; const prev=S.cur; S.cur=turn; mark(w.id,'hear',ok); S.cur=prev; save();
    playTurn(tid, sc, (turn+1)%n, round+1); }, bar, 'play:'+tid); }

// ---- levels & Level Challenge ----
function level(){ header(); stopGame(); const L=curLevel(), pr=P(), ready=levelReady(L), done=pr.passed[L], b=pr.boss[L]||{};
  const last = L===LEVELS[LEVELS.length-1] && done;
  app.innerHTML = `<div class="card"><h2>Level ${L} ${done?'✅ passed':''}</h2>
   ${THEMES.filter(t=>(t.level||1)===L).map(t=>`<div class="bar"><span>${t.icon} ${t.name}</span><i><b style="width:${topicPct(t)}%;background:${t.color}"></b></i>${t.kind&&!vocabReady(L)?'🔒':topicPct(t)+'%'}</div>`).join('')}
   <p class="note">1) Learn the words (Phrases &amp; Conversation open at 80%). 2) Get every topic to 80% (2+ stars in Practice and Listen &amp; tap). 3) Pass the Level Challenge.</p>
   <div class="row"><button class="big c4" id="ch" ${ready||done?'':'disabled'}>🏁 Level ${L} Challenge ${b.best?'· best '+b.best:''}</button></div>
   ${ready||done?'':'<p class="note">🔒 The Challenge unlocks at 80%. <button class="link" id="any">Try it anyway</button></p>'}
   ${last?'<p class="note">🎉 All levels done for now. More levels are coming.</p>':''}
   <div class="row">${LEVELS.filter(l=>pr.passed[l]&&l!==L).map(l=>`<button class="big c3 rp" data-l="${l}">🔁 Level ${l} Challenge</button>`).join('')}</div>
   ${DIG?'<div class="row"><button class="big c2" id="rain">🌧️ Number Rain (just for fun)</button></div>':''}</div>`;
  $('#ch').onclick=()=>chStart(L); if($('#any')) $('#any').onclick=()=>{ $('#ch').disabled=false; };
  app.querySelectorAll('.rp').forEach(x=>x.onclick=()=>chStart(+x.dataset.l)); if($('#rain')) $('#rain').onclick=()=>rain(); }

// Level Challenge (language-generic): ~20 timed items from this level (about 2/3) and earlier levels (about 1/3), weakest first.
// Types: tap (hear, tap picture), read (see characters, tap picture), say (mic), mean (hear sentence, pick meaning),
// build (tap word tiles in order), reply (dialogue: pick or say the reply). 3 lives; a 5-answer streak wins a life back.
// Finish with lives left and 80%+ correct to pass. Every answer updates stars, so misses come back in Practice.
const CH_N=20, CH_T={tap:12,read:12,mean:15,reply:18,build:30,say:0};
function chStart(L){ stopGame(); header();
  app.innerHTML=`<div class="card"><div class="pic">🏁</div><h2>Level ${L} Challenge</h2>
   <p class="en">${CH_N} quick questions from Level ${L} and earlier. 3 ❤️, a 🔥5 streak wins a ❤️ back. Get 80% to pass!</p>
   <div class="row">${SR?'<button class="big c4" id="m1">🎤 Start with mic</button>':''}<button class="big c1" id="m0">👆 Start (tap only)</button></div></div>`;
  if($('#m1')) $('#m1').onclick=()=>challenge(L,true); $('#m0').onclick=()=>challenge(L,false); }
function chTypes(w, mic){ if(w.ctx) return mic?['reply','reply','say']:['reply'];
  if(isSent(w)) return (mic?['say']:[]).concat(w.tiles.length>=3?['build','build','mean']:['mean']);
  return (mic?['say']:[]).concat(charOpen(w)?['tap','read']:['tap']); }
function chItems(L, mic){ const pool=WORDS.filter(w=>w.level<=L && (unlocked(w)||w.level===L));
  // shuffle first so equal-star words are not stuck in list order, then prefer fewer stars
  const pick=(ws,n)=>shuffle(ws).sort((a,b)=>(star(a.id,'say')+star(a.id,'hear'))-(star(b.id,'say')+star(b.id,'hear'))).slice(0,n);
  const now=pool.filter(w=>w.level===L), old=pool.filter(w=>w.level<L), nOld=old.length?Math.min(old.length,Math.round(CH_N/3)):0;
  return shuffle(pick(now,CH_N-nOld).concat(pick(old,nOld))).slice(0,CH_N).map(w=>{ const ts=chTypes(w,mic); return {w,type:ts[Math.floor(Math.random()*ts.length)]}; }); }
let chTimer=null;
function challenge(L, mic){ stopGame(); const g=gameId, items=chItems(L,mic), st={i:0,lives:3,streak:0,best:0,score:0,right:0,missed:[]};
  window.__ch=items;   // for tests
  const next=()=>{ if(g!==gameId) return; if(st.lives<=0 || st.i>=items.length) return chEnd(L,mic,st,items.length-(st.free||0)); show(items[st.i]); };
  function show(it){ const w=it.w; let done=false; if(cur) cur.finish(null,'left');
    const head=`<div class="chbar"><b>Level ${L}</b><span>${st.i+1}/${items.length}</span><span>${'❤️'.repeat(st.lives)}${'🤍'.repeat(Math.max(0,3-st.lives))}</span><span class="fire">🔥${st.streak}</span><span>⭐${st.score}</span></div>
     <div class="tbar"><b id="tb"></b></div>`;
    const answer=ok=>{ if(done||g!==gameId) return; done=true; clearInterval(chTimer); if(cur) cur.finish(null,'left');
      mark(w.id, it.type==='say'?'say':it.type==='read'?'read':'hear', ok);
      if(!ok && it.type==='read'){ st.free=(st.free||0)+1; ding(false); $('#msg').innerHTML=`<span class="no">${w.hz}</span> ${pyHTML(w.py)}<div class="en">${w.en} · reading bonus, no ❤️ lost</div>`; st.i++; return setTimeout(next, 2600); }
      if(ok){ st.right++; st.streak++; st.best=Math.max(st.best,st.streak); st.score+=100+20*Math.min(st.streak,10); ding(true);
        let extra=''; if(st.streak%5===0 && st.lives<3){ st.lives++; extra=' ❤️ +1'; }
        $('#msg').innerHTML=`<span class="ok">✔</span>${extra?`<div class="en">🔥${st.streak} streak!${extra}</div>`:''}`; }
      else { st.streak=0; st.lives--; st.missed.push(w); ding(false);
        $('#msg').innerHTML=`<span class="no">${w.hz}</span> ${pyHTML(w.py)}<div class="en">${w.en}</div>`; setTimeout(()=>g===gameId&&say(w.hz),300); }
      st.i++; setTimeout(next, ok?1100:2600); };
    const timer=secs=>{ if(!secs) return; const t1=Date.now()+secs*1000; chTimer=setInterval(()=>{ const left=(t1-Date.now())/(secs*1000), b=$('#tb');
      if(b) b.style.width=Math.max(0,left*100)+'%'; if(left<=0){ $('#msg').innerHTML='<span class="no">⏰ Time!</span>'; answer(false); } },100); };
    const choices=(opts,mode,cls='')=>`<div class="grid ${cls}">${opts.map(o=>`<button class="choice" data-id="${o.id}">${face(o,mode)}</button>`).join('')}</div>`;
    const wire=()=>app.querySelectorAll('.choice[data-id]').forEach(b=>b.onclick=()=>{ if(done) return; const ok=b.dataset.id===w.id;
      b.classList.add(ok?'right':'wrong'); const r=app.querySelector(`.choice[data-id="${CSS.escape(w.id)}"]`); if(r) r.classList.add('right'); answer(ok); });
    const T=it.type; let body='', audio=null;
    if(T==='tap'){ body=`<p class="note">👂 Listen and tap</p><div class="row"><button class="big c1" id="pl">🔊</button></div>${choices(optsFor(w),'img')}`; audio=()=>say(w.hz); }
    else if(T==='read'){ body=`<p class="note">📖 Read it and tap the picture (bonus: a miss costs no ❤️)</p><div class="hzbig">${w.hz}</div>${choices(optsFor(w),'img')}`; }
    else if(T==='mean'){ body=`<p class="note">👂 What does it mean?</p><div class="row"><button class="big c1" id="pl">🔊</button></div>${choices(optsFor(w),'en','wide')}`; audio=()=>say(w.hz); }
    else if(T==='reply'){ body=`${ctxHTML(w)}<p class="note">🙋 Pick your reply</p><div class="row"><button class="big c1" id="pl">🔊</button></div>${choices(optsFor(w,2),'hz','wide')}`; audio=()=>playItem(w,false); }
    else if(T==='build'){ const tp=tilePy(w), order=shuffle(w.tiles.map((t,k)=>k));
      body=`<p class="note">🧩 Build the sentence</p><div class="en">${w.en}</div><div class="row"><button class="big c1" id="pl">🔊</button></div>
       <div class="ans" id="ans"></div><div class="tiles">${order.map(k=>`<button class="tile" data-k="${k}">${w.tiles[k]}<small>${LANG.tones?tp[k]:''}</small></button>`).join('')}</div>`; audio=()=>say(w.hz); }
    else { body=`${ctxHTML(w)}${w.ctx?'<p class="note">🙋 Say your reply</p>':'<p class="note">🗣️ Say it</p>'}<div class="pic ${isSent(w)?'sm':''}">${w.img}</div><div class="en">${w.en}</div>
       <div class="row">${w.ctx?'<button class="big c1" id="pl">🔊</button>':''}<button class="big c4" id="mic">🎤 Say it</button><button class="big c5" id="pk">👆 Pick instead</button></div><div id="srstat" class="srstat"></div>`;
      if(w.ctx) audio=()=>playItem(w,false); }
    app.innerHTML=`<div class="card ch">${head}${body}<div class="msg" id="msg"></div></div>`;
    if($('#pl')) $('#pl').onclick=audio; wire();
    if(T==='build'){ const ans=[], A=$('#ans'), draw=()=>{ A.innerHTML=ans.map((k,p)=>`<button class="tile on" data-p="${p}">${w.tiles[k]}</button>`).join('')||'<span class="note">tap the words in order</span>';
        A.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{ if(done) return; const k=ans.splice(+b.dataset.p,1)[0]; app.querySelector(`.tiles [data-k="${k}"]`).disabled=false; draw(); }); };
      draw(); app.querySelectorAll('.tiles .tile').forEach(b=>b.onclick=()=>{ if(done) return; ans.push(+b.dataset.k); b.disabled=true; draw();
        if(ans.length===w.tiles.length){ const ok=ans.map(k=>w.tiles[k]).join('')===w.plain; A.classList.add(ok?'right':'wrong'); answer(ok); } }); }
    if(T==='say'){ micBtn(w, ok=>{ if(ok!==null) answer(ok); }, 'challenge');
      $('#pk').onclick=()=>{ if(done) return; if(cur) cur.finish(null,'left'); const box=document.createElement('div'); box.innerHTML=choices(optsFor(w),'hz','wide'); $('#msg').before(box); $('#pk').disabled=true; $('#mic').disabled=true; wire(); }; }
    timer(CH_T[T]); if(audio && !(IOS && T==='say')) audio(); }
  next(); }
function chEnd(L, mic, st, n){ stopGame(); const pct=Math.round(100*st.right/n), pass=st.lives>0 && pct>=80, pr=P(), b=pr.boss[L]=pr.boss[L]||{};
  b.best=Math.max(b.best||0, st.score); const first=pass && !pr.passed[L]; if(pass) pr.passed[L]=true; if(first) award(true,'Level '+L+' passed'); save(); header();
  const miss=[...new Map(st.missed.map(w=>[w.id,w])).values()];
  app.innerHTML=`<div class="card"><div class="pic">${pass?'🏆':'💪'}</div><h2>${pass?`Level ${L} Challenge passed!`:st.lives<=0?'Out of lives':'So close! You need 80%'}</h2>
   <div class="score">✔ ${st.right}/${n} (${pct}%) · ⭐ ${st.score} · best 🔥${st.best}</div>
   ${first&&LEVELS.includes(L+1)?`<h2>🔓 Level ${L+1} unlocked!</h2>`:''}
   ${miss.length?`<p class="note">These come back in Practice:</p><div class="miss">${miss.map(w=>`<div>${w.hz} ${pyHTML(w.py)} · ${w.en}</div>`).join('')}</div>`:''}
   <div class="row"><button class="big c1" id="ag">🔁 Again</button><button class="big c2" id="lv">🏆 Level</button></div></div>`;
  $('#ag').onclick=()=>challenge(L,mic); $('#lv').onclick=level; }
const wait = ms => new Promise(r=>setTimeout(r,ms));
function sayAsync(t){ return new Promise(r=>{ if(!('speechSynthesis' in window)) return r(); speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(t);
  u.lang=LANG.locale; if(zhVoice) u.voice=zhVoice; u.rate=.8; u.onend=u.onerror=()=>r(); speechSynthesis.speak(u); setTimeout(r,2500); }); }
let gameId=0; const stopGame=()=>{ gameId++; if(rainT) clearInterval(rainT); rainT=null; clearInterval(chTimer); };
function over(t, again, win){ app.innerHTML=`<div class="card"><div class="pic">${win?'🏆':'💪'}</div><h2>${t}</h2>
  <div class="row"><button class="big c1" id="ag">🔁 Again</button><button class="big c2" id="lv">🏆 Level</button></div></div>`;
  $('#ag').onclick=again; $('#lv').onclick=level; }
// Number Rain: numbers 0-10 fall; say one (mic) to pop it, or tap the one that was spoken (no mic)
// numsIn(text, LANG) lives in nums.js (digits, full-width, hanzi, homophones, pinyin, Hangul)
let rainT=null;
function rain(tap){ stopGame(); const g=gameId; let drops=[], pops=0, miss=0, speed=0.35, tick=0, spoken=null;
  if(!SR) tap=true;
  app.innerHTML=`<div class="card"><h2>🌧️ Number Rain ${tap?'(tap)':'(say it)'} · <span id="sc">0</span>/10 · <span id="lv">❤️❤️❤️</span></h2>
   <div id="sky" class="sky"></div><div class="row">${tap?'<button class="big c1" id="rp">🔊</button>':'<button class="big c4" id="mic">🎤 Listen</button>'}
   ${tap?'':'<button class="link" id="tp">Mic not working? Tap mode</button>'}</div><div class="msg" id="msg"></div><div id="srstat" class="srstat"></div></div>`;
  const sky=$('#sky'), H=()=>sky.clientHeight||360;
  const end=win=>{ stopGame(); if(cur) cur.finish(null,'left'); over(win?'🎉 Number Rain cleared!':'🌧️ 3 misses', ()=>rain(tap), win); };
  const pop=d=>{ d.el.classList.add('pop'); setTimeout(()=>d.el.remove(),300); drops=drops.filter(x=>x!==d); pops++; $('#sc').textContent=pops; ding(true); if(pops>=10) end(true); };
  const add=()=>{ const n=Math.floor(Math.random()*11), el=document.createElement('button'); el.className='drop'; el.textContent=n;
    el.style.left=(5+Math.random()*75)+'%'; sky.appendChild(el); const d={n,el,y:0}; drops.push(d);
    if(tap){ spoken=d; say(DIG[n]); el.onclick=()=>{ if(d===spoken) pop(d); else { miss++; $('#lv').textContent='❤️'.repeat(Math.max(0,3-miss)); ding(false); if(miss>=3) end(false); } }; } };
  rainT=setInterval(()=>{ if(g!==gameId) return; tick++;
    if(!drops.length || (!tap && tick%Math.max(40,120-pops*8)===0)) add();
    speed=0.35+pops*0.06;
    drops.slice().forEach(d=>{ d.y+=speed; d.el.style.top=d.y+'px';
      if(d.y>H()-60){ d.el.remove(); drops=drops.filter(x=>x!==d); miss++; $('#lv').textContent='❤️'.repeat(Math.max(0,3-miss)); if(miss>=3) end(false); } }); }, 30);
  if(tap){ $('#rp').onclick=()=>spoken&&say(DIG[spoken.n]); return; }
  $('#tp').onclick=()=>rain(true);
  const mic=$('#mic'); mic.onclick=()=>{ if(recState!=='idle') return; t0=Date.now(); status('tap'); hear(); };
  // continuous loop: one fresh recognizer per attempt (v10 iOS-safe listen()); any recognised number pops the matching drop
  const any={hz:'\u0000',py:'zzzz'};
  function hear(){ if(g!==gameId) return; mic.classList.add('listening'); mic.innerHTML='🎤 Listening…';
    listen(any,(ok,heard,alts)=>{ mic.classList.remove('listening'); mic.innerHTML='🎤 Listen'; if(g!==gameId) return;
      if(heard==='not-allowed'||heard==='service-not-allowed'||heard==='cutoff'){ $('#msg').innerHTML='<span class="no">Mic unavailable. Use tap mode.</span>'; return; }
      // first alternative that names a falling number wins; each number in it pops one matching drop
      let hit=false; for(const a of [].concat(alts&&alts.length?alts:[heard||''])){ const ns=numsIn(a,LANG);
        ns.forEach(n=>{ const d=drops.find(x=>x.n===n); if(d){ pop(d); hit=true; } }); if(hit) break; }
      if(heard && heard!=='no-speech') $('#msg').textContent='heard: '+heard;
      if(g===gameId) setTimeout(hear, 150); }); } }
$('#homeBtn').onclick=()=>{ try{speechSynthesis.cancel();}catch(e){} home(); };
setLang('zh');

window.__deck = { pickQ, resetDecks, withReview, wordsOf, P };
