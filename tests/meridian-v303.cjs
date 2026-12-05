/* v3.0.3 · Meridian direct sales of two species (Celtra and Quellon in "Product-2", column AE) reflect everywhere, with
 * their size group, on the Channel, Depot and Size pages and in the email (synthetic data only).
 * Run:  node build.mjs && node tests/meridian-v303.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The Meridian file has the layout of the user's second sample (tools/make-meridian.cjs, makeMeridianSpecies) with invented
 * values; the expected figures come from its generator, worked out apart from the dashboard. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-mt303-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const r1 = (v) => Math.round(v * 10) / 10, near = (a, b) => Math.abs(a - b) < 0.05, fk = (v) => Math.round(v).toLocaleString('en-US');
(async () => {
  make(TMP, 6000);
  global.self = global; const XLSX = require('../vendor/xlsx.full.0.18.5.min.js'), MM = require('../tools/make-meridian.cjs');
  MM.makeMeridianSpecies(TMP, XLSX, fs, path, { productHeader: ' Product-2 ', name: 'meridian-species-spaced-synthetic' }); /* stray and non-breaking spaces around the header */
  const NOV = path.join(TMP, 'compiled-data-nov-synthetic.xlsx'), IMS = path.join(TMP, 'item-master-source-synthetic.csv'), MTS = path.join(TMP, 'meridian-species-synthetic.xlsx'),
    E = JSON.parse(fs.readFileSync(path.join(TMP, 'meridian-species-synthetic.expect.json'), 'utf8'));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), errs = [], reqs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(900); };
  const mapOf = () => p.evaluate(() => { const o = {}; document.querySelectorAll('#modalRoot [data-mtk]').forEach((s) => { o[s.getAttribute('data-mtk')] = s.value === '' ? '' : s.options[s.selectedIndex].text.trim(); }); return o; });
  const mtOpen = async (f) => { await go('data'); await p.setInputFiles('#mtFile', [f]); await p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await sleep(300); };
  const mtPreview = async () => { await p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(800); return p.evaluate(() => (document.querySelector('#mtPrev') || {}).innerText || ''); };
  const mtImport = async () => { await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1800); };
  const kpi = () => p.evaluate(() => { const T = window.__T, m = T.agg(T.S.rows), by = {}; ['Retail', 'Dining FS', 'Bidhalls'].forEach((c) => { const x = T.agg(T.S.rows.filter((r) => r.ch === c)); by[c] = [x.f, x.a, x.cdp, x.fulfil, x.cov]; }); return JSON.stringify([m.f, m.a, m.cdp, m.fulfil, m.attain, m.cov, by]); });
  const table = (dim) => p.evaluate((d) => { const t = document.querySelector('table.mt-dim[data-mt-dim="' + d + '"]'); return t ? [...t.querySelectorAll('tbody tr')].map((tr) => ({ sub: tr.classList.contains('mt-sub'), tot: tr.classList.contains('tot'), c: [...tr.cells].map((c) => c.textContent.trim()) })) : null; }, dim);
  const num = (s) => +String(s).replace(/,/g, '').replace(/[^\d.\-−]/g, '').replace('−', '-') || 0;

  console.log('v3.0.3 — Meridian direct sales of two species, with the size group, everywhere');
  await load([NOV, IMS]);
  const k0 = await kpi();

  console.log('\n1. The file’s columns are matched by themselves — “Product-2” (column AE) or “Product”, with or without stray spaces');
  await mtOpen(path.join(TMP, 'meridian-species-product-synthetic.xlsx')); const mP = await mapOf(); await p.keyboard.press('Escape'); await sleep(300);
  await mtOpen(path.join(TMP, 'meridian-species-spaced-synthetic.xlsx')); const mS = await mapOf(); await p.keyboard.press('Escape'); await sleep(300);
  await mtOpen(MTS); const m2 = await mapOf();
  check('“Product-2” in column AE is the Product field; size group = HO Size Range, product group = Sub Group Prd 2, depot = Channel Minor-2, channel region = Channel Region-2, territory = Terrotory; no unit column', m2.product === 'Product-2' && m2.sizegrp === 'HO Size Range' && m2.grp === 'Sub Group Prd 2' && m2.depot === 'Channel Minor-2' && m2.chreg === 'Channel Region-2' && m2.region === 'Terrotory' && m2.unit === '' && m2.qty === 'Weight' && m2.channel === 'Channel Major-2', JSON.stringify(m2));
  check('the same file with the header “Product”, or “ Product-2 ” with a non-breaking space, is matched the same way', mP.product === 'Product' && /Product-2/.test(mS.product) && mP.sizegrp === 'HO Size Range' && mS.depot === 'Channel Minor-2', JSON.stringify({ plain: mP.product, spaced: mS.product }));
  const pv = await mtPreview(); await mtImport();
  check('the preview passes all ' + E.rows + ' lines (' + fk(E.kg) + ' KG net) and says that Meridian direct sales of a product Ledgra also carries are counted', pv.indexOf(E.rows + ' rows pass the checks, ' + fk(E.kg) + ' KG net') >= 0 && /Meridian direct sales of a product Ledgra also carries are counted/.test(pv), pv.replace(/\s+/g, ' ').slice(0, 260));
  const st = await p.evaluate(() => { const R = window.__T2.mtRows(), by = {}; R.forEach((r) => { by[r.p] = Math.round(((by[r.p] || 0) + (r.ok ? r.kg : 0)) * 10) / 10; }); return { n: R.length, ok: R.filter((r) => r.ok).length, cr: R.filter((r) => r.ok && r.kg < 0).length, by, x3: R.every((r) => r.x3 === 1), months: [...new Set(R.map((r) => r.ym))] }; });
  check('imported: ' + E.rows + ' rows, every one eligible, both species at the generator’s KG (Celtra ' + E.byP.Celtra + ', Quellon ' + E.byP['Quellon'] + '), the ' + E.credits + ' credits netted, November', st.n === E.rows && st.ok === E.rows && st.cr === E.credits && near(st.by.Celtra, E.byP.Celtra) && near(st.by['Quellon'], E.byP['Quellon']) && st.x3 && st.months.join() === '2026-11', JSON.stringify(st));
  check('the Ledgra KPIs and the channel figures are exactly the same with the Meridian rows loaded', (await kpi()) === k0);

  console.log('\n2. Ledgra also carries Celtra and Quellon that month (Daily FC and Dispatch): the Meridian direct sales still count');
  await p.evaluate(() => { const T = window.__T, R = T.S.rows; R.filter((r) => r.p === 'Lumora' && r.d >= '2026-11-01' && (r.k === 'f' || r.k === 'a')).filter((r, i) => i % 25 === 0).forEach((r, i) => R.push(Object.assign({}, r, { p: i % 2 ? 'Celtra' : 'Quellon', ds: 'test-v303' }))); window.__T2.rebuildIndex(); });
  const ov = await p.evaluate(() => { const R = window.__T2.mtRows(); return { ok: R.filter((r) => r.ok).length, why: [...new Set(R.map((r) => r.why).filter(Boolean))], mode: window.__T2.mtOvMode(), inWb: window.__T.S.rows.filter((r) => r.ds === 'test-v303').length }; });
  check('the default rule: none of the ' + E.rows + ' rows is set aside although Ledgra carries both species in November (Meridian direct sales never pass through Ledgra’s Dispatch)', ov.mode === 'sale' && ov.ok === E.rows && ov.why.length === 0 && ov.inWb > 10, JSON.stringify(ov));
  await go('overview'); const ex1 = await p.evaluate(() => { const e = document.querySelector('.exo-trade'); return e ? e.innerText : ''; });
  check('Overview Exhibit 1 lists Celtra and Quellon under Trade direct (Meridian)', /Celtra/.test(ex1) && /Quellon/.test(ex1) && ex1.indexOf(fk(E.kg)) >= 0, ex1.replace(/\s+/g, ' ').slice(0, 200));
  await go('summary'); const sm = await p.evaluate(() => { const s = [...document.querySelectorAll('#page section')].find((x) => /^Trade direct sales/.test((x.querySelector('.vt h3') || {}).textContent || '')); return s ? [...s.querySelectorAll('.mt-tbl tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent.trim()).slice(0, 4).join(' | ')) : []; });
  check('the Overall Summary’s Trade direct sales: Nov 2026 Celtra ' + fk(E.byP.Celtra) + ' KG and Quellon ' + fk(E.byP['Quellon']) + ' KG (its credits netted)', sm.some((r) => r.startsWith('Nov 2026 | Celtra | ') && r.split(' | ')[3].startsWith(fk(E.byP.Celtra))) && sm.some((r) => r.startsWith('Nov 2026 | Quellon | ') && r.split(' | ')[3].startsWith(fk(E.byP['Quellon']) + ' incl. ' + fk(E.creditKg) + ' credits')), JSON.stringify(sm));
  /* the email, as a person opens it */
  await go('overview'); await p.click('#btnEmail'); await p.waitForSelector('#ebPrev'); await sleep(700); await p.click('input[name="ebPre"][value="short"]'); await sleep(700);
  const em = await p.evaluate(() => { const L = window.__ebLast(); return { mt: L.res.meridian, text: document.getElementById('ebPrev').innerText }; }); await p.keyboard.press('Escape'); await sleep(300);
  const sec = em.text.slice(em.text.indexOf('Trade / Imports — Other Species (Meridian Direct)'));
  const szLine = (pr) => Object.keys(E.byPSz).filter((k) => k.startsWith(pr + '|')).map((k) => [k.split('|')[1], E.byPSz[k]]).sort((a, b) => a[0].localeCompare(b[0])).map((x) => x[0] + ' ' + fk(x[1]) + ' KG').join(' · ');
  const salSz = szLine('Celtra'), sbSz = szLine('Quellon'); /* the email lists them in the dashboard's size order: compared as a set */
  const szSet = (t, pr) => { const m = new RegExp('^' + pr + ' by size group: (.+)$', 'm').exec(t); return m ? m[1].split(' · ').sort((a, b) => a.localeCompare(b)).join(' · ') : null; };
  check('the email’s Meridian section carries both species with their KG and as-of date ' + E.lastDay + ', and each species’ size groups', em.mt.state === 'ok' && em.mt.asOf === E.lastDay && sec.indexOf('Quellon: ' + fk(E.byP['Quellon']) + ' KG actual Meridian sales') >= 0 && sec.indexOf('Celtra: ' + fk(E.byP.Celtra) + ' KG actual Meridian sales') >= 0 && szSet(sec, 'Quellon') === sbSz && szSet(sec, 'Celtra') === salSz && sec.indexOf('Total: ' + fk(E.kg) + ' KG') >= 0, JSON.stringify({ sec: sec.slice(0, 560), salSz, sbSz }));

  console.log('\n3. The very same sale in Ledgra’s Dispatch is held back once; the v2.0 rule stays available as a choice');
  const dupe = await p.evaluate(() => { const T = window.__T, S = T.S, m = window.__T2.mtRows().find((r) => r.p === 'Quellon' && r.kg > 0), t = S.rows.find((r) => r.k === 'a' && r.d === m.d);
    const L = Object.assign({}, t, { p: 'Quellon', sku: 'v303-sea-bream', desc: 'Synthetic Quellon line', bp: m.bp, a: m.kg, v: m.kg, f: 0, cdp: 0, m: 0, ds: 'test-v303d' }); delete L._f; S.rows.push(L); /* v3.0.8: its own item code — the item master now wins over a copied orvex code */ window.__T2.rebuildIndex(); const R = window.__T2.mtRows(); return { h: m.h, held: R.filter((r) => !r.ok).map((r) => r.h + ':' + r.why), ok: R.filter((r) => r.ok).length }; });
  await go('summary'); const dupTxt = await p.evaluate(() => (document.querySelector('.mt-ex') || {}).innerText || '');
  check('one Ledgra dispatch line with the same product, day, customer code and KG holds back exactly that Meridian line, with its reason', dupe.held.length === 1 && dupe.held[0] === dupe.h + ':dupsale' && dupe.ok === E.rows - 1 && /The same sale is in Ledgra’s Dispatch/.test(dupTxt), JSON.stringify({ dupe, dupTxt: dupTxt.slice(0, 200) }));
  const rec = await p.evaluate(() => { const sh = window.__T2.mtSheets(), o = sh.find((s) => s[0] === 'Overlap with workbook')[1], rows = sh.find((s) => s[0] === 'Rows')[1]; return { o: o.slice(1).map((r) => r[1] + ' ' + r[2] + ' ' + /same sale/.test(r[4])), head: rows[0].slice(-4), dep: rows.slice(1).map((r) => r[20]).filter(Boolean).length }; });
  check('the reconciliation workbook lists it under “Overlap with workbook” with its rule, and every row carries its depot, size group, product group and channel region', rec.o.length === 1 && rec.o[0] === 'Quellon 1 true' && rec.head.join() === 'Depot,Size group,Product group,Channel region' && rec.dep === E.rows, JSON.stringify(rec));
  await p.evaluate(() => { const T = window.__T; T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-v303d'); window.__T2.rebuildIndex(); });
  await go('data'); const ovSel = await p.evaluate(() => { const s = document.getElementById('mtOv'); return s ? { v: s.value, n: s.options.length } : null; });
  await p.selectOption('#mtOv', 'month'); await sleep(1500);
  const mo = await p.evaluate(() => { const R = window.__T2.mtRows(), S = window.__T.S; return { mode: S.settings.mtOverlap, why: [...new Set(R.map((r) => r.why))], aud: (S.audit || []).slice(-3).map((a) => a.a + ': ' + a.d).filter((x) => /Meridian rows/.test(x)).length }; });
  await go('channel'); const chMonth = await table('ch');
  check('on the Data page, choosing the v2.0 rule sets every row of those product-months aside (counted once, in Ledgra), is saved in the settings and audited; the Channel page then has no Meridian sales', ovSel && ovSel.v === 'sale' && ovSel.n === 2 && mo.mode === 'month' && mo.why.join() === 'overlap' && chMonth === null && (await p.evaluate(() => /No eligible Meridian direct sales/.test((document.querySelector('#page .mt-empty') || {}).textContent || ''))), JSON.stringify({ ovSel, mo }));
  await go('data'); await p.selectOption('#mtOv', 'sale'); await sleep(1500);
  check('choosing the default again counts them again', await p.evaluate(() => window.__T2.mtRows().every((r) => r.ok) && window.__T.S.settings.mtOverlap === 'sale'));
  await p.evaluate(() => { const T = window.__T; T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-v303'); window.__T2.rebuildIndex(); });

  console.log('\n4. The Channel, Depot and Size pages: Meridian direct sales with Ledgra and the combined figures, by size group');
  const chk = async (pg, dim, exp, label) => { await go(pg); const T = await table(dim), X = await p.evaluate((d) => { const x = window.__T2.mtByDim(window.__T.slice(), d); return { g: x.groups.map((g) => ({ k: g.k, nq: g.nq, px: g.px, cb: g.cb, sub: g.sub })), tot: x.tot }; }, dim);
    const grp = T ? T.filter((r) => !r.sub && !r.tot) : [], tot = T ? T.find((r) => r.tot) : null, mt = {}; grp.forEach((r) => { if (num(r.c[5])) mt[r.c[0]] = num(r.c[5]); });
    const want = {}; Object.keys(exp).forEach((k) => { want[k] = Math.round(exp[k]); });
    const subOk = X.g.every((g) => !g.sub.length || near(g.sub.reduce((a, s) => a + s.kg, 0), g.px)), combOk = X.g.every((g) => near(g.cb.f, g.nq.f + g.px) && near(g.cb.a, g.nq.a + g.px));
    check(label, T && JSON.stringify(Object.keys(want).sort().map((k) => [k, want[k]])) === JSON.stringify(Object.keys(mt).sort().map((k) => [k, mt[k]])) && tot && num(tot.c[5]) === Math.round(E.kg) && subOk && combOk, JSON.stringify({ mt, want, tot: tot && tot.c.slice(0, 6) }));
    return { T, X }; };
  const chW = {}; Object.keys(E.byCh).forEach((k) => { chW[k === 'Venue Dining FS' ? 'Dining FS' : k] = E.byCh[k]; });
  const C = await chk('channel', 'ch', chW, 'Channel page: one row per channel with its Meridian sales KG (Retail, Dining FS, Bidhalls), Ledgra’s figures beside them and the combined ones (Ledgra + proxy), the size groups under each channel, ' + fk(E.kg) + ' KG in all');
  const inn = await p.evaluate(() => { const T = window.__T, x = T.agg(T.slice().rows.filter((r) => r.ch === 'Retail')); return [Math.round(x.f), Math.round(x.a)]; });
  const ret = C.T.find((r) => r.c[0] === 'Retail');
  check('the Retail row’s Ledgra Daily FC and Dispatch are the Ledgra figures for Retail, and its combined Daily FC adds the Meridian KG', ret && num(ret.c[1]) === inn[0] && num(ret.c[2]) === inn[1] && num(ret.c[6]) === inn[0] + Math.round(chW.Retail), JSON.stringify({ ret: ret && ret.c, inn }));
  const subs = C.T.slice(C.T.findIndex((r) => r.c[0] === 'Retail') + 1).filter((r, i, a) => i < a.findIndex((x) => !x.sub)).map((r) => r.c[0] + '=' + r.c[5]);
  check('under Retail: its Meridian KG by product and size group (Quellon · 400g-600g / 600g-800g, Celtra · 2-3 / 4-5 / 5-6 kg)', subs.some((s) => /^Quellon · \d+g-\d+g=/.test(s)) && subs.some((s) => /^Celtra · \d-\d kg=/.test(s)), JSON.stringify(subs));
  const dmap = await p.evaluate(() => window.__T.S.depotMap || {}), dpW = {}; Object.keys(E.byDp).forEach((k) => { const g = dmap[k.toLowerCase()] || k; dpW[g] = (dpW[g] || 0) + E.byDp[k]; });
  await chk('depot', 'dp', dpW, 'Depot page: the Meridian depots (Channel Minor-2) read through the workbook’s depot map as Ledgra’s are (' + Object.keys(dpW).join(', ') + '), each with Ledgra and combined figures, ' + fk(E.kg) + ' KG in all');
  const psW = {}; Object.keys(E.byPSz).forEach((k) => { psW[k.replace('|', ' · ')] = E.byPSz[k]; });
  const Z = await chk('size', 'ps', psW, 'Size page: one row per product and size group with Meridian sales (' + Object.keys(psW).join(', ') + '), ' + fk(E.kg) + ' KG in all');
  check('the Size table lists only the products with Meridian sales', Z.T.filter((r) => !r.tot).every((r) => /^(Celtra|Quellon) · /.test(r.c[0])), JSON.stringify(Z.T.map((r) => r.c[0])));
  const xl = await p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), g = (n) => wb.Sheets[n] ? XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 }) : null, c = g('Meridian by channel'), d = g('Meridian by depot'), s = g('Meridian by size group');
    const last = (a) => a ? a[a.length - 1] : null; return { c: !!c, d: !!d, s: !!s, tc: last(c) && last(c)[6], td: last(d) && last(d)[6], ts: last(s) && last(s)[6], head: c && c[1].slice(0, 7).join('|') }; });
  check('the full Excel report has the three tables as sheets (Meridian by channel, by depot, by size group), each totalling ' + fk(E.kg) + ' KG', xl.c && xl.d && xl.s && xl.tc === Math.round(E.kg) && xl.td === Math.round(E.kg) && xl.ts === Math.round(E.kg), JSON.stringify(xl));

  console.log('\n5. The depot, size and product-group slicers apply to the Meridian rows; a SKU slicer still cannot');
  const sumOf = (o, f) => r1(Object.keys(o).filter(f).reduce((a, k) => a + o[k], 0));
  const sl = (f) => p.evaluate((f) => { const T2 = window.__T2; T2.applyFilters(Object.assign({ dp: [], s: [], g: [], sku: [], rg: [] }, f)); const L = T2.mtSlice(window.__T.slice()), c = T2.ebCtx(), M = T2.ebMeridian(c);
    return { kg: Math.round(L.filter((r) => r.ok).reduce((a, r) => a + r.kg, 0) * 10) / 10, ps: [...new Set(L.map((r) => r.p))].sort().join(','), em: M.state, emKg: M.total == null ? null : Math.round(M.total * 10) / 10, pre: M.preV3 || 0 }; }, f);
  const wdp = Object.keys(dpW).sort((a, b) => dpW[b] - dpW[a])[0], sW = await sl({ dp: [wdp] }), sS = await sl({ s: ['400g-600g'] }), sG = await sl({ g: ['Celtra'] }), sR = await sl({ rg: ['KSA Sales'] }), sK = await sl({ sku: [await p.evaluate(() => window.__T.S.rows.find((r) => r.sku && r.sku !== '(none)').sku)] });
  await p.evaluate(() => window.__T2.applyFilters({ dp: [], s: [], g: [], sku: [], rg: [] }));
  check('depot slicer ' + wdp + ': ' + r1(dpW[wdp]) + ' KG, in the pages and the email alike', near(sW.kg, dpW[wdp]) && sW.em === 'ok' && near(sW.emKg, dpW[wdp]), JSON.stringify(sW));
  check('size slicer 400g-600g: Quellon only, ' + fk(E.byPSz['Quellon|400g-600g']) + ' KG; product-group slicer Celtra: Celtra only; region KSA Sales: all ' + fk(E.kg) + ' KG', sS.ps === 'Quellon' && near(sS.kg, E.byPSz['Quellon|400g-600g']) && sS.em === 'ok' && near(sS.emKg, E.byPSz['Quellon|400g-600g']) && sG.ps === 'Celtra' && near(sG.kg, E.byP.Celtra) && near(sR.kg, E.kg), JSON.stringify({ sS, sG, sR }));
  check('a SKU slicer: the email’s Meridian section says “not available” (the Meridian item codes are not Ledgra’s)', sK.em === 'na', JSON.stringify(sK));
  const tx = await p.evaluate(() => { const T2 = window.__T2, r = T2.mtRows()[0]; return { dp: T2.trxSrcAvail('mt', 'dp').ok, s: T2.trxSrcAvail('mt', 's').ok, g: T2.trxSrcAvail('mt', 'g').ok, sku: T2.trxSrcAvail('mt', 'sku').ok, key: T2.trMtKey(r, 's') === T2.mtDim(r, 's') }; });
  check('the Trend Explorer shows the Meridian measure by depot, size group and product group (not by SKU)', tx.dp && tx.s && tx.g && !tx.sku && tx.key, JSON.stringify(tx));

  console.log('\n6. Rows imported before v3.0.3 get the new fields by loading the same file again — nothing is added twice');
  await p.evaluate(() => { const S = window.__T.S; S.mt.rows.forEach((r) => { delete r.x3; delete r.dr; delete r.sg; delete r.g; delete r.crg; }); S.mt.v++; });
  await go('depot'); const oldT = await table('dp'); await go('data'); const oldNote = await p.evaluate(() => /Some rows were imported before v3\.0\.3/.test(document.getElementById('page').innerText));
  const oldSl = await sl({ dp: [wdp] }), oldEm = oldSl.em; await p.evaluate(() => window.__T2.applyFilters({ dp: [] }));
  check('before: the Depot table puts them under “(not in the Meridian file)”, the Data page says to load the file again, and under a depot slicer the email does as the dashboard (v3.0.10): no Meridian figures, every older line counted for the builder\'s warning — not “not available”', oldT && oldT.some((r) => r.c[0] === '(not in the Meridian file)' && num(r.c[5]) === Math.round(E.kg)) && oldNote && oldEm === 'none' && oldSl.kg === 0 && oldSl.pre === E.rows, JSON.stringify({ old: oldT && oldT.map((r) => r.c[0]), oldNote, oldEm, dashKg: oldSl.kg, pre: oldSl.pre }));
  await mtOpen(MTS); const pv2 = await mtPreview(); await mtImport();
  const after = await p.evaluate(() => { const S = window.__T.S; return { n: S.mt.rows.length, x3: S.mt.rows.every((r) => r.x3 === 1), files: S.mt.files.length, upd: S.mt.files[S.mt.files.length - 1].upd, dup: S.mt.files[S.mt.files.length - 1].dup }; });
  await go('depot'); const newT = await table('dp');
  check('loading the same file again: the preview says all ' + E.rows + ' rows get their depot and size group; still ' + E.rows + ' rows, all with the new fields; the Depot table has no “(not in the Meridian file)” row', pv2.indexOf(E.rows + ' of them, imported before v3.0.3, get their depot, size group') >= 0 && after.n === E.rows && after.x3 && after.files === 2 && after.upd === E.rows && after.dup === E.rows && newT && !newT.some((r) => r.c[0] === '(not in the Meridian file)'), JSON.stringify({ after, pv2: pv2.replace(/\s+/g, ' ').slice(0, 300) }));
  await mtOpen(MTS); const pv3 = await mtPreview(); await p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(900); const refused = await p.evaluate(() => /Not imported\. Nothing to import/.test((document.querySelector('#mtPrev') || {}).innerText || '')); await p.keyboard.press('Escape'); await sleep(300);
  check('once every row has the fields, the same file is refused again as nothing to import', refused && !/get their depot/.test(pv3) && (await p.evaluate(() => window.__T.S.mt.rows.length)) === E.rows, pv3.replace(/\s+/g, ' ').slice(0, 200));

  console.log('\n7. Saved with the data, and a limited user’s file carries only the rows their limits allow');
  const sv = await p.evaluate(() => { const T2 = window.__T2, a = T2.dataPayload(), c = T2.mtClean(JSON.parse(JSON.stringify(a.mt))), R0 = window.__T.S.mt.rows; return { same: c.rows.length === R0.length && c.rows.every((r, i) => r.dr === R0[i].dr && r.sg === R0[i].sg && r.g === R0[i].g && r.crg === R0[i].crg && r.x3 === 1) }; });
  check('the saved rows keep their depot, size group, product group and channel region', sv.same);
  const lim = await p.evaluate((w) => { const T2 = window.__T2, a = T2.scopedPayload({ dp: [w] }), b = T2.scopedPayload({ s: ['400g-600g'] }), c = T2.scopedPayload({ dp: ['No Such Depot'] }), kg = (x) => x.mt ? Math.round(x.mt.rows.reduce((s, r) => s + r.kg, 0) * 10) / 10 : 0;
    return { a: kg(a), b: b.mt ? [...new Set(b.mt.rows.map((r) => r.p))].join() : '', bn: b.mt ? b.mt.rows.length : 0, c: c.mt ? c.mt.rows.length : 0 }; }, wdp);
  check('a user limited to depot ' + wdp + ' carries its ' + r1(dpW[wdp]) + ' KG; one limited to size 400g-600g carries its ' + E.nPSz['Quellon|400g-600g'] + ' Quellon lines; another depot carries none', near(lim.a, dpW[wdp]) && lim.b === 'Quellon' && lim.bn === E.nPSz['Quellon|400g-600g'] && lim.c === 0, JSON.stringify(lim));

  check('no page errors and no outside requests', errs.length === 0 && reqs.length === 0, JSON.stringify({ errs: errs.slice(0, 3), reqs: reqs.slice(0, 3) }));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
