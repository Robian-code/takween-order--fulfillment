/* v4.7.0 · Cleaning memory — what you cleaned stays clean, and only the new is highlighted. Synthetic data only.
 * The synthetic customer master (with the generator's "Unassigned", "CHECK" and blank grouping) is given, on purpose:
 *   a spelling variant of one Customer Group on two customers ("Modren Trade" / "Traditonal Trade" …), and an Area written
 *   "Western" on one customer. A next month's export of the master is made from it during the test: a third customer
 *   with the same spelling, a fourth with "Western", and two customers you cleaned given a third channel by the master.
 * Checked here, on real clicks:
 *   1. the cleaning memory on the card; 2. a backup after every cleaning change (one place for the changes in a row), a
 *   restore brings the cleaning back, a backup file when the cleaning tab is left; 3. the memory is kept when a master
 *   that already has the fixes is loaded, and cleans the next unclean export; From is the value cleaned; 4. learned
 *   spellings and "replace this value" clean customers added later; a cleaned value the master changes to a third value
 *   is asked about ("Take the master's" / "Keep my cleaning"); 5. only what the new files bring is tagged New (Customer
 *   health, item codes, the Data tab), files loaded one after another are one batch, the tags survive a reload, "Mark all
 *   as seen"; 6. the spellings travel to a scoped view, the stamps do not; a phone; no error, no request.
 * Run:  node build.mjs && node tests/v470.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v470 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v470-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length).map(splitCsv), writeCsv = (f, rows) => fs.writeFileSync(f, rows.map(joinCsv).join('\r\n'));
const num = (v) => parseFloat(String(v).replace(/[, ]/g, '')) || 0;
const TYPO = { 'Traditional Trade': 'Traditonal Trade', 'Modern Trade': 'Modren Trade', 'Key Accounts': 'Key Acounts' };

(async () => {
  console.log('v4.7.0 — Cleaning memory');
  make(TMP, 9000);
  const EXP = JSON.parse(fs.readFileSync(path.join(TMP, 'masters-clean-synthetic.expect.json'), 'utf8'));
  /* ---------- the planted master ---------- */
  const cd = readCsv(path.join(TMP, 'compiled-data-synthetic.csv')), H = cd[0].map((h) => h.trim()), iBP = H.indexOf('BP'), iK = H.indexOf('Data'), iV = H.indexOf('Volume');
  const KG = {}; cd.slice(1).forEach((r) => { if (r[iK] === 'Dispatch' || r[iK] === 'Daily FC') KG[r[iBP]] = (KG[r[iBP]] || 0) + num(r[iV]); });
  const cm = readCsv(path.join(TMP, 'customer-master-clean-synthetic.csv')), CH = cm[0].map((h) => h.trim()), c = (x) => CH.indexOf(x);
  const cCode = c('LN Customer'), cGrp = c('Customer Group'), cChF = c('Channel - Final'), cArea = c('Area');
  const live = cm.slice(1).filter((r) => KG[r[cCode]] > 0 && !/^(unassigned|check|)$/i.test(r[cChF].trim()) && r[cGrp].trim());
  const G = Object.keys(TYPO).map((g) => [g, live.filter((r) => r[cGrp] === g).length]).sort((a, b) => b[1] - a[1])[0][0], GT = TYPO[G];
  const inG = live.filter((r) => r[cGrp] === G), P = { G, GT };
  P.sp = inG.slice(0, 2).map((r) => { r[cGrp] = GT; return r[cCode]; }); P.sp3 = inG[inG.length - 1][cCode];
  const others = live.filter((r) => r[cGrp] !== G && r[cGrp] !== GT);
  others[0][cArea] = 'Western'; P.ar = others[0][cCode]; P.ar2 = others[others.length - 1][cCode];
  writeCsv(path.join(TMP, 'cm-1.csv'), cm);
  console.log('  planted: ' + JSON.stringify(P));

  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1500, height: 1100 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  { const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>'); const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; });
  const ready = () => p.waitForFunction(() => window.__T && window.__MM && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  await p.goto('file://' + APP); await ready();
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1100); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', f.startsWith('/') ? f : path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(900); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1800); };
  const tool = async (tab) => { await go('data'); await p.evaluate((tab) => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const x = document.querySelector('#mcCard [data-mctab="' + tab + '"]'); if (x) x.click(); }, tab || 'health'); await sleep(800); };
  const MMs = () => p.evaluate(() => window.__MM.state()), cmh = () => p.evaluate(() => window.__CMH.data()), counts = () => p.evaluate(() => window.__MM.counts());
  const eff = (code, l) => p.evaluate(([c, l]) => window.__MM.eff(c, l), [code, l]), bk = () => p.evaluate(async () => (await window.__T2.bkList()).map((x) => ({ reason: x.reason, at: x.exportedAt })));
  const strip = () => p.evaluate(() => { const s = document.getElementById('mmStrip'); return s ? s.innerText.replace(/\s+/g, ' ') : null; });
  const units = (D) => { const s = new Set(); D.issues.forEach((o) => (o.codes && o.codes.length ? o.codes : [o.code]).forEach((x) => s.add(o.key + '@' + x))); return s; };
  await load('compiled-data-synthetic.xlsx'); await load('item-master-clean-synthetic.csv'); await load('cm-1.csv');

  console.log('\n1. The cleaning memory on the card');
  await tool('health'); { const t = await strip(); check('the card opens with the cleaning memory: nothing cleaned yet, and what it will do', !!t && /Cleaning memory · nothing cleaned yet/.test(t) && /remembered and applied to the files and masters you add later/.test(t), t && t.slice(0, 160)); }

  console.log('\n2. A backup with every cleaning change');
  const bk0 = await bk();
  { await p.click('#cmhAll'); await p.waitForSelector('#modalRoot .modal'); await p.click('#modalRoot .modal .btn.pri'); await sleep(3200); }
  let st = await MMs(); const fixed = Object.keys(st.cust).filter((k) => st.cust[k].v && st.cust[k].v['channel - final']);
  check('the sure fixes are applied, and each keeps the value it cleaned ("from")', fixed.length >= 3 && fixed.every((k) => st.cust[k].f && 'channel - final' in st.cust[k].f && /^(unassigned|check|)$/i.test(st.cust[k].f['channel - final'])), fixed.length + ' fixed; ' + JSON.stringify(st.cust[fixed[0]]));
  check('the spelling fix is learned as a rule for its column: “' + GT + '” → “' + G + '” (a spelling: read on its own)', st.spell.some((r) => r.l === 'customer group' && r.from === GT && r.to === G && r.k === 'spell'), JSON.stringify(st.spell));
  let bk1 = await bk();
  check('a backup is taken a moment after the change, in this browser ("after cleaning")', bk1.length === Math.min(5, bk0.length + 1) && bk1[0].reason === 'after cleaning' && bk1[0].at > (bk0[0] || { at: '' }).at, JSON.stringify(bk1.slice(0, 2)));
  const skipKey = await p.evaluate(() => { const x = document.querySelector('#cmhTab [data-cmhs]'); if (!x) return null; const k = x.getAttribute('data-cmhs'); x.click(); return k; }); await sleep(2800);
  await tool('codes'); await p.fill('#mcFrom', EXP.dropped[0]); await p.fill('#mcTo', EXP.replaceWith[0]); await p.click('#mcAdd'); await sleep(2800);
  await tool('cust'); { const ok = await p.evaluate(() => { const s = document.getElementById('mcBCol'); const o = [...s.options].find((x) => x.textContent.trim() === 'Area'); if (!o) return false; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }); await sleep(400);
    const fo = await p.evaluate(() => { const s = document.getElementById('mcBFrom'); const o = [...s.options].find((x) => /^[“"]?Western[”"]?(\s|$)/.test(x.textContent.trim())); if (!o) return false; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; });
    await p.fill('#mcBVal', 'KSA-Western Region'); await p.click('#mcBApply'); await sleep(2800);
    st = await MMs(); check('“replace this value in this column” is learned too, as a replacement (Area “Western” → “KSA-Western Region”: not a spelling, so suggested later, never applied on its own); the customer reads it', ok && fo && st.spell.some((r) => r.l === 'area' && r.from === 'Western' && r.to === 'KSA-Western Region' && r.k === 'repl') && await eff(P.ar, 'Area') === 'KSA-Western Region', JSON.stringify(st.spell)); }
  const bk2 = await bk();
  check('the changes in a row share one backup: the list keeps the backups of the loads before them', bk2.length === bk1.length && bk2[0].reason === 'after cleaning' && bk2[0].at > bk1[0].at && bk2[1].reason === bk1[1].reason, JSON.stringify(bk2.slice(0, 3)));
  await tool('health'); { const t = await strip(); check('the card lists the memory: customer fixes, a spelling and a replacement learned, an item code replaced, a finding left as it is', /\d+ customer fix/.test(t) && /1 spelling learned/.test(t) && /1 replacement learned/.test(t) && /1 item code replaced/.test(t) && /1 finding left as it is/.test(t) && /Last backup: /.test(t), t.slice(0, 260)); }

  console.log('\n3. A restore brings the cleaning back');
  { const before = await MMs(); await p.evaluate(() => { window.__T.S.mclean = null; window.__CMH.changed(); }); await go('data');
    const gone = (await MMs()).spell.length === 0; await p.evaluate(() => { const b = document.querySelector('[data-bkre="0"]'); if (b) b.click(); }); await sleep(2500); await ready(); await sleep(1500);
    const after = await MMs(); check('the latest backup (after cleaning), restored, has every fix and spelling', gone && Object.keys(after.cust).length === Object.keys(before.cust).length && after.spell.length === before.spell.length && await eff(P.ar, 'Area') === 'KSA-Western Region', Object.keys(after.cust).length + ' fixes, ' + after.spell.length + ' spellings'); }

  console.log('\n4. A backup file when the cleaning tab is left');
  { await p.evaluate(() => localStorage.setItem('of_bk_auto', 'true')); await tool('health');
    await p.evaluate(() => { const x = document.querySelectorAll('#cmhTab [data-cmhs]'); if (x[1]) x[1].click(); }); await sleep(2800);
    const dirty = await p.evaluate(() => window.__MM.dirty());
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.click('.dt-tabs [data-dt="files"]')]);
    let pl = null; if (dl) { const f = path.join(TMP, 'left.json'); await dl.saveAs(f); pl = JSON.parse(fs.readFileSync(f, 'utf8')); }
    check('a change, then another Data tab: one backup file is downloaded, with the cleaning ("after cleaning")', dirty && !!pl && pl.kind === 'of-backup' && pl.reason === 'after cleaning' && !(await p.evaluate(() => window.__MM.dirty())), pl ? pl.reason + ' · ' + (dl && dl.suggestedFilename()) : 'no download');
    const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 4000 }).catch(() => null), p.click('.dt-tabs [data-dt="masters"]').then(() => p.click('.dt-tabs [data-dt="files"]'))]);
    check('no change since: leaving again downloads nothing', !dl2);
    await p.evaluate(() => localStorage.setItem('of_bk_auto', 'false')); await p.click('.dt-tabs [data-dt="all"]'); await sleep(300); }

  console.log('\n5. The memory is kept, and cleans the next export');
  await tool('health'); const F0 = await cmh(); st = await MMs(); const nFix = Object.keys(st.cust).length;
  await tool('cust'); const [dlc] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click('#mcXlCm')]); const cleanF = path.join(TMP, 'cleaned-cm.xlsx'); await dlc.saveAs(cleanF);
  await load(cleanF); { const s2 = await MMs(), rec = await p.evaluate(() => window.__MM.rec()), D = await cmh();
    check('the cleaned master loaded as the master: every fix is kept (until v4.6.2 they came off the list), the master has them too', Object.keys(s2.cust).length === nFix && rec && rec.inM >= fixed.length && rec.chg === 0 && D.issues.length === F0.issues.length, JSON.stringify(rec) + ' · ' + D.issues.length + ' findings');
    const log = await p.evaluate((c) => window.__MC.log().filter((x) => x.code === c && /channel/i.test(x.col)), fixed[0]);
    const lh = await p.evaluate((c) => { const r = document.querySelector('#mcLog tr[data-mclog="' + c + '"]'); return r ? r.innerText.replace(/\s+/g, ' ') : ''; }, fixed[0]);
    check('“Changes made here”: From is still the value cleaned, and it says the master has it too', log.length === 1 && /^(unassigned|check|)$/i.test(log[0].from) && /the master has it too; kept in the memory/.test(lh), JSON.stringify(log) + ' · ' + lh.slice(0, 120)); }
  await load('cm-1.csv'); { const D = await cmh(), rec = await p.evaluate(() => window.__MM.rec()), ok = [];
    for (const k of fixed) ok.push(await eff(k, 'Channel - Final') === st.cust[k].v['channel - final']);
    check('the old unclean export loaded again: the memory cleans it, nothing comes back (' + D.issues.length + ' findings, as after cleaning)', D.issues.length === F0.issues.length && ok.every(Boolean) && rec.clean >= fixed.length && rec.inM === 0, JSON.stringify(rec)); }

  console.log('\n6. Spellings and replacements learned, and a master that changed what you cleaned');
  const c1 = fixed[0], c2 = fixed[1], to1 = st.cust[c1].v['channel - final'], to2 = st.cust[c2].v['channel - final'];
  const third = (to) => ['Retail', 'Venue Dining FS'].find((x) => x !== to); P.y1 = third(to1); P.y2 = third(to2);
  { const cm2 = readCsv(path.join(TMP, 'cm-1.csv')); cm2.slice(1).forEach((r) => { if (r[cCode] === P.sp3) r[cGrp] = GT; if (r[cCode] === P.ar2) r[cArea] = 'Western'; if (r[cCode] === c1) r[cChF] = P.y1; if (r[cCode] === c2) r[cChF] = P.y2; }); writeCsv(path.join(TMP, 'cm-2.csv'), cm2); }
  await load('cm-2.csv'); await tool('health');
  { const raw = await p.evaluate((c) => window.__MM.raw(c, 'Customer Group'), P.sp3), D = await cmh();
    check('a customer written “' + GT + '” in the next export reads “' + G + '” (the spelling learned), and no spelling finding is left for it', raw === GT && await eff(P.sp3, 'Customer Group') === G && !D.issues.some((o) => o.lane === 'spell' && (o.codes || []).includes(P.sp3)), raw + ' → ' + await eff(P.sp3, 'Customer Group'));
    const m1 = D.issues.find((o) => o.lane === 'memo' && o.code === c1), m2 = D.issues.find((o) => o.lane === 'memo' && o.code === c2);
    check('a cleaned value the master changed to a third value is asked about ("Changed in the master after your cleaning"), and tagged New', !!m1 && !!m2 && await p.evaluate((k) => window.__MM.isNew(k), m1.key) === true && /the master changed it after your cleaning/.test(m1.prob), m1 ? m1.prob + ' | ' + m1.fix : JSON.stringify(D.issues.filter((o) => o.lane === 'memo')));
    check('until you choose, the reports read your cleaning', await eff(c1, 'Channel - Final') === to1 && await eff(c2, 'Channel - Final') === to2);
    const rowT = await p.evaluate((k) => { const t = document.querySelector('#cmhTab tr[data-cmhk="' + CSS.escape(k) + '"]'); return t ? { t: t.innerText.replace(/\s+/g, ' '), keep: (t.querySelector('[data-cmhs]') || {}).textContent, newTag: !!t.querySelector('.mm-new') } : null; }, m1.key);
    check('its row: the evidence, “Take the master’s …”, a “Keep my cleaning” button and the New tag', !!rowT && /The master now says “/.test(rowT.t) && /Take the master’s “/.test(rowT.t) && rowT.keep === 'Keep my cleaning' && rowT.newTag, rowT && rowT.t.slice(0, 200));
    await p.click('#cmhTab [data-cmha="' + m1.key + '"]'); await sleep(2800);
    await p.click('#cmhTab [data-cmhs="' + m2.key + '"]'); await sleep(2800);
    const s3 = await MMs(), D3 = await cmh();
    check('“Take the master’s”: the master’s value is read and the fix is gone; “Keep my cleaning”: the cleaning stays and the question goes', await eff(c1, 'Channel - Final') === P.y1 && !(s3.cust[c1] && s3.cust[c1].v && s3.cust[c1].v['channel - final']) && await eff(c2, 'Channel - Final') === to2 && !D3.issues.some((o) => o.lane === 'memo'), await eff(c1, 'Channel - Final') + ' / ' + await eff(c2, 'Channel - Final'));
    const lr = D3.issues.find((o) => o.lane === 'learn' && o.code === P.ar2);
    check('a customer with Area “Western” in the next export is not regrouped on its own: a sure suggestion “Replaced this way before”, tagged New', await p.evaluate((c) => window.__MM.raw(c, 'Area'), P.ar2) === 'Western' && await eff(P.ar2, 'Area') === 'Western' && !!lr && lr.sure && /you replaced it before/.test(lr.prob) && await p.evaluate((k) => window.__MM.isNew(k), lr.key) === true, lr ? lr.prob + ' | ' + lr.fix : 'no suggestion');
    await p.click('#cmhTab [data-cmha="' + lr.key + '"]'); await sleep(2800);
    check('one click applies it', await eff(P.ar2, 'Area') === 'KSA-Western Region');
    await tool('cust'); await p.evaluate((c) => { const b = document.querySelector('#mcLog [data-mcundo="' + c + '"][data-mcl="area"]'); if (b) b.click(); }, P.ar2); await sleep(2800); await tool('health');
    const D4 = await cmh();
    check('Undo in “Changes made here” brings back that customer’s own value, and the rule leaves it alone (no suggestion again)', await eff(P.ar2, 'Area') === 'Western' && !D4.issues.some((o) => o.lane === 'learn' && o.code === P.ar2) && (await MMs()).spell.some((r) => r.from === 'Western' && (r.x || []).includes(P.ar2)), await eff(P.ar2, 'Area')); }

  console.log('\n7. Only the new is highlighted');
  const D0 = await cmh(), U0 = units(D0), M0 = new Set(await p.evaluate(() => window.__MM.miss()));
  await load('compiled-data-nov-synthetic.xlsx'); await tool('health');
  const N1 = await counts(), D1 = await cmh();
  { const flags = await p.evaluate((keys) => keys.map((k) => window.__MM.isNew(k)), D1.issues.map((o) => o.key)); let wrong = [];
    D1.issues.forEach((o, i) => { const fresh = (o.codes && o.codes.length ? o.codes : [o.code]).some((x) => !U0.has(o.key + '@' + x)); if (fresh !== flags[i]) wrong.push(o.key + (fresh ? ' not tagged' : ' tagged')); });
    check('after a new month of data: exactly the findings it brought are New (' + N1.cust + ' of ' + D1.issues.length + '); what was open before is not', N1.cust > 0 && N1.cust < D1.issues.length && !wrong.length, wrong.slice(0, 3).join(', ')); }
  { const ui = await p.evaluate(() => { const on = document.querySelector('#cmhTab [data-cmhl="new"].on'), rows = [...document.querySelectorAll('#cmhTab tr[data-cmhk]')]; return { on: !!on, chip: on ? on.innerText.replace(/\s+/g, ' ') : '', rows: rows.length, tagged: rows.filter((r) => r.querySelector('.mm-new')).length }; });
    check('Customer health opens on “New since your last cleaning”, every row shown tagged New', ui.on && ui.rows === Math.min(25, N1.cust) && ui.tagged === ui.rows, JSON.stringify(ui)); }
  { const newC = await p.evaluate(() => window.__MM.newCodes()), miss1 = await p.evaluate(() => window.__MM.miss()), want = miss1.filter((x) => !M0.has(x));
    await tool('codes'); const ui = await p.evaluate(() => { const h = [...document.querySelectorAll('#mcCard h4')].find((x) => /item master does not have/.test(x.textContent)); const t = h && h.closest('.vt').nextElementSibling; const rows = t ? [...t.querySelectorAll('tbody tr')] : []; let firstOld = rows.findIndex((r) => !r.querySelector('.mm-new')); return { h: h ? h.textContent : '', tagged: rows.filter((r) => r.querySelector('.mm-new')).length, rows: rows.length, firstOld, lastNew: rows.map((r) => !!r.querySelector('.mm-new')).lastIndexOf(true) }; });
    check('item codes the item master lacks: the ' + want.length + ' the new month brought are tagged New and listed first; the heading counts them', newC.length === want.length && want.every((x) => newC.includes(x)) && ui.tagged === Math.min(60, want.length) && (ui.firstOld === -1 || ui.lastNew < ui.firstOld) && new RegExp('· ' + want.length + ' new\\)').test(ui.h), JSON.stringify(ui)); }
  { const t = await p.evaluate(() => { const b = document.querySelector('.dt-tabs [data-dt="masters"]'); return b ? b.innerText.replace(/\s+/g, ' ') : ''; }), s = await strip();
    check('the Data page’s “Masters & cleaning” tab and the card say how many are new', new RegExp(N1.total + ' new').test(t) && new RegExp('New ' + N1.total + ' to clean came with the files loaded after your last cleaning').test(s), t + ' | ' + s.slice(0, 200)); }
  await load('item-master-clean-synthetic.csv'); { const N2 = await counts(); check('files loaded one after another with no cleaning between them are one batch: the month’s New stay New', N2.cust === N1.cust, N1.cust + ' → ' + N2.cust); }
  await p.reload(); await ready(); await tool('health'); { const N3 = await counts(); check('the New tags survive a reload of the page', N3.cust === N1.cust && N3.items === N1.items, JSON.stringify(N3)); }
  await p.click('#mmSeen'); await sleep(2800); { const N4 = await counts(), s = await strip(), chip = await p.$('#cmhTab [data-cmhl="new"]');
    check('“Mark all as seen”: nothing is New, the chip goes, the card says so', N4.total === 0 && !chip && /Nothing new to clean/.test(s), JSON.stringify(N4) + ' | ' + s.slice(0, 160)); }
  await p.reload(); await ready(); await tool('health'); { const N5 = await counts(); check('and after a reload too', N5.total === 0, JSON.stringify(N5)); }
  { const U1 = units(await cmh()); await load('actual-sales-synthetic.xlsx'); await tool('health'); const D6 = await cmh(), flags = await p.evaluate((keys) => keys.map((k) => window.__MM.isNew(k)), D6.issues.map((o) => o.key));
    const bad = D6.issues.filter((o, i) => flags[i] && (o.codes && o.codes.length ? o.codes : [o.code]).every((x) => U1.has(o.key + '@' + x)));
    check('the next file (Actual Sales) after that: only what it brought is New', !bad.length && flags.some(Boolean) === D6.issues.some((o) => (o.codes && o.codes.length ? o.codes : [o.code]).some((x) => !U1.has(o.key + '@' + x))), bad.slice(0, 2).map((o) => o.key).join(', ')); }

  console.log('\n8. Scoped views, a phone, errors and requests');
  { const o = await p.evaluate(() => { const x = window.__T2.scopedPayload({ p: ['Orvex'] }).mclean || {}; return { spell: (x.spell || []).length, seen: 'seen' in x, ld: 'ld' in x }; });
    check('a scoped view carries the spellings learned (a rule, no customer in it), not the stamps', o.spell === 2 && !o.seen && !o.ld, JSON.stringify(o)); }
  { await p.setViewportSize({ width: 390, height: 844 }); await sleep(900); await tool('health');
    const r = await p.evaluate(() => { const s = document.getElementById('mmStrip'); const b = s.getBoundingClientRect(); return { w: Math.round(b.width), over: document.documentElement.scrollWidth - innerWidth, inner: s.scrollWidth - s.clientWidth }; });
    check('on a phone (390 px) the card fits: nothing wider than the screen', r.over <= 1 && r.inner <= 1, JSON.stringify(r)); await p.setViewportSize({ width: 1500, height: 1100 }); }
  check('no page error or console error', !errs.length, errs.slice(0, 3).join(' | '));
  check('no request left the machine', !reqs.length, reqs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? '\nv470 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv470 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
