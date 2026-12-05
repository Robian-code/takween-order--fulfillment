/* v3.0.0 Phase 3 — fixtures for the Trend Explorer engine (src/app/46_trend.js), synthetic data only.
 * Run:  node tests/trend-fixtures.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Part A: a 13-row hand-made fixture with values worked out by hand (see the comments next to each expectation):
 *   the Saturday–Friday calendar, partial buckets, day → week → month, customer and SKU × customer splits, zero
 *   denominators against valid zeros against no data, credits, unknown labels, the deviation grain setting, purity.
 *   Part A runs three times, in browsers at UTC, UTC−10 and UTC+14; the results must be identical.
 * Part B: the full synthetic set (tools/make-test-data.cjs): every cell against the dashboard's own agg + filterRows for
 *   the same filters, reconciliation to the dashboard totals, volumes adding up, shortfall/oversupply not adding up,
 *   a role-limited copy, sales cells, timing at 1× and 5×.
 * Meridian and sales cells get their own small fixtures. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const lines = [];
const ok = (name, cond, detail) => { if (cond) pass++; else fail++; lines.push((cond ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? '  — ' + detail : '')); };
const near = (a, b) => (a === null || b === null) ? a === b : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const sameObj = (a, b) => JSON.stringify(Object.keys(a).sort().map((k) => [k, a[k]])) === JSON.stringify(Object.keys(b).sort().map((k) => [k, b[k]]));
const fmt = (x) => x === null ? 'null' : x === undefined ? 'undefined' : typeof x === 'number' ? +x.toFixed(6) : JSON.stringify(x);
/* compare a measure set against hand-computed values; keys missing from exp are not checked */
const meas = (name, got, exp) => { if (!got) return ok(name, false, 'no cell'); const bad = Object.keys(exp).filter((k) => !near(got[k], exp[k]));
  ok(name, !bad.length, bad.length ? bad.map((k) => k + ' ' + fmt(got[k]) + ' ≠ ' + fmt(exp[k])).join(', ') : Object.keys(exp).map((k) => k + ' ' + fmt(exp[k])).join(' · ')); };

