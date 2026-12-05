/* The worked example for the v3.0.0 report: one SKU × customer view by day and by week, synthetic data only.
 * Run:  node tools/trend-example.cjs [dist/Order_Fulfillment_Dashboard.html] [out.md]
 * The synthetic workbook (tools/make-test-data.cjs, fixed seed); the range 3–16 September 2026 (it cuts two weeks); the
 * SKU × customer pair with the most Daily FC in that range. Every figure comes from the Trend Explorer engine in the
 * page (__TR), and the reconciliation compares it with the dashboard's own agg on filterRows for the same pair and dates. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('./make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html')), OUT = process.argv[3] || '';
const FROM = '2026-09-03', TO = '2026-09-16', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const TD = fs.mkdtempSync(path.join(os.tmpdir(), 'of-trex-')); make(TD, 15000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), p = await (await b.newContext()).newPage();
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await p.click('#tabs [data-page="data"]'); await sleep(600); await p.setInputFiles('#fileIn', [path.join(TD, 'compiled-data-synthetic.xlsx')]);
  for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; }
  await sleep(1200);
  const o = await p.evaluate(({ FROM, TO }) => { const T = window.__T, TR = window.__TR, R = T.S.rows;
    const all = TR.cells(R, { from: FROM, to: TO, grain: 'month', g1: 'sku', g2: 'bp' }), g = all.groups.filter((x) => x.vals[1] !== '(blank)')[0], sku = g.vals[0], bp = g.vals[1];
    const rows = R.filter((r) => r.sku === sku && r.bp === bp), pick = (m) => m && { f: m.f, a: m.a, fulfil: m.fulfil, attain: m.attain, short: m.short, over: m.over };
    const run = (grain) => { const C = TR.cells(rows, { from: FROM, to: TO, grain }); return C.buckets.map((b) => ({ key: b.key, label: b.label, from: b.from, to: b.to, inDays: b.inDays, days: b.days, partial: b.partial, m: pick(C.bucketTot[b.key]) })); };
    const tot = pick(TR.cells(rows, { from: FROM, to: TO, grain: 'month' }).total), dash = T.agg(T.filterRows({ from: FROM, to: TO, sku: [sku], bp: [bp] }));
    return { sku, bp, label: g.label.join(' × '), day: run('day'), week: run('week'), tot, dash: pick(Object.assign({}, dash, { short: dash.V.SHORT, over: dash.V.OVER })) }; }, { FROM, TO });
  await b.close(); fs.rmSync(TD, { recursive: true, force: true });
  const kg = (x) => x == null ? '—' : Math.round(x).toLocaleString('en-US'), pc = (x) => x == null ? '—' : (x * 100).toFixed(1) + '%';
  const tbl = (L, first) => ['| ' + first + ' | Daily FC KG | Dispatch KG | Fulfillment | Attainment | Shortfall KG | Oversupply KG |', '|---|---:|---:|---:|---:|---:|---:|']
    .concat(L.map((x) => '| ' + x.label + (x.partial ? ' (partial: ' + x.inDays + ' of ' + x.days + ' days, ' + x.from.slice(8) + '–' + x.to.slice(8) + ' Sep)' : '') + ' | ' + (x.m ? [kg(x.m.f), kg(x.m.a), pc(x.m.fulfil), pc(x.m.attain), kg(x.m.short), kg(x.m.over)].join(' | ') : '— | — | — | — | — | — (no data)') + ' |'));
  const sum = (L, k) => L.reduce((s, x) => s + (x.m ? x.m[k] : 0), 0), eq = (a, b) => Math.abs(a - b) < 1e-6;
  const md = ['# Worked example — one SKU × customer view by day and by week (synthetic data)', '',
    'Synthetic workbook (`tools/make-test-data.cjs`, fixed seed), dates **3–16 September 2026**, the SKU × customer pair with the most Daily FC in that range: **' + o.label + '**. Produced by `node tools/trend-example.cjs` from the Trend Explorer engine in the page.', '',
    '## By week (Saturday to Friday)', '', tbl(o.week, 'Week').join('\n'), '', '## By day', '', tbl(o.day, 'Day').join('\n'), '',
    '## Reconciliation to the total for the range', '',
    '| Measure | Days summed | Weeks summed | Total (recomputed) | Dashboard agg on filterRows |', '|---|---:|---:|---:|---:|',
    ...['f', 'a', 'short', 'over'].map((k) => '| ' + { f: 'Daily FC KG', a: 'Dispatch KG', short: 'Shortfall KG', over: 'Oversupply KG' }[k] + ' | ' + kg(sum(o.day, k)) + ' | ' + kg(sum(o.week, k)) + ' | ' + kg(o.tot[k]) + ' | ' + kg(o.dash[k]) + ' |'),
    ...['fulfil', 'attain'].map((k) => '| ' + { fulfil: 'Fulfillment', attain: 'Attainment' }[k] + ' | not summed | not summed | ' + pc(o.tot[k]) + ' | ' + pc(o.dash[k]) + ' |'), '',
    'Daily FC and Dispatch add up from days to weeks to the total (' + (eq(sum(o.day, 'f'), o.tot.f) && eq(sum(o.week, 'f'), o.tot.f) && eq(sum(o.day, 'a'), o.tot.a) && eq(sum(o.week, 'a'), o.tot.a) ? 'checked: equal' : 'NOT EQUAL') + '). ' +
    'Shortfall and oversupply are netted within product × size in each period, so their sums over periods can exceed the total; the total is recomputed from the range’s rows. ' +
    'Fulfillment and attainment are recomputed from each period’s own Daily FC and Dispatch, never summed or averaged. The total equals the dashboard’s own measure for the same pair and dates (' +
    (['f', 'a', 'short', 'over', 'fulfil', 'attain'].every((k) => (o.tot[k] == null && o.dash[k] == null) || eq(o.tot[k], o.dash[k])) ? 'checked: equal' : 'NOT EQUAL') + ').', ''].join('\n');
  if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, md); console.log('wrote ' + OUT); } else console.log(md);
})().catch((e) => { console.error(e); process.exit(1); });
