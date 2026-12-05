/* v3.0.5 · "Dispatch Data" — the 360° page's view after the Scorecard (synthetic data only).
 * Run:  node build.mjs && node tests/dispatch-v305.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The three tables of the user's dispatch sheet (its layout only) — by product and category, Fresh / Frozen with
 * Consumer Pack in Fresh, and the same in MT — under the three quantity choices: the workbook's Weight (finished
 * product), its Volume (HO/WR), and Weight ÷ the item master's yield. Every cell is checked against a sum of the raw
 * dispatch lines worked out here, apart from the view's code. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-dd305-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
(async () => {
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx');
  /* the item master with its yield columns; "Corrected Yeild" set to 50% for every other item, blank for the rest */
  const imTxt = fs.readFileSync(path.join(TMP, 'item-master-source-synthetic.csv'), 'utf8').split('\r\n'), H = imTxt[0].split(','), cy = H.indexOf('Corrected Yeild');
  const IMY = path.join(TMP, 'item-master-yield.csv');
  fs.writeFileSync(IMY, [imTxt[0]].concat(imTxt.slice(1).map((l, i) => { const c = l.split(','); if (c.length === H.length) c[cy] = i % 2 ? '50%' : ''; return c.join(','); })).join('\r\n'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  let p;
  /* v3.0.6: the init script must not touch localStorage. Under Playwright, storage touched at the very start of a new page
     (by an init script, about 1 page in 10; by the page's own head script, about 1 in 100) sometimes binds that page to a
     separate, empty store, while other pages of the file keep the shared one (1,260 close-and-reopen cycles, CLAUDE.md).
     The one test setting is written by an ordinary local page before the dashboard opens. */
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; });
    await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); };
  await open();
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1300); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(900); };
  /* the three tables as shown: per table, rows of [label, class, cells by day…, Grand Total] */
  const shown = () => p.evaluate(() => [...document.querySelectorAll('table.dd-tbl')].map((t) => ({ title: (t.closest('section').querySelector('.vt h3') || {}).textContent || '', head: [...t.querySelectorAll('thead th')].map((x) => x.textContent.trim()), rows: [...t.querySelectorAll('tbody tr')].map((tr) => ({ cls: tr.className, c: [...tr.children].map((x) => x.textContent.trim()) })) })));
  /* the expected sums, from the raw rows: dispatch lines of the as-of month up to the as-of day, the slicers applied */
  const expect = (q) => p.evaluate((q) => { const T = window.__T, T2 = window.__T2, Z = T2.ddData(), ms = Z.ms, asOf = Z.asOf, keep = T.S.f;
    const rows = T2.filterRows(Object.assign({}, T.S.f, { from: ms, to: asOf })).filter((r) => r.k === 'a'), o = {}, add = (k, d, x) => { const m = o[k] || (o[k] = {}); m[d] = (m[d] || 0) + x; m.tot = (m.tot || 0) + x; };
    const im = T.S.im, A = im ? im.attrs.find((a) => a.label === (localStorage.getItem('of_dd_ycol') ? JSON.parse(localStorage.getItem('of_dd_ycol')) : 'Corrected Yeild')) : null;
    let fb = 0;
    rows.forEach((r) => { let x; const v = r.v != null ? r.v : r.a;
      if (q === 'volume') x = v; else if (q === 'weight') x = typeof r.w === 'number' ? r.w : null;
      else { const L = typeof r.w === 'number' && A ? T2.imLookup(r) : null, raw = L ? L.it[2][A.i] : null, y = raw == null || raw === '' ? null : (/%/.test(String(raw)) ? parseFloat(raw) / 100 : +raw > 1.5 ? +raw / 100 : +raw); x = y ? r.w / y : (fb++, v); }
      if (x == null) { fb++; return; } const c = r.c || '(blank)'; add(r.p, r.d, x); add(r.p + '|' + c, r.d, x); add(r.p + '#' + (c === 'Consumer Pack' ? 'Fresh' : c), r.d, x); add('*', r.d, x); });
    return { o, ms, asOf, days: Z.days, fb, n: rows.length, kpiA: T.agg(rows).a }; }, q);
  const fmtK = (v) => v ? Math.round(v).toLocaleString('en-US') : '', fmtM = (v) => v ? (v / 1000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  /* compare every shown cell with the expected sums; returns the first differences */
  const compare = (S, E) => { const bad = [], lbl = (d) => +d.slice(8, 10) + '-'; const t1 = S[0], t2 = S[1], t3 = S[2];
    const rowCheck = (t, keyOf, f, name) => { let prod = ''; t.rows.forEach((r) => { const L = r.c[0]; if (/dd-p/.test(r.cls)) prod = L; const k = /tot/.test(r.cls) ? '*' : /dd-p/.test(r.cls) ? prod : keyOf(prod, L), e = E.o[k] || {};
      E.days.forEach((d, j) => { const want = d > E.asOf ? '' : f(e[d]); if (r.c[1 + j] !== want && bad.length < 5) bad.push(name + ' ' + L + ' ' + d + ': ' + r.c[1 + j] + ' ≠ ' + want); });
      if (r.c[1 + E.days.length] !== f(e.tot) && bad.length < 5) bad.push(name + ' ' + L + ' total: ' + r.c[1 + E.days.length] + ' ≠ ' + f(e.tot)); }); };
    rowCheck(t1, (p, c) => p + '|' + c, fmtK, 'T1'); rowCheck(t2, (p, c) => p + '#' + c, fmtK, 'T2'); rowCheck(t3, (p, c) => p + '#' + c, fmtM, 'T3'); return bad; };

  console.log('v3.0.5 — Dispatch Data on the 360° page');
  await load([XL]); const k0 = await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)));
  await go('rca'); const sw = await p.evaluate(() => [...document.querySelectorAll('[data-anseg=rcview]')].map((x) => x.textContent));
  check('the 360° page’s view switch has “Dispatch Data” right after “Scorecard — day by day”', sw.slice(0, 5).join('|') === 'Command Center|Analysis|Deck — day to day & MTD|Scorecard — day by day|Dispatch Data' && sw[sw.indexOf('Scorecard — day by day') + 1] === 'Dispatch Data', sw.join(' | ')); /* v4.3.0: later views (Size × Channel) may follow */
  await p.click('[data-anseg=rcview][data-v="dd"]'); await sleep(1500);
  const S1 = await shown(), E1 = await expect('weight'), b1 = compare(S1, E1), hd = S1[0] ? S1[0].head : [];
  check('three tables, each with one column per day of the as-of month and a Grand Total (' + E1.days.length + ' days)', S1.length === 3 && hd.length === E1.days.length + 2 && hd[hd.length - 1] === 'Grand Total' && S1.map((t) => t.head[0]).join('|') === 'Table 1 · KG|Table 2 · KG|Table 3 · MT' && /^Table 1 — by product and category \(KG\)/.test(S1[0].title) && /^Table 2 — Fresh and Frozen \(KG; Consumer Pack counted in Fresh\)/.test(S1[1].title) && /^Table 3 — Fresh and Frozen \(MT/.test(S1[2].title), JSON.stringify(S1.map((t) => [t.title, t.head[0]])));
  const t1 = S1[0].rows.map((r) => (/dd-p/.test(r.cls) ? 'P:' : /tot/.test(r.cls) ? 'T:' : '  ') + r.c[0]), t2 = S1[1].rows.map((r) => (/dd-p/.test(r.cls) ? 'P:' : /tot/.test(r.cls) ? 'T:' : '  ') + r.c[0]);
  check('Table 1: each product, then its categories (Consumer Pack, Fresh, Frozen), then Grand Total; Table 2: each product with Fresh and Frozen only', t1[0] === 'P:Lumora' && t1.indexOf('  Consumer Pack') > 0 && t1[t1.length - 1] === 'T:Grand Total' && t2.indexOf('  Consumer Pack') < 0 && t2.filter((x) => x === '  Fresh').length >= 2, JSON.stringify({ t1, t2 }));
  check('Weight (the default): every cell of the three tables equals the sum of the dispatch lines’ Weight — the product rows, the categories, Consumer Pack inside Fresh in Table 2, the MT of Table 3, the days after the as-of day blank, and the Grand Totals', b1.length === 0 && E1.n > 100, b1.join(' · ') || E1.n + ' dispatch lines, as of ' + E1.asOf);
  await p.click('[data-anseg=ddq][data-v="volume"]'); await sleep(1300);
  const S2 = await shown(), E2 = await expect('volume'), b2 = compare(S2, E2), gt2 = S2[0].rows[S2[0].rows.length - 1].c.slice(-1)[0];
  check('Volume (HO/WR, the workbook’s Volume): every cell equals the sum of the lines’ Volume, and the Grand Total is the dashboard’s own Dispatch for the month to date', b2.length === 0 && gt2 === fmtK(E2.kpiA), b2.join(' · ') || gt2 + ' = ' + fmtK(E2.kpiA));
  const wv = await p.evaluate(() => { const T = window.__T, R = T.S.rows.filter((r) => r.k === 'a'); return { w: R.filter((r) => typeof r.w === 'number').length, n: R.length }; });
  check('the two quantities differ as the workbook does (Weight = finished product, Volume = HO/WR)', S1[0].rows.slice(-1)[0].c.slice(-1)[0] !== gt2 && wv.w > 0, JSON.stringify({ weightGT: S1[0].rows.slice(-1)[0].c.slice(-1)[0], volumeGT: gt2, linesWithWeight: wv }));

  console.log('\nThe item master’s yield');
  await p.click('[data-anseg=ddq][data-v="imyield"]'); await sleep(1200);
  const noIm = await p.evaluate(() => (document.querySelector('.dd-ctl') || {}).innerText || '');
  check('without an item master: the choice says every line uses the workbook’s Volume', /No item master with a yield column is loaded/.test(noIm), noIm.replace(/\s+/g, ' ').slice(0, 160));
  await load([IMY]); await go('rca'); await sleep(600);
  const cols = await p.evaluate(() => [...document.querySelectorAll('#ddYcol option')].map((o) => o.value));
  check('with the item master loaded: its yield columns are offered, “Corrected Yeild” first, then the latest year', cols[0] === 'Corrected Yeild' && cols.indexOf('Yield %-Y 2026') === 1 && cols.indexOf('Yield %-Y 2025') === 2, cols.join(' | '));
  const S3 = await shown(), E3 = await expect('imyield'), b3 = compare(S3, E3), nt3 = await p.evaluate(() => [...document.querySelectorAll('#page .vnote')].map((x) => x.innerText).join(' '));
  check('Volume by the item master yield: every cell equals Weight ÷ the item’s “Corrected Yeild” (50%), and the lines with no usable yield use the workbook’s Volume', b3.length === 0 && E3.fb > 0, b3.join(' · ') || E3.fb + ' lines fell back');
  check('the note counts the lines that fell back to the workbook’s Volume, and why', /could not use the item master’s yield — .*with no usable yield in “Corrected Yeild”.*the workbook’s Volume is used for them/.test(nt3), nt3.slice(0, 400));
  await p.selectOption('#ddYcol', 'Yield %-Y 2026'); await sleep(1300);
  const S4 = await shown(), E4 = await expect('imyield'), b4 = compare(S4, E4);
  check('choosing “Yield %-Y 2026” (100 % in the synthetic master) recomputes the tables with it', b4.length === 0 && S4[0].rows.slice(-1)[0].c.slice(-1)[0] !== S3[0].rows.slice(-1)[0].c.slice(-1)[0], b4.join(' · ') || 'GT ' + S3[0].rows.slice(-1)[0].c.slice(-1)[0] + ' → ' + S4[0].rows.slice(-1)[0].c.slice(-1)[0]);
  const yv = await p.evaluate(() => ['55%', '100.00%', 0.65, 57, '', 'n/a', 0, 3].map((v) => window.__T2.ddYieldVal(v)));
  check('yields read as the item master writes them: 55% → 0.55, 100.00% → 1, 0.65, 57 → 0.57; blank, text, 0 and 3 are not yields', JSON.stringify(yv) === JSON.stringify([0.55, 1, 0.65, 0.57, null, null, null, null]), JSON.stringify(yv));

  console.log('\nSlicers, export, the rest of the dashboard');
  await p.click('[data-anseg=ddq][data-v="weight"]'); await sleep(900);
  await p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex'], ch: ['Retail'] })); await sleep(1300);
  const S5 = await shown(), E5 = await expect('weight'), b5 = compare(S5, E5);
  check('the slicers apply (Orvex, Retail): the tables hold only those lines, still equal to the raw sums', b5.length === 0 && S5[0].rows.filter((r) => /dd-p/.test(r.cls)).map((r) => r.c[0]).join() === 'Orvex', b5.join(' · ') || S5[0].rows.length + ' rows');
  await p.evaluate(() => window.__T2.applyFilters({ p: [], ch: [] })); await sleep(1300);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#ddXl')]);
  global.self = global; const XLSX = require('../vendor/xlsx.full.0.18.5.min.js'), wb = XLSX.read(fs.readFileSync(await dl.path()), { cellNF: true }), ws = wb.Sheets['Dispatch Data'], aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
  const hi = aoa.findIndex((r) => r && /^Table 1/.test(r[0] || '')), h3 = aoa.findIndex((r) => r && /^Table 3/.test(r[0] || '')), h2 = aoa.findIndex((r) => r && /^Table 2/.test(r[0] || '')), last = (i) => { let j = i + 1; while (aoa[j] && aoa[j][0] !== 'Grand Total') j++; return aoa[j]; };
  const c1 = ws[XLSX.utils.encode_cell({ r: hi, c: 1 })], E6 = await expect('weight');
  check('Excel: one sheet “Dispatch Data” with the three tables one under another, the day headers as real dates, Table 3 = Table 2 ÷ 1,000', wb.SheetNames.join() === 'Dispatch Data' && hi >= 0 && h2 > hi && h3 > h2 && c1 && c1.t === 'n' && /d-mmm|d\\-mmm/.test(c1.z || '') && Math.abs(last(h3).slice(-1)[0] - Math.round(last(h2).slice(-1)[0] / 1000 * 100) / 100) < 0.011 && Math.abs(last(hi).slice(-1)[0] - E6.o['*'].tot) < 0.02, JSON.stringify({ sheets: wb.SheetNames, hi, h2, h3, z: c1 && c1.z, gt1: last(hi).slice(-1)[0], want: E6.o['*'].tot }));
  const full = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })); return !!wb.Sheets['Dispatch Data']; });
  check('the full Excel report carries the same “Dispatch Data” sheet', full);
  check('the KPIs are the same as before the view was used', (await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)))) === k0);
  /* the choice and the view are remembered after closing and opening the dashboard again */
  /* the browser store a page uses must be the one the file's other pages share: a local page writes a marker, the
     dashboard page must see it. If it does not, the browser gave the page its own empty store (the condition described at
     open()), so the page is opened again; the test says when that happened. A dashboard that did not save its choice
     still fails below, on a page that sees the shared store. */
  const PEEK = path.join(TMP, 'peek.html'); fs.writeFileSync(PEEK, '<!doctype html><title>peek</title>');
  let isolated = 0;
  const shared = async () => { for (let k = 0; k < 3; k++) { const mk = 'm' + Date.now() + k, pk = await ctx.newPage(); await pk.goto('file://' + PEEK); await pk.evaluate((m) => localStorage.setItem('of_probe', m), mk); await pk.close();
      if (await p.evaluate((m) => localStorage.getItem('of_probe') === m, mk)) return true; isolated++; await p.close(); await open(); await p.waitForFunction(() => window.__T && window.__T.S.rows && window.__T.S.rows.length > 0, null, { timeout: 60000 }); } return false; };
  const sharedBefore = await shared();
  await go('rca'); await p.click('[data-anseg=rcview][data-v="dd"]'); await sleep(1500); await p.click('[data-anseg=ddq][data-v="volume"]'); await sleep(800);
  await p.close(); await open();
  /* wait for the data to come back from the browser's storage, and for the view to be drawn — not a fixed time (a busy machine takes longer) */
  await p.waitForFunction(() => window.__T && window.__T.S.rows && window.__T.S.rows.length > 0, null, { timeout: 60000 });
  const sharedAfter = await shared();
  await go('rca'); await p.waitForSelector('table.dd-tbl', { timeout: 30000 }).catch(() => {});
  const rem = await p.evaluate(() => ({ view: !!document.querySelector('table.dd-tbl'), q: (document.querySelector('[data-anseg=ddq].on') || {}).getAttribute ? document.querySelector('[data-anseg=ddq].on').getAttribute('data-v') : null,
    dbg: { page: window.__T.S.page, rcv: localStorage.getItem('of_rc_view'), ddq: localStorage.getItem('of_dd_q'), keys: localStorage.length, rows: window.__T.S.rows.length } }));
  check('after closing and opening the dashboard again, the 360° page opens on Dispatch Data with Volume chosen', sharedBefore && sharedAfter && rem.view && rem.q === 'volume',
    (isolated ? 'opened again ' + isolated + '× because the browser gave a new page an empty store · ' : '') + JSON.stringify(rem));
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(800);
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px the page does not scroll sideways (the tables scroll in their own frame)', ov.sw <= ov.cw, JSON.stringify(ov));
  check('no page errors and no outside requests', errs.length === 0 && reqs.length === 0, JSON.stringify({ errs: errs.slice(0, 3), reqs: reqs.slice(0, 3) }));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