/* ---------------- Part A: the hand-made fixture, run inside the page ---------------- */
function partA() {
  const TR = window.__TR, keepRows = TR.rows(), keepGrain = TR.grain();
  const R = (k, d, p, s, bp, v, x) => Object.assign({ k: k, d: d, p: p, s: s, bp: bp, ch: 'Retail', c: 'Fresh', m: 0, cdp: 0, f: 0, a: 0, w: null }, v, x || {});
  const A = { sku: 'A-1', desc: 'Alpha 1kg', xs: 'TAKWEEN' }, B = { sku: 'B-2', desc: '' }, N = { sku: '(none)', desc: '' };
  const rows = [
    R('f', '2026-09-04', 'Alpha', 'S1', 'C1', { f: 100 }, A), R('a', '2026-09-04', 'Alpha', 'S1', 'C1', { a: 80 }, A),
    R('f', '2026-09-04', 'Alpha', 'S1', 'C2', { f: 50 }, A), R('a', '2026-09-04', 'Alpha', 'S1', 'C2', { a: 70 }, A),
    R('f', '2026-09-05', 'Alpha', 'S1', 'C1', { f: 100 }, A), R('a', '2026-09-05', 'Alpha', 'S1', 'C1', { a: 100 }, A),
    R('f', '2026-09-05', 'Beta', 'S2', 'C1', { f: 40 }, B),
    R('a', '2026-09-06', 'Beta', 'S2', 'C2', { a: 30 }, B), R('a', '2026-09-06', 'Alpha', 'S1', 'C2', { a: -10 }, A), // a credit
    R('cdp', '2026-09-04', 'Alpha', 'S1', '', { cdp: 120 }, N), R('cdp', '2026-09-05', 'Alpha', 'S1', '', { cdp: 90 }, N),
    R('cdp', '2026-09-05', 'Beta', 'S2', '', { cdp: 50 }, N), R('m', '2026-09-04', 'Alpha', 'S1', '', { m: 200 }, N)];
  const before = JSON.stringify(rows), o = {};
  try {
    TR.grain('p_s');
    o.ws = ['2026-09-04', '2026-09-05', '2026-09-06', '2026-09-11', '2027-01-01', '2024-02-29', '2024-03-01', '2024-03-02'].map(TR.weekStart);
    const strip = (L) => L.map((b) => [b.key, b.from, b.to, b.inDays, b.days, b.partial, b.label]);
    o.bWeek = strip(TR.buckets('2026-08-28', '2026-09-10', 'week'));
    o.bMonth = strip(TR.buckets('2026-08-28', '2026-09-10', 'month'));
    o.bDayN = TR.buckets('2026-08-28', '2026-09-10', 'day').length;
    o.bYear = strip(TR.buckets('2026-12-24', '2027-01-03', 'week'));
    o.bFeb24 = strip(TR.buckets('2024-02-01', '2024-02-29', 'month')); o.bFeb26 = strip(TR.buckets('2026-02-01', '2026-02-28', 'month'));
    o.bEmpty = TR.buckets('2026-09-10', '2026-09-01', 'day').length;
    o.bBad = [TR.buckets('2026-9-1', '2026-09-10', 'day').length, TR.buckets('2026-02-30', '2026-03-02', 'day').length, TR.buckets('', '', 'week').length, TR.cells([], { from: '', to: '', grain: 'day' }).buckets.length];
    const pick = (m) => m && { a: m.a, f: m.f, cdp: m.cdp, m: m.m, short: m.short, over: m.over, dev: m.dev, devfc: m.V.DEV_FC, attain: m.attain, fulfil: m.fulfil, fcacc: m.fcacc, cov: m.cov, udp: m.udp, bias: m.bias };
    const D = TR.cells(rows, { from: '2026-08-28', to: '2026-09-10', grain: 'day' });
    o.day = {}; Object.keys(D.bucketTot).forEach((k) => { o.day[k] = pick(D.bucketTot[k]); });
    const W = TR.cells(rows, { from: '2026-08-28', to: '2026-09-10', grain: 'week' });
    o.week = {}; Object.keys(W.bucketTot).forEach((k) => { o.week[k] = pick(W.bucketTot[k]); });
    const M = TR.cells(rows, { from: '2026-08-28', to: '2026-09-10', grain: 'month' });
    o.month = {}; Object.keys(M.bucketTot).forEach((k) => { o.month[k] = pick(M.bucketTot[k]); }); o.total = pick(M.total);
    const Db = TR.cells(rows, { from: '2026-09-04', to: '2026-09-04', grain: 'day', g1: 'bp' });
    o.dayBp = {}; Db.groups.forEach((g) => { o.dayBp[g.key] = pick(Db.cells[g.key + '|2026-09-04']); });
    const Mb = TR.cells(rows, { from: '2026-09-01', to: '2026-09-30', grain: 'month', g1: 'bp' });
    o.monBp = {}; Mb.groups.forEach((g) => { o.monBp[g.key] = pick(Mb.cells[g.key + '|2026-09']); }); o.monBpOrder = Mb.groups.map((g) => g.key);
    const Sx = TR.cells(rows, { from: '2026-09-01', to: '2026-09-30', grain: 'month', g1: 'sku', g2: 'bp' });
    o.skuBp = {}; Sx.groups.forEach((g) => { o.skuBp[g.key] = pick(Sx.cells[g.key + '|2026-09']); }); o.skuBpLabels = Sx.groups.map((g) => g.label);
    const Sk = TR.cells(rows, { from: '2026-09-01', to: '2026-09-30', grain: 'month', g1: 'sku' });
    o.sku = {}; Sk.groups.forEach((g) => { o.sku[g.key] = pick(Sk.groups.filter((x) => x.key === g.key)[0].tot); });
    const Sd = TR.cells(rows, { from: '2026-09-05', to: '2026-09-05', grain: 'day', g1: 'sku', g2: 'bp' });
    o.zeroCell = pick(Sd.cells['B-2\u0001C1|2026-09-05']);
    const Xs = TR.cells(rows, { from: '2026-09-01', to: '2026-09-30', grain: 'month', g1: 'xs' });
    o.xs = {}; Xs.groups.forEach((g) => { o.xs[g.key] = pick(g.tot); });
    o.unknown = [TR.dimVal({ p: '' }, 'p'), TR.dimVal({}, 'xs'), TR.dimVal({ rg: null }, 'rg'), TR.dimVal({ sku: '', desc: '' }, 'sku'), TR.dimVal({ p: '(blank)' }, 'p')];
    o.avail = [TR.avail('fcacc', ['bp']).ok, TR.avail('fulfil', ['bp']).ok, TR.avail('cdp', ['sku', 'bp']).ok, TR.avail('cdp', ['sku']).ok, TR.avail('bias', ['bp']).ok];
    TR.grain('all'); o.allGrain = pick(TR.cells(rows, { from: '2026-09-06', to: '2026-09-06', grain: 'day' }).total); TR.grain('p_s');
    o.pure = JSON.stringify(rows) === before && TR.rows() === keepRows;
    /* Meridian cells: eligible rows only, credits netted, month-only rows only in a whole month at the month grain */
    const mt = [{ ok: true, d: '2026-09-01', ym: '2026-09', kg: 100, p: 'Celtra' }, { ok: true, d: '2026-09-05', ym: '2026-09', kg: 50, p: 'Varnia' },
      { ok: true, d: '2026-09-05', ym: '2026-09', kg: -20, p: 'Celtra' }, { ok: false, why: 'takween', d: '2026-09-02', ym: '2026-09', kg: 999, p: 'Orvex' },
      { ok: true, d: '', ym: '2026-08', kg: 70, p: 'Celtra' }, { ok: true, d: '2026-10-01', ym: '2026-10', kg: 5, p: 'Celtra' }];
    const m1 = TR.meridianCells(mt, { from: '2026-08-01', to: '2026-09-30', grain: 'month' }, 'p');
    const m2 = TR.meridianCells(mt, { from: '2026-09-01', to: '2026-09-30', grain: 'week' }, '');
    const m3 = TR.meridianCells(mt, { from: '2026-08-15', to: '2026-09-30', grain: 'month' }, '');
    const m4 = TR.meridianCells(mt, { from: '2026-09-01', to: '2026-09-30', grain: 'month' }, 'sku'), m5 = TR.meridianCells(mt, { from: '2026-09-01', to: '2026-09-30', grain: 'month' }, 'xs');
    o.mt4 = { un: !!m4.unavailable, n: Object.keys(m4.cells).length }; o.mt5 = m5.cells;
    /* budget: 300 KG for September, Retail; 60 for HoReCa; prorated by the days of each bucket inside 1–10 Sep */
    const bu = [{ mo: '2026-09', d: '2026-09-01', bq: 300, bv: 0, ach: 'Retail' }, { mo: '2026-09', d: '2026-09-01', bq: 60, bv: 0, ach: 'HoReCa' }];
    const bw = TR.budgetCells(bu, { from: '2026-09-01', to: '2026-09-10', grain: 'week' }, 'ch', 'ho'), bm = TR.budgetCells(bu, { from: '2026-09-01', to: '2026-09-30', grain: 'month' }, '', 'ho');
    const bs = TR.budgetCells(bu, { from: '2026-09-01', to: '2026-09-30', grain: 'month' }, 'sku', 'ho');
    o.bud = { cells: bw.cells, tot: bw.bucketTot, pro: bw.prorated, month: bm.bucketTot, mpro: bm.prorated, skuUn: !!bs.unavailable };
    /* one group per SKU code even when a row carries another description */
    const rows2 = rows.concat([R('f', '2026-09-05', 'Alpha', 'S1', 'C1', { f: 1 }, { sku: 'A-1', desc: 'Alpha one kilo' })]);
    o.skuOne = TR.cells(rows2, { from: '2026-09-01', to: '2026-09-30', grain: 'month', g1: 'sku' }).groups.map((g) => g.key);
    o.mt = { m1: { cells: m1.cells, tot: m1.bucketTot, mo: m1.monthOnlyOut, modeled: !!m1.modeled }, m2: { tot: m2.bucketTot, mo: m2.monthOnlyOut, modeled: m2.modeled }, m3: { tot: m3.bucketTot, mo: m3.monthOnlyOut } };
    /* sales cells: the sales measure (sagg) in each unit, by customer */
    const sa = [{ d: '2026-09-04', q: 10, qh: 12, cu: 'C1', ach: 'Retail', p: 'Alpha' }, { d: '2026-09-05', q: 5, qh: 6, cu: 'C2', ach: 'HoReCa', p: 'Alpha' },
      { d: '2026-09-06', q: -2, qh: -2.4, cu: 'C1', ach: 'Retail', p: 'Beta' }, { d: '2026-09-12', q: 99, qh: 99, cu: 'C1', ach: 'Retail', p: 'Alpha' }];
    const s1 = TR.salesCells(sa, { from: '2026-09-01', to: '2026-09-10', grain: 'week' }, 'bp', 'product'), s2 = TR.salesCells(sa, { from: '2026-09-01', to: '2026-09-10', grain: 'week' }, '', 'ho');
    o.sales = { cells: s1.cells, tot: s1.bucketTot, ho: s2.bucketTot };
  } finally { TR.setRows(keepRows); TR.grain(keepGrain); }
  return o;
}
function checkA(o, tz) {
  const t = (s) => s + ' [' + tz + ']';
  ok(t('Saturday–Friday weeks: Fri→previous Sat, Sat→itself, across a year end and 29 Feb'), JSON.stringify(o.ws) === JSON.stringify(['2026-08-29', '2026-09-05', '2026-09-05', '2026-09-05', '2026-12-26', '2024-02-24', '2024-02-24', '2024-03-02']), o.ws.join(' '));
  ok(t('Weeks 28 Aug–10 Sep: 1-of-7 partial, full, 6-of-7 partial, labelled by Saturday'), JSON.stringify(o.bWeek) === JSON.stringify([
    ['2026-08-22', '2026-08-28', '2026-08-28', 1, 7, true, 'Sat 22 Aug – Fri 28 Aug 2026'], ['2026-08-29', '2026-08-29', '2026-09-04', 7, 7, false, 'Sat 29 Aug – Fri 4 Sep 2026'],
    ['2026-09-05', '2026-09-05', '2026-09-10', 6, 7, true, 'Sat 5 Sep – Fri 11 Sep 2026']]), JSON.stringify(o.bWeek.map((b) => b[0] + ' ' + b[3] + '/' + b[4])));
  ok(t('Months 28 Aug–10 Sep: Aug 4 of 31, Sep 10 of 30, both partial'), JSON.stringify(o.bMonth) === JSON.stringify([['2026-08', '2026-08-28', '2026-08-31', 4, 31, true, 'August 2026'], ['2026-09', '2026-09-01', '2026-09-10', 10, 30, true, 'September 2026']]));
  ok(t('14 day buckets; reversed range → none'), o.bDayN === 14 && o.bEmpty === 0, o.bDayN + ' / ' + o.bEmpty);
  ok(t('Weeks over the year end: 19 Dec (2 of 7), 26 Dec–1 Jan (full), 2 Jan (2 of 7)'), JSON.stringify(o.bYear.map((b) => [b[0], b[3], b[5]])) === JSON.stringify([['2026-12-19', 2, true], ['2026-12-26', 7, false], ['2027-01-02', 2, true]]));
  ok(t('Malformed or empty dates → no buckets, no error'), JSON.stringify(o.bBad) === JSON.stringify([0, 0, 0, 0]), JSON.stringify(o.bBad));
  ok(t('A week across the year end names both years'), o.bYear[1][6] === 'Sat 26 Dec 2026 – Fri 1 Jan 2027', o.bYear[1][6]);
  ok(t('February: 29 days in 2024, 28 in 2026, whole month not partial'), o.bFeb24[0][4] === 29 && !o.bFeb24[0][5] && o.bFeb26[0][4] === 28 && !o.bFeb26[0][5]);
  /* day 4 Sep: Alpha|S1 Daily FC 150 = Dispatch 150 (C1 short 20, C2 over 20 net out within product × size); CDP 120, MFC 200 */
  meas(t('Day 4 Sep (hand): deviations net within product × size'), o.day['2026-09-04'], { f: 150, a: 150, cdp: 120, m: 200, short: 0, over: 0, dev: 0, devfc: 30, attain: 1, fulfil: 1, fcacc: 0.75, cov: 1.25, udp: 200 / 120, bias: 0.25 });
  /* day 5 Sep: Alpha f100 a100; Beta f40 a0 → short 40; CDP 90 + 50; DEV_FC |100−90| + |40−50| = 20 */
  meas(t('Day 5 Sep (hand)'), o.day['2026-09-05'], { f: 140, a: 100, cdp: 140, short: 40, over: 0, dev: 40, devfc: 20, attain: 100 / 140, fulfil: 100 / 140, fcacc: 120 / 140, bias: 0, udp: 0 });
  /* day 6 Sep: Daily FC 0 (a valid zero) → attainment and fulfilment have a zero denominator → null; credit −10 is a shortfall */
  meas(t('Day 6 Sep (hand): zero Daily FC → rates null, credit −10 counted'), o.day['2026-09-06'], { f: 0, a: 20, cdp: 0, short: 10, over: 30, dev: 40, attain: null, fulfil: null, fcacc: null, cov: null });
  ok(t('Day 7 Sep and 28 Aug–3 Sep: no rows → no data (null), not 0'), o.day['2026-09-07'] === null && o.day['2026-08-28'] === null && o.day['2026-09-03'] === null);
  ok(t('Week 22–28 Aug (partial, no rows) → no data'), o.week['2026-08-22'] === null);
  meas(t('Week 29 Aug–4 Sep = day 4 Sep'), o.week['2026-08-29'], { f: 150, a: 150, cdp: 120, m: 200, short: 0, over: 0, fcacc: 0.75 });
  /* week 5–11 Sep (partial): Alpha f100 a90 → short 10; Beta f40 a30 → short 10 */
  meas(t('Week 5–11 Sep (hand): recomputed, not the days summed'), o.week['2026-09-05'], { f: 140, a: 120, cdp: 140, short: 20, over: 0, dev: 20, devfc: 20, attain: 120 / 140, fulfil: 120 / 140, fcacc: 120 / 140, bias: 0 });
  /* month: Alpha f250 a240 cdp210; Beta f40 a30 cdp50 */
  meas(t('September (hand)'), o.month['2026-09'], { f: 290, a: 270, cdp: 260, m: 200, short: 20, over: 0, dev: 20, devfc: 50, attain: 270 / 290, fulfil: 270 / 290, fcacc: 210 / 260, cov: 270 / 260, udp: 200 / 260, bias: 30 / 260 });
  ok(t('August (partial, no rows) → no data'), o.month['2026-08'] === null);
  const sum = (L, k) => L.reduce((s, m) => s + (m ? m[k] : 0), 0), days = Object.values(o.day), weeks = Object.values(o.week);
  ok(t('Volumes add up: days = weeks = month for Dispatch, Daily FC, CDP, Monthly FC'), ['a', 'f', 'cdp', 'm'].every((k) => near(sum(days, k), o.month['2026-09'][k]) && near(sum(weeks, k), o.month['2026-09'][k])), 'Dispatch ' + sum(days, 'a') + ' · Daily FC ' + sum(days, 'f'));
  ok(t('Shortfall and oversupply do not add up (days 50 / 30 against the month 20 / 0)'), sum(days, 'short') === 50 && sum(days, 'over') === 30 && o.month['2026-09'].short === 20 && o.month['2026-09'].over === 0);
  meas(t('Customer C1 on 4 Sep (hand)'), o.dayBp.C1, { f: 100, a: 80, short: 20, over: 0, attain: 0.8, fulfil: 0.8, fcacc: null, cov: null });
  meas(t('Customer C2 on 4 Sep (hand)'), o.dayBp.C2, { f: 50, a: 70, short: 0, over: 20, attain: 1.4, fulfil: 0.6 });
  meas(t('Rows with no customer on 4 Sep: valid zeros (FC accuracy 0, coverage 0), attainment null'), o.dayBp['(blank)'], { f: 0, a: 0, cdp: 120, m: 200, attain: null, fcacc: 0, cov: 0 });
  meas(t('Customer C1, September (hand)'), o.monBp.C1, { f: 240, a: 180, short: 60, over: 0, attain: 0.75, fulfil: 0.75 });
  meas(t('Customer C2, September (hand): credit netted inside Alpha'), o.monBp.C2, { f: 50, a: 90, short: 0, over: 40, attain: 1.8, fulfil: 0.2 });
  ok(t('Customers sorted by Daily FC'), JSON.stringify(o.monBpOrder) === JSON.stringify(['C1', 'C2', '(blank)']), o.monBpOrder.join(', '));
  const sb = Object.values(o.skuBp);
  ok(t('SKU × customer: the four cells and the no-customer cell add up to the month volumes'), sb.length === 5 && ['a', 'f', 'cdp', 'm'].every((k) => near(sum(sb, k), o.month['2026-09'][k])), sb.length + ' cells');
  meas(t('SKU A-1 × C1 (hand)'), o.skuBp['A-1\u0001C1'], { f: 200, a: 180, short: 20 });
  meas(t('SKU B-2 × C2 (hand): dispatch with no forecast'), o.skuBp['B-2\u0001C2'], { f: 0, a: 30, over: 30, attain: null });
  ok(t('SKU A-1 children (C1, C2) add up to the parent'), near(o.skuBp['A-1\u0001C1'].f + o.skuBp['A-1\u0001C2'].f, o.sku['A-1'].f) && near(o.skuBp['A-1\u0001C1'].a + o.skuBp['A-1\u0001C2'].a, o.sku['A-1'].a), 'f ' + o.sku['A-1'].f + ' a ' + o.sku['A-1'].a);
  ok(t('SKU labels carry the description; a SKU without one stays the code'), o.skuBpLabels.some((l) => l[0] === 'A-1 · Alpha 1kg' && l[1] === 'C1') && o.skuBpLabels.some((l) => l[0] === 'B-2'));
  meas(t('A valid zero stays 0: B-2 × C1 on 5 Sep, Dispatch 0 of Daily FC 40'), o.zeroCell, { f: 40, a: 0, attain: 0, fulfil: 0, short: 40 });
  meas(t('Item source TAKWEEN (hand)'), o.xs.TAKWEEN, { f: 250, a: 240 });
  meas(t('Item source not set → "(not set)", still counted'), o.xs['(not set)'], { f: 40, a: 30, cdp: 260, m: 200 });
  ok(t('Unknown values: "(blank)", "(not set)"; an existing label is kept'), JSON.stringify(o.unknown) === JSON.stringify(['(blank)', '(not set)', '(blank)', '(blank)', '(blank)']), o.unknown.join(' · '));
  ok(t('Support matrix: CDP-based measures not available by customer; fulfilment is'), JSON.stringify(o.avail) === JSON.stringify([false, true, false, true, false]), o.avail.join(' '));
  meas(t('Deviation grain follows the setting: "all" nets 6 Sep to oversupply 20'), o.allGrain, { short: 0, over: 20, dev: 20 });
  ok(t('Pure: the input rows and the page state are unchanged'), o.pure === true);
  /* Meridian: Sep Celtra 100 − 20 = 80, Varnia 50; Aug month-only Celtra 70 (whole month in range); Orvex (not eligible) and 1 Oct out */
  ok(t('Meridian by species and month (hand): credits netted, ineligible and out-of-range rows left out'), sameObj(o.mt.m1.cells, { 'Celtra|2026-08': 70, 'Celtra|2026-09': 80, 'Varnia|2026-09': 50 }) && o.mt.m1.tot['2026-09'] === 130 && o.mt.m1.mo === 0 && o.mt.m1.modeled, JSON.stringify(o.mt.m1.cells));
  ok(t('Meridian by week: 29 Aug week 100, 5 Sep week 30; the month-only row is left out and counted; no modeled line'), o.mt.m2.tot['2026-08-29'] === 100 && o.mt.m2.tot['2026-09-05'] === 30 && o.mt.m2.mo === 1 && o.mt.m2.modeled === null);
  ok(t('Meridian month-only row in a partial month: left out, counted, the month shows no data'), o.mt.m3.tot['2026-08'] === null && o.mt.m3.tot['2026-09'] === 130 && o.mt.m3.mo === 1);
  ok(t('Meridian by SKU → not available (Meridian rows carry no SKU)'), o.mt4.un && o.mt4.n === 0);
  ok(t('Meridian by item source → all Trade/Imports'), sameObj(o.mt5, { 'Trade/Imports|2026-09': 130 }), JSON.stringify(o.mt5));
  ok(t('Budget by major channel and week (hand): Retail 300 × 4/30 = 40 and × 6/30 = 60; HoReCa 8 and 12; prorated'), near(o.bud.cells['Retail|2026-08-29'], 40) && near(o.bud.cells['Retail|2026-09-05'], 60) && near(o.bud.cells['HoReCa|2026-08-29'], 8) && near(o.bud.cells['HoReCa|2026-09-05'], 12) && near(o.bud.tot['2026-08-29'], 48) && near(o.bud.tot['2026-09-05'], 72) && o.bud.pro === true, JSON.stringify(o.bud.tot));
  ok(t('Budget for the whole of September = 360, not prorated; by SKU → not available'), near(o.bud.month['2026-09'], 360) && o.bud.mpro === false && o.bud.skuUn);
  ok(t('One group per SKU code when a row carries another description'), JSON.stringify(o.skuOne) === JSON.stringify(['A-1', 'B-2', '(none)']), o.skuOne.join(' · '));
  ok(t('Sales by customer and week (hand): C1 10, C2 5, C1 −2 (a credit); 12 Sep out of range'), sameObj(o.sales.cells, { 'C1|2026-08-29': 10, 'C2|2026-09-05': 5, 'C1|2026-09-05': -2 }) && o.sales.tot['2026-08-29'] === 10 && o.sales.tot['2026-09-05'] === 3, JSON.stringify(o.sales.cells));
  ok(t('Sales in HO-equivalent: 12 and 3.6'), near(o.sales.ho['2026-08-29'], 12) && near(o.sales.ho['2026-09-05'], 3.6), JSON.stringify(o.sales.ho));
}

