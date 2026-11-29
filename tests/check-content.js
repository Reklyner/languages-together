// node tests/check-content.js : Mandarin content checks (ids, pinyin alignment, tiles only use words taught at that level or earlier)
global.window = {}; global.LANGS = window.LANGS = {};
['words-zh.js','zh-l2.js','zh-l3.js','zh-l4.js','zh-l5.js','zh-l6.js'].forEach(f=>require('../'+f));
const zh = LANGS.zh, PUN = /^[，。！？、]$/;
// syllables per char: 儿 after a syllable ending in r (erhua) takes none
const align = (plain, py) => { const sy = py.split(' '), out = []; let k = 0;
  for (const c of plain) { if (c==='儿' && k>0 && /r$/.test(sy[k-1]) && !/^(ér|er)$/.test(sy[k-1])) { out.push(''); continue; } out.push(sy[k++]); }
  return k === sy.length && out.every(x=>x!==undefined) ? out : null; };
let fail = 0, ids = {}; const bad = m => { fail++; console.log('FAIL', m); };
const vocab = {}; const dump = [];
zh.themes.forEach(t => { if (!t.kind) t.words.forEach(w => { if (vocab[w[0]]) bad('dup vocab '+w[0]); vocab[w[0]] = t.level||1; }); });
const counts = {};
zh.themes.forEach(t => { const L = t.level||1, c = counts[L] = counts[L] || {words:0, phrases:0, dialogues:0};
  const lines = t.kind==='dlg' ? t.words.flat() : t.words;
  if (t.kind==='dlg') c.dialogues += t.words.length; else if (t.kind) c.phrases += t.words.length; else c.words += t.words.length;
  t.words.forEach(e => { const id = t.kind==='dlg' ? 'd:'+e[e.length-1][0].replace(/ |[，。！？、]/g,'') : e[0].replace(/ |[，。！？、]/g,'');
    if (ids[id]) bad('dup id '+id); ids[id] = 1; });
  lines.forEach(([hz, py, en]) => { const toks = hz.split(' ').filter(Boolean), tiles = toks.filter(x=>!PUN.test(x)), plain = tiles.join('');
    if (!en) bad('no english '+hz);
    if (/[a-zA-Z]/.test(plain) || /[，。！？]/.test(plain)) bad('bad hz '+hz);
    if (!align(plain, py)) bad('pinyin align '+hz+' / '+py);
    if (t.kind) tiles.forEach(x => { if (!vocab[x]) bad(`L${L} tile not vocab: ${x} in ${hz}`); else if (vocab[x] > L) bad(`L${L} tile from later level L${vocab[x]}: ${x} in ${hz}`); });
    dump.push(plain+'\t'+py); }); });
require('fs').writeFileSync('/tmp/zh-py.tsv', dump.join('\n'));
console.log(JSON.stringify(counts)); console.log(fail ? fail+' failures' : 'content OK'); process.exit(fail?1:0);
