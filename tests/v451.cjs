/* v4.5.1 · a reserved name from a file never becomes a key. Synthetic data only.
 * A cell that is exactly a name every JavaScript object carries (__proto__, constructor, toString, valueOf,
 * hasOwnProperty …) used to go into the lines as it was; pages that add up by item, customer, category or size then wrote
 * their totals onto the built-in object of that name, and some pages stopped with an error. Such a value is now kept as
 * "#name". This test plants those names — and their upper/lower-case look-alikes, which must stay as typed — in every
 * text column of the workbook, the item master, the customer master and the sales file, loads them through the Data
 * page, opens every page and every view switch, and looks at the built-in objects after each step.
 * Run:  node build.mjs && node tests/v451.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v451 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v451-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-9);
/* the names of Object.prototype in this engine (the test's own list, not the dashboard's) and look-alikes that are NOT reserved */
const RES = Object.getOwnPropertyNames(Object.prototype), LIKE = ['Constructor', 'CONSTRUCTOR', '__PROTO__', '__Proto__', 'ToString', 'VALUEOF', 'tostring', 'prototype'];
const NAMES = RES.concat(LIKE);
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length).map(splitCsv), writeCsv = (f, rows) => fs.writeFileSync(f, rows.map(joinCsv).join('\r\n'));
/* every `every`-th row gets one of the names in one of the named columns, in turn; returns what was planted where */
function plant(rows, cols, every) { const H = rows[0].map((h) => String(h).trim()), idx = cols.map((c) => H.indexOf(c)).filter((i) => i >= 0), put = []; let k = 0; for (let i = 1; i < rows.length; i++) { if (i % every) continue; const j = idx[k % idx.length], v = NAMES[k % NAMES.length]; rows[i][j] = v; put.push([i, H[j], v]); k++; } return { cols: idx.length, put }; }