/* ---------------- Part B: the full synthetic set ---------------- */
function partB() {
  const TR = window.__TR, T = window.__T, S = T.S, rows = S.rows, keepF = JSON.stringify(S.f), keepN = rows.length;
  const ds = rows.map((r) => r.d).filter(Boolean).sort(), from = ds[0], to = ds[ds.length - 1], o = { from: from, to: to, rows: rows.length };
  const K = ['a', 'f', 'cdp', 'm', 'short', 'over', 'attain', 'fulfil', 'fcacc', 'cov', 'udp', 'bias'];
  const same = (x, y) => K.every((k) => (x[k] === null && y[k] === null) || x[k] === y[k] || Math.abs(x[k] - y[k]) <= 1e-9 * Math.max(1, Math.abs(y[k])));
  const asM = (m) => ({ a: m.a, f: m.f, cdp: m.cdp, m: m.m, short: m.V.SHORT, over: m.V.OVER, attain: m.attain, fulfil: m.fulfil, fcacc: m.fcacc, cov: m.cov, udp: m.udp, bias: m.bias });
  /* reconciliation to the dashboard totals (slice with no slicers = what the pages show) */
  const all = TR.cells(rows, { from: from, to: to, grain: 'month' }), dash = asM(T.agg(T.filterRows({ from: from, to: to })));
  o.recon = { same: same(all.total, dash), got: { a: all.total.a, f: all.total.f, short: all.total.short, over: all.total.over, fulfil: all.total.fulfil }, dash: { a: dash.a, f: dash.f, short: dash.short, over: dash.over, fulfil: dash.fulfil } };
  /* every cell against the dashboard's own path for the same filters (filterRows on that value and the bucket's dates) */
  o.cellCmp = {}; let bad = [];
  [['p', 'week'], ['ch', 'week'], ['bp', 'month'], ['s', 'day'], ['rg', 'month'], ['c', 'day']].forEach((x) => {
    const C = TR.cells(rows, { from: from, to: to, grain: x[1], g1: x[0] }); let n = 0;
    C.groups.forEach((g) => C.buckets.forEach((b) => { const cell = C.cells[g.key + '|' + b.key], raw = g.vals[0], f = { from: b.from, to: b.to }; f[x[0]] = [raw];
      const L = T.filterRows(f); n++; if (!cell) { if (L.length) bad.push(x[0] + ' ' + raw + ' ' + b.key + ' missing'); return; } if (!same(cell, asM(T.agg(L)))) bad.push(x[0] + ' ' + raw + ' ' + b.key); }));
    o.cellCmp[x[0] + '×' + x[1]] = n; });
  o.cellBad = bad.slice(0, 5); o.cellBadN = bad.length;
  /* volumes add up: day buckets to the total; product × customer cells to the product totals */
  const D = TR.cells(rows, { from: from, to: to, grain: 'day' }), sumB = (C, k) => C.buckets.reduce((s, b) => s + (C.bucketTot[b.key] ? C.bucketTot[b.key][k] : 0), 0);
  o.dayVol = ['a', 'f', 'cdp', 'm'].map((k) => [k, sumB(D, k), all.total[k]]);
  o.dayDev = { short: [sumB(D, 'short'), all.total.short], over: [sumB(D, 'over'), all.total.over] };
  const P = TR.cells(rows, { from: from, to: to, grain: 'month', g1: 'p' }), PB = TR.cells(rows, { from: from, to: to, grain: 'month', g1: 'p', g2: 'bp' });
  const kidsSum = {}; PB.groups.forEach((g) => { const p = g.label[0]; kidsSum[p] = kidsSum[p] || { a: 0, f: 0, short: 0 }; kidsSum[p].a += g.tot.a; kidsSum[p].f += g.tot.f; kidsSum[p].short += g.tot.short; });
  o.kids = P.groups.map((g) => [g.label[0], g.tot.a, kidsSum[g.label[0]].a, g.tot.f, kidsSum[g.label[0]].f, g.tot.short, kidsSum[g.label[0]].short]);
  const SB = TR.cells(rows, { from: from, to: to, grain: 'month', g1: 'sku', g2: 'bp' });
  o.skuBp = { cells: Object.keys(SB.cells).length, a: SB.groups.reduce((s, g) => s + g.tot.a, 0), f: SB.groups.reduce((s, g) => s + g.tot.f, 0), totA: all.total.a, totF: all.total.f };
  /* a role-limited copy: only its product's rows reach the engine */
  const prods = P.groups.map((g) => g.label[0]), p0 = prods[0], lim = TR.scopedRows({ p: [p0] });
  const L = TR.cells(lim, { from: from, to: to, grain: 'month', g1: 'p' }), F = TR.cells(rows.filter((r) => r.p === p0), { from: from, to: to, grain: 'month', g1: 'p' });
  o.scope = { p: p0, groups: L.groups.map((g) => g.key), rows: lim.length, full: rows.filter((r) => r.p === p0).length, same: same(L.total, F.total) };
  /* sales cells against the sales measure on the same rows */
  const sales = S.sales, sd = sales.map((r) => r.d).sort();
  if (sales.length) { const SC = TR.salesCells(sales, { from: sd[0], to: sd[sd.length - 1], grain: 'month' }, 'bp', 'product');
    o.sales = { n: sales.length, buckets: SC.buckets.length, sumB: SC.buckets.reduce((s, b) => s + (SC.bucketTot[b.key] || 0), 0), sumC: Object.values(SC.cells).reduce((s, v) => s + v, 0) };
    o.sales.direct = sales.reduce((s, r) => s + (r.q != null ? r.q : 0), 0); }
  /* timing: regroup on the full set and on five copies of it (the contract's budget: under 500 ms) */
  const time = (R, opt) => { const t0 = performance.now(); TR.cells(R, opt); return Math.round(performance.now() - t0); };
  const big = [].concat(rows, rows, rows, rows, rows), cases = [['day × product', { grain: 'day', g1: 'p' }], ['week × SKU × customer', { grain: 'week', g1: 'sku', g2: 'bp' }], ['month × customer', { grain: 'month', g1: 'bp' }]];
  o.ms = cases.map((c) => { const opt = Object.assign({ from: from, to: to }, c[1]); time(rows, opt); return [c[0], time(rows, opt), time(big, opt)]; });
  /* the speed module (03_fast.js) against the original code, bit for bit: every deviation level, six row sets (two below
     the size where results are remembered), six groupings, each asked twice so the remembered answer is compared too */
  const FX = window.__FAST, J = (x) => JSON.stringify(x), diffs = [], g0 = FX.grain(); let nCmp = 0;
  const sets = [rows, rows.filter((r) => r.p === p0), rows.filter((r) => r.k === 'a'), rows.filter((r, i) => i % 3 === 0), rows.slice(0, 2500), rows.slice(0, 1999)];
  ['p_s', 'p_s_ch', 'p_s_c', 'p', 'all'].forEach((g) => { FX.grain(g); sets.forEach((R, si) => { const b = J(FX.aggRef(R)); nCmp++; if (J(FX.agg(R)) !== b || J(FX.agg(R)) !== b) diffs.push('agg ' + g + ' set ' + si);
    [['p'], ['ch'], ['p', 's'], ['bp'], ['d'], ['sku', 'bp']].forEach((dims) => { const sh = (L) => J(L.map((x) => [dims.map((d) => x[d]), x.rows.length, x.m])), y = sh(FX.groupByRef(R, dims)); nCmp++; if (sh(FX.groupBy(R, dims)) !== y || sh(FX.groupBy(R, dims)) !== y) diffs.push('groupBy ' + g + ' set ' + si + ' ' + dims.join('+')); }); }); });
  FX.grain(g0);
  const wk = (L) => J(L.map((x) => [x.wk, x.rows.length, x.m])), same2 = (A, B) => A.length === B.length && A.every((r, i) => r === B[i]);
  const dts = [...new Set(rows.map((r) => r.d))].concat(['2024-12-30', '2026-01-01', '2027-01-03', '2021-01-03']), before = FX.agg(rows).f, r0 = rows.find((r) => r.k === 'f'), f0 = r0.f;
  r0.f = f0 + 1000; window.__T2.rebuildIndex(); const after = FX.agg(rows).f; r0.f = f0; window.__T2.rebuildIndex(); const back = FX.agg(rows).f;
  o.fast = { diffs: diffs.slice(0, 5), nd: diffs.length, n: nCmp, week: wk(FX.weekGroups(rows)) === wk(FX.weekRef(rows)), weeks: FX.weekGroups(rows).length,
    rowsP: prods.concat(['(none)']).every((pp) => same2(FX.rowsOfP(rows, pp), rows.filter((r) => r.p === pp)) && same2(FX.rowsOfP(sets[5], pp), sets[5].filter((r) => r.p === pp))),
    iso: dts.every((d) => { const x = FX.isoWeek(d); return x[0] === x[1] && FX.isoWeek(d)[0] === x[1]; }), nDates: dts.length,
    dimv: ['p', 'ch', 'bp', 'sku', 'dp', 'rg'].every((d) => { const seen = Object.create(null), u = []; rows.forEach((r) => { const v = r[d]; if (!seen[v]) { seen[v] = 1; u.push(v); } }); return J(FX.dimVals(d)) === J(u); }),
    stale: [before, after, back], frozen: Object.isFrozen(FX.groupBy(rows, ['p'])[0].rows) };
  /* the node-detail index (94_fdnode.js) against its original loop, on three selections */
  const T2 = window.__T2, fdn = [];
  [{ from: from, to: to }, { from: from, to: to, p: [p0] }, { from: from.slice(0, 8) + '05', to: from.slice(0, 8) + '18', p: [] }].forEach((f) => { T2.applyFilters(f); const D = T2.fdCalc(T.slice()); fdn.push([J(T2.fdnIndex(D)) === J(FX.fdnRef(D)), Object.keys(T2.fdnIndex(D).R).length, T2.fdnIndex(D).tot.n]); });
  T2.applyFilters(JSON.parse(keepF)); o.fdn = fdn;
  /* one text object per value: the values are unchanged, including the awkward ones */
  const awk = ['', '__proto__', 'constructor', '123', '-1', '1.50', ' Orvex ', 'روبيان', 'a\u0001b', 'x'.repeat(300)], copy = rows.slice(0, 3000).map((r) => Object.assign({}, r, { desc: r.desc + '' })), snap = J(copy);
  awk.forEach((x, i) => { copy[i].desc = x; copy[i].sku = x; }); const snap2 = J(copy); FX.intern(copy);
  o.str = { same: J(copy) === snap2 && snap !== snap2, awk: awk.every((x) => FX.str(x) === x && typeof FX.str(x) === 'string'), keeps: [null, undefined, 5, true].every((x) => { const r = { p: x }; FX.intern([r]); return r.p === x; }) };
  /* the Report checks' coverage (98_w1rdfast.js) against the original, on the full set and on rows made to trip every check */
  const base = rows.slice(0, 2600).map((r) => Object.assign({}, r)), odd = (x) => Object.assign({}, base[0], x);
  const trip = base.concat([odd({}), odd({}), odd({ d: '2026-02-30' }), odd({ d: '2026-9-1' }), odd({ d: null }), odd({ f: NaN }), odd({ a: Infinity }), odd({ m: '5' }), odd({ cdp: undefined }), odd({ k: 'a', a: -5, dp: '' }), odd({ k: 'a', dp: '(blank)' }), odd({ k: 'f', f: -1 }),
    odd({ p: 'Orvex', xs: '' }), odd({ p: 'Orvex', xs: 'TAKWEEN' }), odd({ v: 1 }), odd({ v: '1' }), odd({ w: null }), odd({ w: undefined }), odd({ w: NaN }), odd({ t: 0 }), odd({ t: -0 }), odd({ desc: 'a\u0001b' }), odd({ desc: '"a\\u0001b"' }), odd({ desc: 'null' }), odd({ desc: null }), odd({ sku: true }), odd({ sku: 'true' }), odd({ k: 'zz' })]);
  const cv = (C) => J([C.dates, C.invalid, C.missingDepot.length, C.missingSource.length, C.negative, C.duplicates, C.lastF, C.lastA, C.comparableTo, C.forecastOnly, C.dispatchOnly]), small = trip.slice(0, 1500).concat(trip.slice(-28));
  o.rd = { full: cv(FX.rdCov(rows)) === cv(FX.rdCovRef(rows)), again: FX.rdCov(rows) === FX.rdCov(rows), trip: cv(FX.rdCov(trip)) === cv(FX.rdCovRef(trip)), small: cv(FX.rdCov(small)) === cv(FX.rdCovRef(small)), dup: FX.rdCovRef(trip).duplicates, inv: FX.rdCovRef(trip).invalid,
    iso: ['2026-09-01', '2026-02-30', '2024-02-29', '2026-13-01', '2026-9-1', '', null, undefined, 20260901].every((x) => { const y = FX.rdISO(x); return y[0] === y[1]; }) };
  o.pure = JSON.stringify(S.f) === keepF && S.rows.length === keepN && S.rows === rows;
  return o;
}

