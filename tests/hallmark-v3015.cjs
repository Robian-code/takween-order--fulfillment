/* v3.0.15 · the redesign on every remaining screen (Glass, Dark, Dune; Light untouched). Synthetic data only.
 * Run:  node build.mjs && node tests/hallmark-v3015.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Checks, page by page: no label in capitals set by CSS, no coloured stripe down one side of a box, native controls in
 * the theme's scheme (modern-web-guidance visual-design/dark-mode), the Executive Brief's note readable on Dune's
 * sage, and Light exactly as before (capitals kept, no colour-scheme set). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-hm15-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const PAGES = ['brief', 'summary', 'sales', 'cp360', 'skus', 'channel', 'customers', 'trend'];

(async () => {
  console.log('v3.0.15 — the redesign on every remaining screen');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const theme = async (v) => { await p.selectOption('#optTheme', v); await sleep(700); };
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'actual-sales-cp-transit-synthetic.xlsx']) await load(f);
  const scan = () => p.evaluate(() => { const caps = [], stripes = [];
    document.querySelectorAll('#report *').forEach((e) => { if (e.closest('svg')) return; const cs = getComputedStyle(e); if (cs.display === 'none') return;
      const own = [...e.childNodes].some((x) => x.nodeType === 3 && /[a-z]/i.test(x.textContent));
      if (own && cs.textTransform === 'uppercase') caps.push((e.className || e.tagName) + ': ' + e.textContent.trim().slice(0, 30));
      if (!/^(TD|TH|TR)$/.test(e.tagName) && parseFloat(cs.borderLeftWidth) >= 3 && parseFloat(cs.borderTopWidth) < 1 && parseFloat(cs.borderRightWidth) < 1) stripes.push(String(e.className || e.tagName)); });
    return { caps: caps.slice(0, 5), nCaps: caps.length, stripes: [...new Set(stripes)].slice(0, 6), nStripes: stripes.length }; });

  console.log('\n1. Light (corporate) as before');
  await theme('light'); await go('brief');
  const L = await p.evaluate(() => ({ cs: getComputedStyle(document.documentElement).colorScheme, hm: document.documentElement.getAttribute('data-hm') }));
  const Ls = await scan();
  check('Light: no colour-scheme set and the corporate capitals are still there', L.cs === 'normal' && L.hm === null && Ls.nCaps > 0, JSON.stringify({ cs: L.cs, caps: Ls.nCaps }));

  for (const [th, want] of [['glass', 'glass'], ['dark', 'dark'], ['abyss', 'dune']]) {
    console.log('\n2. ' + want);
    await theme(th); const bad = {}, stripes = {};
    for (const pg of PAGES) { await go(pg); const s = await scan(); if (s.nCaps) bad[pg] = s.caps; if (s.nStripes) stripes[pg] = s.stripes; }
    check(want + ': no label in capitals set by CSS on ' + PAGES.length + ' pages (' + PAGES.join(', ') + ')', !Object.keys(bad).length, JSON.stringify(bad).slice(0, 300));
    check(want + ': no coloured stripe down one side of a box on those pages', !Object.keys(stripes).length, JSON.stringify(stripes).slice(0, 300));
    const cs = await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    check(want + ': native controls follow the theme (color-scheme ' + (want === 'dark' ? 'dark' : 'light') + ')', cs === (want === 'dark' ? 'dark' : 'light'), cs);
  }

  console.log('\n3. Dark controls and Dune notes');
  await theme('dark'); await go('cp360');
  const inp = await p.evaluate(() => { const i = [...document.querySelectorAll('#page input[type="number"], #page input:not([type]), #page select')].find((x) => x.offsetParent); if (!i) return null; const c = getComputedStyle(i).backgroundColor, m = /(\d+), (\d+), (\d+)/.exec(c); return m ? (+m[1] + +m[2] + +m[3]) / 3 : null; });
  check('Dark, 360 Consumer Pack: the setup inputs and selects are dark, not white boxes', inp != null && inp < 90, String(inp));
  await theme('abyss'); await go('brief');
  const note = await p.evaluate(() => { const e = document.querySelector('#page .xb > .vnote'); if (!e) return null; const lum = (c) => { const m = /(\d+), (\d+), (\d+)/.exec(c); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]); };
    const a = lum(getComputedStyle(e).color), bb = lum(getComputedStyle(document.body).backgroundColor); return (Math.max(a, bb) + 0.05) / (Math.min(a, bb) + 0.05); });
  check('Dune, Executive Brief: the source note on the sage reads at 4.5:1 or more', note != null && note >= 4.5, note && note.toFixed(2) + ':1');
  await theme('light');
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
