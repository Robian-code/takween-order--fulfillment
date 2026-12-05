/* v3.0.6 · a large Actual Sales workbook (the Meridian layout, over 150 MB of cells) loads as Sales actual (synthetic data only).
 * Run:  node build.mjs && node tests/sales-v306.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The user's Actual Sales file was refused with "No table with a header row was found in this workbook (… MB of cells)":
 * above 150 MB of cells the dashboard reads a workbook piece by piece, and that reader only accepted a Compiled Data
 * sheet, so a large sales file never reached the Sales column matching. Reproduced on v3.0.5 with a synthetic look-alike
 * of 158 MB of cells. Every step goes through the Data page (or the Meridian box) as a person takes it; the test hooks are
 * used to read state and, where said, to lower the size limit so a small file takes the large reader's path.
 * Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
global.self = global;
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
const { make } = require('../tools/make-test-data.cjs');
const { makeActualSales } = require('../tools/make-meridian.cjs'), { fastXlsx } = require('../tools/fast-xlsx.cjs'), B = require('../tools/make-builder-files.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-sales306-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OPT = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-9);
let browser; const allErr = [], allReq = [];
async function boot(lower) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  p.on('pageerror', (e) => allErr.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') allErr.push(m.text()); }); p.on('dialog', (d) => d.accept());
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) allReq.push(r.url()); });
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  if (lower) await p.evaluate((v) => window.__BX.limits(v, v), lower === true ? 1000000 : lower);
  p.seen = []; await p.exposeFunction('__note', (t) => { if (p.seen[p.seen.length - 1] !== t) p.seen.push(t); });
  await p.evaluate(() => { const b = document.getElementById('syncbar'); new MutationObserver(() => { if (!b.classList.contains('hidden')) window.__note(b.textContent.trim().slice(0, 120)); }).observe(b, { subtree: true, childList: true, characterData: true, attributes: true }); });
  return { ctx, p };
}
const go = async (p, pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1100); };
/* the column matching: each dashboard field and the column chosen for it */
const matched = (p) => p.evaluate(() => { const o = {}; document.querySelectorAll('#modalRoot [data-fk]').forEach((s) => { o[s.getAttribute('data-fk')] = s.value === '' ? '' : s.options[s.selectedIndex].text.trim(); }); return o; });
/* a sales file through the Data page: match the columns, continue, load */
async function salesLoad(p, file, timeout) {
  await go(p, 'data'); const t0 = Date.now(); await p.setInputFiles('#fileIn', [file]);
  const m = await p.waitForSelector('#modalRoot .modal [data-fk]', { timeout: timeout || 30000 }).catch(() => null); const tMatch = (Date.now() - t0) / 1000;
  if (!m) { const t = await p.evaluate(() => { const x = document.querySelector('#modalRoot .modal'); return x ? x.innerText.replace(/\s+/g, ' ') : ''; }); return { ok: false, text: t, tMatch }; }
  const map = await matched(p), head = await p.evaluate(() => document.querySelector('#modalRoot .modal .note-box').textContent.replace(/\s+/g, ' '));
  await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .modal #gAct, #modalRoot .modal .btn.pri', { timeout: timeout || 30000 }); await sleep(700);
  const review = await p.evaluate(() => document.querySelector('#modalRoot .modal').innerText.replace(/\s+/g, ' '));
  await p.click('#modalRoot .modal .btn.pri');
  await p.waitForFunction(() => !document.querySelector('#modalRoot .modal') && window.__T.S.sales.length > 0, null, { timeout: timeout || 30000 }); await sleep(800);
  return { ok: true, map, head, review, tMatch, tAll: (Date.now() - t0) / 1000 };
}
const salesState = (p) => p.evaluate(() => { const L = window.__T.S.sales, F = ['d', 'p', 'c', 's', 'sku', 'desc', 'dp', 'ach', 'cu', 'cun', 'rg', 'sp', 'inv', 'q', 'val', 'qh'];
  let q = 0, qh = 0, v = 0, from = null, to = null; const cu = new Set(), byCh = {}, byP = {};
  L.forEach((r) => { q += r.q || 0; qh += r.qh || 0; v += r.val || 0; cu.add(r.cu); if (!from || r.d < from) from = r.d; if (!to || r.d > to) to = r.d; byCh[r.ach] = (byCh[r.ach] || 0) + (r.q || 0); byP[r.p] = (byP[r.p] || 0) + (r.q || 0); });
  return { n: L.length, q, qh, v, customers: cu.size, from, to, byCh, byP, json: JSON.stringify(L.map((r) => F.map((k) => r[k])).sort()) }; });

