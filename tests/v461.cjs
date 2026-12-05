/* v4.6.1 · two repairs. Synthetic data only.
 * 1. Copy for email. The email's view pictures take seconds to build, and a browser lets a page write to the clipboard only
 *    right after a click; the copy began after the build, so it was refused, and the older copy command after it too.
 *    Checked here: the clipboard write starts in the click itself and lands when the email is ready; where the browser
 *    refuses, a "Copy the email" window opens above the builder with the email selected and its own Copy button; success
 *    is said only when the browser confirms it; a failed build says so and copies nothing; the window's HTML is cleaned.
 * 2. A new customer master not accepted. Checked here: ten versions of a customer master with four new customers (as it
 *    is, with a BOM, as Excel, with an "Invoice-to BP" column, with a "Date" column, its code column headed "Customer" or
 *    "Customer Account", a bigger second sheet, a title line above the headers) are all read as a customer master and the
 *    four new customers are found; sales files are still sales files; a smaller file is merged by default and the review
 *    says what it adds, changes and what Replace would remove; a code on two rows of the master is updated where it is
 *    read; a file with other column names can be named a customer or item master in "Match the columns"; kept after
 *    reopening; Arabic and hostile names; a phone.
 * Run:  node build.mjs && node tests/v461.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v461 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v461-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length).map(splitCsv);
const writeCsv = (f, rows, bom) => fs.writeFileSync(path.join(TMP, f), (bom ? '﻿' : '') + rows.map(joinCsv).join('\r\n'));
const writeXlsx = (f, sheets) => { const wb = XLSX.utils.book_new(); sheets.forEach(([nm, aoa]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), nm)); fs.writeFileSync(path.join(TMP, f), XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })); };

(async () => {
  console.log('v4.6.1 — Copy for email; a new customer master');
  make(TMP, 9000);
  /* ---------- the files ---------- */
  const cm = readCsv(path.join(TMP, 'customer-master-synthetic.csv')), H = cm[0], cCode = H.indexOf('LN Customer'), cName = H.indexOf('Customer Name'), cMir = H.indexOf('Meridian Code'), cItem = H.indexOf('Item Code');
  const EXP = JSON.parse(fs.readFileSync(path.join(TMP, 'masters-clean-synthetic.expect.json'), 'utf8')), NEW = EXP.notInCm; /* customers in the data, not in the master */
  const N1 = cm.length - 1, add = NEW.map((c, i) => { const r = cm[1].slice(); r[cCode] = c; if (cMir >= 0) r[cMir] = String(20000000 + i); r[cName] = 'New Customer ' + (i + 1); if (cItem >= 0) r[cItem] = c; return r; });
  const v2 = cm.map((r) => r.slice()).concat(add);
  writeCsv('m1.csv', cm); writeCsv('m2.csv', v2);
  const VARIANTS = [
    ['as it is (CSV)', 'm2.csv'],
    ['saved by Excel as CSV, with a BOM', 'm2bom.csv', () => writeCsv('m2bom.csv', v2, true)],
    ['as Excel', 'm2.xlsx', () => writeXlsx('m2.xlsx', [['Sheet1', v2]])],
    ['with an "Invoice-to BP" column (as an LN export has)', 'm2inv.xlsx', () => writeXlsx('m2inv.xlsx', [['Sheet1', v2.map((r, i) => r.concat([i ? r[cCode] : 'Invoice-to BP']))]])],
    ['with a "Date" column (created on)', 'm2date.xlsx', () => writeXlsx('m2date.xlsx', [['Sheet1', v2.map((r, i) => r.concat([i ? '2026-01-0' + (1 + i % 9) : 'Date']))]])],
    ['its code column headed "Customer"', 'm2cust.xlsx', () => writeXlsx('m2cust.xlsx', [['Sheet1', v2.map((r, i) => i ? r : r.map((h, j) => j === cCode ? 'Customer' : h))]])],
    ['its code column headed "Customer Account"', 'm2acc.xlsx', () => writeXlsx('m2acc.xlsx', [['Sheet1', v2.map((r, i) => i ? r : r.map((h, j) => j === cCode ? 'Customer Account' : (h === 'Meridian Code' ? 'Meridian Ref' : h)))]])],
    ['a bigger second sheet in the workbook (a helper list)', 'm2two.xlsx', () => writeXlsx('m2two.xlsx', [['Customers', v2], ['Lookup', [['Region', 'Area', 'Notes']].concat(Array.from({ length: 400 }, (_, i) => ['KSA', 'Area ' + (i % 7), 'note ' + i]))]])],
    ['a title line above the headers', 'm2title.xlsx', () => writeXlsx('m2title.xlsx', [['Sheet1', [['TAKWEEN', 'Customer Master', 'Updated Nov 2026']].concat(v2)]])]
  ];
  VARIANTS.forEach((v) => { if (v[2]) v[2](); });
  /* a smaller file: five customers as they are, one renamed, two new, a row with no code, a code on two rows */
  const RENAMED = cm[2][cCode], small = [H].concat(cm.slice(1, 7).map((r, i) => { const x = r.slice(); if (i === 1) x[cName] = x[cName] + ' (renamed)'; return x; }));
  NEW.slice(0, 2).forEach((c, i) => { const r = cm[1].slice(); r[cCode] = c; if (cMir >= 0) r[cMir] = String(30000000 + i); r[cName] = 'Small New ' + (i + 1); small.push(r); });
  { const r = cm[2].slice(); r[cCode] = ''; if (cMir >= 0) r[cMir] = ''; small.push(r); } small.push(cm[3].slice());
  writeCsv('small.csv', small);
  /* a code on two rows of the current master, then a file that renames it */
  const DUP = cm[5][cCode], mdup = cm.map((r) => r.slice()); { const r = cm[5].slice(); r[cName] = 'Second row of the same code'; mdup.push(r); }
  writeCsv('mdup.csv', mdup); writeCsv('rename.csv', [H, (() => { const r = cm[5].slice(); r[cName] = 'Renamed by merge'; return r; })()]);
  /* sales files that must stay sales files */
  const salesish = [['Customer Code', 'Customer Name', 'Invoice Date', 'Quantity', 'Item Code']].concat(Array.from({ length: 30 }, (_, i) => [cm[1 + (i % 5)][cCode], cm[1 + (i % 5)][cName], '2026-09-' + String(1 + (i % 20)).padStart(2, '0'), 10 + i, 'SKU' + (i % 3)]));
  writeXlsx('salesish.xlsx', [['Sheet1', salesish]]);
  writeCsv('txlist.csv', [['Customer Code', 'Customer Name', 'Item', 'Amount']].concat(Array.from({ length: 40 }, (_, i) => [cm[1 + (i % 5)][cCode], cm[1 + (i % 5)][cName], 'Item ' + (i % 4), String(100 + i)])));
  /* other column names: named a master in "Match the columns" */
  writeCsv('odd-cust.csv', [['Cust', 'Cust Description', 'Segment', 'Notes']].concat(cm.slice(1, 9).map((r) => [r[cCode], r[cName], 'Retail', ''])));
  writeCsv('odd-item.csv', [['Material Number', 'Material Text', 'Brand', 'Pack Type']].concat(Array.from({ length: 6 }, (_, i) => ['MAT' + (900 + i), 'Test material ' + i, 'Brand ' + (i % 2), i % 2 ? 'Tray' : 'Bulk'])));
  /* Arabic and hostile names */
  const ARAB = 'مؤسسة الخليج للتجارة', HOST = '<img src=x onerror="window.__pwn=1">Bad & Co', hostile = cm.map((r) => r.slice());
  { const r1 = cm[1].slice(); r1[cCode] = 'L8ARAB0001'; if (cMir >= 0) r1[cMir] = '40000001'; r1[cName] = ARAB; hostile.push(r1); const r2 = cm[1].slice(); r2[cCode] = 'L8HOST0001'; if (cMir >= 0) r2[cMir] = '40000002'; r2[cName] = HOST; hostile.push(r2); }
  writeCsv('hostile.csv', hostile);

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const open = async (perms, vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1500, height: 1000 } }); if (perms) await ctx.grantPermissions(perms);
    ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true;
      /* watch the clipboard calls without changing them: when they are made, and whether the browser confirmed them */
      window.__cb = []; window.addEventListener('click', () => { window.__clickAt = performance.now(); }, true);
      if (navigator.clipboard && navigator.clipboard.write) { const w = navigator.clipboard.write.bind(navigator.clipboard); navigator.clipboard.write = function (items) { const e = { api: 'write', after: Math.round(performance.now() - (window.__clickAt || 0)) }; window.__cb.push(e); return w(items).then((v) => { e.ok = true; return v; }, (x) => { e.ok = false; e.err = x && x.name; throw x; }); }; }
      const ex = document.execCommand.bind(document); document.execCommand = function (c, a, v) { const r = ex(c, a, v); if (c === 'copy') window.__cb.push({ api: 'execCommand', ok: r }); return r; }; });
    await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1000); };
    /* upload a file; on each dialog: pick a customer master action, stop at a title, or press the main button */
    const upload = async (f, o) => { o = o || {}; await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); const seen = [];
      for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; const t = await p.evaluate(() => document.querySelector('#modalRoot .modal h3').textContent); seen.push(t);
        if (o.stopAt && o.stopAt.test(t)) return seen;
        if (o.act && /^Customer master/.test(t)) await p.selectOption('#modalRoot [data-cmact]', o.act).catch(() => {});
        if (/^Match the columns/.test(t)) { await p.click('#modalRoot .modal .mfoot .btn'); await sleep(500); break; } /* Cancel: not read as a master */
        await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1300); return seen; };
    return { ctx, p, go, upload }; };
  const cmState = (p, codes) => p.evaluate((codes) => ({ items: window.__T.S.cm ? window.__T.S.cm.items.length : 0, found: codes.filter((c) => window.__T2.custName(c)).length, names: codes.map((c) => window.__T2.custName(c)) }), codes || []);
  const toast = (p) => p.evaluate(() => document.getElementById('toast').textContent);

  /* ======================================================== 1 · Copy for email */
  console.log('\n1. Copy for email, where the browser allows the copy (Chrome and Edge as they are set up)');
  const A = await open(['clipboard-read', 'clipboard-write']); await A.upload('compiled-data-synthetic.xlsx'); await A.go('overview');
  const builder = async (X) => { await X.p.click('#btnEmail'); await X.p.waitForSelector('#modalRoot .ebmodal'); await sleep(1500); };
  const copyBtn = (X) => X.p.locator('#modalRoot .modal .mfoot .btn', { hasText: 'Copy for email' });
  await builder(A);
  { const views = await A.p.evaluate(() => (document.getElementById('ebViews') || {}).textContent || '');
    await copyBtn(A).click(); await sleep(400);
    const st0 = await A.p.evaluate(() => (document.getElementById('ebStat') || { textContent: '' }).textContent);
    check('the builder says what is happening, in the dialog', /^Building the email \(3 views\)/.test(st0), st0);
    /* wait without touching the page (a call from outside counts as a click and would keep the click's permission alive) */
    await sleep(12000); await A.p.waitForFunction(() => /Copied|Couldn't|did not allow/.test((document.getElementById('ebStat') || { textContent: '' }).textContent), null, { timeout: 90000 }).catch(() => {});
    const cb = await A.p.evaluate(() => window.__cb.slice()), st = await A.p.evaluate(() => (document.getElementById('ebStat') || { textContent: '' }).textContent);
    check('the clipboard write starts in the click itself, before the views are built', cb.length >= 1 && cb[0].api === 'write' && cb[0].after < 200, JSON.stringify(cb[0]));
    check('the browser confirmed it once the email was ready', cb[0].ok === true && cb.length === 1, JSON.stringify(cb));
    check('the dialog says Copied only after that', /^Copied — paste into your email/.test(st), st);
    const clip = await A.p.evaluate(async () => { const it = (await navigator.clipboard.read())[0], html = await (await it.getType('text/html')).text(), txt = await (await it.getType('text/plain')).text(); return { html, txt }; });
    const imgs = (clip.html.match(/<img\b/gi) || []).length, figs = (clip.html.match(/Figure \d — /g) || []).length;
    check('the clipboard holds the email: subject and text as plain text, the HTML with the logo and the three views', /^Subject: /.test(clip.txt) && /Dear Team/.test(clip.txt) && imgs === 4 && figs === 3 && /Overview/.test(views), imgs + ' pictures, ' + figs + ' figures'); }
  { const [d] = await Promise.all([A.p.waitForEvent('download', { timeout: 90000 }), A.p.click('#modalRoot .mfoot button:has-text("Open in Outlook (.eml)")')]); const t = fs.readFileSync(await d.path(), 'utf8');
    check('Open in Outlook (.eml) still saves the draft', /^Subject: =\?UTF-8\?B\?/m.test(t) && /Content-ID: <view3>/.test(t), d.suggestedFilename()); }
  { const [d] = await Promise.all([A.p.waitForEvent('download', { timeout: 90000 }), A.p.click('#modalRoot .mfoot button:has-text("Download Word")')]); const sz = fs.statSync(await d.path()).size;
    check('Download Word still saves the draft', /\.docx$/.test(d.suggestedFilename()) && sz > 20000, d.suggestedFilename() + ' ' + sz + ' bytes'); }
  /* a build that fails: nothing is copied, and it says so */
  await A.p.evaluate(() => { window.__h2c = window.html2canvas; window.html2canvas = () => Promise.reject(new Error('planted failure')); window.__cb = []; });
  await copyBtn(A).click(); await sleep(4000);
  { const r = await A.p.evaluate(() => ({ st: (document.getElementById('ebStat') || { textContent: '' }).textContent, cls: (document.getElementById('ebStat') || { className: '' }).className, layer: !!document.getElementById('ebCopyLayer'), toast: document.getElementById('toast').textContent, cb: window.__cb.slice(), busy: [...document.querySelectorAll('#modalRoot .mfoot .btn')].some((x) => x.disabled) }));
    check('a build that fails: "Couldn\'t build the email … Nothing was copied", no Copied, buttons back', /^Couldn't build the email: planted failure\. Nothing was copied\./.test(r.st) && /bad/.test(r.cls) && !r.layer && !/^Copied/.test(r.toast) && !r.busy && r.cb.every((c) => c.ok !== true), r.st); }
  await A.p.evaluate(() => { window.html2canvas = window.__h2c; });
  await A.p.keyboard.press('Escape'); await sleep(500);

  console.log('\n2. Copy for email, where the browser refuses (Firefox and Safari after the click\'s moment, a blocked clipboard)');
  const B = await open(['clipboard-read']); await B.upload('compiled-data-synthetic.xlsx'); await B.go('overview'); await builder(B);
  await copyBtn(B).click(); await sleep(12000); await B.p.waitForSelector('#ebCopyLayer', { timeout: 90000 }).catch(() => null);
  { const r = await B.p.evaluate(() => { const l = document.getElementById('ebCopyLayer'), box = l && l.querySelector('#ebCopyBox'), sel = getSelection(); return { layer: !!l, builder: !!document.querySelector('#modalRoot .ebmodal'), imgs: box ? box.querySelectorAll('img').length : 0, text: box ? box.textContent : '', selected: !!box && sel.toString().length > 50 && box.contains(sel.anchorNode), st: (document.getElementById('ebStat') || { textContent: '' }).textContent, toast: document.getElementById('toast').textContent, cb: window.__cb.slice() }; });
    check('the refused write is not called a copy', r.cb.length === 1 && r.cb[0].ok === false && !/^Copied/.test(r.st) && !/^Copied/.test(r.toast), JSON.stringify(r.cb));
    check('"Copy the email" opens above the builder; the builder stays open with its settings', r.layer && r.builder);
    check('it holds the finished email (logo and three views) and the email is selected for Ctrl+C', r.imgs === 4 && /Dear Team/.test(r.text) && r.selected, r.imgs + ' pictures');
    check('the builder\'s own line says to use that window', /did not allow copying automatically/.test(r.st), r.st); }
  const hadLayer = await B.p.evaluate(() => !!document.getElementById('ebCopyLayer')); await B.p.keyboard.press('Escape'); await sleep(400);
  check('Esc closes that window only', hadLayer && await B.p.evaluate(() => !document.getElementById('ebCopyLayer') && !!document.querySelector('#modalRoot .ebmodal')));
  if (!(await B.p.$('#modalRoot .ebmodal'))) await builder(B);
  await copyBtn(B).click(); await sleep(12000); await B.p.waitForSelector('#ebCopyLayer', { timeout: 90000 }).catch(() => null);
  await B.p.evaluate(() => { window.__cb = []; }); await B.p.click('#ebCopyGo', { timeout: 5000 }).catch(() => {}); await sleep(1500);
  { const r = await B.p.evaluate(() => ({ msg: (document.getElementById('ebCopyMsg') || { textContent: '' }).textContent, cb: window.__cb.slice() })), txt = await B.p.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    check('its Copy button (a new click) copies, and says which way it was copied', /^Copied with the browser's copy command/.test(r.msg) && r.cb.some((c) => c.api === 'execCommand' && c.ok === true), r.msg);
    check('read back: the email is on the clipboard', /Dear Team/.test(txt) && /MTD/.test(txt), txt.slice(0, 60).replace(/\s+/g, ' ')); }
  /* the window's HTML is read in an inert document and cleaned before it is shown */
  await B.p.evaluate(() => { const l = document.getElementById('ebCopyLayer'); if (l) l._close(); if (window.__EBCLIP) window.__EBCLIP.manual('<p>ok</p><img src="x" onerror="window.__pwn1=1"><a href=" javascript:window.__pwn2=1">a</a><script>window.__pwn3=1<\/script><iframe src="about:blank"></iframe><svg><g onload="window.__pwn4=1"></g></svg><style>body{background:url(x)}</style><p style="background:url(http://127.0.0.1:1/x.png)">s</p>', 'ok', null); });
  await sleep(800);
  { const r = await B.p.evaluate(() => { const box = document.getElementById('ebCopyBox'); if (!box) return null; return { pwn: !!(window.__pwn1 || window.__pwn2 || window.__pwn3 || window.__pwn4), on: [...box.querySelectorAll('*')].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name))), js: !!box.querySelector('a[href]'), bad: box.querySelectorAll('script,iframe,svg,style,object,embed').length + [...box.querySelectorAll('img')].filter((i) => i.hasAttribute('src') && !/^data:image\//.test(i.getAttribute('src'))).length, ok: /ok/.test(box.textContent) }; });
    check('hostile HTML in that window: nothing runs, no handler, no javascript: link, no script, frame, svg or style, nothing fetched', !!r && !r.pwn && !r.on && !r.js && !r.bad && r.ok, JSON.stringify(r)); }
  await B.p.evaluate(() => { const l = document.getElementById('ebCopyLayer'); if (l) l._close(); });
  await B.ctx.close();

  /* ======================================================== 2 · a new customer master */
  console.log('\n3. A customer master with four new customers, in nine shapes');
  const C = await open(null); await C.upload('compiled-data-synthetic.csv');
  for (const [label, file] of VARIANTS) {
    await C.upload('m1.csv', { act: 'replace' }); const before = await cmState(C.p, NEW);
    const seen = await C.upload(file, { act: 'replace' }), after = await cmState(C.p, NEW);
    check(label + ': read as a customer master, the 4 new customers found', seen[0] === 'Customer master — names and attributes' && before.items === N1 && before.found === 0 && after.items === N1 + 4 && after.found === 4, seen.join(' → ') + ' · ' + before.items + ' → ' + after.items + ' customers'); }
  { await C.upload('m1.csv', { act: 'replace' }); await C.upload('m2.csv', { act: 'merge' }); const s = await cmState(C.p, NEW);
    check('merged instead of replaced: the same 4 found', s.items === N1 + 4 && s.found === 4 && s.names[0] === 'New Customer 1', s.items + ' customers'); }

  console.log('\n4. Sales files are still sales files');
  for (const [label, f] of [['a sales file with customer code and name, invoice date and quantity', 'salesish.xlsx'], ['a list of transactions without a date (the same customers on many rows)', 'txlist.csv']]) {
    const seen = await C.upload(f); check(label + ' → "Match the columns", not a master', /^Match the columns/.test(seen[0] || ''), seen.join(' → ')); }
  { const seen = await C.upload('actual-sales-synthetic.xlsx', { stopAt: /Match the columns/ }); const k = await C.p.evaluate(() => document.getElementById('gKind').value); await C.p.click('#modalRoot .modal .mfoot .btn'); await sleep(500);
    check('the synthetic Actual Sales file → "Match the columns", Sales actual', /^Match the columns/.test(seen[0] || '') && k === 'sales', k); }

  console.log('\n5. The review of a smaller file');
  await C.upload('m1.csv', { act: 'replace' });
  const seenS = await C.upload('small.csv', { stopAt: /^Customer master/ });
  { const r = await C.p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); return { t: m.innerText.replace(/\s+/g, ' '), act: (m.querySelector('[data-cmact]') || {}).value, pv: (m.querySelector('[data-cmpv]') || { textContent: '' }).textContent }; });
    check('a file with fewer customers than the master: Merge is chosen at first', r.act === 'merge', r.act);
    check('it counts 8 customers and says what it skipped: a row with no code, a code on two rows (the first is read)', /· 8 customers ·/.test(r.t) && /1 row has no customer code and is skipped/.test(r.t) && /1 customer code appears on more than one row: the first row is read/.test(r.t), seenS.join(''));
    check('against the current master: 2 new, 1 changed, 5 unchanged', new RegExp('Compared with the current customer master \\(' + N1 + ' customers\\): 2 new, 1 changed, 5 unchanged').test(r.t));
    check('and what Replace would remove, with how much of the data that is', /Replace would remove 32 customers that this file does not have, \d+ of them in your data \([\d.]+[KM]? KG of Daily FC \+ Dispatch\)/.test(r.t));
    const pvR = await C.p.evaluate(() => { const s = document.querySelector('#modalRoot [data-cmact]'); s.value = 'replace'; s.dispatchEvent(new Event('change')); return (document.querySelector('#modalRoot [data-cmpv]') || { textContent: '' }).textContent; });
    const nR = +(pvR.match(/(\d+) of \d+ customer codes/) || [])[1], nM = +(r.pv.match(/(\d+) of \d+ customer codes/) || [])[1];
    check('"against the loaded data, after this" follows the choice (Merge finds more than Replace)', /after this/.test(r.pv) && nM > nR && nR > 0, 'merge ' + nM + ', replace ' + nR);
    await C.p.selectOption('#modalRoot [data-cmact]', 'merge'); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(1600);
    const s = await cmState(C.p, [NEW[0], NEW[1], RENAMED]), tt = await toast(C.p);
    check('Merge: 2 added, 1 renamed, the others kept', s.items === N1 + 2 && s.found === 3 && /\(renamed\)$/.test(s.names[2]), s.items + ' customers');
    check('the message says what changed and that it was saved', /^Customer master merged — 2 new, 1 changed: \d+ customers, \d+ attributes\. Saved\.$/.test(tt), tt); }

  console.log('\n6. A code on two rows of the master');
  await C.upload('mdup.csv', { act: 'replace' }); const n0 = await cmState(C.p, [DUP]);
  await C.upload('rename.csv', { act: 'merge' }); const n1 = await cmState(C.p, [DUP]);
  check('the name is read from the first row; a merge updates that row (until v4.6.0 it updated the last one, so the change did not show)', n0.names[0] === cm[5][cName] && n1.names[0] === 'Renamed by merge', n0.names[0] + ' → ' + n1.names[0]);

  console.log('\n7. Other column names: named a master in "Match the columns"');
  await C.upload('m1.csv', { act: 'replace' });
  await C.upload('odd-cust.csv', { stopAt: /Match the columns/ });
  if (!(await C.p.$('#gKind option[value="cm"]'))) { check('"This file contains" offers Customer master and Item master', false, 'not in this build'); await C.p.click('#modalRoot .modal .mfoot .btn'); await sleep(400); }
  else { await C.p.selectOption('#gKind', 'cm'); await sleep(500);
  { const r = await C.p.evaluate(() => { const s = (k) => { const e = document.querySelector('#modalRoot [data-fk="' + k + '"]'); return e ? (e.value === '' ? '' : e.options[e.selectedIndex].text) : null; }; return { code: s('code'), name: s('name'), rows: document.querySelectorAll('#modalRoot [data-fk]').length }; });
    check('"Customer master" shows two fields; the code column is guessed ("Cust")', r.rows === 2 && r.code === 'Cust', JSON.stringify(r)); }
  await C.p.selectOption('#modalRoot [data-fk="code"]', ''); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(500);
  check('no code column chosen → asked for it, nothing changed', /^Please match: Customer code/.test(await toast(C.p)) && /^Match the columns/.test(await C.p.evaluate(() => document.querySelector('#modalRoot .modal h3').textContent)));
  await C.p.selectOption('#modalRoot [data-fk="code"]', '0'); await C.p.selectOption('#modalRoot [data-fk="name"]', '1'); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(900);
  { const t = await C.p.evaluate(() => document.querySelector('#modalRoot .modal h3').textContent); check('Continue → the customer master review', t === 'Customer master — names and attributes', t);
    await C.p.click('#modalRoot .modal .btn.pri'); await sleep(1500); const s = await cmState(C.p, [cm[1][cCode]]);
    check('loaded (merged): every customer kept, the names read from "Cust Description"', s.items === N1 && s.names[0] === cm[1][cName] && !(await C.p.$('#modalRoot .modal')), s.items + ' customers'); }
  await C.upload('odd-cust.csv', { stopAt: /Match the columns/ }); await C.p.selectOption('#gKind', 'cm'); await sleep(400); await C.p.selectOption('#modalRoot [data-fk="code"]', '3'); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(800);
  { const r = await C.p.evaluate(() => ({ t: document.querySelector('#modalRoot .modal h3').textContent, b: document.querySelector('#modalRoot .modal .mbody').textContent }));
    check('a code column with no codes in it → "Not loaded … Nothing was changed"', /^Not loaded — /.test(r.t) && /No row of this file has a customer code/.test(r.b) && /Nothing was changed/.test(r.b), r.t); await C.p.click('#modalRoot .modal .mfoot .btn'); await sleep(400); }
  await C.upload('odd-item.csv', { stopAt: /Match the columns/ }); await C.p.selectOption('#gKind', 'im'); await sleep(400);
  { const code = await C.p.evaluate(() => { const e = document.querySelector('#modalRoot [data-fk="code"]'); return e.value; }); if (code === '') await C.p.selectOption('#modalRoot [data-fk="code"]', '0'); await C.p.selectOption('#modalRoot [data-fk="name"]', '1'); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(900);
    const t = await C.p.evaluate(() => document.querySelector('#modalRoot .modal h3').textContent); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(1500);
    const im = await C.p.evaluate(() => window.__T.S.im ? { n: window.__T.S.im.items.length, has: JSON.stringify(window.__T.S.im.items).indexOf('MAT903') >= 0 } : null);
    check('"Item master" the same way → the item master review → loaded', /^Item master/.test(t) && im && im.has, t + ' · ' + JSON.stringify(im)); } }

  console.log('\n8. Arabic and hostile names (a UTF-8 CSV without a byte-order mark); kept after reopening');
  await C.p.evaluate(() => { window.__pwn = 0; });
  await C.upload('hostile.csv', { stopAt: /^Customer master/ });
  { const r = await C.p.evaluate(() => ({ imgs: document.querySelectorAll('#modalRoot .mbody img').length, pwn: window.__pwn }));
    check('the review of a file with a hostile name: nothing injected, nothing ran', r.imgs === 0 && !r.pwn, JSON.stringify(r)); }
  await C.p.selectOption('#modalRoot [data-cmact]', 'merge'); await C.p.click('#modalRoot .modal .btn.pri'); await sleep(1600);
  { const s = await cmState(C.p, ['L8ARAB0001', 'L8HOST0001']); check('the Arabic name and the hostile name are kept as text', s.names[0] === ARAB && s.names[1] === HOST && !(await C.p.evaluate(() => window.__pwn)), JSON.stringify(s.names)); }
  const keep = await cmState(C.p, [NEW[0], 'L8ARAB0001']);
  await C.p.reload(); await C.p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0 && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await sleep(2500);
  { const s = await cmState(C.p, [NEW[0], 'L8ARAB0001']); check('after closing and opening again: the merged master is still there', s.items === keep.items && s.names[0] === keep.names[0] && s.names[1] === ARAB, s.items + ' customers'); }
  check('no item of the customer master carries the reading notes (_read) into storage', await C.p.evaluate(() => !('_read' in window.__T.S.cm)));
  await C.ctx.close();

  console.log('\n9. A phone');
  { const D = await open(null, { width: 390, height: 900 }); await D.upload('compiled-data-synthetic.csv'); await D.upload('m1.csv', { act: 'replace' }); await D.upload('small.csv', { stopAt: /^Customer master/ });
    const r = await D.p.evaluate(() => { const card = document.querySelector('#modalRoot .filecard').getBoundingClientRect(), s = document.querySelector('#modalRoot [data-cmact]').getBoundingClientRect(); return { inside: s.right <= card.right + 1, over: document.documentElement.scrollWidth - innerWidth }; });
    check('at 390 px the review\'s "What to do" list stays inside its card', r.inside && r.over <= 1, JSON.stringify(r)); await D.ctx.close(); }

  { const rest = errs.filter((e) => !/planted failure/.test(e)); /* the failure planted in section 1 is logged by the builder, as it should be */
    check('no page error, console error or warning (besides the planted build failure)', rest.length === 0, rest.slice(0, 3).join(' | ')); }
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' + (n - fails) + '/' + n + ' checks passed' : 'v461 ALL ' + n + ' CHECKS PASSED')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
