/* v3.0.16 · the independent audit's findings, one check each, through the real entry points. Synthetic data only.
 * Run:  node build.mjs && node tests/audit-v3016.cjs [dist/Order_Fulfillment_Dashboard.html]
 * A = figures and their meaning, B = privacy and data safety, C = behaviour and readability (Glass, Dark, Dune).
 * The remembered password (B3) is checked in tests/remember-v302.cjs. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-au16-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => Math.abs((a || 0) - (b || 0)) <= (t == null ? 0.5 : t);
const ADMIN = 'Admin#2026x', VIEW = 'Viewer#2026v';

async function open(b, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', acceptDownloads: true }, opts || {})), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1100); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.isAbsolute(f) ? f : path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const theme = async (v) => { await p.selectOption('#optTheme', v); await sleep(800); };
  const clear = () => p.evaluate(() => { const f = { from: '', to: '' }; Object.keys(window.__T.S.f).forEach((k) => { if (k !== 'from' && k !== 'to') f[k] = []; }); window.__T2.applyFilters(f); });
  return { ctx, p, errs, reqs, go, load, theme, clear };
}

(async () => {
  console.log('v3.0.16 — the independent audit, finding by finding');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});

  /* ---------------- A · figures and meaning ---------------- */
  console.log('\nA. Figures and their meaning');
  const X = await open(b), p = X.p;
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv', 'actual-sales-cp-transit-synthetic.xlsx']) await X.load(f);
  await X.go('planvs');
  const base = await p.evaluate(() => ({ pv: window.__PV.data().T, cp: window.__CPF.data().T, gl: (({ rr, st }) => ({ rr, st }))(window.__GLOW.data()) }));

  // A1 — an item master slicer cuts the sales side too, after a sales file loaded after the item master
  const a1 = await p.evaluate(() => { const S = window.__T.S, k = 'x_quality'; const vals = [...new Set(S.rows.filter((r) => r.k === 'a').map((r) => r[k]).filter((v) => v && v.charAt(0) !== '('))];
    const tagged = S.sales.length > 0 && S.sales.every((r) => k in r); window.__T2.applyFilters({ [k]: [vals[0]] }); const T = window.__PV.data().T, na = window.__T2.salesView().naS; return { v: vals[0], tagged, sa: T.sa, a: T.a, na }; });
  await X.clear();
  check('A1 · a sales file loaded after the item master gets its columns, and an item master slicer (Quality) cuts Actual Sales as it cuts Dispatch', a1.tagged && a1.sa > 0 && a1.sa < base.pv.sa - 1 && a1.a < base.pv.a && !a1.na.length, `Quality=${a1.v}: sales ${Math.round(a1.sa)} of ${Math.round(base.pv.sa)}`);

  // A2 — the Sales Executive page's own channel pick does not reach Plan vs Sales, 360 Consumer Pack or the Overview board
  const a2 = await p.evaluate(() => { const S = window.__T.S; S.fx = { ch: [S.sales[0].ach], cu: [] }; const r = { pv: window.__PV.data().T.sa, cp: window.__CPF.data().T.gross, rr: window.__GLOW.data().rr, ch: S.fx.ch[0] }; S.fx = { ch: [], cu: [] }; return r; });
  check('A2 · a channel picked on the Sales Executive page leaves Plan vs Sales, 360 Consumer Pack and the Overview board as they are', near(a2.pv, base.pv.sa) && near(a2.cp, base.cp.gross) && near(a2.rr, base.gl.rr, 1e-9), `${a2.ch}: sales ${Math.round(a2.pv)}, CP gross ${Math.round(a2.cp)}`);

  // A4 — the "all loaded rows" Excel: Plan vs Sales and CP fulfilment ignore the slicers too
  const a4 = await p.evaluate(() => { const T2 = window.__T2, S = window.__T.S, dp = S.rows.find((r) => r.k === 'a' && r.dp && r.dp !== '(blank)').dp; T2.applyFilters({ dp: [dp] });
    const sum = (wb, sh, i) => XLSX.utils.sheet_to_json(wb.Sheets[sh], { header: 1 }).slice(1).reduce((s, r) => s + (+r[i] || 0), 0);
    const cur = T2.xlBuild(Object.assign(T2.xlPrefs(), { what: 'full', dims: [], raw: false, all: false })), all = T2.xlBuild(Object.assign(T2.xlPrefs(), { what: 'full', dims: [], raw: false, all: true }));
    return { dp, curA: sum(cur, 'Plan vs Sales — product', 7), allA: sum(all, 'Plan vs Sales — product', 7), allSa: sum(all, 'Plan vs Sales — product', 8), curCp: sum(cur, 'CP fulfilment — depot', 2), allCp: sum(all, 'CP fulfilment — depot', 2), allCpG: sum(all, 'CP fulfilment — depot', 5) }; });
  await X.clear();
  check('A4 · Excel “All loaded rows (slicers ignored)”: the Plan vs Sales and CP fulfilment sheets hold every row (dispatch and sales), the current-slicer export only the depot picked', near(a4.allA, base.pv.a, 1) && near(a4.allSa, base.pv.sa, 1) && near(a4.allCp, base.cp.disp, 1) && near(a4.allCpG, base.cp.gross, 1) && a4.curA < a4.allA && a4.curCp < a4.allCp, `${a4.dp}: dispatch ${Math.round(a4.curA)} → all ${Math.round(a4.allA)}; CP ${Math.round(a4.curCp)} → all ${Math.round(a4.allCp)}`);

  // A8 — the board's Consumer Pack tiles do not follow the 360 Consumer Pack page's unit and products
  const a8 = await p.evaluate(() => { const S = window.__T.S, keepU = localStorage.getItem('of_cpf_unit'), keepC = S.settings.cpf; localStorage.setItem('of_cpf_unit', JSON.stringify('tray')); S.settings.cpf = Object.assign({}, keepC || {}, { scope: 'all' });
    const g = window.__GLOW.data(), r = { rr: g.rr, st: g.st, page: window.__CPF.data().UN }; if (keepU == null) localStorage.removeItem('of_cpf_unit'); else localStorage.setItem('of_cpf_unit', keepU); S.settings.cpf = keepC; return r; });
  check('A8 · the Overview board’s “Consumer Pack” returns and sell-through stay in Consumer Pack, KG HO/WR, whatever the 360 Consumer Pack page shows', near(a8.rr, base.gl.rr, 1e-9) && near(a8.st, base.gl.st, 1e-9) && a8.page === 'tray', `page unit ${a8.page}, rr ${(a8.rr * 100).toFixed(2)}%`);

  // A9 — the CP days sheet holds every depot, whatever the page's depot picker shows
  await X.go('cp360');
  const dpOpt = await p.evaluate(() => { const s = document.getElementById('cpfDep'); const o = s && [...s.options].find((x) => x.value); return o ? o.value : null; });
  if (dpOpt) { await p.selectOption('#cpfDep', dpOpt); await sleep(600); }
  const a9 = await p.evaluate(() => { const T2 = window.__T2; const wb = T2.xlBuild(Object.assign(T2.xlPrefs(), { what: 'full', dims: [], raw: false, all: false })); const d = XLSX.utils.sheet_to_json(wb.Sheets['CP fulfilment — days'], { header: 1 }); return { arr: d.slice(1).reduce((s, r) => s + (+r[2] || 0), 0) }; });
  if (dpOpt) { await p.selectOption('#cpfDep', ''); await sleep(400); }
  check('A9 · the “CP fulfilment — days” sheet holds every depot even with one depot picked on the page', !!dpOpt && near(a9.arr, base.cp.arr, 1), `${dpOpt}: arriving ${Math.round(a9.arr)} of ${Math.round(base.cp.arr)}`);

  // A7 — days with no dispatch over the whole range, not only the last 35
  await p.evaluate(() => window.__T2.applyFilters({ from: '2026-08-01', to: '2026-09-30' }));
  const a7 = await p.evaluate(() => { const g = window.__GLOW.data(), sl = window.__T.slice(), A = {}; sl.rows.forEach((r) => { if (r.a > 0) A[r.d] = (A[r.d] || 0) + r.a; });
    let d = new Date('2026-08-01T00:00:00Z'), n = 0, miss = 0; while (d <= new Date('2026-09-30T00:00:00Z')) { n++; if (!(A[d.toISOString().slice(0, 10)] > 0)) miss++; d = new Date(d.getTime() + 864e5); } return { miss: g.missDays, want: miss, calN: g.calN, cal: g.cal.length, n }; });
  await X.theme('glass'); await X.go('overview');
  const a7t = await p.evaluate(() => [...document.querySelectorAll('.glw-tile .glw-l')].map((x) => x.textContent).join(' | '));
  await X.clear();
  check('A7 · “days in the range with no dispatch” counts the whole range (61 days), the calendar says it shows the last 35', a7.miss === a7.want && a7.calN === 61 && a7.cal === 35 && /last 35 of 61/.test(a7t), `${a7.miss} of ${a7.n} days · ${a7t.match(/Reporting days[^|]*/)}`);

  // C3, C11 — the board's labels
  await X.go('overview');
  const c3 = await p.evaluate(() => ({ foot: (document.querySelector('.glw-tile .glw-f') || {}).textContent || '', dep: [...document.querySelectorAll('.glw-tile .glw-l')].map((x) => x.textContent).find((t) => /Depot fill/.test(t)) || '', sr: (document.querySelector('.glw .sr') || {}).textContent || '', calHidden: (document.querySelector('.glw-cal') || {}).getAttribute && document.querySelector('.glw-cal').getAttribute('aria-hidden') }));
  check('C3 · the Fulfillment ring is labelled with its formula (1 − |Dispatch − Daily FC| ÷ Daily FC), the depot bars as Fulfillment', /1 − \|Dispatch − Daily FC\| ÷ Daily FC/.test(c3.foot) && /Depot fill · Fulfillment/.test(c3.dep) && !/Dispatch ÷ Daily FC/.test(c3.dep), c3.foot.slice(0, 60));
  check('C11 · the reporting-days calendar has a text summary for screen readers (the grid itself is hidden from them)', /days? with dispatch reported/.test(c3.sr) && c3.calHidden === 'true', c3.sr.slice(0, 80));

  // C8, C6 — Present as a dialog
  await p.click('[data-glw-present]'); await sleep(700);
  const c8 = await p.evaluate(() => { const o = document.querySelector('.wrp'), h = o && document.getElementById(o.getAttribute('aria-labelledby')); const bg = [...document.body.children].filter((n) => n !== o && n.tagName !== 'SCRIPT');
    return { h: h ? h.tagName : null, cards: [...o.querySelectorAll('.wrp-card')].map((c) => c.getAttribute('role') + ':' + c.getAttribute('aria-label')).slice(0, 2), inert: bg.every((n) => n.inert), live: (o.querySelector('.wrp-live') || {}).textContent }; });
  check('C8 · Present: the dialog is named by a heading, each card is a labelled group (“1 of 5: …”), the page behind is inert, the live text gives the position and the note', c8.h === 'H2' && /^group:1 of 5: Fulfillment/.test(c8.cards[0]) && c8.inert && /^Card 1 of 5\. Fulfillment: .*1 − \|Dispatch/.test(c8.live || ''), JSON.stringify(c8.cards[0]));
  await p.evaluate(() => window.__T2.renderPage()); await sleep(900); await p.keyboard.press('Escape'); await sleep(400);
  const c6 = await p.evaluate(() => ({ gone: !document.querySelector('.wrp'), focus: !!(document.activeElement && document.activeElement.hasAttribute('data-glw-present')), inert: [...document.body.children].some((n) => n.inert) }));
  check('C6 · closing Present after the page was redrawn underneath gives focus back to Present, and nothing stays inert', c6.gone && c6.focus && !c6.inert, JSON.stringify(c6));

  // C9, C10 — the Data page
  await X.go('data');
  const c9 = await p.evaluate(() => ({ labels: [...document.querySelectorAll('.hm-now [data-hm-dt]')].map((b) => b.getAttribute('aria-label')), stops: [...document.querySelectorAll('.dt-tabs [role="tab"]')].filter((b) => b.tabIndex === 0).length, tabs: document.querySelectorAll('.dt-tabs [role="tab"]').length }));
  check('C9 · “In the dashboard now”: each Open button names what it opens', c9.labels.length >= 3 && c9.labels.every((l) => /^Open \S/.test(l || '')) && new Set(c9.labels).size === c9.labels.length, c9.labels.join(', '));
  check('C10 · the Data tab bar is one Tab stop (the arrow keys move between tabs)', c9.tabs > 2 && c9.stops === 1, `${c9.stops} of ${c9.tabs} tabs in the Tab order`);

  // C4, C5, C12 — readability tokens; Light keeps its own
  const tok = async () => p.evaluate(() => { const cs = getComputedStyle(document.documentElement), pg = document.getElementById('page'), bar = document.querySelector('.sumt td.bar i'); return { bad: cs.getPropertyValue('--bad').trim().toUpperCase(), good: cs.getPropertyValue('--good').trim().toUpperCase(), faint: cs.getPropertyValue('--faint').trim().toUpperCase(), page: getComputedStyle(pg).backgroundColor, bar: bar ? getComputedStyle(bar).backgroundColor : null }; });
  await X.go('summary');
  await X.theme('dark'); const D = await tok(); await X.theme('abyss'); const Am = await tok(); await X.theme('glass'); const G = await tok(); await X.theme('light'); const L = await tok();
  check('C4 · Dark: the status colours come from the redesign (red #F07B6E, green #6CC68A on the cards) and the summary bars are a deeper green under white text', D.bad === '#F07B6E' && D.good === '#6CC68A' && D.bar === 'rgb(46, 107, 67)', JSON.stringify({ bad: D.bad, good: D.good, bar: D.bar }));
  check('C5 · Dune: the field under the page is a shade deeper, the status colours come from the redesign', /rgba\(16, 28, 22, 0\.25\)/.test(Am.page) && Am.good === '#3F6B2A' && Am.bad === '#8E2B23', JSON.stringify({ page: Am.page, good: Am.good }));
  check('C12 · Glass: the faint labels are #5E6B74 (4.5:1 or more on white)', G.faint === '#5E6B74', G.faint);
  check('Light (corporate) keeps its own colours: red #B8312F, faint #8A949C, no field under the page, the pale summary bar', L.bad === '#B8312F' && L.faint === '#8A949C' && /rgba\(0, 0, 0, 0\)|transparent/.test(L.page) && L.bar === 'rgb(123, 200, 143)', JSON.stringify(L));

  // C2 — phone: the title clears the logo tile
  const lap = [];
  for (const th of ['glass', 'dark', 'abyss']) { await p.setViewportSize({ width: 1440, height: 900 }); await X.theme(th); await p.setViewportSize({ width: 390, height: 800 }); /* the Theme picker is hidden at phone width */
    for (const pg of ['overview', 'channel', 'customers', 'trend']) { await X.go(pg); const o = await p.evaluate(() => { const lg = document.querySelector('#page > .corplogo'), h = document.querySelector('#page .pagehead h2'); if (!lg || !h) return 'none'; const l = lg.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(h); return [...rg.getClientRects()].some((q) => q.width && q.left < l.right && q.right > l.left && q.top < l.bottom && q.bottom > l.top) ? 'overlap' : 'clear'; }); if (o !== 'clear') lap.push(th + '/' + pg + ':' + o); } }
  await p.setViewportSize({ width: 1440, height: 900 });
  check('C2 · at 390 px the page title clears the logo tile (Glass, Dark, Dune; Overview, Channel, Customers, Trend)', lap.length === 0, lap.join(', ') || 'all clear');

  // C7 — tidy screenshots never stretch a visual past its own size
  await X.theme('glass'); await X.go('overview');
  await p.evaluate(() => { window.__SPLAST = null; });
  await p.click('#btnShot'); await p.click('#shotPick'); await p.waitForSelector('.spgrid');
  await p.click('#spNone'); await p.evaluate(() => { [...document.querySelectorAll('[data-spk]')].forEach((c, i) => { if ([0, 1, 3, 4].indexOf(i) >= 0) c.click(); }); });
  await p.check('input[name=spMode][value="stack"]'); await p.check('input[name=spCols][value="auto"]');
  const dl7 = p.waitForEvent('download', { timeout: 60000 }).catch(() => null); await p.click('#modalRoot .btn.pri'); await dl7; await sleep(500);
  const c7 = await p.evaluate(() => window.__SPLAST); await p.evaluate(() => { document.getElementById('modalRoot').innerHTML = ''; }); await p.keyboard.press('Escape');
  const ws7 = c7 ? [].concat.apply([], c7.rows) : [];
  check('C7 · “Tidy” screenshot: a half-width visual alone on its row is drawn at its own width, not stretched', ws7.length >= 3 && Math.min.apply(null, ws7) < Math.max.apply(null, ws7) * 0.75, JSON.stringify(c7 && c7.rows));

  // A6 — the masters move Daily FC and Dispatch, not CDP and Monthly FC: said in the page head and on the Data page
  await X.theme('light'); await X.load('customer-master-override-synthetic.csv');
  const a6 = await p.evaluate(() => ({ head: window.__MW.note(), card: document.getElementById('page').innerText }));
  check('A6 · with a customer master that moves lines to another channel, the page head says CDP and Monthly FC keep the file’s, the Data page explains it', /CDP and Monthly FC keep the file's channel, region and depot/.test(a6.head) && /CDP and Monthly FC have no customer and keep the file's/.test(a6.card), a6.head.slice(-80));

  // A3 — sales outside the dates shown are not counted (a sales file running 20 days past the workbook)
  const SRC = path.join(TMP, 'actual-sales-cp-transit-synthetic.xlsx'), wbS = XLSX.read(fs.readFileSync(SRC)), wsS = wbS.Sheets[wbS.SheetNames[0]], aoa = XLSX.utils.sheet_to_json(wsS, { header: 1, defval: null, raw: true });
  const ci = aoa[0].indexOf('Invoice Date'), ni = aoa[0].indexOf('Invoice Number'), MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; let inv = 900000;
  const late = [aoa[0]].concat(aoa.slice(1).map((r) => { const x = r.slice(), m = String(r[ci]).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/); if (!m) return x; const d = new Date(Date.UTC(2000 + +m[3], MON.indexOf(m[2]), +m[1] + 20)); x[ci] = d.getUTCDate() + '-' + MON[d.getUTCMonth()] + '-' + String(d.getUTCFullYear()).slice(2); if (ni >= 0) x[ni] = String(++inv); return x; }));
  const wbL = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbL, XLSX.utils.aoa_to_sheet(late), 'data'); fs.writeFileSync(path.join(TMP, 'actual-sales-late.xlsx'), XLSX.write(wbL, { type: 'buffer', bookType: 'xlsx' }));
  await X.load('actual-sales-late.xlsx'); await X.go('cp360');
  const a3 = await p.evaluate(() => { const Z = window.__CPF.data(), sl = window.__T.slice(), days = Z.days.reduce((s, x) => s + x.gross, 0); const after = window.__T.S.sales.filter((r) => r.d > sl.to).length; return { gross: Z.T.gross, days, after, to: sl.to, pvSa: window.__PV.data().T.sa }; });
  check('A3 · with no dates chosen, sales after the last date shown are left out: the Gross tile equals the day table, Plan vs Sales agrees', a3.after > 0 && near(a3.gross, a3.days, 1) && a3.pvSa > 0, `${a3.after} sales lines after ${a3.to}; gross ${Math.round(a3.gross)} = days ${Math.round(a3.days)}`);
  check('A · no console errors, nothing sent anywhere', X.errs.length === 0 && X.reqs.length === 0, X.errs.slice(0, 3).join(' | '));
  await X.ctx.close();

  // A5 — Meridian under a slicer its rows do not carry: none counted, the page says why (as the email and the Trend Explorer do)
  { require('../tools/make-meridian.cjs').makeMeridianSpecies(TMP, XLSX, fs, path);
    const M = await open(b), r = M.p; await M.load('compiled-data-nov-synthetic.xlsx'); await M.go('data');
    await r.setInputFiles('#mtFile', [path.join(TMP, 'meridian-species-synthetic.xlsx')]); await r.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await r.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1800);
    const a5 = await r.evaluate(() => { const S = window.__T.S, T2 = window.__T2, n0 = T2.mtSliceX().length, sku = S.rows.find((x) => x.k === 'a' && x.sku && x.sku !== '(none)').sku; T2.applyFilters({ sku: [sku] }); return { n0, n1: T2.mtSliceX().length, sku }; });
    await M.go('summary'); const tx = await r.evaluate(() => document.getElementById('page').innerText);
    check('A5 · under the SKU slicer no Meridian row is added (default-deny, as the email and the Trend Explorer), and the page says Meridian rows carry no SKU', a5.n0 > 0 && a5.n1 === 0 && /Meridian direct sales are not counted here: their rows carry no SKU/.test(tx), `${a5.n0} Meridian rows → ${a5.n1} under SKU ${a5.sku}`);
    check('A5 · no console errors', M.errs.length === 0, M.errs.slice(0, 3).join(' | ')); await M.ctx.close(); }

  /* ---------------- B · privacy and data safety ---------------- */
  console.log('\nB. Privacy and data safety');
  // B2 — item codes named after built-in object fields change nothing
  const csv = fs.readFileSync(path.join(TMP, 'compiled-data-synthetic.csv'), 'utf8').split(/\r?\n/), hd = csv[0].split(','), si = hd.findIndex((h) => /^itemcode$/i.test(h.trim()));
  const variant = (code) => { const L = csv.slice(); const row = L[1].split(','); row[si] = code; L[1] = row.join(','); const f = path.join(TMP, 'cd-' + code.replace(/\W/g, 'x') + '.csv'); fs.writeFileSync(f, L.join('\n')); return f; };
  const kpis = async (f) => { const Y = await open(b); await Y.load(f); await Y.go('skus'); const r = await Y.p.evaluate(() => { const m = window.__T.agg(window.__T.slice().rows); return { fulfil: m.fulfil, fcacc: m.fcacc, short: m.SHORT, proto: Object.getOwnPropertyNames(Object.prototype).filter((k) => /^(n|kg|desc|w|v|sa|code)$/.test(k)), desc: Object.keys(window.__T.S.skuDesc).length }; }); r.errs = Y.errs.length; await Y.ctx.close(); return r; };
  const kp = await kpis(variant('__proto__')), kb = await kpis(variant('zz_proto_zz'));
  check('B2 · an item code “__proto__” gives the same figures as any other code, touches no shared object, keeps its description', si >= 0 && near(kp.fulfil, kb.fulfil, 1e-12) && near(kp.fcacc, kb.fcacc, 1e-12) && kp.proto.length === 0 && kp.desc === kb.desc && kp.errs === 0, JSON.stringify({ fulfil: kp.fulfil, fcacc: kp.fcacc, desc: [kp.desc, kb.desc] }));

  // B5, B6 — a sheet made 16,384 columns wide by one stray cell, and a damaged file
  const wbC = XLSX.read(fs.readFileSync(path.join(TMP, 'compiled-data-synthetic.xlsx'))), shC = wbC.Sheets[wbC.SheetNames[0]]; shC.XFD1 = { t: 's', v: 'stray' }; const rg = XLSX.utils.decode_range(shC['!ref']); rg.e.c = 16383; shC['!ref'] = XLSX.utils.encode_range(rg);
  fs.writeFileSync(path.join(TMP, 'cd-stray-XFD1.xlsx'), XLSX.write(wbC, { type: 'buffer', bookType: 'xlsx', compression: true }));
  const bytes = fs.readFileSync(path.join(TMP, 'compiled-data-synthetic.xlsx')); fs.writeFileSync(path.join(TMP, 'cd-truncated.xlsx'), bytes.subarray(0, Math.floor(bytes.length / 2)));
  const Y = await open(b), q = Y.p;
  await Y.go('data'); await q.setInputFiles('#fileIn', path.join(TMP, 'compiled-data-synthetic.xlsx')); await q.waitForSelector('#modalRoot .modal', { timeout: 60000 });
  const n0 = await q.evaluate(() => ((document.querySelector('#modalRoot .modal').innerText.match(/([\d,]+) rows read/) || [])[1] || '')); await q.evaluate(() => { document.getElementById('modalRoot').innerHTML = ''; });
  const t0 = Date.now(); await q.setInputFiles('#fileIn', path.join(TMP, 'cd-stray-XFD1.xlsx')); const m5 = await q.waitForSelector('#modalRoot .modal', { timeout: 60000 }).catch(() => null); const ms5 = Date.now() - t0;
  const t5 = m5 ? await q.evaluate(() => document.querySelector('#modalRoot .modal').innerText) : ''; await q.evaluate(() => { document.getElementById('modalRoot').innerHTML = ''; });
  check('B5 · a workbook with one stray cell in column XFD reads normally (no freeze, every row)', !!m5 && !!n0 && t5.indexOf(n0 + ' rows read') >= 0 && ms5 < 20000, `${ms5} ms · ${(t5.match(/[\d,]+ rows read/) || [''])[0]} (the same workbook without the stray cell: ${n0})`);
  await q.setInputFiles('#fileIn', path.join(TMP, 'cd-truncated.xlsx')); await q.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null);
  const t6 = await q.evaluate(() => (document.querySelector('#modalRoot .modal') || {}).innerText || ''); await q.evaluate(() => { document.getElementById('modalRoot').innerHTML = ''; });
  check('B6 · a damaged file is described in plain words (the reader’s own words only in brackets)', /damaged or incomplete/.test(t6) && /save it again as \.xlsx or \.csv/.test(t6), (t6.match(/This file is damaged[^\n]*/) || [''])[0].slice(0, 120));

  // B1 — "Clear all data" leaves no backup behind
  await Y.load('compiled-data-synthetic.xlsx'); await sleep(2500);
  const bk0 = await q.evaluate(async () => (await window.__T2.bkList()).map((x) => x.data && x.data.enc));
  await Y.go('data'); await q.click('#btnClear'); await sleep(1500);
  const bk1 = await q.evaluate(async () => (await window.__T2.bkList()).length);
  check('B1 · “Clear all data” removes the backups kept in this browser too', bk0.length > 0 && bk1 === 0, `backups ${bk0.length} → ${bk1}`);

  // B4 — a limited user's copy carries only the cleaning rules about their own lines
  for (const f of ['compiled-data-synthetic.xlsx', 'customer-master-synthetic.csv']) await Y.load(f);
  const b4 = await q.evaluate(() => { const S = window.__T.S, T2 = window.__T2; const onlyB = (k) => { const P = {}; S.rows.forEach((r) => { if (r[k] && r[k] !== '(none)') (P[r[k]] = P[r[k]] || new Set()).add(r.p); }); return Object.keys(P).filter((c) => P[c].size === 1 && P[c].has('Lumora')); };
    const bSku = onlyB('sku')[0], sSku = S.rows.find((r) => r.p === 'Orvex' && r.sku && r.sku !== '(none)').sku, bCu = onlyB('bp')[0];
    S.mclean = { codes: [{ from: bSku, to: '8888000000002', note: 'lumora only' }, { from: sSku, to: '7777000000001', note: 'orvex' }], cust: { [bCu]: { v: { 'channel - final': 'Key account' } } } };
    const pl = T2.scopedPayload({ p: ['Orvex'] }), full = T2.dataPayload(); S.mclean = null; return { bSku, sSku, bCu, lim: pl.mclean || null, full: full.mclean || null }; });
  check('B4 · a copy for a user limited to Orvex keeps the Orvex item rule and drops the Lumora-only item and customer rules (the full copy keeps all)', b4.lim && b4.lim.codes.length === 1 && b4.lim.codes[0].from === b4.sSku && !Object.keys(b4.lim.cust || {}).length && b4.full && b4.full.codes.length === 2 && Object.keys(b4.full.cust).length === 1, JSON.stringify(b4.lim));

  // B1 (sign-in) and C1 — turning sign-in on drops the readable backups; signing out closes Present
  await sleep(2500); const bk2 = await q.evaluate(async () => (await window.__T2.bkList()).map((x) => x.data && x.data.enc));
  await q.click('#btnApp'); await q.check('input[name="dlMode"][value="data"]'); await sleep(300);
  await q.fill('#dlAu', 'ayoub'); await q.fill('#dlAp', ADMIN); await q.fill('#dlAp2', ADMIN); await q.fill('.rcp [data-r="u"]', 'viewer1'); await q.fill('.rcp [data-r="p"]', VIEW);
  await q.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  await Promise.all([q.waitForEvent('download', { timeout: 60000 }), q.click('#modalRoot .btn.pri')]); await sleep(2500);
  const bk3 = await q.evaluate(async () => (await window.__T2.bkList()).map((x) => x.data && x.data.enc));
  check('B1 · turning sign-in on drops every backup that holds readable rows', bk2.some((e) => !e) && bk3.every((e) => e === 1), `before ${JSON.stringify(bk2)} → after ${JSON.stringify(bk3)}`);
  await Y.theme('glass'); await Y.go('overview'); await q.click('[data-glw-present]'); await sleep(700);
  const open1 = await q.evaluate(() => !!document.querySelector('.wrp'));
  await q.evaluate(() => { const b = document.getElementById('btnLock'); if (b) b.click(); }); await sleep(1500);
  const c1 = await q.evaluate(() => ({ wrp: !!document.querySelector('.wrp'), login: !!document.getElementById('lgU'), inert: [...document.body.children].some((n) => n.inert), user: window.__T.S.user }));
  check('C1 · signing out while Present is open removes it: no figure stays on screen, the sign-in screen is usable', open1 && !c1.wrp && c1.login && !c1.inert && c1.user === null, JSON.stringify(c1));
  check('B · no console errors, nothing sent anywhere', Y.errs.length === 0 && Y.reqs.length === 0, Y.errs.slice(0, 3).join(' | '));
  await Y.ctx.close();

  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' audit checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