(async () => {
  if (!fs.existsSync(APP)) { console.error('No build at ' + APP + ' — run node build.mjs'); process.exit(2); }
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const open = async (tz) => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: tz }), p = await ctx.newPage(), errs = [];
    p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
    await p.goto('file://' + APP); await p.waitForFunction(() => window.__TR && window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); return { ctx, p, errs }; };
  console.log('Trend engine fixtures · ' + path.basename(APP));
  console.log('Part A — hand-made fixture (13 rows), in three browser time zones');
  const outs = {};
  for (const tz of ['UTC', 'Pacific/Honolulu', 'Pacific/Kiritimati']) { const { ctx, p, errs } = await open(tz); outs[tz] = await p.evaluate(partA); checkA(outs[tz], tz === 'UTC' ? 'UTC' : tz === 'Pacific/Honolulu' ? 'UTC−10' : 'UTC+14');
    ok('No console errors [' + (tz === 'UTC' ? 'UTC' : tz === 'Pacific/Honolulu' ? 'UTC−10' : 'UTC+14') + ']', !errs.length, errs.slice(0, 2).join(' | ')); await ctx.close(); }
  ok('UTC−10 and UTC+14 give exactly the UTC results', JSON.stringify(outs.UTC) === JSON.stringify(outs['Pacific/Honolulu']) && JSON.stringify(outs.UTC) === JSON.stringify(outs['Pacific/Kiritimati']));
  console.log(lines.splice(0).join('\n'));
  console.log('Part B — full synthetic set (tools/make-test-data.cjs, fixed seed)');
  const TD = fs.mkdtempSync(path.join(os.tmpdir(), 'of-trend-')); make(TD, 15000);
  const { ctx, p, errs } = await open('UTC');
  const load = async (f) => { await p.evaluate(() => document.querySelector('#tabs [data-page="data"]').click()); await sleep(800); await p.setInputFiles('#fileIn', [f]);
    for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1200); };
  await load(path.join(TD, 'compiled-data-synthetic.xlsx')); await load(path.join(TD, 'item-master-source-synthetic.csv'));
  const o = await p.evaluate(partB);
  ok('Loaded the synthetic workbook', o.rows > 20000, o.rows + ' rows, ' + o.from + ' to ' + o.to);
  ok('Reconciles to the dashboard totals (whole range, every measure)', o.recon.same, 'Dispatch ' + Math.round(o.recon.got.a) + ' · Daily FC ' + Math.round(o.recon.got.f) + ' · shortfall ' + Math.round(o.recon.got.short) + ' · oversupply ' + Math.round(o.recon.got.over) + ' · fulfilment ' + (o.recon.got.fulfil * 100).toFixed(2) + ' %');
  const nCells = Object.values(o.cellCmp).reduce((s, n) => s + n, 0);
  ok('Every cell equals the dashboard for the same filters and dates (' + Object.keys(o.cellCmp).map((k) => k + ' ' + o.cellCmp[k]).join(', ') + ')', o.cellBadN === 0, o.cellBadN ? o.cellBadN + ' differ, e.g. ' + o.cellBad.join('; ') : nCells + ' cells, 12 measures each');
  ok('Volumes add up: the day buckets equal the total', o.dayVol.every((x) => Math.abs(x[1] - x[2]) <= 1e-6 * Math.max(1, x[2])), o.dayVol.map((x) => x[0] + ' ' + Math.round(x[1])).join(' · '));
  ok('Shortfall and oversupply summed over days are larger than the total (flagged "not additive")', o.dayDev.short[0] > o.dayDev.short[1] && o.dayDev.over[0] > o.dayDev.over[1], 'shortfall days ' + Math.round(o.dayDev.short[0]) + ' vs total ' + Math.round(o.dayDev.short[1]) + ' · oversupply days ' + Math.round(o.dayDev.over[0]) + ' vs total ' + Math.round(o.dayDev.over[1]));
  ok('Product × customer volumes add up to each product', o.kids.every((x) => Math.abs(x[1] - x[2]) <= 1e-6 * Math.max(1, x[1]) && Math.abs(x[3] - x[4]) <= 1e-6 * Math.max(1, x[3])), o.kids.length + ' products');
  ok('Product × customer shortfall does not add up to the product (summed ≥ product)', o.kids.every((x) => x[6] >= x[5] - 1e-6), o.kids.slice(0, 3).map((x) => x[0] + ' ' + Math.round(x[5]) + ' vs ' + Math.round(x[6])).join(' · '));
  ok('SKU × customer cells add up to the total volumes', Math.abs(o.skuBp.a - o.skuBp.totA) <= 1e-6 * o.skuBp.totA && Math.abs(o.skuBp.f - o.skuBp.totF) <= 1e-6 * o.skuBp.totF, o.skuBp.cells + ' cells');
  ok('A role-limited copy (one product) reaches the engine with only that product, and equals the full set filtered', JSON.stringify(o.scope.groups) === JSON.stringify([o.scope.p]) && o.scope.rows === o.scope.full && o.scope.same, o.scope.p + ': ' + o.scope.rows + ' rows');
  if (o.sales) ok('Sales cells add up to the sales quantity', Math.abs(o.sales.sumB - o.sales.direct) <= 1e-6 * Math.max(1, Math.abs(o.sales.direct)) && Math.abs(o.sales.sumC - o.sales.direct) <= 1e-6 * Math.max(1, Math.abs(o.sales.direct)), o.sales.n + ' sales rows, ' + o.sales.buckets + ' months');
  else ok('Sales cells: the synthetic workbook has no sales rows (checked on the fixture only)', true);
  ok('Regroup under 500 ms at 5× (' + o.ms.map((x) => x[0] + ' ' + x[1] + ' ms / 5× ' + x[2] + ' ms').join(' · ') + ')', o.ms.every((x) => x[2] < 500));
  ok('Speed module: agg and groupBy equal the original code bit for bit at every deviation level (fresh and remembered answers)', o.fast.nd === 0 && o.fast.n === 210, o.fast.n + ' comparisons' + (o.fast.nd ? ' · differ: ' + o.fast.diffs.join('; ') : ''));
  ok('Speed module: the Trend page’s weeks, the rows of a product, the ISO week of a date and the values of a dimension equal the original code', o.fast.week && o.fast.weeks >= 4 && o.fast.rowsP && o.fast.iso && o.fast.dimv, o.fast.weeks + ' weeks · ' + o.fast.nDates + ' dates');
  ok('Speed module: a remembered total is dropped when the data changes (+1,000 KG on one row shows at once, and goes when undone)', near(o.fast.stale[1] - o.fast.stale[0], 1000) && o.fast.stale[2] === o.fast.stale[0], o.fast.stale.map((x) => Math.round(x)).join(' → '));
  ok('Speed module: shared row lists are frozen in a test run, so a caller that changed one in place would fail', o.fast.frozen === true);
  ok('Node-detail index: the faster loop equals the original, bit for bit, on three selections (every sum, every key, in the same order)', o.fdn.length === 3 && o.fdn.every((x) => x[0] === true && x[1] > 3 && x[2] > 100), JSON.stringify(o.fdn));
  ok('One text object per value: every row reads exactly as before, awkward texts included (empty, "__proto__", number-like, spaces, Arabic), and non-text values are left alone', o.str.same && o.str.awk && o.str.keeps);
  ok('Report checks coverage: the faster pass equals the original on the full set and on rows made to trip every check (bad dates, non-finite and text numbers, negatives, no depot, no source, duplicates that differ only by type)', o.rd.full && o.rd.trip && o.rd.small && o.rd.again && o.rd.iso && o.rd.dup >= 3 && o.rd.inv >= 7, 'duplicates ' + o.rd.dup + ' · invalid ' + o.rd.inv);
  ok('Pure: the page filters and rows are unchanged', o.pure === true);
  ok('No console errors (full set)', !errs.length, errs.slice(0, 2).join(' | '));
  console.log(lines.splice(0).join('\n'));
  /* ---------------- Part C: the large-workbook reader and the large-load store ---------------- */
  console.log('Part C — reading a workbook in pieces (45_bigxlsx.js) and keeping a large load in parts (47_bigstore.js)');
  global.self = global; const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
  const vAoa = [['TAKWEEN — synthetic variety sheet'], [], ['Date', 'Data', 'Product', 'Volume', 'Description', 'Flag', 'Note'],
    [46266, 'Dispatch', 'Orvex', 1250.5, 'A & B <tag> "quoted" \'single\'', true, 'روبيان طازج'], [46266, 'Daily FC', 'Orvex', -12, 'x_y', false, null],
    [], [46267, 'CDP', 'Lumora', 1.5e-7, null, null, 'gap before'], [46268, 'Dispatch', 'Lumora', 0, '', null, null], [null, null, null, null, null, null, 'only the last column']];
  const vWs = XLSX.utils.aoa_to_sheet(vAoa); vWs.D9 = { t: 'e', v: 42 }; vWs.E10 = { t: 's', v: 'text from a formula', f: 'A1&""' }; vWs['!ref'] = 'A1:G10';
  const vWb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(vWb, XLSX.utils.aoa_to_sheet([['notes only'], ['no header here']]), 'Notes'); XLSX.utils.book_append_sheet(vWb, vWs, 'Compiled Data');
  const files = [['the synthetic workbook (27,168 rows, shared strings)', fs.readFileSync(path.join(TD, 'compiled-data-synthetic.xlsx'))], ['a variety workbook (two sheets, entities, Arabic, booleans, an error cell, a formula text, blank and sparse rows), shared strings', Buffer.from(XLSX.write(vWb, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }))],
    ['the same variety workbook with inline texts, stored without compression', Buffer.from(XLSX.write(vWb, { type: 'buffer', bookType: 'xlsx', compression: false, bookSST: false }))]];
  for (const [label, buf] of files) { const r = await p.evaluate(async (b64) => { const bin = atob(b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const O = { type: 'array', dense: true, cellDates: false, cellFormula: false, cellHTML: false, cellText: false }, wb = await window.__BX.read(u8); if (!wb) return { none: true }; const name = wb.SheetNames[0], A = wb.Sheets[name]._aoa;
      const B = XLSX.utils.sheet_to_json(XLSX.read(u8, O).Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }), trim = (L) => L.map((r) => { const x = r.slice(); while (x.length && x[x.length - 1] == null) x.pop(); return x; });
      const a = trim(A), b = trim(B); let bad = -1; for (let i = 0; i < Math.max(a.length, b.length); i++) if (JSON.stringify(a[i]) !== JSON.stringify(b[i])) { bad = i; break; }
      const T = window.__T; let pf = null; try { const u2 = u8.slice(); u2._big = wb; pf = JSON.stringify(T.parseFile('x.xlsx', u2).rows) === JSON.stringify(T.parseFile('x.xlsx', u8).rows); } catch (e) { pf = String(e && (e.message || e.code)); }
      return { name, rows: A.length, ref: B.length, bad, a: bad >= 0 ? JSON.stringify(a[bad]) : '', b: bad >= 0 ? JSON.stringify(b[bad]) : '', pf, sizes: window.__BX.zip(u8) }; }, buf.toString('base64'));
    ok('Reading in pieces equals SheetJS cell by cell, and parseFile gives the same rows from either: ' + label, !r.none && r.name === 'Compiled Data' && r.rows === r.ref && r.rows > 5 && r.bad === -1 && r.pf === true, r.none ? 'the reader returned nothing' : r.rows + ' rows' + (r.bad >= 0 ? ' · row ' + r.bad + ': ' + r.a + ' vs ' + r.b : '') + (r.pf !== true ? ' · parseFile: ' + r.pf : '')); }
  const st = await p.evaluate(async () => { const B = window.__BIG, keep = B.part(); B.part(300000); const o = {}; const long = 'A'.repeat(1000001), mid = 'é'.repeat(700000), gens = async () => Array.from(new Set((await B.keys('data')).map((k) => k.split('#')[1])));
    await B.put('data', { enc: 1, iv: 'x', ct: long }); let h = await B.raw('data'); o.head1 = h && h.__parts ? [h.__parts.f.map((x) => [x.p.join('.'), x.n, x.len]), h.ct.length, h.enc, h.iv] : null; const g1 = h.__parts.gen; let g = await B.get('data'); o.get1 = g.ct === long && g.__parts === undefined && g.enc === 1; o.keys1 = (await B.keys('data')).length;
    await B.put('data', { enc: 0, v: mid }); h = await B.raw('data'); o.head2 = h && h.__parts ? [h.__parts.f.map((x) => [x.p.join('.'), x.n, x.len]), h.v.length] : null; g = await B.get('data'); o.get2 = g.v === mid; o.gens2 = (await gens()).length === 1 && (await gens())[0] === h.__parts.gen && h.__parts.gen !== g1;
    await B.put('data', { enc: 0, v: '{}' }); h = await B.raw('data'); o.small = h && h.__parts === undefined && h.v === '{}'; o.keys3 = (await B.keys('data')).length;
    await B.put('data', { enc: 0, v: mid }); await B.del('data'); o.del = [await B.raw('data'), (await B.keys('data')).length];
    /* order: writes asked for one after the other, without waiting, land in that order */
    const a1 = B.put('data', { enc: 1, iv: 'a', ct: long }), a2 = B.put('data', { enc: 0, v: 'small-B' }); await Promise.all([a1, a2]); g = await B.get('data'); o.ordLS = g.v === 'small-B' && g.ct === undefined && (await B.keys('data')).length === 0;
    const b1 = B.put('data', { enc: 1, iv: 'a', ct: long }), b2 = B.put('data', { enc: 0, v: mid }), b3 = B.get('data'); await Promise.all([b1, b2]); o.ordLL = (await b3).v === mid && (await B.get('data')).v === mid && (await gens()).length === 1;
    const c1 = B.put('data', { enc: 1, iv: 'a', ct: long }), c2 = B.del('data'); await Promise.all([c1, c2]); o.ordDel = (await B.get('data')) === undefined && (await B.keys('data')).length === 0;
    /* the limited users' record: one sealed text per set of limits, each long one in parts */
    const sc = { '{"p":["Orvex"]}': { enc: 1, iv: 'i1', ct: long }, '{"p":["Varnia"]}': { enc: 1, iv: 'i2', ct: 'short' }, '{"ch":["Retail"]}': { enc: 1, iv: 'i3', ct: mid } };
    await B.put('scoped', sc); h = await B.raw('scoped'); o.scHead = h && h.__parts ? h.__parts.f.map((x) => [x.p.join('|'), x.n]) : null; o.scEmpty = h['{"p":["Orvex"]}'].ct === '' && h['{"p":["Varnia"]}'].ct === 'short'; g = await B.get('scoped'); o.scGet = JSON.stringify(g) === JSON.stringify(sc); await B.del('scoped'); o.scDel = (await B.keys('scoped')).length === 0 && (await B.raw('scoped')) === undefined;
    /* parts no head points to: a fresh generation is left alone (it may be a save in another tab), a stale one is removed */
    await B.put('data', { enc: 0, v: mid }); const cur = (await gens())[0], fresh = Date.now().toString(36) + '-other1', old = (1).toString(36) + '-oldgen';
    await B.rawPut('data#' + fresh + '#0.0', 'x'); await B.rawPut('data#' + old + '#0.0', 'y'); await B.put('data', { enc: 0, v: mid + '!' }); let G = await gens(); o.orph1 = G.length === 2 && G.indexOf(fresh) >= 0 && G.indexOf(old) < 0 && G.indexOf(cur) < 0;
    const st0 = B.stale(); B.stale(0); await B.put('data', { enc: 0, v: mid }); G = await gens(); o.orph2 = G.length === 1 && G.indexOf(fresh) < 0; B.stale(st0);
    /* a head whose parts are missing is refused with a clear message, never returned short */
    h = await B.raw('data'); await B.rawPut('data#' + h.__parts.gen + '#0.1', undefined); const ks = await B.keys('data'); o.gone = await B.get('data').then(() => 'returned', (e) => String(e && e.message));
    await B.del('data'); B.part(keep); o.keep = keep; o.staleMs = st0; return o; });
  ok('A long stored record is kept in parts and read back whole (ciphertext and plain text); the earlier parts are removed in the same step as the next save, and on delete; a short record is stored as before', JSON.stringify(st.head1) === JSON.stringify([[['ct', 4, 1000001]], 0, 1, 'x']) && st.get1 && st.keys1 === 4 && JSON.stringify(st.head2) === JSON.stringify([[['v', 3, 700000]], 0]) && st.get2 && st.gens2 && st.small && st.keys3 === 0 && st.del[0] === undefined && st.del[1] === 0 && st.keep === 16 * 1048576, JSON.stringify([st.head1, st.head2, st.small, st.del]));
  ok('Writes of one record land in the order they were asked for: a large save followed at once by a small one, by another large one, or by a removal (review finding 2)', st.ordLS && st.ordLL && st.ordDel, JSON.stringify([st.ordLS, st.ordLL, st.ordDel]));
  ok('The limited users\' record keeps each long sealed slice in parts and reads back identical', JSON.stringify(st.scHead) === JSON.stringify([['{"p":["Orvex"]}|ct', 4], ['{"ch":["Retail"]}|ct', 3]]) && st.scEmpty && st.scGet && st.scDel, JSON.stringify(st.scHead));
  ok('Parts that no head points to are removed once stale (one hour), and a fresh generation is left alone', st.orph1 && st.orph2 && st.staleMs === 3600000, JSON.stringify([st.orph1, st.orph2, st.staleMs]));
  ok('A record whose parts are missing is refused with a clear message', /incomplete/.test(st.gone), st.gone);
  ok('No console errors (Part C)', !errs.length, errs.slice(0, 2).join(' | '));
  console.log(lines.splice(0).join('\n'));
  await ctx.close(); await b.close(); fs.rmSync(TD, { recursive: true, force: true });
  console.log((fail ? 'FAILED ' : '') + pass + '/' + (pass + fail) + ' trend fixture checks passed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
