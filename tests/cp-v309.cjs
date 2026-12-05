/* v3.0.9 · 360 Consumer Pack — fulfilment only: depot dispatch vs gross sales, returns and net sales, with transit times.
 * Run:  node build.mjs && node tests/cp-v309.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Synthetic data only: the Consumer Pack sales are generated from the workbook's own CP dispatch, sold at each depot on
 * dispatch date + that depot's transit days (2 for one depot, 3 for another, 1 for the rest), every 4th sale followed by a
 * return, and one depot's sales written under a sales-only name. The init script never touches localStorage. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-cp309-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => Math.abs(a - b) <= Math.max(t || 0.05, Math.abs(b) * 1e-9);
const addDays = (iso, k) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); };

(async () => {
  console.log('v3.0.9 — 360 Consumer Pack: fulfilment only');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), SA = path.join(TMP, 'actual-sales-cp-transit-synthetic.xlsx'), X = JSON.parse(fs.readFileSync(path.join(TMP, 'actual-sales-cp-transit-synthetic.expect.json'), 'utf8'));
  const html = fs.readFileSync(APP, 'utf8');
  console.log('\n1. The embedded CP 360 Dashboard is gone from the file');
  /* v4.0.0: backups and saved files are gzip-compressed (48_zpack.js uses DecompressionStream("gzip")), so that text no
     longer marks the CP 360 frame code; the packed block (cp360-src), its loader (cpBlobUrl) and its title still do */
  check('no packed app block, no frame code, no copy of the CP 360 Dashboard', !/id="cp360-src"/.test(html) && !/cpBlobUrl/.test(html) && !/<title>[^<]*CP 360/.test(html), (html.length / 1048576).toFixed(2) + ' MB');

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  let p; const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); };
  await open();
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  await load([XL]); await load([SA]);
  const raw = await p.evaluate(() => ({ rows: window.__T.S.rows.filter((r) => r.k === 'a' && r.c === 'Consumer Pack' && r.a).map((r) => [r.d, r.dp || '(blank)', r.a, r.sku]), sales: window.__T.S.sales.map((r) => [r.d, r.dp || '(blank)', r.qh != null ? r.qh : r.q, r.cu, r.c]), sl: (() => { const s = window.__T.slice(); return [s.from, s.to]; })() }));
  const [from, to] = raw.sl, ins = (d) => d >= from && d <= to;

  console.log('\n2. The page');
  const tab = await p.evaluate(() => { const x = document.querySelector('#tabs [data-page="cp360"]'), s = document.querySelector('#tabs [data-page="skus"]'); return { t: x && x.textContent, after: !!(x && s && s.compareDocumentPosition(x) & 4) }; });
  check('the "360 Consumer Pack" tab is still after SKUs', tab.t === '360 Consumer Pack' && tab.after);
  await go('cp360');
  const pg = await p.evaluate(() => ({ frame: !!document.querySelector('#page iframe'), setups: !!document.querySelector('#page details.cpf-setups[open]'), tiles: [...document.querySelectorAll('#page .cpf-tiles .tr-l')].map((x) => x.textContent), tables: ['cpfD', 'cpfU', 'cpfK', 'cpfT'].map((id) => { const t = document.querySelector('#' + id + ' table'); return t ? t.querySelectorAll('tbody tr').length : -1; }), chart: !!document.getElementById('cpfDaily') }));
  check('fulfilment only: no frame; Setups open the first time; the tiles, the chart and four tables', !pg.frame && pg.setups && pg.chart && pg.tables.every((x) => x > 0) && ['Dispatched to depots', 'Arrived at depots', 'Gross sales', 'Returns', 'Net sales'].every((t) => pg.tiles.some((x) => x.indexOf(t) === 0)), pg.tiles.length + ' tiles, tables ' + pg.tables.join('/'));

  console.log('\n3. Default setups (1 day to every depot): the figures, worked out here from the rows');
  let Z = await p.evaluate(() => window.__CPF.data());
  const want = (T) => { const D = {}; const d = (k) => D[k] || (D[k] = { disp: 0, arr: 0, transit: 0, gross: 0, ret: 0, net: 0 });
    raw.rows.forEach(([dt, dp, q]) => { const t = T(dp), x = d(dp), a = addDays(dt, t); if (ins(dt)) x.disp += q; if (ins(a)) x.arr += q; if (dt <= to && a > to) x.transit += q; });
    return D; };
  let W = want(() => 1), bad = [];
  Z.deps.forEach((x) => { const w = W[x.dp]; if (!w) { if (x.disp || x.arr) bad.push(x.dp + ' not expected'); return; } if (!near(x.disp, w.disp) || !near(x.arr, w.arr) || !near(x.transit, w.transit)) bad.push(x.dp + ': ' + [x.disp, w.disp, x.arr, w.arr, x.transit, w.transit].map(Math.round).join('/')); });
  check('per depot: Dispatched (dated in the range), Arrived (date + 1 day, in the range) and In transit at the end equal the rows', bad.length === 0 && Object.keys(W).length > 2, Object.keys(W).length + ' depots' + (bad.length ? ' · ' + bad.slice(0, 2).join(' | ') : ''));
  check('gross sales, returns and net equal what the generator wrote (returns are the negative lines)', near(Z.T.gross, X.gross, 0.5) && near(Z.T.ret, X.ret, 0.5) && near(Z.T.net, X.gross - X.ret, 0.5) && near(Z.T.rr, X.ret / X.gross, 1e-6),
    Math.round(Z.T.gross) + ' gross · ' + Math.round(Z.T.ret) + ' returns (' + X.retLines + ' return lines)');
  const sp = await p.evaluate(() => window.__CPF.norm('Synthetic Sales Point'));
  const lone = Z.deps.find((x) => x.dp === sp);
  check('a depot that only appears in the sales file shows as "sold with nothing arriving"', lone && lone.noArr && lone.arr === 0 && lone.net > 0 && /Sold with nothing arriving/.test(await p.evaluate(() => document.querySelector('#page .cpf-tiles + .vnote').textContent)), sp);
  // with 1 day everywhere, the depots that really take 2 and 3 days sell on days nothing arrived
  const misfit = async (dep) => { await p.selectOption('#cpfDep', dep); await sleep(400); const R = await p.evaluate(() => window.__CPF.data().days); return R.filter((x) => x.gross > 0.01 && x.gross > x.arr + 0.01).length; };
  const madN = await p.evaluate(() => window.__CPF.norm('Valleyton')), khN = await p.evaluate(() => window.__CPF.norm('Southridge')), qaN = await p.evaluate(() => window.__CPF.norm('Northfield'));
  check('the depots as the dashboard reads them (the DG-Plan map merges Valleyton into ' + madN + ', Northfield into ' + qaN + ')', madN === 'Western' && khN === 'Southridge' && qaN === 'Central' && X.transit[madN] === 2 && X.transit[khN] === 3);
  const before = [await misfit(madN), await misfit(khN)];
  check('with the wrong transit time, the slow depots sell more than arrived on some days', before[0] > 0 && before[1] > 0, before.join(' / ') + ' days');

  console.log('\n4. Setups: transit days per depot and the sales depot paired, through the page');
  await p.evaluate(() => { const d = document.querySelector('details.cpf-setups'); if (d) d.open = true; });
  await p.fill('[data-cpft="' + madN + '"]', '2'); await p.fill('[data-cpft="' + khN + '"]', '3'); await p.selectOption('[data-cpfp="' + sp + '"]', qaN); await p.click('#cpfSave'); await sleep(1500);
  const cfg = await p.evaluate(() => window.__CPF.cfg());
  check('saved: ' + madN + ' 2 days, ' + khN + ' 3 days, the rest 1; the sales depot counts with ' + qaN, cfg.transit[madN] === 2 && cfg.transit[khN] === 3 && cfg.def === 1 && cfg.pair[sp] === qaN, JSON.stringify(cfg.transit));
  Z = await p.evaluate(() => window.__CPF.data()); W = want((dp) => dp === madN ? 2 : dp === khN ? 3 : 1); bad = [];
  Z.deps.forEach((x) => { const w = W[x.dp]; if (!w) { if (x.disp || x.arr) bad.push(x.dp); return; } if (!near(x.arr, w.arr) || !near(x.transit, w.transit) || x.days !== (x.dp === madN ? 2 : x.dp === khN ? 3 : 1)) bad.push(x.dp + ': ' + [x.arr, w.arr].map(Math.round).join('/')); });
  check('Arrived and In transit follow each depot\'s own transit time', bad.length === 0, bad.slice(0, 2).join(' | '));
  const after = []; for (const d of [madN, khN, qaN]) after.push(await misfit(d));
  check('now no day sells more than arrived that day, at any of the three depots (sales follow the arrivals)', after.every((x) => x === 0), after.join(' / ') + ' days');
  const qa = Z.deps.find((x) => x.dp === qaN), gone = !Z.deps.find((x) => x.dp === sp && x.net);
  const qaWant = X.byDepot[qaN].gross - X.byDepot[qaN].ret;
  check('the paired sales count at ' + qaN + ' (sell-through = net ÷ arrived there), and the sales-only name is gone', gone && qa && near(qa.net, qaWant, 0.5) && near(qa.st, qa.net / qa.arr, 1e-9), qa ? Math.round(qa.net) + ' net, ' + (qa.st * 100).toFixed(1) + '%' : '');
  const dsum = Z.deps.reduce((s, x) => ({ g: s.g + x.gross, r: s.r + x.ret, n: s.n + x.net }), { g: 0, r: 0, n: 0 });
  check('the depot rows add up to the totals; NET FLOW = arrived − net on every row', near(dsum.g, Z.T.gross, 0.5) && near(dsum.r, Z.T.ret, 0.5) && near(dsum.n, Z.T.net, 0.5) && Z.deps.every((x) => near(x.flow, x.arr - x.net, 1e-6)));

  console.log('\n5. Customers, returns, items, days');
  const cb = []; Object.keys(X.byCust).forEach((c) => { const u = Z.custs.find((x) => x.cu === c), w = X.byCust[c]; if (!u || !near(u.gross, w.gross, 0.05) || !near(u.ret, w.ret, 0.05)) cb.push(c); });
  check('by customer: gross and returns equal the generator\'s for every customer', cb.length === 0 && Object.keys(X.byCust).length > 3, Object.keys(X.byCust).length + ' customers' + (cb.length ? ' · ' + cb.slice(0, 3).join(',') : ''));
  const flagged = Z.custs.filter((x) => x.flag).map((x) => x.cu).sort(), wantF = Z.custs.filter((x) => x.gross && x.ret / x.gross >= 0.1).map((x) => x.cu).sort();
  check('customers whose returns reach 10% of gross are flagged (the Setups default), the two heavy returners among them', JSON.stringify(flagged) === JSON.stringify(wantF) && X.highReturns.every((c) => flagged.indexOf(c) >= 0), flagged.length + ' flagged');
  const ks = Z.skus.reduce((s, x) => ({ a: s.a + x.arr, n: s.n + x.net }), { a: 0, n: 0 });
  check('by item: arrived and net add up to the totals', near(ks.a, Z.T.arr, 0.5) && near(ks.n, Z.T.net, 0.5), Z.skus.length + ' items');
  await p.selectOption('#cpfDep', ''); await sleep(400); const days = await p.evaluate(() => window.__CPF.data().days);
  const run = days.length ? days[days.length - 1].run : 0, inWin = days.reduce((s, x) => ({ a: s.a + x.arr, n: s.n + x.net }), { a: 0, n: 0 });
  check('day by day: the running balance ends at arrived − net over the days in the range', near(run, inWin.a - inWin.n, 0.5) && days.every((x) => ins(x.d)), days.length + ' days');
  const xs = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })); return ['CP fulfilment — depot', 'CP fulfilment — customer', 'CP fulfilment — item', 'CP fulfilment — days'].map((s) => wb.Sheets[s] ? XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1 }).length - 1 : -1); });
  check('the full Excel report has the four CP fulfilment sheets, one line per row', xs[0] === Z.deps.length && xs[1] === Z.custs.length && xs[2] === Z.skus.length && xs[3] === days.length, xs.join(' / '));

  console.log('\n6. Reopened, phone width, errors, requests');
  await p.close(); await open(); await p.waitForFunction(() => window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(1200); await go('cp360');
  const cfg2 = await p.evaluate(() => window.__CPF.cfg()), op = await p.evaluate(() => !!document.querySelector('details.cpf-setups[open]'));
  check('reopened: the setups are kept, and the Setups box starts folded', JSON.stringify(cfg2) === JSON.stringify(cfg) && !op);
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(900); const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px the page does not scroll sideways', ov.sw <= ov.cw + 1, ov.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
