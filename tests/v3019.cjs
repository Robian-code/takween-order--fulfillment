/* v3.0.19 · master cleaning tool: Customer and Name in the from → to bar (a customer code → the code it should be; a
 * customer's name), both in "Changes made here" with Undo; the customer master and the item master downloaded as Excel
 * (with the fixes on them) and loaded back. Synthetic data only.
 * Run:  node build.mjs && node tests/v3019.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v3019 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v3019-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

(async () => {
  console.log('v3.0.19 — Customer and Name in the cleaning tool; the masters in Excel');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light', acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const modalLoad = async () => { for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); await modalLoad(); };
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv']) await load(f);
  const tool = async (filter, q) => { await go('data'); await p.evaluate(() => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const c = document.querySelector('[data-mctab="cust"]'); if (c) c.click(); }); await sleep(700);
    if (filter) { await p.selectOption('#mcF', filter); await sleep(700); } const want = q == null ? '' : q;
    if ((await p.inputValue('#mcQ').catch(() => want)) !== want) { await p.fill('#mcQ', want); await sleep(900); } };
  const toastText = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const cust = () => p.evaluate(() => window.__MC.cust()), log = () => p.evaluate(() => window.__MC.log());
  const name = (c) => p.evaluate((c) => window.__T2.custName(c), c);
  /* lines of the workbook (Daily FC + Dispatch) by the code they read as now, and by the code in the file */
  const lines = (c) => p.evaluate((c) => { let now = 0, file = 0, kg = 0; window.__T.S.rows.forEach((r) => { if (r.k !== 'f' && r.k !== 'a') return; if (String(r.bp) === c) now++; const o = r._f && ('bp' in r._f) ? r._f.bp : r.bp; if (String(o) === c) { file++; kg += (r.a || 0) + (r.f || 0); } }); return { now, file, kg: Math.round(kg) }; }, c);
  const chOf = (c) => p.evaluate((c) => { const o = {}; window.__T.S.rows.forEach((r) => { const f = r._f && ('bp' in r._f) ? r._f.bp : r.bp; if ((r.k === 'f' || r.k === 'a') && String(f) === c) o[r.ch] = (o[r.ch] || 0) + 1; }); return o; }, c);
  const barCols = () => p.evaluate(() => [...document.querySelectorAll('#mcBCol option')].map((o) => o.textContent));

  console.log('\n1. The bar and the Excel buttons');
  await tool();
  const BC = await barCols(), cuJ = BC.indexOf('Customer'), nmJ = BC.indexOf('Name');
  check('“In” lists the grouping columns, then Customer and Name', BC[0] === 'Channel' && cuJ === BC.length - 2 && nmJ === BC.length - 1, BC.join(' · '));
  const xb = await p.evaluate(() => [...document.querySelectorAll('.mcl-xl button')].map((x) => x.textContent));
  check('Download customer master, Download item master and Load a master from Excel are above the tabs', xb.join('|') === 'Download customer master (Excel)|Download item master (Excel)|Load a master from Excel…', xb.join(' · '));
  const C0 = await cust(), notIn = C0.filter((x) => !x.inCm).map((x) => x.code), inM = C0.filter((x) => x.inCm).map((x) => x.code);
  const [U1, U2, U3, U4] = notIn, [M1, M2, M3] = inM;

  console.log('\n2. Name');
  await tool('all', U1);
  const nm1 = 'Synthetic Fresh Market';
  const nc = await p.evaluate((u) => { const i = document.querySelector('tr[data-mccode="' + u + '"] input.mcCell.mcl-nm'); return i ? { j: i.getAttribute('data-mcj'), v: i.value } : null; }, U1);
  check('the Name cell can be typed in, like the grouping cells', !!nc && +nc.j === nmJ, JSON.stringify(nc));
  await p.fill('tr[data-mccode="' + U1 + '"] input.mcl-nm', nm1); await p.dispatchEvent('tr[data-mccode="' + U1 + '"] input.mcl-nm', 'input'); await p.click('#mcSave'); await sleep(2200);
  const C1 = await cust(), L1 = await log(), x1 = C1.find((x) => x.code === U1);
  check('Save sets the name: the dashboard names the customer with it (a customer not in the master)', (await name(U1)) === nm1, await name(U1));
  check('setting only a name leaves it flagged “not in the customer master” (its grouping still needs fixing)', x1 && x1.issues.includes('not in the customer master'), JSON.stringify(x1 && x1.issues));
  check('“Changes made here” lists it: Column Name, From blank or not in the master, To the new name', L1.some((x) => x.code === U1 && x.col === 'Name' && x.to === nm1 && (x.from === null || x.from === '')), JSON.stringify(L1.find((x) => x.col === 'Name')));
  /* a customer in the master: rename by value (Name, Replace (from) its name, With (to)) */
  const m1name = await name(M1), m1new = m1name + ' (renamed)';
  await tool('all', M1); await p.selectOption('#mcBCol', String(nmJ)); await sleep(250);
  const fo = await p.evaluate((v) => { const o = [...document.querySelectorAll('#mcBFrom option')].find((o) => o.textContent.indexOf('“' + v + '”') === 0); return o ? o.value : null; }, m1name);
  await p.selectOption('#mcBFrom', fo); await p.fill('#mcBVal', m1new); await p.dispatchEvent('#mcBVal', 'input'); await sleep(200);
  const pv = await p.evaluate(() => (document.getElementById('mcBPrev') || {}).textContent || '');
  await p.click('#mcBApply'); await sleep(2200);
  const L2 = await log();
  check('a master customer renamed by value: the dashboard uses the new name; From is the master\'s name', (await name(M1)) === m1new && L2.some((x) => x.code === M1 && x.col === 'Name' && x.from === m1name && x.to === m1new), pv.slice(0, 110));
  await tool(); await p.click('#mcLog [data-mcundo="' + M1 + '"][data-mcl="name"]'); await sleep(2200);
  check('Undo brings the master\'s name back', (await name(M1)) === m1name && !(await log()).some((x) => x.code === M1 && x.col === 'Name'), await name(M1));

  console.log('\n3. Customer: a code → the code it should be');
  const u2 = await lines(U2), m2before = await lines(M2), m2ch = await chOf(M2);
  await tool(); await p.selectOption('#mcBCol', String(cuJ)); await sleep(250);
  const cf = await p.evaluate(() => [...document.querySelectorAll('#mcBFrom option')].map((o) => ({ v: o.value, t: o.textContent })));
  check('“Replace (from)” lists each customer, the ones not in the master first', /ticked/.test(cf[0].t) && notIn.every((c, i) => cf[i + 1].t.indexOf(c) === 0 && /not in the master/.test(cf[i + 1].t)), cf.slice(1, 3).map((x) => x.t).join(' | '));
  const fu2 = cf.find((o) => o.t.indexOf(U2) === 0).v;
  await p.selectOption('#mcBFrom', fu2); await p.fill('#mcBVal', M2); await p.dispatchEvent('#mcBVal', 'input'); await sleep(200);
  const pv2 = await p.evaluate(() => ({ t: document.getElementById('mcBPrev').textContent, b: document.getElementById('mcBApply').textContent }));
  check('the preview names both customers and says it applies at once', pv2.b === 'Replace' && pv2.t.indexOf('“' + U2 + '”') === 0 && pv2.t.indexOf('“' + M2 + '”') > 0 && /applies at once/.test(pv2.t), pv2.t.slice(0, 120));
  await p.click('#mcBApply'); await sleep(2500);
  const u2a = await lines(U2), m2a = await lines(M2), ch2 = await chOf(U2), C2 = await cust(), L3 = await log(), tt = await toastText();
  check('every line of ' + U2 + ' now reads as ' + M2 + ' (' + u2.file + ' lines), and none as ' + U2, u2a.now === 0 && u2a.file === u2.file && m2a.now === m2before.now + u2.file, JSON.stringify({ before: u2, after: u2a, m2: [m2before.now, m2a.now] }));
  check('those lines take ' + M2 + '\'s channel from the customer master', Object.keys(ch2).length === 1 && Object.keys(ch2)[0] === Object.keys(m2ch).sort((a, b) => m2ch[b] - m2ch[a])[0], JSON.stringify(ch2));
  check(U2 + ' leaves the customer list (it is ' + M2 + ' now); saved and noted', !C2.some((x) => x.code === U2) && /Customer code replaced — saved/.test(tt), tt);
  check('“Changes made here” lists it: Column Customer, From ' + U2 + ', To ' + M2 + ', with the KG moved', L3.some((x) => x.code === U2 && x.col === 'Customer' && x.from === U2 && x.to === M2 && x.kg === u2.kg), JSON.stringify(L3.find((x) => x.col === 'Customer')));
  const row = await p.evaluate((u) => { const tr = document.querySelector('#mcLog tr[data-mclog="' + u + '"]'); return tr ? [...tr.children].map((td) => td.textContent.trim()) : null; }, U2);
  check('the table shows the new customer\'s name beside its code', !!row && row[5].indexOf(M2) === 0 && row[5].indexOf(await name(M2)) > 0, row && row.slice(2, 6).join(' | '));
  /* ticked: two customers at once */
  await tool('all'); await p.selectOption('#mcBCol', String(cuJ)); await sleep(250);
  for (const c of [U3, U4]) await p.check('tr[data-mccode="' + c + '"] .mcTick');
  await p.fill('#mcBVal', M3); await p.dispatchEvent('#mcBVal', 'input'); await sleep(200);
  const pv3 = await p.evaluate(() => ({ t: document.getElementById('mcBPrev').textContent, b: document.getElementById('mcBApply').textContent }));
  await p.click('#mcBApply'); await sleep(2500);
  const map1 = await p.evaluate(() => window.__MC.cmap());
  check('ticked: both customers read as ' + M3 + ' at once (no Save needed)', pv3.b === 'Replace for ticked' && /2 ticked customers/.test(pv3.t) && map1[U3] === M3 && map1[U4] === M3 && (await lines(U3)).now === 0 && (await lines(U4)).now === 0, pv3.t.slice(0, 90));
  /* a loop is refused */
  await tool('all'); await p.selectOption('#mcBCol', String(cuJ)); await sleep(250);
  const fm2 = await p.evaluate((c) => { const o = [...document.querySelectorAll('#mcBFrom option')].find((o) => o.textContent.indexOf(c) === 0); return o ? o.value : null; }, M2);
  await p.selectOption('#mcBFrom', fm2); await p.fill('#mcBVal', U2); await p.click('#mcBApply'); await sleep(500);
  const lt = await toastText(), map2 = await p.evaluate(() => window.__MC.cmap());
  check('a loop is refused (' + M2 + ' → ' + U2 + ' while ' + U2 + ' reads as ' + M2 + ')', /would make a loop/.test(lt) && !map2[M2], lt);
  /* a limited user's copy carries only the code rules about their own lines */
  const sc = await p.evaluate(([o, m]) => { const f = (c) => { const pl = window.__T2.scopedPayload({ bp: [c] }); return pl && pl.mclean ? (pl.mclean.cmap || []).map((x) => x.from + '>' + x.to).sort() : []; }; return { other: f(o), mine: f(m) }; }, [inM[5], M3]);
  check('a copy limited to ' + M3 + ' carries only the code rules about its lines; one limited to another customer carries none', sc.other.length === 0 && JSON.stringify(sc.mine) === JSON.stringify([U3 + '>' + M3, U4 + '>' + M3].sort()), JSON.stringify(sc));

  console.log('\n4. The customer master in Excel');
  /* a grouping fix on a master customer, so the download carries one */
  await tool('all', M1); await p.fill('tr[data-mccode="' + M1 + '"] .mcCell[data-mcj="0"]', 'Trade Accounts'); await p.dispatchEvent('tr[data-mccode="' + M1 + '"] .mcCell[data-mcj="0"]', 'input'); await p.click('#mcSave'); await sleep(2200);
  await tool();
  const cmInfo = await p.evaluate(() => { const cm = window.__T.S.cm; return { n: cm.items.length, code: cm.codeCols, name: cm.nameCol, attrs: cm.attrs.map((a) => a.label) }; });
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#mcXlCm')]); const f1 = path.join(TMP, 'cm.xlsx'); await dl.saveAs(f1);
  const wb1 = XLSX.read(fs.readFileSync(f1)), sh = XLSX.utils.sheet_to_json(wb1.Sheets['Customer master'], { header: 1, defval: '' });
  check('the download is an Excel file named Customer_master_<date>.xlsx with the sheets Customer master and Changes (from → to)', /^Customer_master_\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()) && wb1.SheetNames.slice(0, 2).join('|') === 'Customer master|Changes (from → to)' && (wb1.SheetNames.length === 2 || wb1.SheetNames[2] === 'Not in the master'), dl.suggestedFilename() + ' · ' + wb1.SheetNames.join(' · '));
  const chLabel = (await p.evaluate(() => window.__MC.cols()))[0], H = sh[0], chI = H.indexOf(chLabel), nCo = cmInfo.code.length, rowOf = (c) => sh.find((r) => r.slice(0, nCo).map(String).includes(c));
  check('its columns are the master\'s own (code, name, every attribute), so it loads back as a customer master', JSON.stringify(H) === JSON.stringify(cmInfo.code.concat([cmInfo.name], cmInfo.attrs)), H.join(' | '));
  const r1 = rowOf(M1), rU1 = rowOf(U1);
  check('it carries the fixes: ' + M1 + '\'s channel as fixed here, and ' + U1 + ' (not in the master, named here) added with its name', sh.length - 1 === cmInfo.n + 1 && r1 && r1[chI] === 'Trade Accounts' && rU1 && rU1[nCo] === nm1, (sh.length - 1) + ' rows · ' + (r1 && r1[chI]) + ' · ' + (rU1 && rU1[nCo]) + ' · column ' + chLabel);
  const chs = XLSX.utils.sheet_to_json(wb1.Sheets['Changes (from → to)'], { header: 1, defval: '' }), L4 = await log();
  check('the second sheet lists every change from → to', chs.length - 1 === L4.length && chs[0].join('|') === 'Customer (BP)|Name|Column|From|To (replaced with)|KG|By|Date' && chs.some((r) => r[0] === U2 && r[2] === 'Customer' && String(r[4]).indexOf(M2) === 0), (chs.length - 1) + ' changes');

  console.log('\n5. The item master in Excel');
  const imInfo = await p.evaluate(() => { const im = window.__T.S.im; return { n: im.items.length, codes: im.codeCols, descs: im.descCols, attrs: im.attrs.map((a) => a.label) }; });
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#mcXlIm')]); const f2 = path.join(TMP, 'im.xlsx'); await dl2.saveAs(f2);
  const wb2 = XLSX.read(fs.readFileSync(f2)), ish = XLSX.utils.sheet_to_json(wb2.Sheets['Item master'], { header: 1, defval: '' });
  check('Item_master_<date>.xlsx: every item, under the master\'s own columns', /^Item_master_\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl2.suggestedFilename()) && wb2.SheetNames[0] === 'Item master' && ish.length - 1 === imInfo.n && JSON.stringify(ish[0]) === JSON.stringify(imInfo.codes.concat(imInfo.descs, imInfo.attrs)), (ish.length - 1) + ' items · ' + ish[0].slice(0, 4).join(' | '));

  console.log('\n6. Loading them back');
  /* change one customer's channel in the downloaded file, then load it back through the tool's button */
  const M4 = inM[3], r4 = rowOf(M4); r4[chI] = 'Trade Accounts';
  const wb3 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb3, XLSX.utils.aoa_to_sheet(sh), 'Customer master'); XLSX.utils.book_append_sheet(wb3, wb1.Sheets['Changes (from → to)'], 'Changes (from → to)');
  const f3 = path.join(TMP, 'cm-edited.xlsx'); fs.writeFileSync(f3, XLSX.write(wb3, { type: 'buffer', bookType: 'xlsx' }));
  const before = (await log()).length, m4was = Object.keys(await chOf(M4));
  await tool(); await p.setInputFiles('#mcXlIn', f3);
  const title = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).then(() => p.evaluate(() => (document.querySelector('#modalRoot .modal h3, #modalRoot .modal h2, #modalRoot .modal .mh') || document.querySelector('#modalRoot .modal')).textContent.slice(0, 60)));
  await modalLoad();
  const L5 = await log(), C5 = await cust(), pr = await p.evaluate(() => window.__MC.pruned());
  check('“Load a master from Excel” opens the customer master review, and it loads', /Customer master/.test(title) && C5.find((x) => x.code === U1).inCm, title);
  const b2b = Object.keys(await chOf(M1)), m4now = Object.keys(await chOf(M4));
  check('the change made in Excel reads at once: ' + M4 + '\'s lines move to Trade Accounts (read as ' + b2b[0] + ', as everywhere)', b2b.length === 1 && JSON.stringify(m4now) === JSON.stringify(b2b) && m4was[0] !== b2b[0], m4was.join(',') + ' → ' + m4now.join(','));
  /* v4.7.0: asked for — the cleaning is a memory: a fix the loaded master already has stays (until v4.6.2 it came off the list) */
  const rec5 = await p.evaluate(() => window.__MM.rec()), inMrows = await p.evaluate((cs) => cs.map((c) => [...document.querySelectorAll('#mcLog tr[data-mclog="' + c + '"]')].map((r) => r.innerText.replace(/\s+/g, ' ')).filter((t) => /the master has it too; kept in the memory/.test(t)).length), [M1, U1]);
  check('the fixes the loaded master now has stay in the cleaning memory (' + M1 + '\'s channel, ' + U1 + '\'s name), marked “the master has it too”; the code rules stay', pr === 0 && L5.length === before && L5.some((x) => x.code === M1 && x.col === 'Channel') && L5.some((x) => x.code === U1 && x.col === 'Name') && rec5.inM >= 2 && inMrows.every((k) => k >= 1) && L5.filter((x) => x.col === 'Customer').length === 3 && (await name(U1)) === nm1, before + ' → ' + L5.length + ' · in the master too ' + rec5.inM + ' · rows ' + inMrows);
  const note = await p.evaluate(() => (document.querySelector('.mcl-xlnote') || {}).textContent || '');
  const strip5 = await p.evaluate(() => (document.getElementById('mmStrip') || {}).textContent || '');
  check('the tool says so', /a fix the master already has stays in the memory, marked “the master has it too”/.test(note) && /the master itself now has \d+/.test(strip5), note.slice(-120));
  /* the item master back, the same way */
  await tool(); await p.setInputFiles('#mcXlIn', f2); await modalLoad();
  const im2 = await p.evaluate(() => window.__T.S.im.items.length);
  check('the item master loads back the same way, with every item', im2 === imInfo.n, im2 + ' items');
  /* a workbook whose longer sheet is not the master: the sheet named "Customer master" is the one read */
  const wb4 = XLSX.utils.book_new(), notes = [['Note', 'Who', 'When']]; for (let i = 0; i < sh.length + 50; i++) notes.push(['line ' + i, 'someone', 'today']);
  XLSX.utils.book_append_sheet(wb4, XLSX.utils.aoa_to_sheet(notes), 'Notes'); XLSX.utils.book_append_sheet(wb4, XLSX.utils.aoa_to_sheet(sh), 'Customer master');
  const f4 = path.join(TMP, 'cm-second.xlsx'); fs.writeFileSync(f4, XLSX.write(wb4, { type: 'buffer', bookType: 'xlsx' }));
  await tool(); await p.setInputFiles('#mcXlIn', f4);
  const t4 = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).then(() => p.evaluate(() => document.querySelector('#modalRoot .modal').textContent));
  check('a sheet named “Customer master” is read even when another sheet is longer', /Customer master/.test(t4) && /sheet “Customer master”/.test(t4), t4.slice(0, 90));
  await p.click('#modalRoot .modal .btn:not(.pri)'); await sleep(800);

  console.log('\n7. Undo and reopen');
  await tool(); await p.click('#mcLog [data-mcundo="' + U2 + '"][data-mcl="cust"]'); await sleep(2500);
  const u2b = await lines(U2);
  check('Undo of a code rule: ' + U2 + '\'s lines read as ' + U2 + ' again', u2b.now === u2.file && !(await p.evaluate(() => window.__MC.cmap()))[U2], JSON.stringify(u2b));
  const L6 = await log();
  await p.reload(); await p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(2000); await tool();
  const L7 = await log();
  check('after reopening, the same changes are listed (the code rules and the name kept with the data)', JSON.stringify(L7.map((x) => [x.code, x.col, x.from, x.to]).sort()) === JSON.stringify(L6.map((x) => [x.code, x.col, x.from, x.to]).sort()) && L7.filter((x) => x.col === 'Customer').length === 2 && (await name(U1)) === nm1, L7.length + ' changes');
  check('no console errors, nothing sent anywhere', errs.length === 0 && reqs.length === 0, errs.slice(0, 3).join(' | ') + reqs.slice(0, 2).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed');
  if (!fails) console.log('v3019 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
