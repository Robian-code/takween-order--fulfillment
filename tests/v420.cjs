/* v4.2.0 · Volume: HO/WR or FP weight (a slicer for every figure) and the "Show FP weight" tick (tables and KPIs).
 * You asked for one more slicer that reads the volume as HO/WR or as finished-product (FP) weight, and for the FP weight to
 * be an option on the tables and the KPIs, a tick as "Use Monthly FC" is. Synthetic data only. The FP weight is checked
 * against this test's own sum of the workbook's Weight (Volume × the item's yield where a line has none), never against the
 * dashboard's own function. Run:  node build.mjs && node tests/v420.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v420 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v420-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, tol) => a != null && b != null && Math.abs(a - b) <= (tol == null ? 1e-6 * Math.max(1, Math.abs(b)) : tol);

/* this test's own FP weight, in the page: the Weight, else Volume × the item's yield (by item code, product|size, product, all) */
const ORACLE = () => { const S = window.__T.S, Y = { sk: {}, ps: {}, pp: {}, all: { w: 0, v: 0 } }, add = (o, k, r) => { const x = o[k] || (o[k] = { w: 0, v: 0 }); x.w += r.w; x.v += r.v; };
  S.rows.forEach((r) => { if (r.w != null && r.w > 0 && r.v > 0) { add(Y.sk, r.sku, r); add(Y.ps, r.p + '|' + r.s, r); add(Y.pp, r.p, r); Y.all.w += r.w; Y.all.v += r.v; } });
  const yl = (r) => { const x = (r.sku && Y.sk[r.sku]) || (r.p && r.s && Y.ps[r.p + '|' + r.s]) || (r.p && Y.pp[r.p]) || Y.all; return x && x.v ? Math.min(1, Math.max(0.05, x.w / x.v)) : 1; };
  window.__fpo = (r) => (typeof r.w === 'number' && isFinite(r.w) && r.w !== 0) ? r.w : (r.v || 0) * yl(r); };

