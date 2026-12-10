// node tests/check-deck.js : Listen & tap / Practice decks cover every word before repeating, and are roughly even on the first pass.
const mem = {};
global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
global.document = {
  querySelector: () => ({ textContent: '', lang: '' }),
  getElementById: () => null,
  documentElement: { lang: '' },
};
global.window = global;
global.speechSynthesis = { getVoices: () => [], cancel() {}, speak() {} };
['words-zh.js','zh-l2.js','zh-l3.js','zh-l4.js','zh-l5.js','zh-l6.js','words-ko.js','nums.js','homophones-zh.js','heard.js','app.js'].forEach(f => require('../' + f));

let fail = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };

// food topic, level 1: no review words
const { pickQ, resetDecks, withReview, wordsOf, P } = window.__deck;
App.S.profiles=[{name:'Rob',av:'🧔',id:'p1',lang:'zh'}]; App.S.cur=0;
const food = wordsOf('food');
const names = food.map(w => w.hz);
ok(names.includes('鸡蛋') && names.includes('西瓜') && names.includes('水') && names.includes('面条'), `food topic has ${names.join(' ')}`);

function simulate(tid, d, rounds, key){
  resetDecks();
  const pool = withReview(wordsOf(tid), tid);
  const seq = [];
  const n = pool.length;
  for (let i = 0; i < n * rounds; i++) seq.push(pickQ(pool, d, key).w.id);
  return { pool, seq, n };
}

function firstPassCoverage(seq, ids){
  const seen = new Set();
  for (let i = 0; i < ids.length; i++) seen.add(seq[i]);
  return ids.every(id => seen.has(id)) && seen.size === ids.length;
}
function adjacentRepeats(seq){
  let n = 0;
  for (let i = 1; i < seq.length; i++) if (seq[i] === seq[i - 1]) n++;
  return n;
}

for (const [label, d, key] of [['Listen & tap', 'hear', 'hear:food'], ['Practice', 'say', 'say:food']]) {
  const { pool, seq, n } = simulate('food', d, 1, key);
  const ids = [...new Set(pool.map(w => w.id))];
  const counts = {};
  seq.forEach(id => counts[id] = (counts[id] || 0) + 1);
  const vals = ids.map(id => counts[id] || 0);
  ok(firstPassCoverage(seq, ids), `${label}: first pass includes every food word (${seq.map(id => pool.find(w => w.id === id).hz).join(' ')})`);
  ok(vals.every(v => v === 1), `${label}: first pass shows each word once (${vals.join(',')})`);
  ok(adjacentRepeats(seq) === 0, `${label}: no back-to-back repeats on first pass`);
}

// many first-passes across fresh sessions: each word's share should be about 1/n
const trials = 400;
const tally = {};
food.forEach(w => tally[w.id] = 0);
for (let t = 0; t < trials; t++) {
  resetDecks();
  const pool = withReview(wordsOf('food'), 'food');
  for (let i = 0; i < pool.length; i++) tally[pickQ(pool, 'hear', 'hear:food').w.id]++;
}
const shares = food.map(w => tally[w.id] / (trials * food.length));
const expect = 1 / food.length;
const worst = Math.max(...shares.map(s => Math.abs(s - expect)));
ok(worst < 0.03, `across ${trials} sessions, first-pass share is even (expect ${(expect*100).toFixed(1)}%, worst deviation ${(worst*100).toFixed(1)}%: ${food.map((w,i)=>w.hz+' '+(shares[i]*100).toFixed(1)+'%').join(', ')})`);

// later rounds: every word still appears at least once per round, low-star words appear more, no immediate repeats
resetDecks();
const pool = withReview(wordsOf('food'), 'food');
// give 苹果 and 香蕉 high listen stars; leave 鸡蛋 at 0
const prog = P();
prog.w['苹果'] = { hear: { box: 3, due: 0 } };
prog.w['香蕉'] = { hear: { box: 3, due: 0 } };
const seq2 = [];
for (let i = 0; i < pool.length * 4; i++) seq2.push(pickQ(pool, 'hear', 'hear:food').w.id);
ok(adjacentRepeats(seq2) === 0, 'later rounds: no back-to-back repeats');
// split into rounds by scanning coverage windows of unique counts is messy because later rounds have extras.
// Check: in the whole sequence after the first pass, each word appears, and 鸡蛋 (0 stars) appears more than 苹果 (3 stars).
const after = seq2.slice(pool.length);
const c = id => after.filter(x => x === id).length;
const ids = [...new Set(pool.map(w => w.id))];
ok(ids.every(id => after.includes(id)), 'later rounds still cover every food word');
ok(c('鸡蛋') > c('苹果'), `later rounds favour fewer stars (鸡蛋 ${c('鸡蛋')} vs 苹果 ${c('苹果')})`);

// old bias reproduction is not required; document the cause by checking we no longer lock to the first 4
const first4 = new Set(food.slice(0, 4).map(w => w.id));
resetDecks();
const seen = new Set();
const p2 = withReview(wordsOf('food'), 'food');
for (let i = 0; i < p2.length; i++) seen.add(pickQ(p2, 'hear', 'hear:food').w.id);
ok([...seen].some(id => !first4.has(id)), 'first pass is not limited to the first four food words');

console.log(fail ? fail + ' failed' : 'deck OK');
process.exit(fail ? 1 : 0);
