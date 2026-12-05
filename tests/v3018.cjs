/* v3.0.18 · master cleaning tool, Customer grouping: "Replace (from) → With (to)" for every customer that has a value, the
 * ticked-customers way kept, and the "Changes made here — from → to" table with Undo. Synthetic data only.
 * Run:  node build.mjs && node tests/v3018.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v3018 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v3018-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

(async () => {
  console.log('v3.0.18 — from → to in the master cleaning tool');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (f) => { await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  for (const f of ['compiled-data-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv']) await load(f);
  const tool = async (filter) => { await go('data'); await p.evaluate(() => { const t = document.querySelector('.dt-tabs [data-dt="masters"]'); if (t) t.click(); const c = document.querySelector('[data-mctab="cust"]'); if (c) c.click(); }); await sleep(700);
    if (filter) { await p.selectOption('#mcF', filter); await sleep(700); } };
  const bar = () => p.evaluate(() => ({ labels: [...document.querySelectorAll('.mcl-bulkset label')].map((l) => l.textContent), cols: [...document.querySelectorAll('#mcBCol option')].map((o) => o.textContent),
    from: [...document.querySelectorAll('#mcBFrom option')].map((o) => ({ value: o.value, text: o.textContent })), btn: (document.getElementById('mcBApply') || {}).textContent, prev: (document.getElementById('mcBPrev') || {}).textContent || '' }));
  const toastText = () => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const parse = (t) => { const m = /^(?:“(.*)”|\(blank\)) · ([\d,]+) customers?$/.exec(t); return m ? { v: m[1] === undefined ? '' : m[1], n: +m[2].replace(/,/g, '') } : null; };
  const linesOf = (codes) => p.evaluate((codes) => { const set = new Set(codes), out = {}; window.__T.S.rows.forEach((r) => { if ((r.k === 'f' || r.k === 'a') && set.has(String(r.bp))) { out[r.ch] = (out[r.ch] || 0) + 1; } }); return out; }, codes);

  console.log('\n1. The bar reads In · Replace (from) · With (to)');
  await tool();
  const b0 = await bar();
  check('labels In, Replace (from), With (to); the first “from” is the ticked customers, so the old way is the default', b0.labels.join('|') === 'In|Replace (from)|With (to)' && b0.from[0].value === 't' && /ticked customers/.test(b0.from[0].text) && b0.btn === 'Set for ticked', b0.labels.join(' · ') + ' · ' + b0.from[0].text);
  const chJ = b0.cols.indexOf('Channel');
  await p.selectOption('#mcBCol', String(chJ)); await sleep(200);
  const b1 = await bar(), opts = b1.from.slice(1).map((o) => Object.assign({ value: o.value }, parse(o.text)));
  const C0 = await p.evaluate(() => window.__MC.cust());
  const cnt = {}; C0.forEach((x) => { const v = String(x.vals[0] == null ? '' : x.vals[0]).trim(); cnt[v] = (cnt[v] || 0) + 1; });
  const chIdx = C0.length ? 0 : -1; /* Channel is the first grouping column */
  check('Channel picked: “from” lists its current values with how many customers have each, matching the customer list exactly', chJ === 0 && chIdx === 0 && opts.length > 1 && opts.every((o) => o && cnt[o.v] === o.n) && opts.reduce((s, o) => s + o.n, 0) === C0.length, opts.slice(0, 4).map((o) => (o.v || '(blank)') + ' ' + o.n).join(', '));
  const badFirst = opts.findIndex((o) => !/^(|unassigned|check|#n\/a)$/i.test(o.v));
  check('blank and “Unassigned”-type values come first (the ones to fix)', opts.slice(0, badFirst < 0 ? opts.length : badFirst).every((o) => /^(|unassigned|un-assigned|not assigned|check|#n\/a|n\/a|na|unknown|tbd|none|null|0|-)$/i.test(o.v)) && opts.slice(badFirst).every((o) => !/^(|unassigned|check|#n\/a)$/i.test(o.v)), opts.slice(0, 3).map((o) => o.v || '(blank)').join(', '));

  console.log('\n2. Replace one value with another for every customer that has it');
  const pick = opts.find((o) => o.v && o.n >= 2 && o.n <= 60) || opts.find((o) => o.v && o.n >= 2);
  const codes = C0.filter((x) => String(x.vals[0]).trim() === pick.v).map((x) => x.code);
  const chans = await p.evaluate(() => { const c = {}; window.__T.S.rows.forEach((r) => { if (r.k === 'a' && r.ch && r.ch.charAt(0) !== '(') c[r.ch] = (c[r.ch] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a]); });
  const before = await linesOf(codes);
  const TO = chans.find((c) => c !== pick.v && !(c in before)) || chans.find((c) => c !== pick.v);
  await p.selectOption('#mcBFrom', pick.value); await p.fill('#mcBVal', TO); await sleep(200);
  const b2 = await bar();
  check('the preview says how many customers have it and what they will read; the button names the count', b2.btn === 'Replace for ' + pick.n && b2.prev.includes(pick.n + ' customers have Channel “' + pick.v + '”') && b2.prev.includes('each will read “' + TO + '”'), b2.prev.slice(0, 120));
  const nLines = Object.values(before).reduce((s, x) => s + x, 0);
  await p.click('#mcBApply'); await sleep(2500);
  const C1 = await p.evaluate(() => window.__MC.cust()), st1 = await p.evaluate(() => window.__MC.state());
  const others0 = C0.filter((x) => !codes.includes(x.code)).map((x) => x.code + '=' + x.vals.join('|')).join(';'), others1 = C1.filter((x) => !codes.includes(x.code)).map((x) => x.code + '=' + x.vals.join('|')).join(';');
  check(`every customer that had “${pick.v}” now reads “${TO}” (${codes.length}), and no other customer changed`, codes.length === pick.n && codes.every((c) => C1.find((x) => x.code === c).vals[0] === TO) && others0 === others1, codes.length + ' customers');
  check('kept as fixes on top of the master, one per customer, under the Channel column', codes.every((c) => st1.cust[c] && Object.values(st1.cust[c].v).includes(TO)), Object.keys(st1.cust).length + ' customers fixed');
  const after = await linesOf(codes);
  check('their Daily FC and Dispatch lines move to the new channel in the data', nLines > 0 && after[TO] === nLines, nLines + ' lines → ' + JSON.stringify(after));
  check('saved and noted (“Customer grouping replaced — saved.”)', /Customer grouping replaced/.test(await toastText()), await toastText());

  console.log('\n3. “Changes made here — from → to”');
  await tool();
  const log1 = await p.evaluate(() => ({ h: (document.getElementById('mcLogH') || {}).textContent || '', rows: [...document.querySelectorAll('#mcLog tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)), api: window.__MC.log() }));
  const mine = log1.rows.filter((r) => codes.includes(r[0]));
  check('a table lists each change as Customer · Column · From → To, with an Undo button', /^Changes made here — from → to \(\d+\)$/.test(log1.h) && mine.length === codes.length && mine.every((r) => r[2] === 'Channel' && r[3] === pick.v && r[4] === '→' && r[5] === TO && r[8] === 'Undo'), log1.h + ' · ' + (mine[0] || []).slice(0, 6).join(' | '));
  check('the count in the heading is the number of changes', +(/\((\d+)\)/.exec(log1.h) || [])[1] === log1.api.length && log1.api.length === log1.rows.length, log1.api.length);

  console.log('\n4. Region: a value that reads as International Sales says so');
  const rgJ = b0.cols.indexOf('Region'); await p.selectOption('#mcBCol', String(rgJ)); await sleep(200);
  const b3 = await bar(), rOpts = b3.from.slice(1).map((o) => Object.assign({ value: o.value }, parse(o.text)));
  const rPick = rOpts.find((o) => o.v && o.n >= 1 && !/export|international|overseas/i.test(o.v));
  const C2 = await p.evaluate(() => window.__MC.cust());
  const rCodes = C2.filter((x) => String(x.vals[rgJ]).trim() === rPick.v).map((x) => x.code);
  await p.selectOption('#mcBFrom', rPick.value); await p.fill('#mcBVal', 'Export GCC'); await p.click('#mcBApply'); await sleep(2500); await tool();
  const rg = await p.evaluate((codes) => { const set = new Set(codes), r = {}; window.__T.S.rows.forEach((x) => { if ((x.k === 'f' || x.k === 'a') && set.has(String(x.bp))) r[x.rg] = (r[x.rg] || 0) + 1; });
    return { lines: r, log: [...document.querySelectorAll('#mcLog tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)).filter((t) => t[2] === 'Region') }; }, rCodes);
  check('Region “' + rPick.v + '” → “Export GCC”: its lines read International Sales, and the table says “(reads as International Sales)”', Object.keys(rg.lines).join() === 'International Sales' && rg.log.length === rCodes.length && rg.log.every((t) => t[5] === 'Export GCC (reads as International Sales)'), JSON.stringify(rg.lines) + ' · ' + rCodes.length + ' customers');

  console.log('\n5. The ticked way still works, and the guards');
  await tool('all');
  const two = await p.evaluate((skip) => [...document.querySelectorAll('tr[data-mccode]')].map((t) => t.getAttribute('data-mccode')).filter((c) => !skip.includes(c)).slice(0, 2), codes.concat(rCodes));
  const cols = await p.evaluate(() => window.__MC.cols()), gJ = cols.findIndex((l) => /customer group/i.test(l));
  for (const c of two) await p.check('tr[data-mccode="' + c + '"] .mcTick');
  await p.selectOption('#mcBCol', String(gJ)); await p.fill('#mcBVal', 'Key Accounts'); await sleep(200);
  const b4 = await bar();
  check('with “the ticked customers”, the preview counts the ticks and says Save is needed', b4.btn === 'Set for ticked' && b4.prev.startsWith('2 ticked customers:') && /Save the grouping changes/.test(b4.prev), b4.prev.slice(0, 90));
  await p.click('#mcBApply'); await sleep(200);
  const v0 = await p.evaluate(() => window.__MC.cust());
  /* a pending edit blocks a Replace (it would be lost) */
  const anyVal = (await bar()).from[1].value; await p.selectOption('#mcBFrom', anyVal); await p.fill('#mcBVal', 'Zzz Test'); await p.click('#mcBApply'); await sleep(400);
  const v1 = await p.evaluate(() => window.__MC.cust()), tg = await toastText();
  check('Replace is refused while cells are changed but not saved, and nothing changes', /Save or clear the changed cells first/.test(tg) && JSON.stringify(v0) === JSON.stringify(v1), tg);
  await p.selectOption('#mcBFrom', 't'); await p.click('#mcSave'); await sleep(2500);
  const C3 = await p.evaluate(() => window.__MC.cust()), lg3 = await p.evaluate(() => window.__MC.log());
  check('Save keeps the ticked change, and both appear in the table as from → to', two.every((c) => C3.find((x) => x.code === c).vals[gJ] === 'Key Accounts') && two.every((c) => lg3.some((x) => x.code === c && /customer group/i.test(x.col) && x.to === 'Key Accounts')), two.join(', '));
  await tool();
  const anyV2 = (await bar()).from[1].value; await p.selectOption('#mcBFrom', anyV2); await p.fill('#mcBVal', ''); await p.click('#mcBApply'); await sleep(400);
  check('an empty “to” is refused', /Type the value to replace it with/.test(await toastText()), await toastText());

  console.log('\n6. Undo, then reopen');
  const u = codes[0]; await tool();
  await p.click('#mcLog [data-mcundo="' + u + '"][data-mcl]'); await sleep(2500);
  const C4 = await p.evaluate(() => window.__MC.cust()), lg4 = await p.evaluate(() => window.__MC.log()), back = await linesOf([u]);
  check('Undo brings back the From value for that customer only; its lines return to “' + pick.v + '”', C4.find((x) => x.code === u).vals[0] === pick.v && codes.slice(1).every((c) => C4.find((x) => x.code === c).vals[0] === TO) && !lg4.some((x) => x.code === u && x.col === 'Channel') && !(TO in back), JSON.stringify(back));
  await p.reload(); await p.waitForFunction(() => window.__T && window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(2000); await tool();
  const lg5 = await p.evaluate(() => window.__MC.log());
  check('after reopening, the same changes are listed from → to', JSON.stringify(lg5.map((x) => [x.code, x.col, x.from, x.to]).sort()) === JSON.stringify(lg4.map((x) => [x.code, x.col, x.from, x.to]).sort()) && lg5.length === lg4.length, lg5.length + ' changes');

  check('no console errors, nothing sent anywhere', errs.length === 0 && reqs.length === 0, errs.slice(0, 3).join(' | ') + reqs.slice(0, 2).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed');
  if (!fails) console.log('v3018 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
