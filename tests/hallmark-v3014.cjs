/* v3.0.14 · Hallmark redesign of Glass, Dark and Dune; Light (corporate) untouched. Synthetic data only.
 * Run:  node build.mjs && node tests/hallmark-v3014.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The figures of the new drawings are checked against the dashboard's own sources (rcSlice for the 360° bar, the Data tab
 * bar for "In the dashboard now"); Light is checked to carry none of it. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-hm-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const lum = (c) => { const m = /rgba?\((\d+), (\d+), (\d+)/.exec(c); if (!m) return null; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[1]) + 0.7152 * f(+m[2]) + 0.0722 * f(+m[3]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); if (x == null || y == null) return 0; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

(async () => {
  console.log('v3.0.14 — Hallmark redesign (Glass, Dark, Dune)');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const theme = async (v) => { await p.selectOption('#optTheme', v); await sleep(700); };
  const hm = () => p.evaluate(() => document.documentElement.getAttribute('data-hm'));
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'actual-sales-cp-transit-synthetic.xlsx']) await load(f);

  console.log('\n1. Light (corporate) carries none of it');
  await theme('light'); await go('overview');
  const L = await p.evaluate(() => { const cs = (s, k) => { const e = document.querySelector(s); return e ? getComputedStyle(e)[k] : null; };
    return { hm: document.documentElement.getAttribute('data-hm'), sl: cs('#slicebar .sl > label', 'textTransform'), k: cs('#page .kpi .k', 'textTransform'), ex: cs('#report section.v > .exnum', 'textTransform'), exf: cs('#report section.v > .exnum', 'float'), body: getComputedStyle(document.body).backgroundImage }; });
  check('Light: no redesign switch, and the corporate labels, exhibit numbers and page background are as before', L.hm === null && L.sl === 'uppercase' && L.k === 'uppercase' && L.ex === 'uppercase' && L.exf === 'none' && !/radial-gradient\(60% 55% at 100% 0%, rgba\(21, 96, 130, 0\.22\)/.test(L.body), JSON.stringify(L));
  await go('rca'); const lw = await p.evaluate(() => { const e = document.querySelector('#page .hm-went'); return e ? getComputedStyle(e).display : 'absent'; });
  await go('data'); const ln = await p.evaluate(() => { const e = document.querySelector('#page .hm-now'); return e ? getComputedStyle(e).display : 'absent'; });
  check('Light: the 360° bar and the Data panel are not shown', lw === 'none' && ln === 'none', lw + ' / ' + ln);
  await theme('system'); check('System with the computer in light mode: as Light', (await hm()) === null);
  await p.emulateMedia({ colorScheme: 'dark' }); await sleep(500); check('System with the computer in dark mode: the Dark redesign', (await hm()) === 'dark');
  await p.emulateMedia({ colorScheme: 'light' }); await sleep(500); check('and back to light mode: off again, at once', (await hm()) === null);

  for (const [th, want] of [['glass', 'glass'], ['dark', 'dark'], ['abyss', 'dune']]) {
    console.log('\n2. ' + want);
    await theme(th); check(want + ': the switch follows the Theme menu', (await hm()) === want);
    await go('overview');
    const O = await p.evaluate(() => { const cs = (e, k) => e ? getComputedStyle(e)[k] : null, q = (s) => document.querySelector(s);
      const ex = q('#report section.v > .exnum'), h3 = ex && ex.parentNode.querySelector('.vt h3'), kp = [...document.querySelectorAll('#page > .kpis > .kpi')];
      const slr = (d) => { const e = document.querySelector('#slicebar .dd[data-dim="' + d + '"]'); return e ? e.closest('.sl').getBoundingClientRect() : null; };
      const lab = q('#slicebar .dd[data-dim="rg"]').closest('.sl').querySelector('label').getBoundingClientRect(), btn = q('#slicebar .dd[data-dim="rg"] .ddbtn').getBoundingClientRect();
      const h2 = q('#page .pagehead h2.action'), body = getComputedStyle(document.body).backgroundColor;
      return { ex: cs(ex, 'textTransform'), exf: cs(ex, 'float'), exAfter: ex ? getComputedStyle(ex, '::after').content : null, exTop: ex && h3 ? Math.abs(ex.getBoundingClientRect().top - h3.getBoundingClientRect().top) : 99,
        k: cs(q('#page .kpi .k'), 'textTransform'), th: cs(q('#report table.mx th'), 'textTransform'), sl: cs(q('#slicebar .sl > label'), 'textTransform'),
        kRows: kp.length ? new Set(kp.map((x) => Math.round(x.getBoundingClientRect().top))).size : 0, kN: kp.length,
        inline: Math.abs((lab.top + lab.height / 2) - (btn.top + btn.height / 2)) < 6 && lab.right <= btn.left + 2,
        rows: slr('rg') && slr('g') ? [Math.round(slr('rg').top), Math.round(slr('g').top)] : null, h2c: cs(h2, 'color'), body, swoosh: getComputedStyle(q('#page .pagehead'), '::before').maskImage || getComputedStyle(q('#page .pagehead'), '::before').webkitMaskImage }; });
    check(want + ': labels, table heads and the exhibit number in sentence case; "Exhibit N." sits on the title\'s line', O.ex === 'none' && (O.k === 'none' || (O.k === null && O.kN === 0)) && O.th === 'none' && O.sl === 'none' && /"\."/.test(O.exAfter) && O.exTop < 4, JSON.stringify({ ex: O.ex, k: O.k, th: O.th, sl: O.sl, exTop: O.exTop }));
    check(want + ': each slicer\'s label inside its control, the six major slicers on the first row and the others below', O.inline && O.rows && O.rows[1] > O.rows[0], JSON.stringify(O.rows));
    check(want + ': at 1440 px the Overview\'s key figures sit in one row (' + O.kN + ' tiles)', O.kN === 0 || O.kRows === 1, O.kRows + ' row(s)');
    check(want + ': the corporate wave sits behind the page head', /url\(/.test(String(O.swoosh)), String(O.swoosh).slice(0, 40));
    if (want !== 'glass') check(want + ': the page head reads at 4.5:1 or more on the page background', ratio(O.h2c, O.body) >= 4.5, ratio(O.h2c, O.body).toFixed(2) + ':1');
    await go('rca');
    const H = await p.evaluate(() => { const h = document.querySelector('#page .pagehead'), r = (s) => { const e = h.querySelector(s); return e ? e.getBoundingClientRect() : null; }, t = r('h2.action'), k = r('.kicker'), a = r('.asof'), lg = document.querySelector('#page > .corplogo'), L = lg ? lg.getBoundingClientRect() : null, hb = h.getBoundingClientRect(), tabs = document.querySelector('#page > .frow.dk-sw'), tb = tabs ? tabs.getBoundingClientRect() : null;
      return { below: !!(t && k && a) && k.top >= t.bottom - 2 && a.top >= t.bottom - 2, clearLogo: !L || !a || a.right <= L.left + 1 || a.top >= L.bottom, clip: getComputedStyle(h).overflow, tabsBelow: !tb || tb.top >= hb.bottom - 1 }; });
    check(want + ': 360° page head — the page and the dates under the title, clear of the logo, and the wave stays inside the head (the tab row below it is never covered)', H.below && H.clearLogo && /clip|hidden/.test(H.clip) && H.tabsBelow, JSON.stringify(H));
    const W = await p.evaluate(() => { const e = document.querySelector('#page .hm-went'); if (!e) return null; const G = window.__HM.went(), f = (x) => (x * 100).toFixed(1) + '%';
      const segs = [...e.querySelectorAll('.hm-bar i')].map((i) => parseFloat(i.style.flexGrow)), tot = segs.reduce((a, c) => a + c, 0);
      return { shown: getComputedStyle(e).display !== 'none', v: [...e.querySelectorAll('.hm-v')].map((x) => x.textContent), want: [f(G.otif), f(G.changed), f(G.timing), f(G.missed)],
        share: segs.length && tot ? Math.abs(segs[0] / tot - G.otif / (G.otif + G.changed + G.timing + G.missed)) : 1, tiles: document.querySelectorAll('#page > .kpis > .kpi').length, before: e.nextElementSibling && e.nextElementSibling.classList.contains('kpis') }; });
    check(want + ': 360°, "Where the ordered KG went" is shown above the tiles, with the tiles\' own figures and a bar in their proportions', W && W.shown && JSON.stringify(W.v) === JSON.stringify(W.want) && W.share < 0.002 && W.tiles >= 6 && W.before, W && W.v.join(' · '));
    await go('data');
    const D = await p.evaluate(() => { const e = document.querySelector('#page .hm-now'); if (!e) return null; const bar = document.querySelector('#page .dt-tabs');
      const rows = [...e.querySelectorAll('li')].map((li) => [li.querySelector('.hm-now-n').textContent, li.querySelector('.hm-chip').textContent, li.querySelector('[data-hm-dt]').getAttribute('data-hm-dt')]);
      const badge = (k) => { const x = bar.querySelector('[data-dt="' + k + '"] .dt-b'); return x ? x.textContent.trim() : ''; };
      const dz = document.getElementById('drop').getBoundingClientRect(), nr = e.getBoundingClientRect();
      return { shown: getComputedStyle(e).display !== 'none', rows, badges: { files: badge('files'), masters: badge('masters'), sales: badge('sales'), quality: badge('quality') }, side: nr.left > dz.right - 2 && Math.abs(nr.top - dz.top) < 60 }; });
    const okRows = D && D.rows.length === 4 && D.rows.every((r) => { const v = D.badges[r[2]]; return v === '✓' ? r[1] === 'Loaded' : v ? r[1].indexOf(v) === 0 : r[1] === 'Nothing yet'; });
    check(want + ': Data, "In the dashboard now" beside the drop zone, one line per counted tab with the tab\'s own count', D && D.shown && okRows && D.side, D && D.rows.map((r) => r[0] + ': ' + r[1]).join(' · '));
    await p.click('#page .hm-now [data-hm-dt="quality"]'); await sleep(500);
    check(want + ': its Open opens that tab', (await p.evaluate(() => (document.querySelector('#page .dt-tabs [data-dt="quality"]') || {}).getAttribute && document.querySelector('#page .dt-tabs [data-dt="quality"]').getAttribute('aria-selected'))) === 'true');
    await p.evaluate(() => { const b = document.querySelector('#page .dt-tabs [data-dt="all"]'); if (b) b.click(); });
  }

  console.log('\n3. Phone width, errors, requests');
  await theme('dark'); await p.setViewportSize({ width: 390, height: 844 }); await sleep(800); const sw = {};
  for (const pg of ['overview', 'rca', 'data']) { await go(pg); sw[pg] = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1); }
  check('at 390 px in Dark, Overview, 360° and Data do not scroll sideways', Object.values(sw).every(Boolean), JSON.stringify(sw));
  await p.setViewportSize({ width: 1440, height: 900 }); await sleep(500); await theme('light');
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