(async () => {
  console.log('v4.5.1 — a reserved name from a file never becomes a key');
  make(TMP, 9000);
  const cd = readCsv(path.join(TMP, 'compiled-data-synthetic.csv')), cH = cd[0].map((h) => h.trim());
  const P1 = plant(cd, ['BP', 'Channel', 'Depot', 'ItemCode', 'Description', 'Frs/Frz', 'FP Size', 'HO Size', 'Ho Size Group', 'Sub Group Prd', 'Channel / Depot', 'Channel Region', 'Product Type', 'Product'], 5); writeCsv(path.join(TMP, 'cd-names.csv'), cd);
  const im = readCsv(path.join(TMP, 'item-master-packs-synthetic.csv'));
  const P2 = plant(im, ['ITEM CODE', 'Item Descriptions', 'FP Size', 'Quality', 'Product', 'Product Type', 'Prd Mjr', 'CP/ Types', 'Frzn/Frsh', 'HO Size', 'Sub Group Prd 2', 'Packing Type', 'Packs'], 3); writeCsv(path.join(TMP, 'im-names.csv'), im);
  const cm = readCsv(path.join(TMP, 'customer-master-synthetic.csv'));
  const P3 = plant(cm, cm[0].map((h) => String(h).trim()).filter((h) => !/^(Sl|S#)$/i.test(h)), 2); writeCsv(path.join(TMP, 'cm-names.csv'), cm);
  const swb = XLSX.read(fs.readFileSync(path.join(TMP, 'actual-sales-synthetic.xlsx'))), sws = swb.Sheets[swb.SheetNames[0]], sa = XLSX.utils.sheet_to_json(sws, { header: 1, raw: true });
  const P4 = plant(sa, sa[0].map((h) => String(h).trim()).filter((h) => !/date|qty|quantity|value|amount|price|kg|weight|net|gross/i.test(h)), 4);
  { const w2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(sa), swb.SheetNames[0]); fs.writeFileSync(path.join(TMP, 'sales-names.xlsx'), XLSX.write(w2, { bookType: 'xlsx', type: 'buffer' })); }
  check('the names are planted in every text column of the four files (' + RES.length + ' reserved names and ' + LIKE.length + ' look-alikes)', P1.cols >= 12 && P2.cols >= 10 && P3.cols >= 10 && P4.cols >= 10 && RES.length >= 10, [P1, P2, P3, P4].map((p) => p.put.length + ' cells in ' + p.cols + ' columns').join(' · '));
  /* what the test expects for one reserved item code and one reserved customer, worked out here from the planted file */
  const iK = cH.indexOf('Data'), iP = cH.indexOf('Product'), iC = cH.indexOf('ItemCode'), iB = cH.indexOf('BP'), iV = cH.indexOf('Volume'), num = (v) => parseFloat(String(v).replace(/[, ]/g, '')) || 0;
  const want = (col, name) => cd.slice(1).reduce((s, r) => s + (r[iK] === 'Dispatch' && /^(orvex|lumora)/i.test(String(r[iP]).trim()) && String(r[col]).trim() === name ? num(r[iV]) : 0), 0);
  /* a reserved name that really landed in the item code column and one in the customer column, each with Dispatch; and a look-alike */
  const landed = (colName) => [...new Set(P1.put.filter((x) => x[1] === colName).map((x) => x[2]))];
  const pick = (col, colName, pool) => landed(colName).filter((v) => pool.includes(v)).map((v) => [v, want(col, v)]).filter((x) => x[1] > 0)[0] || [null, 0];
  const [nSku, wSku] = pick(iC, 'ItemCode', RES), [nBp, wBp] = pick(iB, 'BP', RES), [nLike, wLike] = pick(iB, 'BP', LIKE);

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 140))); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 140)); }); p.on('dialog', (d) => d.accept().catch(() => {}));
  /* the watch: every own key that appears on a built-in object, with the step it appeared in */
  await p.addInitScript(() => { window.__TEST__ = true; window.__pp = []; const seen = new Set(), OP = Object.prototype, objs = [['Object.prototype', OP], ['Object', Object], ['Function.prototype', Function.prototype], ['Array.prototype', Array.prototype]];
    Object.getOwnPropertyNames(OP).forEach((k) => { let v; try { v = OP[k]; } catch (e) { return; } if (typeof v === 'function' && v !== Object) objs.push([k + '()', v]); });
    window.__ppCheck = (where) => { objs.forEach(([nm, o]) => { Object.keys(o).forEach((key) => { const id = nm + '.' + key; if (!seen.has(id)) { seen.add(id); window.__pp.push(where + ' → ' + id); } }); }); return window.__pp.length; }; });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const mark = (w) => p.evaluate((w) => window.__ppCheck(w), w), writes = () => p.evaluate(() => window.__pp.slice());
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(1300); await mark('page ' + pg); };
  const load = async (f) => { await p.evaluate(() => document.querySelector('#tabs [data-page="data"]').click()); await sleep(600); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 15000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri').catch(() => {}); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); await mark('load ' + f); };
  /* every text field of every line that is exactly a reserved name (the test reads all fields, whatever the dashboard checks) */
  const exact = () => p.evaluate((RES) => { const S = window.__T.S, R = new Set(RES), o = {}; const scan = (L, tag) => (L || []).forEach((r) => { for (const f in r) { if (typeof r[f] === 'string' && R.has(r[f])) o[tag + '.' + f] = (o[tag + '.' + f] || 0) + 1; } }); scan(S.rows, 'rows'); scan(S.sales, 'sales'); scan(S.budget, 'budget');
    const M = (m, tag) => { if (!m || !m.items) return; m.items.forEach((it) => it.forEach((x) => (Array.isArray(x) ? x : [x]).forEach((v) => { if (typeof v === 'string' && R.has(v)) o[tag] = (o[tag] || 0) + 1; }))); }; M(S.im, 'item master'); M(S.cm, 'customer master'); return o; }, RES);

  console.log('\n1. Loading the four files');
  await load('cd-names.csv'); await load('im-names.csv'); await load('cm-names.csv'); await load('sales-names.xlsx');
  const st = await p.evaluate(() => { const S = window.__T.S; window.__T2.salesView({ ch: [], cu: [] }); return { rows: S.rows.length, sales: (S.sales || []).length, im: !!S.im, cm: !!S.cm }; });
  check('all four load: the workbook, the item master, the customer master and the sales file', st.rows > 20000 && st.sales > 500 && st.im && st.cm, JSON.stringify(st));
  { const e = await exact(); check('no text field of any line or master item is exactly a reserved name', Object.keys(e).length === 0, JSON.stringify(e).slice(0, 200)); }
  const kept = await p.evaluate(({ nSku, nBp, nLike, RES }) => { const S = window.__T.S, H = new Set(RES.map((x) => '#' + x)), cnt = (L, f, v) => (L || []).filter((r) => r[f] === v).length, sum = (f, v) => S.rows.reduce((s, r) => s + (r.k === 'a' && r[f] === v ? r.v : 0), 0);
    return { sku: cnt(S.rows, 'sku', '#' + nSku), bp: cnt(S.rows, 'bp', '#' + nBp), dp: S.rows.filter((r) => H.has(r.dp)).length, sales: (S.sales || []).filter((r) => Object.keys(r).some((f) => H.has(r[f]))).length,
      kgSku: sum('sku', '#' + nSku), kgBp: sum('bp', '#' + nBp), like: cnt(S.rows, 'bp', nLike), kgLike: sum('bp', nLike), hashLike: cnt(S.rows, 'bp', '#' + nLike), types: [...new Set(S.rows.map((r) => typeof r.ch + '/' + typeof r.dp + '/' + typeof r.k))] }; }, { nSku, nBp, nLike, RES });
  check('such a value is kept as "#name": the lines are still there (item #' + nSku + ', customer #' + nBp + ', depots, sales lines)', !!nSku && !!nBp && kept.sku > 0 && kept.bp > 0 && kept.dp > 0 && kept.sales > 0, JSON.stringify({ sku: kept.sku, bp: kept.bp, dp: kept.dp, sales: kept.sales }));
  check('and added up like any other: Dispatch of item "' + nSku + '" and of customer "' + nBp + '" equal the file’s own sums', wSku > 0 && wBp > 0 && near(kept.kgSku, wSku) && near(kept.kgBp, wBp), Math.round(kept.kgSku) + ' / ' + Math.round(wSku) + ' KG · ' + Math.round(kept.kgBp) + ' / ' + Math.round(wBp) + ' KG');
  check('a look-alike that is not reserved ("' + nLike + '") stays as typed, with its own sum', !!nLike && kept.like > 0 && kept.hashLike === 0 && wLike > 0 && near(kept.kgLike, wLike), kept.like + ' lines');
  check('a channel or a depot cell is always text, and a kind is always one of the four ("Constructor" is not a channel)', JSON.stringify(kept.types) === '["string/string/string"]', JSON.stringify(kept.types));
  { const w = await writes(); check('loading wrote nothing onto a built-in object', w.length === 0, w.slice(0, 4).join(' | ')); }

  console.log('\n2. Every page and every view switch');
  const pages = await p.evaluate(() => [...document.querySelectorAll('#tabs [data-page]')].map((t) => t.getAttribute('data-page')).filter((x) => x !== 'admin'));
  let views = 0;
  for (const pg of pages) { await go(pg); views++;
    if (pg === 'cp360') { for (const u of ['tray', 'fp', 'ho']) { await p.evaluate((u) => { const x = document.querySelector('[data-cpfu="' + u + '"]'); if (x) x.click(); }, u); await sleep(900); await mark('360 Consumer Pack in ' + u); views++; } }
    if (pg === 'data') { for (const t of ['codes', 'health', 'cust', 'tray']) { await p.evaluate((t) => { const c = document.querySelector('#mcCard [data-mctab="' + t + '"]'); if (c) c.click(); }, t); await sleep(700); await mark('cleaning tool: ' + t); views++; } await p.evaluate(() => { const a = document.querySelector('#twTab [data-twall="1"]'); if (a) a.click(); }); await sleep(700); await mark('tray weights, all SKUs'); views++; }
    const segs = await p.evaluate(() => [...document.querySelectorAll('#page [data-anseg]')].map((x) => x.getAttribute('data-anseg') + '|' + x.getAttribute('data-v')).filter((v, i, a) => a.indexOf(v) === i).slice(0, 40));
    for (const sg of segs) { const [a, v] = sg.split('|'); await p.evaluate(({ a, v }) => { const x = document.querySelector('#page [data-anseg="' + a + '"][data-v="' + v + '"]'); if (x) x.click(); }, { a, v }); await sleep(330); await mark(pg + ' ' + sg); views++; } }
  { const w = await writes(); check('after ' + pages.length + ' pages and ' + views + ' views: nothing written onto Object.prototype, Object, Function.prototype, Array.prototype or a built-in function', w.length === 0 && views > 80, w.slice(0, 5).join(' | ') || views + ' views'); }
  { const u = [...new Set(errs)]; check('no page stopped with an error', u.length === 0, u.slice(0, 3).join(' | ')); }

  console.log('\n3. Using a "#name" value');
  await p.evaluate((v) => { window.__T2.applyFilters({ sku: ['#' + v] }); }, nSku); await go('skus');
  await p.evaluate(() => { const a = document.querySelector('#page [data-anseg="skucp"][data-v="all"]'); if (a) a.click(); }); await sleep(900); /* the walk above left the table on "Consumer Pack only" */
  { const s = await p.evaluate((v) => { const sl = window.__T.slice(); return { n: sl.rows.length, only: [...new Set(sl.rows.map((r) => r.sku))], a: window.__T.agg(sl.rows).a, txt: document.getElementById('page').innerText.indexOf('#' + v) >= 0 }; }, nSku);
    check('it can be picked in a slicer: the SKUs page shows only item #' + nSku + ', with its Dispatch', s.n > 0 && JSON.stringify(s.only) === JSON.stringify(['#' + nSku]) && near(s.a, wSku) && s.txt, s.n + ' lines · ' + Math.round(s.a) + ' KG' + (s.txt ? '' : ' · not on the page') + (s.only.length === 1 ? '' : ' · ' + JSON.stringify(s.only))); }
  await p.evaluate(() => { window.__T2.applyFilters({ sku: [] }); }); await go('overview');

  console.log('\n4. Lines, rules and maps that arrive another way (a saved file, typing)');
  const late = await p.evaluate(() => { const S = window.__T.S, T2 = window.__T2, L = S.rows.filter((r) => r.k === 'a').slice(0, 300), keep = L.map((r) => [r, r.sku, r.bp, r.c, r.s, r.dp, r.g, r.desc]);
    L.forEach((r, i) => { r.sku = '__proto__'; r.bp = 'constructor'; r.c = 'toString'; r.s = 'valueOf'; r.dp = 'hasOwnProperty'; r.g = 'isPrototypeOf'; r.desc = '__proto__'; });
    (S.sales || []).slice(0, 50).forEach((r) => { r.sku = 'constructor'; r.cu = '__proto__'; r.cun = 'toString'; r.dp = 'valueOf'; }); S.sales = S.sales.slice(); /* a sales file is added as a new list, without a rebuild */
    S.depotMap = Object.assign({}, S.depotMap, { 'some depot text': 'constructor' }); S.mclean = Object.assign({}, S.mclean || {}, { codes: [{ from: 'NO-SUCH-CODE', to: 'constructor' }], dsel: { 'NO-SUCH-CODE': 'toString' }, nsel: { 'NO-SUCH-CUST': 'valueOf' } });
    T2.rebuildIndex(); window.__ppCheck('rebuild after planting');
    const R = new Set(Object.getOwnPropertyNames(Object.prototype)); const o = { rows: [...new Set(L.map((r) => [r.sku, r.bp, r.desc].join(',')))], left: L.filter((r) => ['sku', 'bp', 'c', 's', 'dp', 'g', 'desc', 'p', 'ch', 'rg'].some((f) => R.has(r[f]))).length, hashed: L.filter((r) => /^#/.test(r.c) || /^#/.test(r.s) || /^#/.test(r.dp) || /^#/.test(r.g)).length, sales: [...new Set(S.sales.slice(0, 50).map((r) => [r.sku, r.cu, r.cun, r.dp].join(',')))], map: S.depotMap['some depot text'], rule: S.mclean.codes[0].to, dsel: S.mclean.dsel['NO-SUCH-CODE'], nsel: S.mclean.nsel['NO-SUCH-CUST'] };
    window.__lateKeep = keep; return o; });
  check('300 lines given reserved values in memory are put right at the next rebuild: item, customer and description read "#name", and no field of theirs is left reserved', JSON.stringify(late.rows) === '["#__proto__,#constructor,#__proto__"]' && late.left === 0, JSON.stringify(late.rows) + ' · ' + late.left + ' left · ' + late.hashed + ' with a "#" category, size, group or depot');
  check('sales lines too; the depot map, a cleaning rule’s target and a chosen description or name as well', JSON.stringify(late.sales) === '["#constructor,#__proto__,#toString,#valueOf"]' && late.map === '#constructor' && late.rule === '#constructor' && late.dsel === '#toString' && late.nsel === '#valueOf', JSON.stringify([late.sales, late.map, late.rule, late.dsel, late.nsel]));
  for (const pg of ['overview', 'planvs', 'rca', 'committee', 'cp360', 'skus', 'customers', 'harvest', 'analyze', 'sales']) await go(pg);
  { const w = await writes(), e = await exact(); check('the pages that used to write onto built-ins (Overview, Plan vs Sales, Fulfillment 360°, Committee, 360 Consumer Pack, Harvest, What-if): still nothing', w.length === 0 && Object.keys(e).length === 0, w.slice(0, 4).join(' | ') || JSON.stringify(e)); }
  await p.evaluate(() => { const S = window.__T.S; (window.__lateKeep || []).forEach((x) => { const r = x[0]; r.sku = x[1]; r.bp = x[2]; r.c = x[3]; r.s = x[4]; r.dp = x[5]; r.g = x[6]; r.desc = x[7]; }); S.mclean = null; window.__T2.rebuildIndex(); });

  console.log('\n5. Ordinary data is not touched');
  const ctx2 = await b.newContext({ viewport: { width: 1400, height: 900 } }); { const sp = await ctx2.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const q = await ctx2.newPage(); q.on('pageerror', (e) => errs.push('pageerror(2): ' + String(e.message).slice(0, 140))); q.on('dialog', (d) => d.accept().catch(() => {}));
  await q.addInitScript(() => { window.__TEST__ = true; }); await q.goto('file://' + APP); await q.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv', 'actual-sales-synthetic.xlsx']) { await q.evaluate(() => document.querySelector('#tabs [data-page="data"]').click()); await sleep(600); await q.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await q.waitForSelector('#modalRoot .modal', { timeout: 15000 }).catch(() => null); if (!m) break; await q.click('#modalRoot .modal .btn.pri').catch(() => {}); await sleep(700); if (!(await q.$('#modalRoot .modal'))) break; } await sleep(1400); }
  { const o = await q.evaluate(() => { const S = window.__T.S; window.__T2.salesView({ ch: [], cu: [] }); window.__T2.rebuildIndex(); return { rows: S.rows.length, changed: window.__RSV.changed(), hash: S.rows.filter((r) => Object.keys(r).some((f) => typeof r[f] === 'string' && r[f].charAt(0) === '#')).length, names: window.__RSV.names().length }; });
    check('on the ordinary synthetic files the guard changes nothing: no value gets a "#"', o.rows === 27168 && o.changed === 0 && o.hash === 0, JSON.stringify(o));
    check('the dashboard’s list of reserved names is the engine’s own list of Object.prototype', o.names === RES.length, o.names + ' names'); }
  await ctx2.close();

  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' + (n - fails) + '/' + n + ' checks passed' : 'v451 ALL ' + n + ' CHECKS PASSED')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
