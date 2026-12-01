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
    ok(await p.$eval('footer', e => e.textContent.trim()) === 'v 19', `${name}: footer v 19`);
    ok(await ev(() => App.S.prog.p1_zh.w['猫'].say.box === 3), `${name}: existing L1 progress kept`);
    ok(await ev(() => !!App.S.prog.p1_zh.pet && Array.isArray(App.S.prog.p1_zh.stk)), `${name}: old progress gets pet + sticker defaults`);
    // v16 panda: egg at low stars
    ok((await p.$eval('#pet', e => e.textContent)).includes('🥚'), `${name}: panda starts as egg`);
    // v16 Characters: 猫 (3 say stars) unlocked, 0-star words locked
    ok(await ev(() => charOpen(WORDS.find(w => w.id === '猫')) && !charOpen(WORDS.find(w => w.id === '狗'))), `${name}: character unlocks at 2+ stars only`);
    ok((await p.$eval('#mChars', e => e.textContent)).includes('1 unlocked'), `${name}: Home shows Characters count`);
    await p.click('#mChars'); await sleep(300);
    ok((await p.$$('.cw')).length === 1, `${name}: Characters screen lists unlocked words`); await home('Characters');
    await p.click('#mChars'); await sleep(200); await p.click('#cM'); await sleep(300);
    ok(await p.$eval('.cq', e => e.textContent) === '猫' && (await p.$$('.choice')).length === 4, `${name}: Match shows character + 4 pictures`);
    await p.click('.choice[data-id="猫"]'); await sleep(300);
    ok(await ev(() => App.S.prog.p1_zh.w['猫'].read.box === 1) && !!(await p.$('.choice.right')), `${name}: Match correct -> read star`); await home('Match');
    await p.click('#mChars'); await sleep(200); await p.click('#cP'); await sleep(300);
    const hzs = await p.$$eval('.choice.hzc', bs => bs.map(b => b.textContent));
    ok(hzs.length === 4 && hzs.includes('猫') && new Set(hzs).size === 4, `${name}: Pick shows 4 characters (${hzs.join(' ')})`);
    await p.click('.choice[data-id="猫"]'); await sleep(300);
    ok(await ev(() => App.S.prog.p1_zh.w['猫'].read.box === 2), `${name}: Pick correct -> read star`);
    ok(await ev(() => lookAlikes(WORDS.find(w => w.id === '妈妈')).some(x => /[女她好姐妹奶]/.test(x.plain))), `${name}: look-alikes share components (妈妈 -> ${await ev(() => lookAlikes(WORDS.find(w => w.id === '妈妈')).map(x => x.plain).join(' '))})`);
    await home('Pick');
    await p.click('#mChars'); await sleep(200); await p.click('#cT');
    let hw = false; for (let t = 0; t < 40 && !hw; t++) { await sleep(250); hw = await ev(() => !!window.HanziWriter && !!document.querySelector('#hw svg')); }
    if (!hw) { await ev(() => { window.HanziWriter = { create: () => ({ quiz() {}, cancelQuiz() {}, animateCharacter() {} }) }; }); console.log('     (Hanzi Writer CDN unreachable: mocked)'); }
    ok(hw || await ev(() => !!window.HanziWriter), `${name}: Hanzi Writer loads for Trace${hw ? ' (CDN, svg drawn)' : ' (mock)'}`); await home('Trace');
    // stickers: 10 answers -> 1 sticker + confetti
    const s0 = await ev(() => App.S.prog.p1_zh.stk.length);
    await ev(() => { for (let i = 0; i < 10; i++) mark('狗', 'hear', true); });
    ok(await ev(() => App.S.prog.p1_zh.stk.length) === s0 + 1 && !!(await p.$('.fx')), `${name}: sticker + confetti after 10 answers`);
    ok(await ev(() => App.S.prog.p1_zh.pet.last === dayNo() && App.S.prog.p1_zh.pet.streak >= 1), `${name}: panda fed today`);
    await sleep(2700); await home('stickers');
    ok(await ev(() => WORDS.length) > 500, `${name}: items loaded (${await ev(() => WORDS.length)})`);
    // Learn / Practice / Listen & tap / Play Together / Level on L1
    for (const [btn, label] of [['#mLearn', 'Learn'], ['#mPrac', 'Practice'], ['#mHear', 'Listen & tap'], ['#mPlay', 'Play Together']]) {
      await p.click(btn); await sleep(200); await p.click('.theme[data-id="num"]'); await sleep(400); await home(label); }
    // v19 auto-advance: correct say goes to the next word; a miss stays; Pause stops the flow; arrows still work
    await p.click('#mLearn'); await sleep(200); await p.click('.theme[data-id="num"]'); await sleep(400);
    ok(!!(await p.$('#mic')) && !!(await p.$('#flowBtn')) && !!(await p.$('#next')), `${name}: Learn has Say it, Pause, and arrows`);
    const hz0 = await ev(() => window.drill.hz);
    await ev(() => window.drill.answer(true));
    await sleep(1300);
    const hz1 = await ev(() => window.drill && window.drill.hz);
    ok(hz1 && hz1 !== hz0, `${name}: Learn auto-advances after correct (${hz0} → ${hz1})`);
    await ev(() => window.drill.answer(false));
    await sleep(500);
    ok(await p.evaluate(h => window.drill.hz === h, hz1), `${name}: Learn stays on the same word after a miss`);
    await ev(() => window.drill.answer(true));
    await p.click('#flowBtn'); await sleep(200);
    ok((await p.$eval('#flowBtn', e => e.textContent)).includes('Continue'), `${name}: Pause becomes Continue`);
    await sleep(1300);
    ok(await p.evaluate(h => window.drill.hz === h, hz1), `${name}: Pause stops Learn auto-advance`);
    const nLearn = await ev(() => window.drill.n);
    await p.click('#next'); await sleep(300);
    ok(await p.evaluate((n,h) => window.drill.n !== n || window.drill.hz !== h, nLearn, hz1), `${name}: Learn arrow still works after pause`);
    await home('Learn auto-advance');
    await p.click('#mPrac'); await sleep(200); await p.click('.theme[data-id="num"]'); await sleep(400);
    ok(!!(await p.$('#mic')) && !!(await p.$('#skip')) && !!(await p.$('#flowBtn')), `${name}: Practice has Say it, skip, and Pause`);
    const pid = await ev(() => window.drill.id), pn = await ev(() => window.drill.n);
    await ev(() => window.drill.answer(false));
    await sleep(500);
    ok(await p.evaluate((id,n) => window.drill.id === id && window.drill.n === n, pid, pn), `${name}: Practice stays on a miss`);
    await ev(() => window.drill.answer(true));
    await sleep(1300);
    ok(await p.evaluate(n => window.drill.n > n, pn), `${name}: Practice auto-advances after correct`);
    await home('Practice auto-advance');
    await p.click('#mHear'); await sleep(200); await p.click('.theme[data-id="num"]'); await sleep(400);
    ok(!!(await p.$('#flowBtn')), `${name}: Listen & tap has Pause`);
    const hid = await ev(() => window.drill.id), hn = await ev(() => window.drill.n);
    await p.click('.choice[data-id="'+hid+'"]');
    await sleep(300);
    await p.click('#flowBtn'); await sleep(200);
    await sleep(1500);
    ok(await p.evaluate((id,n) => window.drill.id === id && window.drill.n === n, hid, hn), `${name}: Pause stops Listen & tap auto-advance`);
    await p.click('#flowBtn'); await sleep(1500);
    ok(await p.evaluate(n => window.drill.n > n, hn), `${name}: Continue resumes Listen & tap`);
    await home('Listen & tap auto-advance');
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
    ok(await ev(() => App.S.prog.p1_zh.stk.some(x => x.g && x.w === 'Level 2 passed')), `${name}: gold sticker for level passed`);
    ok(built > 0 || !types.includes('build'), `${name}: sentence tiles built correctly x${built}`);
    // a missed item lost stars
    ok(await ev(() => Object.values(App.S.prog.p1_zh.w).some(w => (w.hear || {}).box === 1)), `${name}: missed item stars reduced`);
    await home('Challenge result');
    // dedicated tile test on a known phrase
    await ev(() => { const w = WORDS.find(x => x.id === '我会说一点儿汉语'); window.__ch = null; });
    ok(await ev(() => { const w = WORDS.find(x => x.id === '我会说一点儿汉语'); return tilePy(w).join('|') === 'wǒ|huì|shuō|yì diǎnr|Hàn yǔ'; }), `${name}: tile pinyin aligned (erhua)`);
    await p.click('#mLvl'); await sleep(300); await p.click('#ch'); await sleep(200); await home('Challenge start');
    ok((await p.$eval('#pet', e => e.textContent)).includes('🐼'), `${name}: panda grew from egg (stage ${await ev(() => petStage())})`);
    await ev(() => { const pt = App.S.prog.p1_zh.pet; pt.last = dayNo() - 1; pt.streak = 6; feed(); App.save(); });
    ok(await ev(() => App.S.prog.p1_zh.stk.some(x => x.g && x.w === '7-day streak')), `${name}: gold sticker for 7-day streak`);
    await ev(() => { App.S.prog.p1_zh.pet.last = dayNo() - 3; App.save(); App.home(); });
    ok(!!(await p.$('.petimg.zz')) && (await p.$eval('#pet', e => e.textContent)).includes('missed you'), `${name}: panda sleepy (not gone) after missed days`);
    await sleep(2700); await p.click('#mStk'); await sleep(300);
    const nst = await ev(() => App.S.prog.p1_zh.stk.length);
    ok((await p.$$('.stk:not(.empty)')).length === nst && (await p.$$('.stk.empty')).length > 0 && (await p.$$('.stk.gold')).length >= 2, `${name}: Sticker Book grid (${nst} stickers + empty slots)`);
    await home('Sticker Book');
    await p.click('#mLang'); await sleep(200); await p.click('.lang[data-l="ko"]'); await sleep(300);
    await p.click('#mLvl'); await sleep(300); ok(!!(await p.$('#ch')), `${name}: Korean Level screen uses the same Challenge`); await home('Korean Level');
    await p.screenshot({ path: `/tmp/pt/e2e-${name}.png` });
    ok(errs.length === 0, `${name}: no JS errors ${errs.slice(0, 3).join(' | ')}`);
    await p.close();
  }
  await b.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
