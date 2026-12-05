/* v4.5.0 · Tray weights: your grams per tray for the Consumer Pack SKUs (Data page → Masters & cleaning → Master cleaning tool → "Tray weights").
 * Trays = finished-product KG × 1,000 ÷ the grams of one tray; your grams come before the item master's "Packs".
 * Synthetic data only. Every expected figure is worked out here, from the rows the dashboard loaded and the grams this
 * test types — never read back from the tool it checks.
 * Run:  node build.mjs && node tests/v450.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v450 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v450-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.max(0.001, Math.abs(b) * 1e-9);
const fmt = (v) => Math.round(v).toLocaleString('en-US'), CP = 'Consumer Pack';

(async () => {
  console.log('v4.5.0 — Tray weights: your grams per tray for the Consumer Pack SKUs');
  make(TMP, 9000);
  const W = JSON.parse(fs.readFileSync(path.join(TMP, 'item-master-packs-synthetic.expect.json'), 'utf8'));
  /* your own example as a file: one Consumer Pack SKU, 40 KG dispatched and 20 KG in the Daily FC */
  const HEAD = fs.readFileSync(path.join(TMP, 'compiled-data-synthetic.csv'), 'utf8').split(/\r?\n/)[0], EX = '9101000099999';
  fs.writeFileSync(path.join(TMP, 'cd-example.csv'), [HEAD,
    ',1-Sep-26,Dispatch,Orvex,TKWJ000010,Retail,Retail,Valleyton,' + EX + ',Frs-A-VN-PDTO-EXAMPLE-4x400 XQNG,Consumer Pack,20/30,20/30,57%, 40.00 , 70.18 ,1,1,20/30, -   , -   , 70.18 , WK#36 ,, Peeled Products , Valleyton , KSA ',
    ',1-Sep-26,Daily FC,Orvex,TKWJ000010,Retail,Retail,Valleyton,' + EX + ',Frs-A-VN-PDTO-EXAMPLE-4x400 XQNG,Consumer Pack,20/30,20/30,57%, 20.00 , 35.09 ,1,1,20/30, -   , 35.09 , -   , WK#36 ,, Peeled Products , Valleyton , KSA '].join('\r\n'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const errs = [], reqs = [];
  const open = async () => { const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
    ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
    { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
    const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
    const tool = async () => { await go('data'); await p.evaluate(() => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const c = document.querySelector('#mcCard [data-mctab="tray"]'); if (c) c.click(); }); await sleep(700); };
    const type = async (code, v) => { await p.fill('#twTab [data-twg="' + code + '"]', v); await sleep(120); };
    const save = async () => { await p.click('#twSave'); await sleep(2200); };
    const row = (code) => p.evaluate((c) => { const tr = document.querySelector('#twTab tr[data-twr="' + c + '"]'); if (!tr) return null; const t = (s) => { const e = tr.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; };
      return { used: t('[data-twu]'), src: t('[data-tws]'), tf: t('[data-twtf]'), ta: t('[data-twta]'), im: tr.children[3].innerText.trim(), box: (tr.querySelector('[data-twg]') || {}).value, bad: !!tr.querySelector('.trw-bad') }; }, code);
    return { ctx, p, go, load, tool, type, save, row }; };

  /* ---------------------------------------------------------------------------------------------------------- */
  console.log('\n1. Your example: 40 KG at 400 g a tray is 100 trays (no item master loaded)');
  {
    const A = await open(), p = A.p;
    await A.load('cd-example.csv'); await A.go('skus');
    const none = await p.evaluate(() => ({ rows: window.__TRAY.rows(), panel: (document.getElementById('trPanel') || {}).innerText || '' }));
    check('before any grams: no trays, and the SKUs page says where to set them', none.rows.length === 1 && none.rows[0].ta == null && /Masters & cleaning → Master cleaning tool → Tray weights/.test(none.panel), none.panel.replace(/\s+/g, ' ').slice(0, 150));
    await A.tool();
    const L0 = await p.evaluate(() => window.__TW.list());
    check('the tool lists the Consumer Pack SKU with its finished-product KG: 20 in the Daily FC, 40 dispatched', L0.length === 1 && L0[0].code === EX && near(L0[0].wf, 20) && near(L0[0].wa, 40) && L0[0].used == null, JSON.stringify(L0));
    await A.type(EX, '400');
    const live = await A.row(EX);
    check('typing 400 shows 100 dispatch trays and 50 Daily FC trays beside it, before saving', live && live.ta === '100' && live.tf === '50' && live.used === '400 g' && /your grams/.test(live.src), JSON.stringify(live));
    check('nothing is kept until "Save tray weights"', JSON.stringify(await p.evaluate(() => window.__TW.state())) === '{}' && /1 change not saved yet/.test(await p.evaluate(() => document.getElementById('twDirty').textContent)));
    await A.save();
    const st = await p.evaluate(() => window.__TW.state());
    check('saved as item code → grams', JSON.stringify(st) === JSON.stringify({ [EX]: 400 }), JSON.stringify(st));
    await A.go('skus');
    const one = await p.evaluate(() => ({ rows: window.__TRAY.rows(), panel: (document.getElementById('trPanel') || {}).innerText || '' }));
    const x = one.rows[0];
    check('SKUs page: 40 KG ÷ 400 g = exactly 100 dispatch trays; 20 KG = 50 Daily FC trays; difference 50', x.ta === 100 && x.tf === 50 && x.td === 50 && x.pack === 0.4, JSON.stringify({ ta: x.ta, tf: x.tf, td: x.td, pack: x.pack }));
    const tiles = one.panel.replace(/\s+/g, ' ');
    check('the Consumer Pack trays panel shows 100 and 50 and says the grams you set are used', /Daily FC trays 50 Dispatch trays 100/.test(tiles) && /1 Consumer Pack SKU uses the grams per tray you set/.test(tiles) && /40 KG at 400 g a tray = 100 trays/.test(tiles), tiles.slice(0, 200));
    await A.go('cp360'); await p.click('[data-cpfu="tray"]'); await sleep(1200);
    const Z = await p.evaluate(() => ({ d: window.__CPF.data(), txt: document.getElementById('page').innerText }));
    check('360 Consumer Pack in Trays: 100 trays dispatched, with no item master at all', Z.d.UN === 'tray' && near(Z.d.T.disp, 100) && !/No “Packs” \(KG per tray\)/.test(Z.txt), String(Z.d.T.disp));
    await A.go('overview');
    const G = await p.evaluate(() => ({ t: window.__GLOW.data().trays, txt: (document.querySelector('#page .glw') || {}).innerText || '' }));
    check('Overview tile "Consumer Pack · trays dispatched": 100, from your grams per tray', near(G.t, 100) && /Finished-product KG ÷ your grams per tray/.test(G.txt) && !/Trays need an item master/.test(G.txt), String(G.t));
    /* other weights for the same SKU: the trays follow */
    for (const [typed, g] of [['250', 250], ['0.8 kg', 800], ['1000 g', 1000]]) { await A.tool(); await A.type(EX, typed); await A.save(); await A.go('skus'); const r = (await p.evaluate(() => window.__TRAY.rows()))[0];
      check('“' + typed + '” → ' + (40000 / g) + ' dispatch trays', near(r.ta, 40000 / g) && near(r.tf, 20000 / g), r.ta + ' / ' + r.tf); }
    await A.tool(); await A.type(EX, ''); await A.save(); await A.go('skus');
    const back = await p.evaluate(() => ({ r: window.__TRAY.rows()[0], st: window.__TW.state() }));
    check('emptying the box and saving takes the weight away again: no trays, nothing kept', back.r.ta == null && JSON.stringify(back.st) === '{}');
    await A.ctx.close();
  }

  /* ---------------------------------------------------------------------------------------------------------- */
  console.log('\n2. With an item master: your grams win, the rest keep the item master');
  const A = await open(), p = A.p;
  await A.load('compiled-data-synthetic.xlsx'); await A.load('item-master-packs-synthetic.csv');
  /* finished-product KG per SKU, worked out here from the loaded rows */
  const sums = () => p.evaluate(() => { const S = window.__T.S, sl = window.__T.slice(), all = {}, inS = {};
    const add = (o, r) => { if (r.k !== 'f' && r.k !== 'a') return; const x = o[r.sku] || (o[r.sku] = { sku: r.sku, desc: r.desc, c: r.c, wf: 0, wa: 0, nw: 0 }); if (typeof r.w !== 'number' || !isFinite(r.w)) { x.nw++; return; } if (r.k === 'f') x.wf += r.w; else x.wa += r.w; };
    S.rows.forEach((r) => add(all, r)); sl.rows.forEach((r) => add(inS, r)); return { all, inS, from: sl.from, to: sl.to }; });
  const R = await sums(), cpAll = Object.values(R.all).filter((x) => x.c === CP), noW = cpAll.filter((x) => x.nw).length;
  const imKg = (x) => { const w = W[x.desc]; return w && typeof w.packs === 'number' && w.packs > 0 ? w.packs : null; };
  await A.go('skus');
  const base = await p.evaluate(() => ({ rows: window.__TRAY.rows(), sheet: window.__TRAY.sheet(), agg: window.__T.agg(window.__T.slice().rows), panel: document.getElementById('trPanel').innerText }));
  const kpi = (a) => JSON.stringify(Object.keys(a).sort().map((k) => [k, typeof a[k] === 'number' ? Math.round(a[k] * 1e6) / 1e6 : a[k]]));
  check('with no grams set, the Excel sheet is as it was: "KG per tray (item master “Packs”)" and no source column', base.sheet[0].length === 11 && base.sheet[0][5] === 'KG per tray (item master “Packs”)' && !/grams per tray you set/.test(base.panel), base.sheet[0].slice(5).join(' | '));
  await A.tool();
  const tabs = await p.evaluate(() => [...document.querySelectorAll('#mcCard [data-mctab]')].map((x) => x.textContent.trim()));
  /* v4.6.0 put "Customer health" between Item codes and Customer grouping: the intent stays — Tray weights comes after the tabs it had, last */
  const tI = tabs.findIndex((t) => /^Item codes/.test(t)), tC = tabs.findIndex((t) => /^Customer grouping/.test(t)), tT = tabs.indexOf('Tray weights');
  check('the cleaning tool has a tab "Tray weights", after the item code and customer tabs it had', tI === 0 && tC > tI && tT === tabs.length - 1 && tT > tC, tabs.join(' | '));
  const L = await p.evaluate(() => window.__TW.list());
  { const want = cpAll.map((x) => String(x.sku)).sort(), got = L.map((x) => x.code).sort();
    check('it lists every Consumer Pack SKU of the loaded workbook, and only those', JSON.stringify(want) === JSON.stringify(got) && L.every((x) => x.c === CP) && want.length > 10, got.length + ' SKUs');
    const bad = L.filter((x) => { const r = R.all[x.code]; return !r || r.nw || !near(x.wf, r.wf) || !near(x.wa, r.wa); });
    check('each with its finished-product KG (the workbook’s Weight), Daily FC and Dispatch', bad.length === 0 && noW === 0, bad.slice(0, 2).map((x) => x.code).join(' '));
    const badIm = L.filter((x) => { const k = imKg(R.all[x.code]); return k == null ? x.imKg != null : !near(x.imKg, k); });
    check('and what the item master’s “Packs” says for it', badIm.length === 0, badIm.slice(0, 2).map((x) => x.code + ':' + x.imKg).join(' ')); }
  const head = await p.evaluate(() => [...document.querySelectorAll('#twTab thead th')].map((x) => x.textContent.trim()));
  check('the columns: item code, description, size, item master, your grams, the weight used, FP KG and trays for Daily FC and Dispatch', JSON.stringify(head) === JSON.stringify(['Item code', 'Description', 'HO/WR Size', 'Item master “Packs”', 'Your grams per tray', 'Tray weight used', 'Daily FC FP KG', 'Daily FC trays', 'Dispatch FP KG', 'Dispatch trays']), head.join(' | '));
  /* the SKUs this test changes */
  const withIm = L.filter((x) => x.imKg && x.imKg <= 25 && x.wa > 0 && x.wf > 0), SA = withIm[0].code, SB = withIm[1].code, SC = withIm[2].code;
  const NONE = L.find((x) => x.used == null && x.wa > 0).code, BIG = L.find((x) => x.imKg > 25).code;
  { const r0 = await A.row(SA), k = imKg(R.all[SA]);
    check('a SKU not touched reads the item master: its grams and the trays they give', r0.used === Math.round(k * 10000) / 10 + ' g' && /item master/.test(r0.src) && r0.ta === fmt(R.all[SA].wa / k) && r0.tf === fmt(R.all[SA].wf / k) && r0.box === '', JSON.stringify(r0));
    const rn = await A.row(NONE), rb = await A.row(BIG);
    check('a SKU with no tray weight is marked so; a weight over 25 KG for one tray is flagged', /no tray weight/.test(rn.src) && rn.ta === '—' && /KG \?/.test(rb.im), rn.src + ' · ' + rb.im); }

  console.log('\n3. What is refused');
  const P = await p.evaluate(() => ['400', '400 g', '0.4 kg', '0,4kg', '450gm', ' 512.5 ', '', '0', '5', '0.5', 'abc', '-3', '200000', '400 trays', '1e3'].map((v) => [v, window.__TW.parse(v)]));
  { const g = (v) => (P.find((x) => x[0] === v)[1] || {});
    check('grams as typed: 400 · "400 g" · "0.4 kg" · "0,4kg" · "450gm" · 512.5', g('400').g === 400 && g('400 g').g === 400 && g('0.4 kg').g === 400 && g('0,4kg').g === 400 && g('450gm').g === 450 && g(' 512.5 ').g === 512.5);
    check('an empty box means "no weight of mine"', g('').clear === true);
    check('refused with a reason: 0, a bare number under 10 (looks like KG), text, a minus, over 100 KG, other units, 1e3', ['0', '5', '0.5', 'abc', '-3', '200000', '400 trays', '1e3'].every((v) => typeof g(v).err === 'string' && g(v).err.length > 10 && g(v).g === undefined), P.filter((x) => x[1].err).length + ' refused'); }
  await A.type(SA, '0.5'); await p.click('#twSave'); await sleep(500);
  { const e = await p.evaluate(() => document.getElementById('twErr').innerText), r = await A.row(SA);
    check('typing 0.5 is not saved: the box is marked and the reason says to type grams or “0.5 kg”', /looks like KG/.test(e) && e.indexOf(SA) === 0 && r.bad && JSON.stringify(await p.evaluate(() => window.__TW.state())) === '{}', e); }

  console.log('\n4. Saved grams: every place that shows trays');
  await A.type(SA, '400'); await A.type(SB, '0.25 kg'); await A.type(NONE, '450'); await A.type(BIG, '450');
  { const k = 0.4, r = await A.row(SA);
    check('the list follows what is typed, before saving: ' + SA + ' at 400 g', r.ta === fmt(R.all[SA].wa / k) && r.tf === fmt(R.all[SA].wf / k) && r.used === '400 g', JSON.stringify(r)); }
  await A.save();
  const MINE = { [SA]: 400, [SB]: 250, [NONE]: 450, [BIG]: 450 };
  const st1 = await p.evaluate(() => window.__TW.state());
  check('four weights saved, in grams', JSON.stringify(Object.keys(st1).sort().map((k) => [k, st1[k]])) === JSON.stringify(Object.keys(MINE).sort().map((k) => [k, MINE[k]])), JSON.stringify(st1));
  const pill = await p.evaluate(() => ({ t: (document.querySelector('#mcCard [data-mctab="tray"]') || {}).textContent.trim(), on: !!document.querySelector('#mcCard [data-mctab="tray"].on'), au: (window.__T.S.audit || []).slice(-1)[0] || null }));
  check('the tab stays open and counts them', pill.on && /Tray weights\s*4/.test(pill.t), pill.t);
  /* the tray weight this test expects for a SKU: my grams, else the item master's Packs */
  const kgOf = (x) => (MINE[x.sku] ? MINE[x.sku] / 1000 : imKg(x));
  await A.go('skus');
  const after = await p.evaluate(() => ({ rows: window.__TRAY.rows(), sheet: window.__TRAY.sheet(), agg: window.__T.agg(window.__T.slice().rows), panel: document.getElementById('trPanel').innerText.replace(/\s+/g, ' ') }));
  { const bad = [], by = {}; after.rows.forEach((x) => { by[x.sku] = x; });
    Object.values(R.inS).forEach((r) => { const x = by[r.sku], k = kgOf(r); if (!x) { bad.push(r.sku + ' missing'); return; } if (r.nw) return;
      if (k == null ? x.ta != null : (!near(x.pack, k) || !near(x.ta, r.wa / k) || !near(x.tf, r.wf / k) || !near(x.td, r.wa / k - r.wf / k))) bad.push(r.sku + ': ' + [x.pack, k, x.ta].join('/')); });
    check('SKUs page, every SKU: trays = FP KG × 1,000 ÷ my grams where I set them, ÷ the item master’s Packs elsewhere', bad.length === 0 && after.rows.length > 30, after.rows.length + ' SKUs' + (bad.length ? ' · ' + bad.slice(0, 3).join(' | ') : ''));
    const b0 = {}; base.rows.forEach((x) => { b0[x.sku] = x; });
    const moved = after.rows.filter((x) => !MINE[x.sku] && (x.pack !== b0[x.sku].pack || x.ta !== b0[x.sku].ta || x.tf !== b0[x.sku].tf));
    check('a SKU I did not touch is exactly as before', moved.length === 0, moved.slice(0, 2).map((x) => x.sku).join(' '));
    check(SA + ': ' + fmt(R.inS[SA].wa) + ' KG ÷ 400 g = ' + fmt(R.inS[SA].wa / 0.4) + ' trays (the item master’s ' + imKg(R.all[SA]) * 1000 + ' g gave ' + fmt(b0[SA].ta) + ')', near(by[SA].ta, R.inS[SA].wa / 0.4) && !near(by[SA].ta, b0[SA].ta));
    check('a SKU with no tray weight in the item master now has trays from my 450 g', b0[NONE].ta == null && near(by[NONE].ta, R.inS[NONE].wa / 0.45), fmt(by[NONE].ta));
    check('the SKU the item master had at 450 KG a tray now reads 450 g: 1,000 × the trays', near(by[BIG].ta, R.inS[BIG].wa / 0.45) && near(by[BIG].ta, b0[BIG].ta * 1000), fmt(b0[BIG].ta) + ' → ' + fmt(by[BIG].ta));
    const cp = Object.values(R.inS).filter((r) => r.c === CP), wp = cp.filter((r) => kgOf(r)), tf = wp.reduce((s, r) => s + r.wf / kgOf(r), 0), ta = wp.reduce((s, r) => s + r.wa / kgOf(r), 0);
    check('the Consumer Pack trays panel: totals over my grams and the item master, ' + wp.length + ' of ' + cp.length + ' with a tray weight', after.panel.indexOf('Daily FC trays ' + fmt(tf) + ' Dispatch trays ' + fmt(ta)) >= 0 && after.panel.indexOf('Consumer Pack SKUs with a tray weight ' + wp.length + ' of ' + cp.length) >= 0, after.panel.slice(40, 190));
    check('it says 4 Consumer Pack SKUs use my grams, where to set them, and no longer warns about a weight over 25', /4 Consumer Pack SKUs use the grams per tray you set/.test(after.panel) && /Masters & cleaning → Master cleaning tool → Tray weights/.test(after.panel) && !/tray weight over 25/.test(after.panel) && /tray weight over 25/.test(base.panel));
    check('no KG figure moved: the page’s measures are the same before and after', kpi(after.agg) === kpi(base.agg));
    const cell = await p.evaluate((c) => { const ths = [...document.querySelectorAll('#page table.mx thead th')].map((h) => h.textContent.replace(/[▲▼]/g, '').trim()), i = ths.indexOf('KG per tray'); const tr = [...document.querySelectorAll('#page table.mx tbody tr')].find((t) => t.textContent.indexOf(c) >= 0); const td = tr && tr.children[i]; return td ? { t: td.innerText.trim(), tip: (td.querySelector('[title]') || {}).title || '' } : null; }, SA);
    check('the SKU table shows 0.4 KG per tray for it, and the cell says it is my grams', cell && cell.t === '0.4' && /Your grams per tray/.test(cell.tip) && /400 g/.test(cell.tip), JSON.stringify(cell));
    const H = after.sheet[0], rowA = after.sheet.find((r) => String(r[0]) === SA), rowC = after.sheet.find((r) => String(r[0]) === SC);
    check('the Excel sheet "SKU trays" says so in its heading and names the source of each tray weight', /your grams, else item master “Packs”/.test(H[5]) && H[11] === 'Tray weight from' && rowA[5] === 0.4 && rowA[11] === 'your grams' && near(rowA[9], R.inS[SA].wa / 0.4) && rowC[11] === 'item master', H.slice(5).join(' | ').slice(0, 120)); }
  await A.go('cp360'); await p.click('[data-cpfu="tray"]'); await sleep(1400);
  { const Z = await p.evaluate(() => window.__CPF.data());
    const want = await p.evaluate(({ MINE, W, from, to }) => { let t = 0, left = 0; window.__T.S.rows.forEach((r) => { if (r.k !== 'a' || !r.a || r.c !== 'Consumer Pack' || r.d < from || r.d > to) return; const w = W[r.desc], k = MINE[r.sku] ? MINE[r.sku] / 1000 : (w && typeof w.packs === 'number' && w.packs > 0 ? w.packs : null); if (!k) { left++; return; } t += r.w / k; }); return { t, left }; }, { MINE, W, from: R.from, to: R.to });
    check('360 Consumer Pack in Trays: dispatched trays = Σ weight ÷ (my grams, else Packs)', Z.UN === 'tray' && near(Z.T.disp, want.t) && Z.M.noPack === want.left, fmt(Z.T.disp) + ' trays, ' + Z.M.noPack + ' lines left out'); }
  await A.go('overview');
  { const G = await p.evaluate(() => ({ d: window.__GLOW.data(), txt: (document.querySelector('#page .glw') || {}).innerText || '' }));
    const cp = Object.values(R.inS).filter((r) => r.c === CP && kgOf(r)), ta = cp.reduce((s, r) => s + r.wa / kgOf(r), 0);
    check('Overview tile: the same dispatch trays, and it names both sources', near(G.d.trays, ta) && /Finished-product KG ÷ your grams per tray, else item master “Packs”/.test(G.txt), fmt(G.d.trays)); }

  console.log('\n5. Changing, clearing, many at once');
  await A.tool();
  { const r = await A.row(SA); check('the saved grams are in the box when the tool opens again', r.box === '400' && r.used === '400 g' && /your grams/.test(r.src), JSON.stringify(r)); }
  await p.click('#twTab [data-twf="set"]'); await sleep(400);
  { const shown = await p.evaluate(() => [...document.querySelectorAll('#twTab tr[data-twr]')].map((t) => t.getAttribute('data-twr')).sort());
    check('“Your grams” shows the four with a weight of mine', JSON.stringify(shown) === JSON.stringify(Object.keys(MINE).sort()), shown.join(' ')); }
  await p.click('#twTab [data-twf="all"]'); await sleep(400);
  await p.fill('#twQ', SC); await sleep(500);
  { const shown = await p.evaluate(() => [...document.querySelectorAll('#twTab tr[data-twr]')].map((t) => t.getAttribute('data-twr')));
    check('Search narrows the list to one item code', shown.length === 1 && shown[0] === SC); }
  await p.fill('#twQ', ''); await sleep(500);
  await A.type(SB, ''); await A.save(); delete MINE[SB];
  await A.go('skus');
  { const x = (await p.evaluate(() => window.__TRAY.rows())).find((r) => String(r.sku) === SB), b0 = base.rows.find((r) => String(r.sku) === SB), st = await p.evaluate(() => window.__TW.state());
    check('clearing one: it goes back to the item master’s tray weight, exactly as before', !(SB in st) && Object.keys(st).length === 3 && x.pack === b0.pack && x.ta === b0.ta && x._src === 'im', JSON.stringify(st)); }
  await A.tool(); await p.click('#twTab details.mcl-bulk summary'); await sleep(200);
  await p.fill('#twBulk', [SB + '\t380', SC + ', 0.42 kg', 'NOT-A-CODE-1\t400', SA + '\tabc', '__proto__\t400', '<img src=x onerror=window.__pwn=1>\t400', '', SA].join('\n'));
  await p.click('#twBulkAdd'); await sleep(600);
  { const m = await p.evaluate(() => ({ msg: document.getElementById('twBulkMsg').innerText, st: window.__TW.state(), pwn: window.__pwn, img: document.querySelectorAll('#twTab img').length, proto: ({}).twPolluted, b: (document.querySelector('#twTab [data-twg]') || {}).value }));
    const rb = await A.row(SB), rc = await A.row(SC);
    check('pasting lines puts 2 in the list and names the 5 left out, with the reason', /^2 lines put in the list/.test(m.msg) && /Left out \(5\)/.test(m.msg) && /“NOT-A-CODE-1”: not in the loaded files or the item master/.test(m.msg) && /no grams/.test(m.msg), m.msg.slice(0, 230));
    check('the pasted weights wait in their boxes, not saved yet', rb.box === '380' && rc.box === '420' && rb.used === '380 g' && !(SB in m.st) && !(SC in m.st), rb.box + ' / ' + rc.box);
    check('a hostile line is text only: nothing ran, nothing was injected, no key like __proto__ taken', m.pwn === undefined && m.img === 0 && !Object.keys(m.st).some((k) => /proto|img/i.test(k)) && m.proto === undefined, Object.keys(m.st).join(' ')); }
  await A.save(); MINE[SB] = 380; MINE[SC] = 420;
  await A.go('skus');
  { const rows = await p.evaluate(() => window.__TRAY.rows()), xb = rows.find((r) => String(r.sku) === SB), xc = rows.find((r) => String(r.sku) === SC);
    check('after saving, both count from the pasted grams', near(xb.ta, R.inS[SB].wa / 0.38) && near(xc.ta, R.inS[SC].wa / 0.42), fmt(xb.ta) + ' / ' + fmt(xc.ta)); }
  await A.tool(); await A.type(SA, '999'); await p.click('#twDiscard'); await sleep(500);
  { const r = await A.row(SA); check('Discard drops what was typed and keeps what was saved', r.box === '400' && (await p.evaluate(() => window.__TW.state()))[SA] === 400); }
  await p.click('#twTab [data-twall="1"]'); await sleep(600);
  { const all = await p.evaluate(() => window.__TW.list().length), want = Object.keys(R.all).length;
    check('“All SKUs” lists every SKU of the workbook, for a tray weight outside Consumer Pack', all === want && all > L.length, all + ' SKUs'); }
  await p.click('#twTab [data-twall="0"]'); await sleep(500);

  console.log('\n6. Kept, shared, downloaded');
  { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#twXl')]); const f = path.join(TMP, 'tw.xlsx'); await dl.saveAs(f);
    const wb = XLSX.read(fs.readFileSync(f)), ws = wb.Sheets['Tray weights'], aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }), ra = aoa.find((r) => String(r[0]) === SA), rc = aoa.find((r) => String(r[0]) === withIm[4].code), k = imKg(R.all[withIm[4].code]);
    check('"Download this list (Excel)": one sheet, every listed SKU, item codes as text', /^Tray_weights_\d{4}-\d\d-\d\d\.xlsx$/.test(dl.suggestedFilename()) && aoa.length === L.length + 1 && ws.A2.t === 's', dl.suggestedFilename());
    check('its row for ' + SA + ': 400 g of mine, the trays that gives; another SKU from the item master', ra && ra[6] === 400 && ra[7] === 400 && ra[8] === 'your grams' && near(ra[12], R.all[SA].wa / 0.4) && rc[8] === 'item master' && near(rc[7], k * 1000) && near(rc[12], R.all[withIm[4].code].wa / k), JSON.stringify(ra).slice(0, 160)); }
  { const pl = await p.evaluate(() => { const d = window.__T2.dataPayload(); return d.mclean ? d.mclean.tray : null; });
    check('the weights are part of the saved data (a saved copy and a backup carry them)', pl && JSON.stringify(Object.keys(pl).sort()) === JSON.stringify(Object.keys(MINE).sort()) && pl[SA] === 400);
    const prod = R.all[SA].desc && (await p.evaluate((c) => window.__T.S.rows.find((r) => String(r.sku) === c).p, SA));
    const lim = await p.evaluate((pr) => { const S = window.__T.S, other = [...new Set(S.rows.map((r) => r.p))].find((x) => x !== pr); const a = window.__T2.scopedPayload({ p: [pr] }), o = window.__T2.scopedPayload({ p: [other] });
      const own = (pl, prd) => { const set = new Set(S.rows.filter((r) => r.p === prd).map((r) => String(r.sku))); return Object.keys((pl.mclean || {}).tray || {}).filter((c) => !set.has(c)); };
      return { a: Object.keys((a.mclean || {}).tray || {}), o: Object.keys((o.mclean || {}).tray || {}), fa: own(a, pr), fo: own(o, other), other }; }, prod);
    check('a copy limited to one product carries only the tray weights of its own items', lim.fa.length === 0 && lim.fo.length === 0 && lim.a.indexOf(SA) >= 0 && lim.o.indexOf(SA) < 0, prod + ': ' + lim.a.length + ' · ' + lim.other + ': ' + lim.o.length); }
  await p.reload(); await p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0 && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await sleep(2500);
  await A.go('skus');
  { const st = await p.evaluate(() => window.__TW.state()), x = (await p.evaluate(() => window.__TRAY.rows())).find((r) => String(r.sku) === SA);
    check('after closing and opening the dashboard again the weights are still there and still used', JSON.stringify(Object.keys(st).sort()) === JSON.stringify(Object.keys(MINE).sort()) && st[SA] === 400 && near(x.ta, R.inS[SA].wa / 0.4), Object.keys(st).length + ' weights'); }
  /* a role that may not change the data sees the list without boxes */
  await p.evaluate(() => { window.__T.S.scope = { p: ['Orvex'] }; }); await A.tool();
  { const ro = await p.evaluate(() => ({ boxes: document.querySelectorAll('#twTab [data-twg]').length, save: !!document.getElementById('twSave'), bulk: !!document.getElementById('twBulk'), txt: document.getElementById('twTab').innerText, rows: document.querySelectorAll('#twTab tr[data-twr]').length }));
    check('where the data may not be changed (a limited copy), the list is shown without boxes, Save or paste', ro.boxes === 0 && !ro.save && !ro.bulk && ro.rows > 0 && /can see the tray weights but not change them/.test(ro.txt), ro.rows + ' rows'); }
  await p.evaluate(() => { window.__T.S.scope = null; });

  console.log('\n7. An item master with no tray column');
  await A.load('item-master-nopacking-synthetic.csv'); await A.go('skus');
  { const d = await p.evaluate(() => ({ attr: window.__TRAY.attr(), rows: window.__TRAY.rows(), panel: document.getElementById('trPanel').innerText.replace(/\s+/g, ' ') }));
    const set = d.rows.filter((r) => r.ta != null).map((r) => String(r.sku)).sort(), xa = d.rows.find((r) => String(r.sku) === SA);
    check('only the SKUs with my grams have trays, from my grams; the panel says so', d.attr === null && JSON.stringify(set) === JSON.stringify(Object.keys(MINE).filter((c) => R.inS[c]).sort()) && near(xa.ta, R.inS[SA].wa / 0.4) && /the grams per tray you set \(40 KG at 400 g a tray = 100 trays\)/.test(d.panel) && !/can.t be worked out/.test(d.panel), set.length + ' SKUs'); }

  check('no page error, console error or warning', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' + (n - fails) + '/' + n + ' checks passed' : 'v450 ALL ' + n + ' CHECKS PASSED')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
