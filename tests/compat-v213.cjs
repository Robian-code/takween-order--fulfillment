/* v3.0.0 · data saved by v2.13.0 opens in this build (synthetic data only).
 * Run:  node build.mjs && node tests/compat-v213.cjs
 * The v2.13.0 build is tests/fixtures/Order_Fulfillment_Dashboard_v2.13.0.html (sha256 f4933bd20435…): the v2.13.0
 * source with these names, built. The test needs no outside file. v3.0.0 keeps every stored shape of v2.13.0 for ordinary files: the Trend Explorer keeps
 * its view in localStorage only, and the large-load store (47_bigstore.js) writes a record in parts only above 16 million
 * characters, reading a v2.13.0 record exactly as before.
 *   1. Browser storage: v2.13.0 loads the synthetic workbook and keeps it in the browser (IndexedDB); this build, opened
 *      next in the same browser, reads it: the same rows and totals, and the Trend Explorer opens on them.
 *   2. A dashboard saved with its data by v2.13.0 ("Download app" with data, its own writeApp): in a fresh browser this
 *      build restores it from the Data page (Restore from a backup or saved dashboard…): the same rows and totals.
 *   3. A protected dashboard (independent review, finding 9): v2.13.0 sets up sign-in with an Admin and a user limited to
 *      Orvex, which encrypts the data and writes the limited user's slice. This build, opened next in the same browser,
 *      shows the sign-in screen; the Admin signs in to the same rows and totals, and the limited user to Orvex only.
 *      The protected copy v2.13.0 downloaded is then restored in a fresh browser of this build, and both sign in again. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const { make } = require('../tools/make-test-data.cjs');
const ROOT = path.resolve(__dirname, '..'), APP = path.join(ROOT, 'dist/Order_Fulfillment_Dashboard.html'), OLD_SHA = 'f4933bd204357e4d61885ab566c9b786fff5d1f4292a752f5e47ea13010333c3';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-compat-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const totals = (p) => p.evaluate(() => { const T = window.__T, m = T.agg(T.S.rows); return { n: T.S.rows.length, a: m.a, f: m.f, cdp: m.cdp, m: m.m, fulfil: m.fulfil, attain: m.attain, fcacc: m.fcacc, short: m.V.SHORT, over: m.V.OVER }; });
const ready = (p) => p.waitForFunction(() => (window.__T && document.getElementById('loading').classList.contains('hidden')) || document.querySelector('#loginRoot .login'), null, { timeout: 60000 });
(async () => {
  const oldHtml = fs.readFileSync(path.join(ROOT, 'tests/fixtures/Order_Fulfillment_Dashboard_v2.13.0.html'));
  const D213 = path.join(TMP, 'v2.13.0'), D300 = path.join(TMP, 'v3.0.0'); fs.mkdirSync(D213); fs.mkdirSync(D300);
  fs.writeFileSync(path.join(D213, 'Order_Fulfillment_Dashboard.html'), oldHtml); fs.copyFileSync(APP, path.join(D300, 'Order_Fulfillment_Dashboard.html'));
  console.log('Data saved by v2.13.0, opened in this build (' + JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version + ')');
  check('the v2.13.0 build is the kept file (sha256 f4933bd20435…), tests/fixtures/Order_Fulfillment_Dashboard_v2.13.0.html', crypto.createHash('sha256').update(oldHtml).digest('hex') === OLD_SHA);
  make(TMP, 15000); const XL = path.join(TMP, 'compiled-data-synthetic.xlsx');
  const opt = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
  // 1. browser storage, one browser profile for both versions
  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'profile'), Object.assign({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }, opt)), p = ctx.pages()[0] || await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + path.join(D213, 'Order_Fulfillment_Dashboard.html')); await ready(p);
  const vOld = await p.evaluate(() => (document.querySelector('.ver,#appVer') || {}).textContent || document.title);
  await p.click('#tabs [data-page="data"]'); await sleep(600); await p.setInputFiles('#fileIn', [XL]);
  for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; }
  await sleep(2500); const t0 = await totals(p);
  check('v2.13.0 loads the synthetic workbook and keeps it in the browser', /2\.13\.0/.test(vOld) && t0.n > 20000, vOld + ' · ' + t0.n + ' rows');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => window.__T2.writeApp('open', true, null, null))]);
  const saved = path.join(TMP, 'saved-by-v2.13.0.html'); fs.copyFileSync(await dl.path(), saved); const savedTxt = fs.readFileSync(saved, 'utf8');
  check('v2.13.0 saves a dashboard file with its data inside (its own “Download app” with data)', /id="embedded-data"[^>]*>\{/.test(savedTxt) && /2\.13\.0/.test(savedTxt), dl.suggestedFilename());
  await p.goto('file://' + path.join(D300, 'Order_Fulfillment_Dashboard.html')); await ready(p); await sleep(1500);
  const vNew = await p.evaluate(() => (document.querySelector('.ver,#appVer') || {}).textContent || document.title), t1 = await totals(p);
  check('this build, opened next in the same browser, reads the data v2.13.0 stored: the same rows and the same totals (dispatch, Daily FC, CDP, Monthly FC, fulfillment, attainment, FC accuracy, shortfall, oversupply)', JSON.stringify(t1) === JSON.stringify(t0), vNew + ' · ' + t1.n + ' rows');
  await p.click('#tabs [data-page="trendx"]'); await sleep(1500);
  const tx = await p.evaluate(() => { const M = window.__TRX && window.__TRX.model(); return M ? { fulfil: M.C.total.fulfil, n: M.sl.rows.length } : null; });
  check('the Trend Explorer opens on that data, with the same fulfillment', tx && Math.abs(tx.fulfil - t0.fulfil) < 1e-12, JSON.stringify(tx));
  check('no console errors in either version', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
  // 2. the dashboard saved by v2.13.0, restored in a fresh browser
  const b = await chromium.launch(opt), c2 = await b.newContext({ viewport: { width: 1440, height: 900 } }), q = await c2.newPage(), errs2 = [];
  q.on('pageerror', (e) => errs2.push('pageerror: ' + e.message)); q.on('console', (m) => { if (m.type() === 'error') errs2.push(m.text()); });
  await q.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await q.goto('file://' + path.join(D300, 'Order_Fulfillment_Dashboard.html')); await ready(q);
  const empty = await q.evaluate(() => window.__T.S.rows.length);
  await q.click('#tabs [data-page="data"]'); await sleep(900); q.once('dialog', (d) => d.accept());
  const [fc] = await Promise.all([q.waitForEvent('filechooser'), q.click('#bkRestore')]); await fc.setFiles(saved);
  await q.waitForEvent('load', { timeout: 30000 }).catch(() => {}); await ready(q); await sleep(1500);
  const t2 = await totals(q);
  check('a fresh browser of this build restores the dashboard saved by v2.13.0 (Data page → Restore from a backup or saved dashboard): the same rows and totals', empty === 0 && JSON.stringify(t2) === JSON.stringify(t0), t2.n + ' rows');
  check('no console errors in the restore', errs2.length === 0, errs2.slice(0, 3).join(' | '));
  // 3. a protected dashboard written by v2.13.0: its encrypted data and its limited user's slice, read by this build
  const signIn = async (pg, u, pw) => { await pg.fill('#lgU', u); await pg.fill('#lgP', pw); await pg.click('#lgBtn'); await pg.waitForFunction(() => window.__T && window.__T.S.ready && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await sleep(1500); };
  const ctx3 = await chromium.launchPersistentContext(path.join(TMP, 'profile-3'), Object.assign({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }, opt)), r = ctx3.pages()[0] || await ctx3.newPage(), errs3 = [];
  r.on('pageerror', (e) => errs3.push('pageerror: ' + e.message)); r.on('console', (m) => { if (m.type() === 'error') errs3.push(m.text()); }); r.on('dialog', (d) => d.accept());
  await r.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await r.goto('file://' + path.join(D213, 'Order_Fulfillment_Dashboard.html')); await ready(r);
  await r.click('#tabs [data-page="data"]'); await sleep(600); await r.setInputFiles('#fileIn', [XL]);
  for (let i = 0; i < 4; i++) { const m = await r.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await r.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await r.$('#modalRoot .modal'))) break; }
  await sleep(2500); const orvex0 = await r.evaluate(() => { const T = window.__T, R = T.S.rows.filter((x) => x.p === 'Orvex'), m = T.agg(R); return { n: R.length, a: m.a, f: m.f, fulfil: m.fulfil }; });
  await r.click('#btnApp'); await r.check('input[name="dlMode"][value="data"]'); await sleep(300);
  await r.fill('#dlAu', 'ayoub'); await r.fill('#dlAp', 'Admin#2026x'); await r.fill('#dlAp2', 'Admin#2026x'); await r.fill('.rcp [data-r="u"]', 'viewer1'); await r.fill('.rcp [data-r="p"]', 'Viewer#2026');
  await r.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  const [dl3] = await Promise.all([r.waitForEvent('download', { timeout: 60000 }), r.click('#modalRoot .btn.pri')]); const prot = path.join(TMP, 'protected-by-v2.13.0.html'); fs.copyFileSync(await dl3.path(), prot); await sleep(3000);
  const st3 = await r.evaluate(() => new Promise((res) => { const rq = indexedDB.open('of_dashboard_v1', 1); rq.onsuccess = () => { const st = rq.result.transaction('kv', 'readonly').objectStore('kv'), a = st.get('data'), b = st.get('scoped'); b.onsuccess = () => res({ prot: window.__T.S.protected, enc: a.result && a.result.enc, ct: a.result && typeof a.result.ct === 'string' && a.result.ct.length, slices: b.result ? Object.keys(b.result).length : 0 }); }; }));
  check('v2.13.0 protects the dashboard (an Admin and a user limited to Orvex): its browser copy is encrypted and holds the limited user’s slice', st3.prot && st3.enc === 1 && st3.ct > 100000 && st3.slices === 1 && /2\.13\.0/.test(fs.readFileSync(prot, 'utf8')), 'ciphertext ' + st3.ct + ' characters · ' + st3.slices + ' slice');
  await r.goto('file://' + path.join(D300, 'Order_Fulfillment_Dashboard.html')); await ready(r); const lg3 = !!(await r.$('#lgU')); await signIn(r, 'ayoub', 'Admin#2026x'); const t3 = await totals(r);
  check('this build, opened next in the same browser, asks for sign-in, and the Admin signs in to the data v2.13.0 encrypted: the same rows and totals', lg3 && JSON.stringify(t3) === JSON.stringify(t0), t3.n + ' rows');
  await r.evaluate(() => document.getElementById('btnLock').click()); await sleep(900); await signIn(r, 'viewer1', 'Viewer#2026');
  const v3 = await r.evaluate(() => { const T = window.__T, m = T.agg(T.S.rows); return { n: T.S.rows.length, a: m.a, f: m.f, fulfil: m.fulfil, prods: [...new Set(T.S.rows.map((x) => x.p))].join() }; });
  check('the limited user signs in to the slice v2.13.0 wrote: Orvex only, with the Orvex totals', v3.prods === 'Orvex' && v3.n === orvex0.n && v3.a === orvex0.a && v3.f === orvex0.f && v3.fulfil === orvex0.fulfil, v3.n + ' rows · ' + v3.prods);
  check('no console errors with the protected data', errs3.length === 0, errs3.slice(0, 3).join(' | ')); await ctx3.close();
  const c4 = await b.newContext({ viewport: { width: 1440, height: 900 } }), w = await c4.newPage(), errs4 = [];
  w.on('pageerror', (e) => errs4.push('pageerror: ' + e.message)); w.on('console', (m) => { if (m.type() === 'error') errs4.push(m.text()); }); w.on('dialog', (d) => d.accept());
  await w.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await w.goto('file://' + path.join(D300, 'Order_Fulfillment_Dashboard.html')); await ready(w); await w.click('#tabs [data-page="data"]'); await sleep(900);
  const [fc4] = await Promise.all([w.waitForEvent('filechooser'), w.click('#bkRestore')]); await fc4.setFiles(prot);
  await w.waitForEvent('load', { timeout: 30000 }).catch(() => {}); await ready(w); await sleep(1500); const lg4 = !!(await w.$('#lgU'));
  if (lg4) await signIn(w, 'ayoub', 'Admin#2026x'); const t4 = await totals(w);
  check('a fresh browser of this build restores the protected copy v2.13.0 downloaded: it asks for sign-in and the Admin sees the same rows and totals', lg4 && JSON.stringify(t4) === JSON.stringify(t0), t4.n + ' rows');
  await w.evaluate(() => document.getElementById('btnLock').click()); await sleep(900); await signIn(w, 'viewer1', 'Viewer#2026'); const v4 = await w.evaluate(() => ({ n: window.__T.S.rows.length, prods: [...new Set(window.__T.S.rows.map((x) => x.p))].join() }));
  check('and the limited user signs in to Orvex only there too', v4.prods === 'Orvex' && v4.n === orvex0.n, v4.n + ' rows · ' + v4.prods);
  check('no console errors in the protected restore', errs4.length === 0, errs4.slice(0, 3).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (n - fails) + '/' + n + ' compatibility checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
