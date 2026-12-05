/* v3.0.8 · the masters win, and Plan vs Sales (synthetic data only).
 * Run:  node build.mjs && node tests/masters-v308.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Masters that disagree with the workbook on purpose (categories flipped, product groups renamed, customers moved to
 * another channel or given a depot) and an Actual Sales file built from the workbook's own dispatch. Every value and sum
 * is checked against what the generator wrote. The init script never touches localStorage (CLAUDE.md, v3.0.6). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-masters308-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-9);
const CH_MAP = { retail: 'Retail', bidhalls: 'Bidhalls', 'trade accounts': 'B2B', b2b: 'B2B', 'processor fs': 'Processor FS', 'venue dining fs': 'Dining FS', 'dining fs': 'Dining FS', ecommerce: 'Ecommerce', 'e-commerce': 'Ecommerce' };
const chan = (v) => CH_MAP[String(v).trim().toLowerCase()] || String(v).trim();

(async () => {
  console.log('v3.0.8 — the item and customer masters win; Plan vs Sales');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IMO = path.join(TMP, 'item-master-override-synthetic.csv'), CMO = path.join(TMP, 'customer-master-override-synthetic.csv'), SA = path.join(TMP, 'actual-sales-from-dispatch-synthetic.xlsx');
  const W = JSON.parse(fs.readFileSync(path.join(TMP, 'masters-override-synthetic.expect.json'), 'utf8')), WS = JSON.parse(fs.readFileSync(path.join(TMP, 'actual-sales-from-dispatch-synthetic.expect.json'), 'utf8'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  let p; const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); };
  await open();
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const rowsNow = () => p.evaluate(() => window.__T.S.rows.map((r) => [r.k, r.desc || '', r.bp || '', r.p, r.c, r.s, r.g, r.ch, r.rg, r.dp, r.a || 0]));
  const noteOn = (pg) => p.evaluate(() => (document.querySelector('#page .mw-note') || {}).textContent || '');

  console.log('\n1. Before any master');
  await load([XL]); const F = await rowsNow(), k0 = await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)));
  await go('overview');
  check('no master note, nothing replaced', (await noteOn()) === '' && (await p.evaluate(() => window.__MW.stats())) === null, F.length + ' workbook lines');

  console.log('\n2. The item master wins: category and product group from the master, the file\'s where the item is not in it');
  await load([IMO]); const R1 = await rowsNow(), st1 = await p.evaluate(() => window.__MW.stats());
  let bad = [], hit = 0, miss = 0, chC = 0, chG = 0;
  R1.forEach((r, i) => { const f = F[i], w = W.items[r[1]]; if (w) { hit++; const ec = w.c, eg = String(w.g).trim(); if (r[4] !== ec || r[6] !== eg || r[3] !== f[3] || r[5] !== f[5]) bad.push(r[1] + ': ' + r[4] + '/' + ec + ' · ' + r[6] + '/' + eg + ' · size ' + r[5] + '/' + f[5]); if (ec !== f[4]) chC++; if (eg !== f[6]) chG++; }
    else { miss++; if (r[4] !== f[4] || r[6] !== f[6] || r[3] !== f[3] || r[5] !== f[5]) bad.push('not in master changed: ' + r[1]); } });
  check('every line of an item in the master takes its category and product group; product and size agree; the rest keep the file\'s', bad.length === 0 && chC > 0 && chG > 0, hit + ' lines from the master (' + chC + ' category and ' + chG + ' group changes), ' + miss + ' kept' + (bad.length ? ' · ' + bad.slice(0, 2).join(' | ') : ''));
  check('the counts behind the page note agree', st1 && st1.rows.item === hit && st1.rows.itemMiss === miss && st1.rows.chg.c === chC && st1.rows.chg.g === chG, st1 ? JSON.stringify(st1.rows.chg) : 'no stats');
  check('the overall KPIs do not move (only the attributes change)', (await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)))) === k0);
  const frozen = await p.evaluate(() => window.__T.agg(window.__T.S.rows.filter((r) => r.c === 'Frozen')).a), wantFrozen = R1.reduce((s, r, i) => s + (r[4] === 'Frozen' ? r[10] : 0), 0);
  check('a category total reads the master\'s category (Frozen dispatch)', near(frozen, wantFrozen) && !near(frozen, F.reduce((s, r) => s + (r[4] === 'Frozen' ? r[10] : 0), 0)), Math.round(frozen) + ' KG');

  console.log('\n3. The customer master wins: channel and depot of the Daily FC and Dispatch lines');
  await load([CMO]); const R2 = await rowsNow(); bad = []; let chCh = 0, chDp = 0, plan = 0;
  R2.forEach((r, i) => { const f = F[i], w = W.customers[r[2]];
    if ((r[0] === 'f' || r[0] === 'a') && w) { const ech = w.changedCh ? 'Synthetic Channel' : chan(w.ch), edp = w.dp || f[9]; if (r[7] !== ech || r[9] !== edp) bad.push(r[2] + ': ' + r[7] + '/' + ech + ' · ' + r[9] + '/' + edp); if (ech !== f[7]) chCh++; if (edp !== f[9]) chDp++; }
    else if (r[0] === 'm' || r[0] === 'cdp') { plan++; if (r[7] !== f[7] || r[9] !== f[9]) bad.push('plan line changed'); } });
  check('every Daily FC and Dispatch line of a customer in the master takes its channel and depot; Monthly FC and CDP lines keep the file\'s', bad.length === 0 && chCh > 0 && chDp > 0, chCh + ' channel and ' + chDp + ' depot changes · ' + plan + ' plan lines kept' + (bad.length ? ' · ' + bad.slice(0, 2).join(' | ') : ''));
  const notes = {}; for (const pg of ['overview', 'channel', 'depot', 'skus', 'planvs']) { await go(pg); notes[pg] = await noteOn(); }
  check('every page says how much came from the masters', Object.values(notes).every((t) => /^Master data: item master on [\d.]+% of the lines .*customer master on [\d.]+%/.test(t)), notes.overview.slice(0, 140));
  await go('data'); const card = await p.evaluate(() => (document.getElementById('mwCard') || {}).innerText || '');
  check('the Data page lists which master column replaced which field and what changed', /Category ← “Frzn\/Frsh”/.test(card) && /Channel ← “Channel - Final”/.test(card) && /Workbook lines changed/.test(card), card.split('\n')[0].slice(0, 120));

  console.log('\n4. The files\' own values are what is saved');
  const saved = await p.evaluate(() => window.__T2.packRows(window.__T.S.rows).map((a) => [a[4], a[5], a[6], a[8], a[9], a[10]]));
  const sb = saved.filter((a, i) => { const f = F[i]; return a[0] !== f[3] || a[1] !== f[4] || a[2] !== f[7] || a[3] !== f[9] || a[4] !== f[5] || a[5] !== f[6]; });
  check('a save writes every line with the file\'s product, category, channel, depot, size and group', sb.length === 0, sb.length + ' differ');
  await p.close(); await open(); await p.waitForFunction(() => window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(1500);
  const R3 = await rowsNow();
  const d3 = R3.map((r, i) => [i, r]).filter(([i, r]) => JSON.stringify([r[4], r[6], r[7], r[9]]) !== JSON.stringify([R2[i][4], R2[i][6], R2[i][7], R2[i][9]]));
  check('reopened, the masters still win', R3.length === R2.length && d3.length === 0, d3.length + ' lines differ' + (d3.length ? ' · e.g. #' + d3[0][0] + ' now ' + JSON.stringify(d3[0][1].slice(0, 10)) + ' was ' + JSON.stringify(R2[d3[0][0]].slice(0, 10)) : ''));
  await go('data'); await p.click('#cmDel'); await sleep(1500); await go('data'); await p.click('#imDel'); await sleep(1500);
  const R4 = await rowsNow(); await go('overview');
  check('removing both masters brings back every file value, and the note goes', JSON.stringify(R4.map((r) => r.slice(3, 10))) === JSON.stringify(F.map((r) => r.slice(3, 10))) && (await noteOn()) === '');

  console.log('\n5. Plan vs Sales: Monthly FC, CDP, Daily FC, Dispatch and Actual Sales, by product, customer and depot');
  await load([IMO]); await load([CMO]);
  await go('data'); await p.setInputFiles('#fileIn', [SA]); await p.waitForSelector('#modalRoot .modal [data-fk]', { timeout: 30000 }); await p.click('#modalRoot .modal .btn.pri'); await sleep(1200); await p.click('#modalRoot .modal .btn.pri');
  await p.waitForFunction(() => !document.querySelector('#modalRoot .modal') && window.__T.S.sales.length > 0, null, { timeout: 60000 }); await sleep(1200);
  await go('planvs'); const Z = await p.evaluate(() => window.__PV.data());
  const disp = await p.evaluate(() => { const o = {}, d = {}; window.__T.S.rows.forEach((r) => { if (r.k !== 'a') return; if (r.bp && r.bp !== '(none)') o[r.bp] = (o[r.bp] || 0) + r.a; d[r.dp || '(blank)'] = (d[r.dp || '(blank)'] || 0) + r.a; }); return { o, d }; });
  check('the Actual Sales total equals the generator\'s (every line, KG HO/WR)', near(Z.T.sa, WS.total), Math.round(Z.T.sa) + ' KG from ' + WS.lines + ' lines');
  const cb = Object.keys(WS.byCust).filter((bp) => { const c = Z.cust.find((x) => x.code === bp); return !c || !near(c.sa, WS.byCust[bp]) || !near(c.a, disp.o[bp] || 0) || !near(c.gap, c.a - c.sa); });
  check('by customer: Sales equal the generator\'s, Dispatch equals the workbook\'s, Dispatch − Sales is their difference', cb.length === 0, Object.keys(WS.byCust).length + ' customers' + (cb.length ? ' · ' + cb.slice(0, 3).join(', ') : ''));
  const sl = await p.evaluate(() => window.__T.S.sales.map((r) => [r.cu, r.ach, r.dp]));
  const sbad = sl.filter((x) => { const w = W.customers[x[0]]; if (!w) return false; return x[1] !== (w.changedCh ? 'Synthetic Channel' : chan(w.ch)) || (w.dp && x[2] !== w.dp); });
  check('sales lines take the customer master\'s channel and depot too', sbad.length === 0, sl.length + ' sales lines');
  const db = Z.dep.filter((x) => !near(x.a, disp.d[x.dp] || 0) || !near(x.flow, x.a - x.sa)), sumDep = Z.dep.reduce((s, x) => s + x.sa, 0);
  check('by depot: Dispatched equals the workbook\'s per depot, sold adds up to the sales total, NET FLOW = received − sold', db.length === 0 && near(sumDep, Z.T.sa), Z.dep.length + ' depots');
  const prodSum = Z.prod.reduce((s, x) => ({ a: s.a + x.a, sa: s.sa + x.sa, f: s.f + x.f }), { a: 0, sa: 0, f: 0 });
  check('by product × size × channel × month: the rows add up to the totals', near(prodSum.a, Z.T.a) && near(prodSum.sa, Z.T.sa) && near(prodSum.f, Z.T.f), Z.prod.length + ' rows');
  const tbl = await p.evaluate(() => ['pvP', 'pvC', 'pvD'].map((id) => { const t = document.querySelector('#' + id + ' table'); return t ? [t.querySelectorAll('tbody tr').length, [...t.querySelectorAll('thead th')].map((h) => h.textContent.replace(/[▲▼]/g, '').trim()).join('|')] : null; }));
  check('the page shows the three tables, the depot one as NET FLOW', tbl.every((t) => t && t[0] > 0) && /NET FLOW/.test(tbl[2][1]) && /Actual Sales/.test(tbl[0][1]), tbl.map((t) => t && t[0]).join(' / ') + ' rows on the first pages');
  const xs = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })); return ['Plan vs Sales — product', 'Plan vs Sales — customer', 'Plan vs Sales — depot'].map((s) => wb.Sheets[s] ? XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1 }).length - 1 : -1); });
  check('the full Excel report has the three Plan vs Sales sheets', xs.every((x) => x > 0) && xs[0] === Z.prod.length && xs[1] === Z.cust.length && xs[2] === Z.dep.length, xs.join(' / '));

  console.log('\n6. Phone width, errors, requests');
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(900); const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px Plan vs Sales does not scroll sideways', ov.sw <= ov.cw + 1, ov.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
