/* v3.0.17 · Orvex / Lumora buttons on "Fulfillment and its delta, MECE" (they set the main Product slicer), and
 * Region beside Channel in the master cleaning tool's Customer grouping. Synthetic data only.
 * Run:  node build.mjs && node tests/v3017.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The password box's stand-in (v3.0.17) is checked in tests/remember-v302.cjs. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v3017-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

(async () => {
  console.log('v3.0.17 — MECE product buttons, Region in Customer grouping');
  make(TMP, 9000);
  /* a customer master without its region column, and one that calls it "Region" */
  const cmL = fs.readFileSync(path.join(TMP, 'customer-master-synthetic.csv'), 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).map((l) => l.split(','));
  const ri = cmL[0].findIndex((h) => /^channel region$/i.test(h.trim()));
  fs.writeFileSync(path.join(TMP, 'customer-master-noregion.csv'), cmL.map((r) => r.filter((x, i) => i !== ri).join(',')).join('\r\n'));
  fs.writeFileSync(path.join(TMP, 'customer-master-region.csv'), cmL.map((r, k) => k ? r.join(',') : r.map((h, i) => (i === ri ? 'Region' : h)).join(',')).join('\r\n'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv']) await load(f);

  console.log('\n1. “Fulfillment and its delta, MECE”: Orvex / Lumora');
  const ex = () => p.evaluate(() => { const sec = [...document.querySelectorAll('#page section.v')].find((s) => /^Fulfillment and its delta, MECE/.test((s.querySelector('.vt h3') || {}).textContent || '')); if (!sec) return null;
    const D = window.__T2.fdCalc(window.__T.slice());
    return { btns: [...sec.querySelectorAll('.fd-prod button')].map((b) => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')), shown: (sec.querySelector('.fd-big b') || {}).textContent, want: (Math.round(D.fulfil * 1000) / 10).toFixed(1) + '%', p: window.__T.S.f.p.slice(), inHead: !!sec.querySelector('.vt > .fd-prod') }; });
  await go('overview'); const e0 = await ex();
  check('Overview: the exhibit head carries All · Orvex · Lumora, “All” on while no product is picked', e0 && e0.inHead && e0.btns.join('|') === 'All*|Orvex|Lumora' && e0.shown === e0.want, e0 && e0.btns.join(' '));
  await p.click('#page .fd-prod [data-fdp="Orvex"]'); await sleep(1500); const e1 = await ex();
  const kpi = await p.evaluate(() => { const m = window.__T.agg(window.__T.slice().rows); return { want: (Math.round(m.fulfil * 1000) / 10).toFixed(1) + '%', chip: (document.getElementById('chips') || {}).textContent || '', dd: (document.querySelector('#slicebar .dd[data-dim="p"]') || {}).textContent || '' }; });
  check('Orvex: the main Product slicer is set to Orvex, the button lights, the exhibit shows Orvex’s Fulfillment', e1.p.join() === 'Orvex' && e1.btns.join('|') === 'All|Orvex*|Lumora' && e1.shown === e1.want && e1.shown === kpi.want, `${e1.shown} · slicer ${e1.p.join()}`);
  check('the slicer bar shows it too (the main filter reflects the button)', /Orvex/.test(kpi.dd + kpi.chip), (kpi.dd || kpi.chip).trim().slice(0, 60));
  await p.evaluate(() => window.__T2.applyFilters({ p: ['Lumora'] })); await sleep(1500); const e2 = await ex();
  check('Lumora picked in the main slicer lights the Lumora button, and the exhibit follows', e2.btns.join('|') === 'All|Orvex|Lumora*' && e2.shown === e2.want && e2.shown !== e1.shown, e2.shown);
  await p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex', 'Lumora'] })); await sleep(1500); const e3 = await ex();
  check('both products picked in the slicer: no single button is on', e3.btns.every((x) => !x.endsWith('*')), e3.btns.join(' '));
  await p.click('#page .fd-prod [data-fdp=""]'); await sleep(1500); const e4 = await ex();
  check('“All” clears the Product slicer', e4.p.length === 0 && e4.btns[0] === 'All*' && e4.shown === e0.shown, e4.shown);
  await go('rca'); const e5 = await ex();
  check('Fulfillment 360° shows the same buttons on the same exhibit', e5 && e5.btns.join('|') === 'All*|Orvex|Lumora', e5 && e5.btns.join(' '));
  await p.click('#page .fd-prod [data-fdp="Lumora"]'); await sleep(1500); const e6 = await ex();
  check('…and they set the same slicer there', e6.p.join() === 'Lumora' && e6.shown === e6.want, e6.shown);
  await p.evaluate(() => window.__T2.applyFilters({ p: [] })); await sleep(800);

  console.log('\n2. Customer grouping: Region beside Channel');
  const tool = async () => { await go('data'); await p.evaluate(() => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const c = document.querySelector('[data-mctab="cust"]'); if (c) c.click(); }); await sleep(700);
    return p.evaluate(() => ({ heads: [...document.querySelectorAll('.mcl-cust thead th')].map((t) => t.textContent), titles: [...document.querySelectorAll('.mcl-cust thead th')].map((t) => t.title || ''), cc: (() => { const c = window.__MW && window.__T.S.cm ? null : null; return c; })() })); };
  const t0 = await tool();
  check('with a master that has “Channel Region”: the columns are headed Channel and Region (the master’s names in the tooltip)', t0.heads.includes('Channel') && t0.heads.includes('Region') && t0.titles.some((x) => /Channel Region/.test(x)), t0.heads.slice(5).join(', '));
  await load('customer-master-region.csv'); const t1 = await tool();
  const rg1 = await p.evaluate(() => { const S = window.__T.S; return [...new Set(S.rows.filter((r) => r.k === 'a').map((r) => r.rg))].sort(); });
  check('a master that calls the column just “Region” is recognised as its region column (not the stand-in), and the master’s region reaches the lines', t1.heads.includes('Region') && !t1.titles.some((x) => /no Region column/.test(x)) && rg1.length >= 1, rg1.join(', '));
  await load('customer-master-noregion.csv'); const t2 = await tool();
  check('a master with no region column still gets a Region column (filled from the files)', t2.heads.includes('Region') && t2.titles.some((x) => /no Region column/.test(x)), t2.heads.slice(5).join(', '));
  /* tag one customer to International Sales through the tool */
  const tgt = await p.evaluate(() => { const S = window.__T.S, by = {}; S.rows.forEach((r) => { if ((r.k === 'a' || r.k === 'f') && r.bp && r.bp !== '(none)' && r.rg === 'KSA Sales') by[r.bp] = (by[r.bp] || 0) + (r.a || 0) + (r.f || 0); }); return Object.keys(by).sort((a, b) => by[b] - by[a])[0]; });
  await p.selectOption('#mcF', 'all'); await sleep(500); await p.fill('#mcQ', tgt); await p.dispatchEvent('#mcQ', 'input'); await sleep(700);
  const j = await p.evaluate(() => [...document.querySelectorAll('.mcl-cust thead th')].map((t) => t.textContent).indexOf('Region') - 5 + (document.getElementById('mcTickAll') ? 0 : 1));
  const before = await p.evaluate((c) => { const S = window.__T.S, m = window.__T.agg(S.rows.filter((r) => r.rg === 'International Sales')); return { intl: m.a || 0, cust: S.rows.filter((r) => window.__T2.cmUsed && r.bp && r.k === 'a').filter((r) => r.bp === c || r.bp.indexOf(c) >= 0).reduce((s, r) => s + (r.a || 0), 0) }; }, tgt);
  const cell = `.mcl-cust tr[data-mccode] input.mcCell[data-mcj="${j}"]`;
  const okCell = await p.$(cell); if (okCell) { await p.fill(cell, 'International Sales'); await p.dispatchEvent(cell, 'input'); await p.dispatchEvent(cell, 'change'); await sleep(300); await p.click('#mcSave'); await sleep(2500); }
  const after = await p.evaluate((c) => { const S = window.__T.S; const mine = S.rows.filter((r) => (r.k === 'a' || r.k === 'f') && r.bp && window.__T2.cmUsed && (r.bp === c)); return { rgs: [...new Set(mine.map((r) => r.rg))], n: mine.length, intl: window.__T.agg(S.rows.filter((r) => r.rg === 'International Sales')).a || 0, st: JSON.parse(JSON.stringify(S.mclean || {})) }; }, tgt);
  check('tagging a customer to “International Sales” in the Region column moves its Daily FC and Dispatch lines to that Region in every report', !!okCell && after.n > 0 && after.rgs.join() === 'International Sales' && after.intl > before.intl, `${tgt}: ${after.n} lines → ${after.rgs.join()}; International Sales dispatch ${Math.round(before.intl)} → ${Math.round(after.intl)}`);
  const kept = after.st && after.st.cust && Object.values(after.st.cust).some((o) => o.v && o.v.region === 'International Sales');
  check('the fix is kept as a cleaning rule (saved with the data, undo and backups as the other fixes)', kept, JSON.stringify(after.st.cust || {}).slice(0, 120));
  check('no console errors, nothing sent anywhere', errs.length === 0 && reqs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
