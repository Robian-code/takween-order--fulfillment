// Speed check on synthetic data only: node tools/bench.cjs <dashboard.html> <compiled-data file> [runs]
// Loads the file once, then times (median of the runs; the page caches cleared before each run, the per-row memos of the
// matching kept warm) — each figure includes what it depends on: the 360° matching (rcSlice), the delta split with the
// matching (fdCalc), the match audit with both (auSlice, v1.33+), and drawing the 360° Analysis view and the Command Center
// (v1.33+). Exits non-zero when the file does not load.
const { chromium } = require('playwright'), path = require('path');
(async () => {
  const [APP, FILE, RUNS] = process.argv.slice(2), runs = +(RUNS || 5), b = await chromium.launch(Object.assign({ args: ['--js-flags=--expose-gc'] }, process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}));
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + path.resolve(APP));
  await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'));
  await p.click('#tabs [data-page="data"]'); const t0 = Date.now(); await p.setInputFiles('#fileIn', [path.resolve(FILE)]);
  // the load ends when the rows are in; the import dialogs (if any) are confirmed as they come, without waiting for one that never comes
  for (let i = 0; i < 6; i++) { const w = await Promise.race([p.waitForSelector('#modalRoot .modal', { timeout: 120000 }).then(() => 'modal'), p.waitForFunction(() => window.__T.S.rows.length > 0 && !document.querySelector('#modalRoot .modal'), null, { timeout: 120000 }).then(() => 'ready')]).catch(() => 'timeout');
    if (w !== 'modal') break; await p.click('#modalRoot .modal .btn.pri'); await p.waitForTimeout(100); }
  const load = Date.now() - t0;
  if (!(await p.evaluate(() => window.__T.S.rows.length > 0))) { console.error('the file did not load'); await b.close(); process.exit(2); }
  const r = await p.evaluate(async (n) => { const T = window.__T, T2 = window.__T2, med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)], w = (ms) => new Promise((res) => setTimeout(res, ms));
    const ds = [...new Set(T.S.rows.map((x) => x.d))].sort(), sl = () => T.slice(), out = { rows: T.S.rows.length, from: ds[0], to: ds[ds.length - 1] }, time = (fn) => { const a = []; for (let i = 0; i < n; i++) { T2.compileFormulas(); const t = performance.now(); fn(); a.push(performance.now() - t); } return Math.round(med(a)); };
    out.rcSlice = time(() => T2.rcSlice(sl())); out.fdCalc = time(() => T2.fdCalc(sl()));
    if (T2.auSlice) out.auSlice = time(() => T2.auSlice(sl()));
    document.querySelector('#tabs [data-page="rca"]').click(); await w(1500);
    const view = async (v) => { localStorage.setItem('of_rc_view', JSON.stringify(v)); const a = []; for (let i = 0; i < n; i++) { T2.compileFormulas(); const t = performance.now(); T2.renderPage(true); a.push(performance.now() - t); await w(300); } return Math.round(med(a)); };
    out.analysisView = await view('lines'); if (T2.auSlice) out.commandCenter = await view('cc'); localStorage.setItem('of_rc_view', '"lines"');
    if (window.gc) { window.gc(); await w(200); window.gc(); } /* live memory after a full collection, the 360° caches warm */
    out.heapMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; return out; }, runs);
  r.loadMs = load; r.version = await p.evaluate(() => (document.getElementById('appVer') || {}).textContent || ''); r.errors = errs;
  console.log(JSON.stringify(r)); await b.close();
})();
