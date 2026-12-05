/* v4.0.0 · a very large load, saved compressed and opened again — synthetic data only.
 * Run:  node --max-old-space-size=8192 tools/zpack-big.cjs <dataDir> [dist/Order_Fulfillment_Dashboard.html]
 * dataDir holds the three "huge" CSVs made by tools/load-surf.cjs huge (about 1.29 million rows together).
 * Loads them, turns sign-in on and downloads the dashboard with its data (an Admin and a user limited to Orvex), opens that
 * file in a fresh browser and signs in, then takes a backup and restores it in another fresh browser. Checks the data comes
 * back character for character (SHA-256 of dataPayload()) and prints the sizes and times. Exits 1 on any failure. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const DATA = path.resolve(process.argv[2] || ''), APP = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const FILES = ['compiled-data-huge-jul.csv', 'compiled-data-huge-aug.csv', 'compiled-data-huge-sep.csv'].map((f) => path.join(DATA, f));
if (!FILES.every((f) => fs.existsSync(f))) { console.error('Make the data first: node tools/load-surf.cjs huge dist/Order_Fulfillment_Dashboard.html ' + DATA); process.exit(2); }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-zbig-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), MB = (b) => (b / 1048576).toFixed(1) + ' MB';
const ADMIN = 'Zq7#synthetic-admin', VIEW = 'Vw9#synthetic-view';
let fails = 0; const check = (name, ok, detail) => { if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
(async () => {
  console.log('Compressed save of a very large load · ' + path.basename(APP));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [];
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  async function open(file) { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + (file || APP)); await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('lgU'), null, { timeout: 300000 }); return { ctx, p }; }
  const go = async (p, pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1500); };
  const fp = (p) => p.evaluate(async () => { const j = JSON.stringify(window.__T2.dataPayload()), h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(j)); return { len: j.length, h: [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join(''), rows: window.__T.S.rows.length }; });
  const signIn = async (p, u, pw) => { await p.fill('#lgU', u); await p.fill('#lgP', pw); const t = Date.now(); await p.click('#lgBtn'); await p.waitForFunction(() => window.__T && window.__T.S.ready && window.__T.S.rows.length > 0, null, { timeout: 600000 }); return Date.now() - t; };
  const A = await open(); await go(A.p, 'data');
  let t = Date.now(); await A.p.setInputFiles('#fileIn', FILES); for (let i = 0; i < 6; i++) { const m = await A.p.waitForSelector('#modalRoot .modal', { timeout: 600000 }).catch(() => null); if (!m) break; await A.p.click('#modalRoot .modal .btn.pri'); await sleep(2000); if (!(await A.p.$('#modalRoot .modal'))) break; }
  await A.p.waitForFunction(() => window.__T.S.rows.length > 1000000, null, { timeout: 600000 }); await sleep(8000); const tLoad = Date.now() - t;
  const fA = await fp(A.p); console.log('  loaded ' + fA.rows.toLocaleString('en-US') + ' rows in ' + (tLoad / 1000).toFixed(0) + ' s · data ' + MB(fA.len));
  const orvex = await A.p.evaluate(() => window.__T.S.rows.filter((r) => r.p === 'Orvex').length);
  /* sign-in on, and the dashboard downloaded with its data */
  await go(A.p, 'data'); await A.p.click('#btnApp'); await A.p.check('input[name="dlMode"][value="data"]'); await sleep(400);
  await A.p.fill('#dlAu', 'owner'); await A.p.fill('#dlAp', ADMIN); await A.p.fill('#dlAp2', ADMIN); await A.p.fill('.rcp [data-r="u"]', 'viewer1'); await A.p.fill('.rcp [data-r="p"]', VIEW); await A.p.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  t = Date.now(); const [d1] = await Promise.all([A.p.waitForEvent('download', { timeout: 900000 }), A.p.click('#modalRoot .btn.pri')]); const tSave = Date.now() - t;
  const HT = path.join(TMP, 'with-data.html'); await d1.saveAs(HT); const hsz = fs.statSync(HT).size, was = Math.ceil(fA.len / 3) * 4 + fs.statSync(APP).size;
  check('the dashboard with ' + fA.rows.toLocaleString('en-US') + ' rows is saved into one file, compressed and encrypted', hsz < was / 5, MB(hsz) + ' (uncompressed it would be about ' + MB(was) + ', ' + (was / hsz).toFixed(1) + '× more) · written in ' + (tSave / 1000).toFixed(0) + ' s');
  const F = await open(HT); const tOpen = await signIn(F.p, 'owner', ADMIN); const fF = await fp(F.p);
  check('opened in a fresh browser and signed in: the same ' + fF.rows.toLocaleString('en-US') + ' rows, character for character', fF.h === fA.h && fF.len === fA.len, 'signed in and loaded in ' + (tOpen / 1000).toFixed(0) + ' s');
  await F.ctx.close();
  const V = await open(HT); await signIn(V.p, 'viewer1', VIEW); const vv = await V.p.evaluate(() => ({ n: window.__T.S.rows.length, other: window.__T.S.rows.filter((r) => r.p !== 'Orvex').length }));
  check('the user limited to Orvex opens every Orvex row and nothing else', vv.n === orvex && vv.other === 0, vv.n.toLocaleString('en-US') + ' rows'); await V.ctx.close();
  /* a backup, and restoring it */
  await go(A.p, 'data'); t = Date.now(); const [d2] = await Promise.all([A.p.waitForEvent('download', { timeout: 900000 }), A.p.click('#bkNow')]); const tBk = Date.now() - t;
  const BK = path.join(TMP, 'backup.json'); await d2.saveAs(BK); const bsz = fs.statSync(BK).size, bpl = JSON.parse(fs.readFileSync(BK, 'utf8'));
  check('the backup is compressed and encrypted', bpl.data.z === 'gzip' && bpl.data.enc === 1 && bsz < was / 5, MB(bsz) + ' · taken in ' + (tBk / 1000).toFixed(0) + ' s');
  await A.ctx.close();
  const R = await open(); await go(R.p, 'data'); const [fc] = await Promise.all([R.p.waitForEvent('filechooser'), R.p.click('#bkRestore')]); await Promise.all([R.p.waitForNavigation({ timeout: 600000 }), fc.setFiles(BK)]);
  await R.p.waitForSelector('#lgU', { timeout: 300000 }); const tR = await signIn(R.p, 'owner', ADMIN); const fR = await fp(R.p);
  check('restored in a fresh browser and signed in: the same rows, character for character', fR.h === fA.h, 'signed in and loaded in ' + (tR / 1000).toFixed(0) + ' s');
  check('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? '\nFAILED ' + fails : '\nZPACK BIG ALL CHECKS PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
