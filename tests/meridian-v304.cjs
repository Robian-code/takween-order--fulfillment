/* v3.0.4 · "still couldn't get the Quellon, only Celtra" (synthetic data only).
 * Run:  node build.mjs && node tests/meridian-v304.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Reproduces the two ways one species of a Meridian file is left out while the other shows — the item master's Source
 * marks it TAKWEEN, or it has no Source and Ledgra carries it — and the third, its invoices falling after Ledgra's last
 * day; then checks that every page names the product and the reason, that "Count it" in the Meridian box counts it on
 * every page and in the email, and that the email and the pages read whole months when no dates are chosen.
 * The Meridian file is the synthetic two-species look-alike (tools/make-meridian.cjs). Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-mt304-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const near = (a, b) => Math.abs(a - b) < 0.05, fk = (v) => Math.round(v).toLocaleString('en-US');
(async () => {
  make(TMP, 6000);
  const NOV = path.join(TMP, 'compiled-data-nov-synthetic.xlsx'), MTS = path.join(TMP, 'meridian-species-synthetic.xlsx'), E = JSON.parse(fs.readFileSync(path.join(TMP, 'meridian-species-synthetic.expect.json'), 'utf8'));
  /* the item master with Source, plus the two Quellon items marked TAKWEEN (as an item master may mark them) */
  const imTxt = fs.readFileSync(path.join(TMP, 'item-master-source-synthetic.csv'), 'utf8'), H = imTxt.split('\r\n')[0].split(','), col = (h) => H.indexOf(h);
  const sb = (code, d, sz, szg) => { const r = H.map(() => ''); r[col('S#')] = 9100; r[col('ITEM CODE')] = code; r[col('Item Descriptions')] = d; r[col('FP Size')] = sz; r[col('Quality')] = 'Grade-A'; r[col('Source')] = 'TAKWEEN'; r[col('Product')] = 'Quellon';
    r[col('Product Type')] = 'Whole Round'; r[col('Prd Mjr')] = 'Fish'; r[col('CP/ Types')] = 'Bulk'; r[col('Frzn/Frsh')] = 'Fresh'; r[col('HO Size')] = sz; r[col('Sub Group Prd 2')] = 'Other Species'; r[col('HO Size Range')] = szg; r[col('Item Code 2')] = code; return r.join(','); };
  const IMN = path.join(TMP, 'item-master-quellonia-takween.csv');
  fs.writeFileSync(IMN, imTxt + '\r\n' + sb('9304990000100', 'Frs-QuellonB-WR-400-600-1x20-SYN-NB', '400/600', '400g-600g') + '\r\n' + sb('9304990000101', 'Frs-QuellonB-WR-600-800-1x20-SYN-NB', '600/800', '600g-800g'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  let p;
  const open = async () => { p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
    await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); };
  await open();
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1300); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(900); };
  const byP = () => p.evaluate(() => { const o = {}; window.__T2.mtRows().forEach((r) => { const k = r.p + ':' + (r.ok ? 'ok' : r.why); o[k] = (o[k] || 0) + 1; }); return o; });
  const tradeRows = () => p.evaluate(() => { const C = window.__T2.mtCombined(); return C.prods.filter((x) => x.tr).map((x) => x.p + '|' + x.src + '|' + Math.round(x.px)); });
  const summary = async () => { await go('summary'); await p.evaluate(() => { const b = document.querySelector('[data-mtv="combined"]'); if (b) b.click(); }); await sleep(1200);
    return p.evaluate(() => { const s = [...document.querySelectorAll('#page section')].find((x) => /^Trade direct sales/.test((x.querySelector('.vt h3') || {}).textContent || '')); if (!s) return null;
      const rows = [...s.querySelectorAll('.mt-cmb tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim())), i = rows.findIndex((r) => /^Trade direct \(Meridian\)/.test(r[0])), j = rows.findIndex((r, k) => k > i && /^Combined management/.test(r[0]));
      return { trade: rows.slice(i + 1, j).map((r) => r[0]), ex: (s.querySelector('.mt-ex') || {}).innerText || '' }; }); };
  const exhibit = async () => { await go('overview'); return p.evaluate(() => (document.querySelector('.exo-trade') || {}).innerText || ''); };
  const email = async () => { await go('overview'); await p.click('#btnEmail'); await p.waitForSelector('#ebPrev'); await sleep(700); await p.click('input[name="ebPre"][value="short"]'); await sleep(700);
    const o = await p.evaluate(() => { const L = window.__ebLast(), t = document.getElementById('ebPrev').innerText; return { mt: L.res.meridian, warn: L.res.warnings.map((w) => w.text), sec: t.slice(t.indexOf('Trade / Imports — Other Species (Meridian Direct)')) }; }); await p.keyboard.press('Escape'); await sleep(300); return o; };
  const prodTable = async () => { await go('data'); return p.evaluate(() => [...document.querySelectorAll('table.mt-prods tbody tr')].map((tr) => ({ p: tr.getAttribute('data-mtp'), c: [...tr.cells].map((c) => c.textContent.trim()), box: !!tr.querySelector('input[data-mtforce]'), on: !!(tr.querySelector('input[data-mtforce]') || {}).checked }))); };
  const tick = async (prod) => { await go('data'); await p.click('input[data-mtforce="' + prod + '"]'); await sleep(1500); };

  console.log('v3.0.4 — one species of the Meridian file left out while the other shows: named, explained, and counted on request');
  await load([NOV, IMN]);
  await go('data'); await p.setInputFiles('#mtFile', [MTS]); await p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1800);

  console.log('\n1. The item master marks Quellon TAKWEEN: only Celtra shows (the reported screen)');
  const b1 = await byP(), t1 = await tradeRows(), s1 = await summary();
  check('reproduced: every Celtra line counts and every Quellon line is set aside as a TAKWEEN own product; the combined view’s Trade direct rows list Celtra alone', b1['Celtra:ok'] === E.nByP.Celtra && b1['Quellon:takween'] === E.nByP['Quellon'] && !b1['Quellon:ok'] && t1.length === 1 && /^Celtra\|/.test(t1[0]) && s1 && s1.trade.join() === 'Celtra', JSON.stringify({ b1, t1, trade: s1 && s1.trade }));
  check('the Overall Summary names Quellon beside the reason and points to “Count as Meridian direct” on the Data page', s1 && /TAKWEEN own product[^)]*: Quellon \d+/.test(s1.ex) && /Count as Meridian direct/.test(s1.ex), (s1 && s1.ex || '').slice(0, 300));
  const x1 = await exhibit();
  check('Overview Exhibit 1 names Quellon and the reason too, and says where to count it', /TAKWEEN own product[^)]*\(Quellon \d+\)/.test(x1) && /can be counted on the Data page/.test(x1), x1.replace(/\s+/g, ' ').slice(-320));
  const pt1 = await prodTable(), sbRow = pt1.find((r) => r.p === 'Quellon'), saRow = pt1.find((r) => r.p === 'Celtra');
  check('the Meridian box lists each product: Quellon with its ' + E.nByP['Quellon'] + ' lines, 0 counted, the reason, its invoice dates and a “Count it” box; Celtra counted, with no box', sbRow && +sbRow.c[1].replace(/,/g, '') === E.nByP['Quellon'] && sbRow.c[3] === '0' && /TAKWEEN own product.*: \d+/.test(sbRow.c[5]) && /Nov/.test(sbRow.c[2]) && sbRow.box && !sbRow.on && saRow && +saRow.c[3] === E.nByP.Celtra && !saRow.box, JSON.stringify({ sbRow, saRow }));
  const e1 = await email();
  check('the email builder warns that Quellon’s lines are not in the Meridian section, with the reason and the way to count them', e1.warn.some((w) => /^Quellon: \d+ Meridian lines are not in the Meridian section .*TAKWEEN own product.*tick “Count it” for Quellon/.test(w)) && !/Quellon:/.test(e1.sec), JSON.stringify(e1.warn).slice(0, 300));

  console.log('\n2. “Count it”: Quellon is counted as Meridian direct sales everywhere');
  await tick('Quellon');
  const st2 = await p.evaluate(() => ({ force: window.__T.S.settings.mtForce, aud: (window.__T.S.audit || []).slice(-3).map((a) => a.d).filter((d) => /Quellon counted as Meridian direct/.test(d)).length }));
  const b2 = await byP(), t2 = await tradeRows(), s2 = await summary(), x2 = await exhibit(), e2 = await email();
  check('ticked on the Data page: saved in the settings and the audit log; every Quellon line counts', JSON.stringify(st2.force) === '["Quellon"]' && st2.aud === 1 && b2['Quellon:ok'] === E.nByP['Quellon'] && b2['Celtra:ok'] === E.nByP.Celtra, JSON.stringify({ st2, b2 }));
  check('the combined view lists Quellon and Celtra under Trade direct, Quellon labelled “Trade/Imports (Meridian direct, set on the Data page)”, at the generator’s KG', s2 && s2.trade.sort().join() === 'Celtra,Quellon' && t2.some((r) => r === 'Quellon|Trade/Imports (Meridian direct, set on the Data page)|' + Math.round(E.byP['Quellon'])), JSON.stringify({ t2, trade: s2 && s2.trade }));
  check('Exhibit 1 shows Quellon; the email has Quellon with its KG and size groups, the total, and no warning about it', /Quellon/.test(x2) && e2.mt.state === 'ok' && e2.sec.indexOf('Quellon: ' + fk(E.byP['Quellon']) + ' KG actual Meridian sales') >= 0 && /Quellon by size group: /.test(e2.sec) && e2.sec.indexOf('Total: ' + fk(E.kg) + ' KG') >= 0 && !e2.warn.some((w) => /^Quellon:/.test(w)), e2.sec.slice(0, 400));
  await go('channel'); const ch2 = await p.evaluate(() => { const t = document.querySelector('table.mt-dim tbody tr.tot'); return t ? t.cells[5].textContent : null; });
  check('the Channel page’s Meridian table counts it too (all ' + fk(E.kg) + ' KG)', ch2 === fk(E.kg), String(ch2));
  /* kept after a reload: the setting is stored with the settings */
  await p.close(); await open(); await sleep(1500);
  const rl = await p.evaluate(() => ({ force: window.__T.S.settings.mtForce, ok: window.__T2.mtRows().filter((r) => r.p === 'Quellon' && r.ok).length, n: (window.__T.S.mt || { rows: [] }).rows.length }));
  check('after closing and opening the dashboard again, Quellon is still counted', JSON.stringify(rl.force) === '["Quellon"]' && rl.ok === E.nByP['Quellon'] && rl.n === E.rows, JSON.stringify(rl));
  const v = await p.evaluate(() => { const S = window.__T.S, keep = { p: S.protected, r: S.role, u: S.user }; S.protected = true; S.role = 'viewer'; S.user = S.user || { u: 'viewer-test' }; S.page = 'data'; window.__T2.renderPage();
    const o = { boxes: document.querySelectorAll('input[data-mtforce]').length, txt: /Counted by choice/.test((document.querySelector('table.mt-prods') || {}).textContent || '') }; S.protected = keep.p; S.role = keep.r; S.user = keep.u; window.__T2.renderPage(); return o; });
  check('a Viewer sees “Counted by choice” and cannot change it', v.boxes === 0 && v.txt, JSON.stringify(v));
  await tick('Quellon');
  const b3 = await byP();
  check('unticked: Quellon follows the item master’s Source again (set aside as TAKWEEN own)', b3['Quellon:takween'] === E.nByP['Quellon'] && JSON.stringify(await p.evaluate(() => window.__T.S.settings.mtForce)) === '[]', JSON.stringify(b3));

  console.log('\n3. No Source in the item master, and Ledgra carries Quellon: the same, as “no Source information”');
  await p.evaluate(() => { const T = window.__T, T2 = window.__T2; window.__imKeep = T.S.im; T.S.im = null; T2.imPrepare(); const R = T.S.rows; R.filter((r) => r.p === 'Lumora' && r.d >= '2026-11-01' && r.k === 'f').filter((r, i) => i % 30 === 0).forEach((r) => R.push(Object.assign({}, r, { p: 'Quellon', ds: 'test-v304' }))); T2.rebuildIndex(); T2.renderPage(true); });
  const b4 = await byP(), pt4 = await prodTable(), sb4 = pt4.find((r) => r.p === 'Quellon');
  check('Celtra counts; Quellon is set aside as “No Source information”, named in the Meridian box with its “Count it” box', b4['Celtra:ok'] === E.nByP.Celtra && b4['Quellon:nosrc'] === E.nByP['Quellon'] && sb4 && /No Source information/.test(sb4.c[5]) && sb4.box, JSON.stringify({ b4, sb4: sb4 && sb4.c[5] }));
  await tick('Quellon');
  const b5 = await byP();
  check('“Count it” counts it here too', b5['Quellon:ok'] === E.nByP['Quellon'], JSON.stringify(b5));
  await p.evaluate(() => { const T = window.__T, T2 = window.__T2; T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-v304'); T.S.im = window.__imKeep; T2.imPrepare(); T2.rebuildIndex(); T2.renderPage(true); });

  console.log('\n4. Ledgra’s file ends before the Meridian invoices: the pages and the email read whole months when no dates are chosen');
  /* Quellon counted (ticked above); Ledgra cut to its first three days of November */
  await p.evaluate(() => { const T = window.__T; window.__rowsKeep = T.S.rows; T.S.rows = T.S.rows.filter((r) => r.d <= '2026-11-03'); window.__T2.rebuildIndex(); window.__T2.applyFilters({ from: '', to: '' }); });
  const w = await p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), L = T2.mtSlice(sl).filter((r) => r.ok); return { span: [sl.from, sl.to], kg: Math.round(L.reduce((a, r) => a + r.kg, 0) * 10) / 10, late: L.filter((r) => r.d > '2026-11-03').length }; });
  check('no dates chosen and Ledgra to 3 November: the Meridian lines of the whole of November count on the pages (' + fk(E.kg) + ' KG, the later days included)', near(w.kg, E.kg) && w.late > 0, JSON.stringify(w));
  const s6 = await summary();
  check('the Overall Summary lists both species and no Meridian line “outside the selected dates”', s6 && s6.trade.sort().join() === 'Celtra,Quellon' && !/outside the selected dates/.test(await p.evaluate(() => document.getElementById('page').innerText)), JSON.stringify(s6 && s6.trade));
  const e6 = await email();
  check('the email (Ledgra as of 3 November) carries the Meridian sales to the end of the month: both species, ' + fk(E.kg) + ' KG, “updated as of” the last Meridian invoice (' + E.lastDay + ')', e6.mt.state === 'ok' && e6.mt.asOf === E.lastDay && e6.sec.indexOf('Total: ' + fk(E.kg) + ' KG') >= 0 && /Quellon: /.test(e6.sec) && /Celtra: /.test(e6.sec), JSON.stringify({ asOf: e6.mt.asOf, sec: e6.sec.slice(0, 300) }));
  const cut = await p.evaluate(() => Math.round(window.__T2.mtRows().filter((r) => r.ok && r.d <= '2026-11-03').reduce((a, r) => a + r.kg, 0)));
  await p.evaluate(() => window.__T2.applyFilters({ from: '2026-11-01', to: '2026-11-03' })); const e7 = await email();
  check('with an end date chosen (3 November) the email keeps to it: ' + fk(cut) + ' KG, the later days left out', e7.mt.state === 'ok' && Math.round(e7.mt.total) === cut && e7.mt.asOf <= '2026-11-03', JSON.stringify({ total: e7.mt.total, asOf: e7.mt.asOf, cut }));
  await p.evaluate(() => { const T = window.__T; T.S.rows = window.__rowsKeep; window.__T2.rebuildIndex(); window.__T2.applyFilters({ from: '', to: '' }); });

  console.log('\n5. The email and the tables agree, product by product, and a product a page does not show is named with the reason');
  /* Quellon is still counted by choice here (ticked in part 3) */
  const agree = async (f) => p.evaluate((f) => { const T2 = window.__T2; T2.applyFilters(Object.assign({ from: '', to: '', p: [], ch: [], dp: [], s: [], g: [], rg: [] }, f));
    const C = T2.mtCombined(), tab = {}; C.prods.filter((x) => x.tr && x.p !== 'Orvex' && x.p !== 'Lumora').forEach((x) => { tab[x.p] = Math.round(x.px * 10) / 10; });
    const M = T2.ebMeridian(T2.ebCtx()), em = {}; (M.species || []).forEach((x) => { em[x.p] = Math.round(x.kg * 10) / 10; });
    const k = (o) => JSON.stringify(Object.keys(o).sort().map((x) => [x, o[x]])); return { same: k(tab) === k(em), tab, em }; }, f);
  const sets = [{}, { from: '2026-11-01', to: '2026-11-05' }, { ch: ['Retail'] }, { s: ['400g-600g'] }, { from: '2026-11-06', to: '2026-11-30' }], res = [];
  for (const f of sets) res.push(Object.assign({ f: JSON.stringify(f) }, await agree(f)));
  check('for the same dates and slicers, the email’s Meridian species and KG are exactly the tables’ Trade direct products (5 settings: none, 1–5 Nov, Retail, size 400g-600g, 6–30 Nov)', res.every((x) => x.same) && res.some((x) => x.tab['Quellon']), JSON.stringify(res.filter((x) => !x.same).concat(res.slice(0, 1))).slice(0, 500));
  await p.evaluate(() => window.__T2.applyFilters({ from: '2026-11-01', to: '2026-11-05' })); const s8 = await summary(), outTxt = await p.evaluate(() => [...document.querySelectorAll('#page .mt-out')].map((e) => e.innerText).join(' | '));
  check('with the dates 1–5 November, the Overall Summary names the counted lines it is not showing — Quellon (and Celtra) with their invoice dates, “outside these dates, 1 Nov – 5 Nov”', /Counted Meridian sales not shown here: .*Quellon — \d+ lines?, [\d,]+ KG, invoiced .*outside these dates/.test(outTxt), outTxt.slice(0, 300));
  await p.evaluate(() => window.__T2.applyFilters({ from: '', to: '', ch: ['Bidhalls'] })); await go('overview'); const exOut = await p.evaluate(() => ((document.querySelector('.exo-trade .mt-out') || {}).innerText || ''));
  check('a channel slicer that leaves a product out: Exhibit 1 names it “(left out by a slicer)”', /Celtra — \d+ lines?, .*left out by a slicer/.test(exOut), exOut.slice(0, 300));
  await p.evaluate(() => window.__T2.applyFilters({ from: '', to: '', ch: [] }));

  check('no page errors and no outside requests', errs.length === 0 && reqs.length === 0, JSON.stringify({ errs: errs.slice(0, 3), reqs: reqs.slice(0, 3) }));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
