/* v4.8.0 · Executive file: the header button, the pages (Dispatch vs Actual Sales, Consumer Packs), "Opens on", the Range
 * visual and the reader's chart types (synthetic data only). Every file is made through the header's "Executive file" button,
 * the panel's password and the panel's own ticks, then opened as a reader would; its figures are compared with the
 * dashboard's own pages (Plan vs Sales, 360 Consumer Pack) for the same selection. Run:
 *   node build.mjs && node tests/v480.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v480 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v480-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const PANEL_PW = 'Harbor-Lantern-42';
const near = (x, y, tol) => Math.abs((x || 0) - (y || 0)) <= (tol || 0.02) + 1e-7 * Math.max(Math.abs(x || 0), Math.abs(y || 0));
const payloadOf = (file) => { const h = fs.readFileSync(file, 'utf8'), m = h.match(/<script type="application\/json" id="xd">([\s\S]*?)<\/script>/), rec = JSON.parse(m[1]); return rec.z === 'gzip' ? JSON.parse(zlib.gunzipSync(Buffer.from(rec.ct, 'base64')).toString('utf8')) : rec; };

(async () => {
  console.log('v4.8.0 — Executive file: the header button, the pages, Opens on, Range and the reader’s chart types');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), SA = path.join(TMP, 'actual-sales-cp-transit-synthetic.xlsx'), IM = path.join(TMP, 'item-master-packing-synthetic.csv');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(900); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(900); } };
  const closeModal = async () => { if (await p.$('#modalRoot .modal [data-close]')) { await p.click('#modalRoot .modal [data-close]'); await sleep(200); } };
  const clearF = { rg: [], p: [], c: [], ch: [], dp: [], s: [], g: [], bp: [], sku: [], from: '', to: '' };
  const setF = (f) => p.evaluate(([f, c]) => window.__T2.applyFilters(Object.assign({}, c, f || {})), [f, clearF]);

  await load([XL]); await go('overview');

  console.log('\n1. The header button');
  const hb = await p.evaluate(() => { const b = document.getElementById('btnExec'), r = b && b.getBoundingClientRect(), x = document.getElementById('btnExcel').getBoundingClientRect();
    return b ? { shown: !!b.offsetParent, t: b.textContent.trim(), perm: b.getAttribute('data-perm'), afterExcel: r.left > x.left, inBar: !!b.closest('.appbar') } : null; });
  check('the header has an “Executive file” button (beside Excel), shown to users who may export', hb && hb.shown && hb.t === 'Executive file' && hb.perm === 'export' && hb.afterExcel && hb.inBar, JSON.stringify(hb));
  await p.click('#btnExec'); await sleep(350);
  const t1 = await p.evaluate(() => (document.querySelector('#modalRoot .modal h3') || {}).textContent || '');
  check('the first click asks to create the panel password', /Executive file . create its password/.test(t1), t1);
  await p.fill('#xfP1', PANEL_PW); await p.fill('#xfP2', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
  const pg0 = await p.evaluate(() => ({ pages: [...document.querySelectorAll('#modalRoot [data-xfp]')].map((c) => c.getAttribute('data-xfp') + ':' + (c.checked ? 1 : 0) + (c.disabled ? 'D' : '')), home: document.getElementById('xfHome').value,
    noAn: !document.querySelector('#modalRoot [data-xfs="an"]'), hint: (document.querySelector('#modalRoot .xf-pages') || {}).textContent || '' }));
  check('the panel lists the pages: Overview and Analysis ticked, Dispatch vs Actual Sales greyed out until Actual Sales are loaded, Consumer Packs unticked; it opens on Overview',
    pg0.pages.join(' ') === 'ov:1 an:1 ds:0D cp:0 tp:0D yc:0D' && /* v5.1.0: Trade products and Yield check, greyed out until their data is loaded */ pg0.home === 'ov' && pg0.noAn && /Load an Actual Sales file first/.test(pg0.hint), pg0.pages.join(' '));
  await closeModal();
  await load([SA, IM]); await go('overview');
  await p.click('#btnExec'); await sleep(350);
  const ask = await p.evaluate(() => !!document.getElementById('xfPw') && !document.querySelector('#modalRoot .xf'));
  check('next time the button asks for the password before anything is shown', ask);
  await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });

  console.log('\n2. The panel: pages, Opens on, the series and the unit');
  const sy = await p.evaluate(async () => { const q = (s) => document.querySelector('#modalRoot ' + s), h = q('#xfHome'), opt = (v) => [...h.options].find((o) => o.value === v), w = () => new Promise((r) => setTimeout(r, 60));
    const out = { dsOn: !q('[data-xfp="ds"]').disabled, offBefore: ['ds', 'cp'].map((k) => opt(k).disabled), sub0: q('[data-xfds="a"]').disabled && q('#xfCpu').disabled };
    q('[data-xfp="ds"]').click(); q('[data-xfp="cp"]').click(); await w(); out.offAfter = ['ds', 'cp'].map((k) => opt(k).disabled); out.sub1 = !q('[data-xfds="a"]').disabled && !q('#xfCpu').disabled;
    h.value = 'cp'; h.dispatchEvent(new Event('change', { bubbles: true })); q('[data-xfp="cp"]').click(); await w(); out.fellBack = h.value; q('[data-xfp="cp"]').click(); await w();
    out.unit = q('#xfCpu').value; out.unitOpts = [...q('#xfCpu').options].map((o) => o.textContent); return out; });
  check('ticking a page makes it a choice for “Opens on” and enables its options; unticking the page it opens on moves “Opens on” to the first page ticked',
    sy.dsOn && sy.offBefore.every(Boolean) && sy.sub0 && sy.offAfter.every((x) => !x) && sy.sub1 && sy.fellBack === 'ov', JSON.stringify(sy));
  check('Consumer Packs is in trays (as the CP 360 Dashboard) when tray weights are known, or KG', sy.unit === 'tray' && /Trays/.test(sy.unitOpts[0]) && /KG/.test(sy.unitOpts[1]), sy.unitOpts.join(' / '));
  const val1 = await p.evaluate(async () => { const q = (s) => document.querySelector('#modalRoot ' + s), w = () => new Promise((r) => setTimeout(r, 80)), err = () => document.getElementById('xfErr').textContent;
    const on = [...document.querySelectorAll('#modalRoot [data-xfp]')].filter((c) => c.checked); on.forEach((c) => c.click()); await w(); document.querySelector('#modalRoot .mfoot .btn.pri').click(); await w(); const e1 = err();
    on.forEach((c) => c.click()); q('[data-xfds="a"]').click(); q('[data-xfds="sa"]').click(); await w(); document.querySelector('#modalRoot .mfoot .btn.pri').click(); await w(); const e2 = err();
    q('[data-xfds="a"]').click(); q('[data-xfds="sa"]').click(); await w(); return [e1, e2]; });
  check('no page at all, or Dispatch vs Actual Sales with neither series, is refused with the reason', /Tick at least one page/.test(val1[0]) && /tick Dispatch, Actual Sales or both/.test(val1[1]), val1.join(' | '));
  await closeModal();

  /* make a file through the button and the panel; returns its path */
  let seq = 0;
  const makeExec = async (o) => { o = o || {}; await p.click('#btnExec'); await p.waitForSelector('#xfPw', { timeout: 10000 }); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
    await p.evaluate((o) => { const q = (s) => document.querySelector('#modalRoot ' + s), set = (el, on) => { if (el && !el.disabled && el.checked !== on) el.click(); }, sel = (id, v) => { const e = q('#' + id); if (e && v != null && e.value !== v) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } };
      ['ov', 'an', 'ds', 'cp'].forEach((k) => set(q('[data-xfp="' + k + '"]'), (o.pages || ['ov', 'an']).indexOf(k) >= 0));
      if (o.ds) { set(q('[data-xfds="a"]'), !!o.ds.a); set(q('[data-xfds="sa"]'), !!o.ds.sa); }
      if (o.dims) Object.keys(o.dims).forEach((k) => set(q('[data-xfd="' + k + '"]'), !!o.dims[k]));
      if (o.sec) Object.keys(o.sec).forEach((k) => set(q('[data-xfs="' + k + '"]'), !!o.sec[k]));
      set(q('#xfBoth'), !!o.both); const sc = q('input[name="xfScope"][value="' + (o.scope || 'page') + '"]'); if (sc && !sc.checked) sc.click();
      sel('xfPg', o.pg || 'day'); sel('xfCpu', o.cpu); sel('xfHome', o.home); (o.ct || []).forEach((t, i) => sel('xfCt' + i, t)); }, o);
    await p.waitForFunction(() => /summarised lines/.test(document.getElementById('xfSize').textContent), null, { timeout: 60000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .modal .btn.pri')]); const f = path.join(TMP, 'exec-' + (++seq) + '.html'); await dl.saveAs(f); await sleep(300); return f; };
  const openExec = async (file, vp) => { const q = await ctx.newPage(); if (vp) await q.setViewportSize(vp); q.on('pageerror', (e) => errs.push('exec pageerror: ' + e.message)); q.on('console', (m) => { if (m.type() === 'error') errs.push('exec: ' + m.text().slice(0, 200)); });
    await q.addInitScript(() => { window.__TEST__ = true; }); await q.goto('file://' + file); await q.waitForFunction(() => window.__XV, null, { timeout: 30000 }); await sleep(500); return q; };
  const tab = async (q, t) => { await q.evaluate((t) => document.querySelector('#tabs [data-tab="' + t + '"]').click(), t); await sleep(400); };

  console.log('\n3. A file with every page, opening on Dispatch vs Actual Sales (KG)');
  await setF({});
  const F1 = await makeExec({ pages: ['ov', 'an', 'ds', 'cp'], home: 'ds', cpu: 'kg', pg: 'week', dims: { sku: 1 } });
  const P1 = payloadOf(F1);
  const x1 = await openExec(F1);
  const st1 = await x1.evaluate(() => ({ tab: window.__XV.state().tab, tabs: [...document.querySelectorAll('#tabs button')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')), shown: !document.getElementById('tabs').hidden }));
  check('the file opens on the page chosen, with a tab for each page in order', st1.tab === 'ds' && st1.shown && st1.tabs.join('|') === 'Overview|Analysis|Dispatch vs Actual Sales*|Consumer Packs', st1.tabs.join(' | '));
  check('the sales travel as their own summarised lines, with the fields the sales file lacks named; Consumer Packs adds Dispatched and Arrived', P1.sales && P1.sales.n > 0 && P1.sales.M.sa && P1.sales.M.cg && P1.sales.M.cr && Array.isArray(P1.sales.na) && P1.M.cpd && P1.M.car && P1.cp && P1.cp.unit === 'kg',
    (P1.sales ? P1.sales.n + ' sales lines · not in the sales file: ' + (P1.sales.na.join(', ') || 'none') : 'no sales'));
  const dsh = await p.evaluate(() => { const Z = window.__PV.data(); return { a: Z.T.a, sa: Z.T.sa, dep: Z.dep.map((d) => [d.dp, d.a, d.sa]) }; });
  const xs = await x1.evaluate(() => { const L = window.__XV.pick(), Ls = window.__XV.spick(), m = window.__XV.agg(L), s = window.__XV.sagg(Ls), g = window.__XV.sgroup(Ls, 'dp'), D = window.__XV.D, dp = {};
    window.__XV.groupBy(L, 'dp').forEach((q) => { dp[q.label] = [q.m.a, 0]; }); if (g) g.forEach((x, i) => { const k = D.dims.find((d) => d.k === 'dp').v[i]; (dp[k] = dp[k] || [0, 0])[1] = x.sa; }); return { a: m.a, sa: s.sa, dp: dp }; });
  check('Dispatch and Actual Sales equal the dashboard’s Plan vs Sales for the same selection', near(xs.a, dsh.a) && near(xs.sa, dsh.sa) && dsh.sa > 0, Math.round(xs.a) + ' / ' + Math.round(xs.sa) + ' KG vs ' + Math.round(dsh.a) + ' / ' + Math.round(dsh.sa));
  const badDep = dsh.dep.filter(([d, a, sa]) => !xs.dp[d] || !near(xs.dp[d][0], a) || !near(xs.dp[d][1], sa)).map((x) => x[0]);
  check('depot by depot too (what each depot received against what it sold)', badDep.length === 0 && dsh.dep.length > 2, dsh.dep.length + ' depots' + (badDep.length ? ' · off: ' + badDep.join(', ') : ''));
  /* a slicer: Product = the first product */
  const prod = await x1.evaluate(() => window.__XV.D.dims.find((d) => d.k === 'p').v[0]);
  await setF({ p: [prod] }); const dshP = await p.evaluate(() => { const Z = window.__PV.data(); return { a: Z.T.a, sa: Z.T.sa }; });
  const xsP = await x1.evaluate(() => { const V = window.__XV; V.F.sel.p = [0]; V.render(); const m = V.agg(V.pick()), s = V.sagg(V.spick()); return { a: m.a, sa: s.sa }; });
  check('under a slicer (Product = ' + prod + ') both sides follow it, as on Plan vs Sales', near(xsP.a, dshP.a) && near(xsP.sa, dshP.sa) && xsP.a < xs.a, Math.round(xsP.a) + ' / ' + Math.round(xsP.sa) + ' vs ' + Math.round(dshP.a) + ' / ' + Math.round(dshP.sa));
  await x1.evaluate(() => { window.__XV.F.sel = {}; window.__XV.render(); }); await setF({});
  const ds0 = await x1.evaluate(() => ({ btn: [...document.querySelectorAll('[data-ds]')].map((b) => b.getAttribute('data-ds') + ':' + b.getAttribute('aria-pressed')), kpis: [...document.querySelectorAll('.kpi .l')].map((x) => x.textContent), cards: [...document.querySelectorAll('.card h3')].map((h) => h.textContent) }));
  check('the page: Show Dispatch / Actual Sales, four KPI cards, the two by date and by product, channel and region, and a table by depot',
    ds0.btn.join(' ') === 'a:true sa:true' && ds0.kpis.join('|') === 'Dispatch|Actual Sales|Sales ÷ Dispatch|Dispatch − Sales' && ds0.cards.some((t) => /by week/.test(t)) && ds0.cards.some((t) => /by product/.test(t)) && ds0.cards.some((t) => /^By depot/.test(t)), ds0.cards.join(' | '));
  await x1.click('[data-ds="a"]'); await sleep(300);
  const ds1 = await x1.evaluate(() => ({ btn: [...document.querySelectorAll('[data-ds]')].map((b) => b.getAttribute('data-ds') + ':' + b.getAttribute('aria-pressed')), kpis: [...document.querySelectorAll('.kpi .l')].map((x) => x.textContent), leg: [...document.querySelectorAll('.card .lg')].map((l) => l.textContent).join(' '), th: [...document.querySelectorAll('.card table th')].map((t) => t.textContent).join('|') }));
  check('Dispatch switched off: only Actual Sales in the KPI cards, the charts and the table', ds1.btn.join(' ') === 'a:false sa:true' && ds1.kpis.join('|') === 'Actual Sales' && !/Dispatch/.test(ds1.leg) && !/Dispatch/.test(ds1.th), ds1.kpis.join('|') + ' · ' + ds1.th);
  await x1.click('[data-ds="sa"]'); await sleep(300);
  const ds2 = await x1.evaluate(() => ({ btn: [...document.querySelectorAll('[data-ds]')].map((b) => b.getAttribute('aria-pressed')).join(' '), toast: (document.getElementById('toast') || {}).textContent || '' }));
  check('the last series on stays on (“Keep Dispatch or Actual Sales on”)', ds2.btn === 'false true' && /Keep Dispatch or Actual Sales on/.test(ds2.toast), ds2.toast);
  await x1.click('[data-ds="a"]'); await x1.click('[data-ds="sa"]'); await sleep(300);
  const ds3 = await x1.evaluate(() => ({ kpis: [...document.querySelectorAll('.kpi .l')].map((x) => x.textContent).join('|'), th: [...document.querySelectorAll('.card table th')].map((t) => t.textContent).join('|') }));
  check('and the other way round: Dispatch alone', ds3.kpis === 'Dispatch' && !/Actual Sales/.test(ds3.th), ds3.kpis + ' · ' + ds3.th);

  console.log('\n4. Consumer Packs against the dashboard’s 360 Consumer Pack page');
  await go('cp360'); await p.click('[data-cpfu="ho"]').catch(() => {}); await sleep(600);
  const cpd = await p.evaluate(() => { const Z = window.__CPF.data(); return { UN: Z.UN, T: Z.T, deps: Z.deps.map((d) => [d.dp, d.disp, d.arr, d.gross, d.ret]) }; });
  await tab(x1, 'cp');
  const cx = await x1.evaluate(() => { const V = window.__XV, L = V.pick(), Ls = V.spick(), m = V.agg(L), s = V.sagg(Ls), D = V.D, dv = D.dims.find((d) => d.k === 'dp').v, out = {};
    V.groupBy(L, 'dp').forEach((q) => { out[q.label] = [q.m.cpd, q.m.car, 0, 0]; }); const g = V.sgroup(Ls, 'dp'); if (g) g.forEach((x, i) => { const o = out[dv[i]] = out[dv[i]] || [0, 0, 0, 0]; o[2] = x.cg; o[3] = x.cr; });
    return { cpd: m.cpd, car: m.car, cg: s.cg, cr: s.cr, dep: out, tiles: [...document.querySelectorAll('.kpi .l')].map((x) => x.textContent), cards: [...document.querySelectorAll('.card h3')].map((h) => h.textContent), msgs: document.querySelectorAll('.cpins .in').length }; });
  check('in KG: Dispatched, Arrived, Gross sales and Returned equal the 360 Consumer Pack page (HO/WR KG)', cpd.UN === 'ho' && near(cx.cpd, cpd.T.disp) && near(cx.car, cpd.T.arr) && near(cx.cg, cpd.T.gross) && near(cx.cr, cpd.T.ret) && cpd.T.gross > 0,
    [cx.cpd, cx.car, cx.cg, cx.cr].map(Math.round).join(' / ') + ' vs ' + [cpd.T.disp, cpd.T.arr, cpd.T.gross, cpd.T.ret].map(Math.round).join(' / '));
  const badC = cpd.deps.filter(([d, ds, ar, g, r]) => { const x = cx.dep[d] || [0, 0, 0, 0]; return !near(x[0], ds) || !near(x[1], ar) || !near(x[2], g) || !near(x[3], r); }).map((x) => x[0]);
  check('depot by depot, the sales of a depot that only sells counted where the page counts them', badC.length === 0 && cpd.deps.length > 2, cpd.deps.length + ' depots' + (badC.length ? ' · off: ' + badC.join(', ') : ''));
  check('the page is built like the CP 360 Dashboard’s 360 Overview: net, gross, returned, arrived, sell-through and active customers or a stand-in; key messages; net + returns = gross; returned % with its alert; channels; SKU mix; return hot-spots; depots',
    cx.tiles.length === 6 && /^Net sales/.test(cx.tiles[0]) && /^Gross sales/.test(cx.tiles[1]) && /^Returned/.test(cx.tiles[2]) && /^Arrived/.test(cx.tiles[3]) && cx.tiles[4] === 'Sell-through' && cx.msgs >= 3 &&
    ['Net sales + returns = gross', 'Returned % of gross', 'Arrived at depots and net sales', 'SKU mix', 'Return hot-spots', 'Depots'].every((t) => cx.cards.some((c) => c.indexOf(t) === 0)), cx.tiles.join(' | '));
  await x1.close();
  /* trays, a transit setup of 2 days on one depot, and the page as it is now (dates in the middle of the month) */
  const dep2 = cpd.deps.filter((d) => d[1] > 0)[0][0];
  await p.evaluate((d) => { const S = window.__T.S; S.settings.cpf = Object.assign({}, S.settings.cpf || {}, { transit: Object.assign({}, (S.settings.cpf || {}).transit || {}, { [d]: 2 }) }); }, dep2);
  const dts = await p.evaluate(() => { const ds = [...new Set(window.__T.S.rows.map((r) => r.d))].sort(); return [ds[Math.floor(ds.length * 0.3)], ds[Math.floor(ds.length * 0.7)]]; });
  await setF({ from: dts[0], to: dts[1] }); await go('cp360'); await p.click('[data-cpfu="tray"]'); await sleep(700);
  const cpt = await p.evaluate(() => { const Z = window.__CPF.data(); return { UN: Z.UN, T: Z.T, deps: Z.deps.map((d) => [d.dp, d.disp, d.arr, d.gross, d.ret]) }; });
  const F2 = await makeExec({ pages: ['cp'], home: 'cp', cpu: 'tray', pg: 'day' }); const P2 = payloadOf(F2), x2 = await openExec(F2);
  const ct = await x2.evaluate(() => { const V = window.__XV, m = V.agg(V.pick()), s = V.sagg(V.spick()); return { cpd: m.cpd, car: m.car, cg: s.cg, cr: s.cr, tab: V.state().tab, tabsHidden: document.getElementById('tabs').hidden && getComputedStyle(document.getElementById('tabs')).display === 'none' && getComputedStyle(document.getElementById('basis')).display === 'none', note: (document.querySelector('.cpnote') || {}).textContent || '' }; });
  check('in trays, with ' + dep2 + ' at 2 transit days and the dates ' + dts.join(' – ') + ': the same as the page in trays (dispatch before the first date arriving inside it counts)',
    cpt.UN === 'tray' && near(ct.cpd, cpt.T.disp) && near(ct.car, cpt.T.arr) && near(ct.cg, cpt.T.gross) && near(ct.cr, cpt.T.ret) && ct.car !== ct.cpd,
    [ct.cpd, ct.car, ct.cg, ct.cr].map(Math.round).join(' / ') + ' vs ' + [cpt.T.disp, cpt.T.arr, cpt.T.gross, cpt.T.ret].map(Math.round).join(' / '));
  check('a file with one page shows no tabs (nor an empty volume switch) and opens on it; it says what it covers (Consumer Pack only, trays, the transit days, the lines with no tray weight)',
    ct.tab === 'cp' && ct.tabsHidden && /Consumer Pack only/.test(ct.note) && /trays/.test(ct.note) && /transit days/.test(ct.note) && P2.cp.unit === 'tray', ct.note.slice(0, 160));
  check('a file without Dispatch vs Actual Sales carries no Actual Sales line (only the gross sales and returns this page needs)', P2.sales && !P2.sales.M.sa && P2.sales.M.cg && !P2.ds, Object.keys(P2.sales.M).join(','));
  await x2.close(); await setF({});

  console.log('\n5. The Range visual and the reader’s chart types');
  const F3 = await makeExec({ pages: ['ov'], pg: 'day', sec: { ct: 1 }, ct: ['auto', 'range'] }); const P3 = payloadOf(F3), x3 = await openExec(F3);
  const rg = await x3.evaluate(() => { const V = window.__XV, L = V.pick(), c = V.D.charts[1], rows = V.rangeRows(L, c.by, c.m), want = [];
    V.groupBy(L, c.by).forEach((q) => { const w = { label: q.label, lo: null, hi: null }; V.groupBy(q.L, '@p').forEach((pq) => { if (V.D.asOfP != null && pq.i > V.D.asOfP) return; const v = pq.m[c.m]; if (v == null) return; if (w.lo == null || v < w.lo) w.lo = v; if (w.hi == null || v > w.hi) w.hi = v; }); w.v = q.m[c.m]; want.push(w); });
    const card = [...document.querySelectorAll('.card')].find((x) => /range by day/.test(x.querySelector('h3').textContent)), bad = rows.filter((r) => { if (r.label.indexOf('Others') === 0) return false; const w = want.find((x) => x.label === r.label); return !w || Math.abs(w.lo - r.lo) > 1e-9 || Math.abs(w.hi - r.hi) > 1e-9 || Math.abs(w.v - r.v) > 1e-9; });
    return { by: c.by, m: c.m, n: rows.length, bad: bad.map((r) => r.label), whiskers: card ? card.querySelectorAll('svg path[stroke]').length : -1, dots: card ? card.querySelectorAll('svg circle').length : -1, meta: card ? card.querySelector('.meta').textContent : '' }; });
  check('Range: for each ' + rg.by + ', a line from its lowest to its highest day and a dot at the whole selection, as worked out from the lines', rg.n > 2 && rg.bad.length === 0 && rg.whiskers === rg.n && rg.dots === rg.n && /lowest to the highest day/.test(rg.meta),
    rg.n + ' values · ' + rg.whiskers + ' lines · ' + rg.dots + ' dots' + (rg.bad.length ? ' · off: ' + rg.bad.join(', ') : ''));
  const ct0 = await x3.evaluate(() => [...document.querySelectorAll('.ctsel')].map((s) => s.value + ':' + [...s.options].map((o) => o.value).join('/')));
  await x3.selectOption('.ctsel[data-ct="1"]', 'bar'); await sleep(300);
  const ct1 = await x3.evaluate(() => ({ t: [...document.querySelectorAll('.card h3')][1].textContent, v: document.querySelector('.ctsel[data-ct="1"]').value }));
  /* v4.9.0 changed this design: the list now holds the visuals gallery, grouped; by date it still starts Automatic, Columns, Line and has no Bars or Range */
  check('the reader’s chart types: a list on each chart (by date: Automatic, Columns, Line first, no Bars or Range; by a field: no Line, with Range); picking Bars redraws that chart', ct0.length === 4 && /^auto:auto\/col\/line\//.test(ct0[0]) && !/\/(bar|range)\//.test(ct0[0] + '/') && /\/range\//.test(ct0[1] + '/') && !/\/line\//.test(ct0[1] + '/') && ct1.v === 'bar' && !/range/.test(ct1.t),
    ct0.join(' · ') + ' → ' + ct1.t);
  check('a file with the Overview only carries no sales and no Consumer Packs figures; the Analysis page is left out when not ticked', !P3.sales && !P3.cp && !P3.M.cpd && P3.pages.join() === 'ov' && P3.sec.an === 0, JSON.stringify(P3.pages));
  await x3.close();
  const carry = await p.evaluate(() => { const was = localStorage.getItem('of_exec_opts'); localStorage.setItem('of_exec_opts', JSON.stringify({ sec: { an: 0 } })); const o = window.__XF.opts(); localStorage.setItem('of_exec_opts', was); return { pages: o.pages, home: o.home, ds: o.ds }; });
  check('choices saved by v4.4–v4.7 carry over (the Analysis tab left out stays out); new choices start as Overview + Analysis, opening on Overview', carry.pages.an === 0 && carry.pages.ov === 1 && !carry.pages.ds && !carry.pages.cp && carry.home === 'ov', JSON.stringify(carry));

  console.log('\n6. Both volume readings, a phone, errors and requests');
  const F4 = await makeExec({ pages: ['ds', 'cp'], home: 'ds', cpu: 'kg', both: 1, pg: 'week' }); const x4 = await openExec(F4);
  const bothR = await x4.evaluate(() => { const V = window.__XV, s0 = V.sagg(V.spick()).sa; document.querySelector('#basis [data-b="1"]').click(); const s1 = V.sagg(V.spick()).sa, c1 = V.agg(V.pick()).car; return { s0: s0, s1: s1, c1: c1 }; });
  await p.click('#volSeg [data-vb="fp"]'); await sleep(800); const fpS = await p.evaluate(() => window.__PV.data().T.sa); await go('cp360'); await p.click('[data-cpfu="fp"]').catch(() => {}); await sleep(600); const fpC = await p.evaluate(() => window.__CPF.data().T.arr);
  await p.click('#volSeg [data-vb="ho"]'); await sleep(500);
  check('with both readings, the switch moves Actual Sales and Arrived to the other reading (FP weight: product KG), as the dashboard under FP weight', near(bothR.s1, fpS) && near(bothR.c1, fpC) && Math.abs(bothR.s1 - bothR.s0) > 1,
    Math.round(bothR.s0) + ' → ' + Math.round(bothR.s1) + ' (dashboard ' + Math.round(fpS) + ') · arrived ' + Math.round(bothR.c1) + ' (' + Math.round(fpC) + ')');
  await x4.close();
  const ph = await openExec(F4, { width: 390, height: 820 });
  const phone = []; for (const t of ['ds', 'cp']) { await tab(ph, t); phone.push(await ph.evaluate(() => ({ over: document.documentElement.scrollWidth - window.innerWidth, phone: document.body.classList.contains('phone'), kpiCols: getComputedStyle(document.querySelector('.kpis')).gridTemplateColumns.split(' ').length }))); }
  const tabsFit = await ph.evaluate(() => { const t = document.getElementById('tabs').getBoundingClientRect(); return [...document.querySelectorAll('#tabs button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= t.left - 1 && r.right <= Math.min(t.right, innerWidth) + 1; }); });
  check('on a phone (390 px) both pages fit the width, two KPI cards a row, the four tabs two a row inside the screen', phone.every((x) => x.phone && x.over <= 1 && x.kpiCols === 2) && tabsFit, JSON.stringify(phone) + ' tabs inside: ' + tabsFit);
  await ph.close();
  /* a sales file without a field (here no region): the Region slicer leaves the sales alone, as salesView does, and the page says so */
  await p.evaluate(() => { window.__T.S.sales.forEach((r) => { delete r.rg; }); });
  const F5 = await makeExec({ pages: ['ds'], home: 'ds', pg: 'week' }); const P5 = payloadOf(F5), x5 = await openExec(F5);
  const rg1 = await x5.evaluate(() => window.__XV.D.dims.find((d) => d.k === 'rg').v[0]);
  await setF({ rg: [rg1] }); const dshR = await p.evaluate(() => { const Z = window.__PV.data(); return { a: Z.T.a, sa: Z.T.sa }; }); await setF({});
  const xR = await x5.evaluate(() => { const V = window.__XV; V.F.sel.rg = [0]; V.render(); return { a: V.agg(V.pick()).a, sa: V.sagg(V.spick()).sa, note: (document.querySelector('.dsn') || {}).textContent || '' }; });
  check('a sales file without Region: the file names it, and under Region = ' + rg1 + ' the sales stay whole while Dispatch follows, as on Plan vs Sales', P5.sales.na.indexOf('rg') >= 0 && near(xR.a, dshR.a) && near(xR.sa, dshR.sa) && /has no region/.test(xR.note),
    Math.round(xR.a) + ' / ' + Math.round(xR.sa) + ' vs ' + Math.round(dshR.a) + ' / ' + Math.round(dshR.sa) + ' · ' + xR.note.slice(0, 90));
  await x5.close();
  check('no page error or console error (dashboard and every Executive file)', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv480 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv480 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
