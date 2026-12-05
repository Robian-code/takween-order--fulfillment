/* v4.1.0 · master cleaning: an item code with two descriptions is suggested for merging, a customer code with two names asks
 * which name to read. Synthetic data only: the synthetic files are given known differences first —
 *   X  an item code whose description differs on half its lines in the workbook;
 *   Z  an item code whose description differs only by capitals and spaces (must NOT be listed);
 *   Y  an item code with two rows in the item master, two descriptions;
 *   C1 a customer with two rows in the customer master, two names;
 *   C2 a customer whose name differs on half its lines in Actual Sales.
 * Run:  node build.mjs && node tests/v410.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v410 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v410-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
/* a small CSV reader / writer that keeps every other cell as it was */
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.length).map(splitCsv), writeCsv = (f, rows) => fs.writeFileSync(f, rows.map(joinCsv).join('\r\n'));

(async () => {
  console.log('v4.1.0 — one description per item code, one name per customer code');
  make(TMP, 9000);
  /* the known differences */
  const cd = readCsv(path.join(TMP, 'compiled-data-synthetic.csv')), H = cd[0], iC = H.indexOf('ItemCode'), iD = H.indexOf('Description');
  const cnt = {}; cd.slice(1).forEach((r) => { if (r[iC]) cnt[r[iC]] = (cnt[r[iC]] || 0) + 1; }); const bySize = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
  const im = readCsv(path.join(TMP, 'item-master-synthetic.csv')), iH = im[0], iCode = iH.indexOf('ITEM CODE'), iDesc = iH.indexOf('Item Descriptions');
  const inIm = new Set(im.slice(1).map((r) => r[iCode]));
  const X = bySize.find((c) => inIm.has(c)), Z = bySize.find((c) => c !== X && inIm.has(c)), Y = bySize.find((c) => c !== X && c !== Z && inIm.has(c));
  let k = 0, xOrig = '', zOrig = ''; const XV = 'Frs-A-VN VARIANT-X 1x16';
  cd.slice(1).forEach((r) => { if (r[iC] === X) { xOrig = xOrig || r[iD]; if (k++ % 2) r[iD] = XV; } if (r[iC] === Z) { zOrig = zOrig || r[iD]; r[iD] = '  ' + r[iD].toUpperCase().replace(/-/g, ' - ') + ' '; } });
  writeCsv(path.join(TMP, 'cd-variants.csv'), cd);
  const yRow = im.find((r) => r[iCode] === Y), yOrig = yRow[iDesc], YV = 'Y second master description'; const y2 = yRow.slice(); y2[0] = String(im.length); y2[iDesc] = YV; im.push(y2); writeCsv(path.join(TMP, 'im-variants.csv'), im);
  const cm = readCsv(path.join(TMP, 'customer-master-synthetic.csv')), cH = cm[0], cLn = cH.indexOf('LN Customer'), cNm = cH.indexOf('Customer Name');
  const bpI = H.indexOf('BP'), bps = new Set(cd.slice(1).map((r) => r[bpI]).filter(Boolean)); const c1Row = cm.find((r, i) => i && bps.has(r[cLn])), C1 = c1Row[cLn], C1A = c1Row[cNm], C1B = C1A.replace(/ \d+$/, '') + ' Company';
  const c1b = c1Row.slice(); c1b[0] = String(cm.length); c1b[cNm] = C1B; cm.push(c1b); writeCsv(path.join(TMP, 'cm-variants.csv'), cm);
  const swb = XLSX.read(fs.readFileSync(path.join(TMP, 'actual-sales-synthetic.xlsx'))), sws = swb.Sheets[swb.SheetNames[0]], sa = XLSX.utils.sheet_to_json(sws, { header: 1, raw: true }), sH = sa[0], sCu = sH.indexOf('Customer'), sNm = sH.indexOf('Customer Name');
  const scnt = {}; sa.slice(1).forEach((r) => { scnt[r[sCu]] = (scnt[r[sCu]] || 0) + 1; }); const C2 = Object.keys(scnt).sort((a, b) => scnt[b] - scnt[a])[0];
  let j = 0, C2A = ''; const C2B = 'Synthetic Customer Branch Two'; sa.slice(1).forEach((r) => { if (String(r[sCu]) === C2) { C2A = C2A || r[sNm]; if (j++ % 2) r[sNm] = C2B; } });
  const swb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(swb2, XLSX.utils.aoa_to_sheet(sa), swb.SheetNames[0]); fs.writeFileSync(path.join(TMP, 'sales-variants.xlsx'), XLSX.write(swb2, { type: 'buffer', bookType: 'xlsx' }));
  console.log('  X ' + X + ' · Z ' + Z + ' · Y ' + Y + ' · C1 ' + C1 + ' · C2 ' + C2);

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  for (const f of ['cd-variants.csv', 'sales-variants.xlsx', 'im-variants.csv', 'cm-variants.csv']) await load(f);
  const tool = async (tab) => { await go('data'); await p.evaluate((tab) => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const c = document.querySelector('[data-mctab="' + tab + '"]'); if (c) c.click(); }, tab); await sleep(800); };
  const toastText = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const descOf = (c) => p.evaluate((c) => { const o = {}, f = {}; window.__T.S.rows.forEach((r) => { if (r.sku === c) { o[r.desc] = (o[r.desc] || 0) + 1; const d0 = r._f && ('desc' in r._f) ? r._f.desc : r.desc; f[d0] = (f[d0] || 0) + 1; } }); return { now: o, file: f, label: window.__T.S.skuDesc[c] }; }, c);
  const conf = (k) => p.evaluate((k) => (k === 'd' ? window.__MC.descConf() : window.__MC.nameConf()).map((x) => ({ code: x.code, v: x.v.map((y) => [y.text, y.n, y.src.join('+')]), s: x.suggest })), k);

  console.log('\n1. Item codes with more than one description');
  await tool('codes');
  const D0 = await conf('d'), dx = D0.find((x) => x.code === X), dy = D0.find((x) => x.code === Y);
  const pill = await p.evaluate(() => ((document.querySelector('[data-mctab="codes"] .mcl-todo') || {}).textContent || ''));
  check('the Item codes tab says how many are to decide', /^\d+ to decide$/.test(pill) && +pill.split(' ')[0] === D0.length, pill);
  check(X + ' is listed with both descriptions, the lines of each, and where they come from; the item master\'s is suggested', !!dx && dx.v.length === 2 && dx.s === xOrig && dx.v.some((v) => v[0] === XV && v[1] > 0 && v[2] === 'files') && dx.v.some((v) => v[0] === xOrig && /files/.test(v[2]) && /im/.test(v[2])), JSON.stringify(dx));
  check(Y + ' (two rows in the item master) is listed with both master descriptions', !!dy && dy.v.some((v) => v[0] === YV && v[2] === 'im') && dy.v.some((v) => v[0] === yOrig), JSON.stringify(dy && dy.v));
  check(Z + ' (the same description in capitals and with spaces) is not listed', !D0.some((x) => x.code === Z), D0.length + ' listed');
  const row = await p.evaluate((c) => { const tr = document.querySelector('#mcDc tr[data-mcconf="' + c + '"]'); return tr ? { cells: [...tr.children].map((td) => td.textContent.trim()), opts: [...tr.querySelectorAll('select option')].map((o) => o.textContent) } : null; }, X);
  check('the table shows each description with its lines and source, and a choice with the suggestion first', !!row && /line/.test(row.cells[1]) && /the files/.test(row.cells[1]) && /\(suggested\)$/.test(row.opts[0]), row && row.cells[1].slice(0, 120));
  /* choose the other description for X */
  const before = await descOf(X);
  const vi = await p.evaluate(([c, v]) => [...document.querySelectorAll('#mcDc tr[data-mcconf="' + c + '"] select option')].findIndex((o) => o.textContent.indexOf(v) === 0), [X, XV]);
  await p.selectOption('#mcDc tr[data-mcconf="' + X + '"] select', String(vi)); await p.click('#mcDc tr[data-mcconf="' + X + '"] [data-mcuse]'); await sleep(2500);
  const after = await descOf(X), tt = await toastText();
  check('Use: every line of ' + X + ' now reads the chosen description, and the item reads it everywhere (' + Object.values(before.now).reduce((a, b) => a + b, 0) + ' lines)', JSON.stringify(Object.keys(after.now)) === JSON.stringify([XV]) && after.label === XV && /Item description chosen — saved/.test(tt), JSON.stringify(after.now) + ' · ' + tt);
  check('the files keep their own text underneath', JSON.stringify(after.file) === JSON.stringify(before.now), JSON.stringify(after.file));
  const sx = await p.evaluate((c) => { const s = window.__T2.salesView ? null : null; const S = window.__T.S; return S.sales.filter((r) => r.sku === c).map((r) => r.desc); }, X);
  const ds = await p.evaluate((c) => { const tr = document.querySelector('#mcDs tr[data-mcds="' + c + '"]'); return tr ? [...tr.children].map((td) => td.textContent.trim()) : null; }, X);
  check('“Descriptions chosen here” lists it: the other description → the one read, with Undo', !!ds && ds[1].indexOf(xOrig) >= 0 && ds[3] === XV, ds && ds.slice(0, 4).join(' | '));
  /* the suggested one for all the rest */
  const left = D0.length - 1; await p.click('[data-mcall="d"]'); await sleep(2500);
  const st1 = await p.evaluate(() => window.__MC.state().dsel), pill2 = await p.evaluate(() => ((document.querySelector('[data-mctab="codes"] .mcl-todo') || {}).textContent || ''));
  check('“Use the suggested description for all” decides every other one (' + left + '), and nothing is left to decide', Object.keys(st1).length === D0.length && st1[X].d === XV && st1[Y].d === D0.find((x) => x.code === Y).s && pill2 === '', Object.keys(st1).length + ' chosen');
  /* undo X */
  await tool('codes'); await p.click('[data-mcdun="' + X + '"]'); await sleep(2500);
  const und = await descOf(X), D1 = await conf('d');
  check('Undo: ' + X + ' reads the files\' own descriptions again and is back in the list to decide', JSON.stringify(und.now) === JSON.stringify(before.now) && D1.some((x) => x.code === X), JSON.stringify(und.now));

  console.log('\n2. Customer codes with more than one name');
  await tool('cust');
  const N0 = await conf('n'), n1 = N0.find((x) => x.code === C1), n2 = N0.find((x) => x.code === C2);
  { const k = await p.evaluate((c) => { const x = window.__MC.nameConf().find((y) => y.code === c), cm = window.__MC.code; let w = 0; window.__T.S.rows.forEach((r) => { if ((r.k === 'f' || r.k === 'a') && r.bp && cm(r.bp) === c) w += (r.a || 0) + (r.f || 0); }); return { kg: x ? x.kg : null, w }; }, C1);
    check(C1 + ': its KG counts its Daily FC and Dispatch lines (they carry no name), not only Actual Sales', k.w > 0 && Math.abs(k.kg - k.w) < 1e-6 * k.w + 1e-6, JSON.stringify(k)); }
  check(C1 + ' (two rows in the customer master) is listed with both names', !!n1 && n1.v.length === 2 && n1.v.every((v) => v[2] === 'cm') && n1.v.some((v) => v[0] === C1B), JSON.stringify(n1));
  check(C2 + ' (two names in Actual Sales) is listed with both names and their lines; the name on most lines is suggested', !!n2 && n2.v.length === 2 && n2.v.every((v) => v[2] === 'sales' && v[1] > 0) && n2.s === n2.v[0][0], JSON.stringify(n2));
  const pillC = await p.evaluate(() => ((document.querySelector('[data-mctab="cust"] .mcl-todo') || {}).textContent || ''));
  check('the Customer grouping tab says how many are to decide', pillC === N0.length + ' to decide', pillC);
  const vi2 = await p.evaluate(([c, v]) => [...document.querySelectorAll('#mcNc tr[data-mcconf="' + c + '"] select option')].findIndex((o) => o.textContent.indexOf(v) === 0), [C2, C2B]);
  await p.selectOption('#mcNc tr[data-mcconf="' + C2 + '"] select', String(vi2)); await p.click('#mcNc tr[data-mcconf="' + C2 + '"] [data-mcuse]'); await sleep(2500);
  const c2 = await p.evaluate((c) => ({ name: window.__T2.custName(c), cun: [...new Set(window.__T.S.sales.filter((r) => String(r.cu) === c).map((r) => r.cun))], log: window.__MC.log().filter((x) => x.code === c) }), C2);
  check('Use: the dashboard names ' + C2 + ' “' + C2B + '”, and every Actual Sales line of it reads that name', c2.name === C2B && JSON.stringify(c2.cun) === JSON.stringify([C2B]), JSON.stringify(c2.cun));
  check('“Changes made here” lists it: Name (chosen), from the other name, to the chosen one', c2.log.some((x) => x.col === 'Name (chosen)' && x.from === C2A && x.to === C2B), JSON.stringify(c2.log));
  /* C1: the suggested one, then Undo */
  await tool('cust'); await p.click('#mcNc tr[data-mcconf="' + C1 + '"] [data-mcuse]'); await sleep(2500);
  const c1 = await p.evaluate((c) => window.__T2.custName(c), C1);
  await tool('cust'); await p.click('#mcLog [data-mcundo="' + C1 + '"][data-mcl="nsel"]'); await sleep(2500);
  const c1u = await p.evaluate((c) => ({ name: window.__T2.custName(c), open: window.__MC.nameConf().some((x) => x.code === c) && !(window.__MC.state().nsel || {})[c] }), C1);
  check('the suggested name for ' + C1 + ' is the master\'s first; Undo leaves it to decide again', c1 === n1.s && c1u.open, c1 + ' · undo → ' + JSON.stringify(c1u));
  /* typing a name replaces a chosen one */
  await tool('cust'); await p.selectOption('#mcF', 'all'); await sleep(600); await p.fill('#mcQ', C2); await sleep(1000);
  await p.fill('tr[data-mccode="' + C2 + '"] input.mcl-nm', 'Typed Name For Two'); await p.dispatchEvent('tr[data-mccode="' + C2 + '"] input.mcl-nm', 'input'); await p.click('#mcSave'); await sleep(2500);
  const c2t = await p.evaluate((c) => ({ name: window.__T2.custName(c), nsel: !!(window.__MC.state().nsel || {})[c], cun: [...new Set(window.__T.S.sales.filter((r) => String(r.cu) === c).map((r) => r.cun))] }), C2);
  check('typing a name in the Name cell replaces the chosen one (one name at a time), on the sales lines too', c2t.name === 'Typed Name For Two' && !c2t.nsel && JSON.stringify(c2t.cun) === '["Typed Name For Two"]', JSON.stringify(c2t));
  await p.fill('#mcQ', ''); await sleep(800);

  console.log('\n3. Kept, shared and downloaded');
  const lim = await p.evaluate((x) => { const pl = window.__T2.scopedPayload({ p: ['Lumora'] }), S = window.__T.S, own = new Set(S.rows.filter((r) => r.p === 'Lumora').map((r) => r.sku)); const d = pl.mclean ? Object.keys(pl.mclean.dsel || {}) : []; return { n: d.length, all: Object.keys(window.__MC.state().dsel).length, foreign: d.filter((c) => !own.has(c)) }; }, X);
  check('a copy limited to Lumora carries only the descriptions chosen for its own items', lim.foreign.length === 0 && lim.n < lim.all, JSON.stringify(lim));
  await tool('codes'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#mcXlIm')]); const f1 = path.join(TMP, 'im.xlsx'); await dl.saveAs(f1);
  const wb = XLSX.read(fs.readFileSync(f1)), dsh = wb.Sheets['Descriptions chosen'] ? XLSX.utils.sheet_to_json(wb.Sheets['Descriptions chosen'], { header: 1 }) : [];
  { const ims = XLSX.utils.sheet_to_json(wb.Sheets['Item master'], { header: 1 }), cells = new Set([].concat(...ims.slice(1)).map(String));
    check('the item master download writes each description as written in the master, not as its lookup key', cells.has(YV) && !cells.has(YV.toLowerCase().replace(/\s+/g, '')), cells.has(YV) ? '“' + YV + '”' : 'missing'); }
  check('the item master download has a “Descriptions chosen” sheet', dsh.length - 1 === Object.keys(st1).length - 1 && dsh[0].join('|') === 'Item code|Reads as|Other descriptions|By|Date', wb.SheetNames.join(' · ') + ' · ' + (dsh.length - 1) + ' rows');
  await tool('cust'); await p.click('#mcNc tr[data-mcconf="' + C1 + '"] [data-mcuse]'); await sleep(2500);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#mcXlCm')]); const f2 = path.join(TMP, 'cm.xlsx'); await dl2.saveAs(f2);
  const cmx = XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(f2)).Sheets['Customer master'], { header: 1 }), hd = cmx[0], nmI = hd.indexOf('Customer Name'), lnI = hd.indexOf('LN Customer');
  check('the customer master download names ' + C1 + ' with the name chosen', cmx.filter((r) => r[lnI] === C1).every((r) => r[nmI] === n1.s) && cmx.some((r) => r[lnI] === C1), cmx.filter((r) => r[lnI] === C1).map((r) => r[nmI]).join(' / '));
  const S1 = await p.evaluate(() => JSON.stringify({ d: window.__MC.state().dsel, n: window.__MC.state().nsel }));
  await p.reload(); await p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(2500);
  const S2 = await p.evaluate(() => JSON.stringify({ d: window.__MC.state().dsel, n: window.__MC.state().nsel })), yNow = await descOf(Y);
  check('after reopening, the choices are kept and the lines read them', S1 === S2 && Object.keys(yNow.now).length === 1, Object.keys(JSON.parse(S2).d).length + ' descriptions, ' + Object.keys(JSON.parse(S2).n).length + ' names');
  /* an item master saved before v4.1.0 kept its descriptions only as lookup keys (no it[3]): it still lists and downloads, reading the key */
  const yKey = YV.toLowerCase().replace(/\s+/g, '');
  const old = await p.evaluate((y) => { const S = window.__T.S; S.im.items.forEach((it) => { it.length = 3; }); S.im.loadedAt = 'saved-before-v410'; const x = window.__MC.descConf().find((c) => c.code === y); return x ? x.v.map((v) => v.text) : null; }, Y);
  await tool('codes'); const [dlo] = await Promise.all([p.waitForEvent('download'), p.click('#mcXlIm')]); const fo = path.join(TMP, 'im-old.xlsx'); await dlo.saveAs(fo);
  const oc = new Set([].concat(...XLSX.utils.sheet_to_json(XLSX.read(fs.readFileSync(fo)).Sheets['Item master'], { header: 1 }).slice(1)).map(String));
  check('an item master saved before v4.1.0 (descriptions as keys only) still lists ' + Y + ' and downloads, reading the key', !!old && old.indexOf(yKey) >= 0 && oc.has(yKey), JSON.stringify(old));
  check('no console errors, nothing sent anywhere', errs.length === 0 && reqs.length === 0, errs.slice(0, 3).join(' | ') + reqs.slice(0, 2).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed');
  if (!fails) console.log('v410 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
