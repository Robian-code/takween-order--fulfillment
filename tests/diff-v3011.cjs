/* v3.0.11 · differential test, part of G4. Run: node build.mjs && node tests/diff-v3011.cjs [html] [runs]
   Differential bug hunt: the same figure read from every surface under random filters, against sums worked out here
   from the raw rows (and the sales file read independently with SheetJS in Node). Any disagreement is a bug candidate. */
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.full.0.18.5.min.js'));
const { make } = require('../tools/make-test-data.cjs'); const os = require('os');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html')), NRUNS = process.argv[3] || 40, TD = fs.mkdtempSync(path.join(os.tmpdir(), 'of-diff-')); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const near = (a, b, tol) => Math.abs((a || 0) - (b || 0)) <= (tol == null ? Math.max(0.5, Math.abs(b || 0) * 1e-9) : tol);
(async () => {
  make(TD, 9000); fs.writeFileSync(path.join(TD, 'setup.html'), '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const sp = await ctx.newPage(); await sp.goto('file://' + path.join(TD, 'setup.html')); await sp.close();
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(900); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TD, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packing-synthetic.csv', 'customer-master-synthetic.csv', 'actual-sales-from-dispatch-synthetic.xlsx']) await load(f);
  await go('overview');
  // the sales file, read here
  const sw = XLSX.read(fs.readFileSync(path.join(TD, 'actual-sales-from-dispatch-synthetic.xlsx'))), sa = XLSX.utils.sheet_to_json(sw.Sheets[sw.SheetNames[0]], { defval: null });
  const ex = JSON.parse(fs.readFileSync(path.join(TD, 'actual-sales-from-dispatch-synthetic.expect.json'), 'utf8'));
  const fileSalesTotal = sa.reduce((s, r) => s + (+r['HO Volume-2'] || 0), 0);
  const issues = []; let checked = 0; const bug = (k, msg) => { issues.push(k + ' — ' + msg); };
  // 0. the sales file as loaded
  const s0 = await p.evaluate(() => { const S = window.__T.S; return { n: S.sales.length, ho: S.sales.reduce((a, r) => a + (r.qh || 0), 0), byCu: S.sales.reduce((o, r) => { o[r.cu] = (o[r.cu] || 0) + (r.qh || 0); return o; }, {}) }; });
  if (!near(s0.ho, fileSalesTotal, 0.5) || !near(s0.ho, ex.total, 0.5)) bug('sales load', 'loaded HO ' + s0.ho.toFixed(1) + ' vs file ' + fileSalesTotal.toFixed(1) + ' vs generator ' + ex.total.toFixed(1));
  // dimension values to sample from
  const V = await p.evaluate(() => { const S = window.__T.S, o = {}; ['p', 'c', 'ch', 'dp', 's', 'rg', 'bp'].forEach((d) => { o[d] = [...new Set(S.rows.map((r) => r[d]).filter((v) => v && v !== '(none)'))]; }); o.dates = [...new Set(S.rows.map((r) => r.d))].sort(); return o; });
  const N = +NRUNS || 40;
  for (let run = 0; run < N; run++) {
    const f = { p: [], c: [], ch: [], dp: [], s: [], rg: [], bp: [], from: '', to: '' };
    if (rnd() < .7) { const i = Math.floor(rnd() * V.dates.length), j = Math.min(V.dates.length - 1, i + Math.floor(rnd() * 20)); f.from = V.dates[i]; f.to = V.dates[j]; }
    const nd = Math.floor(rnd() * 3); for (let k = 0; k < nd; k++) { const d = ['p', 'c', 'ch', 'dp', 's', 'rg', 'bp'][Math.floor(rnd() * 7)], vals = V[d]; f[d] = [vals[Math.floor(rnd() * vals.length)]]; }
    const tag = 'run ' + run + ' ' + JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k, v]) => v && v.length)));
    const R = await p.evaluate((f) => {
      const T = window.__T, T2 = window.__T2, S = T.S; T2.applyFilters(f); const sl = T.slice(), A = T.agg(sl.rows);
      // independent sums from the raw rows
      const inF = (r) => (!f.from || r.d >= f.from) && (!f.to || r.d <= f.to) && ['p', 'c', 'ch', 'dp', 's', 'rg', 'bp'].every((d) => !f[d].length || f[d].indexOf(r[d]) >= 0);
      const SD = { p: 'p', c: 'c', ch: 'ach', dp: 'dp', s: 's', rg: 'rg', bp: 'cu' }, inS = (r) => (!f.from || r.d >= f.from) && (!f.to || r.d <= f.to) && Object.keys(SD).every((d) => !f[d].length || f[d].indexOf(r[SD[d]]) >= 0);
      const rawSa = S.sales.reduce((s, r) => s + (inS(r) ? (r.qh != null ? r.qh : 0) : 0), 0);
      const raw = { a: 0, f: 0, cdp: 0, m: 0 }; S.rows.forEach((r) => { if (!inF(r)) return; raw.a += r.a || 0; raw.f += r.f || 0; raw.cdp += r.cdp || 0; raw.m += r.m || 0; });
      // Excel
      const wb = T2.xlBuild(Object.assign(T2.xlPrefs(), { what: 'full', dims: [], raw: false })), sheet = (n) => wb.Sheets[n] ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }) : null;
      const col = (rows, name) => { if (!rows) return null; const h = rows[0], i = h.indexOf(name); if (i < 0) return null; return rows.slice(1).filter((r) => r[0] !== 'Total').reduce((s, r) => s + (typeof r[i] === 'number' ? r[i] : 0), 0); };
      const xl = {}; ['KPIs', 'By Region', 'By Category', 'By Channel', 'By Depot', 'By Size', 'Daily', 'Weekly', 'Customers', 'SKUs'].forEach((n) => { const r = sheet(n); xl[n] = r ? { a: col(r, 'Dispatch'), f: col(r, 'Daily FC') } : null; });
      const pvp = sheet('Plan vs Sales — product'), pvd = sheet('Plan vs Sales — depot');
      xl.pvp = pvp ? { a: col(pvp, 'Dispatch'), sa: col(pvp, 'Actual Sales') } : null; xl.pvd = pvd ? { a: col(pvd, 'Dispatched (received)'), sa: col(pvd, 'Sold to customers') } : null;
      // Plan vs Sales page data and the sales view
      const PV = window.__PV.data(), sv = T2.salesView();
      const svHo = sv.sales.reduce((s, r) => s + (r.qh != null ? r.qh : 0), 0);
      // Consumer Pack page with every product, no transit
      const keep = S.settings.cpf; S.settings.cpf = { scope: 'all', def: 0, transit: {}, pair: {}, ret: .1 }; const CP = window.__CPF.data(); if (keep === undefined) delete S.settings.cpf; else S.settings.cpf = keep;
      // the email
      let em = null; try { const c = T2.ebCtx(); const g = T2.ebGenerate ? T2.ebGenerate(c) : null; em = g ? (g.text || (g.res && g.res.text) || JSON.stringify(g).slice(0, 4000)) : null; } catch (e) { em = 'ERR ' + e.message; }
      return { rawSa, A: { a: A.a, f: A.f, cdp: A.cdp, m: A.m, fulfil: A.fulfil }, raw, xl, PV: { a: PV.T.a, f: PV.T.f, m: PV.T.m, cdp: PV.T.cdp, sa: PV.T.sa, prodA: PV.prod.reduce((s, x) => s + x.a, 0), depA: PV.dep.reduce((s, x) => s + x.a, 0), depSa: PV.dep.reduce((s, x) => s + x.sa, 0), custSa: PV.cust.reduce((s, x) => s + x.sa, 0) }, svHo, nSales: sv.sales.length, CP: { disp: CP.T.disp, arr: CP.T.arr }, em: em && String(em).slice(0, 3000), sl: [sl.from, sl.to] };
    }, f);
    const A = R.A;
    ['a', 'f', 'cdp', 'm'].forEach((k) => { if (!near(A[k], R.raw[k], 0.01)) bug('agg vs raw rows', tag + ' ' + k + ' ' + A[k] + ' vs ' + R.raw[k]); });
    Object.keys(R.xl).forEach((n) => { const x = R.xl[n]; if (!x) return; if (x.a != null && !near(x.a, A.a, Math.max(2, A.a * 1e-6) + (n === 'KPIs' || n.indexOf('By') === 0 ? 30 : 30))) bug('Excel ' + n + ' dispatch', tag + ' ' + Math.round(x.a) + ' vs ' + Math.round(A.a)); });
    ['a', 'f', 'm', 'cdp'].forEach((k) => { if (!near(R.PV[k], A[k], 0.5)) bug('Plan vs Sales total ' + k, tag + ' ' + R.PV[k] + ' vs ' + A[k]); });
    if (!near(R.PV.prodA, A.a, 0.5) || !near(R.PV.depA, A.a, 0.5)) bug('Plan vs Sales tables', tag + ' prod ' + R.PV.prodA + ' dep ' + R.PV.depA + ' vs ' + A.a);
    if (!near(R.PV.depSa, R.PV.sa, 0.5)) bug('Plan vs Sales depot sales', tag + ' ' + R.PV.depSa + ' vs ' + R.PV.sa);
    if (!near(R.PV.sa, R.rawSa, 0.5)) bug('Plan vs Sales: the sales side follows every slicer', tag + ' ' + Math.round(R.PV.sa) + ' vs ' + Math.round(R.rawSa));
    checked++;
    if (!near(R.CP.disp, A.a, 0.5) || !near(R.CP.arr, A.a, 0.5)) bug('360 Consumer Pack (all products, 0 days)', tag + ' disp ' + R.CP.disp + ' arr ' + R.CP.arr + ' vs ' + A.a);
    if (R.em && /^ERR/.test(R.em)) bug('email', tag + ' ' + R.em);
    if (run % 10 === 0) console.log(tag, 'dispatch', Math.round(A.a), 'sales', Math.round(R.PV.sa), 'salesView', Math.round(R.svHo), R.nSales);
  }
  const pass = issues.length === 0 && errs.length === 0;
  console.log('\n' + (issues.length ? issues.length + ' disagreements:\n  ' + [...new Set(issues)].slice(0, 60).join('\n  ') : 'no disagreements') + '\npage errors: ' + (errs.length ? errs.slice(0, 5).join(' | ') : 'none'));
  console.log('sales file HO ' + fileSalesTotal.toFixed(1) + ', generator ' + ex.total.toFixed(1) + ', loaded ' + s0.ho.toFixed(1) + ', dispatch total ' + (await p.evaluate(() => window.__T.agg(window.__T.S.rows).a)).toFixed(1));
  console.log('\n' + checked + ' random slicer combinations, 8 surfaces each'); console.log((pass ? '' : 'FAILED ') + (pass ? 1 : 0) + '/1 checks passed'); await b.close(); fs.rmSync(TD, { recursive: true, force: true }); process.exit(pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
