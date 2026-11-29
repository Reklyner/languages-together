// node tests/e2e.js [url]  (needs puppeteer-core: NODE_PATH=/tmp/pt/node_modules). Stubs Firebase sync, seeds a local user.
const puppeteer = require('puppeteer-core');
const URL = process.argv[2] || 'http://localhost:8765/';
const UAS = { desktop: null, ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  for (const [name, ua] of Object.entries(UAS)) {
    const ctx = b.createBrowserContext ? await b.createBrowserContext() : await b.createIncognitoBrowserContext(); const p = await ctx.newPage(); const errs = [];
    if (ua) { await p.setUserAgent(ua); await p.setViewport({ width: 820, height: 1180, isMobile: true, hasTouch: true }); }
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.setRequestInterception(true);
    p.on('request', r => r.url().includes('sync.js') ? r.respond({ contentType: 'text/javascript', body: 'window.signedIn=true; App.home();' }) : r.continue());
    // seed: one user with pre-v15 Level 1 progress (cat = 3 stars say)
    await p.evaluateOnNewDocument(() => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', 1);
      localStorage.setItem('mandarin-family-v1', JSON.stringify({ cur: 0, profiles: [{ name: 'Rob', av: '🧔', id: 'p1', lang: 'zh' }], prog: { p1_zh: { w: { '猫': { say: { box: 3, due: 0 } } }, passed: {}, boss: {} } } })); } });
    await p.goto(URL, { waitUntil: 'networkidle0' });
    const home = async (from) => { await p.click('#homeBtn'); await sleep(300); ok(!!(await p.$('#mLearn')), `${name}: Home works from ${from}`); };
    const ev = f => p.evaluate(f);
    ok(await p.$eval('footer', e => e.textContent.trim()) === 'v 15', `${name}: footer v 15`);
    ok(await ev(() => App.S.prog.p1_zh.w['猫'].say.box === 3), `${name}: existing L1 progress kept`);
    ok(await ev(() => WORDS.length) > 500, `${name}: items loaded (${await ev(() => WORDS.length)})`);
    // Learn / Practice / Listen & tap / Play Together / Level on L1
    for (const [btn, label] of [['#mLearn', 'Learn'], ['#mPrac', 'Practice'], ['#mHear', 'Listen & tap'], ['#mPlay', 'Play Together']]) {
      await p.click(btn); await sleep(200); await p.click('.theme[data-id="num"]'); await sleep(400); await home(label); }
    await p.click('#mLvl'); await sleep(300);
    ok(await p.$eval('#ch', e => e.disabled), `${name}: L1 challenge locked before 80%`);
    await p.click('#rain'); await sleep(500); ok(!!(await p.$('#sky')), `${name}: Number Rain still available`); await home('Number Rain');
    // pass L1 -> Level 2 appears, Phrases/Conversation locked until vocab learned
    await ev(() => { App.S.prog.p1_zh.passed[1] = true; App.save(); App.home(); });
    ok((await p.$eval('#mLvl', e => e.textContent)).includes('Level 2'), `${name}: Level 2 unlocked after L1 passed`);
    await p.click('#mLearn'); await sleep(200);
    ok(await p.$eval('.theme[data-id="z2s"]', e => e.dataset.lk === '1'), `${name}: L2 Phrases locked before vocab`);
    await p.click('.theme[data-id="z2s"]'); await sleep(200);
    ok((await p.$eval('#msg', e => e.textContent)).includes('Learn the words first'), `${name}: lock hint shown`);
    await ev(() => { WORDS.filter(w => w.level === 2 && !w.kind).forEach(w => App.S.prog.p1_zh.w[w.id] = { say: { box: 2, due: 0 }, hear: { box: 2, due: 0 } }); App.save(); App.home(); });
    await p.click('#mLearn'); await sleep(200);
    ok(await p.$eval('.theme[data-id="z2s"]', e => e.dataset.lk === ''), `${name}: L2 Phrases unlocked after vocab`);
    await p.click('.theme[data-id="z2d"]'); await sleep(400); ok(!!(await p.$('.dlg')), `${name}: dialogue Learn card shows lines`); await home('Learn dialogue');
    await p.click('#mHear'); await sleep(200); await p.click('.theme[data-id="z2d"]'); await sleep(600);
    ok((await p.$$('.choice')).length >= 3, `${name}: Listen & tap dialogue reply choices`); await home('Listen & tap dialogue');
    await p.click('#mPrac'); await sleep(200); await p.click('.theme[data-id="z2s"]'); await sleep(400); ok(!!(await p.$('#mic')), `${name}: Practice phrase`); await home('Practice phrase');
    // all L2 topics to 2 stars -> challenge unlocks; run it tap-only answering correctly
    await ev(() => { WORDS.filter(w => w.level === 2).forEach(w => App.S.prog.p1_zh.w[w.id] = { say: { box: 2, due: 0 }, hear: { box: 2, due: 0 } }); App.save(); App.home(); });
    await p.click('#mLvl'); await sleep(300);
    ok(!(await p.$eval('#ch', e => e.disabled)), `${name}: L2 challenge unlocked at 80%`);
    await p.click('#ch'); await sleep(200); await p.click('#m0'); await sleep(400);
    const types = await ev(() => window.__ch.map(i => i.type)); const lv = await ev(() => window.__ch.map(i => i.w.level));
    ok(types.length === 20 && lv.some(l => l < 2), `${name}: 20 items, mixes earlier levels (${[...new Set(types)].join(',')})`);
    let built = 0, missOne = true;
    for (let i = 0; i < 20; i++) {
      const it = await p.evaluate(k => ({ id: window.__ch[k].w.id, n: window.__ch[k].w.tiles.length }), i);
      if (await p.$('.tiles')) { const order = await p.$$eval('.tiles .tile', bs => bs.map(b => +b.dataset.k));
        if (missOne && i > 2) { missOne = false; for (const k of order) await p.click(`.tiles [data-k="${k}"]`); }  // shuffled order (may be wrong)
        else { for (let k = 0; k < it.n; k++) await p.click(`.tiles [data-k="${k}"]`); built++; }
      } else if (missOne && i === 1) { missOne = false; await p.evaluate(id => [...document.querySelectorAll('.choice[data-id]')].find(b => b.dataset.id !== id).click(), it.id); }
      else await p.evaluate(id => [...document.querySelectorAll('.choice[data-id]')].find(b => b.dataset.id === id).click(), it.id);
      await sleep(2800);
    }
    const res = await p.$eval('.card', e => e.textContent);
    ok(res.includes('passed'), `${name}: challenge finished and passed (${res.match(/✔ \d+\/20 \(\d+%\)/)})`);
    ok(await ev(() => App.S.prog.p1_zh.passed[2] === true), `${name}: Level 2 marked complete`);
    ok(built > 0 || !types.includes('build'), `${name}: sentence tiles built correctly x${built}`);
    // a missed item lost stars
    ok(await ev(() => Object.values(App.S.prog.p1_zh.w).some(w => (w.hear || {}).box === 1)), `${name}: missed item stars reduced`);
    await home('Challenge result');
    // dedicated tile test on a known phrase
    await ev(() => { const w = WORDS.find(x => x.id === '我会说一点儿汉语'); window.__ch = null; });
    ok(await ev(() => { const w = WORDS.find(x => x.id === '我会说一点儿汉语'); return tilePy(w).join('|') === 'wǒ|huì|shuō|yì diǎnr|Hàn yǔ'; }), `${name}: tile pinyin aligned (erhua)`);
    await p.click('#mLvl'); await sleep(300); await p.click('#ch'); await sleep(200); await home('Challenge start');
    await p.click('#mLang'); await sleep(200); await p.click('.lang[data-l="ko"]'); await sleep(300);
    await p.click('#mLvl'); await sleep(300); ok(!!(await p.$('#ch')), `${name}: Korean Level screen uses the same Challenge`); await home('Korean Level');
    await p.screenshot({ path: `/tmp/pt/e2e-${name}.png` });
    ok(errs.length === 0, `${name}: no JS errors ${errs.slice(0, 3).join(' | ')}`);
    await p.close();
  }
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