(async () => {
  console.log('v4.2.0 — Volume: HO/WR or FP weight, and the "Show FP weight" tick');
  make(TMP, 3000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), NOV = path.join(TMP, 'compiled-data-nov-synthetic.xlsx'), SA = path.join(TMP, 'actual-sales-from-dispatch-synthetic.xlsx');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  let p; const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 }); await p.evaluate(ORACLE); };
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); await p.evaluate(ORACLE); };
  /* the four measures as the dashboard sums them (r[r.k]) and as this test works them out */
  const sums = () => p.evaluate(() => { const o = { m: 0, cdp: 0, f: 0, a: 0 }, v = { m: 0, cdp: 0, f: 0, a: 0 }, fp = { m: 0, cdp: 0, f: 0, a: 0 }; let noW = 0;
    window.__T.S.rows.forEach((r) => { o[r.k] += r[r.k]; v[r.k] += r.v; fp[r.k] += window.__fpo(r); if (!(typeof r.w === 'number' && r.w !== 0) && r.v) noW++; }); return { o, v, fp, noW, n: window.__T.S.rows.length }; });
  const same4 = (a, b) => ['m', 'cdp', 'f', 'a'].every((k) => near(a[k], b[k]));
  const kpis = () => p.evaluate(() => Array.from(document.querySelectorAll('#page .kpis .kpi')).map((k) => ({ k: k.querySelector('.k').textContent.trim(), val: k.querySelector('.val').textContent.replace(/\s+/g, ' ').trim(), d: k.querySelector('.d').textContent.replace(/\s+/g, ' ').trim() })));
  const kpi = (L, name) => L.find((x) => x.k.toLowerCase() === name.toLowerCase()) || {};
  const short = (x) => { const a = Math.abs(x); return a >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (x / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K' : String(Math.round(x)); };
  const pct1 = (x) => (x * 100).toFixed(1) + '%';
  const fmt = (x) => Math.round(x).toLocaleString('en-US');

  await open(); await load([XL]); await go('overview');
  /* ---------- 1. HO/WR: as before ---------- */
  const s0 = await sums();
  check('the Volume slicer is on the slicer bar: HO/WR (chosen) and FP weight; no chip, no badge', await p.evaluate(() => { const on = Array.from(document.querySelectorAll('#volSeg [data-vb]')).map((x) => x.getAttribute('data-vb') + ':' + x.classList.contains('on')).join(); return on === 'ho:true,fp:false' && !document.querySelector('#chips .vbchip') && !document.querySelector('#page .vbk'); }));
  check('HO/WR: every measure is the workbook’s Volume, as in v4.1.1', same4(s0.o, s0.v), JSON.stringify(s0.o));
  check('the "Show FP weight" tick is in the header, beside "Use Monthly FC", off', await p.evaluate(() => { const cb = document.getElementById('optFp'), m = document.getElementById('optMfc'); return cb && !cb.checked && document.getElementById('optFpLbl').textContent === 'Show FP weight' && m.closest('label').nextElementSibling === cb.closest('label'); }));
  const k0 = await kpis();
  /* ---------- 2. FP weight ---------- */
  await p.click('#volSeg [data-vb="fp"]'); await sleep(1500);
  const s1 = await sums();
  check('FP weight: Dispatch and Daily FC are the workbook’s Weight', near(s1.o.a, s1.fp.a) && near(s1.o.f, s1.fp.f), short(s1.o.a) + ' / ' + short(s1.o.f));
  check('FP weight: Monthly FC and CDP (no Weight in the workbook) are Volume × the item’s yield', near(s1.o.m, s1.fp.m) && near(s1.o.cdp, s1.fp.cdp) && s1.o.m < s1.v.m && s1.o.m > 0, short(s1.o.m) + ' / ' + short(s1.o.cdp));
  const fb = await p.evaluate(() => window.__VB.fb());
  check('the lines without a Weight are counted, never dropped', fb.n === s1.noW && fb.n > 0 && s1.n === s0.n, fb.n + ' lines');
  const k1 = await kpis(), at1 = s1.o.a / s1.o.f;
  check('the KPI tiles: KG FP, and the rates worked on FP weight', kpi(k1, 'Dispatched').val === short(s1.o.a) + 'KG FP' && kpi(k1, 'Attainment').val === pct1(at1) && kpi(k0, 'Attainment').val === pct1(s0.o.a / s0.o.f) && kpi(k1, 'Attainment').val !== kpi(k0, 'Attainment').val,
    kpi(k1, 'Dispatched').val + ' · ' + kpi(k1, 'Attainment').val + ' (HO/WR ' + kpi(k0, 'Attainment').val + ')');
  const ui1 = await p.evaluate(() => ({ chip: (document.querySelector('#chips .vbchip') || {}).textContent || '', badge: (document.querySelector('#page .pagehead .vbk') || {}).textContent || '', lbl: document.getElementById('optFpLbl').textContent, ft: window.__VB.filtersText() }));
  check('a "Volume: FP weight" chip, an "FP weight KG" badge on the page, and the email’s filter line says so', /^Volume: FP weight/.test(ui1.chip) && ui1.badge === 'FP weight KG' && /^Volume: FP weight \(finished product KG\)/.test(ui1.ft), ui1.ft.slice(0, 60));
  check('the tick now reads "Show HO/WR"', ui1.lbl === 'Show HO/WR');
  await go('channel');
  const tot1 = await p.evaluate(() => Array.from(document.querySelector('#page table.mx tr.tot').children).map((c) => c.textContent));
  check('a matrix (Channel & Region) in FP weight: its Total row', tot1[4] === fmt(s1.o.a) && tot1[3] === fmt(s1.o.f), tot1.slice(1, 5).join(' | '));
  /* ---------- 3. back to HO/WR: exactly as before ---------- */
  await p.click('#chips .vbchip [data-vbho]'); await sleep(1500);
  const s2 = await sums();
  check('the chip’s × goes back to HO/WR: every figure exactly as before (bit for bit)', JSON.stringify(s2.o) === JSON.stringify(s0.o) && await p.evaluate(() => window.__VB.basis() === 'ho' && !document.querySelector('#chips .vbchip')));
  /* ---------- 4. the tick, under HO/WR ---------- */
  await p.click('#optFp'); await sleep(1500); await go('overview');
  const k3 = await kpis();
  check('tick: the KPI tiles keep HO/WR and add "FP … KG"', kpi(k3, 'Dispatched').val === short(s0.o.a) + 'KG' && kpi(k3, 'Dispatched').d.indexOf('FP ' + short(s1.o.a) + ' KG') >= 0 && kpi(k3, 'Daily FC').d.indexOf('FP ' + short(s1.o.f) + ' KG') >= 0 && kpi(k3, 'CDP').d.indexOf('FP ' + short(s1.o.cdp) + ' KG') >= 0,
    kpi(k3, 'Dispatched').d + ' · ' + kpi(k3, 'Daily FC').d);
  check('tick: the rates stay those of the slicer’s KG', kpi(k3, 'Attainment').val === kpi(k0, 'Attainment').val);
  await go('channel');
  const mx = await p.evaluate(() => { const t = document.querySelector('#page table.mx'); return { th: Array.from(t.querySelector('thead tr').children).map((c) => c.textContent), tot: Array.from(t.querySelector('tr.tot').children).map((c) => c.textContent), fp: t.querySelectorAll('td.fpcol').length, rows: t.querySelectorAll('tbody tr').length }; });
  check('tick: every matrix has Monthly FC, CDP, Daily FC and Dispatch FP after Dispatch', mx.th.slice(1, 9).join('|') === 'Monthly FC|CDP|Daily FC|Dispatch|Monthly FC FP|CDP FP|Daily FC FP|Dispatch FP' && mx.th[9] === 'Attainment' && mx.fp === mx.rows * 4, mx.th.slice(4, 10).join(' | '));
  check('tick: the FP columns’ Total is the FP weight; the KG columns keep HO/WR', mx.tot[4] === fmt(s0.o.a) && mx.tot[5] === fmt(s1.o.m) && mx.tot[6] === fmt(s1.o.cdp) && mx.tot[7] === fmt(s1.o.f) && mx.tot[8] === fmt(s1.o.a), mx.tot.slice(4, 9).join(' | '));
  const mxPer = await p.evaluate(() => { const S = window.__T.S, by = {}; S.rows.forEach((r) => { if (r.p !== 'Orvex' || r.ch !== 'Retail') return; by[r.k] = (by[r.k] || 0) + window.__fpo(r); });
    const tr = Array.from(document.querySelectorAll('#page table.mx tbody tr')).find((x) => x.getAttribute('data-f') === 'ch|Retail'); return { want: by, got: tr ? Array.from(tr.children).map((c) => c.textContent) : [] }; });
  check('tick: a row (Orvex · Retail) in FP weight', mxPer.got[7] === fmt(mxPer.want.f || 0) && mxPer.got[8] === fmt(mxPer.want.a || 0), mxPer.got.slice(5, 9).join(' | '));
  await go('size'); const sz = await p.evaluate(() => document.querySelectorAll('#page table.mx th.fpcol').length); await go('depot'); const dp = await p.evaluate(() => document.querySelectorAll('#page table.mx th.fpcol').length);
  check('tick: the Size and Depot matrices too', sz >= 4 && dp >= 4, sz + ' / ' + dp);
  await go('customers');
  const cu = await p.evaluate(() => { const t = document.querySelector('#uTbl table'), th = Array.from(t.querySelectorAll('thead th')).map((c) => c.textContent.replace(/[▲▼↑↓]/g, '').trim()), tr = t.querySelector('tbody tr'), cells = Array.from(tr.children).map((c) => c.textContent), bp = cells[0];
    const S = window.__T.S, o = { f: 0, a: 0 }; S.rows.forEach((r) => { if (r.bp === bp && (r.k === 'a' || r.k === 'f')) o[r.k] += window.__fpo(r); }); return { th, cells, o, bp }; });
  const iF = cu.th.indexOf('Daily FC FP'), iA = cu.th.indexOf('Dispatch FP');
  check('tick: the Customers table has Daily FC FP and Dispatch FP after Daily FC', iF === cu.th.indexOf('Daily FC') + 1 && iA === iF + 1 && cu.cells[iF] === fmt(cu.o.f) && cu.cells[iA] === fmt(cu.o.a), cu.th.slice(1, 6).join(' | ') + ' · ' + cu.cells[iF] + ' / ' + cu.cells[iA]);
  await go('skus');
  const sk = await p.evaluate(() => Array.from(document.querySelectorAll('#sTbl table thead th')).map((c) => c.textContent.replace(/[▲▼↑↓]/g, '').trim()));
  check('tick: the SKUs table has CDP FP, Daily FC FP and Dispatch FP after Dispatch', sk.indexOf('CDP FP') === sk.indexOf('Dispatch') + 1 && sk.indexOf('Dispatch FP') === sk.indexOf('Dispatch') + 3, sk.slice(5, 11).join(' | '));
  /* Monthly FC off: its FP column says "—", as the Monthly FC column does */
  await p.evaluate(() => { const cb = document.getElementById('optMfc'); cb.checked = false; cb.dispatchEvent(new Event('change')); }); await sleep(1000); await go('channel');
  const mf = await p.evaluate(() => Array.from(document.querySelector('#page table.mx tr.tot').children).map((c) => c.textContent));
  check('Use Monthly FC off: Monthly FC FP is "—" too', mf[1] === '—' && mf[5] === '—' && mf[8] === fmt(s1.o.a), mf.slice(1, 9).join(' | '));
  await p.evaluate(() => { const cb = document.getElementById('optMfc'); cb.checked = true; cb.dispatchEvent(new Event('change')); }); await sleep(800);
  /* ---------- 5. the tick under FP weight adds HO/WR ---------- */
  await p.click('#volSeg [data-vb="fp"]'); await sleep(1500); await go('channel');
  const mx2 = await p.evaluate(() => { const t = document.querySelector('#page table.mx'); return { th: Array.from(t.querySelector('thead tr').children).map((c) => c.textContent), tot: Array.from(t.querySelector('tr.tot').children).map((c) => c.textContent) }; });
  check('FP weight + tick: the matrix adds the HO/WR KG instead', mx2.th[8] === 'Dispatch HO/WR' && mx2.tot[4] === fmt(s1.o.a) && mx2.tot[8] === fmt(s0.o.a) && mx2.tot[5] === fmt(s0.o.m), mx2.th[8] + ' ' + mx2.tot[8]);
  /* ---------- 6. Excel ---------- */
  const xl = async () => { await p.click('#btnExcel'); await p.waitForSelector('.xl'); /* the Excel button opens the options dialog; Download = the full report */ const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .btn.pri')]); const f = path.join(TMP, 'x' + Date.now() + '.xlsx'); await d.saveAs(f); return XLSX.read(fs.readFileSync(f), { type: 'buffer' }); };
  const w1 = await xl(), A = (wb, s) => XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, raw: true, defval: '' });
  const kp = A(w1, 'KPIs'), kt = kp[kp.length - 1], fl = A(w1, 'Filters').map((r) => r[0] + '=' + r[1]).join('\n');
  check('Excel (FP weight + tick): the matrix sheets carry the HO/WR columns after Dispatch; the Total in FP weight', kp[0].slice(1, 9).join('|') === 'Monthly FC|CDP|Daily FC|Dispatch|Monthly FC HO/WR|CDP HO/WR|Daily FC HO/WR|Dispatch HO/WR' && kt[4] === Math.round(s1.o.a) && kt[8] === Math.round(s0.o.a), kp[0].slice(4, 10).join(' | '));
  check('Excel: the rates keep their number format after the extra columns', (() => { const ws = w1.Sheets.KPIs, c = ws[XLSX.utils.encode_cell({ r: 1, c: 9 })], u = ws[XLSX.utils.encode_cell({ r: 1, c: 13 })]; const k5 = ws[XLSX.utils.encode_cell({ r: 1, c: 5 })]; return c && /%$/.test(c.w || '') && u && typeof u.v === 'number' && !/%$/.test(u.w || '') && k5 && !/%$/.test(k5.w || ''); })());
  check('Excel: the Filters sheet says Volume is FP weight and the tick is on', /^Volume=FP weight/m.test(fl) && /^Show FP weight=On/m.test(fl), fl.split('\n').slice(-2).join(' · ').slice(0, 120));
  /* ---------- 7. sales against dispatch ---------- */
  await load([SA]); await go('sales');
  const sv = await p.evaluate(() => { const V = window.__T2.salesView(), d = window.__T2.dispatchForSales(V.from, V.to); let a = 0, q = 0, qh = 0; d.forEach((r) => { a += window.__fpo(r); }); V.sales.forEach((r) => { q += r.q != null ? r.q : 0; qh += r.qh != null ? r.qh : 0; });
    const card = Array.from(document.querySelectorAll('#page .kpi')).find((k) => /Sold ÷ dispatched/i.test(k.textContent)); return { a, q, qh, card: card ? card.textContent.replace(/\s+/g, ' ') : '' }; });
  check('Sales Executive under FP weight: sold (product KG) ÷ dispatched (FP weight), net flow "KG FP"', sv.card.indexOf(pct1(sv.q / sv.a)) >= 0 && /KG FP/.test(sv.card), sv.card.slice(0, 90));
  const pv = await p.evaluate(() => { const Z = window.__PV.data(), sl = window.__T.slice(), V = window.__T2.salesView({ ch: [], cu: [] }); let q = 0; V.sales.forEach((r) => { if ((!sl.from || r.d >= sl.from) && (!sl.to || r.d <= sl.to)) q += r.q; }); return { sa: Z.T.sa, a: Z.T.a, q }; });
  check('Plan vs Sales under FP weight: dispatch in FP weight, sales in product KG', near(pv.sa, pv.q, 0.01) && near(pv.a, s1.o.a, 0.01), short(pv.a) + ' vs ' + short(pv.sa));
  /* ---------- 8. 360 Consumer Pack keeps its own "Show in" ---------- */
  const cpU = async (u) => { await go('cp360'); await p.click('[data-cpfu="' + u + '"]'); await sleep(900); return p.evaluate(() => window.__CPF.data().T); };
  const cpHoFP = await cpU('ho'), cpFpFP = await cpU('fp');
  await p.click('#volSeg [data-vb="ho"]'); await sleep(1500);
  const cpHoHO = await cpU('ho'), cpFpHO = await cpU('fp');
  check('360 Consumer Pack: "HO/WR KG" and "Finished product KG" read the same whatever the Volume slicer says (no double conversion)', JSON.stringify(cpHoFP) === JSON.stringify(cpHoHO) && JSON.stringify(cpFpFP) === JSON.stringify(cpFpHO) && cpHoHO.disp > cpFpHO.disp, short(cpHoHO.disp) + ' HO/WR, ' + short(cpFpHO.disp) + ' FP');
  /* ---------- 9. remembered, and new data follows ---------- */
  await p.click('#volSeg [data-vb="fp"]'); await sleep(1200); await p.close(); await open(); await go('overview');
  const s4 = await sums();
  check('reopened: FP weight and the tick are remembered, and the stored rows come back in FP weight', await p.evaluate(() => window.__VB.basis() === 'fp' && window.__VB.show() && document.getElementById('optFp').checked) && same4(s4.o, s4.fp) && same4(s4.v, s0.v), short(s4.o.a));
  await load([NOV]);
  const s5 = await sums();
  check('a file loaded under FP weight: every row, old and new, is in FP weight', s5.n > s4.n && same4(s5.o, s5.fp), s4.n + ' → ' + s5.n + ' rows');
  check('a line keeps its Volume and Weight; only the measure the pages sum holds the chosen KG', await p.evaluate(() => { const S = window.__T.S, r = S.rows.find((x) => x.k === 'a' && x.w != null && x.w !== x.v); return !!r && r.a === r.w && typeof r.v === 'number' && r.v !== r.a; }));

  check('no page errors or console errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing sent anywhere (no network request)', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv420 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv420 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
