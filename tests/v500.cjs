/* v5.0.0 · the customer master's cleaning reaches every Actual Sales line, and the yield check (synthetic data only).
 * Files are made here from the synthetic set: an item master with realistic yields (one item 5 points off Dispatch), and
 * Actual Sales whose Weight is changed on three items by known factors (one red, one amber, one inside the tolerance) and
 * whose HO quantity is taken off some lines. Every expected figure is worked out here from those files.
 * Run:  node build.mjs && node tests/v500.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v500 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v500-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => a != null && b != null && Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b));
const num = (v) => { const x = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(x) ? x : 0; };

(async () => {
  console.log('v5.0.0 — the customer master\'s cleaning on Actual Sales, and the yield check');
  make(TMP, 9000);
  const E = JSON.parse(fs.readFileSync(path.join(TMP, 'masters-clean-synthetic.expect.json'), 'utf8'));
  /* ---- the dispatch yield of every item code, from the workbook itself ---- */
  const wb0 = XLSX.read(fs.readFileSync(path.join(TMP, 'compiled-data-synthetic.xlsx'))), A0 = XLSX.utils.sheet_to_json(wb0.Sheets[wb0.SheetNames[0]], { header: 1, raw: true });
  const DY = {}; A0.slice(1).forEach((r) => { if (String(r[2]).trim() !== 'Dispatch') return; const c = String(r[8] || '').trim(), w = num(r[14]), v = num(r[15]); if (!c || !(w > 0) || !(v > 0)) return; const o = DY[c] || (DY[c] = { w: 0, v: 0 }); o.w += w; o.v += v; });
  /* ---- Actual Sales with known yield changes ---- */
  const ws = XLSX.read(fs.readFileSync(path.join(TMP, 'actual-sales-from-dispatch-synthetic.xlsx'))), SA = XLSX.utils.sheet_to_json(ws.Sheets[ws.SheetNames[0]], { header: 1, raw: true }), H0 = SA[0];
  const ci = (h) => H0.indexOf(h), cI = ci('Item 2'), cW = ci('Weight'), cH = ci('HO Volume-2');
  const ho = {}; SA.slice(1).forEach((r) => { const c = String(r[cI]); ho[c] = (ho[c] || 0) + num(r[cH]); });
  const codes = Object.keys(ho).filter((c) => DY[c]).sort((a, b) => ho[b] - ho[a]), RED = codes[0], AMB = codes[1], OK = codes[2], CONV = codes[3];
  const FAC = { [RED]: 1.08, [AMB]: 0.97, [OK]: 1.01 };
  let convLines = 0, convQ = 0; SA.slice(1).forEach((r, i) => { const c = String(r[cI]); if (FAC[c]) r[cW] = Math.round(num(r[cW]) * FAC[c] * 100) / 100; if (c === CONV && i % 2 === 0) { r[cH] = null; convLines++; convQ += num(r[cW]); } });
  const wbS = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbS, XLSX.utils.aoa_to_sheet(SA), 'data'); const SALES = path.join(TMP, 'actual-sales-yield.xlsx'); fs.writeFileSync(SALES, XLSX.write(wbS, { type: 'buffer', bookType: 'xlsx', compression: true }));
  const SY = {}; SA.slice(1).forEach((r) => { const c = String(r[cI]), q = num(r[cW]), h = r[cH] == null ? null : num(r[cH]); if (!c || !q || h == null || !h) return; const o = SY[c] || (SY[c] = { q: 0, h: 0 }); o.q += Math.abs(q); o.h += Math.abs(h); });
  /* ---- an item master with the dispatch yield as "Yield %-Y 2026", one item 5 points off ---- */
  const imTxt = fs.readFileSync(path.join(TMP, 'item-master-synthetic.csv'), 'utf8').split(/\r?\n/), imH = imTxt[0].split(','), iy = imH.indexOf('Yield %-Y 2026'), icode = imH.indexOf('ITEM CODE');
  const MOFF = codes.slice(4).find((c) => imTxt.some((l) => l.split(',')[icode] === c));
  const DESC = {}; A0.slice(1).forEach((r) => { const c = String(r[8] || '').trim(), d = String(r[9] || '').trim(); if (c && d && !DESC[d]) DESC[d] = c; }); const idesc = imH.indexOf('Item Descriptions');
  const imOut = [imTxt[0]].concat(imTxt.slice(1).filter(Boolean).map((l) => { const x = l.split(','), c = DY[x[icode]] ? x[icode] : (DESC[x[idesc]] || x[icode]), d = DY[c]; if (d) { let y = d.w / d.v * 100; if (c === MOFF) y += 5; x[iy] = y.toFixed(2) + '%'; } return x.join(','); }));
  const IM = path.join(TMP, 'item-master-yield.csv'); fs.writeFileSync(IM, imOut.join('\r\n'));

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1100); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); } };
  const setF = (f) => p.evaluate((f) => { const o = {}; Object.keys(window.__T.S.f).forEach((k) => { o[k] = Array.isArray(window.__T.S.f[k]) ? [] : ''; }); window.__T2.applyFilters(Object.assign(o, f)); }, f);
  await load([path.join(TMP, 'compiled-data-synthetic.xlsx')]); await load([IM]); await load([path.join(TMP, 'customer-master-clean-synthetic.csv')]); await load([SALES]);

  console.log('\n1. The customer master on every Actual Sales line');
  const keys = await p.evaluate(() => window.__T.S.cm.attrs.filter((a) => a.use).map((a) => ({ key: a.key, label: a.label })));
  const same = await p.evaluate((keys) => { const S = window.__T.S; window.__T2.salesView({ ch: [], cu: [] }); const D = {}, bad = []; let nS = 0, nC = 0;
    S.rows.forEach((r) => { if ((r.k === 'a' || r.k === 'f') && r.bp && r.bp !== '(none)') D[r.bp] = D[r.bp] || r; });
    S.sales.forEach((r) => { nS++; const d = D[r.cu]; if (!d) return; nC++; keys.forEach((k) => { if (r[k.key] !== d[k.key]) bad.push(r.cu + ' ' + k.label + ': ' + r[k.key] + ' vs ' + d[k.key]); }); });
    return { nS, nC, bad: bad.slice(0, 4), nb: bad.length, ex: S.sales.find((r) => D[r.cu]) }; }, keys);
  check('every sales line carries the customer master\'s columns (' + keys.map((k) => k.label).join(', ') + '), the same values as the Daily FC and Dispatch lines of its customer', keys.length >= 5 && same.nC > 100 && same.nb === 0, same.nC + ' of ' + same.nS + ' sales lines have a customer that also dispatches' + (same.nb ? ' · ' + same.bad.join(' | ') : ''));
  const gk = keys.find((k) => /customer group/i.test(k.label)).key;
  const sl1 = await p.evaluate((gk) => { const S = window.__T.S, vals = {}; S.sales.forEach((r) => { vals[r[gk]] = (vals[r[gk]] || 0) + 1; }); const v = Object.keys(vals).filter((x) => x[0] !== '(').sort((a, b) => vals[b] - vals[a])[0];
    const want = S.sales.filter((r) => r[gk] === v).length; const f = {}; f[gk] = [v]; window.__T2.applyFilters(f);
    const sv = window.__T2.salesView({ ch: [], cu: [] }).sales.length, pv = window.__PV.data().T; const all = S.sales.length; window.__T2.applyFilters({ [gk]: [] });
    return { v, want, sv, all, pvSa: pv.sa }; }, gk);
  check('a customer master slicer (Customer Group) narrows the sales on every page that reads them — no longer only on Plan vs Sales', sl1.sv === sl1.want && sl1.want < sl1.all && sl1.want > 0, sl1.v + ': ' + sl1.all + ' → ' + sl1.sv + ' sales lines (want ' + sl1.want + ')');
  await setF({ [gk]: [sl1.v] }); await go('sales');
  const note1 = await p.evaluate(() => document.getElementById('page').textContent);
  check('the Sales page says the customer master slicers apply to the sales too', /customer master slicers \(Customer Group\) apply to the sales too/.test(note1));
  await setF({ [gk]: [] });

  console.log('\n2. A cleaning in the tool reaches the sales lines');
  await go('data'); await p.click('.dt-tabs [data-dt="masters"]'); await sleep(300); await p.click('[data-mctab="cust"]'); await sleep(500);
  const listed = await p.evaluate(() => [...document.querySelectorAll('tr[data-mccode]')].map((t) => t.getAttribute('data-mccode'))), sold = await p.evaluate(() => [...new Set(window.__T.S.sales.map((r) => r.cu))]);
  const ua = Object.keys(E.issues).find((c) => E.issues[c] === 'Channel - Final' && listed.indexOf(c) >= 0 && sold.indexOf(c) >= 0);
  const cols = await p.evaluate(() => window.__MC.cols()), gi = cols.indexOf('Customer Group');
  await p.fill('tr[data-mccode="' + ua + '"] .mcCell[data-mcj="0"]', 'Retail'); await p.fill('tr[data-mccode="' + ua + '"] .mcCell[data-mcj="' + gi + '"]', 'Key Accounts'); await p.click('#mcSave'); await sleep(1800);
  const fx = await p.evaluate(([c, gk]) => { const S = window.__T.S; window.__T2.salesView({ ch: [], cu: [] }); const Sa = S.sales.filter((r) => r.cu === c), R = S.rows.filter((r) => r.k === 'a' && r.bp === c);
    const pvC = window.__PV.data().cust.find((x) => x.code === c); return { n: Sa.length, ch: [...new Set(Sa.map((r) => r.ach))], grp: [...new Set(Sa.map((r) => r[gk]))], dch: [...new Set(R.map((r) => r.ch))], pv: pvC ? { ch: pvC.ch, sa: pvC.sa } : null }; }, [ua, gk]);
  check('the "Unassigned" customer fixed in Customer grouping (channel Retail, Customer Group Key Accounts): every sales line of it reads both, as its dispatch lines do', fx.n > 0 && fx.ch.join() === 'Retail' && fx.grp.join() === 'Key Accounts' && fx.dch.join() === 'Retail', ua + ' · ' + fx.n + ' sales lines');
  const grpSale = await p.evaluate(([c, gk]) => { window.__T2.applyFilters({ [gk]: ['Key Accounts'] }); const sv = window.__T2.salesView({ ch: [], cu: [] }).sales.filter((r) => r.cu === c).length, pv = window.__PV.data().cust.find((x) => x.code === c); window.__T2.applyFilters({ [gk]: [] }); return { sv, pv: pv ? pv.sa : 0 }; }, [ua, gk]);
  check('under Customer Group = Key Accounts that customer\'s sales are in, on the sales pages and on Plan vs Sales', grpSale.sv === fx.n && grpSale.pv > 0, grpSale.sv + ' lines · ' + Math.round(grpSale.pv) + ' KG on Plan vs Sales');
  const mw = await p.evaluate(() => { window.__T2.renderPage('data'); return { st: window.__MW.stats().sales, card: (document.getElementById('mwCard') || {}).textContent || '' }; });
  check('the Data page says it: the sales lines carry the customer master\'s columns, read through your cleaning', mw.st.chg.ya > 100 && /sales lines carry the customer master.s columns/.test(mw.card), mw.st.chg.ya + ' sales lines');
  /* undo: the master's value is back on the sales */
  await go('data'); await p.click('.dt-tabs [data-dt="masters"]'); await sleep(300); await p.click('[data-mctab="cust"]'); await sleep(400); await p.selectOption('#mcF', 'fixed'); await sleep(400);
  const mv = await p.evaluate((a) => document.querySelector('tr[data-mccode="' + a + '"] .mcCell[data-mcj="0"]').title.replace('Customer master: ', ''), ua);
  await p.fill('tr[data-mccode="' + ua + '"] .mcCell[data-mcj="0"]', mv); await p.click('#mcSave'); await sleep(1800);
  const back = await p.evaluate((c) => { window.__T2.salesView({ ch: [], cu: [] }); return [...new Set(window.__T.S.sales.filter((r) => r.cu === c).map((r) => r.ach))]; }, ua);
  check('setting the channel back to the master\'s value brings the master\'s channel back on the sales lines too', back.length === 1 && back[0] !== 'Retail', back.join());

  console.log('\n3. The depot clean-up rules on the sales depots');
  const dep = await p.evaluate(() => { const S = window.__T.S, kg = {}; S.rows.forEach((r) => { if (r.k === 'a' && r.dp && r.dp[0] !== '(') kg[r.dp] = (kg[r.dp] || 0) + 1; });
    window.__T2.salesView({ ch: [], cu: [] }); const sk = {}; S.sales.forEach((r) => { sk[r.dp] = (sk[r.dp] || 0) + 1; }); const dp = Object.keys(kg).filter((d) => sk[d]).sort((a, b) => kg[b] - kg[a])[0];
    const nS = sk[dp], before = window.__PV.data().dep.find((x) => x.dp === dp);
    S.settings.depotRules = [{ ch: '*', dp, to: 'Route X' }]; S._dmData = S.settings.depotRules; window.__T2.rebuildIndex(); window.__T2.salesView({ ch: [], cu: [] });
    const after = window.__PV.data().dep, rx = after.find((x) => x.dp === 'Route X'), old = after.find((x) => x.dp === dp), nX = S.sales.filter((r) => r.dp === 'Route X').length;
    return { dp, nS, nX, rx: rx ? { a: rx.a, sa: rx.sa } : null, old: !!old, before: before ? { a: before.a, sa: before.sa } : null, odp: S.sales.filter((r) => r.dp === 'Route X' && r._f && r._f.dp && r._f.dp !== 'Route X').length }; });
  check('a depot merged into a route: its sales lines read the route too, so Plan vs Sales\' depot table sets the route\'s dispatch against its own sales (the old depot is gone from both sides)', dep.nX === dep.nS && dep.rx && near(dep.rx.a, dep.before.a, 1e-9) && near(dep.rx.sa, dep.before.sa, 1e-9) && !dep.old, dep.dp + ' → Route X: ' + dep.nX + ' sales lines · ' + Math.round(dep.rx.a) + ' dispatched / ' + Math.round(dep.rx.sa) + ' sold');
  check('what is kept for saving is the file\'s own depot (the rule sits on top)', dep.odp === dep.nX, dep.odp + ' of ' + dep.nX + ' lines keep the file\'s depot underneath');
  await p.evaluate(() => { const S = window.__T.S; S.settings.depotRules = []; S._dmData = []; window.__T2.rebuildIndex(); window.__T2.salesView({ ch: [], cu: [] }); });
  const undone = await p.evaluate((dp) => window.__T.S.sales.filter((r) => r.dp === 'Route X').length + '/' + window.__T.S.sales.filter((r) => r.dp === dp).length, dep.dp);
  check('removing the rule gives the sales lines their depot back', undone === '0/' + dep.nS, undone);

  console.log('\n4. The yield check');
  await setF({}); await go('planvs');
  const Z = await p.evaluate(() => window.__YC.data());
  const row = (c) => Z.rows.find((r) => r.sku === c);
  const dOk = Object.keys(DY).filter((c) => row(c) && row(c).dn).every((c) => near(row(c).yD, DY[c].w / DY[c].v, 1e-9)), sOk = Object.keys(SY).filter((c) => row(c) && row(c).yS != null).every((c) => near(row(c).yS, SY[c].q / SY[c].h, 1e-9));
  const offD = Object.keys(DY).filter((c) => row(c) && row(c).dn && !near(row(c).yD, DY[c].w / DY[c].v, 1e-9)).slice(0, 3).map((c) => c + ' ' + row(c).yD + ' vs ' + DY[c].w / DY[c].v), offS = Object.keys(SY).filter((c) => row(c) && row(c).yS != null && !near(row(c).yS, SY[c].q / SY[c].h, 1e-9)).slice(0, 3).map((c) => c + ' ' + row(c).yS + ' vs ' + SY[c].q / SY[c].h);
  check('per item code: Dispatch\'s Weight ÷ Volume and Actual Sales\' Weight ÷ HO Volume, as worked out from the two files', Z.rows.length > 10 && dOk && sOk, Z.rows.length + ' item codes · ' + Z.nCmp + ' with both' + (offD.length ? ' · D: ' + offD.join(' | ') : '') + (offS.length ? ' · S: ' + offS.join(' | ') : ''));
  const r1 = row(RED), r2 = row(AMB), r3 = row(OK);
  check('the item whose sales Weight is 8% up is red (6+ points apart), the one 3% down amber, the one 1% up inside the 2-point tolerance', r1.sev === 2 && /Sales yield differs/.test(r1.st) && r2.sev === 1 && /Sales yield differs/.test(r2.st) && !/Sales yield differs/.test(r3.st),
    RED + ' ' + (r1.dS * 100).toFixed(1) + ' pts · ' + AMB + ' ' + (r2.dS * 100).toFixed(1) + ' pts · ' + OK + ' ' + (r3.dS * 100).toFixed(1) + ' pts');
  const mvWant = SY[RED].h - SY[RED].q / (DY[RED].w / DY[RED].v);
  check('KG moved: the sales\' own HO KG less what Dispatch\'s yield makes of their finished-product KG', near(r1.moved, mvWant, 1e-9), Math.round(r1.moved) + ' KG for ' + RED);
  const rm = row(MOFF);
  check('the item master\'s "Yield %-Y 2026" is read (the year of the data); the item 5 points off is flagged "Item master differs"', Z.imCol === 'Yield %-Y 2026' && rm && near(rm.dM, 0.05, 1e-3) && /Item master differs/.test(rm.st) && Z.rows.filter((r) => /Item master differs/.test(r.st)).length === 1, MOFF + ' ' + (rm.dM * 100).toFixed(2) + ' pts');
  const rc = row(CONV);
  check('sales lines with one quantity only are counted as converted with the dispatch yield, never as a difference', rc.cn === convLines && Z.nConv >= convLines && rc.sev === 0, rc.cn + ' lines of ' + CONV);
  const yC = DY[CONV].w / DY[CONV].v;
  check('an empty HO cell is a missing quantity, not 0 KG: those lines count in HO-equivalent KG as their Weight ÷ the dispatch yield (until v4.9.0 they counted 0 and dropped out of Plan vs Sales)', rc.ckg > 0 && Math.abs(rc.ckg - convQ / yC) <= 0.03 * (convQ / yC), Math.round(rc.ckg) + ' KG HO-eq. (want about ' + Math.round(convQ / yC) + ')');
  const ui = await p.evaluate(() => { const a = document.querySelector('.yc-alert'), card = document.getElementById('ycCard'), g = document.querySelector('#page .grid'); return { first: g && g.firstElementChild === a, a: a ? a.textContent : '', red: a && a.classList.contains('red'), card: !!card, rows: card ? card.querySelectorAll('tbody tr').length : 0, red2: card ? card.querySelectorAll('tr.yc-row2').length : 0, amb: card ? card.querySelectorAll('tr.yc-row1').length : 0 }; });
  check('Plan vs Sales opens with a red strip naming the item codes and the KG they move; section 4 lists the flagged ones, red and amber', ui.first && ui.red && new RegExp(Z.nDiff + ' item codes?: the Actual Sales yield').test(ui.a) && ui.a.indexOf(RED) >= 0 && ui.card && ui.rows === Z.rows.filter((r) => r.sev > 0).length && ui.red2 >= 1 && ui.amb >= 1, ui.a.slice(0, 120));
  const sc0 = await p.evaluate(() => Math.round(document.getElementById('ycCard').getBoundingClientRect().top)); await p.click('.yc-go'); await sleep(1500); const sc = await p.evaluate(() => ({ t: Math.round(document.getElementById('ycCard').getBoundingClientRect().top), h: innerHeight }));
  check('“See 4 · Yield check” takes you to the section (just below the sticky header)', sc0 > sc.h && sc.t >= 0 && sc.t < sc.h / 2, 'its top: ' + sc0 + ' → ' + sc.t + ' px')
  await p.selectOption('#ycShow', 'all'); await sleep(300); const all = await p.evaluate(() => document.querySelector('#ycT .tbar span').textContent);
  check('“All item codes” lists every one', new RegExp('^' + Z.rows.length + ' rows').test(all), all);
  await p.fill('#ycTol', '7'); await p.dispatchEvent('#ycTol', 'change'); await sleep(1200);
  const Z7 = await p.evaluate(() => ({ tol: window.__YC.tol(), d: window.__YC.data(), saved: window.__T.S.settings.yieldTol }));
  check('the tolerance is yours: at 7 points the 8% item stays flagged, the 3% one is not; it is kept with the settings', near(Z7.tol, 0.07, 1e-9) && Z7.saved === 0.07 && Z7.d.rows.find((r) => r.sku === RED).dS > 0.07 === /Sales yield differs/.test(Z7.d.rows.find((r) => r.sku === RED).st) && !/Sales yield differs/.test(Z7.d.rows.find((r) => r.sku === AMB).st), Z7.d.nDiff + ' flagged at 7 pts');
  await p.fill('#ycTol', '2'); await p.dispatchEvent('#ycTol', 'change'); await sleep(1200);
  const prodOf = r1.p; await setF({ p: [prodOf === 'Orvex' ? 'Lumora' : 'Orvex'] }); const Zp = await p.evaluate(() => window.__YC.data()); await setF({});
  check('the page\'s slicers apply: under the other product the red item is not there', !Zp.rows.some((r) => r.sku === RED) && Zp.rows.length > 0, Zp.rows.length + ' item codes');
  await go('data'); await p.click('.dt-tabs [data-dt="quality"]').catch(() => {}); await sleep(400);
  const dq = await p.evaluate(() => { const w = [...document.querySelectorAll('.watch .w')].find((x) => /Yield: Dispatch against Actual Sales/.test(x.textContent)); const t = document.querySelector('.dt-tabs [data-dt="quality"]'); return { w: w ? w.className + ' ' + w.textContent.slice(0, 90) : '', badge: t ? t.textContent : '' }; });
  check('the Data page\'s Data quality lists it (whole file) and the Quality tab counts it', /w r/.test(dq.w) && /\d/.test(dq.badge), dq.w + ' · tab: ' + dq.badge);
  const sh = await p.evaluate(() => window.__YC.sheet());
  check('the full Excel report gets a “Plan vs Sales — yield check” sheet: every item code, flagged first', sh.length === Z.rows.length + 1 && /Sales yield differs/.test(sh[1][17]) && sh[0][0] === 'Item code', (sh.length - 1) + ' rows · first: ' + sh[1][0]);
  await go('planvs'); await p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
  const ph = await p.evaluate(() => { const c = document.getElementById('ycCard'), a = document.querySelector('.yc-alert'); return { c: c ? c.getBoundingClientRect().right - innerWidth : 99, a: a ? a.getBoundingClientRect().right - innerWidth : 99, sw: document.documentElement.scrollWidth - innerWidth }; });
  check('a phone (390 px): the strip and the section fit the screen', ph.c <= 1 && ph.a <= 1 && ph.sw <= 1, JSON.stringify(ph));
  await p.setViewportSize({ width: 1440, height: 900 });
  check('no page errors, no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv500 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv500 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
