/* v4.7.2 · filters on every customer master column, and the open list. Synthetic data only.
 * You asked: "in customer master cleaning add filter on major channels or region or depot I mean all the columns", and
 * "Fix everything" (the open list). Checked here, on real clicks:
 *   1. the filter row in Customer grouping and Customer health: Channel, Region, Depot always there, any other master
 *      column added as a chip, "(blank or Unassigned)", counts with the other filters in force, Clear, one filter for both
 *      tabs, "Apply the sure fixes shown" applies the shown ones only, a filter that matches nothing says so;
 *   2. the customer master review: the code column can be picked (the review is read again; Load keeps it);
 *   3. the email builder: its status shows on the picture cover; the manual copy window has the subject with its own Copy;
 *   4. a picture draws a wide table whole (the Region matrix with "Show FP weight" on), the page itself untouched;
 *   5. a customer name the master changed after you named the customer is asked about ("Take the master's name");
 *   6. a phone: the filter row and Customer health's summary lines; no error, no request.
 * Run:  node build.mjs && node tests/v472.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v472 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v472-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const splitCsv = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
const joinCsv = (a) => a.map((v) => /[",\r\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : v).join(',');
const readCsv = (f) => fs.readFileSync(f, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.length).map(splitCsv), writeCsv = (f, rows) => fs.writeFileSync(f, rows.map(joinCsv).join('\r\n'));
const BAD = /^(|unassigned|un-assigned|not assigned|check|#n\/a|n\/a|na|-|—|\(blank\)|blank|unknown|\(unknown\)|tbd|0|none|null)$/i;

(async () => {
  console.log('v4.7.2 — filters on every customer master column, and the open list');
  make(TMP, 6000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const open = async (vp, fp) => { const ctx = await b.newContext({ viewport: vp || { width: 1500, height: 1100 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto","false");localStorage.setItem("of_fp_show",' + JSON.stringify(String(!!fp)) + ')</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__MCF && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1100); };
    const load = async (f, onReview) => { await go('data'); await p.setInputFiles('#fileIn', f.startsWith('/') ? f : path.join(TMP, f)); for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; if (onReview && await p.$('#modalRoot [data-cmcode]')) { await onReview(); onReview = null; } await p.click('#modalRoot .modal .btn.pri'); await sleep(900); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1600); };
    const tool = async (tab) => { await go('data'); await p.evaluate((tab) => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const x = document.querySelector('#mcCard [data-mctab="' + tab + '"]'); if (x) x.click(); }, tab); await sleep(800); };
    return { ctx, p, go, load, tool }; };
  const A = await open(), p = A.p;
  await A.load('compiled-data-synthetic.xlsx'); await A.load('customer-master-clean-synthetic.csv');
  const cust = () => p.evaluate(() => window.__MC.cust()), cols = () => p.evaluate(() => window.__MC.cols());
  const rows = () => p.evaluate(() => [...document.querySelectorAll('#mcCard tr[data-mccode]')].map((tr) => ({ code: tr.getAttribute('data-mccode'), vals: [...tr.querySelectorAll('input.mcCell:not(.mcl-nm)')].map((i) => i.value.trim()) })));
  const pick = (k, v) => p.evaluate(([k, v]) => { const s = document.querySelector('#mcCard select[data-mcf="' + k + '"]'); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]).then(() => sleep(900));

  console.log('\n1. Filters on every customer master column');
  await A.tool('cust'); await p.selectOption('#mcF', 'all'); await sleep(900);
  const C = await p.evaluate(() => window.__MCF.cols()), G = await cols(), all = await cust();
  const kCh = C.find((c) => c.label === 'Channel').k, kRg = C.find((c) => c.label === 'Region').k, kGrp = C.find((c) => c.label === 'Customer Group').k;
  const jCh = 0, jGrp = G.findIndex((g) => /customer group/i.test(g));
  { const ui = await p.evaluate(() => ({ quick: [...document.querySelectorAll('#mcCard .mcf-q span')].map((s) => s.textContent), more: [...document.querySelectorAll('#mcfCol option')].map((o) => o.textContent).filter((t) => t !== 'Column…') }));
    check('the filter row: Channel, Region and Depot always there; “+ Filter another column” lists every other master column (Channel Major, Customer Group, City …)', JSON.stringify(ui.quick) === '["Channel","Region","Depot"]' && ui.more.length >= 10 && ['Channel Major', 'Customer Group', 'City1', 'RSM'].every((x) => ui.more.includes(x)), ui.quick.join(', ') + ' + ' + ui.more.length + ': ' + ui.more.slice(0, 6).join(', ')); }
  const retail = all.filter((x) => (x.vals[jCh] || '').trim() === 'Retail');
  await pick(kCh, 'Retail');
  { const r = await rows(), opt = await p.evaluate((k) => [...document.querySelector('#mcCard select[data-mcf="' + k + '"]').options].find((o) => o.value === 'Retail').textContent, kCh);
    check('Channel = Retail: every customer shown is Retail, all ' + retail.length + ' of them (the list says “Retail (' + retail.length + ')”)', r.length === Math.min(40, retail.length) && r.every((x) => x.vals[jCh] === 'Retail') && opt === 'Retail (' + retail.length + ')', r.length + ' rows · ' + opt);
    const rg = await p.evaluate((k) => [...document.querySelector('#mcCard select[data-mcf="' + k + '"]').options].filter((o) => o.value).reduce((s, o) => s + +(o.textContent.match(/\((\d+)\)$/) || [0, 0])[1], 0), kRg);
    check('the Region list counts the customers with the Channel filter in force (they add up to ' + retail.length + ')', rg === retail.length, String(rg)); }
  const grpVal = (() => { const c = {}; retail.forEach((x) => { const g = (x.vals[jGrp] || '').trim(); if (g && !BAD.test(g)) c[g] = (c[g] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a])[0]; })();
  { await p.evaluate(() => { const d = document.querySelector('#mcCard .mcf-more'); if (d) d.open = true; }); await p.selectOption('#mcfCol', kGrp); await sleep(200); await p.selectOption('#mcfVal', grpVal); await sleep(200); await p.click('#mcfAdd'); await sleep(900);
    const r = await rows(), want = retail.filter((x) => (x.vals[jGrp] || '').trim() === grpVal).length, chip = await p.evaluate(() => (document.querySelector('#mcCard .mcf-chip') || {}).innerText || '');
    check('+ Filter another column (Customer Group = ' + grpVal + '): a chip with its ×, and the customers shown have both', r.length === Math.min(40, want) && r.every((x) => x.vals[jCh] === 'Retail' && x.vals[jGrp] === grpVal) && /Customer Group: ?\n?.*/.test(chip) && chip.includes(grpVal), r.length + ' of ' + want + ' · ' + chip.replace(/\s+/g, ' '));
    const n1 = await p.evaluate(() => (document.querySelector('#mcCard .mcf-n') || {}).textContent || ''); check('the row says how many are shown', new RegExp('^' + want + ' of ' + all.length + ' customers shown$').test(n1), n1);
    await p.click('#mcCard .mcf-chip button'); await sleep(900); const r2 = await rows();
    check('× takes the chip off: back to Channel = Retail', r2.length === Math.min(40, retail.length) && !(await p.$('#mcCard .mcf-chip')), String(r2.length)); }
  { const bad = all.filter((x) => BAD.test((x.vals[jCh] || '').trim()));
    await pick(kCh, '__bad__'); const r = await rows();
    check('“(blank or Unassigned)”: the ' + bad.length + ' customers whose Channel is blank, “Unassigned” or “CHECK”', bad.length > 0 && r.length === Math.min(40, bad.length) && r.every((x) => BAD.test(x.vals[jCh])), r.map((x) => x.vals[jCh]).slice(0, 4).join(', '));
    await p.click('#mcfClear'); await sleep(900); const r3 = await rows();
    check('Clear filters: every customer again', r3.length === Math.min(40, all.length) && !(await p.$('#mcfClear')), String(r3.length)); }
  { await p.evaluate(() => window.__MCF.set({ 'a:0': 'NO SUCH VALUE' })); await sleep(700); const t = await p.evaluate(() => document.getElementById('mcCard').innerText);
    check('a filter that matches nothing says so (not “no customer has a grouping issue”)', /No customer matches the filters — \d+ without them\. Clear filters to see them\./.test(t), (t.match(/No customer[^\n]*/) || [''])[0]); await p.evaluate(() => window.__MCF.set({})); await sleep(500); }
  // Customer health, the same filter
  await pick(kCh, 'Retail'); await A.tool('health');
  { const D = await p.evaluate(() => window.__CMH.data()), byCode = {}; all.forEach((x) => { byCode[x.code] = x; });
    const shown = await p.evaluate(() => [...document.querySelectorAll('#cmhTab tr[data-cmhk]')].map((t) => t.getAttribute('data-cmhk'))), sel = await p.evaluate((k) => (document.querySelector('#mcCard select[data-mcf="' + k + '"]') || {}).value, kCh);
    const want = D.issues.filter((o) => (o.codes && o.codes.length ? o.codes : [o.code]).some((c) => byCode[c] && byCode[c].vals[jCh] === 'Retail')).map((o) => o.key);
    check('Customer health: the same filter is in force (one filter for both tabs); the findings shown are those of Retail customers (' + want.length + ' of ' + D.issues.length + ')', sel === 'Retail' && shown.length === Math.min(25, want.length) && shown.every((k) => want.includes(k)), sel + ' · ' + shown.length + ' shown');
    const sureShown = D.issues.filter((o) => want.includes(o.key) && o.sure && o.fix).length, btn = await p.evaluate(() => (document.getElementById('cmhAll') || {}).textContent || '');
    const other = D.issues.find((o) => !want.includes(o.key) && o.sure && o.fix);
    check('“Apply the sure fixes shown” counts the shown ones only (' + sureShown + ')', sureShown ? new RegExp('Apply the ' + sureShown + ' sure fix').test(btn) : !btn, btn);
    if (sureShown) { await p.click('#cmhAll'); await p.waitForSelector('#modalRoot .modal'); await p.click('#modalRoot .modal .btn.pri'); await sleep(3200);
      const D2 = await p.evaluate(() => window.__CMH.data());
      check('and applies only those: a sure finding of a customer not shown is still open', !!other && D2.issues.some((o) => o.key === other.key) && !D2.issues.some((o) => want.includes(o.key) && o.sure && o.fix && D.issues.find((x) => x.key === o.key)), other ? other.key : 'no other sure finding'); }
    await p.click('#mcfClear'); await sleep(800);
    const city = C.find((c) => c.label === 'City1'); await p.evaluate(() => { const d = document.querySelector('#mcCard .mcf-more'); if (d) d.open = true; }); await p.selectOption('#mcfCol', city.k); await sleep(200);
    const cv = await p.evaluate(() => [...document.querySelectorAll('#mcfVal option')].map((o) => o.value).filter((v) => v && v !== '__bad__')[0]); await p.selectOption('#mcfVal', cv); await sleep(200); await p.click('#mcfAdd'); await sleep(900);
    const keys = await p.evaluate(() => [...document.querySelectorAll('#cmhTab tr[data-cmhk]')].map((t) => t.getAttribute('data-cmhk')));
    const okCity = await p.evaluate(([keys, cv]) => { const D = window.__CMH.data(), by = {}; D.issues.forEach((o) => { by[o.key] = o; }); return keys.every((k) => { const o = by[k]; return (o.codes && o.codes.length ? o.codes : [o.code]).some((c) => window.__MM && window.__MM.eff(c, 'City1') === cv); }); }, [keys, cv]);
    check('a column that is not a grouping column (City1 = ' + cv + '): only the findings of customers in that city', keys.length > 0 && okCity, keys.length + ' findings');
    await p.click('#mcfClear'); await sleep(600); }

  console.log('\n2. The customer master review: the code column can be picked');
  { let seen = {};
    await A.load('customer-master-clean-synthetic.csv', async () => { seen.def = await p.evaluate(() => { const s = document.querySelector('#modalRoot [data-cmcode]'); return s.options[s.selectedIndex].textContent + ' ' + ((document.querySelector('#modalRoot .filecard .meta .vnote') || {}).textContent || ''); });
      await p.selectOption('#modalRoot [data-cmcode]', { label: 'LN Customer' }); await sleep(1200);
      seen.after = await p.evaluate(() => { const s = document.querySelector('#modalRoot [data-cmcode]'), h = document.querySelector('#modalRoot .modal h3'); return { sel: s && s.options[s.selectedIndex].textContent, title: h && h.textContent, also: (document.querySelector('#modalRoot .filecard .meta .vnote') || {}).textContent || '' }; }); });
    const cm = await p.evaluate(() => ({ codeCols: window.__T.S.cm.codeCols, n: window.__T.S.cm.items.length }));
    const found = await p.evaluate(() => window.__MC.cust().filter((x) => x.inCm).length);
    check('the code column found is chosen at first (Meridian Code, with LN Customer also matched)', /^Meridian Code \(also LN Customer\)$/.test(seen.def), seen.def);
    check('picking LN Customer reads the file again with it as the lookup key, in the same review (Meridian Code still matched)', seen.after && seen.after.sel === 'LN Customer' && /Customer master/.test(seen.after.title) && /also Meridian Code/.test(seen.after.also), JSON.stringify(seen.after));
    check('Load keeps it: LN Customer first, Meridian Code still matched, every customer of the data still found (' + found + ')', JSON.stringify(cm.codeCols) === '["LN Customer","Meridian Code"]' && cm.n > 30 && found > 20, JSON.stringify(cm));
    await A.load('customer-master-clean-synthetic.csv'); const cm2 = await p.evaluate(() => window.__T.S.cm.codeCols); check('loaded again without picking: the columns found, as before', JSON.stringify(cm2) === '["Meridian Code","LN Customer"]', JSON.stringify(cm2)); }

  console.log('\n3. The email builder');
  { await A.go('overview'); await p.evaluate(() => { window.__covers = []; new MutationObserver(() => { const c = document.querySelector('.ebcover .ebcover-s'); if (c && c.textContent && window.__covers[window.__covers.length - 1] !== c.textContent) window.__covers.push(c.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    await p.click('#btnEmail'); await p.waitForSelector('#modalRoot .ebmodal', { timeout: 30000 }); await sleep(1200);
    await A.ctx.grantPermissions(['clipboard-write']);
    await p.evaluate(() => [...document.querySelectorAll('#modalRoot .ebmodal .mfoot .btn')].find((b) => b.textContent.trim() === 'Copy for email').click());
    await p.waitForFunction(() => /Copied|did not allow|Couldn/.test((document.getElementById('ebStat') || {}).textContent || ''), null, { timeout: 120000 }).catch(() => null); await sleep(300);
    const cv = await p.evaluate(() => window.__covers.slice()), st = await p.evaluate(() => document.getElementById('ebStat').textContent);
    check('Copy for email: the builder’s status shows under the picture cover’s progress (“Building the email … it goes on the clipboard when ready”; it was hidden behind it)', cv.some((t) => /Building the email \(\d+ views?\)… it goes on the clipboard when ready/.test(t)), JSON.stringify(cv.slice(0, 2)) + ' · ' + st);
    await p.evaluate(() => { window.__covers = []; const L = document.getElementById('ebCopyLayer'); if (L && L._close) L._close(); });
    const [dw] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), p.evaluate(() => [...document.querySelectorAll('#modalRoot .ebmodal .mfoot .btn')].find((b) => b.textContent.trim() === 'Download Word').click())]); await sleep(600);
    const cv2 = await p.evaluate(() => window.__covers.slice()), st2 = await p.evaluate(() => document.getElementById('ebStat').textContent);
    check('Download Word says what it is doing too (“… the Word file downloads when ready”), then “Word draft downloaded”', !!dw && cv2.some((t) => /the Word file downloads when ready/.test(t)) && /^Word draft downloaded/.test(st2), JSON.stringify(cv2.slice(0, 1)) + ' · ' + st2);
    await A.ctx.clearPermissions(); await p.keyboard.press('Escape'); await sleep(500); }
  { await A.ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await p.evaluate(() => window.__EBCLIP.manual('<p>Hello <b>team</b></p>', 'Subject: Order Fulfillment — September MTD\n\nHello team', null)); await sleep(400);
    const lay = await p.evaluate(() => ({ subj: (document.querySelector('#ebCopyLayer .ebcopy-subj') || {}).innerText || '', btn: !!document.getElementById('ebCopySubj'), sel: String(window.getSelection()) }));
    await p.click('#ebCopySubj'); await sleep(600);
    const after = await p.evaluate(async () => ({ msg: document.getElementById('ebCopyMsg').textContent, clip: await navigator.clipboard.readText().catch((e) => 'ERR ' + e.message), sel: String(window.getSelection()) }));
    check('the manual copy window shows the subject with its own “Copy subject” (the browser’s copy command copies only the email)', /Subject: Order Fulfillment — September MTD/.test(lay.subj) && lay.btn && /Hello team/.test(lay.sel), lay.subj.replace(/\s+/g, ' '));
    check('“Copy subject” copies the subject, then the email is selected again', after.clip === 'Order Fulfillment — September MTD' && /Subject copied/.test(after.msg) && /Hello team/.test(after.sel), JSON.stringify(after));
    await p.keyboard.press('Escape'); await sleep(300); await A.ctx.clearPermissions(); }

  console.log('\n4. A picture draws a wide table whole');
  { const B = await open({ width: 1440, height: 1000 }, true); await B.load('compiled-data-synthetic.xlsx'); await B.go('channel'); await sleep(800);
    const r = await B.p.evaluate(async () => { const ws = [...document.querySelectorAll('#page .tblwrap')].filter((w) => w.scrollWidth > w.clientWidth + 2), over = ws.map((w) => w.scrollWidth - w.clientWidth);
      await html2canvas(document.getElementById('capture') || document.getElementById('page'), { scale: 0.6, logging: false }); const log = window.__H2C.fitLog();
      return { over, log, still: ws.map((w) => ({ sw: w.scrollWidth - w.clientWidth, u: w.style.getPropertyValue('--u') })) }; });
    check('“Show FP weight” on, Channel & Region: the table(s) wider than their box (' + r.over.join(', ') + ' px) are drawn whole in the picture', r.over.length > 0 && r.log.length >= r.over.length && r.log.every((f) => f.left <= 2), JSON.stringify(r.log));
    check('on the page they still scroll as before (nothing changed on screen)', r.still.every((x, i) => x.sw === r.over[i] && !x.u), JSON.stringify(r.still));
    await B.ctx.close(); }

  console.log('\n5. A customer name the master changed after you named the customer');
  { await A.tool('cust'); await p.selectOption('#mcF', 'all'); await sleep(800);
    const cand = (await cust()).filter((x) => x.inCm && !x.fixed), code = cand[0] && cand[0].code, /* every customer listed is in the data */ base = readCsv(path.join(TMP, 'customer-master-clean-synthetic.csv')), H = base[0], iC = H.indexOf('LN Customer'), iN = H.indexOf('Customer Name');
    const oldName = (base.find((r) => r[iC] === code) || [])[iN]; await p.fill('#mcQ', code); await sleep(1000);
    await p.fill('#mcCard tr[data-mccode="' + code + '"] input.mcl-nm', 'Cleaned Name Trading'); await sleep(200); await p.click('#mcSave'); await sleep(2800);
    const st = await p.evaluate((c) => window.__MM.state().cust[c] || null, code);
    check('a name set in Customer grouping keeps the name it replaced', st && st.name === 'Cleaned Name Trading' && st.nf === oldName, JSON.stringify(st));
    base.forEach((r, i) => { if (i && r[iC] === code) r[iN] = 'Third Name Est'; }); writeCsv(path.join(TMP, 'cm-name.csv'), base);
    await A.load('cm-name.csv'); await A.tool('health');
    const D = await p.evaluate(() => window.__CMH.data()), m = D.issues.find((o) => o.lane === 'memo' && o.code === code && /Name/.test(o.prob));
    check('the next master names the customer differently: “Name: the master changed it after your cleaning”, tagged New', !!m && await p.evaluate((k) => window.__MM.isNew(k), m.key) === true && /Take the master’s name “Third Name Est”/.test(m.fix), m ? m.prob + ' | ' + m.fix : 'none');
    check('until you choose, every page reads your name', await p.evaluate((c) => window.__T2.custName(c), code) === 'Cleaned Name Trading');
    await p.evaluate(() => { const b = document.querySelector('#cmhTab [data-cmhl="memo"]'); if (b) b.click(); }); await sleep(600);
    await p.click('#cmhTab [data-cmha="' + m.key + '"]'); await sleep(2800);
    check('“Take the master’s name”: the master’s name is read, and the question goes', await p.evaluate((c) => window.__T2.custName(c), code) === 'Third Name Est' && !(await p.evaluate(() => window.__CMH.data())).issues.some((o) => o.lane === 'memo' && /Name/.test(o.prob)), await p.evaluate((c) => window.__T2.custName(c), code)); }

  console.log('\n6. A phone, errors and requests');
  { await p.setViewportSize({ width: 390, height: 844 }); await sleep(900); await A.tool('health');
    const r = await p.evaluate(() => { const pr = document.querySelector('.cmh-proj'), cs = getComputedStyle(pr), bar = document.querySelector('#mcCard .mcf'); return { lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), over: document.documentElement.scrollWidth - innerWidth, bar: bar ? bar.scrollWidth - bar.clientWidth : -1 }; });
    check('on a phone (390 px): Customer health’s summary lines are spaced (they ran into each other) and the filter row fits', r.lh >= 1.4 && r.over <= 1 && r.bar <= 1, JSON.stringify(r)); await p.setViewportSize({ width: 1500, height: 1100 }); }
  check('no page error or console error', !errs.length, errs.slice(0, 3).join(' | '));
  check('no request left the machine', !reqs.length, reqs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? '\nv472 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv472 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
