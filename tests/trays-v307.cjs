/* v3.0.7 · trays at SKU level, Consumer Packs first (synthetic data only).
 * Run:  node build.mjs && node tests/trays-v307.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Trays = the finished-product weight (the workbook's Weight) ÷ the item master's "Packing" (KG per tray), per SKU. The
 * synthetic item master gives invented Packing values (0.45, "400 g", 16, 10, 2), one Consumer Pack blank, one bulk item at
 * 0 and one Consumer Pack at 450 (grams typed into a KG column). Every figure is checked against sums worked out here.
 * The init script never touches localStorage (see CLAUDE.md, v3.0.6). Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
global.self = global;
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-trays307-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => (a == null && b == null) || (a != null && b != null && Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-9));
const fmt = (v) => v == null || isNaN(v) ? '—' : Math.round(v).toLocaleString('en-US');

(async () => {
  console.log('v3.0.7 — trays at SKU level: finished-product weight ÷ the item master\'s Packing');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IMP = path.join(TMP, 'item-master-packing-synthetic.csv'), IMN = path.join(TMP, 'item-master-nopacking-synthetic.csv');
  const WANT = JSON.parse(fs.readFileSync(path.join(TMP, 'item-master-packing-synthetic.expect.json'), 'utf8'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(600); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const panel = () => p.evaluate(() => { const x = document.getElementById('trPanel'); return x ? { text: x.innerText.replace(/\s+/g, ' '), tiles: [...x.querySelectorAll('.tr-k')].map((k) => [k.querySelector('.tr-l').textContent.trim(), k.querySelector('.tr-v').textContent.trim()]) } : null; });
  const table = () => p.evaluate(() => { const t = document.querySelector('#sTbl table'); if (!t) return null; const head = [...t.querySelectorAll('thead th')].map((th) => th.textContent.replace(/[▲▼]/g, '').trim());
    return { head, rows: [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())), count: (document.querySelector('#sTbl .tbar .vnote') || {}).textContent || '' }; });
  const kpis = () => p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)));
  /* the weights of every SKU, summed here from the loaded rows (Daily FC = "f", Dispatch = "a") */
  const sums = () => p.evaluate(() => { const S = window.__T.S, o = {}; let noW = 0;
    S.rows.forEach((r) => { if (r.k !== 'f' && r.k !== 'a') return; const x = o[r.sku] || (o[r.sku] = { desc: S.skuDesc[r.sku] || '', c: r.c, wf: 0, wa: 0 }); if (!(typeof r.w === 'number' && isFinite(r.w))) { noW++; return; } if (r.k === 'f') x.wf += r.w; else x.wa += r.w; });
    return { o, noW }; });

  console.log('\n1. Before an item master: the columns are there, empty, and the page says what to load');
  await load([XL]); const k0 = await kpis(); await go('skus');
  const t0 = await table(), p0 = await panel(), cols = ['KG per tray', 'Daily FC trays', 'Dispatch trays', 'Trays: Dispatch − Daily FC'];
  check('the SKU table has the four new columns after the KG ones, and they read "—"', t0 && cols.every((c) => t0.head.includes(c)) && t0.head.indexOf('KG per tray') > t0.head.indexOf('Shortfall') && t0.rows.length > 0 && t0.rows.every((r) => r.slice(-4).every((c) => c === '—')), t0 ? t0.head.slice(-4).join(' | ') : 'no table');
  check('the Consumer Pack trays panel asks for an item master with a Packing column', p0 && /Load an item master with a Packs column \(KG per tray\)/.test(p0.text), p0 ? p0.text.slice(0, 90) : 'no panel');

  console.log('\n2. An item master with no "Packing" column');
  await load([IMN]); await go('skus'); const p1 = await panel();
  check('the panel says the item master has no column named Packing (Packing Type is not used)', p1 && /no column named Packs \(KG per tray\) or Packing/.test(p1.text), p1 ? p1.text.slice(0, 100) : '');

  console.log('\n3. An item master with Packing: every SKU\'s trays against sums worked out here');
  await load([IMP]); await go('skus');
  const attr = await p.evaluate(() => window.__TRAY.attr()), app = await p.evaluate(() => window.__TRAY.rows()), S = await sums();
  check('the column read is "Packing", not "Packing Type" or "Packing convertion remarks"', attr === 'Packing', attr);
  check('every line of the synthetic data has a Weight (so no fallback is needed here)', S.noW === 0, S.noW + ' lines without');
  const bad = [], seen = { pack: 0, none: 0, cp: 0 };
  app.forEach((r) => { const w = S.o[r.sku] || { wf: 0, wa: 0 }, want = WANT[r.desc], kg = want ? want.kg : null;
    const tf = kg ? w.wf / kg : null, ta = kg ? w.wa / kg : null, td = kg ? ta - tf : null;
    if (!near(r.pack, kg) || !near(r.tf, tf) || !near(r.ta, ta) || !near(r.td, td) || !near(r.wf, w.wf) || !near(r.wa, w.wa)) bad.push(r.sku + ' pack ' + r.pack + '/' + kg + ' tf ' + r.tf + '/' + tf);
    if (kg) seen.pack++; else seen.none++; if (r.c === 'Consumer Pack') seen.cp++; });
  check('each SKU\'s Packing is read as KG per tray: 0.45, "400 g" → 0.4, 16, 10, 2; blank, 0 or not in the item master → none', bad.length === 0 && seen.pack > 0 && seen.none > 0, app.length + ' SKUs · ' + seen.pack + ' with a Packing · ' + seen.none + ' without' + (bad.length ? ' · ' + bad.slice(0, 3).join('; ') : ''));
  check('Daily FC trays, Dispatch trays and their difference equal the weights summed here ÷ the Packing, for every SKU', bad.length === 0, bad.length + ' differ');
  const t1 = await table(), hi = (h) => t1.head.indexOf(h), bySku = {}; app.forEach((r) => { bySku[r.sku] = r; });
  const domBad = t1.rows.filter((c) => { const r = bySku[c[0]]; if (!r) return true; const pk = r.pack == null ? '—' : String(Math.round(r.pack * 1000) / 1000);
    return c[hi('KG per tray')] !== pk || c[hi('Daily FC trays')] !== fmt(r.tf) || c[hi('Dispatch trays')] !== fmt(r.ta) || c[hi('Trays: Dispatch − Daily FC')] !== fmt(r.td); });
  check('the table shows them (Packing to 3 decimals, trays whole), "—" where there is no Packing', t1.rows.length > 0 && domBad.length === 0, t1.rows.length + ' rows on the page' + (domBad.length ? ' · e.g. ' + domBad[0].slice(-4).join(' | ') : ''));
  check('the KPIs are the same as before the item master', (await kpis()) === k0);

  console.log('\n4. The Consumer Pack panel');
  const cp = app.filter((r) => r.c === 'Consumer Pack'), cpw = cp.filter((r) => r.pack), tf = cpw.reduce((a, r) => a + r.tf, 0), ta = cpw.reduce((a, r) => a + r.ta, 0), p2 = await panel(), tile = (l) => (p2.tiles.find((x) => x[0] === l) || [])[1];
  check('Daily FC trays, Dispatch trays and Dispatch − Daily FC are the sums over the Consumer Pack SKUs with a Packing', tile('Daily FC trays') === fmt(tf) && tile('Dispatch trays') === fmt(ta) && tile('Dispatch − Daily FC') === fmt(ta - tf), p2.tiles.map((x) => x[0] + ' ' + x[1]).join(' · '));
  check('it counts the Consumer Pack SKUs with a Packing, and names the one without', tile('Consumer Pack SKUs with a tray weight') === cpw.length + ' of ' + cp.length && new RegExp((cp.length - cpw.length) + ' Consumer Pack SKUs? ha(s|ve) no usable tray weight').test(p2.text), tile('Consumer Pack SKUs with a tray weight'));
  check('a Consumer Pack with a Packing over 25 (450: grams typed as KG) is flagged', /1 Consumer Pack SKU has a tray weight over 25/.test(p2.text) && cp.some((r) => r.pack === 450));

  console.log('\n5. "Consumer Pack only" for the table');
  const lists0 = await p.evaluate(() => [(document.getElementById('sParNote') || {}).textContent, [...document.querySelectorAll('#page .mx:not(#sTbl table)')].length]);
  await p.click('[data-anseg="skucp"][data-v="cp"]'); await sleep(1200); const t2 = await table(), ci = t2.head.indexOf('Category');
  check('the table lists only the Consumer Pack SKUs', t2.rows.length > 0 && t2.rows.every((r) => r[ci] === 'Consumer Pack') && new RegExp('^' + cp.length + ' rows').test(t2.count), t2.count);
  const lists1 = await p.evaluate(() => [(document.getElementById('sParNote') || {}).textContent, [...document.querySelectorAll('#page .mx:not(#sTbl table)')].length]);
  check('the Pareto and the lists above it are unchanged by the choice', JSON.stringify(lists0) === JSON.stringify(lists1), lists1[0]);
  await go('overview'); await go('skus'); const t3 = await table();
  check('the choice is kept when the page is opened again', t3.rows.every((r) => r[ci] === 'Consumer Pack') && (await p.evaluate(() => (document.querySelector('[data-anseg="skucp"].on') || {}).getAttribute('data-v'))) === 'cp');
  await p.click('[data-anseg="skucp"][data-v="all"]'); await sleep(1200); const t4 = await table();
  check('"All SKUs" brings every SKU back', new RegExp('^' + app.length + ' rows').test(t4.count), t4.count);

  console.log('\n6. Excel');
  const xs = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), ws = wb.Sheets['SKU trays']; return ws ? XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) : null; });
  const xb = xs ? xs.slice(1).filter((r) => { const a = bySku[r[0]]; return !a || !near(r[5], a.pack) || !near(r[8], a.tf) || !near(r[9], a.ta) || !near(r[10], a.td); }) : ['no sheet'];
  check('the full Excel report has a "SKU trays" sheet: every SKU, Consumer Packs first, the same Packing and trays', xs && xs[0][8] === 'Daily FC trays' && xs.length - 1 === app.length && xb.length === 0 && xs[1][3] === 'Consumer Pack', xs ? (xs.length - 1) + ' SKUs' : 'no sheet');

  console.log('\n7. Phone width, errors, requests');
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(900); const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px the SKUs page does not scroll sideways', ov.sw <= ov.cw + 1, ov.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
