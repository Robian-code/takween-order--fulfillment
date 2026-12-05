/* v3.0.13 · Glow board on the Overview and Present mode (Warp cards). Synthetic data only.
 * Run:  node build.mjs && node tests/glow-v3013.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Every figure on the board is checked against a sum worked out here from the rows (or, for trays, from the synthetic item
 * master the generator wrote), under no slicer and under a slicer. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-glow-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b, t) => a != null && b != null && Math.abs(a - b) <= Math.max(t || 1e-6, Math.abs(b) * 1e-9);

(async () => {
  console.log('v3.0.13 — Glow board and Present mode');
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
  await load('compiled-data-synthetic.xlsx');

  /* the reference figures, from the rows of the current slice */
  const ref = () => p.evaluate((W) => { const T = window.__T, sl = T.slice(), rows = sl.rows, A = T.agg(rows), by = {}, dp = {}, cp = {};
    rows.forEach((r) => { const d = by[r.d] || (by[r.d] = []); d.push(r); if (r.dp && r.dp !== '(blank)') (dp[r.dp] || (dp[r.dp] = [])).push(r);
      if (r.c === 'Consumer Pack' && r.k === 'a') { const w = W[r.desc]; if (w && w.packs) cp.t = (cp.t || 0) + r.w / w.packs; } });
    const days = Object.keys(by).sort().slice(-31).map((d) => { const m = T.agg(by[d]); return { d, a: m.a || 0, f: m.f || 0 }; });
    const deps = Object.keys(dp).map((k) => ({ dp: k, m: T.agg(dp[k]) })).filter((x) => x.m.f > 0).sort((a, b) => b.m.f - a.m.f).slice(0, 5).map((x) => ({ dp: x.dp, fulfil: x.m.fulfil }));
    return { fulfil: A.fulfil, a: A.a, f: A.f, days, deps, trays: cp.t == null ? null : cp.t }; }, W);
  const board = () => p.evaluate(() => { const g = document.querySelector('#page .glw'); if (!g) return null; const prev = g.previousElementSibling;
    return { afterHero: !!prev && prev.classList.contains('hero'), ring: (g.querySelector('[data-glw="fulfil"] text') || {}).textContent, trays: (g.querySelector('[data-glw="trays"]') || {}).textContent || null,
      rr: (g.querySelector('[data-glw="rr"]') || {}).textContent || null, bars: g.querySelectorAll('.glw-bar').length, deps: [...g.querySelectorAll('.glw-dep-t span:first-child')].map((x) => x.textContent),
      tiles: g.querySelectorAll('.glw-tile').length, D: window.__GLOW.data() }; });

  const theme = async (v) => { await p.selectOption('#optTheme', v); await sleep(900); };
  const shown = () => p.evaluate(() => { const g = document.querySelector('#page .glw'); return !!g && getComputedStyle(g).display !== 'none' && g.getBoundingClientRect().height > 0; });
  console.log('\n0. Not on the corporate theme');
  await go('overview'); await theme('light');
  check('Light (corporate): no board and no Present button on the Overview', !(await shown()));
  await theme('system');
  check('System with the computer in light mode: hidden as in Light', !(await shown()));
  for (const t of ['dark', 'abyss']) { await theme(t); check(t + ': the board shows', await shown()); }
  await theme('glass');
  check('Glass: the board shows (the rest of this test runs in Glass)', await shown());

  console.log('\n1. The board, no slicer');
  await go('overview');
  let B = await board(), R = await ref();
  check('the board sits on the Overview under the title, with seven tiles and a Present button', B && B.afterHero && B.tiles === 7 && !!(await p.$('#page .glw [data-glw-present]')), B && B.tiles + ' tiles');
  check('Fulfillment = the KPI figure (agg of the selection), shown to 0.1 %', B && near(B.D.fulfil, R.fulfil) && B.ring === (R.fulfil * 100).toFixed(1) + '%', B && B.ring);
  check('Dispatch vs Daily FC by day: one pair of bars per day (last 31), each day = the sum of its rows', B.bars === R.days.length && B.D.days.length === R.days.length && B.D.days.every((x, i) => x.d === R.days[i].d && near(x.a, R.days[i].a, 1e-6) && near(x.f, R.days[i].f, 1e-6)), B.bars + ' days');
  check('Depot fill: the five depots with the largest Daily FC, each = Fulfillment of its rows', JSON.stringify(B.deps) === JSON.stringify(R.deps.map((x) => x.dp)) && B.D.deps.every((x, i) => near(x.fulfil, R.deps[i].fulfil)), B.deps.join(', '));
  check('before an item master: no tray is guessed, the tile says to load one', B.trays === null && B.D.trays === null && /Trays need an item master with a “Packs” column — none loaded yet/.test(await p.evaluate(() => document.querySelector('#page .glw').innerText)));
  check('before a sales file: no returns figure, the tile says to load one', B.rr === null && /Returns need a sales file — none loaded yet/.test(await p.evaluate(() => document.querySelector('#page .glw').innerText)));
  const css = await p.evaluate(() => { const g = document.querySelector('#page .glw'), cs = (el, k) => getComputedStyle(el)[k]; return { bg: cs(g, 'backgroundColor'), title: cs(g.querySelector('.glw-title'), 'color'), ring: cs(g.querySelector('.glw-ring-fg'), 'stroke'), btn: cs(g.querySelector('.glw-present'), 'backgroundColor'), font: cs(g, 'fontFamily') }; });
  check('your colours: off-white #F5F7FA background, navy #1E3A8A title and button, mint #10B981 ring; Inter from inside the file', css.bg === 'rgb(245, 247, 250)' && css.title === 'rgb(30, 58, 138)' && css.btn === 'rgb(30, 58, 138)' && css.ring === 'rgb(16, 185, 129)' && /Inter/.test(css.font), JSON.stringify(css));

  console.log('\n2. Trays and returns once the files are in');
  await load('item-master-packs-synthetic.csv'); await load('actual-sales-cp-transit-synthetic.xlsx'); await go('overview');
  B = await board(); R = await ref();
  check('Consumer Pack trays = Σ finished-product weight ÷ “Packs” (the SKUs page\'s figure)', near(B.D.trays, R.trays, 0.01) && R.trays > 0 && B.trays === Math.round(R.trays).toLocaleString('en-US'), B.trays);
  const cpf = await p.evaluate(() => { const T = window.__CPF.data().T; return { rr: T.gross ? T.ret / T.gross : null, st: T.arr ? T.net / T.arr : null }; });
  check('returns rate = returns ÷ gross sales of the 360 Consumer Pack page; sell-through = net ÷ arrived', near(B.D.rr, cpf.rr) && near(B.D.st, cpf.st) && B.rr === (cpf.rr * 100).toFixed(1) + '%', B.rr);

  console.log('\n3. A slicer moves every tile');
  const rg = await p.evaluate(() => [...new Set(window.__T.S.rows.map((r) => r.dp).filter((x) => x && x !== '(blank)'))][0]);
  await p.evaluate((rg) => window.__T2.applyFilters({ dp: [rg] }), rg); await sleep(1200); await go('overview');
  B = await board(); R = await ref();
  check('under Depot = one depot: Fulfillment, the days, the depot list and the trays all follow', near(B.D.fulfil, R.fulfil) && B.D.days.length === R.days.length && B.D.days.every((x, i) => near(x.a, R.days[i].a, 1e-6)) && JSON.stringify(B.deps) === JSON.stringify(R.deps.map((x) => x.dp)) && (R.trays == null ? B.D.trays == null : near(B.D.trays, R.trays, 0.01)), rg + ' · ' + B.ring);
  await p.evaluate(() => window.__T2.applyFilters({ dp: [] })); await sleep(800); await go('overview');

  console.log('\n4. Present mode');
  await p.click('#page .glw [data-glw-present]'); await sleep(900);
  const pr = await p.evaluate(() => { const o = document.querySelector('.wrp[role="dialog"]'); return o ? { cards: o.querySelectorAll('.wrp-card').length, on: (o.querySelector('.wrp-card.on .wrp-l') || {}).textContent, v: (o.querySelector('.wrp-card.on .wrp-v') || {}).textContent, count: o.querySelector('.wrp-count').textContent, focus: document.activeElement && document.activeElement.getAttribute('data-wrp') } : null; });
  const G = await p.evaluate(() => window.__GLOW.data());
  check('Present opens a full-screen dialog of five cards, Fulfillment first with the board\'s figure, focus on Next', pr && pr.cards === 5 && pr.on === 'Fulfillment' && pr.v === (G.fulfil * 100).toFixed(1) + '%' && pr.count === '01 / 05' && pr.focus === 'next', JSON.stringify(pr));
  await p.keyboard.press('ArrowRight'); await sleep(300); await p.click('.wrp [data-wrp="next"]'); await sleep(300);
  const pr2 = await p.evaluate(() => ({ on: document.querySelector('.wrp-card.on .wrp-l').textContent, count: document.querySelector('.wrp-count').textContent }));
  await p.keyboard.press('ArrowLeft'); await sleep(300); await p.click('.wrp [data-wrp="prev"]'); await p.click('.wrp [data-wrp="prev"]'); await sleep(300);
  const pr3 = await p.evaluate(() => document.querySelector('.wrp-count').textContent);
  check('the arrow keys and ‹ › move the cards, and wrap round', pr2.on === 'Trays dispatched' && pr2.count === '03 / 05' && pr3 === '05 / 05', pr2.count + ' then ' + pr3);
  await p.keyboard.press('Escape'); await sleep(300);
  const closed = await p.evaluate(() => ({ gone: !document.querySelector('.wrp'), focus: document.activeElement && document.activeElement.hasAttribute('data-glw-present') }));
  check('Esc closes it and the focus goes back to Present; the arrow keys do nothing once it is closed', closed.gone && closed.focus);
  const page0 = await p.evaluate(() => window.__T.S.page); await p.keyboard.press('ArrowRight'); await sleep(200);
  check('no page change or card left behind by a key after closing', (await p.evaluate(() => window.__T.S.page)) === page0 && !(await p.$('.wrp')));

  console.log('\n5. Phone width, errors, requests');
  await p.setViewportSize({ width: 375, height: 800 }); await sleep(900);
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  await p.click('#page .glw [data-glw-present]'); await sleep(900);
  const ov2 = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, card: document.querySelector('.wrp-card.on').getBoundingClientRect().right }));
  await p.click('.wrp [data-wrp="close"]'); await sleep(300);
  check('at 375 px the Overview and Present do not scroll sideways, and the front card fits', ov.sw <= ov.cw + 1 && ov2.sw <= ov2.cw + 1 && ov2.card <= ov2.cw + 1, ov.sw + ' / ' + ov2.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
