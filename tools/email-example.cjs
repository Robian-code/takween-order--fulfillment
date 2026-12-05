/* Render the Short daily email from one synthetic fixture, for a before/after comparison between two builds.
 * Run:  node tools/email-example.cjs <dashboard.html> <out-prefix>
 * Synthetic data only: the workbook, the item master with Source and the Meridian Trade file come from
 * tools/make-test-data.cjs (fixed seed). Writes <out-prefix>.html (the "Copy for email" HTML) and <out-prefix>.txt (its
 * plain text). The page pictures are left out, so the files hold text only. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('./make-test-data.cjs');
const [APP, OUT] = process.argv.slice(2);
if (!APP || !OUT) { console.error('Usage: node tools/email-example.cjs <dashboard.html> <out-prefix>'); process.exit(2); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const TD = fs.mkdtempSync(path.join(os.tmpdir(), 'of-email-')); make(TD, 15000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + path.resolve(APP)); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const load = async (f) => { await p.click('#tabs [data-page="data"]').catch(() => p.evaluate(() => document.querySelector('#tabs [data-page="data"]').click())); await sleep(800); await p.setInputFiles('#fileIn', [f]);
    for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1200); };
  await load(path.join(TD, 'compiled-data-synthetic.xlsx')); await load(path.join(TD, 'item-master-source-synthetic.csv'));
  await p.evaluate(() => document.querySelector('#tabs [data-page="data"]').click()); await sleep(900);
  await p.setInputFiles('#mtFile', [path.join(TD, 'meridian-trade-synthetic.xlsx')]); await p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 });
  await p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(800); await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1500);
  await p.evaluate(() => document.querySelector('#tabs [data-page="overview"]').click()); await sleep(1200);
  await p.click('#btnEmail'); await p.waitForSelector('#ebPrev'); await sleep(600); await p.click('input[name="ebPre"][value="short"]'); await sleep(600);
  await p.evaluate(() => { document.querySelectorAll('#modalRoot input[data-eb^="v_"]').forEach((i) => { if (i.checked) i.click(); }); }); await sleep(600);
  await p.evaluate(() => { window.__clip = null; Object.defineProperty(navigator.clipboard, 'write', { configurable: true, value: (items) => Promise.all(items.map((it) => Promise.all(it.types.map((t) => it.getType(t).then((x) => x.text()).then((x) => [t, x]))))).then((r) => { window.__clip = Object.fromEntries(r.flat()); }) }); });
  await p.click('#modalRoot .mfoot button:has-text("Copy for email")'); await p.waitForFunction(() => window.__clip, null, { timeout: 30000 });
  const clip = await p.evaluate(() => window.__clip), build = await p.evaluate(() => document.title + ' · ' + (document.querySelector('.ver,#appVer') || {}).textContent);
  fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true });
  fs.writeFileSync(OUT + '.html', '<!doctype html><meta charset="utf-8"><title>Email example (synthetic data)</title>\n<!-- ' + path.basename(APP) + ' · synthetic data from tools/make-test-data.cjs · Short daily preset, no pictures -->\n' + clip['text/html']);
  fs.writeFileSync(OUT + '.txt', clip['text/plain']);
  console.log('wrote ' + OUT + '.html and .txt · ' + build);
  await b.close(); fs.rmSync(TD, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
