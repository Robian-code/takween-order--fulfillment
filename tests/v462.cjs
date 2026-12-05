/* v4.6.2 · what the click test of every button found (three click-test passes over every page, tool, role and the
 * Executive file, on synthetic data). Checked here, on real clicks:
 *   1. a click on a chart that filters applies the filter with no error (a mouse click on the canvas, several charts);
 *   2. the header: no control past the right edge at 1280, 1440, 1920 px or on a phone; the slicer bar right below it;
 *   3. the email with the Volume on FP weight: FP weight in the subject and the opening line, no HO / WR product names;
 *      under HO/WR as before;
 *   4. Restore with a damaged or wrong file: a plain message, nothing restored, the data as it was;
 *   5. an order added by hand on the stand-up is listed (with its remove button) even when it is not a large miss;
 *   6. "Clear all data" says the masters and settings stay; 7. Analyze's total bar is at most a full bar;
 *   8. a second sales file: another report is added at first (and the review says why), a fresh export of the same
 *      report replaces the overlapping dates at first, a file loaded before the columns were recorded counts as another.
 * Run:  node build.mjs && node tests/v462.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v462 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v462-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

(async () => {
  console.log('v4.6.2 — the click test\'s findings');
  make(TMP, 9000);
  fs.writeFileSync(path.join(TMP, 'broken-backup.json'), '{"app":"4.6.1","data":{"v":3,"rows":[[1,2,3]],"broken"');
  fs.writeFileSync(path.join(TMP, 'not-a-backup.csv'), 'SECRET-LOOKING-HEADER,Customer\nL8,Al Noor\n');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [], dialogs = [];
  const open = async (vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1440, height: 1000 } }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    p.on('dialog', (d) => { dialogs.push(d.message()); d.type() === 'confirm' && /Remove all loaded rows/.test(d.message()) ? d.dismiss() : d.accept(); });
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1100); };
    /* upload; on each dialog press the main button, except: stop at a title, or (onReview) read the sales review first */
    const upload = async (f, o) => { o = o || {}; await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); const seen = [];
      for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; const t = await p.evaluate(() => document.querySelector('#modalRoot .modal h3').textContent); seen.push(t);
        if (o.onReview && /^Review — /.test(t) && await p.$('#gAct')) { const r = await o.onReview(); if (r === 'cancel') { await p.click('#modalRoot .modal .mfoot .btn'); await sleep(500); return seen; } }
        await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1300); return seen; };
    return { ctx, p, go, upload }; };
  const A = await open(), p = A.p;
  await A.upload('compiled-data-synthetic.xlsx'); await A.upload('item-master-synthetic.csv'); await A.upload('customer-master-synthetic.csv');

  console.log('\n1. A click on a chart that filters');
  const chartClick = async (page, id, dim) => { await A.go(page); await p.evaluate(() => { const S = window.__T.S; Object.keys(S.f).forEach((k) => { if (Array.isArray(S.f[k])) S.f[k] = []; }); window.__T2.renderPage(); }); await sleep(900);
    await p.evaluate((id) => { const c = document.getElementById(id); if (c) c.scrollIntoView({ block: 'center' }); }, id); await sleep(400);
    const pt = await p.evaluate((id) => { const cv = document.getElementById(id), ch = cv && window.Chart && Chart.getChart(cv); if (!ch) return null; const el = ch.getDatasetMeta(0).data[0], r = cv.getBoundingClientRect(), pr = el.getProps(['x', 'y', 'base', 'width', 'height'], true);
      const x = ch.options.indexAxis === 'y' ? (pr.x + pr.base) / 2 : pr.x, y = ch.options.indexAxis === 'y' ? pr.y : (pr.y + pr.base) / 2; return { x: r.left + x, y: r.top + y, label: ch.data.labels[0] }; }, id);
    if (!pt) return { ok: false, why: 'no chart ' + id };
    const e0 = errs.length; await p.mouse.move(pt.x, pt.y); await sleep(150); await p.mouse.down(); await p.mouse.up(); await sleep(1200);
    const f = await p.evaluate((dim) => (window.__T.S.f[dim] || []).slice(), dim);
    return { ok: errs.length === e0 && f.length === 1 && f[0] === pt.label, label: pt.label, filter: f, err: errs.slice(e0, e0 + 1)[0] }; };
  for (const [page, id, dim] of [['overview', 'oCat', 'c'], ['channel', 'cDisp', 'ch'], ['channel', 'cFul', 'ch']]) {
    const r = await chartClick(page, id, dim); check('a mouse click on ' + page + ' › ' + id + ' filters on "' + r.label + '" with no error', r.ok, JSON.stringify(r)); }
  { const r = await p.evaluate(() => { const all = Object.values(Chart.instances || {}); const w = all.filter((c) => c.config.options && c.config.options.onClick); return { charts: all.length, withClick: w.length, deferred: w.filter((c) => c.config.options.onClick._mkd).length }; });
    check('every chart on the page with a click action runs it after Chart.js has finished with the click', r.withClick > 0 && r.deferred === r.withClick, JSON.stringify(r)); }
  await p.evaluate(() => { const S = window.__T.S; Object.keys(S.f).forEach((k) => { if (Array.isArray(S.f[k])) S.f[k] = []; }); window.__T2.renderPage(); });

  console.log('\n2. The header');
  for (const w of [1280, 1440, 1920, 390]) {
    const X = await open({ width: w, height: 900 });
    const r = await X.p.evaluate(() => { const a = document.querySelector('.appbar'), s = document.querySelector('.slicebar').getBoundingClientRect(), kids = [...a.querySelectorAll('button,select,label,input')].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden'); const ab = a.getBoundingClientRect();
      return { out: kids.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.width === 0 && e.tagName !== 'INPUT'; }).map((e) => (e.id || e.textContent).trim().slice(0, 16)), h: Math.round(ab.height), gap: Math.round(s.top - ab.bottom), title: Math.round(a.querySelector('h1').getBoundingClientRect().width), sw: document.documentElement.scrollWidth - innerWidth }; });
    check('at ' + w + ' px every header control is inside the window, the title shows, the slicer bar sits right below the header', !r.out.length && r.title > 40 && Math.abs(r.gap) <= 1 && r.sw <= 1, JSON.stringify(r));
    await X.ctx.close(); }
  { const X = await open({ width: 1440, height: 700 }); await X.p.evaluate(() => { const f = document.getElementById('btnFit'); if (document.documentElement.classList.contains('fit') && f) f.click(); }); await sleep(500);
    await X.upload('compiled-data-synthetic.xlsx'); await X.go('overview'); await X.p.evaluate(() => window.scrollTo(0, 900)); await sleep(500);
    const r = await X.p.evaluate(() => ({ fit: document.documentElement.classList.contains('fit'), a: Math.round(document.querySelector('.appbar').getBoundingClientRect().bottom), s: Math.round(document.querySelector('.slicebar').getBoundingClientRect().top), y: Math.round(scrollY) }));
    check('Classic layout, scrolled: the slicer bar sticks right below the two-line header, not under it', !r.fit && r.y > 100 && Math.abs(r.s - r.a) <= 1, JSON.stringify(r)); await X.ctx.close(); }
  /* every slicer's list on a phone (found by the full gate run: with the header on three lines the lower slicers' lists ran
     off the bottom of the screen), in Light and in Glass; on a laptop the list still opens below its button as before */
  /* a theme change plays a circle reveal (a view transition): while it runs every click goes to the page itself, so the lists
     are probed once it has ended (found by GitHub's run of v4.9.0: on its slower machine the reveal outlasted the old fixed waits) */
  const revealDone = () => p.waitForFunction(() => !document.getAnimations().some((a) => a.effect && /view-transition/.test(a.effect.pseudoElement || '') && a.playState !== 'finished'), null, { timeout: 30000, polling: 100 }).then(() => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
  const ddAll = async () => { const ids = await p.evaluate(() => [...document.querySelectorAll('.slicebar .dd[data-dim] .ddbtn')].filter((b) => b.offsetParent && !b.disabled).map((b) => b.closest('.dd').getAttribute('data-dim')));
    const res = [];
    for (const id of ids) { await p.evaluate((id) => { const b = document.querySelector('.slicebar .dd[data-dim="' + id + '"] .ddbtn'); b.scrollIntoView({ block: 'nearest' }); b.click(); }, id); await sleep(250);
      res.push(await p.evaluate((id) => { const d = document.querySelector('.ddpop'); if (!d) return { id, pop: false }; const r = d.getBoundingClientRect(), hb = document.querySelector('.appbar').getBoundingClientRect(), bt = d.parentNode.querySelector('.ddbtn').getBoundingClientRect();
        const pts = [[r.left + 12, r.top + 12], [r.left + r.width / 2, r.top + r.height / 2], [r.right - 12, r.bottom - 12]].map(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && d.contains(e); });
        return { id, pop: true, top: Math.round(r.top), bottom: Math.round(r.bottom), hdr: Math.round(hb.bottom), vh: innerHeight, below: r.top >= bt.bottom - 1, opts: d.querySelectorAll('.ddopt').length, hit: pts.every(Boolean) }; }, id));
      await p.keyboard.press('Escape'); await sleep(150); }
    return res; };
  { await A.go('overview'); await sleep(500);
    for (const th of ['light', 'glass']) { await p.setViewportSize({ width: 1440, height: 1000 }); await sleep(500); await p.selectOption('#optTheme', th); await revealDone(); await sleep(300); await p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
      const opened = await p.evaluate(() => { const t = document.querySelector('.flt-toggle'), s = document.getElementById('slicebar'); if (t && !s.classList.contains('open')) { t.click(); return true; } return false; }); await sleep(400);
      const r = await ddAll(), bad = r.filter((x) => !x.pop || x.top < x.hdr - 1 || x.bottom > x.vh + 1 || !x.hit || !x.opts);
      check('phone (390 px), ' + th + ': every slicer\'s list (' + r.length + ') opens fully inside the window, below the header, its options take the clicks', r.length >= 10 && !bad.length, JSON.stringify(bad.length ? bad.slice(0, 3) : r.filter((x) => !x.below).map((x) => x.id + '↑')));
      if (opened) await p.evaluate(() => { const t = document.querySelector('.flt-toggle'); if (t) t.click(); }); await sleep(300); }
    await p.setViewportSize({ width: 1440, height: 1000 }); await sleep(900); await p.selectOption('#optTheme', 'light'); await revealDone(); await sleep(900);
    const r = await ddAll(), bad = r.filter((x) => !x.pop || !x.below || x.bottom > x.vh + 1 || !x.hit);
    check('laptop (1440 px): every slicer\'s list (' + r.length + ') opens below its button as before', r.length >= 10 && !bad.length, JSON.stringify(bad.slice(0, 3))); }

  console.log('\n3. The email and the Volume');
  const email = async () => { await A.go('overview'); await p.click('#btnEmail'); await p.waitForSelector('#modalRoot .ebmodal'); await sleep(1500);
    const r = await p.evaluate(() => { const L = window.__ebLast(), txt = L.blocks.map((b) => b.runs.map((x) => x.text || '').join('')).join('\n'); return { sub: document.getElementById('ebSub').value, txt, tables: L.res.tables.map((t) => t.title + ' ' + JSON.stringify(t.rows)).join(' | ') }; });
    await p.keyboard.press('Escape'); await sleep(400); return r; };
  { const ho = await email(); await p.click('#volSeg [data-vb="fp"]'); await sleep(1200); const fp = await email(); await p.click('#volSeg [data-vb="ho"]'); await sleep(1000);
    const prodHo = /Orvex HO|Lumora WR|Orvex \(HO\)|Lumora \(WR\)/;
    check('HO/WR: as before — "Orvex HO … Lumora WR", headings "Orvex (HO)", no FP weight', /Orvex HO: /.test(ho.txt) && /Orvex \(HO\)/.test(ho.txt) && !/FP weight/.test(ho.sub + ho.txt), ho.sub);
    check('FP weight: the subject ends "· FP weight" and the opening line says the volume is FP weight', / · FP weight$/.test(fp.sub) && /MTD as of [^\n]*\(volume in FP weight\)/.test(fp.txt), fp.sub);
    check('FP weight: no product is called HO or WR in the text or the tables; headings read "Orvex (FP weight)"', !prodHo.test(fp.txt) && !prodHo.test(fp.tables) && /Orvex \(FP weight\)/.test(fp.txt), (fp.txt.match(prodHo) || [''])[0]);
    const kg = (t) => +((t.match(/dispatch of \*?\*?([\d,]+) KG/) || [])[1] || '0').replace(/,/g, '');
    check('and the figures are the FP weight ones (they differ from HO/WR)', kg(fp.txt) > 0 && kg(ho.txt) > 0 && kg(fp.txt) !== kg(ho.txt), kg(ho.txt) + ' → ' + kg(fp.txt)); }

  console.log('\n4. Restore with a damaged or wrong file');
  for (const f of ['broken-backup.json', 'not-a-backup.csv']) {
    await A.go('data'); const rows0 = await p.evaluate(() => window.__T.S.rows.length);
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10000 }), p.evaluate(() => document.getElementById('bkRestore').click())]); await fc.setFiles(path.join(TMP, f)); await sleep(1500);
    const r = await p.evaluate(() => ({ toast: document.getElementById('toast').textContent, rows: window.__T.S.rows.length }));
    check(f + ': "not a backup or a saved dashboard, or it is damaged. Nothing was restored." — no reader message, nothing from the file, the data as it was', r.toast === 'This file is not a backup or a saved dashboard, or it is damaged. Nothing was restored.' && !/SECRET|Unexpected|JSON/.test(r.toast) && r.rows === rows0, r.toast); }

  console.log('\n5. An order added by hand on the stand-up');
  { await A.go('rca'); await p.click('[data-anseg=rcview][data-v="lines"]'); await sleep(1500);
    const add = async (cust, ord, ful) => { await p.click('#suAddBtn'); await sleep(400); await p.fill('#suAdd [data-sua="cust"]', cust); await p.fill('#suAdd [data-sua="ord"]', String(ord)); await p.fill('#suAdd [data-sua="ful"]', String(ful)); await p.click('#suAddSave'); await sleep(1500);
      return p.evaluate((cust) => ({ toast: document.getElementById('toast').textContent, stored: ((window.__T.S.standup || {}).manual || []).filter((m) => m.cust === cust).length, listed: document.getElementById('page').innerText.indexOf(cust) >= 0 }), cust); };
    const r = await add('Synthetic Small Order', 500, 420);
    check('a small order added by hand (500 ordered, 420 fulfilled) is listed, not only stored', r.stored === 1 && r.listed, JSON.stringify(r));
    await A.go('overview'); await A.go('rca'); await p.click('[data-anseg=rcview][data-v="lines"]').catch(() => {}); await sleep(1200);
    const del = await p.evaluate(() => { const row = [...document.querySelectorAll('#page tr')].find((t) => /Synthetic Small Order/.test(t.innerText)); return { listed: !!row, del: !!(row && row.querySelector('[data-sudel]')) }; });
    check('after leaving the page it is still listed, with its remove button', del.listed && del.del, JSON.stringify(del));
    if (del.del) { await p.evaluate(() => { const row = [...document.querySelectorAll('#page tr')].find((t) => /Synthetic Small Order/.test(t.innerText)); row.querySelector('[data-sudel]').click(); }); await sleep(1500); }
    check('and it can be removed', await p.evaluate(() => !((window.__T.S.standup || {}).manual || []).some((m) => m.cust === 'Synthetic Small Order'))); }

  console.log('\n6. Clear all data, 7. Analyze');
  { await A.go('data'); const rows0 = await p.evaluate(() => window.__T.S.rows.length), d0 = dialogs.length; await p.evaluate(() => document.getElementById('btnClear').click()); await sleep(800);
    const msg = dialogs.slice(d0).join(' | ');
    check('"Clear all data" says what it removes and that the masters and settings stay (Cancel removes nothing)', /Compiled Data, Actual Sales and budget/.test(msg) && /masters and your settings stay/.test(msg) && (await p.evaluate(() => window.__T.S.rows.length)) === rows0, msg.slice(0, 90)); }
  { await A.go('analyze'); const w = await p.evaluate(() => [...document.querySelectorAll('#page .dtn .db i')].map((i) => parseFloat(i.style.width)));
    check('Analyze: no bar is wider than a full bar (the total read 9,071,187 %)', w.length > 0 && w.every((x) => x <= 100), 'max ' + Math.max(...w)); }

  console.log('\n8. A second sales file');
  { const rv = () => p.evaluate(() => ({ act: document.getElementById('gAct').value, txt: document.querySelector('#modalRoot .modal .mbody').innerText.replace(/\s+/g, ' ') }));
    let r1 = null; await A.upload('actual-sales-synthetic.xlsx', { onReview: async () => { r1 = await rv(); } });
    const n0 = await p.evaluate(() => window.__T.S.sales.length);
    check('the first sales file: nothing overlaps, "Add" as before', r1 && r1.act === 'add' && n0 > 0, r1 && r1.act);
    let r2 = null; await A.upload('meridian-trade-synthetic.xlsx', { onReview: async () => { r2 = await rv(); return 'cancel'; } });
    check('another report on the same dates (a Meridian Trade export): "Add" is chosen, and the review says why', r2 && r2.act === 'add' && /already loaded for the same dates/.test(r2.txt) && /come from another report \(actual-sales-synthetic\.xlsx\), so “Add” is chosen/.test(r2.txt), r2 && r2.act);
    let r3 = null; await A.upload('actual-sales-synthetic.xlsx', { onReview: async () => { r3 = await rv(); return 'cancel'; } });
    check('a fresh export of the same report: "Replace overlapping dates" is chosen, as before', r3 && r3.act === 'replaceOverlap' && !/another report/.test(r3.txt), r3 && r3.act);
    check('Cancel changed nothing', (await p.evaluate(() => window.__T.S.sales.length)) === n0);
    await p.evaluate(() => { window.__T.S.datasets.forEach((d) => { delete d.sig; }); });
    let r4 = null; await A.upload('actual-sales-synthetic.xlsx', { onReview: async () => { r4 = await rv(); return 'cancel'; } });
    check('sales loaded before their columns were recorded count as another report: "Add", with the reason', r4 && r4.act === 'add' && /another report/.test(r4.txt), r4 && r4.act); }

  check('no page error or console error', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' + (n - fails) + '/' + n + ' checks passed' : 'v462 ALL ' + n + ' CHECKS PASSED')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
