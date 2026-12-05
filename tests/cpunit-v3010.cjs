/* v3.0.10 · 360 Consumer Pack — the unit slicer: Trays, Finished product KG, HO/WR KG (synthetic data only).
 * Run:  node build.mjs && node tests/cpunit-v3010.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Every figure is worked out here from the rows and the synthetic item master's Packing values, not from the page.
 * The init script never touches localStorage (CLAUDE.md, v3.0.6). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-cpunit-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => Math.abs(a - b) <= Math.max(t || 0.05, Math.abs(b) * 1e-9);

(async () => {
  console.log('v3.0.10 — 360 Consumer Pack: Trays / Finished product KG / HO/WR KG');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IMP = path.join(TMP, 'item-master-packing-synthetic.csv'), SA = path.join(TMP, 'actual-sales-cp-transit-synthetic.xlsx');
  const PACK = JSON.parse(fs.readFileSync(path.join(TMP, 'item-master-packing-synthetic.expect.json'), 'utf8')), kgOf = (desc) => { const w = PACK[String(desc || '').trim()]; return w && w.kg > 0 ? w.kg : null; };
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  let p; const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); };
  await open();
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const unit = async (u) => { await p.click('[data-cpfu="' + u + '"]'); await sleep(900); return p.evaluate(() => window.__CPF.data()); };
  await load([XL]); await load([SA]);
  const raw = await p.evaluate(() => { const s = window.__T.slice(); return { from: s.from, to: s.to,
    rows: window.__T.S.rows.filter((r) => r.k === 'a' && r.c === 'Consumer Pack' && r.a).map((r) => [r.d, r.a, typeof r.w === 'number' ? r.w : null, r.desc]),
    sales: window.__T.S.sales.filter((r) => r.c === 'Consumer Pack').map((r) => [r.qh, r.q, r.desc]) }; });
  const ins = (d) => d >= raw.from && d <= raw.to, inR = raw.rows.filter((r) => ins(r[0]));
  const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);

  console.log('\n1. The slicer');
  await go('cp360');
  const bar = await p.evaluate(() => ({ b: [...document.querySelectorAll('.cpf-unit [data-cpfu]')].map((x) => x.textContent), on: (document.querySelector('.cpf-unit [aria-checked="true"]') || {}).textContent, meta: (document.querySelector('#page section.v .vt .meta') || {}).textContent }));
  check('three choices — Trays, Finished product KG, HO/WR KG — HO/WR KG first selected, and every exhibit says the unit', JSON.stringify(bar.b) === JSON.stringify(['Trays', 'Finished product KG', 'HO/WR KG']) && bar.on === 'HO/WR KG' && /HO\/WR KG$/.test(bar.meta), bar.meta);
  check('every CP dispatch line in the workbook has a finished-product Weight (so no line needs the yield fallback here)', raw.rows.every((r) => r[2] != null), raw.rows.length + ' lines');

  console.log('\n2. HO/WR KG (as before)');
  let Z = await p.evaluate(() => window.__CPF.data());
  check('Dispatched = Σ Volume; Gross and Returns = Σ the HO quantities', near(Z.T.disp, sum(inR, (r) => r[1])) && near(Z.T.gross, sum(raw.sales, (s) => s[0] > 0 ? s[0] : 0), 0.5) && near(Z.T.ret, sum(raw.sales, (s) => s[0] < 0 ? -s[0] : 0), 0.5), Math.round(Z.T.disp) + ' KG');

  console.log('\n3. Finished product KG');
  Z = await unit('fp');
  check('Dispatched = Σ Weight; Gross and Returns = Σ the product-KG quantities', near(Z.T.disp, sum(inR, (r) => r[2])) && near(Z.T.gross, sum(raw.sales, (s) => s[1] > 0 ? s[1] : 0), 0.5) && near(Z.T.ret, sum(raw.sales, (s) => s[1] < 0 ? -s[1] : 0), 0.5) && Z.M.fb === 0, Math.round(Z.T.disp) + ' KG');
  const fpMeta = await p.evaluate(() => document.querySelector('#page section.v .vt .meta').textContent);
  check('the choice shows on the page and in every exhibit', /Finished product KG$/.test(fpMeta) && (await p.evaluate(() => document.querySelector('.cpf-unit .on').getAttribute('data-cpfu'))) === 'fp');

  console.log('\n4. Trays — before an item master with Packing');
  Z = await unit('tray');
  const nt = await p.evaluate(() => document.querySelector('#page .cpf-tiles + .vnote').textContent);
  check('no Packing column: no tray is guessed (all 0), and the page says to load an item master with Packing', Z.T.disp === 0 && Z.T.gross === 0 && /No “Packs” \(KG per tray\) or “Packing” column/.test(nt));

  console.log('\n5. Trays — with the item master\'s Packing');
  await load([IMP]); await go('cp360'); Z = await p.evaluate(() => window.__CPF.data());
  const withP = inR.filter((r) => kgOf(r[3])), noP = raw.rows.filter((r) => !kgOf(r[3]));
  const wantDisp = sum(withP, (r) => r[2] / kgOf(r[3])), wantGross = sum(raw.sales, (s) => kgOf(s[2]) && s[1] > 0 ? s[1] / kgOf(s[2]) : 0), wantRet = sum(raw.sales, (s) => kgOf(s[2]) && s[1] < 0 ? -s[1] / kgOf(s[2]) : 0);
  check('Dispatched trays = Σ Weight ÷ Packing of each line\'s item', near(Z.T.disp, wantDisp, 0.01) && wantDisp > 0, Math.round(Z.T.disp) + ' trays (' + withP.length + ' lines)');
  check('Gross and Returns in trays = Σ product KG ÷ Packing', near(Z.T.gross, wantGross, 0.01) && near(Z.T.ret, wantRet, 0.01), Math.round(Z.T.gross) + ' / ' + Math.round(Z.T.ret) + ' trays');
  check('lines whose item has no Packing are left out and counted', Z.M.noPack === noP.length && (noP.length === 0 || /have no tray weight in the item master/.test(await p.evaluate(() => document.querySelector('#page .cpf-tiles + .vnote').textContent))), noP.length + ' dispatch lines without Packing');
  check('the ratios do not depend on a missing tray: sell-through = net ÷ arrived, return rate = returns ÷ gross', near(Z.T.st, Z.T.net / Z.T.arr, 1e-12) && near(Z.T.rr, Z.T.ret / Z.T.gross, 1e-12));
  const ds = Z.deps.reduce((s, x) => s + x.disp, 0);
  check('the depot, item and day tables add up in trays', near(ds, Z.T.disp, 0.01) && near(Z.skus.reduce((s, x) => s + x.disp, 0), Z.T.disp, 0.01) && near(Z.days.reduce((s, x) => s + x.disp, 0), Z.T.disp, 0.01));
  const xh = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), ws = wb.Sheets['CP fulfilment — depot']; return ws ? XLSX.utils.sheet_to_json(ws, { header: 1 })[0] : []; });
  check('the Excel sheets name the unit in their headers', xh.indexOf('Dispatched (Trays)') >= 0 && xh.indexOf('Net sales (Trays)') >= 0, xh.slice(2, 4).join(' | '));

  console.log('\n6. Remembered, phone width, errors, requests');
  await p.close(); await open(); await p.waitForFunction(() => window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(1200); await go('cp360');
  check('reopened, the page is still in Trays', (await p.evaluate(() => window.__CPF.unit())) === 'tray' && (await p.evaluate(() => document.querySelector('.cpf-unit .on').textContent)) === 'Trays');
  await unit('ho');
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(900); const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px the page does not scroll sideways', ov.sw <= ov.cw + 1, ov.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
