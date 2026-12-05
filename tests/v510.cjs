/* v5.1.0 · Trade products on the dashboard and in the Executive file, and the yield check in the Executive file (synthetic
 * data only). The Meridian Trade file is the synthetic look-alike (tools/make-meridian.cjs); every expected Trade figure is worked
 * out here from that file's own rows. Actual Sales and the item master are made as in tests/v500.cjs: one item's Weight +8%
 * (red), one −3% (amber), one +1% (within), one item master yield 5 points off. The Executive file's yields are checked
 * against the dashboard's own yield check (Plan vs Sales, section 4) under the same slicers.
 * Run:  node build.mjs && node tests/v510.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v510 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v510-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => a != null && b != null && Math.abs(a - b) <= (t || 1e-6) * Math.max(1, Math.abs(b));
const num = (v) => { const x = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(x) ? x : 0; };
const PANEL_PW = 'Harbor-Lantern-42';
const payloadOf = (file) => { const h = fs.readFileSync(file, 'utf8'), m = h.match(/<script type="application\/json" id="xd">([\s\S]*?)<\/script>/), rec = JSON.parse(m[1]); return rec.z === 'gzip' ? JSON.parse(zlib.gunzipSync(Buffer.from(rec.ct, 'base64')).toString('utf8')) : rec; };
const sumM = (q) => (q && q.v ? q.v.reduce((s, v) => s + v, 0) : 0);

(async () => {
  console.log('v5.1.0 — Trade products on the dashboard and in the Executive file; the yield check in the Executive file');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), MTX = path.join(TMP, 'meridian-trade-synthetic.xlsx'), MTE = JSON.parse(fs.readFileSync(path.join(TMP, 'meridian-trade-synthetic.expect.json'), 'utf8'));
  /* ---- the Trade figures, from the Meridian file's own rows ---- */
  const wm = XLSX.read(fs.readFileSync(MTX)), MA = XLSX.utils.sheet_to_json(wm.Sheets[wm.SheetNames[0]], { header: 1, raw: true }), MH = MA[0], mc = (h) => MH.indexOf(h);
  const ok = MA.slice(1).filter((r) => r[mc('Invoice Date')] != null && num(r[mc('Weight')]) !== 0 && String(r[mc('Customer')] || '').trim() && !/CTN/i.test(String(r[mc('UOM')] || '')) && !/Lumora/i.test(String(r[mc('Product-2')] || '')));
  /* the pages read the Meridian lines inside their dates: with none chosen, the workbook's whole months (mtWin) */
  const ML = ok.map((r) => ({ kg: num(r[mc('Weight')]), p: String(r[mc('Product-2')]), ym: new Date(Math.round((r[mc('Invoice Date')] - 25569) * 864e5)).toISOString().slice(0, 7), cu: String(r[mc('Customer')]).trim() }));
  const tally = (L) => { const o = { net: 0, gross: 0, cr: 0, crN: 0, byP: {}, byM: {}, cust: new Set() }; L.forEach((x) => { o.net += x.kg; if (x.kg < 0) { o.cr -= x.kg; o.crN++; } else o.gross += x.kg; o.byP[x.p] = (o.byP[x.p] || 0) + x.kg; o.byM[x.ym] = (o.byM[x.ym] || 0) + x.kg; o.cust.add(x.cu); }); return o; };
  const ALL = tally(ML); let ET = null;
  const ok0 = ok.length === MTE.eligibleRows && near(ALL.net, MTE.eligibleKg, 1e-6) && ALL.crN === MTE.credits;
  console.log('  (the Meridian file: ' + ok.length + ' counted rows, ' + ALL.net.toFixed(1) + ' KG net, ' + ALL.crN + ' credits, ' + ALL.cust.size + ' customers, ' + Object.keys(ALL.byP).join(', ') + ')');
  /* ---- the dispatch yield of every item code, from the workbook itself; Actual Sales and the item master with known changes (as tests/v500.cjs) ---- */
  const wb0 = XLSX.read(fs.readFileSync(XL)), A0 = XLSX.utils.sheet_to_json(wb0.Sheets[wb0.SheetNames[0]], { header: 1, raw: true });
  const DY = {}; A0.slice(1).forEach((r) => { if (String(r[2]).trim() !== 'Dispatch') return; const c = String(r[8] || '').trim(), w = num(r[14]), v = num(r[15]); if (!c || !(w > 0) || !(v > 0)) return; const o = DY[c] || (DY[c] = { w: 0, v: 0 }); o.w += w; o.v += v; });
  const ws = XLSX.read(fs.readFileSync(path.join(TMP, 'actual-sales-from-dispatch-synthetic.xlsx'))), SA = XLSX.utils.sheet_to_json(ws.Sheets[ws.SheetNames[0]], { header: 1, raw: true }), H0 = SA[0];
  const ci = (h) => H0.indexOf(h), cI = ci('Item 2'), cW = ci('Weight'), cH = ci('HO Volume-2');
  const ho = {}; SA.slice(1).forEach((r) => { const c = String(r[cI]); ho[c] = (ho[c] || 0) + num(r[cH]); });
  const codes = Object.keys(ho).filter((c) => DY[c]).sort((a, b) => ho[b] - ho[a]), RED = codes[0], AMB = codes[1], OK = codes[2], CONV = codes[3];
  const FAC = { [RED]: 1.08, [AMB]: 0.97, [OK]: 1.01 };
  SA.slice(1).forEach((r, i) => { const c = String(r[cI]); if (FAC[c]) r[cW] = Math.round(num(r[cW]) * FAC[c] * 100) / 100; if (c === CONV && i % 2 === 0) r[cH] = null; });
  const wbS = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbS, XLSX.utils.aoa_to_sheet(SA), 'data'); const SALES = path.join(TMP, 'actual-sales-yield.xlsx'); fs.writeFileSync(SALES, XLSX.write(wbS, { type: 'buffer', bookType: 'xlsx', compression: true }));
  const imTxt = fs.readFileSync(path.join(TMP, 'item-master-synthetic.csv'), 'utf8').split(/\r?\n/), imH = imTxt[0].split(','), iy = imH.indexOf('Yield %-Y 2026'), icode = imH.indexOf('ITEM CODE'), idesc = imH.indexOf('Item Descriptions');
  const MOFF = codes.slice(4).find((c) => imTxt.some((l) => l.split(',')[icode] === c));
  const DESC = {}; A0.slice(1).forEach((r) => { const c = String(r[8] || '').trim(), d = String(r[9] || '').trim(); if (c && d && !DESC[d]) DESC[d] = c; });
  const imOut = [imTxt[0]].concat(imTxt.slice(1).filter(Boolean).map((l) => { const x = l.split(','), c = DY[x[icode]] ? x[icode] : (DESC[x[idesc]] || x[icode]), d = DY[c]; if (d) { let y = d.w / d.v * 100; if (c === MOFF) y += 5; x[iy] = y.toFixed(2) + '%'; } return x.join(','); }));
  const IM = path.join(TMP, 'item-master-yield.csv'); fs.writeFileSync(IM, imOut.join('\r\n'));

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(1100); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(900); } };
  const closeModal = async () => { if (await p.$('#modalRoot .modal [data-close]')) { await p.click('#modalRoot .modal [data-close]'); await sleep(200); } };
  const clearF = { rg: [], p: [], c: [], ch: [], dp: [], s: [], g: [], bp: [], sku: [], from: '', to: '' };
  const setF = (f) => p.evaluate(([f, c]) => { const o = {}; Object.keys(window.__T.S.f).forEach((k) => { o[k] = Array.isArray(window.__T.S.f[k]) ? [] : ''; }); window.__T2.applyFilters(Object.assign(o, c, f || {})); }, [f, clearF]);
  const sec = (re) => p.evaluate((r) => { const s = [...document.querySelectorAll('#page section')].find((x) => new RegExp(r).test((x.querySelector('h3') || {}).textContent || '')); return s ? s.innerText : ''; }, re);
  const tiles = () => p.evaluate(() => [...document.querySelectorAll('#page .tp-tiles .tr-k')].map((k) => [k.querySelector('.tr-l').textContent.trim(), k.querySelector('.tr-v').textContent.trim()]));
  const fk = (v) => Math.round(v).toLocaleString('en-US');

  await load([XL, IM]);

  console.log('\n1. The page in the dashboard, before any Meridian file');
  const nav = await p.evaluate(() => { const t = document.querySelector('#tabs [data-page="trade"]'); if (!t) return null; let prev = t.previousElementSibling; while (prev && !prev.getAttribute('data-page')) prev = prev.previousElementSibling;
    return { text: t.textContent.trim(), prev: prev ? prev.getAttribute('data-page') : '', icon: !!t.querySelector('svg') || !document.documentElement.classList.contains('nav-on') }; });
  check('a “Trade products” page sits in the Executive pages, after Plan vs Sales, with its own icon in the sidebar', nav && /Trade products/.test(nav.text) && nav.prev === 'planvs' && nav.icon, JSON.stringify(nav));
  await go('trade'); const t0 = await p.evaluate(() => document.getElementById('page').innerText);
  check('with no Meridian file the page says none is loaded and where an admin loads it', /No Meridian Trade sales are loaded/.test(t0) && /Meridian Trade Sales Master/.test(t0), t0.slice(0, 160).replace(/\n/g, ' | '));

  console.log('\n2. The Executive panel before the Meridian file and the sales');
  await go('overview'); await p.click('#btnExec'); await sleep(350);
  await p.fill('#xfP1', PANEL_PW); await p.fill('#xfP2', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
  const pn0 = await p.evaluate(() => ['tp', 'yc'].map((k) => { const c = document.querySelector('#modalRoot [data-xfp="' + k + '"]'); return c ? k + ':' + (c.disabled ? 'D' : 'E') + ':' + (c.closest('label').nextElementSibling || {}).textContent : k + ':missing'; }));
  check('the panel lists “Trade products” and “Yield check”, each unavailable until its data is loaded, and says what to load', /^tp:D:.*Meridian Trade sales file first/.test(pn0[0]) && /^yc:D:.*Actual Sales file first/.test(pn0[1]), pn0.join(' | ').slice(0, 300));
  await closeModal();

  /* ---- the Meridian file and the sales ---- */
  const k0 = await p.evaluate(() => { const m = window.__T.agg(window.__T.S.rows); return JSON.stringify([m.f, m.a, m.cdp, m.fulfil]); });
  await go('data'); await p.setInputFiles('#mtFile', [MTX]); await p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2200);
  await load([SALES]); await setF({});
  const k1 = await p.evaluate(() => { const m = window.__T.agg(window.__T.S.rows); return JSON.stringify([m.f, m.a, m.cdp, m.fulfil]); });

  console.log('\n3. The Trade products page with the Meridian file');
  check('(the test\'s own reading of the Meridian file agrees with the generator: ' + MTE.eligibleRows + ' counted rows, ' + MTE.eligibleKg + ' KG, ' + MTE.credits + ' credits)', ok0, ok.length + ' / ' + ALL.net.toFixed(1));
  const WM = await p.evaluate(() => { const sl = window.__T.slice(); return [String(sl.from).slice(0, 7), String(sl.to).slice(0, 7)]; });
  ET = tally(ML.filter((x) => x.ym >= WM[0] && x.ym <= WM[1]));
  console.log('  (the workbook runs ' + WM.join(' to ') + ': ' + ET.net.toFixed(1) + ' KG of Trade sales in those months, ' + (ALL.net - ET.net).toFixed(1) + ' KG outside them)');
  await go('trade'); const T1 = await tiles(), D1 = await p.evaluate(() => window.__TP.data());
  const tv = (l) => (T1.find((x) => x[0] === l) || [])[1];
  const outTxt = await p.evaluate(() => (document.querySelector('#page .mt-out') || {}).textContent || '');
  check('the Meridian lines outside the workbook\'s months are named on the page, not counted', ALL.net - ET.net < 0.5 || /outside these dates/.test(outTxt), outTxt.slice(0, 160));
  check('the six tiles: net, gross and credits KG, products, customers and months, as worked out from the Meridian file',
    tv('Net sales KG') === fk(ET.net) && tv('Gross sales KG') === fk(ET.gross) && tv('Credits KG') === '−' + fk(ET.cr) && tv('Products') === String(Object.keys(ET.byP).length) && tv('Customers') === String(ET.cust.size) && tv('Months') === String(Object.keys(ET.byM).length),
    JSON.stringify(T1));
  const pt = await p.evaluate(() => [...document.querySelectorAll('#tpPT tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())));
  check('the products table: each product’s net KG and its share, largest first, with its Source', pt.length === Object.keys(ET.byP).length && pt.every((r) => r[4] === fk(ET.byP[r[0]]) && /Trade\/Imports/.test(r[1])) && pt.every((r, i) => !i || num(pt[i - 1][4]) >= num(r[4])), JSON.stringify(pt));
  const ch = await p.evaluate(() => ['tpMon', 'tpProd', 'tpCh', 'tpRg', 'tpDp'].map((id) => { const c = window.Chart && window.Chart.getChart(document.getElementById(id)); return c ? { id: id, l: c.data.labels, v: c.data.datasets[0].data } : { id: id }; }));
  const mon = ch[0], monOK = mon.l && mon.l.length === Object.keys(ET.byM).length && Object.keys(ET.byM).sort().every((ym, i) => mon.v[i] === Math.round(ET.byM[ym]));
  check('the charts: net sales by month (each month’s invoices less its credits) and by product, channel, region and depot', monOK && ch[1].l && ch[1].l.length && ch.slice(2).every((c) => !c.l || c.l.length) && near(ch[1].v.reduce((s, v) => s + v, 0), Math.round(ET.byP.Celtra) + Math.round(ET.byP.Varnia), 1e-9), JSON.stringify(ch.map((c) => c.id + ':' + (c.l || []).length)));
  check('the TAKWEEN figures are not touched by the Trade sales (Daily FC, Dispatch, CDP and Fulfillment as before the Meridian file)', k0 === k1, k0 + ' / ' + k1);
  await p.click('#tpPT tbody tr:first-child'); await sleep(1200);
  const f1 = await p.evaluate(() => window.__T.S.f.p.slice()), T2 = await tiles(), P1 = pt[0][0];
  check('clicking a product row filters the dashboard to it, and the tiles follow', f1.length === 1 && f1[0] === P1 && (T2.find((x) => x[0] === 'Net sales KG') || [])[1] === fk(ET.byP[P1]), JSON.stringify(f1) + ' ' + JSON.stringify(T2[0]));
  const sku0 = await p.evaluate(() => window.__T.S.rows.find((r) => r.sku && r.sku !== '(none)').sku);
  await setF({ sku: [sku0] }); await go('trade');
  const bl = await p.evaluate(() => ({ t: document.getElementById('page').innerText, d: window.__TP.data() }));
  check('under a slicer the Meridian rows do not carry (Item code), no Trade sale is counted and the page says why', bl.d.st.ok === 0 && /No Trade sales are counted under these slicers/.test(bl.t) && /Item code|SKU/i.test(bl.t.slice(bl.t.indexOf('No Trade sales are counted'))), bl.t.slice(bl.t.indexOf('No Trade'), bl.t.indexOf('No Trade') + 160));
  await setF({}); await go('trade');

  console.log('\n4. The Overview option');
  const ov0 = await (async () => { await go('overview'); return p.evaluate(() => ({ card: !!document.querySelector('.tp-ovgrid'), k: [...document.querySelectorAll('#page .kpis .kpi, #page .kpis > *')].map((e) => e.innerText).join('|') })); })();
  await go('trade'); await p.click('#tpOv'); await sleep(400);
  const ls = await p.evaluate(() => localStorage.getItem('of_tp_ov'));
  await go('overview');
  const ov1 = await p.evaluate(() => { const g = document.querySelector('.tp-ovgrid'), k = document.querySelector('#page .kpis'); return g ? { pos: !!(k && (k.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING)), t: g.innerText, bars: g.querySelectorAll('.tp-mrow').length,
    k: [...document.querySelectorAll('#page .kpis .kpi, #page .kpis > *')].map((e) => e.innerText).join('|') } : null; });
  check('ticking “Show a Trade products card on the Overview” puts a card below the KPI cards, with the six figures and the products', !ov0.card && ls === '"1"' && ov1 && ov1.pos && ov1.t.indexOf(fk(ET.net)) >= 0 && ov1.bars === Object.keys(ET.byP).length && /not part of the KPIs/.test(ov1.t), JSON.stringify(ov1 && { pos: ov1.pos, bars: ov1.bars, ls }));
  check('the Overview’s KPI cards read the same with the card on', ov1 && ov1.k === ov0.k, (ov1 ? ov1.k : '').slice(0, 120));
  await p.click('#tpGo'); await sleep(1100);
  check('“Open Trade products” on the card opens the page', await p.evaluate(() => window.__T.S.page === 'trade'));
  await p.click('#tpOv'); await sleep(300); await go('overview');
  check('unticking it takes the card off the Overview', await p.evaluate(() => !document.querySelector('.tp-ovgrid') && localStorage.getItem('of_tp_ov') === '"0"'));

  console.log('\n5. The Executive file: the panel');
  let seq = 0;
  const panel = async () => { await p.click('#btnExec'); await p.waitForSelector('#xfPw', { timeout: 10000 }); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 }); };
  await panel();
  const sy = await p.evaluate(async () => { const q = (s) => document.querySelector('#modalRoot ' + s), w = () => new Promise((r) => setTimeout(r, 80)), sk = q('[data-xfd="sku"]'), yc = q('[data-xfp="yc"]'), tp = q('[data-xfp="tp"]');
    const out = { tpE: !tp.disabled, ycE: !yc.disabled, sku0: sk.checked }; if (sk.checked) { sk.click(); await w(); }
    yc.click(); await w(); out.on = { c: sk.checked, d: sk.disabled, home: [...q('#xfHome').options].filter((o) => !o.disabled).map((o) => o.value) };
    yc.click(); await w(); out.off = { c: sk.checked, d: sk.disabled }; return out; });
  check('with the files loaded both pages can be ticked; ticking Yield check keeps Item code (SKU) in the file, and unticking it gives the field back as it was',
    sy.tpE && sy.ycE && sy.on.c && sy.on.d && sy.on.home.indexOf('yc') >= 0 && !sy.off.c && !sy.off.d, JSON.stringify(sy));
  await closeModal();
  const makeExec = async (o) => { o = o || {}; await panel();
    await p.evaluate((o) => { const q = (s) => document.querySelector('#modalRoot ' + s), set = (el, on) => { if (el && !el.disabled && el.checked !== on) el.click(); }, sel = (id, v) => { const e = q('#' + id); if (e && v != null && e.value !== v) { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } };
      ['ov', 'an', 'ds', 'cp', 'tp', 'yc'].forEach((k) => set(q('[data-xfp="' + k + '"]'), (o.pages || ['ov', 'an']).indexOf(k) >= 0));
      if (o.dims) Object.keys(o.dims).forEach((k) => set(q('[data-xfd="' + k + '"]'), !!o.dims[k]));
      const sc = q('input[name="xfScope"][value="' + (o.scope || 'page') + '"]'); if (sc && !sc.checked) sc.click(); sel('xfPg', o.pg || 'day'); sel('xfHome', o.home); }, o);
    await p.waitForFunction(() => /summarised lines/.test(document.getElementById('xfSize').textContent), null, { timeout: 60000 });
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .modal .btn.pri')]); const f = path.join(TMP, 'exec-' + (++seq) + '.html'); await dl.saveAs(f); await sleep(300); return f; };
  const openExec = async (file, vp) => { const q = await ctx.newPage(); if (vp) await q.setViewportSize(vp); q.on('pageerror', (e) => errs.push('exec pageerror: ' + e.message)); q.on('console', (m) => { if (m.type() === 'error') errs.push('exec: ' + m.text().slice(0, 200)); });
    await q.addInitScript(() => { window.__TEST__ = true; }); await q.goto('file://' + file); await q.waitForFunction(() => window.__XV, null, { timeout: 30000 }); await sleep(500); return q; };
  const tab = async (q, t) => { await q.evaluate((t) => document.querySelector('#tabs [data-tab="' + t + '"]').click(), t); await sleep(400); };

  const EXN = await p.evaluate(() => window.__TP.data().st.exN);
  const F0 = await makeExec({ pages: ['ov'], pg: 'month' }), P0 = payloadOf(F0);
  const F1 = await makeExec({ pages: ['ov', 'tp', 'yc'], home: 'tp', pg: 'month', dims: { bp: 1 } }), P1x = payloadOf(F1);
  check('a file without the two pages carries no Trade lines and no yield figures', !P0.tp && !P0.yc && !P0.M.dw && !(P0.sales && P0.sales.M.sq), JSON.stringify({ tp: !!P0.tp, yc: !!P0.yc }));
  check('a file with them: the Trade lines add up to the Meridian file’s counted net, gross and credits; only counted lines travel, and the rest is counted',
    P1x.tp && near(sumM(P1x.tp.M.tn), ET.net, 1e-6) && near(sumM(P1x.tp.M.tg), ET.gross, 1e-6) && near(sumM(P1x.tp.M.tc), ET.cr, 1e-6) && P1x.tp.ex.n === EXN && P1x.tp.na.indexOf('sku') >= 0,
    JSON.stringify({ tn: P1x.tp && sumM(P1x.tp.M.tn), ex: P1x.tp && P1x.tp.ex, na: P1x.tp && P1x.tp.na }));
  check('the Yield check takes Item code into the file, with Dispatch’s Weight and Volume and the sales’ two quantities', P1x.dims.some((d) => d.k === 'sku') && P1x.M.dw && P1x.M.dv && P1x.sales && P1x.sales.M.sh && P1x.yc && Object.keys(P1x.yc.meta).length > 0 && P1x.yc.imCol === 'Yield %-Y 2026',
    JSON.stringify({ imCol: P1x.yc && P1x.yc.imCol, n: P1x.yc && Object.keys(P1x.yc.meta).length }));

  console.log('\n6. The Executive file: Trade products');
  const x1 = await openExec(F1);
  const xt = await x1.evaluate(() => { const X = window.__XV, s = X.tagg(X.tpick()); return { tab: X.state().tab, s, k: [...document.querySelectorAll('#main .kpis .kpi')].map((e) => e.innerText.replace(/\n/g, ' ')),
    rows: [...document.querySelectorAll('#main section')].filter((c) => /^Products/.test(c.querySelector('h3').textContent)).map((c) => [...c.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((td) => td.textContent.trim())))[0] || [],
    cust: !![...document.querySelectorAll('#main section h3')].find((h) => /^Customers/.test(h.textContent)), tabs: [...document.querySelectorAll('#tabs button')].map((x) => x.textContent) }; });
  check('the file opens on “Trade products” (chosen in Opens on), beside Overview and Yield check', xt.tab === 'tp' && xt.tabs.join('|') === 'Overview|Trade products|Yield check', xt.tabs.join('|'));
  check('its figures: net, gross and credits as the dashboard’s Trade products page', near(xt.s.tn, ET.net, 1e-6) && near(xt.s.tg, ET.gross, 1e-6) && near(xt.s.tc, ET.cr, 1e-6) && /net sales/i.test(xt.k[0]) && /customers/i.test(xt.k[4]) && xt.k[4].indexOf(String(ET.cust.size)) >= 0, JSON.stringify(xt.k));
  check('its products table: each product’s net KG and Source, and the total', xt.rows.length === Object.keys(ET.byP).length + 1 && xt.rows.slice(0, -1).every((r) => r[4] === fk(ET.byP[r[0]]) && /Trade\/Imports/.test(r[1])) && xt.rows[xt.rows.length - 1][4] === fk(ET.net) && xt.cust, JSON.stringify(xt.rows));
  const xs = await x1.evaluate(async (P1) => { const X = window.__XV, w = () => new Promise((r) => setTimeout(r, 120)), btn = (k, v) => [...document.querySelectorAll('#sl [data-s="' + k + '"]')].find((b) => b.textContent === v);
    const out = {}; const b = btn('p', P1); out.has = !!b && b.getAttribute('aria-disabled') !== 'true'; b.click(); await w(); out.p = X.tagg(X.tpick()).tn;
    b.click(); await w(); const sk = document.querySelector('#sl [data-s="sku"]:not([aria-disabled="true"])'); out.anySku = !!sk;
    X.F.sel.sku = [0]; X.render(); await w(); out.blocked = document.getElementById('main').innerText; X.F.sel = {}; X.render(); await w(); out.back = X.tagg(X.tpick()).tn; return out; }, P1);
  check('a product slicer narrows the Trade sales to that product; a slicer on Item code (which the Meridian rows do not carry) leaves them out and says so',
    xs.has && near(xs.p, ET.byP[P1], 1e-6) && /No Trade sales under these slicers/.test(xs.blocked) && /carry no (SKU|item code)/i.test(xs.blocked) && near(xs.back, ET.net, 1e-6), JSON.stringify({ has: xs.has, p: xs.p, msg: xs.blocked.slice(0, 140) }));
  const x0 = await openExec(F0); const a0 = await x0.evaluate(() => { const X = window.__XV, m = X.agg(X.pick()); return [m.a, m.f, m.cdp, m.fulfil]; }); await x0.close();
  const a1 = await x1.evaluate(async () => { const X = window.__XV; document.querySelector('#tabs [data-tab="ov"]').click(); await new Promise((r) => setTimeout(r, 300)); const m = X.agg(X.pick()); return [m.a, m.f, m.cdp, m.fulfil]; });
  check('the file’s Overview reads the same Dispatch, Daily FC, CDP and Fulfillment with the Trade page in it', a0.every((v, i) => near(v, a1[i], 1e-9)), JSON.stringify(a0) + ' / ' + JSON.stringify(a1));

  console.log('\n7. The Executive file: Yield check');
  await setF({}); const DY0 = await p.evaluate(() => window.__YC.data());
  await tab(x1, 'yc');
  const xy = await x1.evaluate(() => { const X = window.__XV, Z = X.ycCalc(X.pick()); return { Z, rows: document.querySelectorAll('#main table.yct tbody tr').length, red: document.querySelectorAll('#main tr.yc-row2').length, strip: (document.querySelector('#main .ycs') || {}).className || '',
    k: [...document.querySelectorAll('#main .kpis .kpi')].map((e) => e.innerText.replace(/\n/g, ' ')) }; });
  const by = {}; xy.Z.rows.forEach((r) => { by[r.sku] = r; });
  const same = DY0.rows.length === xy.Z.rows.length && DY0.rows.every((r) => { const x = by[r.sku]; return x && ['yD', 'yS', 'yM', 'dS', 'dM'].every((k) => (r[k] == null && x[k] == null) || near(r[k], x[k], 1e-9)) && x.sev === r.sev && (r.moved == null ? x.moved == null : near(r.moved, x.moved, 1e-6)); });
  check('every item code’s three yields, its differences, flag and KG moved are the dashboard’s (Plan vs Sales, section 4)', same, DY0.rows.length + ' / ' + xy.Z.rows.length);
  check('the counts: compared, differing, red, item master, KG moved and converted lines as the dashboard', xy.Z.nCmp === DY0.nCmp && xy.Z.nDiff === DY0.nDiff && xy.Z.nRed === DY0.nRed && xy.Z.nM === DY0.nM && near(xy.Z.movedAbs, DY0.movedAbs, 1e-6) && xy.Z.nConv === DY0.nConv && near(xy.Z.convKg, DY0.convKg, 1e-6),
    JSON.stringify({ x: [xy.Z.nCmp, xy.Z.nDiff, xy.Z.nRed, xy.Z.nM, Math.round(xy.Z.movedAbs), xy.Z.nConv], d: [DY0.nCmp, DY0.nDiff, DY0.nRed, DY0.nM, Math.round(DY0.movedAbs), DY0.nConv] }));
  check('the +8% item is red, the −3% one amber, the +1% one within; the item master’s 5-point item is flagged “Item master differs”',
    by[RED] && by[RED].sev === 2 && by[AMB] && by[AMB].sev === 1 && by[OK] && by[OK].sev === 0 && by[MOFF] && /Item master differs/.test(by[MOFF].st), JSON.stringify([RED, AMB, OK, MOFF].map((c) => c + ':' + (by[c] ? by[c].sev + ' ' + by[c].st : '-'))));
  check('the page: a red strip, the flagged item codes only (red rows marked), five tiles', /red/.test(xy.strip) && xy.rows === xy.Z.rows.filter((r) => r.sev > 0).length && xy.red === xy.Z.rows.filter((r) => r.sev === 2).length && xy.k.length === 5, JSON.stringify({ rows: xy.rows, red: xy.red, strip: xy.strip, k: xy.k.length }));
  const tol = await x1.evaluate(async (AMB) => { const X = window.__XV, w = () => new Promise((r) => setTimeout(r, 200)), i = document.getElementById('ycTolX'); i.value = '7'; i.dispatchEvent(new Event('change', { bubbles: true })); await w();
    const Z = X.ycCalc(X.pick()), a = Z.rows.find((r) => r.sku === AMB); document.querySelector('[data-ycv="1"]').click(); await w(); const all = document.querySelectorAll('#main table.yct tbody tr').length; return { t: X.yc().YCT, amb: a && a.sev, all, n: Z.rows.length }; }, AMB);
  await x1.reload(); await x1.waitForFunction(() => window.__XV, null, { timeout: 30000 }); const tol2 = await x1.evaluate(() => window.__XV.yc().YCT);
  check('a 7-point tolerance in the file unflags the −3% item; “All item codes” lists every one; the tolerance is not saved (2 points again on reopening)', near(tol.t, 0.07, 1e-9) && tol.amb === 0 && tol.all === Math.min(300, tol.n) && near(tol2, 0.02, 1e-9), JSON.stringify(tol) + ' reopened ' + tol2);
  /* the slicers: one product, both sides */
  const P2 = await p.evaluate(() => window.__T.S.rows.find((r) => r.k === 'a' && r.p).p);
  await setF({ p: [P2] }); const DY1 = await p.evaluate(() => window.__YC.data()); await setF({});
  const xy1 = await x1.evaluate(async (P2) => { const X = window.__XV; document.querySelector('#tabs [data-tab="yc"]').click(); await new Promise((r) => setTimeout(r, 200)); const i = X.D.dims.find((d) => d.k === 'p').v.indexOf(P2); X.F.sel = { p: [i] }; X.render(); await new Promise((r) => setTimeout(r, 200));
    const Z = X.ycCalc(X.pick()); X.F.sel = {}; X.render(); return { n: Z.rows.length, nDiff: Z.nDiff, mv: Z.movedAbs, skus: Z.rows.map((r) => r.sku).sort().join() }; }, P2);
  check('a product slicer in the file narrows both sides, as the dashboard’s own slicer does', xy1.n === DY1.rows.length && xy1.nDiff === DY1.nDiff && near(xy1.mv, DY1.movedAbs, 1e-6) && xy1.skus === DY1.rows.map((r) => r.sku).sort().join(), JSON.stringify({ x: [xy1.n, xy1.nDiff], d: [DY1.rows.length, DY1.nDiff] }));
  await x1.close();

  console.log('\n8. Phones');
  const x2 = await openExec(F1, { width: 390, height: 844 });
  const fit = [];
  for (const t of ['tp', 'yc']) { await tab(x2, t); fit.push(await x2.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); }
  await x2.close();
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(600); await go('trade'); await sleep(600);
  fit.push(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); await p.setViewportSize({ width: 1440, height: 900 }); await sleep(400);
  check('the dashboard page and both file pages fit a 390 px phone without sideways scrolling', fit.every(Boolean), JSON.stringify(fit));

  console.log('\n9. Months: "Dates by", the month chips, the midnight rule in the Excel extract, and the Executive file');
  /* a copy of the November workbook in which some 1 November dispatch lines were loaded at 02:30: the midnight rule counts them for 31 October */
  const wn = XLSX.read(fs.readFileSync(path.join(TMP, 'compiled-data-nov-synthetic.xlsx'))), NA_ = XLSX.utils.sheet_to_json(wn.Sheets[wn.SheetNames[0]], { header: 1, raw: true }), hi = NA_.findIndex((r) => r && r.indexOf('Date') >= 0 && r.indexOf('Data') >= 0);
  let moved = 0; NA_.slice(hi + 1).forEach((r) => { if (r && String(r[2]).trim() === 'Dispatch' && r[1] === 46327 && moved < 40 && num(r[21]) > 0) { r[1] = 46327 + 2.5 / 24; moved++; } });
  const wbN = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbN, XLSX.utils.aoa_to_sheet(NA_), 'Compiled Data'); const NOV2 = path.join(TMP, 'compiled-data-nov-0230.xlsx'); fs.writeFileSync(NOV2, XLSX.write(wbN, { type: 'buffer', bookType: 'xlsx', compression: true }));
  await load([NOV2]); await setF({});
  const mv = await p.evaluate(() => { const R = window.__T.S.rows, L = R.filter((r) => r.dl && r.od === '2026-11-01'); return { n: L.length, ok: L.every((r) => r.d === '2026-10-31' && r.k === 'a'), kg: L.reduce((s, r) => s + r.a, 0), list: window.__MO.list(),
    byM: (() => { const o = {}; R.forEach((r) => { const m = r.d.slice(0, 7); o[m] = (o[m] || 0) + r.a; }); return o; })() }; });
  check('(the test file: ' + moved + ' dispatch lines of 1 November loaded at 02:30) the midnight rule counts them for 31 October', mv.n > 0 && mv.n <= moved && mv.ok, JSON.stringify({ n: mv.n, kg: Math.round(mv.kg) }));
  const chips = await p.evaluate(() => [...document.querySelectorAll('#moChips [data-mo]')].map((b) => b.textContent));
  check('the slicer bar lists the months in the data, October from those loads alone (the month as counted)', chips.join('|') === 'Sep 2026|Oct 2026|Nov 2026' && mv.list.join() === '2026-09,2026-10,2026-11', chips.join('|'));
  const chip = async (t) => { await p.evaluate((t) => [...document.querySelectorAll('#moChips [data-mo]')].find((b) => b.textContent === t).click(), t); await sleep(900); return p.evaluate(() => ({ f: window.__T.S.f.from + '..' + window.__T.S.f.to, on: [...document.querySelectorAll('#moChips .on')].map((b) => b.textContent).join('|') })); };
  const c1 = await chip('Oct 2026'), a1x = await p.evaluate(() => window.__T.agg(window.__T.slice().rows).a), c2 = await chip('Nov 2026'), c3 = await chip('Oct 2026'), c4 = await chip('Nov 2026');
  check('a month chip sets the dates to that whole month (October: exactly the loads the rule moved); a second merges the two; a click at an end takes it off; the last one clears the dates',
    c1.f === '2026-10-01..2026-10-31' && c1.on === 'Oct 2026' && near(a1x, mv.kg, 1e-9) && c2.f === '2026-10-01..2026-11-30' && c2.on === 'Oct 2026|Nov 2026' && c3.f === '2026-11-01..2026-11-30' && c3.on === 'Nov 2026' && c4.f === '..' && c4.on === '',
    JSON.stringify([c1, c2, c3, c4]) + ' Oct dispatch ' + Math.round(a1x));
  await p.click('#tgSeg [data-tg="month"]'); await sleep(900); await go('overview');
  const om = await p.evaluate(() => { const c = window.Chart.getChart(document.getElementById('oDaily')); const h = [...document.querySelectorAll('#page section h3')].map((x) => x.textContent).find((t) => /Dispatch vs Daily FC by month/.test(t)); return { l: c.data.labels, a: c.data.datasets[2].data, h: h || '', ls: localStorage.getItem('of_tg') }; });
  check('“Dates by: Month” merges the Overview’s date chart into months, its dispatch the months’ sums, and is kept in this browser',
    om.l.join('|') === 'Sep 2026|Oct 2026|Nov 2026' && ['2026-09', '2026-10', '2026-11'].every((m, i) => near(om.a[i], mv.byM[m], 1e-9)) && om.h && om.ls === '"month"', JSON.stringify({ l: om.l, h: om.h, ls: om.ls }));
  await go('trend');
  const tm = await p.evaluate(() => { const c = window.Chart.getChart(document.getElementById('tDay')), s = [...document.querySelectorAll('#page section')].find((x) => /^Monthly view/.test((x.querySelector('h3') || {}).textContent || ''));
    return { l: c ? c.data.labels : [], h3: [...document.querySelectorAll('#page section h3')].map((x) => x.textContent).filter((t) => /fulfillment|by month/i.test(t)), rows: s ? [...s.querySelectorAll('tbody tr')].map((tr) => [tr.cells[0].textContent, tr.cells[3].textContent]) : [] }; });
  check('the Trend page: Monthly fulfillment by month, and a Monthly view table with each month’s dispatch', tm.l.join('|') === 'Sep 2026|Oct 2026|Nov 2026' && tm.h3.some((t) => /^Monthly fulfillment/.test(t)) && tm.rows.length === 3 && tm.rows.every((r, i) => r[1] === fk(mv.byM[['2026-09', '2026-10', '2026-11'][i]])), JSON.stringify(tm));
  /* the Excel extract */
  const xl = async (btn) => { await go('overview'); await p.click('#btnExcel'); await p.waitForSelector('#modalRoot .modal', { timeout: 10000 }); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#modalRoot .modal .mfoot button:has-text("' + btn + '")')]); const f = path.join(TMP, 'xl-' + btn.replace(/\W+/g, '') + '.xlsx'); await dl.saveAs(f); await sleep(300); return XLSX.read(fs.readFileSync(f)); };
  const wr = await xl('Full raw data only'), RW = XLSX.utils.sheet_to_json(wr.Sheets['Row-level data'], { header: 1, raw: true }), rh = RW[0], ix = (h) => rh.indexOf(h);
  const mvRows = RW.slice(1).filter((r) => r[ix('Midnight rule')] === 'Counted for the day before'), nSales = await p.evaluate(() => window.__T.S.sales.length);
  check('“Full raw data only”: every dispatch line carries its Month as counted, beside the date the file gave and the midnight rule; the moved loads read October, loaded on 1 November',
    ix('Month') === 1 && ix('Loaded on') > 0 && mvRows.length === mv.n && mvRows.every((r) => r[ix('Month')] === '2026-10' && r[ix('Date')] === '2026-10-31' && r[ix('Loaded on')] === '2026-11-01') && RW.slice(1).every((r) => String(r[ix('Month')]) === String(r[ix('Date')]).slice(0, 7)),
    JSON.stringify({ heads: rh.slice(0, 6), moved: mvRows.length }));
  const SW = wr.Sheets['Sales row-level data'] ? XLSX.utils.sheet_to_json(wr.Sheets['Sales row-level data'], { header: 1, raw: true }) : [];
  check('… and a “Sales row-level data” sheet: every Actual Sales line with its invoice month', wr.SheetNames.join() === 'Filters,Row-level data,Sales row-level data' && SW.length - 1 === nSales && SW[0][0] === 'Invoice date' && SW[0][1] === 'Month' && SW.slice(1).every((r) => r[1] === String(r[0]).slice(0, 7)),
    wr.SheetNames.join() + ' · ' + (SW.length - 1) + ' of ' + nSales);
  const wf = await xl('Download'), MW = wf.Sheets.Monthly ? XLSX.utils.sheet_to_json(wf.Sheets.Monthly, { header: 1, raw: true }) : [];
  check('the full report has a Monthly sheet beside Daily and Weekly, one row per month', wf.SheetNames.indexOf('Monthly') === wf.SheetNames.indexOf('Weekly') + 1 && MW.slice(1).filter((r) => /^2026-/.test(String(r[0]))).map((r) => r[0]).join() === '2026-09,2026-10,2026-11', JSON.stringify(MW.slice(0, 4)));
  await p.click('#tgSeg [data-tg="day"]'); await sleep(600);
  /* the Executive file */
  const F3 = await makeExec({ pages: ['ov', 'an', 'tp'], pg: 'day' }), F4 = await makeExec({ pages: ['ov'], pg: 'month' });
  const x3 = await openExec(F3);
  const gm = await x3.evaluate(async () => { const X = window.__XV, w = () => new Promise((r) => setTimeout(r, 250)), tv = document.getElementById('tgv'), out = { shown: !tv.hidden, btns: [...tv.querySelectorAll('button')].map((b) => b.textContent) };
    const m0 = X.agg(X.pick()); out.days = X.D.periods.length; tv.querySelector('[data-g="month"]').click(); await w(); const m1 = X.agg(X.pick()), g = X.groupBy(X.pick(), '@p');
    out.month = { n: X.D.periods.length, labels: g.map((q) => q.label), a: g.map((q) => q.m.a), same: Math.abs(m0.a - m1.a) < 1e-6 && Math.abs(m0.f - m1.f) < 1e-6 && Math.abs((m0.fulfil || 0) - (m1.fulfil || 0)) < 1e-9, tp: X.tgroup(X.tpick(), '@p').map((q) => q.label) };
    document.querySelector('#tabs [data-tab="an"]').click(); await w(); out.an = document.getElementById('main').innerText.indexOf('Oct 2026') >= 0;
    tv.querySelector('[data-g="week"]').click(); await w(); out.week = X.D.periods.length; tv.querySelector('[data-g="day"]').click(); await w(); out.back = X.D.periods.length; return out; });
  check('in an Executive file made by day the reader has “Day | Week | Month”: Month merges every page into the three months, the totals and Fulfillment unchanged; Day brings the days back',
    gm.shown && gm.btns.join() === 'Day,Week,Month' && gm.month.n === 3 && gm.month.labels.join('|') === 'Sep 2026|Oct 2026|Nov 2026' && gm.month.same && ['2026-09', '2026-10', '2026-11'].every((m, i) => near(gm.month.a[i], mv.byM[m], 1e-6)) && gm.an && gm.week > 3 && gm.week < gm.days && gm.back === gm.days,
    JSON.stringify(gm));
  await x3.close(); const x4 = await openExec(F4); const h4 = await x4.evaluate(() => document.getElementById('tgv').hidden); await x4.close();
  check('a file made by month has no switch (its days are not in it)', h4 === true);

  console.log('\n10. No errors, no requests');
  check('no page errors and no console errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing was requested from the network', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv510 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv510 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
