/* v4.6.0 · Customer health — the customer master cleaning tool, enhanced. Synthetic data only.
 * The synthetic files are given known customer-master problems first, one of each kind the tab looks for, and known
 * look-alikes that are NOT problems:
 *   dupe    a customer twice in the master: a second code, the same name with "Co.", the same city, a third of its lines
 *   branch  the same name under another code in another city (one customer, or two branches? → a check)
 *   typo    a customer's code with its last two characters swapped on a quarter of its lines
 *   spell   Customer Group written "modern trade", "Modren Trade", "Modern  Trade " and "Traditonal Trade"
 *   clash   the master's channel of one customer different from the channel all its lines carry
 *   region  an export channel with a region that reads KSA Sales
 *   name    half the Actual Sales lines of one customer under another name
 *   blank   the generator's own "Unassigned", "CHECK" and blank Customer Group rows
 *   not a problem: neighbouring codes (…01 and …03), a master row with two code columns, "KSA Area 1" and "KSA Area 2",
 *   "KSA-Western Region" and "KSA-Eastern Region".
 * Every expected figure (KG per customer, the health, what applying gives) is worked out here from the files.
 * Run:  node build.mjs && node tests/v460.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v460 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v460-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) <= Math.max(0.5, Math.abs(b) * 1e-9);
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length).map(splitCsv), writeCsv = (f, rows) => fs.writeFileSync(f, rows.map(joinCsv).join('\r\n'));
const num = (v) => parseFloat(String(v).replace(/[, ]/g, '')) || 0;

(async () => {
  console.log('v4.6.0 — Customer health');
  make(TMP, 9000);
  /* ---------- the planted files ---------- */
  const cd = readCsv(path.join(TMP, 'compiled-data-synthetic.csv')), H = cd[0].map((h) => h.trim()), iBP = H.indexOf('BP'), iK = H.indexOf('Data'), iCh = H.indexOf('Channel'), iV = H.indexOf('Volume'), iP = H.indexOf('Product');
  const cm = readCsv(path.join(TMP, 'customer-master-clean-synthetic.csv')), CH = cm[0].map((h) => h.trim()), c = (x) => CH.indexOf(x);
  const cCode = c('LN Customer'), cMir = c('Meridian Code'), cName = c('Customer Name'), cCity = c('City1'), cArea = c('Area'), cGrp = c('Customer Group'), cChF = c('Channel - Final'), cReg = c('Channel Region'), cSl = c('Sl');
  const isLine = (r) => (r[iK] === 'Dispatch' || r[iK] === 'Daily FC') && /^(orvex|lumora)/i.test(String(r[iP]).trim());
  const kgOf = () => { const o = {}; cd.slice(1).forEach((r) => { if (isLine(r)) o[r[iBP]] = (o[r[iBP]] || 0) + num(r[iV]); }); return o; };
  let KG = kgOf();
  /* a master in step with its files, as a real one mostly is: each customer's Channel - Final as its lines write it (not
     the rows the generator made "Unassigned", "CHECK" or blank on purpose) */
  { const top = {}; cd.slice(1).forEach((r) => { if (!isLine(r)) return; const t = top[r[iBP]] || (top[r[iBP]] = {}); t[r[iCh]] = (t[r[iCh]] || 0) + num(r[iV]); });
    cm.slice(1).forEach((r) => { const t = top[r[cCode]]; if (!t || /^(unassigned|check|)$/i.test(r[cChF].trim())) return; r[cChF] = Object.keys(t).sort((x, y) => t[y] - t[x])[0]; }); }
  const clean = cm.slice(1).filter((r) => KG[r[cCode]] && !/^(unassigned|check|)$/i.test(r[cChF].trim()) && r[cGrp].trim()).sort((a, b) => KG[b[cCode]] - KG[a[cCode]]);
  const P = {}, swap4 = (s, d) => s.slice(0, 3) + d + s.slice(4);
  { const A = clean[0], A2 = swap4(A[cCode], '9'), row = A.slice(); row[cSl] = String(cm.length); row[cCode] = A2; row[cMir] = String(90000000 + cm.length); row[cName] = A[cName] + ' Co.'; cm.push(row); let k = 0; cd.slice(1).forEach((r) => { if (r[iBP] === A[cCode] && k++ % 3 === 0) r[iBP] = A2; }); P.dupe = [A[cCode], A2]; }
  { const B = clean[3], row = B.slice(); row[cSl] = String(cm.length); row[cCode] = swap4(B[cCode], '7'); row[cMir] = String(90000000 + cm.length); row[cCity] = B[cCity] === 'Eastbay' ? 'Centralia' : 'Eastbay'; cm.push(row); P.branch = [B[cCode], row[cCode]]; }
  { const C = clean[1], s = C[cCode], bad = s.slice(0, -2) + s.slice(-1) + s.slice(-2, -1); let k = 0; cd.slice(1).forEach((r) => { if (r[iBP] === s && k++ % 4 === 0) r[iBP] = bad; }); P.typo = [bad, s]; }
  const groups0 = {}; cm.slice(1).forEach((r) => { const g = r[cGrp].trim(); if (g) groups0[g] = (groups0[g] || 0) + 1; });
  P.spell = [[clean[4], 'modern trade'], [clean[6], 'Modren Trade'], [clean[9], 'Modern  Trade '], [clean[7], 'Traditonal Trade']].map(([r, v]) => { r[cGrp] = v; return [r[cCode], v]; });
  { const D = clean[2], mine = {}; cd.slice(1).forEach((r) => { if (r[iBP] === D[cCode] && isLine(r)) mine[r[iCh]] = 1; }); D[cChF] = Object.keys(mine).indexOf('Retail') >= 0 ? 'Bidhalls' : 'Retail'; P.clash = [D[cCode], D[cChF], Object.keys(mine)]; }
  { const E = clean[5]; E[cChF] = 'Exports-MENA'; E[cReg] = 'MENA-Saudi Arabia'; P.region = E[cCode]; }
  /* look-alikes that are not problems */
  clean[10][cArea] = 'KSA Area 1'; clean[11][cArea] = 'KSA Area 2'; clean[12][cArea] = 'KSA Area 2';
  writeCsv(path.join(TMP, 'cd-h.csv'), cd); writeCsv(path.join(TMP, 'cm-h.csv'), cm); KG = kgOf();
  /* Actual Sales: the file's customers read as master customers (all but three), one of them under two names */
  const swb = XLSX.read(fs.readFileSync(path.join(TMP, 'actual-sales-synthetic.xlsx'))), sa = XLSX.utils.sheet_to_json(swb.Sheets[swb.SheetNames[0]], { header: 1, raw: true }), sh = sa[0].map((h) => String(h).trim()), sc = sh.indexOf('Customer'), sn = sh.indexOf('Customer Name');
  { const syn = [...new Set(sa.slice(1).map((r) => r[sc]))], mc = clean.slice(0, 30), map = {}; syn.forEach((x, i) => { if (i >= 3) map[x] = mc[i % mc.length]; }); P.salesMissing = syn.slice(0, 3);
    sa.slice(1).forEach((r) => { const m = map[r[sc]]; if (m) { r[sc] = m[cCode]; r[sn] = m[cName]; } });
    const cnt = {}; sa.slice(1).forEach((r) => { if (!/^SYN/.test(r[sc])) cnt[r[sc]] = (cnt[r[sc]] || 0) + 1; }); const who = Object.keys(cnt).filter((x) => P.dupe.indexOf(x) < 0 && x !== P.typo[1]).sort((x, y) => cnt[y] - cnt[x])[1]; let k = 0;
    sa.slice(1).forEach((r) => { if (r[sc] === who && k++ % 2) r[sn] = String(r[sn]).replace(/\s+\d+$/, '') + ' Est.'; }); P.name = who;
    const w2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(sa), swb.SheetNames[0]); fs.writeFileSync(path.join(TMP, 'sales-h.xlsx'), XLSX.write(w2, { bookType: 'xlsx', type: 'buffer' })); }
  const EXP = JSON.parse(fs.readFileSync(path.join(TMP, 'masters-clean-synthetic.expect.json'), 'utf8'));
  const masterCodes = new Set(); cm.slice(1).forEach((r) => { [cCode, cMir].forEach((j) => { if (r[j]) masterCodes.add(String(r[j]).trim()); }); });

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const open = async (vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1500, height: 1100 } }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1100); };
    const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1400); };
    const tool = async (tab) => { await go('data'); await p.evaluate((tab) => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const x = document.querySelector('#mcCard [data-mctab="' + tab + '"]'); if (x) x.click(); }, tab || 'health'); await sleep(700); };
    return { ctx, p, go, load, tool }; };
  const A = await open(), p = A.p;
  const data = () => p.evaluate(() => window.__CMH.data());
  const find = (D, lane, code) => D.issues.filter((o) => o.lane === lane && (!code || o.code === code || (o.codes || []).indexOf(code) >= 0));
  const row = (key) => p.evaluate((k) => { const t = document.querySelector('#cmhTab tr[data-cmhk="' + CSS.escape(k) + '"]'); return t ? { text: t.innerText.replace(/\s+/g, ' '), apply: !!t.querySelector('[data-cmha]'), skip: (t.querySelector('[data-cmhs]') || {}).textContent || '', pri: !!t.querySelector('[data-cmha].pri') } : null; }, key);

  console.log('\n1. Without a customer master, and the tab');
  await A.load('cd-h.csv'); await A.tool();
  { const t = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#mcCard [data-mctab]')].map((x) => x.textContent.replace(/\s+/g, ' ').trim()), body: (document.getElementById('cmhTab') || {}).innerText || '' }));
    check('the cleaning tool has a "Customer health" tab between Item codes and Customer grouping; Tray weights is kept', /^Item codes/.test(t.tabs[0]) && /^Customer health/.test(t.tabs[1]) && /^Customer grouping/.test(t.tabs[2]) && /^Tray weights/.test(t.tabs[3]) && t.tabs.length === 4, t.tabs.join(' | '));
    check('with no customer master it says to load one', /Load a customer master first/.test(t.body), t.body.slice(0, 80)); }
  await A.load('cm-h.csv'); await A.load('sales-h.xlsx'); await A.tool();
  const D0 = await data();

  console.log('\n2. What it finds');
  { const L = find(D0, 'missing'), typo = L.filter((o) => o.code === P.typo[0])[0], reads = L.filter((o) => /^Read /.test(o.fix || ''));
    check('a code with two characters swapped: "' + P.typo[0] + '" → read as ' + P.typo[1] + ', sure', typo && typo.sure && typo.fix === 'Read ' + P.typo[0] + ' as ' + P.typo[1], typo && typo.fix);
    check('no other customer is "read as" another: neighbouring codes (…01 and …03) are not typos', reads.length === 1, reads.map((o) => o.fix).join(' | '));
    const want = new Set(Object.keys(KG).filter((c) => !masterCodes.has(c)).concat(P.salesMissing.filter((c) => !masterCodes.has(c))));
    const got = new Set(L.map((o) => o.code)); check('every customer of the files that the master does not have is listed, and no other (' + want.size + ')', want.size === got.size && [...want].every((c) => got.has(c)), [...want].filter((c) => !got.has(c)).concat([...got].filter((c) => !want.has(c))).join(' ')); }
  { const L = find(D0, 'dupe'), d = L.filter((o) => (o.codes || []).indexOf(P.dupe[1]) >= 0)[0], br = L.filter((o) => (o.codes || []).indexOf(P.branch[1]) >= 0)[0];
    check('the same customer twice (same name with "Co.", same city): read ' + P.dupe[1] + ' as ' + P.dupe[0] + ', sure', d && d.sure && d.fix === 'Read ' + P.dupe[1] + ' as ' + P.dupe[0], d && d.fix);
    const brT = br ? await p.evaluate((k) => (document.querySelector('#cmhTab tr[data-cmhk="' + CSS.escape(k) + '"]') || {}).innerText || '', br.key) : '';
    check('the same name in another city: a check ("branches, or one customer?")', br && !br.sure && /Different City1: branches, or one customer\?/.test(brT), br && br.fix);
    check('nothing else is a duplicate: a master row with two code columns is one customer', L.length === 2, L.map((o) => o.codes.join('+')).join(' | ')); }
  { const L = find(D0, 'spell'), mt = L.filter((o) => /Modern Trade/.test(o.fix))[0], tt = L.filter((o) => /Traditional Trade/.test(o.fix))[0];
    const wantM = P.spell.filter((x) => /odern|odren/.test(x[1])).map((x) => x[0]).sort(), wantT = P.spell.filter((x) => /Tradit/.test(x[1])).map((x) => x[0]);
    check('Customer Group written four ways: → "Modern Trade" for the ' + wantM.length + ' customers carrying a variant', mt && mt.sure && JSON.stringify(mt.codes.slice().sort()) === JSON.stringify(wantM) && groups0['Modern Trade'] > 1, mt && mt.fix);
    check('"Traditonal Trade" → "Traditional Trade"', tt && JSON.stringify(tt.codes) === JSON.stringify(wantT), tt && tt.fix);
    check('nothing else is a spelling variant: "KSA Area 1" / "KSA Area 2", "KSA-Western Region" / "KSA-Eastern Region"', L.length === 2, L.map((o) => o.prob).join(' | '));
    const ev = await p.evaluate((k) => document.querySelector('#cmhTab tr[data-cmhk="' + CSS.escape(k) + '"]').innerText, mt.key);
    check('the evidence says what differs where it cannot be seen: capitals, spelling, extra spaces', /\(capitals\)/.test(ev) && /\(spelling\)/.test(ev) && /\(extra spaces\)/.test(ev), ev.replace(/\s+/g, ' ').slice(0, 200)); }
  { const L = find(D0, 'clash'), x = L.filter((o) => o.code === P.clash[0])[0];
    check('the master says ' + P.clash[1] + ', all its lines say ' + P.clash[2][0] + ': a check', x && !x.sure && new RegExp('master says ' + P.clash[1]).test(x.prob), x && x.prob);
    check('and the only other one is the export customer planted for the region (its master channel was changed too)', L.length === 2 && L.some((o) => o.code === P.region), L.map((o) => o.code).join(' ')); }
  { const L = find(D0, 'region'), x = L.filter((o) => o.code === P.region)[0];
    check('an export customer read as KSA Sales → Region International, sure', x && x.sure && /International/.test(x.fix) && L.length === 1, x && x.fix); }
  { const L = find(D0, 'name'), x = L.filter((o) => o.code === P.name)[0];
    check('two names for one code (Actual Sales): read one name, sure', x && x.sure && /^Read the name /.test(x.fix), x && x.fix); }
  { const L = find(D0, 'blank'), want = Object.keys(EXP.issues).filter((c) => KG[c] || P.salesMissing.indexOf(c) >= 0).filter((c) => masterCodes.has(c)), got = new Set(L.map((o) => o.code));
    check('every customer of the files with a blank, "Unassigned" or "CHECK" grouping is listed (' + want.length + ')', want.length > 5 && want.every((c) => got.has(c)) && L.every((o) => EXP.issues[o.code]), want.filter((c) => !got.has(c)).join(' '));
    const chFix = L.filter((o) => /^Channel → /.test(o.fix || '')); check('a blank or "Unassigned" channel gets the channel its lines carry (sure)', chFix.length > 3 && chFix.every((o) => o.sure), chFix.length + ' suggestions'); }

  console.log('\n3. The health, worked out here');
  const salesKg = await p.evaluate(() => { const o = {}; (window.__T.S.sales || []).forEach((r) => { if (r.qh == null) o.__noqh = 1; const c = String(r.cu); o[c] = (o[c] || 0) + (r.qh || 0); }); return o; });
  const kgCust = (cd0) => (KG[cd0] || 0) + (salesKg[cd0] || 0), total = Object.keys(KG).concat(Object.keys(salesKg).filter((k) => k !== '__noqh')).filter((v, i, a) => a.indexOf(v) === i && v !== '(none)').reduce((s, c) => s + kgCust(c), 0);
  const flagged = (D) => { const s = new Set(); D.issues.forEach((o) => (o.codes || [o.code]).forEach((c) => s.add(c))); return s; };
  { const f = flagged(D0), cleanKg = total - [...f].reduce((s, c0) => s + kgCust(c0), 0), notSure = new Set(); D0.issues.forEach((o) => { if (!o.sure || !o.fix) (o.codes || [o.code]).forEach((c0) => notSure.add(c0)); });
    const afterKg = cleanKg + [...f].filter((c0) => !notSure.has(c0)).reduce((s, c0) => s + kgCust(c0), 0);
    check('total KG = Daily FC + Dispatch of every customer (from the file) + their Actual Sales (HO KG)', !salesKg.__noqh && near(D0.total, total), Math.round(D0.total) + ' / ' + Math.round(total));
    check('the score = KG on customers with no finding ÷ total: ' + (cleanKg / total * 100).toFixed(1) + ' %', near(D0.clean, cleanKg), Math.round(D0.clean) + ' / ' + Math.round(cleanKg));
    check('"after the sure fixes" = that + the KG of customers whose every finding is sure: ' + (afterKg / total * 100).toFixed(1) + ' %', near(D0.after, afterKg), Math.round(D0.after) + ' / ' + Math.round(afterKg));
    const head = await p.evaluate(() => (document.querySelector('#cmhTab .cmh-head') || {}).innerText || '');
    check('the page shows both, with one decimal', head.indexOf((cleanKg / total * 100).toFixed(1) + ' %') >= 0 && head.indexOf((afterKg / total * 100).toFixed(1) + ' %') >= 0, head.replace(/\s+/g, ' ').slice(0, 160));
    const order = D0.issues.map((o) => o.kg); check('findings are listed biggest KG first', order.every((v, i) => !i || order[i - 1] >= v));
    P.afterKg = afterKg; }

  console.log('\n4. One by one');
  await p.fill('#cmhQ', P.typo[0]); await sleep(900);
  { const x = find(D0, 'missing', P.typo[0])[0], r0 = await row(x.key);
    check('a sure finding has Apply as the main button and "Not this"', r0 && r0.apply && r0.pri && /Not this/.test(r0.skip), JSON.stringify(r0));
    await p.click('#cmhTab [data-cmha="' + x.key + '"]'); await sleep(2600);
    const after = await p.evaluate((c) => { const S = window.__T.S; return { old: S.rows.filter((r) => r.bp === c[0]).length, now: S.rows.filter((r) => r.bp === c[1]).reduce((s, r) => s + (r.k === 'a' || r.k === 'f' ? r.v : 0), 0), toast: (document.querySelector('.toast,#toast') || {}).textContent || '' }; }, P.typo);
    check('Apply: no line reads ' + P.typo[0] + ' any more, and ' + P.typo[1] + ' carries the KG of both', after.old === 0 && near(after.now, (KG[P.typo[0]] || 0) + (KG[P.typo[1]] || 0)), Math.round(after.now) + ' KG');
    const D1 = await data(); check('the finding is gone, and the toast gives the health before → after', !find(D1, 'missing', P.typo[0]).length && /Applied 1 fix — health .* % → .* %/.test(after.toast), after.toast.slice(0, 80)); }
  await p.fill('#cmhQ', ''); await sleep(900);
  await p.fill('#cmhQ', P.branch[1]); await sleep(900);
  { const D = await data(), br = find(D, 'dupe', P.branch[1])[0], r0 = await row(br.key);
    check('a check has a plain Apply and "Keep as is"', r0 && r0.apply && !r0.pri && /Keep as is/.test(r0.skip), JSON.stringify(r0));
    await p.click('#cmhTab [data-cmhs="' + br.key + '"]'); await sleep(2400);
    const D1 = await data(), note = await p.evaluate(() => document.getElementById('cmhTab').innerText);
    check('"Keep as is" hides it, kept with the cleaning rules, and the page says 1 is hidden', !find(D1, 'dupe', P.branch[1]).length && /1 hidden/.test(note) && JSON.stringify(Object.keys((await p.evaluate(() => window.__MC.state().chskip)) || {})) === JSON.stringify([br.key]), note.match(/\(\d+ hidden[^)]*\)/) ? note.match(/\(\d+ hidden[^)]*\)/)[0] : ''); }
  await p.fill('#cmhQ', P.clash[0]); await sleep(900);
  { const x = find(await data(), 'clash', P.clash[0])[0]; await p.click('#cmhTab [data-cmhs="' + x.key + '"]'); await sleep(2400); }
  await p.fill('#cmhQ', ''); await sleep(900);

  console.log('\n5. The lanes, the search, the customer card');
  { await p.click('#cmhTab [data-cmhl="spell"]'); await sleep(600); const keys = await p.evaluate(() => [...document.querySelectorAll('#cmhTab tr[data-cmhk]')].map((t) => t.getAttribute('data-cmhk')));
    check('a lane button shows only its findings', keys.length === 2 && keys.every((k) => /^spell:/.test(k)), keys.join(' '));
    await p.click('#cmhTab [data-cmhl="all"]'); await sleep(500); await p.fill('#cmhQ', P.region); await sleep(900);
    const k2 = await p.evaluate(() => [...document.querySelectorAll('#cmhTab tr[data-cmhk]')].map((t) => t.getAttribute('data-cmhk')));
    check('Find narrows to one customer’s findings', k2.length >= 1 && k2.every((k) => k.indexOf(P.region) > 0) && k2.indexOf('region:' + P.region) >= 0, k2.join(' '));
    await p.fill('#cmhQ', ''); await sleep(900); }
  { await p.click('#cmhTab [data-cmho="' + P.dupe[0] + '"]'); await sleep(800);
    const cardT = await p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); return m ? { title: m.querySelector('h3').textContent, t: m.innerText.replace(/\s+/g, ' '), apply: m.querySelectorAll('[data-cmha]').length, rows: m.querySelectorAll('.cmh-mt tbody tr').length } : null; });
    const kgA = { f: 0, a: 0 }; cd.slice(1).forEach((r) => { if (r[iBP] === P.dupe[0] && isLine(r)) { if (r[iK] === 'Daily FC') kgA.f += num(r[iV]); else kgA.a += num(r[iV]); } });
    const fmt = (v) => Math.round(v).toLocaleString('en-US');
    check('the customer card: its master record column by column', cardT && cardT.rows >= 15 && /Customer master/.test(cardT.t) && /Channel - Final/.test(cardT.t), cardT && cardT.title);
    check('what its lines say: Daily FC ' + fmt(kgA.f) + ' KG and Dispatch ' + fmt(kgA.a) + ' KG (worked out here), its channel, depots and names', cardT.t.indexOf('Daily FC ' + fmt(kgA.f) + ' KG') >= 0 && cardT.t.indexOf('Dispatch ' + fmt(kgA.a) + ' KG') >= 0 && /Channel in its lines/.test(cardT.t) && /Names seen/.test(cardT.t), cardT.t.slice(cardT.t.indexOf('Its lines'), cardT.t.indexOf('Its lines') + 120));
    check('its findings with Apply', cardT.apply >= 1 && /Same customer twice/.test(cardT.t));
    await p.evaluate(() => { const b = [...document.querySelectorAll('#modalRoot .modal .mfoot .btn')].find((x) => /Show in Customer grouping/.test(x.textContent)); b.click(); }); await sleep(900);
    const cg = await p.evaluate(() => ({ on: (document.querySelector('#mcCard [data-mctab].on') || {}).getAttribute('data-mctab'), q: (document.getElementById('mcQ') || {}).value }));
    check('"Show in Customer grouping" opens that tab searched for the customer', cg.on === 'cust' && cg.q === P.dupe[0], JSON.stringify(cg)); }

  console.log('\n6. All the sure fixes at once');
  await A.tool();
  { const D = await data(), sure = D.issues.filter((o) => o.sure && o.fix), btn = await p.evaluate(() => (document.getElementById('cmhAll') || {}).textContent || '');
    check('the button names how many sure fixes and their KG', new RegExp('Apply the ' + sure.length + ' sure fix').test(btn), btn);
    await p.click('#cmhAll'); await sleep(500); const dlg = await p.evaluate(() => (document.querySelector('#modalRoot .modal') || {}).innerText || '');
    check('it asks first, listing the fixes', new RegExp('Apply ' + sure.length + ' sure fix').test(dlg) && /Changes made here/.test(dlg), dlg.slice(0, 80).replace(/\s+/g, ' '));
    await p.evaluate(() => { const b = [...document.querySelectorAll('#modalRoot .modal .mfoot .btn')].find((x) => /Cancel/.test(x.textContent)); b.click(); }); await sleep(600);
    check('Cancel changes nothing', (await data()).issues.length === D.issues.length);
    await p.click('#cmhAll'); await sleep(500); await p.evaluate(() => { const b = [...document.querySelectorAll('#modalRoot .modal .mfoot .btn.pri')].pop(); b.click(); }); await sleep(3500);
    const D2 = await data(), left = D2.issues.filter((o) => o.sure && o.fix);
    check('every sure fix is applied: none is left', left.length === 0, left.map((o) => o.key).join(' '));
    check('and the health is now what it said it would be (the two hidden checks aside)', D2.clean >= P.afterKg - 0.5 && D2.clean <= D.after + 0.5, (D2.clean / D2.total * 100).toFixed(1) + ' %'); }
  { const S = await p.evaluate((P) => { const T = window.__T.S, by = (c) => T.rows.filter((r) => r.bp === c);
      return { dupe: by(P.dupe[1]).length, dupeTo: by(P.dupe[0]).length, region: [...new Set(by(P.region).map((r) => r.rg))],
        grpVals: [...new Set(T.rows.filter((r) => P.spell.some((x) => x[0] === r.bp)).map((r) => { const k = Object.keys(r).find((f) => /^y_customer_group$/.test(f)); return k ? r[k] : '?'; }))], name: window.__T2.custName(P.name) }; }, P);
    check('the reports read the fixes: ' + P.dupe[1] + '’s lines read ' + P.dupe[0], S.dupe === 0 && S.dupeTo > 0, S.dupeTo + ' lines');
    check(P.region + '’s lines read International Sales', JSON.stringify(S.region) === '["International Sales"]', JSON.stringify(S.region));
    check('the four customers’ Customer Group reads the one spelling', S.grpVals.every((v) => v === 'Modern Trade' || v === 'Traditional Trade') && S.grpVals.length === 2, JSON.stringify(S.grpVals));
    check(P.name + ' reads one name everywhere', !/ Est\.$/.test(S.name) && S.name.length > 3, S.name); }

  console.log('\n7. Undo, kept, shared, a role that may not change it');
  await A.tool('cust'); await p.selectOption('#mcF', 'all').catch(() => {}); await sleep(600);
  { const undo = await p.evaluate((c) => { const b = [...document.querySelectorAll('#mcLog [data-mcundo]')].find((x) => x.getAttribute('data-mcundo') === c && /region/i.test(x.getAttribute('data-mcl'))); if (!b) return false; b.click(); return true; }, P.region); await sleep(2500);
    const D = await data(); check('Undo in Customer grouping → “Changes made here” brings the finding back', undo && find(D, 'region', P.region).length === 1, String(undo)); }
  { const sc = await p.evaluate(() => { const o = window.__T2.scopedPayload({ p: ['Orvex'] }); return { has: !!(o.mclean && o.mclean.chskip), full: !!(window.__T2.dataPayload().mclean || {}).chskip }; });
    check('the hidden findings are saved with the data, and never go into a copy for a limited user', sc.full && !sc.has, JSON.stringify(sc)); }
  await p.reload(); await p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0 && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await sleep(2500); await A.tool();
  { const D = await data(); check('after closing and opening again: the fixes and the hidden findings are still there', !find(D, 'dupe', P.dupe[1]).length && !find(D, 'dupe', P.branch[1]).length && !find(D, 'clash', P.clash[0]).length && find(D, 'region', P.region).length === 1, D.issues.length + ' findings'); }
  await p.click('#cmhUnskip'); await sleep(2400);
  { const D = await data(); check('"show them again" brings back the two hidden checks', find(D, 'dupe', P.branch[1]).length === 1 && find(D, 'clash', P.clash[0]).length === 1); }
  await p.evaluate(() => { window.__T.S.scope = { p: ['Orvex'] }; }); await A.tool();
  { const r = await p.evaluate(() => ({ btn: document.querySelectorAll('#cmhTab [data-cmha],#cmhTab [data-cmhs],#cmhAll').length, rows: document.querySelectorAll('#cmhTab tr[data-cmhk]').length, t: document.getElementById('cmhTab').innerText }));
    check('where the data may not be changed (a limited copy): the findings without Apply or hide', r.btn === 0 && r.rows > 0 && /can see the health but not change it/.test(r.t), r.rows + ' rows'); }
  await p.evaluate(() => { window.__T.S.scope = null; });

  console.log('\n8. A phone');
  { const B = await open({ width: 390, height: 900 }); await B.load('cd-h.csv'); await B.load('cm-h.csv'); await B.tool();
    const ph = await B.p.evaluate(() => { const t = document.getElementById('cmhTab'), w = document.documentElement.scrollWidth; return { over: w - innerWidth, rows: t.querySelectorAll('tr[data-cmhk]').length, thead: t.querySelector('thead') ? getComputedStyle(t.querySelector('thead')).display : '' }; });
    check('at 390 px the findings stack and the page does not scroll sideways', ph.rows > 5 && ph.thead === 'none' && ph.over <= 1, JSON.stringify(ph)); await B.ctx.close(); }

  check('no page error, console error or warning', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' + (n - fails) + '/' + n + ' checks passed' : 'v460 ALL ' + n + ' CHECKS PASSED')); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
