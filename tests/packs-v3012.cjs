/* v3.0.12 · trays from the item master's "Packs" (KG per tray), not its "Packing" (the whole pack). Synthetic data only.
 * Run:  node build.mjs && node tests/packs-v3012.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The synthetic master has your item master's layout: "Packing" = the whole pack (4×450 g → 1.8), "Packs" = one tray
 * (0.45). Every figure is worked out here from the rows and the master the generator wrote. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-packs-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) <= Math.max(0.001, Math.abs(b) * 1e-9);

(async () => {
  console.log('v3.0.12 — trays from "Packs" (KG per tray)');
  make(TMP, 9000);
  const W = JSON.parse(fs.readFileSync(path.join(TMP, 'item-master-packs-synthetic.expect.json'), 'utf8'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  await load('compiled-data-synthetic.xlsx'); await load('item-master-packs-synthetic.csv');
  // the weight per SKU, from the rows (every line here has a Weight)
  const R = await p.evaluate(() => { const o = {}; window.__T.slice().rows.forEach((r) => { if (r.k !== 'f' && r.k !== 'a') return; const x = o[r.sku] || (o[r.sku] = { desc: r.desc, wf: 0, wa: 0, nw: 0 }); if (typeof r.w !== 'number') x.nw++; if (r.k === 'f') x.wf += r.w || 0; else x.wa += r.w || 0; }); return o; });
  await go('skus');
  const attr = await p.evaluate(() => window.__TRAY.attr()), app = await p.evaluate(() => window.__TRAY.rows());
  check('with both columns in the item master, the tray weight is read from "Packs", not "Packing"', attr === 'Packs', attr);
  let bad = [], diffPack = 0, cmp = 0;
  app.forEach((x) => { const w = W[(R[x.sku] || {}).desc]; if (!w || w.packs == null || w.packs > 25 || !R[x.sku] || R[x.sku].nw) return; cmp++;
    if (w.packing !== w.packs) diffPack++;
    const tf = R[x.sku].wf / w.packs, ta = R[x.sku].wa / w.packs; if (!near(x.pack, w.packs) || !near(x.tf, tf) || !near(x.ta, ta)) bad.push(x.sku + ': ' + [x.pack, w.packs, x.ta, ta].join('/')); });
  check('every SKU: trays = finished-product weight ÷ Packs (KG per tray), including the ' + diffPack + ' where the pack holds several trays', bad.length === 0 && cmp > 20 && diffPack > 5, cmp + ' SKUs' + (bad.length ? ' · ' + bad.slice(0, 2).join(' | ') : ''));
  const ex = app.find((x) => { const w = W[(R[x.sku] || {}).desc]; return w && w.packs && w.packing === w.packs * 4; });
  if (ex) { const w = W[R[ex.sku].desc]; check('a 4-tray pack: trays are 4 × what ÷ Packing would give (the old figure was packs, a quarter of the trays)', near(ex.ta, 4 * (R[ex.sku].wa / w.packing)), ex.sku + ': ' + Math.round(ex.ta) + ' trays = 4 × ' + Math.round(R[ex.sku].wa / w.packing) + ' packs'); }
  const panel = await p.evaluate(() => (document.getElementById('trPanel') || {}).innerText || '');
  check('the panel says which column it divides by, with an example, and shows no "packs, not trays" warning', /÷ the item master['’]s “Packs” \(KG per tray/.test(panel) && !/these figures are packs, not trays/.test(panel), panel.slice(0, 160));
  const head = await p.evaluate(() => [...document.querySelectorAll('#page table.mx thead th')].map((h) => h.textContent.replace(/[▲▼]/g, '').trim()));
  check('the SKU table names the column "KG per tray"', head.includes('KG per tray'));
  const sheet = await p.evaluate(() => window.__TRAY.sheet()[0]);
  check('the Excel sheet names the item master column it used', sheet.some((h) => /KG per tray \(item master “Packs”\)/.test(h)), sheet.slice(4, 7).join(' | '));
  // 360 Consumer Pack in trays agrees
  await go('cp360'); await p.click('[data-cpfu="tray"]'); await sleep(1200);
  const Z = await p.evaluate(() => window.__CPF.data()), want = await p.evaluate((W) => { let t = 0; const s = window.__T.slice(); window.__T.S.rows.forEach((r) => { if (r.k !== 'a' || !r.a || r.c !== 'Consumer Pack' || r.d < s.from || r.d > s.to) return; const w = W[r.desc]; if (w && w.packs) t += r.w / w.packs; }); return t; }, W);
  check('360 Consumer Pack in Trays uses the same Packs: dispatched trays = Σ weight ÷ Packs', Z.UN === 'tray' && near(Z.T.disp, want), Math.round(Z.T.disp) + ' trays');
  // a master with Packing only: used, with the warning
  await load('item-master-packing-synthetic.csv'); await go('skus');
  const panel2 = await p.evaluate(() => (document.getElementById('trPanel') || {}).innerText || ''), attr2 = await p.evaluate(() => window.__TRAY.attr());
  check('a master with no "Packs" column falls back to "Packing" and warns the figures may be packs, not trays', attr2 === 'Packing' && /no “Packs” column/.test(panel2) && /these figures are packs, not trays/.test(panel2), panel2.slice(0, 200));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