(async () => {
  console.log('v3.0.6 — a large Actual Sales workbook loads as Sales actual');
  make(TMP, 9000);
  const SMALL = path.join(TMP, 'actual-sales-synthetic.xlsx'), EX = JSON.parse(fs.readFileSync(path.join(TMP, 'actual-sales-synthetic.expect.json'), 'utf8'));
  const BIG = path.join(TMP, 'actual-sales-big-synthetic.xlsx'), AB = makeActualSales({ n: 92000, seed: 20261107 }), zb = fastXlsx(BIG, AB.aoa, 'data'), EXB = AB.expect; AB.aoa.length = 0;
  const bigMB = zb.sheetBytes / 1048576;
  browser = await chromium.launch(OPT);

  console.log('\n1. The Actual Sales layout through the ordinary reader (a file under the size limit)');
  const A = await boot(false), ra = await salesLoad(A.p, SMALL), sa = await salesState(A.p);
  const want = { date: 'Invoice Date', qtyho: 'HO Volume-2', qty: 'Weight', channel: 'Channel Major-2', custcode: 'Customer', custname: 'Customer Name', territory: 'Terrotory', product: 'Product-2', sku: 'Item 2', desc: 'Item Description 2', cat: 'Frzn/Frsh', cptype: 'CP/ Types', size: 'HO Size', value: 'Amount -SAR 2', region: 'Channel Region-2', sp: 'RSM', inv: 'Invoice Number' };
  const off = Object.keys(want).filter((k) => ra.map && ra.map[k] !== want[k]);
  check('the 56 columns are matched by themselves: date = Invoice Date, quantity = Weight, HO quantity = HO Volume-2, channel = Channel Major-2, customer, product = Product-2, item, size, value, region, territory, invoice', ra.ok && off.length === 0, off.map((k) => k + '=' + ra.map[k]).join(', ') || 'all 17 as expected');
  check('every usable line is loaded, at the generator\'s totals: lines, product KG, HO KG, value, customers, first and last day', sa.n === EX.kept && near(sa.q, EX.qty) && near(sa.qh, EX.qtyHo) && near(sa.v, EX.value) && sa.customers === EX.customers && sa.from === EX.from && sa.to === EX.to,
    sa.n + ' of ' + EX.read + ' lines · ' + sa.q.toFixed(1) + ' KG');
  check('the line with no invoice date and the line with no weight are skipped and said; credits are kept as returns', /1 rows skipped: unreadable date/.test(ra.review) && /1 rows skipped: no quantity/.test(ra.review) && new RegExp(EX.returns + ' rows have negative quantities').test(ra.review), (ra.review.match(/\d+ rows (skipped|have negative)[^.]*/g) || []).join(' · '));
  check('KG by channel and by product equal the generator\'s', Object.keys(EX.byChannel).length >= 6 && Object.keys(EX.byProduct).every((k) => near(sa.byP[k] || 0, EX.byProduct[k])) && near(Object.values(sa.byCh).reduce((a, b) => a + b, 0), EX.qty),
    Object.keys(sa.byP).sort().join(', '));
  await A.ctx.close();

  console.log('\n2. The same file through the piece-by-piece reader (size limit lowered): it reached "No table with a header row" before v3.0.6');
  const L = await boot(true), rl = await salesLoad(L.p, SMALL), sl = await salesState(L.p);
  check('it goes through the large reader and on to the Sales column matching, matched the same way', rl.ok && L.p.seen.some((t) => /a large Excel sheet/.test(t)) && JSON.stringify(rl.map) === JSON.stringify(ra.map), rl.ok ? (L.p.seen.filter((t) => /large Excel/.test(t))[0] || 'no progress line') : rl.text.slice(0, 160));
  check('it loads exactly the same sales lines as the ordinary reader, field by field', sl.n === sa.n && sl.json === sa.json, sl.n + ' lines');
  await L.ctx.close();

  console.log('\n3. A workbook as large as yours: ' + bigMB.toFixed(0) + ' MB of cells, ' + (92000).toLocaleString('en-US') + ' rows, with the normal size limit');
  const G = await boot(false), rg = await salesLoad(G.p, BIG, 600000), sg = await salesState(G.p);
  check('it is read piece by piece and reaches the Sales column matching (not "No table with a header row")', rg.ok && bigMB > 150 && G.p.seen.some((t) => /a large Excel sheet/.test(t)) && /92,000 rows/.test(rg.head), rg.ok ? rg.tMatch.toFixed(1) + ' s to the matching · ' + rg.head.replace(/actual-sales[^ ]*/, '<file>').slice(0, 70) : rg.text.slice(0, 200));
  check('every usable line is loaded at the generator\'s totals', rg.ok && sg.n === EXB.kept && near(sg.q, EXB.qty) && near(sg.qh, EXB.qtyHo) && sg.customers === EXB.customers && sg.from === EXB.from && sg.to === EXB.to, sg.n.toLocaleString('en-US') + ' lines · ' + (rg.tAll || 0).toFixed(1) + ' s from choosing the file to loaded');
  await go(G.p, 'sales'); const sp = await G.p.evaluate(() => ({ h: (document.querySelector('#page h1, #page h2') || {}).textContent || '', t: document.getElementById('page').innerText.length }));
  check('the Sales Executive page opens on them', sp.t > 500, sp.h.trim().slice(0, 60));
  await G.ctx.close();

  console.log('\n4. The Meridian box reads a large file the same way (size limit lowered)');
  const MTS = path.join(TMP, 'meridian-species-synthetic.xlsx');
  const mtLoad = async (lower) => { const M = await boot(lower); await go(M.p, 'data'); await M.p.setInputFiles('#mtFile', [MTS]);
    const ok = await M.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }).then(() => true, () => false);
    const prod = ok ? await M.p.evaluate(() => { const s = document.querySelector('#modalRoot [data-mtk="product"]'); return s && s.value !== '' ? s.options[s.selectedIndex].text.trim() : ''; }) : '';
    if (ok) { await M.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2400); }
    const rows = await M.p.evaluate(() => { const S = window.__T.S; return S.mt ? JSON.stringify(S.mt.rows.map((r) => [r.d, r.p, r.kg, r.cu, r.sg, r.dr, r.bad || ''])) : ''; });
    const seen = M.p.seen.slice(); await M.ctx.close(); return { ok, prod, rows, seen }; };
  const m0 = await mtLoad(false), m1 = await mtLoad(20000); /* the Meridian test file is small: a 20 KB limit sends it down the large reader's path */
  check('the Meridian file goes through the large reader to its column matching, Product-2 matched', m1.ok && m1.prod === 'Product-2' && m1.seen.some((t) => /a large Excel sheet/.test(t)), m1.ok ? 'Product = ' + m1.prod + ' · ' + (m1.seen.filter((t) => /large Excel/.test(t))[0] || 'no progress line') : 'no matching dialog');
  check('and gives the same Meridian lines as the ordinary reader', m0.ok && m1.rows && m1.rows === m0.rows && JSON.parse(m0.rows).length > 0, (m0.rows ? JSON.parse(m0.rows).length : 0) + ' lines');

  console.log('\n5. What the large reader still refuses, and what it still recognises');
  const R = await boot(true), modalText = async (file) => { await go(R.p, 'data'); await R.p.setInputFiles('#fileIn', [file]); await R.p.waitForSelector('#modalRoot .modal', { timeout: 30000 }); await sleep(400);
    const t = await R.p.evaluate(() => document.querySelector('#modalRoot .modal').innerText.replace(/\s+/g, ' ')); await R.p.keyboard.press('Escape'); await sleep(400); if (await R.p.$('#modalRoot .modal')) await R.p.click('#modalRoot .modal .mclose, #modalRoot .modal button:has-text("Cancel")').catch(() => {}); await sleep(300); return t; };
  const NUM = path.join(TMP, 'numbers-only-synthetic.xlsx'), numAoa = []; for (let i = 0; i < 40000; i++) numAoa.push([i, i * 2, i * 3, i % 7]); fastXlsx(NUM, numAoa, 'Sheet1');
  const tNum = await modalText(NUM);
  check('a large workbook with no header row anywhere is still refused, with the same words', /No table with a header row was found in this workbook/.test(tNum) && !(await R.p.$('#modalRoot [data-fk]')), tNum.match(/No table[^.]*\./) ? tNum.match(/No table[^.]*\./)[0] : tNum.slice(0, 120));
  const TWO = path.join(TMP, 'two-sheets-synthetic.xlsx'), wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([['Note', 'Owner', 'Status'], ['Invented note', 'Nobody', 'Open']]), 'Notes');
  XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(makeActualSales({ n: 400, seed: 7 }).aoa), 'data'); fs.writeFileSync(TWO, XLSX.write(wb2, { type: 'buffer', bookType: 'xlsx', compression: true }));
  await go(R.p, 'data'); await R.p.setInputFiles('#fileIn', [TWO]); await R.p.waitForSelector('#modalRoot .modal [data-fk]', { timeout: 30000 }); const h2 = await R.p.evaluate(() => document.querySelector('#modalRoot .modal .note-box').textContent);
  check('with two tables, the large reader takes the larger, as the ordinary one does', /sheet “data” · 400 rows/.test(h2), h2.replace(/\s+/g, ' ').replace(/two-sheets[^ ]*/, '<file>').slice(0, 80));
  await R.p.keyboard.press('Escape'); await sleep(500); if (await R.p.$('#modalRoot .modal')) await R.p.click('#modalRoot .modal button:has-text("Cancel")').catch(() => {}); await sleep(400);
  const M = B.read(path.join(TMP, 'compiled-data-synthetic.xlsx')), FC = path.join(TMP, 'forecast-week-synthetic.xlsx'); fs.writeFileSync(FC, B.forecastWeek(M, '2026-09-05'));
  const tFc = await modalText(FC);
  check('a weekly forecast dropped in "Load data" is still pointed to the Compiled Data builder', /weekly forecast/i.test(tFc) && /builder/i.test(tFc), (tFc.match(/This is a weekly forecast[^.]*\./) || [tFc.slice(0, 100)])[0]);
  await R.ctx.close();

  console.log('\n6. Nothing else');
  check('no page errors anywhere in this test', allErr.length === 0, allErr.slice(0, 3).join(' | '));
  check('no request left the machine', allReq.length === 0, allReq.slice(0, 3).join(' '));

  await browser.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed');
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); try { await browser.close(); } catch (x) {} process.exit(1); });
