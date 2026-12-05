/* v4.4.0 · Executive file — a small page for management, made from what you choose to share (synthetic data only).
 * Every Executive file here is made through the real way in: a click just under the header's Admin button (or
 * Alt+Shift+E), the panel's password, the panel's own ticks, and the browser's download. Each file is then opened as a
 * reader would and its figures are compared with the dashboard's own engine for the same selection. Run:
 *   node build.mjs && node tests/v440.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v440 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v440-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const PANEL_PW = 'Harbor-Lantern-42', XL_PW = 'River-Stone-2026', ADMIN = 'Admin#2026x', VIEW = 'Viewer#2026';
const KEYS = ['a', 'f', 'cdp', 'm', 'fulfil', 'attain', 'fcacc', 'cov', 'bias', 'short', 'over'];
const near = (x, y) => (x == null && y == null) || (x != null && y != null && Math.abs(x - y) <= 1e-7 * Math.max(1, Math.abs(x), Math.abs(y)));
const same = (A, B, keys) => (keys || KEYS).filter((k) => !near(A[k], B[k]));
const fmtShort = (v) => { const a = Math.abs(v); return a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K' : String(Math.round(v)); };
const payloadOf = (file) => { const h = fs.readFileSync(file, 'utf8'), m = h.match(/<script type="application\/json" id="xd">([\s\S]*?)<\/script>/), rec = JSON.parse(m[1]); return rec.z === 'gzip' ? JSON.parse(zlib.gunzipSync(Buffer.from(rec.ct, 'base64')).toString('utf8')) : rec; };

(async () => {
  console.log('v4.4.0 — Executive file');
  make(TMP, 3000);
  const XLF = path.join(TMP, 'compiled-data-synthetic.xlsx');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(900); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  await load([XLF]); await go('overview');
  const clearF = { rg: [], p: [], c: [], ch: [], dp: [], s: [], g: [], bp: [], sku: [], from: '', to: '' };
  /* the dashboard's own figures for a selection (its engine, its formulas) */
  const dash = (f) => p.evaluate(([f, clearF]) => { window.__T2.applyFilters(Object.assign({}, clearF, f || {})); const m = window.__T.agg(window.__T.slice().rows); return { a: m.a, f: m.f, cdp: m.cdp, m: m.m, fulfil: m.fulfil, attain: m.attain, fcacc: m.fcacc, cov: m.cov, bias: m.bias, short: -m.short || 0, over: m.over, rows: window.__T.slice().rows.length }; }, [f, clearF]);
  const title = () => p.evaluate(() => (document.querySelector('#modalRoot .modal h3') || {}).textContent || '');
  const underAdmin = async (dx) => { const r = await p.evaluate(() => { const x = document.querySelector('.hpv [data-pv="admin"]').getBoundingClientRect(), y = document.querySelector('.hpv [data-pv="mgmt"]').getBoundingClientRect(); return { ax: x.left + x.width / 2, ay: x.bottom + 4, mx: y.left + y.width / 2 }; }); await p.mouse.click(dx ? r.mx : r.ax, r.ay); await sleep(350); };
  const closeModal = async () => { if (await p.$('#modalRoot .modal [data-close]')) { await p.click('#modalRoot .modal [data-close]'); await sleep(200); } };

  console.log('The way in');
  /* v4.8.0: the header's "Executive file" button is the one visible way in (the hidden ones below still work) */
  const before = await p.evaluate(() => { const eb = document.getElementById('btnExec'); return { mark: !!document.querySelector('.xf, [id^="xf"], [class*="xf-"]'), btn: eb && eb.offsetParent ? eb.textContent.trim() : null,
    others: [...document.querySelectorAll('.appbar *')].filter((e) => !e.closest('#btnExec') && !e.contains(eb) && (/executive file/i.test(e.getAttribute('title') || '') || /executive file/i.test(e.getAttribute('aria-label') || '') || /executive file/i.test(e.textContent || ''))).length,
    list: /Executive file/i.test(document.getElementById('tabs').textContent) }; });
  check('one way in shows: the header\u2019s \u201cExecutive file\u201d button (v4.8.0) — nothing else in the header or the page list, and the panel is not on the page until opened', !before.mark && before.btn === 'Executive file' && before.others === 0 && !before.list, JSON.stringify(before));
  await underAdmin(true); const t0 = await title();
  check('a click under the Management button opens nothing', t0 === '', t0);
  await underAdmin(false); const t1 = await title();
  check('a click just under the Admin button opens “Executive file — create its password” (first time)', /Executive file . create its password/.test(t1), t1);
  await p.fill('#xfP1', '12345678'); await p.fill('#xfP2', '12345678'); await p.click('#modalRoot .modal .btn.pri'); await sleep(250); const w1 = await p.evaluate(() => document.getElementById('xfPE').textContent);
  await p.fill('#xfP1', PANEL_PW); await p.fill('#xfP2', PANEL_PW + 'x'); await p.click('#modalRoot .modal .btn.pri'); await sleep(250); const w2 = await p.evaluate(() => document.getElementById('xfPE').textContent);
  check('an easy password and a mismatch are refused, with the reason', /easy to guess|at least 8/.test(w1) && /match/.test(w2) && !(await p.$('#modalRoot .xf')), w1 + ' | ' + w2);
  await p.fill('#xfP2', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
  const kept = await p.evaluate((pw) => { const s = window.__T.S.settings, t = JSON.stringify(s); let ls = ''; for (let i = 0; i < localStorage.length; i++) ls += localStorage.getItem(localStorage.key(i)); return { has: !!(s.execLock && s.execLock.salt && s.execLock.ct && s.execLock.it === 210000), plain: t.indexOf(pw) >= 0 || ls.indexOf(pw) >= 0 }; }, PANEL_PW);
  check('the password is kept as a sealed check with the settings (salt, 210,000 rounds), never as text — not in the settings, not in this browser’s storage', kept.has && !kept.plain, JSON.stringify(kept));
  await p.waitForFunction(() => /summarised lines/.test(document.getElementById('xfSize').textContent), null, { timeout: 30000 });
  const sizeLine = await p.evaluate(() => document.getElementById('xfSize').textContent);
  const lockDims = await p.evaluate(() => [...document.querySelectorAll('[data-xfd]')].map((c) => c.getAttribute('data-xfd') + ':' + (c.checked ? 1 : 0) + (c.disabled ? 'L' : '')).join(' '));
  check('the panel opens with the size of the file it would make; Product and HO/WR Size are ticked and locked (the deviation level), Customer and SKU are not shared unless ticked', /summarised lines from [\d,]+ rows . the file will be about [\d,.]+ (KB|MB)/.test(sizeLine) && /p:1L/.test(lockDims) && /s:1L/.test(lockDims) && /bp:0( |$)/.test(lockDims) && /sku:0( |$)/.test(lockDims), sizeLine + ' · ' + lockDims);
  await closeModal();
  await p.keyboard.press('Alt+Shift+E'); await sleep(350); const t2 = await title(), askOnly = await p.evaluate(() => !!document.getElementById('xfPw') && !document.querySelector('#modalRoot .xf'));
  check('next time (here by Alt+Shift+E) it asks for the password before anything is shown', t2 === 'Executive file' && askOnly, t2);
  await p.fill('#xfPw', 'not-the-password'); await p.click('#modalRoot .modal .btn.pri'); await p.waitForFunction(() => /not the Executive file password/.test(document.getElementById('xfPE').textContent), null, { timeout: 20000 }).catch(() => {});
  const wrong = await p.evaluate(() => ({ msg: document.getElementById('xfPE').textContent, panel: !!document.querySelector('#modalRoot .xf') }));
  check('a wrong password opens nothing and says so', /not the Executive file password/.test(wrong.msg) && !wrong.panel, wrong.msg);
  for (let i = 0; i < 4; i++) { await p.fill('#xfPw', 'wrong-try-' + i); await p.click('#modalRoot .modal .btn.pri'); await p.waitForFunction((i) => !/Checking/.test(document.getElementById('xfPE').textContent), i, { timeout: 20000 }); await sleep(120); }
  const paused = await p.evaluate(() => document.getElementById('xfPE').textContent);
  await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await sleep(600); const stillShut = !(await p.$('#modalRoot .xf'));
  check('five wrong tries pause the panel for 30 seconds: even the right password waits', /Too many wrong tries/.test(paused) && stillShut, paused);
  await p.evaluate(() => { /* the pause is a clock: let it pass without waiting half a minute */ const now = Date.now; Date.now = () => now() + 31000; }); await closeModal();

  /* make a file through the panel: opts = { dims: {k: bool}, excel, xpw, both, pg, scope, kpis: [..] } */
  let seq = 0;
  const makeExec = async (o) => { o = o || {}; await p.keyboard.press('Alt+Shift+E'); await p.waitForSelector('#xfPw', { timeout: 10000 }); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 30000 });
    await p.evaluate((o) => { const q = (s) => document.querySelector('#modalRoot ' + s), set = (el, on) => { if (el && !el.disabled && el.checked !== on) el.click(); };
      if (o.dims) Object.keys(o.dims).forEach((k) => set(q('[data-xfd="' + k + '"]'), !!o.dims[k]));
      if (o.kpis) { document.querySelectorAll('#modalRoot [data-xfk]').forEach((c) => { if (c.checked) c.click(); }); o.kpis.forEach((k) => set(q('[data-xfk="' + k + '"]'), true)); }
      if (o.sec) Object.keys(o.sec).forEach((k) => set(q('[data-xfs="' + k + '"]') || q('[data-xfp="' + k + '"]'), !!o.sec[k])); /* v4.8.0: Analysis is a page now */
      set(q('#xfBoth'), !!o.both); const sc = q('input[name="xfScope"][value="' + (o.scope || 'page') + '"]'); if (sc && !sc.checked) sc.click(); const xl = q('input[name="xfXl"][value="' + (o.excel || 'off') + '"]'); if (xl && !xl.checked) xl.click();
      const pg = q('#xfPg'); if (pg.value !== (o.pg || 'day')) { pg.value = o.pg || 'day'; pg.dispatchEvent(new Event('change', { bubbles: true })); } }, o);
    if (o.excel === 'lock') { if (o.changeXl) await p.click('#xfXchg'); if (await p.evaluate(() => !document.getElementById('xfXnew').hidden)) { await p.fill('#xfX1', o.xpw || XL_PW); await p.fill('#xfX2', o.xpw2 || o.xpw || XL_PW); } }
    await sleep(150);
    if (o.expectError) { await p.click('#modalRoot .modal .mfoot .btn.pri'); await p.waitForFunction(() => document.getElementById('xfErr').textContent.length > 0, null, { timeout: 30000 }).catch(() => {}); const e = await p.evaluate(() => document.getElementById('xfErr').textContent); await closeModal(); return { error: e }; }
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('#modalRoot .modal .mfoot .btn.pri')]); const file = path.join(TMP, 'exec' + (++seq) + '.html'); await dl.saveAs(file); await sleep(400);
    return { file, name: dl.suggestedFilename(), size: fs.statSync(file).size }; };
  const openExec = async (file, w, h) => { const x = await ctx.newPage(), xe = []; x.on('pageerror', (e) => xe.push('pageerror: ' + e.message)); x.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') xe.push(m.type() + ': ' + m.text().slice(0, 160)); });
    await x.addInitScript(() => { window.__TEST__ = true; }); await x.setViewportSize({ width: w || 1600, height: h || 1000 }); await x.goto('file://' + file); await x.waitForFunction(() => window.__XV || /empty Executive template|damaged|cannot open/.test(document.getElementById('main').textContent), null, { timeout: 30000 }); x._errs = xe; return x; };
  const xAgg = (x, extra) => x.evaluate((extra) => { const V = window.__XV, m = V.agg(V.pick(null, extra || [])); return { a: m.a, f: m.f, cdp: m.cdp, m: m.m, fulfil: m.fulfil, attain: m.attain, fcacc: m.fcacc, cov: m.cov, bias: m.bias, short: m.short, over: m.over, lines: V.pick().length }; }, extra);
  /* choose on the Executive page as a reader would: slicer buttons by their label, the period lists by date */
  const xSel = async (x, f) => { await x.click('#slR').catch(() => {}); await sleep(80);
    for (const k of Object.keys(f)) { if (k === 'from' || k === 'to' || !f[k].length) continue; for (const v of f[k]) { const i = await x.evaluate(([k, v]) => { const q = window.__XV.D.dims.filter((d) => d.k === k)[0]; return q ? q.v.indexOf(v) : -1; }, [k, v]); if (i < 0) throw new Error('value not in the file: ' + k + '=' + v); await x.click('.sb[data-s="' + k + '"][data-i="' + i + '"]'); } }
    if (f.from) { const i = await x.evaluate((d) => window.__XV.D.periods.indexOf(d), f.from); await x.selectOption('#pF', String(i)); } if (f.to) { const i = await x.evaluate((d) => window.__XV.D.periods.indexOf(d), f.to); await x.selectOption('#pT', String(i)); } await sleep(80); };

  console.log('The file, as a reader opens it (default choices: the page as it is, by day, six fields, Excel not allowed)');
  const want0 = await dash({});
  const E1 = await makeExec({}), html1 = fs.readFileSync(E1.file, 'utf8'), P1 = payloadOf(E1.file);
  check('the download has a plain file name with the data’s date', /^TAKWEEN - Order Fulfillment - Executive - \d{4}-\d{2}-\d{2}\.html$/.test(E1.name), E1.name);
  check('the file is small and compressed: summarised lines, not the rows (under 400 KB here, ' + P1.n + ' lines from ' + want0.rows + ' rows)', E1.size < 400 * 1024 && /"z":"gzip"/.test(html1) && P1.n < want0.rows && P1.n > 100, (E1.size / 1024).toFixed(0) + ' KB');
  const hosts = [...new Set((html1.match(/https?:\/\/[^\s"'<>)\\]+/g) || []).map((u) => u.split('/').slice(0, 3).join('/')))].filter((u) => ['http://schemas.openxmlformats.org', 'http://www.w3.org'].indexOf(u) < 0);
  check('one self-contained ASCII page: no outside script, style, font or image, no web host named (only the Excel writer’s XML namespaces), a Content-Security-Policy that allows no connection', !/[^\x00-\x7F]/.test(html1) && !/<script[^>]+src=|<link[^>]+href=|@import|url\(\s*["']?https?:/i.test(html1) && hosts.length === 0 && /connect-src 'none'/.test(html1) && /default-src 'none'/.test(html1) && !/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(html1), hosts.join(' '));
  const rowsInfo = await p.evaluate(() => { const R = window.__T.S.rows, u = (k) => [...new Set(R.map((r) => r[k]).filter(Boolean))]; return { bp: u('bp').slice(0, 40), sku: u('sku').slice(0, 40), desc: u('desc').slice(0, 20), g: u('g') }; });
  const j1 = JSON.stringify(P1), leaked = rowsInfo.bp.concat(rowsInfo.sku, rowsInfo.desc).filter((v) => String(v).length > 3 && j1.indexOf(String(v)) >= 0);
  check('fields left out are not in the file at all: no customer name, no item code, no description (Customer, SKU and Product group unticked); the footer names what was left out', leaked.length === 0 && P1.dims.map((d) => d.k).join() === 'rg,p,c,ch,dp,s' && P1.left.join() === 'Product group,Customer (BP),SKU', leaked.slice(0, 3).join(' | ') + ' dims ' + P1.dims.map((d) => d.k).join());
  const x1 = await openExec(E1.file), got0 = await xAgg(x1), bad0 = same(want0, got0);
  check('the page opens with no error, no warning and no request; its totals equal the dashboard’s (Dispatch, Daily FC, CDP, Monthly FC, Fulfillment, Attainment, FC accuracy, Dispatch ÷ CDP, Bias, Shortfall, Oversupply)', x1._errs.length === 0 && bad0.length === 0, x1._errs.slice(0, 2).join(' | ') + ' ' + bad0.join());
  const k1 = await x1.evaluate(() => [...document.querySelectorAll('.kpi')].map((k) => [k.querySelector('.l').textContent, k.querySelector('.v').firstChild.textContent]));
  const kWant = [['Dispatch', fmtShort(want0.a)], ['Daily FC', fmtShort(want0.f)], ['Fulfillment', (want0.fulfil * 100).toFixed(1) + '%'], ['Attainment', (want0.attain * 100).toFixed(1) + '%'], ['FC accuracy', (want0.fcacc * 100).toFixed(1) + '%']];
  check('five KPI cards, with the dashboard’s figures as written', JSON.stringify(k1) === JSON.stringify(kWant), JSON.stringify(k1));
  const lay = await x1.evaluate(() => ({ charts: document.querySelectorAll('#main .card svg').length, cards: document.querySelectorAll('#main .card').length, ins: document.querySelectorAll('.in').length, tables: document.querySelectorAll('#main table').length, slicers: [...document.querySelectorAll('#sl .sg .h')].map((h) => h.firstChild.textContent.trim()), xl: !document.getElementById('bSet').hidden, asof: document.getElementById('asof').textContent, title: document.title, logo: !document.getElementById('logo').hidden }));
  check('the Overview: four charts, the Top 5 table, the matrix and the key insights; the slicers are the shared fields and the days; logo, title and “Data as of”', lay.charts === 4 && lay.cards === 6 && lay.tables === 2 && lay.ins >= 2 && lay.slicers.join('|') === 'Days|Region|Product|Category|Channel|Depot|HO/WR Size' && /Data as of\d+ \w+ \d{4}/.test(lay.asof) && lay.logo && /180 Takween Solutions/.test(lay.title), JSON.stringify(lay));
  check('Excel not allowed: the page has no settings button and no Excel button', lay.xl === false && !(await x1.evaluate(() => /excel/i.test(document.getElementById('fit').innerText))));

  console.log('Slicers on the page against the same slicers in the dashboard');
  const vals = await p.evaluate(() => { const R = window.__T.S.rows, u = (k) => [...new Set(R.map((r) => r[k]).filter(Boolean))]; return { rg: u('rg'), p: u('p'), c: u('c'), ch: u('ch'), dp: u('dp'), s: u('s'), d: [...new Set(R.map((r) => r.d))].sort() }; });
  /* selections a reader can reach: each is taken from real lines, so every value picked has data under the ones before it */
  const smp = await p.evaluate(() => window.__T.S.rows.filter((r, i) => i % 37 === 0 && (r.k === 'a' || r.k === 'f') && r.rg && r.p && r.c && r.ch && r.dp && r.s).slice(0, 300).map((r) => ({ rg: r.rg, p: r.p, c: r.c, ch: r.ch, dp: r.dp, s: r.s, d: r.d })));
  let seed = 440; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, row = () => smp[Math.floor(rnd() * smp.length)], other = (r, k) => { for (let i = 0; i < 200; i++) { const x = row(); if (x[k] !== r[k]) return x; } return r; };
  const r1 = row(), r2 = row(), r3 = row(), r4 = row(), r5 = row(), r2b = other(r2, 'ch'), r4b = other(r4, 's');
  const combos = [{ p: ['Orvex'] }, { p: [r1.p], ch: [r1.ch] }, { ch: [r2.ch, r2b.ch], c: [r2.c] }, { from: vals.d[3], to: vals.d[11] }, { dp: [r3.dp], from: r3.d, to: r3.d }, { s: [r4.s, r4b.s], rg: [r4.rg] }, { c: [r5.c], dp: [r5.dp], ch: [r5.ch] }];
  let slBad = [], slN = 0;
  for (const f of combos) { const w = await dash(f); await xSel(x1, f); const g = await xAgg(x1), bad = same(w, g); slN++; if (bad.length) slBad.push(JSON.stringify(f) + ' → ' + bad.join()); }
  check('under ' + slN + ' selections (product, channel, category, depot, size, region, one day, a range of days) every figure equals the dashboard’s for the same selection', slBad.length === 0, slBad.slice(0, 2).join(' ; '));
  await dash({}); await xSel(x1, { p: ['Orvex'] });
  const grey = await x1.evaluate(() => { const V = window.__XV, na = [...document.querySelectorAll('.sb[data-s="s"].na')].map((b) => +b.getAttribute('data-i')), sx = V.D.X.s, L = V.pick(), has = new Set(L.map((l) => sx[l])); return { na: na.length, wrong: na.filter((i) => has.has(i)).length, on: document.querySelectorAll('.sb[data-s="s"]:not(.na)').length, chip: document.getElementById('selline').textContent }; });
  check('with Orvex chosen, the sizes that have no Orvex are greyed out and cannot be picked; the selection is written above the page', grey.na > 0 && grey.wrong === 0 && grey.on > 0 && /Product: Orvex/.test(grey.chip), JSON.stringify(grey));
  await x1.click('.sb[data-s="s"].na', { force: true }).catch(() => {}); await sleep(80); const stillOne = await x1.evaluate(() => Object.keys(window.__XV.F.sel).filter((k) => window.__XV.F.sel[k].length).join());
  await x1.click('#slR'); await sleep(80); const reset = same(want0, await xAgg(x1));
  check('a greyed-out value does nothing when clicked; Reset brings back every figure', stillOne === 'p' && reset.length === 0, stillOne + ' ' + reset.join());

  console.log('The drill-down pop-up');
  await x1.click('.kpi'); await sleep(200);
  const pop1 = await x1.evaluate(() => ({ open: !document.getElementById('ovl').hidden, head: document.querySelector('#pop .cnt').textContent, rows: document.querySelectorAll('#pop .pb tbody tr[data-d]').length, tot: [...document.querySelectorAll('#pop tr.tot td')].map((t) => t.textContent), charts: document.querySelectorAll('#pop .pch svg').length, xl: !!document.getElementById('pSet'), by: document.getElementById('pBy').value }));
  check('a KPI card opens the pop-up: the selection’s line count and totals, a grouped table with a totals row, three charts on top, and no settings button (Excel not allowed)', pop1.open && /summarised lines/.test(pop1.head) && pop1.rows >= 2 && pop1.tot[0] === 'Total' && pop1.charts === 3 && !pop1.xl, JSON.stringify(pop1).slice(0, 260));
  await x1.selectOption('#pBy', 'ch'); await sleep(120);
  const chName = await x1.evaluate(() => document.querySelector('#pop .pb tbody tr[data-d] td').textContent); await x1.click('#pop .pb tbody tr[data-d]'); await sleep(150);
  const wCh = await dash({ ch: [chName] }), nar = await x1.evaluate(() => ({ chips: [...document.querySelectorAll('#pop .pc .chip')].map((c) => c.textContent.replace('×', '').trim()), st: window.__XV.state().pop.chips }));
  const gCh = await xAgg(x1, nar.st), badCh = same(wCh, gCh);
  check('clicking a row narrows the pop-up to it (a removable chip); the narrowed totals equal the dashboard’s for that channel', nar.chips.some((c) => c === 'Channel: ' + chName) && badCh.length === 0, nar.chips.join(' | ') + ' ' + badCh.join());
  const totRow = await x1.evaluate(() => { const th = [...document.querySelectorAll('#pop .pb thead th')].map((t) => t.textContent), td = [...document.querySelectorAll('#pop tr.tot td')].map((t) => t.textContent); return { disp: td[th.indexOf('Dispatch')], ful: td[th.indexOf('Fulfillment')] }; });
  check('the pop-up’s totals row shows that channel’s Dispatch and Fulfillment as the dashboard has them', totRow.disp === Math.round(wCh.a).toLocaleString('en-US') && totRow.ful === (wCh.fulfil * 100).toFixed(1) + '%', JSON.stringify(totRow));
  await x1.click('#pop [data-view="lines"]'); await sleep(200);
  const lines = await x1.evaluate(() => ({ shown: document.querySelectorAll('#pop .pb tbody tr:not(.tot)').length, n: document.getElementById('pN').textContent, note: document.querySelector('#pop .note').textContent, heads: [...document.querySelectorAll('#pop .pb thead th')].map((t) => t.textContent).join('|') }));
  check('“All lines” lists the summarised lines with every shared field as a column, 600 at most on screen, and says so when there are more', lines.shown <= 600 && lines.shown > 0 && /^Day\|Region\|Product\|Category\|Channel\|Depot\|HO\/WR Size\|/.test(lines.heads) && (lines.shown < 600 || /first 600 of/.test(lines.note)), lines.n + ' · ' + lines.shown + ' shown');
  await x1.fill('#pQ', 'Lumora'); await sleep(200); const srch = await x1.evaluate(() => ({ rows: [...document.querySelectorAll('#pop .pb tbody tr:not(.tot)')].map((r) => r.textContent), focus: document.activeElement.id }));
  check('the search narrows the table as you type and keeps the cursor in the box', srch.rows.length > 0 && srch.rows.every((t) => /Lumora/.test(t)) && srch.focus === 'pQ', srch.rows.length + ' rows');
  await x1.fill('#pQ', ''); await x1.click('#pop [data-view="grp"]'); await sleep(120); await x1.selectOption('#pBy', 's'); await sleep(120); await x1.click('#pop th[data-sort="a"]'); await sleep(120);
  const sorted = await x1.evaluate(() => { const th = [...document.querySelectorAll('#pop .pb thead th')].map((t) => t.textContent), i = th.indexOf('Dispatch'); return [...document.querySelectorAll('#pop .pb tbody tr[data-d]')].map((r) => +r.children[i].textContent.replace(/,/g, '')); });
  check('a click on a column header sorts by it (Dispatch, largest first)', sorted.length > 2 && sorted.every((v, i) => i === 0 || sorted[i - 1] >= v), sorted.slice(0, 5).join(' '));
  await x1.click('#pop .pc .chip button'); await sleep(120); const unchip = await x1.evaluate(() => window.__XV.state().pop.chips.length); await x1.keyboard.press('Escape'); await sleep(100);
  check('a chip’s × takes the narrowing off; Esc closes the pop-up', unchip === 0 && await x1.evaluate(() => document.getElementById('ovl').hidden));
  const bar = await x1.evaluate(() => { const g = [...document.querySelectorAll('#main .card')].filter((c) => /Fulfillment by channel/.test(c.querySelector('h3').textContent))[0].querySelector('svg g[data-d]'); const r = g.getBoundingClientRect(); return { d: JSON.parse(g.getAttribute('data-d')), x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await x1.mouse.click(bar.x, bar.y); await sleep(200); const barPop = await x1.evaluate(() => ({ chips: window.__XV.state().pop.chips, name: (document.querySelector('#pop .pc .chip:last-child') || {}).textContent || '' })); const barCh = await x1.evaluate((i) => window.__XV.D.dims.filter((d) => d.k === 'ch')[0].v[i], bar.d.ch);
  const wBar = await dash({ ch: [barCh] }), gBar = await xAgg(x1, barPop.chips);
  check('a click on a chart’s bar (with the mouse) opens the pop-up on that bar: ' + barCh, barPop.chips.length === 1 && barPop.chips[0].k === 'ch' && same(wBar, gBar).length === 0, barPop.name);
  await x1.keyboard.press('Escape'); await dash({});
  await x1.click('#tabs [data-tab="an"]'); await sleep(200);
  const an = await x1.evaluate(() => ({ cards: [...document.querySelectorAll('#main .card h3')].map((h) => h.firstChild.textContent), cum: [...document.querySelectorAll('#main .card')].filter((c) => /Pareto/.test(c.textContent))[0].querySelectorAll('svg g[data-d]').length }));
  check('the Analysis tab: the day-by-day KG, the rates by day, the Top 10 shortfalls (Pareto with the running share), a split chart and the breakdowns', an.cards.length >= 7 && /Dispatch, Daily FC and CDP by day/.test(an.cards[0]) && /Fulfillment and attainment by day/.test(an.cards[1]) && /Top 10 shortfalls by HO\/WR size \(Pareto\)/.test(an.cards[2]) && an.cum > 2 && an.cum <= 10, an.cards.join(' | '));
  await x1.click('#tabs [data-tab="ov"]'); await sleep(100);

  console.log('Screens: fits like a slide, tables on one line');
  const fitBad = [];
  for (const w of [2560, 1920, 1600, 1366, 1100]) { await x1.setViewportSize({ width: w, height: 900 }); await sleep(260); for (const tab of ['ov', 'an']) { await x1.click('#tabs [data-tab="' + tab + '"]'); await sleep(140);
      const r = await x1.evaluate(() => ({ page: document.documentElement.scrollWidth - window.innerWidth, cards: [...document.querySelectorAll('#main .card, .kpi, .in, #sl')].filter((c) => c.scrollWidth > c.clientWidth + 1).length, tw: [...document.querySelectorAll('#main .tw')].filter((c) => c.scrollWidth > c.clientWidth + 1).length, wrap: [...document.querySelectorAll('#main td:not(.w), #main th:not(.mxh)')].filter((c) => getComputedStyle(c).whiteSpace !== 'nowrap').length, phone: document.body.classList.contains('phone'), zoom: document.getElementById('fit').style.zoom }));
      if (r.page > 1 || r.cards || r.tw || r.wrap || r.phone || Math.abs(parseFloat(r.zoom) - w / 1600) > 0.001) fitBad.push(w + '/' + tab + ' ' + JSON.stringify(r)); } }
  check('at 2,560, 1,920, 1,600, 1,366 and 1,100 px, on both tabs: the page is scaled from its 1,600 px design (zoom = width ÷ 1,600), nothing scrolls sideways — no page, card or table — and every table cell stays on one line', fitBad.length === 0, fitBad.slice(0, 2).join(' ; '));
  await x1.setViewportSize({ width: 390, height: 844 }); await sleep(300); await x1.click('#tabs [data-tab="ov"]'); await sleep(150);
  const ph = await x1.evaluate(() => ({ phone: document.body.classList.contains('phone'), page: document.documentElement.scrollWidth - window.innerWidth, kp: getComputedStyle(document.querySelector('.kpis')).gridTemplateColumns.split(' ').length, slOpen: getComputedStyle(document.querySelector('#sl .sgs')).display }));
  await x1.click('#slT'); await sleep(120); const phOpen = await x1.evaluate(() => getComputedStyle(document.querySelector('#sl .sgs')).display);
  check('at 390 px the page is stacked (two KPI cards a row), does not scroll sideways, and the slicers fold behind “Show”', ph.phone && ph.page <= 1 && ph.kp === 2 && ph.slOpen === 'none' && phOpen === 'block', JSON.stringify(ph));
  await x1.click('.kpi'); await sleep(200); const phPop = await x1.evaluate(() => { const r = document.getElementById('pop').getBoundingClientRect(); return { w: Math.round(r.width), iw: window.innerWidth }; }); await x1.keyboard.press('Escape');
  await x1.setViewportSize({ width: 1600, height: 1000 }); await sleep(250); await x1.click('.kpi'); await sleep(200); await x1.setViewportSize({ width: 1200, height: 800 }); await sleep(350);
  const rePop = await x1.evaluate(() => { const pp = document.getElementById('pop'), r = pp.getBoundingClientRect(); return { right: Math.round(r.right), bottom: Math.round(r.bottom), iw: window.innerWidth, ih: window.innerHeight, zoom: pp.style.zoom }; }); await x1.keyboard.press('Escape');
  check('the pop-up fills a phone’s screen, and an open pop-up is fitted again when the window changes size', phPop.w === phPop.iw && rePop.right <= rePop.iw && rePop.bottom <= rePop.ih && Math.abs(parseFloat(rePop.zoom) - 1200 / 1600) < 0.01, JSON.stringify(phPop) + ' ' + JSON.stringify(rePop));
  await x1.setViewportSize({ width: 1600, height: 1000 }); await x1.emulateMedia({ media: 'print' }); await sleep(150);
  const pr = await x1.evaluate(() => ({ sl: getComputedStyle(document.getElementById('sl')).display, btn: getComputedStyle(document.getElementById('bPr')).display, tabs: getComputedStyle(document.getElementById('tabs')).display, kpis: document.querySelectorAll('.kpi').length })); await x1.emulateMedia({ media: 'screen' });
  check('Print / PDF has its own layout: the slicers, the buttons and the tabs are left off the paper, the cards stay', pr.sl === 'none' && pr.btn === 'none' && pr.tabs === 'none' && pr.kpis === 5, JSON.stringify(pr));
  check('after all of that the Executive page logged no error and no warning', x1._errs.length === 0, x1._errs.slice(0, 3).join(' | ')); await x1.close();

  console.log('What you choose to share');
  await dash({ p: ['Orvex'], ch: [vals.ch[0]] }); const wPage = await dash({ p: ['Orvex'], ch: [vals.ch[0]] });
  const E2 = await makeExec({ scope: 'page', dims: { bp: true } }), P2 = payloadOf(E2.file), x2 = await openExec(E2.file), g2 = await xAgg(x2);
  const j2 = JSON.stringify(P2), bpIn = rowsInfo.bp.filter((v) => j2.indexOf(v) >= 0).length;
  check('“The page as it is now” carries the page’s slicers: only Orvex and that channel are in the file, and its totals are that selection’s', P2.dims.filter((d) => d.k === 'p')[0].v.join() === 'Orvex' && P2.dims.filter((d) => d.k === 'ch')[0].v.join() === vals.ch[0] && same(wPage, g2).length === 0, same(wPage, g2).join());
  check('with Customer ticked, the customers are in the file and get a slicer with a search box; SKU still is not', bpIn > 0 && P2.dims.some((d) => d.k === 'bp' && d.show) && !P2.dims.some((d) => d.k === 'sku') && await x2.evaluate(() => !!document.querySelector('#sl [data-sq="bp"]') || document.querySelectorAll('.sb[data-s="bp"]').length > 0), bpIn + ' customers');
  await x2.close();
  const E3 = await makeExec({ scope: 'all', dims: { bp: false } }), P3 = payloadOf(E3.file), x3 = await openExec(E3.file), g3 = await xAgg(x3), wAll = await dash({});
  check('“Everything loaded” ignores the page’s slicers: both products are in the file and the totals are the whole data’s', P3.dims.filter((d) => d.k === 'p')[0].v.length === 2 && same(wAll, g3).length === 0, same(wAll, g3).join()); await x3.close();
  const EW = await makeExec({ scope: 'all', pg: 'week' }), PW = payloadOf(EW.file), xw = await openExec(EW.file), gw = await xAgg(xw); await xw.close();
  const EM = await makeExec({ scope: 'all', pg: 'month' }), PM = payloadOf(EM.file), xm = await openExec(EM.file), gm = await xAgg(xm), mLab = await xm.evaluate(() => document.querySelector('#sl .sg .h') ? document.querySelector('#sl .sg .h').firstChild.textContent : ''); await xm.close();
  check('by week and by month the totals stay the same and the file gets smaller (' + P3.n + ' lines by day, ' + PW.n + ' by week, ' + PM.n + ' by month)', same(wAll, gw).length === 0 && same(wAll, gm).length === 0 && PW.n < P3.n && PM.n < PW.n && PW.periods.every((d) => new Date(d + 'T00:00:00Z').getUTCDay() === 1) && /^\d{4}-\d{2}$/.test(PM.periods[0]) && EM.size < E3.size, PW.periods.length + ' weeks, ' + PM.periods.length + ' month(s)');
  const EK = await makeExec({ scope: 'all', kpis: ['cdp', 'short', 'over'], sec: { ins: false, an: false, top: false, mx: false, drill: false } }), xk = await openExec(EK.file);
  const kk = await xk.evaluate(() => ({ kpis: [...document.querySelectorAll('.kpi .l')].map((k) => k.textContent), ins: document.querySelectorAll('.in').length, tabs: document.getElementById('tabs').hidden, tables: document.querySelectorAll('#main table').length })); await xk.click('.kpi'); await sleep(150); const noPop = await xk.evaluate(() => document.getElementById('ovl').hidden);
  check('the page shows what was ticked and nothing else: three chosen KPI cards, no insights, no Analysis tab, no Top 5, no matrix, and no pop-up on a click', kk.kpis.join() === 'CDP,Shortfall,Oversupply' && kk.ins === 0 && kk.tabs && kk.tables === 0 && noPop && xk._errs.length === 0, JSON.stringify(kk)); await xk.close();
  await makeExec({ scope: 'all', kpis: ['a', 'f', 'fulfil', 'attain', 'fcacc'], sec: { ins: true, an: true, top: true, mx: true, drill: true } }); /* back to the full page for the next files */
  const noK = await makeExec({ kpis: [], expectError: true });
  check('a file with no KPI card is refused with the reason, and nothing is downloaded', /at least one KPI/.test(noK.error), noK.error);
  await p.keyboard.press('Alt+Shift+E'); await p.waitForSelector('#xfPw'); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf');
  const remembered = await p.evaluate(() => ({ scope: document.querySelector('input[name="xfScope"]:checked').value, k: [...document.querySelectorAll('[data-xfk]:checked')].map((c) => c.getAttribute('data-xfk')).join(), an: document.querySelector('[data-xfp="an"]').checked })); await closeModal();
  check('the panel remembers the last choices (everything loaded, the five KPI cards, the Analysis tab)', remembered.scope === 'all' && remembered.k === 'a,f,fulfil,attain,fcacc' && remembered.an, JSON.stringify(remembered));

  console.log('Excel for the reader');
  const EX = await makeExec({ scope: 'all', excel: 'on', dims: { sku: true } }), xx = await openExec(EX.file);
  const grab = async (x, click) => { const [d] = await Promise.all([x.waitForEvent('download', { timeout: 60000 }), click()]); const f = path.join(TMP, 'x' + (++seq) + '.xlsx'); await d.saveAs(f); return { wb: XLSX.read(fs.readFileSync(f), { cellDates: false }), name: d.suggestedFilename() }; };
  await xx.evaluate(() => { window.showSaveFilePicker = undefined; }); /* the Save-As dialog cannot be driven here; without it the page downloads, which is the path checked */
  const gear = await xx.evaluate(() => { const g = document.getElementById('bSet'), r = g.getBoundingClientRect(), cs = getComputedStyle(g); return { shown: !g.hidden, round: cs.borderRadius === '50%' && Math.abs(r.width - r.height) < 0.5, svg: !!g.querySelector('svg'), name: g.getAttribute('aria-label'), xlBtn: [...document.querySelectorAll('#hd button')].some((x) => /excel/i.test(x.textContent)) }; });
  check('Excel without a password: the page has a round settings button (a gear, named “Settings”) and no Excel button', gear.shown && gear.round && gear.svg && gear.name === 'Settings' && !gear.xlBtn, JSON.stringify(gear));
  await xSel(xx, { p: ['Orvex'] }); const wS = await dash({ p: ['Orvex'] }); await xx.click('#bSet'); await sleep(150);
  const dlg = await xx.evaluate(() => ({ title: document.getElementById('popT').textContent, sec: (document.querySelector('#sD h3') || {}).textContent, ask: !!document.getElementById('uP') }));
  check('the settings button opens Settings with the Excel export in it (no password asked in this file)', dlg.title === 'Settings' && dlg.sec === 'Excel export' && !dlg.ask, JSON.stringify(dlg));
  const X1 = await grab(xx, () => xx.click('#xG')), ws = X1.wb.Sheets.Data, aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true }), hd = aoa[0];
  const col = (nm) => hd.indexOf(nm), sumc = (nm) => aoa.slice(1).reduce((t, r) => t + (+r[col(nm)] || 0), 0), lineN = await xx.evaluate(() => window.__XV.pick().length);
  const skuCol = col('SKU'), skuCells = aoa.slice(1, 60).map((r, i) => ws[XLSX.utils.encode_cell({ r: i + 1, c: skuCol })]), dCell = ws.A2;
  check('the Excel export (rows in view): sheets Data, Summary and Selection; one row per summarised line in view; the KG columns add up to the dashboard’s figures for Orvex', X1.wb.SheetNames.join() === 'Data,Summary,Selection' && aoa.length - 1 === lineN && Math.abs(sumc('Dispatch KG') - wS.a) < 0.01 && Math.abs(sumc('Daily FC KG') - wS.f) < 0.01 && Math.abs(sumc('CDP KG') - wS.cdp) < 0.01 && Math.abs(sumc('Monthly FC KG') - wS.m) < 0.01, X1.wb.SheetNames.join() + ' · ' + (aoa.length - 1) + ' rows');
  check('codes are text: every SKU cell is a text cell although it is all digits; the day is a real date; the file name is plain', skuCells.every((c) => c && c.t === 's' && /^\d+$/.test(c.v)) && dCell.t === 'n' && /^\d{2}-[A-Za-z]{3}-\d{4}$/.test(String(dCell.w || '')) && dCell.v > 40000 && /^[A-Za-z0-9._ -]+\.xlsx$/.test(X1.name), X1.name + ' · ' + JSON.stringify(skuCells[0]) + ' · ' + JSON.stringify(dCell));
  const selRows = XLSX.utils.sheet_to_json(X1.wb.Sheets.Selection, { header: 1 }).map((r) => r.join(': ')), sumRows = XLSX.utils.sheet_to_json(X1.wb.Sheets.Summary, { header: 1, raw: true });
  const sFul = (sumRows.filter((r) => r[0] === 'Fulfillment')[0] || [])[1];
  check('the Selection sheet names the slicers, the volume reading, the formulas and the deviation level; the Summary sheet holds the selection’s KPIs (Fulfillment as the dashboard has it)', selRows.some((r) => /Slicer: Product: Orvex/.test(r)) && selRows.some((r) => /Volume: HO\/WR KG/.test(r)) && selRows.some((r) => /Fulfillment formula/.test(r)) && selRows.some((r) => /Deviation level/.test(r)) && near(sFul, wS.fulfil), selRows.slice(0, 8).join(' | '));
  await xx.click('#bSet'); await sleep(120); await xx.check('input[name="xr"][value="all"]'); await xx.uncheck('[data-xc="sku"]'); const X2 = await grab(xx, () => xx.click('#xG')), aoa2 = XLSX.utils.sheet_to_json(X2.wb.Sheets.Data, { header: 1, raw: true });
  const wA = await dash({});
  check('“All rows in the file” leaves the slicers out, and an unticked column is not in the workbook', aoa2[0].indexOf('SKU') < 0 && Math.abs(aoa2.slice(1).reduce((t, r) => t + (+r[aoa2[0].indexOf('Dispatch KG')] || 0), 0) - wA.a) < 0.01 && aoa2.length - 1 === PayloadN(EX.file), (aoa2.length - 1) + ' rows');
  await xx.click('.kpi'); await sleep(200); await xx.selectOption('#pBy', 'ch'); await sleep(120);
  await xx.click('#pSet'); await sleep(150); const popDlg = await xx.evaluate(() => ({ what: document.querySelector('input[name="xr"]:checked').value, cols: document.getElementById('xCols').classList.contains('off') }));
  const X3 = await grab(xx, () => xx.click('#xG')), backPop = await xx.waitForFunction(() => !!document.getElementById('pBy') && !window.__XV.state().dlg, null, { timeout: 15000 }).then(() => true, () => false), by = XLSX.utils.sheet_to_json(X3.wb.Sheets['By Channel'], { header: 1, raw: true }), totR = by[by.length - 1];
  check('the pop-up has the same round settings button: its export offers “The details on screen” — sheets “By Channel”, Lines, Selection and Charts, with a Total row equal to the selection — and the pop-up comes back afterwards', popDlg.what === 'pop' && popDlg.cols && backPop && X3.wb.SheetNames.join() === 'By Channel,Lines,Selection,Charts' && totR[0] === 'Total' && Math.abs(totR[by[0].indexOf('Dispatch KG')] - wS.a) < 0.01 && near(totR[by[0].indexOf('Fulfillment')], wS.fulfil), X3.wb.SheetNames.join());
  check('the Excel page logged no error', xx._errs.length === 0, xx._errs.slice(0, 2).join(' | ')); await xx.close();
  const badPw = await makeExec({ scope: 'all', excel: 'lock', xpw: 'abcdefgh', expectError: true }), misPw = await makeExec({ scope: 'all', excel: 'lock', xpw: XL_PW, xpw2: XL_PW + '1', expectError: true }), samePw = await makeExec({ scope: 'all', excel: 'lock', xpw: PANEL_PW, expectError: true });
  check('“Behind a password” needs a real password, typed twice, and not the panel’s own', /easy to guess|at least 8/.test(badPw.error) && /match/.test(misPw.error) && /must differ from this panel/.test(samePw.error), badPw.error + ' | ' + misPw.error + ' | ' + samePw.error);
  const EL = await makeExec({ scope: 'all', excel: 'lock', dims: { sku: false } }), hL = fs.readFileSync(EL.file, 'utf8'), PL = payloadOf(EL.file), xl = await openExec(EL.file);
  const keptXl = await p.evaluate((pw) => { const s = window.__T.S.settings; return { has: !!(s.execXl && s.execXl.salt && s.execXl.ct && s.execXl.it === 210000 && s.execXl.at), plain: JSON.stringify(s).indexOf(pw) >= 0 }; }, XL_PW);
  check('the settings password is nowhere in the file or in the dashboard’s settings — only a sealed check of it (salt, 210,000 rounds)', hL.indexOf(XL_PW) < 0 && JSON.stringify(PL).indexOf(XL_PW) < 0 && PL.excel === 'lock' && PL.lock && PL.lock.it === 210000 && !!PL.lock.salt && hL.indexOf(PANEL_PW) < 0 && keptXl.has && !keptXl.plain, JSON.stringify(keptXl));
  const hid = await xl.evaluate(() => ({ gear: !document.getElementById('bSet').hidden, word: /excel|password/i.test(document.getElementById('fit').innerText), xlBtn: [...document.querySelectorAll('button')].some((x) => /excel/i.test(x.textContent)) })); await xl.click('.kpi'); await sleep(150); const hidPop = await xl.evaluate(() => ({ gear: !!document.getElementById('pSet'), word: /excel|password/i.test(document.getElementById('pop').innerText) })); await xl.keyboard.press('Escape');
  check('behind a password: the page and the pop-up show the round settings button and no Excel button or word about Excel', hid.gear && !hid.word && !hid.xlBtn && hidPop.gear && !hidPop.word, JSON.stringify(hid) + ' ' + JSON.stringify(hidPop));
  await xl.click('#bSet'); await sleep(200); const asked = await xl.evaluate(() => ({ pw: !!document.getElementById('uP'), title: document.getElementById('popT').textContent, xl: !!document.getElementById('xG') }));
  await xl.fill('#uP', 'wrong-password-1'); await xl.click('#uG'); await xl.waitForFunction(() => /does not open/.test(document.getElementById('uE').textContent), null, { timeout: 20000 }).catch(() => {}); const no = await xl.evaluate(() => ({ msg: document.getElementById('uE').textContent, xl: !!document.getElementById('xG') }));
  await xl.fill('#uP', XL_PW); await xl.click('#uG'); await xl.waitForFunction(() => !!document.getElementById('xG'), null, { timeout: 20000 }).catch(() => {}); const yes = await xl.evaluate(() => ({ title: document.getElementById('popT').textContent, sec: (document.querySelector('#sD h3') || {}).textContent, xl: !!document.getElementById('xG'), lockAgain: !!document.getElementById('xL') }));
  check('a click on the settings button asks for the password before anything else; a wrong one opens nothing; the right one opens Settings with the Excel export inside', asked.pw && asked.title === 'Settings' && !asked.xl && /does not open the settings/.test(no.msg) && !no.xl && yes.title === 'Settings' && yes.sec === 'Excel export' && yes.xl && yes.lockAgain, JSON.stringify(asked) + ' ' + JSON.stringify(no) + ' ' + JSON.stringify(yes));
  await xl.evaluate(() => { window.showSaveFilePicker = undefined; }); const X4 = await grab(xl, () => xl.click('#xG')); await sleep(200);
  await xl.click('#bSet'); await sleep(150); const again = await xl.evaluate(() => ({ direct: !!document.getElementById('xG') && !document.getElementById('uP') })); await xl.click('#xL'); await sleep(150); await xl.click('#bSet'); await sleep(150); const relock = await xl.evaluate(() => !!document.getElementById('uP') && !document.getElementById('xG')); await xl.keyboard.press('Escape');
  check('once the password is given the Excel export works (Data, Summary, Selection), Settings opens without asking again, and “Lock again” brings the password back', X4.wb.SheetNames.join() === 'Data,Summary,Selection' && again.direct && relock && xl._errs.length === 0, JSON.stringify(again) + ' ' + xl._errs.slice(0, 2).join(' | ')); await xl.close();
  await p.keyboard.press('Alt+Shift+E'); await p.waitForSelector('#xfPw'); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf');
  const keptUi = await p.evaluate(() => ({ note: (document.getElementById('xfXkept') || {}).textContent || '', inputs: document.getElementById('xfXnew').hidden, sel: document.querySelector('input[name="xfXl"]:checked').value })); await closeModal();
  const EL2 = await makeExec({ scope: 'all', excel: 'lock' }), PL2 = payloadOf(EL2.file), xl2 = await openExec(EL2.file); await xl2.click('#bSet'); await xl2.fill('#uP', XL_PW); await xl2.click('#uG'); const open2 = await xl2.waitForFunction(() => !!document.getElementById('xG'), null, { timeout: 20000 }).then(() => true, () => false); await xl2.close();
  check('the settings password is created once: the panel says which one is used and asks for nothing, and the next file opens with the same password', /settings password created on/.test(keptUi.note) && keptUi.inputs && keptUi.sel === 'lock' && PL2.lock.salt === PL.lock.salt && open2, keptUi.note.slice(0, 80));
  const EL3 = await makeExec({ scope: 'all', excel: 'lock', changeXl: true, xpw: 'Second-Harbour-77' }), PL3 = payloadOf(EL3.file), xl3 = await openExec(EL3.file); await xl3.click('#bSet'); await xl3.fill('#uP', XL_PW); await xl3.click('#uG'); await xl3.waitForFunction(() => /does not open/.test(document.getElementById('uE').textContent), null, { timeout: 20000 }).catch(() => {}); const oldNo = await xl3.evaluate(() => !document.getElementById('xG'));
  await xl3.fill('#uP', 'Second-Harbour-77'); await xl3.click('#uG'); const newYes = await xl3.waitForFunction(() => !!document.getElementById('xG'), null, { timeout: 20000 }).then(() => true, () => false); await xl3.close();
  check('“Change it” replaces the settings password for the files made from then on: the old one no longer opens a new file, the new one does', PL3.lock.salt !== PL.lock.salt && oldNo && newYes);

  console.log('The dashboard’s own settings travel');
  await p.click('#volSeg [data-vb="fp"]'); await sleep(900); const wFP = await dash({}); await p.click('#volSeg [data-vb="ho"]'); await sleep(900); const wHO = await dash({});
  const EB = await makeExec({ scope: 'all', excel: 'off', both: true }), PB = payloadOf(EB.file), xb = await openExec(EB.file), gHO = await xAgg(xb); await xb.click('#basis [data-b="1"]'); await sleep(150); const gFP = await xAgg(xb), bLab = await xb.evaluate(() => [...document.querySelectorAll('#basis button')].map((x) => x.textContent).join('|')); await xb.close();
  check('“Both volume readings”: a switch HO/WR KG | FP weight KG on the page; each side equals the dashboard under that Volume slicer', bLab === 'HO/WR KG|FP weight KG' && same(wHO, gHO).length === 0 && same(wFP, gFP).length === 0 && Math.abs(wFP.a - wHO.a) > 1, same(wHO, gHO).join() + ' / ' + same(wFP, gFP).join());
  await p.click('#volSeg [data-vb="fp"]'); await sleep(900); const EF = await makeExec({ scope: 'all', both: false }), PF = payloadOf(EF.file), xf = await openExec(EF.file), gF2 = await xAgg(xf); await xf.close(); await p.click('#volSeg [data-vb="ho"]'); await sleep(900);
  check('made under FP weight, the file is in FP weight and says so', PF.basis === 'FP weight KG' && !PF.M2 && same(wFP, gF2).length === 0, PF.basis + ' ' + same(wFP, gF2).join());
  await p.click('#optMfc'); await sleep(900); const wNoM = await dash({}); const EN = await makeExec({ scope: 'all' }), PN = payloadOf(EN.file), xn = await openExec(EN.file), gN = await xAgg(xn), nK = await xn.evaluate(() => /Monthly FC/.test(document.getElementById('fit').textContent)); await xn.close(); await p.click('#optMfc'); await sleep(900);
  check('with “Use Monthly FC” off, no Monthly FC is in the file or on its page, and the other figures are unchanged', !PN.M.m && PN.mfc === false && !nK && same(wNoM, gN, ['a', 'f', 'cdp', 'fulfil', 'attain', 'fcacc', 'short', 'over']).length === 0 && gN.m == null, JSON.stringify(Object.keys(PN.M)));
  /* a custom formula and another deviation level, saved the way the Formulas page saves them */
  await p.evaluate(() => { const S = window.__T.S; S.settings.formulas = { fulfil: '1 - SHORT / DFC', attain: 'min(1, DISP / DFC)' }; S.settings.grain = 'p_s_ch'; window.__T2.compileFormulas(); window.__T2.renderPage(); }); await sleep(500);
  const wC = await dash({}), EC = await makeExec({ scope: 'all', dims: { ch: false } }), PC = payloadOf(EC.file), xc = await openExec(EC.file), gC = await xAgg(xc); await xSel(xc, { p: ['Lumora'] }); const wC2 = await dash({ p: ['Lumora'] }), gC2 = await xAgg(xc); await xc.close();
  check('a custom Fulfillment formula and the deviation level “product × size × channel” travel: Channel is then locked into the file like Product and Size (unticking it is not possible), and the figures equal the dashboard’s', PC.grain === 'p_s_ch' && PC.formulas.fulfil === '1 - SHORT / DFC' && PC.dims.some((d) => d.k === 'ch' && d.show) && same(wC, gC).length === 0 && same(wC2, gC2).length === 0 && Math.abs(wC.fulfil - wHO.fulfil) > 1e-6, same(wC, gC).join() + ' ' + same(wC2, gC2).join());
  await p.evaluate(() => { const S = window.__T.S; delete S.settings.formulas; delete S.settings.grain; window.__T2.compileFormulas(); window.__T2.renderPage(); }); await sleep(400);
  const wBack = await dash({}); check('the dashboard itself is unchanged by any of this (the same totals as at the start)', same(want0, wBack).length === 0, same(want0, wBack).join());

  console.log('A file that cannot be read says so');
  const tplEmpty = path.join(TMP, 'empty.html'); fs.writeFileSync(tplEmpty, await p.evaluate(() => JSON.parse(document.getElementById('exec-template').textContent).html));
  const xe0 = await openExec(tplEmpty), m0 = await xe0.evaluate(() => document.getElementById('main').textContent); await xe0.close();
  const broken = path.join(TMP, 'broken.html'); fs.writeFileSync(broken, html1.replace(/("ct":"[A-Za-z0-9+\/]{200})[A-Za-z0-9+\/]{40}/, '$1' + 'A'.repeat(40)));
  const xe1 = await openExec(broken), m1 = await xe1.evaluate(() => document.getElementById('main').textContent), shown1 = await xe1.evaluate(() => document.querySelectorAll('.kpi').length); await xe1.close();
  check('the page without data says it is the empty template; a file with damaged data shows nothing and says to ask for it again', /empty Executive template/.test(m0) && /damaged or incomplete/.test(m1) && shown1 === 0, m0.slice(0, 60) + ' | ' + m1.slice(0, 60));

  console.log('Who can reach it');
  await p.click('#btnApp'); await p.check('input[name="dlMode"][value="data"]'); await sleep(300);
  await p.fill('#dlAu', 'owner'); await p.fill('#dlAp', ADMIN); await p.fill('#dlAp2', ADMIN); await p.fill('.rcp [data-r="u"]', 'viewer1'); await p.fill('.rcp [data-r="p"]', VIEW);
  const [dlp] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('#modalRoot .btn.pri')]); const SHARED = path.join(TMP, 'shared.html'); await dlp.saveAs(SHARED); await sleep(1500);
  const q = await ctx.newPage(), qe = []; q.on('pageerror', (e) => qe.push(e.message)); q.on('dialog', (d) => d.accept()); await q.addInitScript(() => { window.__TEST__ = true; }); await q.goto('file://' + SHARED); await q.waitForSelector('#lgU', { timeout: 60000 });
  await q.keyboard.press('Alt+Shift+E'); await sleep(300); const atLogin = await q.evaluate(() => !!document.querySelector('#modalRoot .modal'));
  const signIn = async (u, pw) => { await q.fill('#lgU', u); await q.fill('#lgP', pw); await q.click('#lgBtn'); await q.waitForFunction(() => window.__T && window.__T.S.ready && !document.getElementById('lgU'), null, { timeout: 90000 }); await sleep(1500); };
  await signIn('viewer1', VIEW); await q.keyboard.press('Alt+Shift+E'); await sleep(400);
  const vw = await q.evaluate(async () => { const hp = document.querySelector('.hpv'); let built = 'made'; try { await window.__XF.build(window.__XF.defaults(), ''); } catch (e) { built = e.message; } return { role: window.__T.S.role, admBtn: !!hp && !hp.hidden, exBtn: !!(document.getElementById('btnExec') || {}).offsetParent, modal: !!document.querySelector('#modalRoot .modal'), built }; });
  check('on the sign-in screen the keys do nothing; a signed-in Viewer has no Admin button and no Executive file button, the keys open nothing, and the export itself refuses (“can’t export”)', !atLogin && vw.role === 'viewer' && !vw.admBtn && !vw.exBtn && !vw.modal && /can.t export/.test(vw.built), JSON.stringify(vw));
  await q.click('#btnLock'); await q.waitForSelector('#lgU', { timeout: 30000 }); await signIn('owner', ADMIN); await q.keyboard.press('Alt+Shift+E'); await sleep(400);
  const ad = await q.evaluate(() => ({ ask: !!document.getElementById('xfPw'), forgot: !!document.getElementById('xfForgot') }));
  await q.fill('#xfPw', PANEL_PW); await q.click('#modalRoot .modal .btn.pri'); const adOpen = await q.waitForSelector('#modalRoot .xf', { timeout: 20000 }).then(() => true, () => false);
  check('the password travels with a saved copy: the Admin of that copy is asked for it, the same password opens the panel, and only an Admin is offered to replace a forgotten one', ad.ask && ad.forgot && adOpen && qe.length === 0, JSON.stringify(ad) + ' ' + qe.slice(0, 2).join(' | ')); await q.close();

  console.log('Speed: the faster grouping gives the same groups');
  const gb = await p.evaluate(() => { const F = window.__FAST, rows = window.__T.S.rows.slice(), out = { sets: 0, bad: [] };
    const eq = (A, B) => A.keys.length === B.keys.length && A.keys.every((k, j) => k === B.keys[j]) && A.lists.every((L, j) => L.length === B.lists[j].length && L.every((x, q) => x === B.lists[j][q]));
    [['p', 's'], ['p'], ['p', 'c', 's'], ['p', 'ch'], ['bp'], ['sku', 'bp'], ['rg', 'dp', 'ch', 'c'], ['d', 'p', 's', 'ch'], []].forEach((dims) => { out.sets++; if (!eq(F.groups(rows, dims), F.groupsRef(rows, dims))) out.bad.push(dims.join('+')); });
    /* rows made to trip the lookups: a value holding the separator, a number beside the same digits as text, empty, missing and zero values */
    const odd = [{ a: 'x\u0001y', b: 'z' }, { a: 'x', b: 'y\u0001z' }, { a: 5, b: 'q' }, { a: '5', b: 'q' }, { a: '', b: 'q' }, { b: 'q' }, { a: 0, b: 'q' }, { a: null, b: 'q' }, { a: 'x\u0001y', b: 'z' }, { a: 'x', b: 'y\u0001z' }];
    [['a', 'b'], ['a'], ['b', 'a']].forEach((dims) => { out.sets++; if (!eq(F.groups(odd, dims), F.groupsRef(odd, dims))) out.bad.push('odd ' + dims.join('+')); });
    out.groups = F.groups(rows, ['p', 's']).keys.length; return out; });
  check('grouping without a key text per row (v4.4.0) gives the same groups, in the same order, with the same rows as before, on ' + gb.sets + ' groupings of the data and of rows made to trip it', gb.bad.length === 0 && gb.groups > 5, gb.bad.join(' | '));
  check('no page errors or console errors in the dashboard', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing sent anywhere (no network request from the dashboard or from any Executive file)', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv440 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv440 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
  function PayloadN(f) { return payloadOf(f).n; }
})().catch((e) => { console.error(e); process.exit(1); });
