/* Trend Explorer benchmark (v3.0.0, Phase 8), synthetic data only.
 * Run:  node tools/bench-trend.cjs [dist/Order_Fulfillment_Dashboard.html] [runs=5] [prev]
 * With "prev", an August made from September (×0.9) is loaded too, so the comparison with the previous period reads a full
 * window of rows (the synthetic workbook alone holds September only, which leaves that window empty).
 * Loads the synthetic workbook (tools/make-test-data.cjs, fixed seed), then times, at 1× and at 5× the rows (five copies,
 * so every group and period holds five times the volume):
 *   - first render of the page (the model, the strip, the comparison with its reason codes, the chart and the table);
 *   - regrouping to SKU × customer by day, to category by month, and back to product by week (one render each);
 *   - the engine alone (trCells) for the same views.
 * Before each first render the slice and model caches are cleared (a regroup keeps the slice, as it does for a person).
 * Each figure is the median of the runs, in milliseconds, measured inside the page around the synchronous render (the
 * chart's 250 ms animation runs afterwards and is not counted). Budget (docs/v3/trend-data-contract.md): first render
 * under 2,000 ms and a regroup under 500 ms at 5×. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('./make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html')), RUNS = +(process.argv[3] || 5), PREV = process.argv[4] === 'prev';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const TD = fs.mkdtempSync(path.join(os.tmpdir(), 'of-bench-trend-')); make(TD, 15000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => { window.__TEST__ = true; window.__ZFREEZE = false; try { localStorage.setItem('of_bk_auto', 'false'); localStorage.removeItem('of_trx'); } catch (e) {} });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await p.click('#tabs [data-page="data"]'); await sleep(600); await p.setInputFiles('#fileIn', [path.join(TD, 'compiled-data-synthetic.xlsx')]);
  for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; }
  await sleep(1500);
  if (PREV) await p.evaluate(() => { const S = window.__T.S, add = []; S.rows.forEach((r) => { if (r.d >= '2026-09-01' && r.d <= '2026-09-30') add.push(Object.assign({}, r, { d: '2026-08-' + r.d.slice(8), m: r.m * 0.9, cdp: r.cdp * 0.9, f: r.f * 0.9, a: r.a * 0.85 })); }); S.rows = S.rows.concat(add); window.__T2.rebuildIndex(); window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); });
  const one = (x) => p.evaluate(async ({ x, RUNS }) => { const S = window.__T.S, T2 = window.__T2, TR = window.__TR, X = window.__TRX, med = (a) => a.slice().sort((u, v) => u - v)[Math.floor(a.length / 2)];
    if (x > 1) { const base = S.rows.slice(); let all = base; for (let k = 1; k < x; k++) all = all.concat(base.map((r) => Object.assign({}, r))); S.rows = all; T2.rebuildIndex(); }
    const rows = S.rows.length, out = { x, rows }, views = [['SKU × customer by day', { g1: 'sku', g2: 'bp', grain: 'day' }], ['category by month', { g1: 'c', g2: '', grain: 'month' }], ['product by week', { g1: 'p', g2: '', grain: 'week' }]];
    const first = []; for (let i = 0; i < RUNS; i++) { X.set({ g1: 'p', g2: '', grain: 'week', met: 'fulfil', cmp: 'prev', n: 5 }); T2.renderPage(); /* leave the page so the model is rebuilt */ document.querySelector('#tabs [data-page="overview"]').click(); await new Promise((r) => setTimeout(r, 300));
      T2.rebuildIndex(); X.reset(); const t0 = performance.now(); document.querySelector('#tabs [data-page="trendx"]').click(); first.push(performance.now() - t0); await new Promise((r) => setTimeout(r, 400)); }
    out.first = Math.round(med(first));
    out.regroup = views.map((v) => { const t = []; for (let i = 0; i < RUNS; i++) { X.set(v[1]); X.reset(); const t0 = performance.now(); T2.renderPage(); t.push(performance.now() - t0); X.set({ g1: 'p', g2: '', grain: 'week' }); T2.renderPage(); } return [v[0], Math.round(med(t))]; });
    const sl = window.__T.slice(); out.engine = views.map((v) => { const t = []; for (let i = 0; i < RUNS; i++) { const t0 = performance.now(); TR.cells(sl.rows, Object.assign({ from: sl.from, to: sl.to }, v[1])); t.push(performance.now() - t0); } return [v[0], Math.round(med(t))]; });
    return out; }, { x, RUNS });
  const r1 = await one(1); const r5 = await one(5);
  const line = (r) => r.x + '× (' + r.rows.toLocaleString('en-US') + ' rows): first render ' + r.first + ' ms · regroup ' + r.regroup.map((v) => v[0] + ' ' + v[1] + ' ms').join(' · ') + ' · engine alone ' + r.engine.map((v) => v[0] + ' ' + v[1] + ' ms').join(' · ');
  console.log('Trend Explorer benchmark · ' + path.basename(APP) + ' · median of ' + RUNS + ' runs' + (PREV ? ' · August loaded too, so the comparison with the previous period reads rows (dates 1–30 September)' : ' · September only') + '\n' + line(r1) + '\n' + line(r5));
  const ok = r5.first < 2000 && r5.regroup.every((v) => v[1] < 500);
  console.log((ok ? 'Within budget' : 'OVER BUDGET') + ' at 5×: first render < 2,000 ms, regroup < 500 ms' + (errs.length ? ' · page errors: ' + errs.slice(0, 2).join(' | ') : ''));
  await b.close(); fs.rmSync(TD, { recursive: true, force: true }); process.exit(ok && !errs.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
