/* v3.0.1 · clicking and moving between pages faster, with no change on screen (synthetic data only).
 * Run:  node build.mjs && node tests/speed-v301.cjs [dist/Order_Fulfillment_Dashboard.html]
 * 1. Same pages: every page is drawn with the remembered results (98_zspeed.js) on and off, after each of a series of
 *    real changes (files through the Data page, slicers, settings, stand-up notes, Use Monthly FC, the night rule, the
 *    deviation level, Undo); the page markup must be identical, and the second drawing must reuse results.
 * 2. The stand-up buttons (day / month to date, sort, group) redraw only the stand-up: the rest of the 360° page keeps
 *    its elements, the table shows the same rows as a full drawing, and the button keeps the keyboard focus.
 * 3. Fit to screen and the entrance motion end with the same classes as before.
 * Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-speed-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
(async () => {
  make(TMP, 15000); const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IM = path.join(TMP, 'item-master-synthetic.csv'), CM = path.join(TMP, 'customer-master-synthetic.csv'), MTX = path.join(TMP, 'meridian-trade-synthetic.xlsx');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(700); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  console.log('v3.0.1 — the same pages, faster');
  await load([XL]);
  const PAGES = ['overview', 'rca', 'committee', 'decision', 'brief', 'summary', 'channel', 'customers', 'skus', 'trend', 'trendx', 'exec3d'];
  /* draw a page with the remembered results on, again on (reusing), and off; the markup of #page without the motion's inline
     timing must match */
  const same = (label) => p.evaluate(async (PAGES) => { const T2 = window.__T2, Z = window.__ZS, out = { bad: [], hits: 0, pages: 0 };
    const html = () => { const el = document.getElementById('page').cloneNode(true); el.querySelectorAll('[style]').forEach((x) => { x.style.removeProperty('--i'); x.style.removeProperty('animation-delay'); });
      el.querySelectorAll('.mo-in').forEach((x) => x.classList.remove('mo-in')); return el.innerHTML.replace(/\s+data-probe="\d+"/g, ''); };
    for (const pg of PAGES) { if (!document.querySelector('#tabs [data-page="' + pg + '"]')) continue; window.__T.S.page = pg; Z.on(true); T2.renderPage(); const a = html(); Z.reset(); T2.renderPage(); const a2 = html(), st = Z.stats();
      Z.on(false); T2.renderPage(); const c = html(); Z.on(true); out.pages++; out.hits += st.hits;
      if (a !== c || a2 !== c) { let i = 0; const x = a2 !== c ? a2 : a; while (i < x.length && x[i] === c[i]) i++; out.bad.push(pg + ' @' + i + ': …' + x.slice(Math.max(0, i - 60), i + 80) + ' ≠ …' + c.slice(Math.max(0, i - 60), i + 80)); } }
    return out; }, PAGES);
  const states = [];
  const step = async (label, fn) => { if (fn) await fn(); await sleep(400); const r = await same(label); states.push([label, r]); check('same pages with the remembered results on and off: ' + label, r.bad.length === 0 && r.pages >= 10 && r.hits > 0, r.pages + ' pages, ' + r.hits + ' results reused' + (r.bad.length ? ' · ' + r.bad[0].slice(0, 300) : '')); };
  await step('the workbook as loaded');
  await step('the slicer Product = Orvex', () => p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex'] })));
  await step('dates 10–20 Sep, Orvex', () => p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-10', to: '2026-09-20' })));
  await step('slicers cleared', () => p.evaluate(() => window.__T2.applyFilters({ p: [], from: '', to: '' })));
  await step('the item master loaded through the Data page', () => load([IM]));
  await step('the customer master loaded through the Data page', () => load([CM]));
  await step('the Meridian file imported through the Data page', async () => { await go('data'); await p.setInputFiles('#mtFile', [MTX]); await p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2400); });
  await step('Use Monthly FC switched off', async () => { await p.click('#optMfc'); await sleep(800); });
  await step('Use Monthly FC on again', async () => { await p.click('#optMfc'); await sleep(800); });
  await step('a stand-up note and a reason code saved on the 360° page', async () => { await go('rca'); const sel = await p.$('table.su-top select[data-sun="rc"]'); if (sel) { const opts = await sel.$$eval('option', (o) => o.map((x) => x.value).filter((v) => v && v !== '__new')); const cur = await sel.evaluate((s) => s.value); await sel.selectOption(opts.find((v) => v !== cur)); await sleep(1500); } const inp = await p.$('table.su-top input[data-sun="action"]'); if (inp) { await inp.fill('Call the depot'); await inp.dispatchEvent('change'); await sleep(600); } });
  await step('the deviation level set to product only', () => p.evaluate(() => { window.__T.S.settings.grain = 'p'; window.__T2.compileFormulas && window.__T2.compileFormulas(); return window.__T2.saveSettings(); }));
  await step('the deviation level back to product × size', () => p.evaluate(() => { window.__T.S.settings.grain = 'p_s'; window.__T2.compileFormulas && window.__T2.compileFormulas(); return window.__T2.saveSettings(); }));
  await step('the delay window set to 3 days', () => p.evaluate(() => { window.__T.S.settings.rca = Object.assign({}, window.__T.S.settings.rca || {}, { win: 3 }); return window.__T2.saveSettings(); }));
  await step('Clear all, then Undo', async () => { await go('data'); await p.click('#btnClear'); await sleep(1500); await p.click('#btnUndo'); await sleep(1500); });
  /* 2. the stand-up buttons */
  await p.evaluate(() => { const S = window.__T.S; S.settings.rca = Object.assign({}, S.settings.rca || {}, { win: 7 }); }); await go('rca');
  const su = await p.evaluate(async () => { const el = document.getElementById('page'), mark = (n) => { n.__keep = 1; }, o = { steps: [] };
    el.querySelectorAll('.grid > section.v:not([data-su-part])').forEach(mark); const keep = el.querySelectorAll('.grid > section.v:not([data-su-part])').length;
    const rowsOf = () => [...el.querySelectorAll('table.su-top tbody tr')].map((t) => t.getAttribute('data-suk')).join(','), winOf = () => (el.querySelector('#suWin') || {}).textContent || '';
    for (const [seg, v] of [['suscope', 'mtd'], ['susort', 'pct'], ['sugrp', 'short'], ['sugrp', ''], ['susort', 'kg'], ['suscope', 'day']]) {
      const btn = el.querySelector('[data-anseg="' + seg + '"][data-v="' + v + '"]'); if (!btn) { o.steps.push([seg, v, 'no button']); continue; }
      const t0 = performance.now(); btn.click(); const ms = performance.now() - t0; const part = rowsOf(), win = winOf(), focus = document.activeElement && document.activeElement.getAttribute('data-anseg') === seg && document.activeElement.getAttribute('data-v') === v;
      const kept = [...el.querySelectorAll('.grid > section.v:not([data-su-part])')].filter((n) => n.__keep).length, on = (el.querySelector('[data-anseg="' + seg + '"].on') || {}).getAttribute && el.querySelector('[data-anseg="' + seg + '"].on').getAttribute('data-v');
      window.__T2.renderPage(true); const full = rowsOf(), fwin = winOf(); el.querySelectorAll('.grid > section.v:not([data-su-part])').forEach(mark);
      o.steps.push([seg, v, Math.round(ms), part === full && win === fwin, kept === keep, focus, on === v, part.split(',').length]); }
    o.keep = keep; o.parts = el.querySelectorAll('.grid > [data-su-part]').length; o.ex = [...el.querySelectorAll('.exnum')].map((x) => x.textContent).every((t, i) => t === 'Exhibit ' + (i + 1)); return o; });
  check('the stand-up buttons redraw only the stand-up: the other ' + su.keep + ' visuals of the 360° page keep their elements, and the table and the totals equal a full drawing', su.steps.length === 6 && su.steps.every((s) => s[3] === true && s[4] === true && s[6] === true) && su.parts === 3, su.steps.map((s) => s[0] + '=' + (s[1] || 'all') + ' ' + s[2] + ' ms').join(' · '));
  check('the clicked button keeps the keyboard focus, and the exhibits stay numbered in order', su.steps.every((s) => s[5] === true) && su.ex, JSON.stringify(su.steps.map((s) => s[5])));
  /* 3. fit to screen and the entrance motion: the same classes as the code before (one layout instead of one per element) */
  const fit = await p.evaluate(async () => { const T2 = window.__T2, out = {}; for (const pg of ['overview', 'rca', 'channel', 'harvest']) { window.__T.S.page = pg; T2.renderPage();
      const got = [...document.querySelectorAll('#page .grid > .v')].map((v) => v.classList.contains('fit-follow') ? 1 : 0).join('');
      /* the code before, element by element */
      const pgEl = document.getElementById('page'); pgEl.querySelectorAll('.grid').forEach((g) => { const rows = {}; Array.prototype.forEach.call(g.children, (v) => { if (!v.classList || !v.classList.contains('v')) return; v.classList.remove('fit-follow'); if (document.documentElement.classList.contains('fit')) { const k = Math.round(v.offsetTop / 4); (rows[k] = rows[k] || []).push(v); } });
        Object.keys(rows).forEach((k) => { const R = rows[k]; if (R.length < 2 || !R.some((v) => v.querySelector(':scope > .chartbox'))) return; R.forEach((v) => { if (!v.querySelector(':scope > .chartbox') && v.querySelector(':scope > .tblwrap')) v.classList.add('fit-follow'); }); }); });
      out[pg] = [got, [...document.querySelectorAll('#page .grid > .v')].map((v) => v.classList.contains('fit-follow') ? 1 : 0).join('')]; } return out; });
  const fitOn = await p.evaluate(() => document.documentElement.classList.contains('fit'));
  check('fit to screen marks the same visuals as the element-by-element code (' + (fitOn ? 'fit on' : 'fit off') + ')', Object.values(fit).every((x) => x[0] === x[1]), JSON.stringify(Object.fromEntries(Object.entries(fit).map(([k, v]) => [k, v[0]]))));
  await p.evaluate(() => { const b = document.getElementById('btnFit'); if (b) b.click(); }); await sleep(800);
  const fit2 = await p.evaluate(async () => { const T2 = window.__T2, out = {}; for (const pg of ['overview', 'rca']) { window.__T.S.page = pg; T2.renderPage(); out[pg] = [...document.querySelectorAll('#page .grid > .v')].map((v) => v.classList.contains('fit-follow') ? 1 : 0).join(''); } return { on: document.documentElement.classList.contains('fit'), out }; });
  await p.evaluate(() => { const b = document.getElementById('btnFit'); if (b) b.click(); }); await sleep(800);
  const fit3 = await p.evaluate(async () => { const T2 = window.__T2; window.__T.S.page = 'rca'; T2.renderPage(); return { on: document.documentElement.classList.contains('fit'), rca: [...document.querySelectorAll('#page .grid > .v')].map((v) => v.classList.contains('fit-follow') ? 1 : 0).join('') }; });
  check('fit to screen switched off (the button) leaves no visual marked, and switched on again marks the same ones', fit2.on !== fitOn && Object.values(fit2.out).join('').indexOf('1') < 0 && fit3.on === fitOn && fit3.rca === fit.rca[0] && fit.rca[0].indexOf('1') >= 0, JSON.stringify({ off: fit2.out, on: fit3.rca }));
  check('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' speed checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
