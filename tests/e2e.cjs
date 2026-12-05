/* Headless end-to-end test (Playwright + Chromium), synthetic data only.
 * Run:  node build.mjs && node tests/e2e.cjs [path/to/original.html]
 * The optional original HTML is used to prove existing measures are unchanged. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
const { make } = require('../tools/make-test-data.cjs');

const ROOT = path.resolve(__dirname, '..');
const APP = path.join(ROOT, 'dist/Order_Fulfillment_Dashboard.html');
const ORIGINAL = process.argv[2] || process.env.ORIGINAL_HTML || '';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-e2e-'));
let fails = 0, n = 0;
function check(name, ok, detail) { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, url, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }, opts || {}));
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', (e) => p.errors.push('pageerror: ' + e.message));
  p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()); });
  p.requests = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) p.requests.push(r.url()); });
  await p.addInitScript(() => { window.__TEST__ = true; try { if (localStorage.getItem('of_bk_auto') == null) localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} }); // backup files only when a check asks for one
  await p.goto(url);
  await p.waitForFunction(() => (window.__T && document.getElementById('loading').classList.contains('hidden')) || document.querySelector('#loginRoot .login'), null, { timeout: 60000 });
  return { ctx, p };
}
// v2.10: on a phone (760 px and below) the page buttons are in the Pages drawer, as for a person: open it first
async function tabGo(p, pg) { await p.waitForFunction(() => { const T = window.__T2; if (!T || !T.navState) return true; const st = T.navState(), ph = matchMedia('(max-width: 760px)').matches; return !st.on || (ph ? !st.open || st.drawer : st.open); }, null, { timeout: 5000 }).catch(() => {}); // the sidebar has caught up with the window size
  const b = p.locator('#tabs [data-page="' + pg + '"]'); if (!(await b.isVisible()) && await p.locator('#navLaunch').isVisible()) { await p.click('#navLaunch'); await p.waitForTimeout(300); } await b.click(); }
async function loadFiles(p, files) {
  await p.click('#tabs [data-page="data"]');
  await p.setInputFiles('#fileIn', files);
  for (let i = 0; i < files.length + 2; i++) {
    const m = await p.waitForSelector('#modalRoot .modal', { timeout: 60000 }).catch(() => null);
    if (!m) break;
    await p.click('#modalRoot .modal .btn.pri');
    await sleep(400);
    if (!(await p.$('#modalRoot .modal'))) break;
  }
  await sleep(800);
}
async function signIn(p, u, pw) {
  await p.fill('#lgU', u); await p.fill('#lgP', pw); await p.click('#lgBtn');
  await p.waitForFunction(() => (window.__T && window.__T.S.ready) || /Wrong|paused|couldn|Too many/.test((document.getElementById('lgMsg') || {}).textContent || '') || /couldn|changed outside/.test(document.body.innerText), null, { timeout: 30000 });
}
// the app's IndexedDB record as stored (v2.11 journal checks): never creates the database, always settles
const idbRaw = (p, key) => p.evaluate((k) => new Promise(async (res) => { let done = false; const fin = (v) => { if (!done) { done = true; res(v); } }; setTimeout(() => fin({ err: 'timeout' }), 5000);
  try { const ss = window.__T2.nqd().J.session(), name = ss && ss.db ? ss.db.name : 'of_dashboard_v1'; // a file with an id keeps its own database (85_filesave.js)
    const dbs = indexedDB.databases ? await indexedDB.databases() : [{ name }]; if (!dbs.some((d) => d.name === name)) return fin({ err: 'no database ' + name, dbs: dbs.map((d) => d.name) });
    const rq = indexedDB.open(name); rq.onerror = () => fin({ err: 'open' }); rq.onsuccess = () => { const db = rq.result; try { if (!db.objectStoreNames.contains('kv')) { db.close(); return fin({ err: 'no kv store' }); }
      const t = db.transaction('kv', 'readonly').objectStore('kv').get(k); t.onsuccess = () => { fin({ rec: t.result === undefined ? null : JSON.parse(JSON.stringify(t.result)), name }); db.close(); }; t.onerror = () => fin({ err: 'get' }); } catch (e) { fin({ err: e.message }); } }; } catch (e) { fin({ err: e.message }); } }), key);
const totals = (p) => p.evaluate(() => { const T = window.__T, m = T.agg(T.S.rows); return { n: T.S.rows.length, a: m.a, f: m.f, cdp: m.cdp, m: m.m, attain: m.attain, fulfil: m.fulfil, fcacc: m.fcacc, short: m.short, over: m.over }; });
// v1.32 percent display, re-implemented here so the app is checked against an independent copy: a rate change shows both rates and the relative change
const tRel = (n, w) => { if (n == null || w == null) return '—'; if (Math.abs(w) < 1e-12) return n === w ? '0.00%' : 'new'; const r = (n - w) / Math.abs(w) * 100, q = Math.round(Math.abs(r) * 100 + 1e-6) / 100; return q === 0 ? '0.00%' : (r > 0 ? '+' : '−') + q.toFixed(2) + '%'; };
const tRate = (n, w) => { if (n == null) return '—'; if (w == null) return (n * 100).toFixed(1) + '%'; const r = tRel(n, w); return (w * 100).toFixed(1) + '% → ' + (n * 100).toFixed(1) + '%' + (r === 'new' ? '' : ' (' + r + ')'); };
const groups = (p) => p.evaluate(() => { const T = window.__T; return T.groupBy(T.S.rows, ['p', 's', 'ch']).map((g) => [g.p, g.s, g.ch, Math.round(g.m.a), Math.round(g.m.f), g.m.fulfil == null ? null : +g.m.fulfil.toFixed(9), g.m.fcacc == null ? null : +g.m.fcacc.toFixed(9)].join('|')).sort(); });

(async () => {
  console.log('Synthetic data → ' + TMP);
  const td = make(TMP, 15000);
  const CSV = path.join(TMP, 'compiled-data-synthetic.csv'), XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IM = path.join(TMP, 'item-master-synthetic.csv');
  const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
  const url = 'file://' + APP;

  console.log('\n1. Existing measures unchanged');
  const A = await open(browser, url);
  await loadFiles(A.p, [XL]);
  const tNew = await totals(A.p), gNew = await groups(A.p);
  check('XLSX loads', tNew.n > 20000, tNew.n + ' rows');
  // parity (v1.32): the KPI snapshot of v1.31.0 on this same seeded data (tests/kpi_baseline_v1.31.0.json) must come back unchanged
  const KB = JSON.parse(fs.readFileSync(path.join(__dirname, 'kpi_baseline_v1.31.0.json'), 'utf8').split('Floor balance clearance').join('Floor Balance / Off-Forecast Order')), /* v1.34.1 renamed that root cause; its numbers are unchanged */ kbNow = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, r6 = (v) => v == null ? null : +(+v).toFixed(6), k = (m) => ({ m: Math.round(m.m), cdp: Math.round(m.cdp), f: Math.round(m.f), a: Math.round(m.a), attain: r6(m.attain), fulfil: r6(m.fulfil), fcacc: r6(m.fcacc), cov: r6(m.cov), udp: r6(m.udp), bias: r6(m.bias), short: Math.round(m.short), over: Math.round(m.over) });
    const out = { rows: S.rows.length, all: k(T.agg(S.rows)) }; out.byProduct = {}; T2.prodsIn().forEach((p) => { out.byProduct[p] = k(T.agg(S.rows.filter((r) => r.p === p))); });
    out.byCategory = {}; [...new Set(S.rows.map((r) => r.c))].sort().forEach((c) => { out.byCategory[c] = k(T.agg(S.rows.filter((r) => r.c === c))); });
    out.byChannel = {}; [...new Set(S.rows.map((r) => r.ch))].sort().forEach((c) => { out.byChannel[c] = k(T.agg(S.rows.filter((r) => r.ch === c))); });
    T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); const sl = T.slice(), D = T2.fdCalc(sl), X = T2.fdShown(D);
    out.delta = { range: sl.from + '..' + sl.to, fulfil: r6(D.fulfil), delta: r6(D.delta), devPct: r6(D.devPct), std: D.std, shown: { sh: X.sh, ov: X.ov, tot: X.tot }, kg: { sh: Math.round(X.shKg), ov: Math.round(X.ovKg), tot: Math.round(X.tKg) }, roots: {}, leaves: {}, rc: D.rc.map((x) => [x.side, x.fam, x.k, Math.round(x.kg), x.n]) };
    T2.FD_ROOTS.forEach((r) => { const c = X.cell[r[0]]; out.delta.roots[r[1]] = { sh: c.sh, ov: c.ov, tot: c.pts, kg: Math.round(c.kg) }; });
    T2.FD_SH.concat(T2.FD_OV).forEach((kk) => { out.delta.leaves[kk] = { pct: X.P[kk], kg: Math.round(X.G[kk] || 0) }; });
    const R = T2.rcSlice(sl); out.otif = { f: Math.round(R.f), otif: r6(R.otif) };
    const Z = T2.scData(sl); out.scorecardMTD = Z ? Z.lines.map((l) => [l.m, l.p, l.c, l.mtd == null ? null : Math.round(l.mtd * 100)]) : null;
    T2.applyFilters({ from: '', to: '' }); return out; });
  const kbDiff = []; (function cmp(a, b, pth) { if (a && typeof a === 'object') { Object.keys(Object.assign({}, a, b)).forEach((kk) => cmp(a[kk], b ? b[kk] : undefined, pth + '.' + kk)); return; } if (JSON.stringify(a) !== JSON.stringify(b)) kbDiff.push(pth + ': ' + JSON.stringify(a) + ' → ' + JSON.stringify(b)); })(KB, kbNow, 'kpi');
  check('parity: every v1.31.0 number comes back unchanged — totals, products, categories, channels, the September delta (shown %, KG, root causes, leaves, each reason code with its KG and orders), on time in full and the scorecard lines', kbDiff.length === 0 && kbNow.rows === KB.rows, kbDiff.slice(0, 5).join(' | '));
  // the Council (the v2.0.0 brief's test 1): its output on the 360° page equals the snapshot taken from v1.35.0 (tests/council_baseline_v1.35.0.json), in both angles and on two date ranges
  const CNB = JSON.parse(fs.readFileSync(path.join(__dirname, 'council_baseline_v1.35.0.json'), 'utf8')), cnRead = async (from, to, angle) => { await A.p.evaluate(([f, t, a]) => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.setItem('of_pv', JSON.stringify(a)); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: f, to: t }); }, [from, to, angle]);
    await A.p.click('#tabs [data-page="overview"]'); await sleep(500); await A.p.click('#tabs [data-page="rca"]'); await sleep(3000);
    return A.p.evaluate(() => { const s = [...document.querySelectorAll('#page section')].find((x) => /^The council/.test((x.querySelector('.vt h3') || {}).textContent || '')); return s ? s.innerText.replace(/^EXHIBIT \d+\n/, '') : null; }); };
  const cnNow = {}; for (const kk of Object.keys(CNB.cases)) { const [f, t, a] = kk.split('_'); cnNow[kk] = await cnRead(f, t, a); }
  await A.p.evaluate(() => { localStorage.removeItem('of_pv'); localStorage.removeItem('of_rc_view'); window.__T2.applyFilters({ from: '', to: '' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(600);
  const cnDiff = Object.keys(CNB.cases).filter((kk) => cnNow[kk] !== CNB.cases[kk]);
  check('the Council is unchanged: its output on the 360° page equals the v1.35.0 snapshot, in both angles and on two date ranges (v1.36 adds the Committee beside it)', cnDiff.length === 0, cnDiff.length ? cnDiff.join(', ') + ': ' + JSON.stringify((cnNow[cnDiff[0]] || '').slice(0, 160)) : Object.keys(CNB.cases).length + ' cases identical to build ' + CNB.build);
  if (ORIGINAL && fs.existsSync(ORIGINAL)) {
    const O = await open(browser, 'file://' + path.resolve(ORIGINAL));
    await loadFiles(O.p, [XL]);
    const tOld = await totals(O.p), gOld = await groups(O.p);
    check('totals identical to the original dashboard', JSON.stringify(tOld) === JSON.stringify(tNew), 'fulfil ' + (tNew.fulfil * 100).toFixed(3) + '% / acc ' + (tNew.fcacc * 100).toFixed(3) + '%');
    check('product × size × channel measures identical', JSON.stringify(gOld) === JSON.stringify(gNew), gNew.length + ' groups');
    await O.ctx.close();
  } else console.log('  (no original HTML given — skipped the comparison)');

  check('default theme is Light (corporate)', await A.p.evaluate(() => document.documentElement.getAttribute('data-theme') === 'light' && document.getElementById('optTheme').value === 'light'));

  console.log('\n2. Item master lookup');
  await loadFiles(A.p, [IM]);
  const im = await A.p.evaluate(() => ({ im: !!window.__T.S.im, attrs: window.__T2.imUsed().map((a) => a.label), slicers: [...document.querySelectorAll('.sl.imsl label')].map((l) => l.textContent) }));
  check('item master stored with attributes', im.im && im.attrs.includes('Quality') && im.attrs.includes('Product Type'), im.attrs.join(', '));
  check('attribute slicers added to the top bar', im.slicers.length >= 2, im.slicers.join(', '));
  const tIm = await totals(A.p);
  check('loading the item master changes no measure', JSON.stringify(tIm) === JSON.stringify(tNew));
  const dataTxt = await A.p.textContent('#page');
  check('Data page reports matches by code, description and unmatched', /Matched by item code/.test(dataTxt) && /Matched by description/.test(dataTxt) && /Not in item master/.test(dataTxt));
  const qKey = await A.p.evaluate(() => window.__T2.imUsed().filter((a) => a.label === 'Quality')[0].key);
  await A.p.click(`.dd[data-dim="${qKey}"] .ddbtn`);
  await A.p.check('.ddpop input[value="Grade-A"]');
  await A.p.keyboard.press('Escape'); await sleep(300);
  const fA = await A.p.evaluate((k) => { const T = window.__T; return T.slice().rows.every((r) => r[k] === 'Grade-A') && T.slice().rows.length > 0; }, qKey);
  check('Quality slicer filters every row', fA);
  await A.p.click('#chips [data-x="all"]').catch(() => {});
  await A.p.click('#tabs [data-page="attrs"]'); await sleep(400);
  const at = await A.p.textContent('#page');
  check('Item attributes page: matrix, charts, cross-tab', /Quality matrix/.test(at) && /Fulfillment by quality/.test(at) && /FC accuracy by quality/.test(at) && /× channel/.test(at));
  await A.p.selectOption('#atSel', { label: 'Product Type' }); await sleep(300);
  check('switch attribute', /Product Type matrix/.test(await A.p.textContent('#page')));
  await A.p.click('#page tr.click[data-f^="x_"] >> nth=0'); await sleep(300);
  check('matrix row cross-filters', await A.p.evaluate(() => Object.keys(window.__T.S.f).some((k) => k.indexOf('x_') === 0 && window.__T.S.f[k].length)));
  await A.p.click('#chips [data-x="all"]').catch(() => {});
  await A.p.click('#tabs [data-page="summary"]'); await sleep(300);
  await A.p.selectOption('#sumBy', { label: 'Quality' }); await sleep(300);
  const sumTxt = await A.p.textContent('#page');
  check('Overall Summary groups by Quality', /QUALITY/.test(sumTxt) && /Grade-A/.test(sumTxt) && /Grade-C/.test(sumTxt));
  await A.p.click('[data-cat="Grade-C"]'); await sleep(300);
  check('Summary toggle drives the Quality slicer', await A.p.evaluate((k) => window.__T.S.f[k].join() === 'Grade-C', qKey));
  await A.p.selectOption('#sumBy', 'c'); await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(200);
  await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); // the Excel button opens the options dialog; Download = the full report
  let [dl] = await Promise.all([A.p.waitForEvent('download'), A.p.click('#modalRoot .btn.pri')]);
  const xf = path.join(TMP, 'export.xlsx'); await dl.saveAs(xf);
  const wb = XLSX.read(fs.readFileSync(xf));
  check('Excel has By Quality, By Product Type and Item master match sheets', wb.SheetNames.includes('By Quality') && wb.SheetNames.includes('By Product Type') && wb.SheetNames.includes('Item master match'), wb.SheetNames.join(', '));
  const raw = XLSX.utils.sheet_to_json(wb.Sheets['Row-level data'], { header: 1 })[0];
  check('Row-level data carries the attribute columns, the loaded-on date and the loading time', raw.includes('Quality') && raw.includes('Packing Type') && raw.includes('Loaded on') && raw.includes('Loading time'));

  console.log('\n2b. Use Monthly FC · fixed tables · screenshot without slicers');
  await A.p.click('#tabs [data-page="channel"]'); await sleep(300);
  check('table headers stay fixed', await A.p.evaluate(() => getComputedStyle(document.querySelector('#page .mx thead th')).position === 'sticky' && getComputedStyle(document.querySelector('#page .mx tbody td')).position === 'sticky'));
  await A.p.evaluate(() => { window.__T2.scrEl().scrollTo(0, 400); const t = document.querySelector('#page .tblwrap'); t.scrollLeft = 150; });
  const pos = () => A.p.evaluate(() => { const t = document.querySelectorAll('#page .tblwrap')[1]; return [Math.round(t.getBoundingClientRect().top), t.scrollTop]; });
  await A.p.evaluate(() => { const t = document.querySelectorAll('#page .tblwrap')[1]; t.scrollIntoView(); window.__T2.scrEl().scrollBy(0, -250); });
  const sb = await pos();
  await A.p.click('.dd[data-dim="ch"] .ddbtn'); await A.p.check('.ddpop input[value="Retail"]'); await sleep(300);
  const sa = await pos();
  check('tables stay where they are on screen while ticking a slicer', Math.abs(sa[0] - sb[0]) <= 2 && sa[1] === sb[1], JSON.stringify([sb, sa]));
  await A.p.keyboard.press('Escape'); await A.p.click('#chips [data-x="all"]'); await sleep(200);
  // slicers list only what the other filters leave (v1.23): one channel → only its depots; Show all brings back the rest greyed; a ticked value stays (greyed) when it no longer fits
  const rlCh = await A.p.evaluate(() => { const S = window.__T.S, by = {}, all = new Set(); S.rows.forEach((r) => { if (!r.ch || !r.dp) return; (by[r.ch] = by[r.ch] || new Set()).add(r.dp); all.add(r.dp); }); return Object.keys(by).filter((c) => by[c].size < all.size).sort((a, b) => by[a].size - by[b].size || (a < b ? -1 : 1))[0]; });
  await A.p.click('.dd[data-dim="ch"] .ddbtn'); await A.p.check(`.ddpop input[value="${rlCh}"]`); await A.p.keyboard.press('Escape'); await sleep(300);
  await A.p.click('.dd[data-dim="dp"] .ddbtn'); await sleep(150);
  const rlOpts = () => A.p.evaluate(() => ({ v: [...document.querySelectorAll('.ddpop .ddopt input')].map((i) => i.value), dis: [...document.querySelectorAll('.ddpop .ddopt.dis input')].map((i) => i.value), rel: document.querySelector('.ddpop .ddrel').hidden ? '' : document.querySelector('.ddpop .ddrel').textContent, open: !!document.querySelector('.ddpop') }));
  const rlWant = await A.p.evaluate(() => { const T = window.__T, f = Object.assign({}, T.S.f, { dp: [] }); return { rel: [...new Set(T.filterRows(f).map((r) => r.dp).filter(Boolean))].sort(), all: [...new Set(T.S.rows.map((r) => r.dp).filter(Boolean))].length }; });
  const rl1 = await rlOpts();
  check('one channel ticked: the Depot slicer lists only the depots with rows in that channel, and says how many of all match', !!rlCh && JSON.stringify(rl1.v.slice().sort()) === JSON.stringify(rlWant.rel) && rlWant.rel.length < rlWant.all && !rl1.dis.length && rl1.rel.indexOf(rlWant.rel.length + ' of ' + rlWant.all + ' match the other filters') === 0, JSON.stringify([rlCh, rl1, rlWant]));
  await A.p.click('.ddpop .ddrel button'); await sleep(150); const rl2 = await rlOpts();
  await A.p.click('.ddpop .ddrel button'); await sleep(150); const rl3 = await rlOpts();
  check('Show all brings back every depot, the unrelated ones greyed, and keeps the list open; Related only hides them again', rl2.open && rl2.v.length === rlWant.all && rl2.dis.length === rlWant.all - rlWant.rel.length && rl2.dis.every((v) => rlWant.rel.indexOf(v) < 0) && rl3.v.length === rlWant.rel.length, JSON.stringify([rl2, rl3]));
  const rlDp = rl1.v[0]; await A.p.check(`.ddpop input[value="${rlDp}"]`); await A.p.keyboard.press('Escape'); await sleep(300);
  const rlOff = await A.p.evaluate((d) => { const S = window.__T.S; return [...new Set(S.rows.map((r) => r.ch))].filter((c) => c && !S.rows.some((r) => r.ch === c && r.dp === d)); }, rlDp);
  await A.p.click('.dd[data-dim="ch"] .ddbtn'); await sleep(150); const rl4 = await rlOpts();
  check('the Channel slicer follows the ticked depot the same way: channels with no rows for it are left out, the ticked channel stays', rlOff.length > 0 && rl4.v.indexOf(rlCh) >= 0 && rlOff.every((c) => rl4.v.indexOf(c) < 0), JSON.stringify([rlDp, rlOff, rl4]));
  await A.p.click('.ddpop .ddrel button'); await A.p.uncheck(`.ddpop input[value="${rlCh}"]`); await A.p.check(`.ddpop input[value="${rlOff[0]}"]`); await A.p.keyboard.press('Escape'); await sleep(300);
  await A.p.click('.dd[data-dim="dp"] .ddbtn'); await sleep(150); const rl5 = await rlOpts();
  check('a ticked depot that no longer fits the other filters stays in its list, ticked and greyed, first, so it can be unticked', rl5.v[0] === rlDp && rl5.dis.indexOf(rlDp) >= 0 && await A.p.isChecked(`.ddpop input[value="${rlDp}"]`), JSON.stringify(rl5));
  await A.p.keyboard.press('Escape'); await A.p.click('#chips [data-x="all"]'); await sleep(200);
  // the Sales page's two slicers follow each other: customers in the ticked channel, channels the ticked customer bought in
  const rlKeep = await A.p.evaluate(() => { const T = window.__T, S = T.S, d = T.slice().rows[0].d, keep = S.sales; window.__rlKeep = keep;
    const mk = (ach, cu) => ({ k: 'sa', d, p: 'Orvex', c: 'Fresh', s: 'M', g: '(unknown)', sku: '(none)', desc: '', dp: 'Centralia', ach, cu, cun: cu, rg: 'KSA Sales', sp: '', inv: '', q: 10, val: null, qh: 10 });
    S.sales = [mk('Retail', 'C1'), mk('Retail', 'C2'), mk('B2B', 'C3'), mk('Ecommerce', 'C4')]; S.fx = { ch: [], cu: [] }; return keep.length; });
  await A.p.click('#tabs [data-page="sales"]'); await sleep(600);
  await A.p.click('#fxCh .ddbtn'); await A.p.click('.ddpop input[value="Retail"]'); await sleep(400); await A.p.keyboard.press('Escape');
  await A.p.click('#fxCu .ddbtn'); await sleep(150); const rs1 = await rlOpts(); await A.p.keyboard.press('Escape');
  await A.p.click('#fxClear'); await sleep(400);
  await A.p.click('#fxCu .ddbtn'); await A.p.click('.ddpop input[value="C3"]'); await sleep(400); await A.p.keyboard.press('Escape');
  await A.p.click('#fxCh .ddbtn'); await sleep(150); const rs2 = await rlOpts(); await A.p.keyboard.press('Escape');
  check('Sales page: Major channel = Retail lists only Retail customers; a ticked customer lists only the channels they bought in', JSON.stringify(rs1.v) === '["C1","C2"]' && /^2 of 4 match/.test(rs1.rel) && JSON.stringify(rs2.v) === '["B2B"]' && /^1 of 3 match/.test(rs2.rel), JSON.stringify([rs1, rs2]));
  await A.p.evaluate(() => { const S = window.__T.S; S.sales = window.__rlKeep; S.fx = { ch: [], cu: [] }; }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400);
  check('no console errors from the related-only slicers', A.p.errors.length === 0, A.p.errors.slice(0, 2).join(' | '));
  const m1 = await A.p.evaluate(() => window.__T.agg(window.__T.slice().rows));
  const kpiInfo = () => A.p.evaluate(() => { const box = document.querySelector('#page .kpis'); if (!box) return null; const cs = [...box.querySelectorAll(':scope > .kpi')], r = box.getBoundingClientRect(), rects = cs.map((c) => c.getBoundingClientRect()), tops = [...new Set(rects.map((x) => Math.round(x.top)))], first = rects.filter((x) => Math.round(x.top) === tops[0]);
    return { labels: cs.map((c) => c.querySelector('.k').textContent), rows: tops.length, fill: Math.abs(first[first.length - 1].right - r.right) <= 2 && Math.abs(first[0].left - r.left) <= 2, dash: cs.some((c) => /—/.test(c.querySelector('.val').textContent)), w: Math.round(first[0].width) }; });
  const kpPage = await A.p.evaluate(() => window.__T.S.page); await A.p.click('#tabs [data-page="overview"]'); await sleep(500); const kp1 = await kpiInfo();
  await A.p.uncheck('#optMfc'); await sleep(300); const kp2 = await kpiInfo(); await A.p.click('#tabs [data-page="' + kpPage + '"]'); await sleep(300);
  check('Use Monthly FC off (v2.4.1): the Overview drops the Monthly FC card — no card reads “—” — and the other cards fill the row (fewer or the same rows, each card at least as wide)', !!kp1 && !!kp2 && kp1.labels.includes('Monthly FC') && !kp2.labels.includes('Monthly FC') && kp2.labels.length === kp1.labels.length - 1 && kp2.labels.join('|') === kp1.labels.filter((l) => l !== 'Monthly FC').join('|') && !kp2.dash && kp2.fill && kp2.rows <= kp1.rows && kp2.w >= kp1.w, JSON.stringify({ kp1, kp2 }));
  const m2 = await A.p.evaluate(() => { const m = window.__T.agg(window.__T.slice().rows); return { m: m.m, udp: m.udp, a: m.a, f: m.f, attain: m.attain, fulfil: m.fulfil, fcacc: m.fcacc, chip: /Monthly FC: off/.test(document.getElementById('chips').textContent) }; });
  check('Use Monthly FC off: Monthly FC and Monthly FC ÷ CDP become “—”', m2.m === null && m2.udp === null && m2.chip);
  check('Use Monthly FC off: no other measure changes', m2.a === m1.a && m2.f === m1.f && m2.attain === m1.attain && m2.fulfil === m1.fulfil && m2.fcacc === m1.fcacc);
  await A.p.click('#tabs [data-page="summary"]'); await sleep(200);
  check('Overall Summary without Monthly FC', /Monthly FC/.test(await A.p.textContent('#page')) && (await A.p.$$eval('.sumt td.it', (t) => t.filter((x, i) => i % 2 === 0).every((x) => x.textContent.trim() === '-'))));
  const sumSide = await A.p.evaluate(() => { const L = [...document.querySelectorAll('.sumside tbody tr:not(.sec) td:first-child')].map((t) => t.textContent.trim()); return { n: L.length, mfc: L.includes('Monthly FC'), cdp: L.includes('CDP'), drill: [...document.querySelectorAll('.sumside tbody tr.drill td:first-child')].some((t) => t.textContent.trim() === 'Monthly FC') }; });
  check('Use Monthly FC off (v2.4.1): the Overall Summary’s side panel drops its Monthly FC row, so no Monthly FC drill-down reads “—”', sumSide.n > 0 && sumSide.cdp && !sumSide.mfc && !sumSide.drill, JSON.stringify(sumSide));
  await A.p.click('#chips [data-mfcon]'); await sleep(200);
  check('chip turns Monthly FC back on', await A.p.isChecked('#optMfc') && (await A.p.evaluate(() => window.__T.agg(window.__T.slice().rows).m)) === m1.m);
  await A.p.click('#btnShot');
  let [shq] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#shotQuick')]);
  check('“Page only (no slicers)” screenshot', /\.png$/.test(shq.suggestedFilename()));
  await A.p.click('#btnShot'); await A.p.check('#shotHideSl'); await A.p.click('#shotFull'); await sleep(200);
  check('“Hide slicers” preselects Slicers: None and no chips', await A.p.isChecked('input[name="shSl"][value="none"]') && !(await A.p.isChecked('#shChips')));
  await A.p.click('#modalRoot [data-close]');
  await A.p.click('#btnShot'); await A.p.uncheck('#shotHideSl'); await A.p.click('#btnShot');

  console.log('\n2c. Harvest ABW (Lumora): ABW, volume and CV vs harvest');
  const hp = await A.p.evaluate(() => { const P = window.__T2.hvParse; return [P('400/600'), P('600g-800g'), P('Below 600g'), P('3000g+'), P('Mixed'), P('1.2kg'), P('800 / 1000')]; });
  check('size ranges are read in grams', JSON.stringify(hp) === JSON.stringify([{ lo: 400, hi: 600 }, { lo: 600, hi: 800 }, { lo: null, hi: 600 }, { lo: 3000, hi: null }, null, { lo: 1200, hi: 1200 }, { lo: 800, hi: 1000 }]), JSON.stringify(hp));
  const hz = await A.p.evaluate(() => { const z = window.__T2.hvSizes('Lumora', ['Below 600g', '600g-800g', '2300g-3000g', '3000g+', 'Mixed', '400/600', '800/1000']); return ['Below 600g', '600g-800g', '3000g+', 'Mixed', '400/600', '800/1000'].map((k) => z[k].mid); });
  check('ABW per size = midpoint; open sizes borrow the next range (Below 600g → 500 g, 3000g+ → 3350 g); Mixed has none', JSON.stringify(hz) === JSON.stringify([500, 700, 3350, null, 500, 900]), JSON.stringify(hz));
  const hd = await A.p.evaluate(() => { const SZ = { a: { mid: 500, w: 200 }, b: { mid: 900, w: 200 } }, kg = { a: 1000, b: 900 }, D = window.__T2.hvDist; return [D(kg, SZ, 'fish'), D(kg, SZ, 'kg')]; });
  const fishVar = (2 * ((500 - 1900 / 3) ** 2 + 40000 / 12) + 1 * ((900 - 1900 / 3) ** 2 + 40000 / 12)) / 3;
  check('ABW by fish count = biomass ÷ number of fish (1,900 KG ÷ 3 fish-units = 633 g)', Math.abs(hd[0].abw - 1900 / 3) < 1e-9, hd[0].abw.toFixed(2));
  check('KG-weighted ABW option (689 g)', Math.abs(hd[1].abw - (1000 * 500 + 900 * 900) / 1900) < 1e-9, hd[1].abw.toFixed(2));
  check('CV = SD ÷ ABW, including the spread inside each range', Math.abs(hd[0].cv - Math.sqrt(fishVar) / (1900 / 3)) < 1e-12, (hd[0].cv * 100).toFixed(2) + '%');
  await A.p.click('#chips [data-x="all"]').catch(() => {});
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(400);
  check('Harvest ABW page: Lumora activated by default, Orvex not', await A.p.evaluate(() => document.querySelector('[data-hvon="Lumora"]').checked && !document.querySelector('[data-hvon="Orvex"]').checked));
  await A.p.fill('[data-hvp="Lumora"] [data-hv="abw"]', '1200'); await A.p.fill('[data-hvp="Lumora"] [data-hv="tol"]', '200');
  await A.p.fill('[data-hvp="Lumora"] [data-hv="vol"]', '5000'); await A.p.fill('[data-hvp="Lumora"] [data-hv="cv"]', '15');
  await A.p.click('#hvApply'); await sleep(500);
  const hx = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows.filter((r) => r.p === 'Lumora'), x = window.__T2.hvCompute('Lumora', rows), m = T.agg(rows);
    const exp = Object.values(x.hv.bySize).reduce((a, b) => a + b, 0);
    return { kgA: x.M.a.kg, aggA: m.a, kgF: x.M.f.kg, aggF: m.f, kgC: x.M.cdp.kg, aggC: m.cdp, hv: x.hv.kg, days: new Set(rows.map((r) => r.d)).size, exp, abwA: x.M.a.abw, cvA: x.M.a.cv, charts: document.querySelectorAll('#page canvas').length, txt: document.getElementById('page').innerText }; });
  check('volumes equal the page measures (Daily FC, CDP, Dispatch)', Math.abs(hx.kgA - hx.aggA) < 1e-6 && Math.abs(hx.kgF - hx.aggF) < 1e-6 && Math.abs(hx.kgC - hx.aggC) < 1e-6, Math.round(hx.kgA) + ' KG dispatch');
  check('harvest volume = 5,000 KG per day × days in view', hx.hv === 5000 * hx.days, hx.hv + ' KG / ' + hx.days + ' days');
  check('expected harvest by size adds up to the harvest volume', Math.abs(hx.exp - hx.hv) < 1e-6);
  check('ABW and CV computed for dispatch', hx.abwA > 300 && hx.abwA < 4000 && hx.cvA > 0 && hx.cvA < 1, Math.round(hx.abwA) + ' g · CV ' + (hx.cvA * 100).toFixed(1) + '%');
  check('KPI table, status and the 3 KPI graphs + size curve, daily curve and ABW trend', /KPI summary/.test(hx.txt) && /(Within|Above by|Below by)/.test(hx.txt) && /KPI-1/.test(hx.txt) && /KPI-2/.test(hx.txt) && /KPI-3/.test(hx.txt) && hx.charts === 6, hx.charts + ' charts');
  if (process.env.SHOT_DIR) await A.p.screenshot({ path: path.join(process.env.SHOT_DIR, 'harvest.png'), fullPage: true });
  await A.p.selectOption('[data-hvg]', 'ch'); await sleep(400);
  check('break down by channel', /Harvest KPIs by channel/.test(await A.p.textContent('#page')) && /Retail/.test(await A.p.textContent('#page')));
  await A.p.selectOption('[data-hvg]', qKey); await sleep(400);
  check('break down by an item attribute', /ABW Dispatch/.test(await A.p.textContent('#page')));
  await A.p.selectOption('[data-hvg]', 's'); await sleep(300);
  await A.p.click('[data-hvsz="Lumora"]'); await sleep(200);
  await A.p.fill('#modalRoot [data-sz="Mixed"][data-szk="abw"]', '1000'); await A.p.click('#modalRoot .btn.pri'); await sleep(400);
  check('size ranges can be edited (Mixed given 1,000 g)', await A.p.evaluate(() => window.__T2.hvProd('Lumora').sizes.Mixed.abw === 1000));
  await A.p.click('[data-hvsz="Lumora"]'); await A.p.click('#modalRoot .modal .btn >> text=Reset to automatic'); await sleep(300);
  await A.p.click('#tabs [data-page="attrs"]'); await sleep(400);
  check('Item attributes page shows Harvest Plan ABW / CV by the attribute', /Harvest Plan ABW, volume and CV by/.test(await A.p.textContent('#page')));
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(300);
  await A.p.uncheck('[data-hvon="Lumora"]'); await sleep(300);
  check('unticking the product turns the KPIs off', /Not active/.test(await A.p.textContent('#page')));
  await A.p.check('[data-hvon="Lumora"]'); await sleep(300);
  check('no console errors on the Harvest page', A.p.errors.length === 0, A.p.errors.slice(0, 2).join(' | '));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(200);

  console.log('\n2d. Weekly harvest plan (HP) tables and actual harvest received');
  await A.p.click('#chips [data-x="all"]').catch(() => {});
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(300);
  await A.p.click('[data-anseg="hvtab"][data-v="plan"]'); await sleep(300);
  await A.p.fill('[data-hvaddd="Lumora"]', '2026-09-07'); await A.p.dispatchEvent('[data-hvaddd="Lumora"]', 'change'); await sleep(500);
  check('a week starts on Saturday (Mon 7 Sep → Sat 5 Sep) and opens for editing', await A.p.evaluate(() => window.__T.S.hv.edit && window.__T.S.hv.edit.start === '2026-09-05' && !!document.querySelector('[data-hpd]')));
  const W1 = { 'BM Below 600': [1, [1, 2, 0, 1, 0, 1, 0]], 'BM_600-800g': [4, [2, 7, 0, 3, 0, 4, 0]], 'BM_800g-1000g': [9, [6, 14, 0, 7, 0, 8, 0]], 'BM_1000g-1400g': [36, [20, 30, 0, 23, 0, 24, 0]],
    'BM_1400g-1800g': [31, [18, 13, 0, 21, 0, 20, 0]], 'BM_1800g-2300g': [26, [9, 3, 0, 11, 0, 9, 0]], 'BM_2300g-3000g': [2, [3, 1, 0, 4, 0, 2, 0]], 'BM_3000g-4000g': [0, [0, 0, 0, 0, 0, 0, 0]] };
  const wide = ['Cage\t316\t\t\t204\t\t\tStocking\t\t\t316\t\t\tFeed Delivery\t\t\t119\t\t\tWeekend', 'ABW\t1.25\t\t\t1.05\t\t\t\t\t\t1.25\t\t\t\t\t\t1.3',
    'HO Size Range\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tFLOOR\tHP\tSF\tVariance kg\t%']
    .concat(Object.entries(W1).map(([k, [o, hp]]) => [k, o].concat(...hp.map((h, i) => [i === 2 || i === 4 || i === 6 ? '' : h, 99, '(7)'])).concat([1, 2, 3, '50%']).join('\t'))).concat(['Grand Total\t108\t60\t44\t124']).join('\n');
  await A.p.click('[data-hvpaste]'); await A.p.fill('#hvPasteT', wide); await A.p.click('#modalRoot .btn.pri'); await sleep(400);
  await A.p.click('[data-hvsave]'); await sleep(600);
  const L1 = await A.p.evaluate(() => { const L = window.__T2.hvLedger('Lumora'), x = L[0], T = window.__T, sf = {};
    T.S.rows.filter((r) => r.p === 'Lumora' && r.cdp).forEach((r) => { const k = r.d + '|' + r.s; sf[k] = (sf[k] || 0) + r.cdp / 1000; });
    let sfOk = true, flOk = true; const fl = Object.assign({}, x.open);
    x.days.forEach((d) => x.sizes.forEach((s) => { if (Math.abs(d.sf[s] - (sf[d.d + '|' + s] || 0)) > 1e-9) sfOk = false; fl[s] += d.hp[s] - d.sf[s]; if (Math.abs(d.floor[s] - fl[s]) > 1e-9) flOk = false; }));
    return { n: L.length, start: x.start, open: x.open, hpSat: x.days[0].hp, hpMon: x.days[2].harvest, cage: window.__T2.hvDayCages(x.days[0].info).map((g) => g.cage).join(), note: x.days[2].info.note, abw: window.__T2.hvDayCages(x.days[1].info)[0].abw, sfOk, flOk, close: x.close, sizes: x.sizes }; });
  check('paste of the full sheet layout: opening floor, HP per day (SF/floor columns ignored), cage, ABW, notes', L1.start === '2026-09-05' && L1.open['1000g-1400g'] === 36 && L1.hpSat['1000g-1400g'] === 20 && L1.hpSat['3000g+'] === 0 && L1.hpMon === false && L1.cage === '316' && L1.note === 'Stocking' && L1.abw === 1.05, JSON.stringify(L1.hpSat));
  check('BM_ size labels map to the dashboard sizes (BM_3000g-4000g → 3000g+)', L1.sizes.join() === 'Below 600g,600g-800g,800g-1000g,1000g-1400g,1400g-1800g,1800g-2300g,2300g-3000g,3000g+', L1.sizes.join());
  check('SF = CDP of that day and size in MT', L1.sfOk);
  check('floor = previous floor + HP − SF, day by day', L1.flOk);
  const wk1 = await A.p.textContent('#page');
  check('week table shows HP / SF / FLOOR, closing floor and totals', /Saturday, September 5, 2026/.test(wk1) && /Closing floor balance/.test(wk1) && /Variance \(MT\)/.test(wk1) && /Grand total/.test(wk1));
  await A.p.click('[data-hvadd="Lumora"]'); await sleep(500);
  const hpOnly = [[1, 0, 0, 1, 0, 1, 0], [2, 1, 0, 2, 0, 1, 0], [5, 4, 0, 6, 0, 4, 0], [22, 18, 0, 20, 0, 21, 0], [15, 12, 0, 14, 0, 16, 0], [6, 5, 0, 7, 0, 5, 0], [1, 1, 0, 2, 0, 1, 0], [0, 0, 0, 0, 0, 0, 0]].map((r) => r.join('\t')).join('\n');
  await A.p.click('[data-hvpaste]'); await A.p.fill('#hvPasteT', hpOnly); await A.p.click('#modalRoot .btn.pri'); await sleep(300); await A.p.click('[data-hvsave]'); await sleep(600);
  const L2 = await A.p.evaluate(() => { const L = window.__T2.hvLedger('Lumora'); return { n: L.length, start: L[1].start, chained: L[1].chained, same: L[1].sizes.every((s) => Math.abs(L[1].open[s] - L[0].close[s]) < 1e-9), hp: L[1].days[0].hp['1000g-1400g'] }; });
  check('+ Add week continues on the next Saturday and its opening floor = previous closing (weeks stitch)', L2.n === 2 && L2.start === '2026-09-12' && L2.chained && L2.same, L2.start);
  check('paste of 7 HP columns without labels follows the size order', L2.hp === 22);
  const mv = await A.p.evaluate(() => { const t = document.getElementById('page').innerText, L = window.__T2.hvLedger('Lumora'); let hp = 0; L.forEach((x) => x.days.forEach((d) => x.sizes.forEach((s) => { hp += d.hp[s]; })));
    const cl = Object.values(L[1].close).reduce((a, b) => a + b, 0); return { month: /month view/i.test(t) && /Month total/i.test(t), hp, cl, note: (t.match(/Closing floor balance at the end of the month: ([\d,()-]+) MT/) || [])[1] }; });
  check('month view stitches the weeks; closing floor of the month = last week closing', mv.month && mv.note === (mv.cl < 0 ? '(' + Math.abs(Math.round(mv.cl)) + ')' : Math.round(mv.cl).toLocaleString('en-US')), mv.note + ' MT');
  // several cages a day: paste parser, editor, day ABW
  const q_mc = await A.p.evaluate(() => { const T2 = window.__T2, sz = T2.hvLedger('Lumora')[0].sizes;
    const a = T2.hvParsePaste('Cage\t316 / 204\t\t\t118\nABW\t1.25 / 1.05\t\t\t1.3\n1000g-1400g\t5\t6\t0\t0\t0\t0\t0', sz, 'Lumora');
    const b = T2.hvParsePaste('Cage\t316\nCage\t204\nABW\t1.25\nABW\t1.05\n1000g-1400g\t5\t0\t0\t0\t0\t0\t0', sz, 'Lumora');
    return { a0: JSON.stringify(a.info[0].cages), a1: JSON.stringify(a.info[3].cages), b0: JSON.stringify(b.info[0].cages), w: T2.hvDayAbw({ cages: [{ cage: '1', abw: 1, mt: 10 }, { cage: '2', abw: 2, mt: 30 }] }), m: T2.hvDayAbw({ cages: [{ cage: '1', abw: 1 }, { cage: '2', abw: 2 }] }), old: T2.hvDayAbw({ cage: '7', abw: 1.2 }) }; });
  check('paste: “316 / 204” in one cell, or two Cage / ABW rows, give two cages with their ABW on the same day', q_mc.a0 === '[{"cage":"316","abw":1.25},{"cage":"204","abw":1.05}]' && q_mc.a1 === '[{"cage":"118","abw":1.3}]' && q_mc.b0 === q_mc.a0, JSON.stringify(q_mc));
  check('day ABW = MT-weighted when every cage has MT (1.75), else the average (1.5); a one-cage day keeps working', Math.abs(q_mc.w - 1.75) < 1e-9 && Math.abs(q_mc.m - 1.5) < 1e-9 && q_mc.old === 1.2, JSON.stringify(q_mc));
  await A.p.click('[data-hvedit="Lumora|2026-09-05"]'); await sleep(500);
  await A.p.click('[data-cgadd="2026-09-05"]'); await sleep(400);
  await A.p.fill('[data-cg-d="2026-09-05"][data-cg-i="0"][data-cg-k="mt"]', '12'); await A.p.fill('[data-cg-d="2026-09-05"][data-cg-i="1"][data-cg-k="cage"]', '204'); await A.p.fill('[data-cg-d="2026-09-05"][data-cg-i="1"][data-cg-k="abw"]', '1.05'); await A.p.fill('[data-cg-d="2026-09-05"][data-cg-i="1"][data-cg-k="mt"]', '8');
  await A.p.click('[data-hvsave]'); await sleep(700);
  const q_me = await A.p.evaluate(() => { const L = window.__T2.hvLedger('Lumora'), d = L[0].days[0]; return { c: JSON.stringify(window.__T2.hvDayCages(d.info)), abw: window.__T2.hvDayAbw(d.info), view: /316\s*204/.test(document.getElementById('page').innerText) && /→ 1\.17/.test(document.getElementById('page').innerText) }; });
  check('editor: + cage adds a second harvest on the same day (cage, ABW, MT); saved and shown with the day ABW', q_me.c === '[{"cage":"316","abw":1.25,"mt":12},{"cage":"204","abw":1.05,"mt":8}]' && Math.abs(q_me.abw - 1.17) < 1e-9 && q_me.view, JSON.stringify(q_me));
  // several weeks at once
  const rowsTxt = (k) => ['Below 600g', '600g-800g', '800g-1000g', '1000g-1400g', '1400g-1800g', '1800g-2300g', '2300g-3000g', '3000g+'].map((z, i) => z + '\t' + [1, 0, 2, 0, 1, 0, 0].map((v) => v * (i + k)).join('\t')).join('\n');
  const multi = 'Week 39\nDate\tSaturday, September 19, 2026\nCage\t401 / 402\t\t\t403\nABW\t1.20 / 1.35\t\t\t1.10\nHO Size Range\tHP\n' + rowsTxt(1) + '\nWeek 40\nDate\t26-Sep-26\nCage\t404\nABW\t1.4\nHO Size Range\tHP\n' + rowsTxt(2) + '\nHO Size Range\tHP\n' + rowsTxt(3);
  const q_mw = await A.p.evaluate((t) => window.__T2.hvWeeksFrom(t, 'Lumora', '2026-12-05').map((w) => [w.start, w.dated, w.matched, w.cages, Math.round(w.hp)].join('|')), multi);
  check('several weeks in one paste: dated blocks take their Saturday, an undated block follows on; cages and HP per week', q_mw.join(' ') === '2026-09-19|true|8|3|144 2026-09-26|true|8|1|176 2026-10-03|false|8|0|208', q_mw.join(' '));
  await A.p.click('[data-hvweeks="Lumora"]'); await sleep(400); await A.p.fill('#hvWkT', multi); await A.p.click('#hvWkRead'); await sleep(600);
  const q_wp = await A.p.evaluate(() => document.querySelectorAll('#hvWkP tbody tr').length);
  await A.p.click('#modalRoot .mfoot .btn.pri'); await sleep(900);
  const q_wa = await A.p.evaluate(() => ({ weeks: window.__T2.hvLedger('Lumora').map((x) => x.start).join(), c: JSON.stringify(window.__T2.hvDayCages(window.__T2.hvLedger('Lumora')[2].days[0].info)) }));
  check('Upload / paste several weeks: preview, then all weeks added to the plan in one go', q_wp === 3 && q_wa.weeks === '2026-09-05,2026-09-12,2026-09-19,2026-09-26,2026-10-03' && q_wa.c === '[{"cage":"401","abw":1.2,"mt":null},{"cage":"402","abw":1.35,"mt":null}]', JSON.stringify(q_wa));
  const q_xf = await A.p.evaluate(() => [window.__T2.hvFindDate('Saturday, September 5, 2026'), window.__T2.hvFindDate('05-Sep-26'), window.__T2.hvFindDate('2026-09-05'), window.__T2.hvFindDate('5/9/2026'), window.__T2.hvFindDate('Cage 316')].join());
  check('week dates are read in the planning-sheet formats (day first)', q_xf === '2026-09-05,2026-09-05,2026-09-05,2026-09-05,', q_xf);
  await A.p.evaluate(() => { const P = window.__T.S.hvPlan.Lumora; P.weeks = P.weeks.filter((w) => w.start < '2026-09-19'); }); // keep the original two weeks for the checks below
  await A.p.click('[data-anseg="hvtab"][data-v="kpi"]'); await sleep(400);
  const hk = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows.filter((r) => r.p === 'Lumora'), x = window.__T2.hvCompute('Lumora', rows); return { src: x.hv.source, kg: x.hv.kg, by: x.hv.bySize['1000g-1400g'] }; });
  check('the KPI tab takes the harvest plan volume and sizes from the HP tables', hk.src === 'plan' && Math.abs(hk.kg - mv.hp * 1000) < 1e-6 && Math.abs(hk.by - (20 + 30 + 23 + 24 + 22 + 18 + 20 + 21) * 1000) < 1e-6, Math.round(hk.kg) + ' KG');
  // actual harvest grading report (synthetic numbers, report layout with a block per lot)
  const grades = [['200/400', 20, 6.6], ['400/600', 90, 47.1], ['600/800', 400, 287], ['800/1000', 900, 812], ['1000/1200', 1400, 1540], ['1200/1400', 1800, 2340], ['1400/1800', 2100, 3290], ['1800/2300', 500, 970], ['2300/2500', 6, 14.2], ['2500/3000', 3, 7.7], ['3000/3500', 1, 3.1]];
  const lotRows = (d, pond, lot, f) => grades.map(([sz, pc, kg], i) => [i ? '' : d, i ? '' : pond, i ? '' : lot, 'Fish BRMQ Prem ABW ' + sz.replace('/', '-'), sz, Math.round(pc * f), +(kg * f).toFixed(2), +((kg / pc)).toFixed(3)])
    .concat([['', '', '', lot + ' Total', '', Math.round(grades.reduce((a, g) => a + g[1], 0) * f), +(grades.reduce((a, g) => a + g[2], 0) * f).toFixed(2), '']]);
  const GH = ['Date', 'Pond Code', 'Lot Name', 'Product', 'Size', 'Pieces', 'Weight (kg)', 'Mean (kg)'];
  const aoa = [[], GH].concat(lotRows('05-Sep-2026', 'FA0311', 'F826TESTA', 1), [[], [], GH], lotRows('08-Sep-2026', 'FA0119', 'F826TESTB', 3.5));
  const ACT = path.join(TMP, 'Actual_harvest_grading.xlsx'); { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Grading'); fs.writeFileSync(ACT, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })); }
  await loadFiles(A.p, [ACT]);
  const ac = await A.p.evaluate(() => { const T = window.__T, S = T.S, rows = T.slice().rows.filter((r) => r.p === 'Lumora'), x = window.__T2.hvCompute('Lumora', rows), recs = S.hvAct;
    const kg = recs.reduce((a, r) => a + r.kg, 0), pcs = recs.reduce((a, r) => a + r.pcs, 0);
    const k1012 = recs.filter((r) => r.s === '1000/1200' || r.s === '1200/1400').reduce((a, r) => a + r.kg, 0);
    return { n: recs.length, lots: new Set(recs.map((r) => r.lot)).size, d: [...new Set(recs.map((r) => r.d))].join(), kg, pcs, abw: x.act && x.act.abw, b1014: x.act && x.act.bySize['1000g-1400g'], k1012, low: x.act && x.act.bySize['Below 600g'], top: x.act && x.act.bySize['3000g+'], cv: x.act && x.act.cv }; });
  check('grading report read from the Data page: 2 lots, totals and repeated headers skipped', ac.n === 22 && ac.lots === 2 && ac.d === '2026-09-05,2026-09-08', ac.n + ' rows');
  check('1000/1200 and 1200/1400 are merged into 1000g-1400g', Math.abs(ac.b1014 - ac.k1012) < 1e-6, Math.round(ac.b1014) + ' KG');
  check('200/400 → Below 600g and 3000/3500 → 3000g+', Math.abs(ac.low - (6.6 + 47.1) * 4.5) < 0.05 && Math.abs(ac.top - 3.1 * 4.5) < 0.05);
  check('actual harvest ABW = weight ÷ pieces; CV computed', Math.abs(ac.abw - ac.kg * 1000 / ac.pcs) < 1e-9 && ac.cv > 0 && ac.cv < 1, Math.round(ac.abw) + ' g · CV ' + (ac.cv * 100).toFixed(1) + '%');
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(400);
  const kt = await A.p.textContent('#page');
  check('KPI summary and KPI cards include the actual harvest', /Actual harvest/.test(kt) && /ABW actual harvest/i.test(kt) && /Actual vs plan volume/i.test(kt));
  // size CV = STDEV.P(|actual − plan| by size) ÷ AVERAGE — the planning sheet's Wk42 example must give 1.0598
  const q_sv = await A.p.evaluate(() => { const T2 = window.__T2, Z = ['Below 600g', '600g-800g', '800g-1000g', '1000g-1400g', '1400g-1800g', '1800g-2300g', '2300g-3000g', '3000g+', 'Mixed'];
    const P = [0, 2.756214942690793, 188.32734551983276, 189.48562191952598, 68.021077326619, 20.441928818519475, 7.6565515169318745, 0.2531852551072803, 19.872649788457757], A = [0.31251850000000003, 17.381247545454542, 141.9687266666668, 192.06977319090902, 13.922284409090906, 83.5597181363637, 1.0808664381818183, 12.253079999999999, 20.534769500000007];
    const pl = {}, ac = {}; Z.forEach((z, i) => { if (P[i]) pl[z] = P[i] * 1000; ac[z] = A[i] * 1000; }); const c = T2.scvCalc(pl, ac, Z); return { n: c.n, sd: c.sd, mean: c.mean, cv: c.cv, plan: c.plan, act: c.act }; });
  check('size CV reproduces the planning sheet (Wk42): STD 23.5907, Mean 22.2594, CV 1.0598', q_sv.n === 9 && Math.abs(q_sv.sd - 23.590654297531657) < 1e-9 && Math.abs(q_sv.mean - 22.25940033309668) < 1e-9 && Math.abs(q_sv.cv - 1.05980637144369) < 1e-9 && Math.abs(q_sv.plan - 496.81457508768494) < 1e-9, JSON.stringify(q_sv));
  const q_sp = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows.filter((r) => r.p === 'Lumora'), x = window.__T2.hvCompute('Lumora', rows), c = window.__T2.scvCalc(x.hv.bySize, x.act.bySize, x.sizes);
    const tb = [...document.querySelectorAll('#page table.scv')], cvTxt = (document.querySelector('#page .scv-sum .cv b') || {}).textContent || '', wk = [...document.querySelectorAll('#page .visual, #page section')].map((v) => v.innerText).find((t) => /Size CV by harvest week/.test(t)) || '';
    return { tables: tb.length, cv: c.cv, shown: cvTxt, rows: tb[0] ? tb[0].querySelectorAll('tbody tr').length : 0, n: c.n, wk: /Wk\d+/.test(wk), noAct: /no actual harvest this week/.test(wk), chart: !!(document.getElementById('scvW0') && Chart.getChart(document.getElementById('scvW0'))) }; });
  check('Harvest Plan page: plan vs actual by size table, STD, Mean and CV for the selected dates (all themes)', q_sp.tables === 1 && q_sp.rows === q_sp.n + 1 && q_sp.shown.indexOf(q_sp.cv.toFixed(2)) === 0, JSON.stringify(q_sp));
  check('size CV per harvest week (Sat–Fri) with a trend chart; a week without actual harvest says so', q_sp.wk && q_sp.noAct && q_sp.chart, JSON.stringify(q_sp));
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(500);
  const q_sa = await A.p.evaluate(() => ({ stats: document.querySelectorAll('#page .scv-stats > div').length, bars: document.querySelectorAll('#page .scv-bar').length, read: ((document.querySelector('#page .scv-read p') || {}).textContent || '').length }));
  check('Dune adds size-CV statistics: reading, CV*, bootstrap interval, CV without the largest miss, weekly test, contributions', q_sa.stats === 4 && q_sa.bars >= 3 && q_sa.read > 30, JSON.stringify(q_sa));
  await A.p.selectOption('#optTheme', 'light'); await sleep(300);
  const q_st = await A.p.evaluate(() => { const T2 = window.__T2; const belz = T2.scvSmallCV([84.51, 84.50, 87.46, 85.60, 84.20, 86.61, 86.20]), p1 = T2.scvChiSqP(3.841458820694124, 1), p2 = T2.scvChiSqP(5.991464547107979, 2), same = T2.scvFeltzMiller([[1, 2, 3, 4], [2, 4, 6, 8]]), diff = T2.scvFeltzMiller([[10, 10.2, 9.9, 10.1, 10, 9.8], [1, 9, 3, 12, 0.5, 7]]), bt = T2.scvBoot([1, 2, 3, 4, 5, 9, 14, 30, 2]), bt2 = T2.scvBoot([1, 2, 3, 4, 5, 9, 14, 30, 2]);
    return { belz, p1, p2, same: same && same.stat, sameP: same && same.p, diffP: diff && diff.p, bt, rep: JSON.stringify(bt) === JSON.stringify(bt2) }; });
  check('CV statistics match their references: Belz CV* 1.5617 %, χ² tails 0.05, equal CVs → p = 1, unequal → p < 0.05, bootstrap repeatable', Math.abs(q_st.belz * 100 - 1.5616560359100269) < 1e-6 && Math.abs(q_st.p1 - 0.05) < 1e-6 && Math.abs(q_st.p2 - 0.05) < 1e-6 && q_st.same < 1e-12 && q_st.sameP > 0.999 && q_st.diffP < 0.05 && q_st.bt.lo < q_st.bt.hi && q_st.rep, JSON.stringify(q_st));
  const q_sx = await A.p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), ws = wb.Sheets['Harvest size CV']; return { has: !!ws, cv: ws ? Object.keys(ws).some((k) => ws[k] && ws[k].v === 'CV = STD ÷ Mean') : false }; });
  check('Excel export carries the Harvest size CV sheet', q_sx.has && q_sx.cv, JSON.stringify(q_sx));
  const cvs = () => A.p.evaluate(() => ({ s: Chart.getChart(document.getElementById('hvS0')).data.datasets.map((d) => d.label), d: Chart.getChart(document.getElementById('hvD0')).data.datasets.map((d) => d.label), a: Chart.getChart(document.getElementById('hvA0')).data.labels }));
  let cc = await cvs();
  check('size curve shows harvest plan, actual harvest, Dispatch, Daily FC and CDP (and Monthly FC when loaded)', ['Harvest Plan', 'Actual harvest', 'Dispatch', 'Daily FC', 'CDP'].every((l) => cc.s.indexOf(l) >= 0), cc.s.join(', '));
  check('daily curve has the same series', ['Harvest Plan', 'Actual harvest', 'Dispatch'].every((l) => cc.d.indexOf(l) >= 0), cc.d.join(', '));
  check('KPI-1 compares plan, actual, Daily FC, CDP and Dispatch', cc.a.join() === 'Harvest Plan,Actual harvest,Daily FC,CDP,Dispatch');
  await A.p.uncheck('[data-hvcv="act"]'); await sleep(400); await A.p.uncheck('[data-hvcv="f"]'); await sleep(400);
  cc = await cvs();
  check('curve checkboxes choose what is shown', cc.s.indexOf('Actual harvest') < 0 && cc.s.indexOf('Daily FC') < 0 && cc.s.indexOf('Dispatch') >= 0, cc.s.join(', '));
  await A.p.check('[data-hvcv="act"]'); await sleep(300); await A.p.check('[data-hvcv="f"]'); await sleep(300);
  await A.p.selectOption('[data-hvcvm]', 'pct'); await sleep(400);
  const pctSum = await A.p.evaluate(() => Chart.getChart(document.getElementById('hvS0')).data.datasets.map((d) => d.data.reduce((a, v) => a + (v || 0), 0)));
  check('“% of each total” turns each curve into a shape (sums to 100%)', pctSum.every((v) => Math.abs(v - 100) < 0.6), pctSum.map((v) => v.toFixed(1)).join(', '));
  await A.p.selectOption('[data-hvcvm]', 'kg'); await sleep(300);
  if (process.env.SHOT_DIR) await A.p.screenshot({ path: path.join(process.env.SHOT_DIR, 'harvest_kpi.png'), fullPage: true });
  await A.p.click('[data-anseg="hvtab"][data-v="actual"]'); await sleep(300);
  check('Actual harvest tab lists the lots by size', /F826TESTA/.test(await A.p.textContent('#page')) && /1000g-1400g/.test(await A.p.textContent('#page')));
  await A.p.click('[data-anseg="hvtab"][data-v="plan"]'); await sleep(300);
  if (process.env.SHOT_DIR) await A.p.screenshot({ path: path.join(process.env.SHOT_DIR, 'harvest_plan.png'), fullPage: true });
  await A.p.click('[data-anseg="hvtab"][data-v="kpi"]'); await sleep(200);
  check('no console errors on the harvest plan / actual tabs', A.p.errors.length === 0, A.p.errors.slice(0, 2).join(' | '));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(200);

  console.log('\n2e. Harvest Plan name and the shaded acceptance range');
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(500);
  const hb = await A.p.evaluate(() => { const a = Chart.getChart(document.getElementById('hvA0')), t = Chart.getChart(document.getElementById('hvT0'));
    return { tab: document.querySelector('#tabs [data-page="harvest"]').textContent, kicker: document.querySelector('#page .kicker').textContent, lbl: document.querySelector('[data-hv="abw"]').closest('.fld').textContent,
      bandA: (a.config.plugins || []).some((p) => p.id === 'hvBand'), bandT: (t.config.plugins || []).some((p) => p.id === 'hvBand'), ds: a.data.datasets.concat(t.data.datasets).map((d) => d.label) }; });
  check('page and metric renamed to Harvest Plan', hb.tab === 'Harvest Plan' && /Harvest Plan/.test(hb.kicker) && /Harvest Plan ABW/.test(hb.lbl) && hb.ds.indexOf('Harvest Plan') >= 0, hb.tab + ' · ' + hb.lbl);
  check('acceptance range is one shaded, labelled band (no min/max lines in the legend)', hb.bandA && hb.bandT && !hb.ds.some((l) => /Acceptance (min|max)/.test(l)));
  const px = await A.p.evaluate(() => { const ch = Chart.getChart(document.getElementById('hvT0')), y = ch.scales.y, r = ch.currentDevicePixelRatio || 1, c = ch.canvas.getContext('2d'), cfg = window.__T2.hvProd('Lumora'), x = Math.round((ch.chartArea.left + 5) * r);
    const at = (v) => [...c.getImageData(x, Math.round(y.getPixelForValue(v) * r), 1, 1).data].join(); return { inside: at(cfg.abw + cfg.tol * 0.85), outside: at(cfg.abw + cfg.tol * 1.6) }; });
  check('the band is painted on the chart', px.inside !== px.outside, px.inside + ' vs ' + px.outside);

  console.log('\n2f. Overview: attainment line on the fulfillment bars (combo)');
  await A.p.click('#tabs [data-page="overview"]'); await sleep(400);
  check('“Attainment line” tick boxes on Fulfillment by category and by channel', !!(await A.p.$('[data-ovatt="oCat"]')) && !!(await A.p.$('[data-ovatt="oCh"]')));
  await A.p.check('[data-ovatt="oCat"]'); await sleep(500);
  const oc = await A.p.evaluate(() => { const ch = Chart.getChart(document.getElementById('oCat')), T = window.__T, rows = T.slice().rows, lines = ch.data.datasets.filter((d) => d.type === 'line'), sh = lines.find((d) => d.label === 'Orvex attainment');
    const exp = ch.data.labels.map((c) => { const m = T.agg(rows.filter((r) => r.p === 'Orvex' && r.c === c)); return m.attain == null ? null : Math.round(m.attain * 1000) / 10; });
    return { n: lines.length, ok: !!sh && sh.data.every((v, i) => v === exp[i]), title: document.getElementById('oCat').closest('section').querySelector('h3').textContent }; });
  check('ticking adds each product’s attainment as a line, equal to the measure', oc.n === 2 && oc.ok && /attainment/.test(oc.title), oc.title);
  await A.p.uncheck('[data-ovatt="oCat"]'); await sleep(400);
  check('unticking removes the lines', await A.p.evaluate(() => Chart.getChart(document.getElementById('oCat')).data.datasets.every((d) => d.type !== 'line')));

  console.log('\n2g. Customer master — names and attributes');
  const CMF = path.join(TMP, 'customer-master-synthetic.csv'), imName0 = await A.p.evaluate(() => window.__T.S.im && window.__T.S.im.name);
  await loadFiles(A.p, [CMF]);
  const cmx = await A.p.evaluate(() => { const S = window.__T.S, T2 = window.__T2, codes = [...new Set(S.rows.filter((r) => r.bp && r.bp !== '(none)').map((r) => r.bp))], named = codes.filter((c) => T2.custName(c));
    return { items: S.cm && S.cm.items.length, im: S.im && S.im.name, codes: codes.length, named: named.length, used: T2.cmUsed().map((a) => a.label), slicers: document.querySelectorAll('#slicebar .sl.cmsl').length, label: T2.custLabel(named[0]),
      na: S.cm.items.some((it) => it[2].some((v) => /#N\/A/.test(v))) }; });
  check('customer master recognised (not taken for an item master) and loaded', cmx.items > 30 && cmx.im === imName0, cmx.items + ' customers');
  check('customer codes get names; codes not in the master stay codes', cmx.named > 0 && cmx.named < cmx.codes && / \(TK[A-Z0-9]+\)$/.test(cmx.label), cmx.named + ' of ' + cmx.codes + ' · ' + cmx.label);
  check('chosen columns become customer attributes, two with slicers; “#N/A” left blank', cmx.used.indexOf('RSM') >= 0 && cmx.used.indexOf('Area') >= 0 && cmx.slicers === 2 && !cmx.na, cmx.used.join(', '));
  const rsmF = await A.p.evaluate(() => { const S = window.__T.S, k = window.__T2.cmUsed().find((a) => a.label === 'RSM').key, v = [...new Set(S.rows.map((r) => r[k]))].filter((x) => x && x[0] !== '(')[0]; S.f[k] = [v];
    const rows = window.__T.slice().rows, ok = rows.length > 0 && rows.every((r) => r[k] === v); S.f[k] = []; return { ok, v, n: rows.length, cdp: [...new Set(S.rows.filter((r) => r.k === 'cdp').map((r) => r[k]))].join() }; });
  check('slicing by RSM keeps only that RSM’s rows; CDP rows show “(no customer)”', rsmF.ok && rsmF.cdp === '(no customer)', rsmF.v + ' · ' + rsmF.n + ' rows');
  await A.p.click('.dd[data-dim="bp"] .ddbtn'); await sleep(200);
  check('the Customer (BP) slicer lists names next to the codes', /TK[A-Z0-9]+ – \w+/.test(await A.p.textContent('.ddpop')));
  await A.p.keyboard.press('Escape');
  await A.p.click('#tabs [data-page="customers"]'); await sleep(500);
  const cu = await A.p.evaluate(() => { const ch = Chart.getChart(document.getElementById('uTop')), cb = ch.options.scales.y.ticks.callback, labels = ch.data.labels; const shown = labels.map((l, i) => cb.call(ch.scales.y, i));
    return { renamed: shown.some((x, i) => x !== labels[i]), codes: labels.every((l) => /^TK[A-Z0-9]+$/.test(l)), head: [...document.querySelectorAll('#uTbl th')].map((t) => t.textContent).join('|') }; });
  check('Customers page: chart axes show names while clicks still filter by code; table has a name column', cu.renamed && cu.codes && /Customer name/.test(cu.head));
  const insOk = await A.p.evaluate(() => { const T = window.__T, items = T.insights(T.slice()).filter((w) => w.f && w.f.bp); return items.every((w) => !window.__T2.custName(w.f.bp[0]) || w.html.indexOf(window.__T2.custName(w.f.bp[0])) >= 0); });
  check('insights name the customer', insOk);
  await A.p.click('#tabs [data-page="data"]'); await sleep(400);
  check('Data page shows the customer master card with the match rate', /Customer master \(names and attributes\)/.test(await A.p.textContent('#page')) && /Customers found/.test(await A.p.textContent('#page')));
  await A.p.click('#tabs [data-page="analyze"]'); await A.p.click('[data-anseg="tab"][data-v="tree"]'); await sleep(400);
  check('customer attributes are Analyze splits', /RSM/.test(await A.p.evaluate(() => [...document.querySelectorAll('select[data-dtd] option')].map((o) => o.textContent).join('|'))));

  console.log('\n2h. Email Draft Builder');
  await A.p.click('#tabs [data-page="overview"]'); await sleep(300);
  await A.p.evaluate(() => localStorage.removeItem('of_eb_local'));
  await A.p.click('#btnEmail'); await A.p.waitForSelector('#ebPrev');
  const ebState = () => A.p.evaluate(() => document.getElementById('ebPrev').innerHTML + '|' + document.getElementById('ebTabs').innerHTML + '|' + document.getElementById('ebViews').textContent + '|' + document.getElementById('ebSub').value + document.getElementById('ebSub').disabled);
  const eb0 = await A.p.evaluate(() => { const c = window.__T2.ebCtx(), x = window.__ebLast(); return { sub: document.getElementById('ebSub').value, text: document.getElementById('ebPrev').innerText, words: document.getElementById('ebWords').textContent, preset: x.preset,
    cols: getComputedStyle(document.querySelector('.eb')).gridTemplateColumns.split(' ').length, a: Math.round(c.tot.a).toLocaleString('en-US'), att: (c.tot.attain * 100).toFixed(1), ful: (c.tot.fulfil * 100).toFixed(1) }; });
  check('builder opens with the Short daily preset, ticks on the left and the preview on the right', eb0.preset === 'short' && eb0.cols === 2);
  check('subject in house style', /^Order Fulfillment — \w+ MTD \(\d+–\d+ [A-Z][a-z]{2}\), .+$/.test(eb0.sub), eb0.sub);
  check('headline numbers are the dashboard’s (dispatch, attainment, fulfillment)', eb0.text.indexOf('dispatch of ' + eb0.a + ' KG') >= 0 && eb0.text.indexOf(eb0.att + '% attainment') >= 0 && eb0.text.indexOf(eb0.ful + '% fulfillment') >= 0);
  check('greeting, Orvex (HO) before Lumora (WR), signature; no NaN / undefined', /^Dear Team,/.test(eb0.text) && eb0.text.indexOf('Orvex (HO)') >= 0 && eb0.text.indexOf('Orvex (HO)') < eb0.text.indexOf('Lumora (WR)') && /Regards,\s*\n+\s*Ayoub/.test(eb0.text) && !/NaN|undefined/.test(eb0.text));
  check('word counter', /^\d+ words — short email: aim for ≤ 230 words$/.test(eb0.words), eb0.words);
  const ticks = ['subject', 'greet', 'headline', 'hl_disp', 'hl_split', 'hl_cdp', 'hl_dfc', 'hl_att', 'hl_ful', 'hl_acc', 'hl_cov', 'hl_bias', 'hl_short', 'hl_over', 'hl_lead', 'hl_proj', 'P_Orvex', 'P_Lumora', 'Orvex_metrics', 'Orvex_m_att', 'Orvex_m_cov', 'Orvex_volume', 'Orvex_drops', 'Orvex_channels', 'Orvex_category', 'Lumora_volume', 'Lumora_channels', 'n_fc', 'n_focus', 'v_trend', 'v_size', 't_ksa', 't_channel', 't_size', 'closing'];
  const dead = [];
  for (const k of ticks) { const s0 = await ebState(); await A.p.click('[data-eb="' + k + '"]'); await sleep(60); const s1 = await ebState(); await A.p.click('[data-eb="' + k + '"]'); await sleep(60); const s2 = await ebState(); if (s1 === s0 || s2 !== s0) dead.push(k); }
  check('every tick changes the preview, and back', dead.length === 0, dead.length ? 'no effect: ' + dead.join(', ') : ticks.length + ' ticks');
  check('preset switches to Custom once a tick changes', await A.p.evaluate(() => window.__ebLast().preset === 'custom'));
  await A.p.evaluate(() => { window.__T.S.settings.formulas = { attain: 'DISP / CDP' }; window.__T2.compileFormulas(); }); await A.p.click('#ebRegen'); await sleep(100);
  const fx = await A.p.evaluate(() => { const c = window.__T2.ebCtx(); return { cov: (c.tot.a / c.tot.cdp * 100).toFixed(1), text: document.getElementById('ebPrev').innerText }; });
  check('custom formulas (Formulas page) flow into the email', fx.text.indexOf(fx.cov + '% attainment') >= 0, fx.cov + '% attainment');
  await A.p.evaluate(() => { window.__T.S.settings.formulas = {}; window.__T2.compileFormulas(); }); await A.p.click('#ebRegen'); await sleep(100);
  await A.p.check('input[name="ebPre"][value="month"]'); await sleep(300);
  const me = await A.p.evaluate(() => ({ text: document.getElementById('ebPrev').innerText, tabs: document.getElementById('ebTabs').innerText, focus: document.querySelector('[data-eb="n_focus"]').checked }));
  check('Month-end preset: focus points, forecast note and the tables', me.focus && /Focus points for next month:/.test(me.text) && /Forecast note:/.test(me.text) && /Channel performance/.test(me.tabs) && /size performance/.test(me.tabs));
  A.p.once('dialog', (d) => d.accept('My month-end'));
  await A.p.click('#modalRoot .mfoot .btn >> text=Save as preset'); await sleep(300);
  check('Save as preset adds a named preset', await A.p.evaluate(() => { const r = document.querySelector('input[name="ebPre"][value="saved:My month-end"]'); return !!r && r.checked; }));
  await A.p.click('#modalRoot [data-close]'); await sleep(200); await A.p.click('#btnEmail'); await A.p.waitForSelector('#ebPrev');
  check('reopening restores the last selection (saved preset)', await A.p.evaluate(() => window.__ebLast().preset === 'saved:My month-end' && document.querySelector('[data-eb="n_focus"]').checked));
  await A.p.check('input[name="ebPre"][value="short"]'); await sleep(200); await A.p.uncheck('[data-eb="v_summary"]'); await sleep(150);
  let [dlW] = await Promise.all([A.p.waitForEvent('download', { timeout: 120000 }), A.p.click('#modalRoot .mfoot .btn.pri')]);
  const docxPath = path.join(TMP, dlW.suggestedFilename()); await dlW.saveAs(docxPath);
  const pyChk = "import zipfile,sys,re\nfrom xml.dom import minidom\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nfor n in z.namelist():\n  if n.endswith('.xml') or n.endswith('.rels'): minidom.parseString(z.read(n))\nd=z.read('word/document.xml').decode()\nprint(len([n for n in z.namelist() if n.startswith('word/media/')]),len(re.findall(r'Figure \\d+ — ',d)),'Dear Team' in d,'Subject: ' in d,'PAGE' in z.read('word/footer1.xml').decode(),'numId w:val=\"1\"' in d)";
  const pyOut = execFileSync('python3', ['-I', '-c', pyChk, docxPath]).toString().trim();
  check('Word file is valid OOXML: logo + email on page 1, one captioned figure per view, real bullets, page-numbered footer', pyOut === '3 2 True True True True' && /^Email_Draft_\w+_MTD_[A-Z][a-z]{2}\d+\.docx$/.test(dlW.suggestedFilename()), pyOut + ' · ' + dlW.suggestedFilename());
  let [dlE] = await Promise.all([A.p.waitForEvent('download', { timeout: 120000 }), A.p.click('#modalRoot .mfoot .btn >> text=Open in Outlook (.eml)')]);
  const emlPath = path.join(TMP, 'draft.eml'); await dlE.saveAs(emlPath); const eml = fs.readFileSync(emlPath, 'utf8');
  check('.eml has X-Unsent: 1 and one inline (CID) image per view', /\r\nX-Unsent: 1\r\n/.test(eml) && (eml.match(/Content-ID: <view\d+>/g) || []).length === 2 && /Content-ID: <takween_logo>/.test(eml));
  await A.p.click('#modalRoot [data-close]'); await sleep(200);
  await A.p.selectOption('#optTheme', 'abyss'); await A.p.setViewportSize({ width: 412, height: 860 }); await sleep(300);
  await A.p.click('#btnEmail'); await A.p.waitForSelector('#ebPrev');
  check('phone width (412 px) in Dune: the builder stacks into one column', await A.p.evaluate(() => getComputedStyle(document.querySelector('.eb')).gridTemplateColumns.split(' ').length === 1));
  await A.p.click('#modalRoot [data-close]'); await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(200);

  console.log('\n2i. Dune — banknote theme: mid-tone background, parchment cards in an engraved frame, 3-tier Overview, motion');
  await A.p.click('#tabs [data-page="size"]'); await sleep(300); await A.p.click('#tabs [data-page="overview"]'); await sleep(60);
  const ent = await A.p.evaluate(() => { const els = [...document.querySelectorAll('#page .ab-in')]; return { n: els.length, i: els.slice(0, 4).map((e) => e.style.getPropertyValue('--i')).join(), anim: els[0] ? getComputedStyle(els[0]).animationName : '' }; });
  check('opening a page: cards slide in with a staggered delay', ent.n >= 8 && ent.i === '0,1,2,3' && ent.anim === 'abUp', ent.n + ' cards · --i ' + ent.i);
  await sleep(1600);
  const ab = await A.p.evaluate(() => { const cs = getComputedStyle(document.documentElement), b = getComputedStyle(document.body), v = (n) => cs.getPropertyValue(n).trim().toUpperCase();
    const pinks = ['#F5B8FF', '#FDE9FF', '#FAD1FF', '#C99BD6', '#A02B93'], vars = ['--orvex', '--lumo', '--m-disp', '--m-cdp', '--m-dfc', '--m-mfc', '--accent', '--phosphor', '--brand', '--teal'].map(v);
    return { bg: b.backgroundColor, img: b.backgroundImage, font: b.fontFamily, inter: document.fonts.check('16px Inter'), vars, pink: vars.some((x) => pinks.indexOf(x) >= 0), reel: !!document.getElementById('btnReel'),
      pulse: getComputedStyle(document.getElementById('livePulse')).display, card: getComputedStyle(document.querySelector('.cc-card')).backgroundImage, frame: getComputedStyle(document.querySelector('.cc-card')).borderImageSource,
      opt: document.querySelector('#optTheme option[value="abyss"]').textContent, bw: getComputedStyle(document.querySelector('.cc-card')).borderTopWidth, palm: getComputedStyle(document.querySelector('.cc-hero .cc-palm')).backgroundImage.slice(0, 40), serial: !!document.querySelector('.cc-serial'), corp: (() => { const i = document.querySelector('#page > img.corplogo'); if (!i) return ''; const r = i.getBoundingClientRect(), pg = document.getElementById('page').getBoundingClientRect(); return (i.src.indexOf('data:image/jpeg') === 0 && Math.abs(r.right - pg.right) < 12 && r.top - pg.top < 12) ? 'corner' : 'misplaced'; })(),
      oval: !!document.querySelector('.cc-hero .cc-oval') }; });
  check('the theme is called Dune in the Theme menu', ab.opt === 'Dune', ab.opt);
  check('mid-tone sage background (#66756F, between dark and light) with a soft gradient and guilloche engraving', ab.bg === 'rgb(102, 117, 111)' && /gradient/.test(ab.img) && /svg/.test(ab.img), ab.bg);
  check('no pink; the validated banknote palette (Dispatch #1A63A8, CDP #4F8A2B)', !ab.pink && ab.vars[2] === '#1A63A8' && ab.vars[3] === '#4F8A2B', ab.vars.join(' '));
  check('parchment cards with a plain hairline (no engraved frame) and the embedded Inter font', /gradient/.test(ab.card) && ab.frame === 'none' && /Inter/.test(ab.font) && ab.inter, ab.frame.slice(0, 40));
  check('hero carries the palm watermark and guilloche oval — no serial number on the vignette', /data:image\/jpeg;base64,\/9j/.test(ab.palm) && ab.oval && !ab.serial);
  check('Takween corporate logo in the top-right corner of the page (Dune)', ab.corp === 'corner', ab.corp);
  const tr = await A.p.evaluate(() => ({ att: !!document.querySelector('#ccTrend path.cc-att'), lbl: document.querySelectorAll('#ccTrend .cc-lbls text').length, ax: [...document.querySelectorAll('#ccTrend text')].some((t) => t.textContent === '100%'), leg: /Cumulative attainment/.test(document.getElementById('ccLeg').textContent) }));
  check('Dune trend: attainment line on a right-hand % axis and value labels, as on the other themes', tr.att && tr.ax && tr.leg && tr.lbl >= 3, JSON.stringify(tr));
  await A.p.click('[data-ccatt]'); await A.p.click('[data-cclbl]'); await sleep(200);
  check('the Attainment line and Labels switches turn them off (and are remembered)', await A.p.evaluate(() => !document.querySelector('#ccTrend path.cc-att') && !document.querySelector('#ccTrend .cc-lbls') && localStorage.getItem('of_ov_att_ccTrend') === 'false'));
  await A.p.click('[data-ccatt]'); await A.p.click('[data-cclbl]'); await sleep(200);
  check('showreel removed; live pulse dot shown in the header', !ab.reel && ab.pulse !== 'none' && !/Showreel|srDraw/.test(fs.readFileSync(APP, 'utf8')));
  const hero = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows); const big = document.querySelector('.cc-big').firstChild.nodeValue, spark = document.querySelector('.cc-spark path[data-draw]');
    return { big, exp: Math.round(m.a).toLocaleString('en-US'), badge: (document.querySelector('.cc-badge') || {}).textContent || '', dash: spark && spark.style.strokeDasharray, off: spark && spark.style.strokeDashoffset }; });
  check('tier 1: hero dispatched volume with a change badge and a sparkline that has drawn in', hero.big === hero.exp && /^[▲▼] [+−]\d+\.\d%$/.test(hero.badge) && /\d/.test(hero.dash) && parseFloat(hero.off) === 0, hero.big + ' KG · ' + hero.badge);
  const rings = await A.p.evaluate(() => [...document.querySelectorAll('.cc-ring')].map((c) => Math.abs(parseFloat(c.style.strokeDashoffset) - parseFloat(c.getAttribute('data-ring'))) < 0.5));
  check('tier 2: three progress rings drawn to their values', rings.length === 3 && rings.every(Boolean));
  await A.p.hover('.cc-ri[data-k="attain"]'); await sleep(150);
  const rh = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows); return { k: document.getElementById('ccRk').textContent, v: document.getElementById('ccRv').textContent, exp: (m.attain * 100).toFixed(1) + '%', hov: document.querySelector('.cc-rings').classList.contains('hov') }; });
  check('hovering a ring legend highlights that ring and shows its value in the centre', rh.k === 'Attainment' && rh.v === rh.exp && rh.hov, rh.v);
  const trendRect = await A.p.$('#ccTrend svg rect[fill="transparent"]'); await trendRect.scrollIntoViewIfNeeded(); await sleep(200); const box = await trendRect.boundingBox(); await A.p.mouse.move(box.x + box.width * 0.4, box.y + box.height / 2); await sleep(400); // a hover needs the chart in the viewport, whatever sits above it
  const tip = await A.p.evaluate(() => { const t = document.querySelector('.cc-tip'); return { o: getComputedStyle(t).opacity, txt: t.textContent, paths: document.querySelectorAll('#ccTrend path').length }; });
  check('spline/area trend with a hover read-out', tip.paths >= 3 && +tip.o > 0.5 && /Dispatch/.test(tip.txt) && /Daily FC/.test(tip.txt), 'opacity ' + tip.o + ' · ' + tip.paths + ' paths · ' + tip.txt.slice(0, 40));
  const t3 = await A.p.evaluate(() => ({ cards: document.querySelectorAll('.cc-kpis .cc-card').length, rows: document.querySelectorAll('.cc-act tbody tr').length, pills: document.querySelectorAll('.cc-act .pill').length, names: [...document.querySelectorAll('.cc-act tbody td:nth-child(2)')].some((td) => /[a-z]/.test(td.textContent)) }));
  check('tier 3: four metric cards and a recent-activity table with status pills and customer names', t3.cards === 4 && t3.rows >= 4 && t3.pills === t3.rows && t3.names, t3.rows + ' rows');
  await A.p.hover('.cc-kpis .cc-card'); await sleep(400);
  const lift = await A.p.evaluate(() => { const c = document.querySelector('.cc-kpis .cc-card'), s = getComputedStyle(c); return { tf: s.transform, bs: s.boxShadow }; });
  check('hovering a card lifts it 4 px with a gold glow', /matrix\(1, 0, 0, 1, 0, -4\)/.test(lift.tf) && /201, 162, 74/.test(lift.bs), lift.tf);
  await A.p.hover('.cc-act tbody tr:nth-child(2) td:nth-child(5)'); await sleep(250);
  check('hovering a table row tints it gold', await A.p.evaluate(() => getComputedStyle(document.querySelector('.cc-act tbody tr:nth-child(2) td:nth-child(5)')).backgroundColor === 'rgba(176, 141, 87, 0.16)'));
  await A.p.emulateMedia({ reducedMotion: 'reduce' }); await A.p.click('#tabs [data-page="size"]'); await sleep(200); await A.p.click('#tabs [data-page="overview"]'); await sleep(60);
  check('reduced motion: no entrance animation, rings and lines are simply drawn', await A.p.evaluate(() => document.querySelectorAll('#page .ab-in').length === 0 && [...document.querySelectorAll('.cc-ring')].every((c) => Math.abs(parseFloat(c.style.strokeDashoffset) - parseFloat(c.getAttribute('data-ring'))) < 0.5)));
  await A.p.emulateMedia({ reducedMotion: 'no-preference' });
  await A.p.click('.cc-act tbody tr:first-child'); await sleep(400);
  check('clicking an activity row filters to that customer', await A.p.evaluate(() => window.__T.S.page === 'customers' && window.__T.S.f.bp.length === 1));
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await A.p.click('#tabs [data-page="overview"]'); await sleep(200);
  await A.p.selectOption('#optTheme', 'light'); await sleep(400);
  check('Takween corporate logo in the page corner in the Light theme too', await A.p.evaluate(() => { const i = document.querySelector('#page > img.corplogo'); return !!i && i.offsetParent !== null && i.src === document.querySelector('.login .brandtile img, #page > img.corplogo').src; }));
  check('Light theme keeps the corporate Overview (no Dune layout, no pulse)', await A.p.evaluate(() => !document.querySelector('#page .cc') && !!document.querySelector('#page > .kpis') && getComputedStyle(document.getElementById('livePulse')).display === 'none'));
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(500);
  check('Harvest Plan bar is amber, not pink', await A.p.evaluate(() => Chart.getChart(document.getElementById('hvA0')).data.datasets.find((d) => d.label === 'ABW').backgroundColor[0] === '#D97706'));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(200);
  check('no console errors after the new features', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  await A.p.evaluate(() => { window.__T.S.settings.abyssAllowed = false; }); // shared next: users of that copy may not use Dune

  console.log('\n2j. Clickable metrics — the full data behind every figure');
  await A.p.click('#tabs [data-page="overview"]'); await sleep(400);
  const dk = await A.p.evaluate(() => [...document.querySelectorAll('#page .kpi.drill')].map((e) => e.querySelector('.k').textContent));
  check('every KPI card on the Overview is clickable', dk.length === 9 && dk.indexOf('Fulfillment') >= 0 && dk.indexOf('Shortfall / oversupply') >= 0, dk.join('|'));
  await A.p.click('#page .kpi.drill:has-text("Fulfillment")'); await A.p.waitForSelector('.drmodal'); await sleep(300);
  const d1 = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows); return { title: document.querySelector('.drmodal h3').textContent, big: document.querySelector('.dr-big').textContent, exp: (m.fulfil * 100).toFixed(1) + '%', how: document.querySelector('.dr-how').textContent,
    rows: document.querySelectorAll('.drmodal .dr-tbl tbody tr').length, prods: new Set(T.S.rows.map((r) => r.p)).size, chart: !!document.querySelector('.drmodal .drchart canvas') }; });
  check('clicking Fulfillment opens its full data: value, formula, chart and a product breakdown', d1.title === 'Fulfillment — full data' && d1.big === d1.exp && /Fulfillment = /.test(d1.how) && d1.rows === d1.prods && d1.chart, d1.big + ' · ' + d1.rows + ' rows');
  await A.p.click('.drmodal [data-drk="a"]'); await A.p.click('.drmodal [data-drdim="ch"]'); await sleep(200);
  const d2 = await A.p.evaluate(() => { const T = window.__T, sl = T.slice(), by = {}; sl.rows.forEach((r) => { by[r.ch] = (by[r.ch] || 0) + r.a; }); const top = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
    const tr = document.querySelector('.drmodal .dr-tbl tbody tr'); return { title: document.querySelector('.drmodal h3').textContent, first: tr.children[0].textContent, val: tr.children[1].textContent, top, exp: Math.round(by[top]).toLocaleString('en-US') }; });
  check('switching to Dispatch by channel: largest channel first with its exact KG', d2.title === 'Dispatch — full data' && d2.first === d2.top && d2.val === d2.exp, d2.first + ' ' + d2.val);
  await A.p.click('.drmodal [data-drdim="rows"]'); await sleep(200);
  const d3 = await A.p.evaluate(() => { const T = window.__T; return { txt: document.querySelector('.drmodal .tbar .vnote').textContent, exp: T.slice().rows.filter((r) => r.k === 'a').length }; });
  check('Rows shows every underlying dispatch row', parseInt(d3.txt.replace(/,/g, ''), 10) === d3.exp, d3.txt);
  await A.p.click('.drmodal [data-drdim="d"]'); await sleep(200);
  [dl] = await Promise.all([A.p.waitForEvent('download'), A.p.click('.drmodal .btn:has-text("Download CSV")')]);
  const dcsv = fs.readFileSync(await dl.path(), 'utf8').replace(/^﻿/, '').split(/\r\n/);
  check('Download CSV gives the breakdown on screen (by day)', /^Day,Dispatch,Share/.test(dcsv[0]) && dcsv.length > 10 && dl.suggestedFilename() === 'Order_Fulfillment_Dispatch_by_d.csv', dcsv[0].slice(0, 40) + ' · ' + dcsv.length + ' lines');
  [dl] = await Promise.all([A.p.waitForEvent('download'), A.p.click('.drmodal .btn:has-text("Download Excel")')]);
  const dwb = XLSX.read(fs.readFileSync(await dl.path()));
  check('Download Excel has every breakdown and the rows', ['About', 'Product', 'Channel', 'Customer (BP)', 'Day', 'Week', 'Rows'].every((n) => dwb.SheetNames.indexOf(n) >= 0), dwb.SheetNames.join(','));
  await A.p.click('.drmodal [data-drdim="p"]'); await sleep(150); await A.p.click('.drmodal .dr-tbl tbody tr:first-child'); await sleep(300);
  check('clicking a breakdown row filters the dashboard and closes the dialog', await A.p.evaluate(() => window.__T.S.f.p.length === 1 && !document.querySelector('.drmodal')));
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(300);
  await A.p.focus('#page .kpi.drill >> nth=0'); await A.p.keyboard.press('Enter'); await sleep(250);
  const kb = await A.p.evaluate(() => (document.querySelector('.drmodal h3') || {}).textContent); await A.p.keyboard.press('Escape'); await sleep(150);
  check('keyboard: Enter on a metric opens it, Escape closes', kb === 'Dispatch — full data' && !(await A.p.$('.drmodal')), kb);
  await A.p.click('#tabs [data-page="summary"]'); await sleep(500);
  await A.p.click('.sumside tbody tr.drill:has-text("Dispatch")'); await A.p.waitForSelector('.drmodal'); await sleep(200);
  const d4 = await A.p.evaluate(() => { const T = window.__T, P = document.querySelector('.drmodal .dr-lbl').textContent.split('Product: ')[1], m = T.agg(T.slice().rows.filter((r) => r.p === P)); return { lbl: document.querySelector('.drmodal .dr-lbl').textContent, big: document.querySelector('.dr-big').firstChild.textContent, exp: Math.round(m.a).toLocaleString('en-US'), on: document.querySelector('.drmodal [data-drdim="s"]').classList.contains('on') }; });
  check('Summary side panel: a line opens that product’s data, by size', /Product: /.test(d4.lbl) && d4.big === d4.exp && d4.on, d4.lbl + ' ' + d4.big);
  await A.p.click('.drmodal [data-close]'); await sleep(150);
  const d4s = await A.p.evaluate(() => [...document.querySelectorAll('.sumside tbody tr:not(.sec)')].filter((r) => /^(Shortfalls|Oversupply)$/.test((r.cells[0] || {}).textContent)).map((r) => r.cells[0].textContent + ':' + r.classList.contains('drill')));
  check('Summary side panel: the renamed “Shortfalls” line still opens its data (the drill finds a line by its label)', d4s.length >= 2 && d4s.some((x) => /^Shortfalls:/.test(x)) && d4s.every((x) => /:true$/.test(x)), d4s.join(','));

  console.log('\n2k. Custom screenshots — one or several charts and tables');
  await A.p.click('#tabs [data-page="size"]'); await sleep(700);
  check('every chart and table has a camera button (not drawn into images)', await A.p.evaluate(() => { const v = [...document.querySelectorAll('#page section.v')].filter((s) => s.querySelector('canvas,table')); return v.length > 0 && v.every((s) => s.querySelector('.vshot[data-html2canvas-ignore]')); }));
  await A.p.click('#btnShot'); await A.p.click('#shotPick'); await A.p.waitForSelector('.spgrid');
  const spk = await A.p.evaluate(() => [...document.querySelectorAll('[data-spk]')].map((c) => c.getAttribute('data-spk')));
  check('Charts & tables… lists the page’s visuals', spk.length >= 4, spk.length + ' visuals');
  await A.p.click('#spNone'); await A.p.check('[data-spk="' + spk[0] + '"]'); await A.p.check('[data-spk="' + spk[1] + '"]'); await A.p.check('input[name=spMode][value="stack"]'); await A.p.check('input[name=spCols][value="1"]');
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]);
  const png = fs.readFileSync(await dl.path()), pw = png.readUInt32BE(16), ph = png.readUInt32BE(20);
  check('two visuals stacked into one PNG under the logo header', png.slice(1, 4).toString() === 'PNG' && /_2_visuals\.png$/.test(dl.suggestedFilename()) && ph > pw * 0.6, dl.suggestedFilename() + ' ' + pw + '×' + ph);
  await sleep(500); await A.p.click('#btnShot'); await A.p.click('#shotPick'); await A.p.waitForSelector('.spgrid');
  check('the choice is remembered for the page', await A.p.evaluate((k) => document.querySelectorAll('[data-spk]:checked').length === 2 && document.querySelector('[data-spk="' + k + '"]').checked, spk[1]));
  await A.p.check('[data-spk="' + spk[2] + '"]'); await A.p.check('input[name=spMode][value="separate"]');
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]);
  const zb = fs.readFileSync(await dl.path()); let zn = 0; for (let i = zb.indexOf(Buffer.from([0x50, 0x4b, 3, 4])); i >= 0; i = zb.indexOf(Buffer.from([0x50, 0x4b, 3, 4]), i + 4)) zn++;
  check('separate images: one PNG per visual in a .zip', /_visuals\.zip$/.test(dl.suggestedFilename()) && zn === 3 && zb.indexOf('01_') > 0, zn + ' files');
  await sleep(500);
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#page section.v .vshot >> nth=0')]);
  check('camera button: one-click image of that visual', /\.png$/.test(dl.suggestedFilename()) && fs.readFileSync(await dl.path()).slice(1, 4).toString() === 'PNG', dl.suggestedFilename());
  await sleep(400);


  console.log('\n2m. Dune boardroom toolkit');
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(300); await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  check('the Overview ends with the Boardroom toolkit (9 tools)', await A.p.evaluate(() => !!document.querySelector('.cc-tk') && document.querySelectorAll('.cc-tk [data-anseg="tktab"]').length === 9));
  await A.p.click('[data-anseg="tktab"][data-v="brief"]'); await sleep(400);
  const q_tb = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows), b = document.querySelector('.cc-tk .tk-body'); return { scqa: b.querySelectorAll('.tk-scqa > div').length, pillars: b.querySelectorAll('.tk-pyr > div').length, gov: b.querySelector('.tk-gov').textContent.length, kg: b.querySelector('.tk-scqa p').textContent.indexOf(Math.round(m.a).toLocaleString('en-US')) >= 0 }; });
  check('executive brief: SCQA, a governing thought and three evidenced pillars from the loaded numbers', q_tb.scqa === 4 && q_tb.pillars === 3 && q_tb.gov > 20 && q_tb.kg, JSON.stringify(q_tb));
  await A.p.click('[data-anseg="tktab"][data-v="pareto"]'); await sleep(900);
  const q_tp = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows, by = {}; rows.forEach((r) => { if (r.bp && r.bp !== '(none)') { const g = (by[r.bp] = by[r.bp] || []); g.push(r); } });
    const sh = Object.keys(by).map((k) => -T.agg(by[k]).short).filter((v) => v > 0).sort((a, b) => b - a), tot = sh.reduce((a, b) => a + b, 0); let c = 0, n = 0; for (const v of sh) { c += v; n++; if (c >= 0.8 * tot) break; }
    return { shown: document.querySelector('.cc-tk .tk-stat b').textContent, exp: n + ' of ' + Object.keys(by).filter((k) => { const m = T.agg(by[k]); return m.f > 0 || m.a > 0; }).length, chart: !!Chart.getChart(document.getElementById('tkPareto')) }; });
  check('Pareto 80/20: the N-of-M customers behind 80 % of the shortfall, with a bar + cumulative chart', q_tp.shown === q_tp.exp && q_tp.chart, q_tp.shown + ' vs ' + q_tp.exp);
  await A.p.click('[data-anseg="tktab"][data-v="matrix"]'); await sleep(900);
  const q_tm = await A.p.evaluate(() => { const b = document.querySelector('.cc-tk .tk-body'), ch = Chart.getChart(document.getElementById('tkMatrix')); return { ds: ch ? ch.data.datasets.length : 0, labels: ch ? ch.data.datasets.map((d) => d.label).join(',') : '', rows: b.querySelectorAll('tbody tr').length, txt: b.querySelector('.tk-stat b').textContent }; });
  check('priority matrix: four quadrants (fix first / protect / monitor / maintain) with the fix-first list', q_tm.ds === 4 && /Fix first,Protect,Monitor,Maintain/.test(q_tm.labels), q_tm.labels + ' · ' + q_tm.txt);
  await A.p.click('[data-anseg="tktab"][data-v="bridge"]'); await sleep(900);
  const q_tbr = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows), ch = Chart.getChart(document.getElementById('tkBridge')), d = ch.data.datasets[0].data; return { first: d[0][1], last: d[d.length - 1][1], f: Math.round(m.f), a: Math.round(m.a), n: d.length }; });
  check('plan-to-actual bridge starts at Daily FC and ends at Dispatch', q_tbr.first === q_tbr.f && q_tbr.last === q_tbr.a && q_tbr.n >= 3, JSON.stringify(q_tbr));
  await A.p.click('[data-anseg="tktab"][data-v="levers"]'); await sleep(500);
  const q_tl = await A.p.evaluate(() => { const rows = [...document.querySelectorAll('.cc-tk tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)); const pct = (s) => parseFloat(s); return { n: rows.length, today: pct(rows[0][3]), one: pct(rows[1][3]), all: pct(rows[rows.length - 1][3]), up: rows.slice(1).every((r) => pct(r[3]) >= pct(rows[0][3]) - 0.05) }; });
  check('levers: serving the largest gaps never lowers fulfillment and the full lever reaches the highest', q_tl.n === 7 && q_tl.up && q_tl.all >= q_tl.one, JSON.stringify(q_tl));

  console.log('\n2m+. Dune problem-solving tools (issue tree, hypotheses, five whys, actions)');
  await A.p.click('[data-anseg="tktab"][data-v="tree"]'); await sleep(700);
  const q_it = await A.p.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows), X = window.__T2.csTree(window.__T2.tkFacts(T.slice())), n = (s) => Math.round(parseFloat(String(s).replace(/[^0-9.]/g, '')));
    const sumOk = (nd) => !nd.kids || !nd.kids.length || (Math.abs(nd.kids.reduce((a, k) => a + k.v, 0) - nd.v) < 0.5 && nd.kids.every(sumOk));
    return { root: n(document.querySelector('.itr-box.root b').textContent), dev: Math.round(m.V.DEV_AF), sh: Math.round(X.sh.v), short: Math.round(-m.short), ov: Math.round(X.ov.v), over: Math.round(m.over), adds: sumOk(X.root), mece: !!document.querySelector('.itr-mece.ok'), hot: document.querySelectorAll('.itr-box.hot').length, leaves: document.querySelectorAll('.itr-box.leaf').length }; });
  check('issue tree is MECE: shortfall + oversupply = the deviation the fulfillment formula uses, and every level adds up', q_it.root === q_it.dev && q_it.sh === q_it.short && q_it.ov === q_it.over && q_it.adds && q_it.mece, JSON.stringify(q_it));
  check('issue tree shades one path (largest branch at each level) down to the cells', q_it.hot >= 2 && q_it.hot <= 3 && q_it.leaves >= 2, JSON.stringify(q_it));
  const q_itc = await A.p.evaluate(() => { const b = document.querySelector('.itr-box.click'), k = b.getAttribute('data-itcell'); b.click(); const f = window.__T.S.f; return { k, p: (f.p || [])[0], s: (f.s || [])[0] }; });
  check('clicking a cell in the tree filters the dashboard to it', q_itc.k === q_itc.p + '|' + q_itc.s, JSON.stringify(q_itc));
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], s: [] })); await sleep(900);
  await A.p.click('[data-anseg="tktab"][data-v="hyp"]'); await sleep(700);
  const q_hy = await A.p.evaluate(() => { const d = [...document.querySelectorAll('.cc-tk details.hy')]; return { n: d.length, ctrl: d.every((x) => x.querySelectorAll('tr.hy-ctrl').length === 1), verdict: d.every((x) => !!x.querySelector('summary .hy-v')), open: d.filter((x) => x.open).length }; });
  check('hypotheses: six falsifiable statements, each with one control row and a verdict', q_hy.n === 6 && q_hy.ctrl && q_hy.verdict && q_hy.open === 1, JSON.stringify(q_hy));
  const q_hv = await A.p.evaluate(() => { const V = window.__T2.csVerdict, r = (ok, ctrl) => ({ ok, ctrl: !!ctrl }); return [V({ rows: [r(true), r(true), r(true, 1)] }).v, V({ rows: [r(true), r(true), r(false, 1)] }).v, V({ rows: [r(true), r(false), r(true, 1)] }).v, V({ rows: [r(false), r(false), r(true, 1)] }).v, V({ rows: [r(null), r(null, 1)] }).v].join(','); });
  check('verdicts: all match = supported; a failed control row overrides the others; no data = not testable', q_hv === 'yes,ctrl,part,no,na', q_hv);
  const q_hc = await A.p.evaluate(() => { const T = window.__T, F = window.__T2.tkFacts(T.slice()), R = window.__T2.csHyps(F), h1 = R.H[0], m = T.agg(T.slice().rows); return { bias: h1.rows[0].ok === (m.bias > 0.05), acc: h1.rows[1].ok === (m.fcacc < 0.85) }; });
  check('hypothesis rows test the same measures as every page (bias, FC accuracy)', q_hc.bias && q_hc.acc, JSON.stringify(q_hc));
  await A.p.click('[data-anseg="tktab"][data-v="whys"]'); await sleep(700);
  const q_wy = await A.p.evaluate(() => ({ data: document.querySelectorAll('.cc-tk ol.wy > li:not(.team)').length, team: document.querySelectorAll('.cc-tk ol.wy > li.team textarea').length, root: !!document.querySelector('.cc-tk .wy-root textarea') }));
  check('five whys: four levels answered from the data, the fifth and the root cause by the team', q_wy.data === 4 && q_wy.team === 1 && q_wy.root, JSON.stringify(q_wy));
  await A.p.fill('.cc-tk .wy-root textarea', 'Harvest schedule is not linked to the daily forecast'); await sleep(200);
  await A.p.click('[data-anseg="tktab"][data-v="tree"]'); await sleep(500); await A.p.click('[data-anseg="tktab"][data-v="whys"]'); await sleep(500);
  check('the root cause is kept in this browser for this period and slicers', await A.p.evaluate(() => document.querySelector('.cc-tk .wy-root textarea').value === 'Harvest schedule is not linked to the daily forecast'));
  await A.p.click('[data-anseg="tktab"][data-v="actions"]'); await sleep(700);
  const q_sw = await A.p.evaluate(() => { const b = [...document.querySelectorAll('.cc-tk .sw-b')]; return { n: b.length, pri: b.every((x) => [...x.querySelectorAll('dt')].map((d) => d.textContent).join(',') === 'Process,Result,Insight'), ready: b.every((x) => x.querySelector('.sw-ok.ok')) }; });
  check('actions: so-what blocks with Process, Result and Insight, each with an owner and a date', q_sw.n >= 3 && q_sw.pri && q_sw.ready, JSON.stringify(q_sw));
  await A.p.fill('.cc-tk .sw-b input[data-sw="owner"]', ''); await A.p.dispatchEvent('.cc-tk .sw-b input[data-sw="owner"]', 'change'); await sleep(200);
  check('an action with no owner fails the assignability test', await A.p.evaluate(() => !!document.querySelector('.cc-tk .sw-b .sw-ok.no')));
  await A.p.fill('.cc-tk .sw-b input[data-sw="owner"]', 'Dispatch lead'); await A.p.dispatchEvent('.cc-tk .sw-b input[data-sw="owner"]', 'change'); await sleep(200);
  await A.p.click('[data-anseg="tktab"][data-v="levers"]'); await sleep(400); await A.p.click('[data-anseg="tktab"][data-v="actions"]'); await sleep(500);
  check('owners are kept between visits', await A.p.evaluate(() => document.querySelector('.cc-tk .sw-b input[data-sw="owner"]').value === 'Dispatch lead'));
  const q_at = [];
  for (const t of ['tree', 'hyp', 'whys', 'pareto', 'matrix', 'bridge', 'levers', 'actions']) { await A.p.click('[data-anseg="tktab"][data-v="' + t + '"]'); await sleep(500); q_at.push(await A.p.evaluate(() => { const a = document.querySelector('.cc-tk .tk-action'), z = document.querySelector('.cc-tk .tk-z'); return a && a.textContent.length > 20 && z && z.textContent.length > 5 ? 1 : 0; })); }
  check('every exhibit leads with an action title and names its comparison type', q_at.every((x) => x === 1), q_at.join(''));
  await A.p.setViewportSize({ width: 412, height: 900 }); await sleep(600);
  const q_mob = [];
  for (const t of ['tree', 'hyp', 'whys', 'actions']) { await A.p.click('[data-anseg="tktab"][data-v="' + t + '"]'); await sleep(500); q_mob.push(await A.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 ? 1 : 0)); }
  check('guard rail: the new tools fit a 412 px phone with no sideways scroll', q_mob.every((x) => x === 1), q_mob.join(''));
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(400);
  check('dune status text keeps 4.5:1 on the parchment (warning text is not the fill colour)', await A.p.evaluate(() => { const c = getComputedStyle(document.documentElement).getPropertyValue('--warn-ink').trim(); return c.toUpperCase() === '#85561A'; }));
  check('no console errors in the problem-solving tools', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  await A.p.click('[data-anseg="tktab"][data-v="brief"]'); await A.p.selectOption('#optTheme', 'light'); await sleep(300);

  console.log('\n2n. Dark theme carries the corporate design');
  await A.p.selectOption('#optTheme', 'dark'); await sleep(400); await A.p.click('#tabs [data-page="size"]'); await sleep(600);
  const q_dk = await A.p.evaluate(() => { const r = document.getElementById('report'), b = getComputedStyle(r, '::before'); return { tpl: r.getAttribute('data-tpl'), art: /data:image/.test(b.backgroundImage), filt: /invert/.test(b.filter), own: getComputedStyle(r).backgroundImage, z: getComputedStyle(document.getElementById('page')).zIndex }; });
  check('Dark: the template art is painted (recoloured) behind the page; the page sits above it', q_dk.art && q_dk.filt && q_dk.own === 'none' && q_dk.z === '1', JSON.stringify(q_dk));
  await A.p.selectOption('#optTheme', 'light'); await sleep(300);
  check('Light: the template art is still the page background', await A.p.evaluate(() => /data:image/.test(getComputedStyle(document.getElementById('report')).backgroundImage)));

  console.log('\n2o. Ask the data — narrative answers in bullets');
  await A.p.click('#tabs [data-page="analyze"]'); await sleep(300); await A.p.click('[data-anseg="tab"][data-v="ask"]'); await sleep(300);
  const q_askB = async (q) => { await A.p.fill('#askQ', q); await A.p.press('#askQ', 'Enter'); await sleep(500); return A.p.evaluate(() => { const a = window.__T.S.an.ask[0], c = document.querySelectorAll('#page section.v')[1]; return { brief: !!a.brief, n: (a.bullets || []).length, applied: a.applied.join('|'), li: c ? c.querySelectorAll('ul.askb li').length : 0, txt: c ? c.querySelector('ul.askb').innerText : '', copy: c && !!c.querySelector('[data-askcopy]') }; }); };
  let q_ab1 = await q_askB('give me highlights for last 3 days');
  check('"highlights for last 3 days" → a 3-day brief in bullets, not a line of metrics', q_ab1.brief && q_ab1.n >= 3 && q_ab1.li === q_ab1.n && /dates/.test(q_ab1.applied) && /Dispatched/.test(q_ab1.txt) && /Fulfillment/.test(q_ab1.txt) && q_ab1.copy, q_ab1.applied + ' · ' + q_ab1.n + ' bullets');
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(200);
  q_ab1 = await q_askB('last week 3 major points in bullets');
  check('"last week 3 major points in bullets" → exactly 3 bullets for last week', q_ab1.brief && q_ab1.n === 3 && q_ab1.li === 3, q_ab1.n + ' · ' + q_ab1.applied);
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(200);
  q_ab1 = await q_askB('shortage by channel in bullets');
  check('a measure question "in bullets" keeps its table and lists the rows as bullets', !q_ab1.brief && q_ab1.li > 1 && /shortfall/i.test(q_ab1.txt), q_ab1.li + ' bullets');
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(200);
  q_ab1 = await q_askB('summary of september');
  check('month names and "summary" are understood', q_ab1.brief && /Sep 1/.test(q_ab1.applied), q_ab1.applied);
  await A.p.click('#chips [data-x="all"]').catch(() => {}); await sleep(200);
  await A.p.click('#tabs [data-page="overview"]'); await sleep(600);
  const q_esc0 = await A.p.evaluate(() => ({ page: window.__T.S.page, theme: document.documentElement.getAttribute('data-theme'), kpi: document.querySelectorAll('#page .kpi').length, drill: document.querySelectorAll('#page .drill').length, rows: window.__T.slice().rows.length }));
  let q_esc = false; if (q_esc0.drill) { await A.p.click('#page .drill >> nth=0'); await sleep(400); const dim = await A.p.$('.drmodal [data-drdim="ch"]'); if (dim) { await dim.click(); await sleep(250); } await A.p.evaluate(() => document.body.focus()); await A.p.keyboard.press('Escape'); await sleep(200); q_esc = await A.p.evaluate(() => !document.querySelector('.drmodal')); }
  check('all pages: Escape closes any dialog wherever the focus is', q_esc, JSON.stringify(q_esc0));

  console.log('\n2p. Formulas verified against hand-computed values; the Formulas page edits them offline');
  const q_fv = await A.p.evaluate(() => { const T = window.__T; const mk = (p, s, k, v) => ({ d: '2026-09-01', k, v, m: k === 'm' ? v : 0, cdp: k === 'cdp' ? v : 0, f: k === 'f' ? v : 0, a: k === 'a' ? v : 0, p, s, c: 'Fresh', ch: 'Retail', rg: 'KSA Sales', dp: 'D1', g: 'G', bp: 'B1', sku: 'X', desc: '' });
    const rows = [mk('Orvex', '30/40', 'f', 100), mk('Orvex', '30/40', 'a', 80), mk('Orvex', '30/40', 'cdp', 120), mk('Orvex', '30/40', 'm', 300), mk('Orvex', '50/60', 'f', 50), mk('Orvex', '50/60', 'a', 70), mk('Orvex', '50/60', 'cdp', 40), mk('Lumora', '800g-1000g', 'f', 200), mk('Lumora', '800g-1000g', 'a', 150), mk('Lumora', '800g-1000g', 'cdp', 260)];
    const m = T.agg(rows); // by hand, per product × size: dev_af = |80-100|+|70-50|+|150-200| = 90; dev_fc = |100-120|+|50-40|+|200-260| = 90; short = 20+50 = 70; over = 20
    const exp = { a: 300, f: 350, cdp: 420, m: 300, attain: 300 / 350, fulfil: 1 - 90 / 350, fcacc: 1 - 90 / 420, cov: 300 / 420, udp: 300 / 420, bias: (350 - 420) / 420, short: -70, over: 20 };
    const bad = Object.keys(exp).filter((k) => Math.abs(m[k] - exp[k]) > 1e-9); return { bad, m: { attain: m.attain, fulfil: m.fulfil, fcacc: m.fcacc, short: m.short, over: m.over }, def: window.__T2.FORM_DEFAULT }; });
  check('agg() reproduces the workbook formulas on a hand-computed set (attainment, fulfillment, FC accuracy, Dispatch÷CDP, UDP, bias, shortage, oversupply)', q_fv.bad.length === 0, q_fv.bad.join(',') + ' ' + JSON.stringify(q_fv.m));
  check('default formulas are the workbook definitions', q_fv.def.attain === 'DISP / DFC' && q_fv.def.fulfil === 'max(0, 1 - DEV_AF / DFC)' && q_fv.def.fcacc === 'max(0, 1 - DEV_FC / CDP)' && q_fv.def.cov === 'DISP / CDP' && q_fv.def.udp === 'MFC / CDP' && q_fv.def.bias === '(DFC - CDP) / CDP', JSON.stringify(q_fv.def));
  await A.p.click('#tabs [data-page="formulas"]'); await sleep(500);
  const q_before = await A.p.evaluate(() => window.__T.agg(window.__T.slice().rows).fulfil);
  await A.p.fill('.fx-in[data-fk="fulfil"]', 'min(1, DISP / DFC)'); await sleep(600);
  check('the Formulas page previews a typed formula before it is saved', await A.p.evaluate((b) => { const cell = document.querySelector('.fx-t tbody tr:nth-child(2) td:nth-child(3)'); return cell && Math.abs(parseFloat(cell.textContent) - window.__T.agg(window.__T.slice().rows).attain * 100) < 0.11 && Math.abs(window.__T.agg(window.__T.slice().rows).fulfil - b) < 1e-12; }, q_before));
  A.p.once('dialog', (d) => d.accept()); await A.p.click('#fxSave'); await sleep(800);
  const q_after = await A.p.evaluate(() => ({ f: window.__T.agg(window.__T.slice().rows).fulfil, a: window.__T.agg(window.__T.slice().rows).attain, chip: !!document.querySelector('.fxchip'), saved: JSON.stringify(window.__T.S.settings.formulas) }));
  check('Save & apply changes every page (fulfillment now = capped attainment) and shows the custom-formulas chip', Math.abs(q_after.f - Math.min(1, q_after.a)) < 1e-12 && q_after.chip && /min\(1, DISP \/ DFC\)/.test(q_after.saved), q_after.saved);
  await A.p.click('#fxReset'); await sleep(300); A.p.once('dialog', (d) => d.accept()); await A.p.click('#fxSave'); await sleep(800);
  check('Reset to workbook defaults restores the original fulfillment', Math.abs((await A.p.evaluate(() => window.__T.agg(window.__T.slice().rows).fulfil)) - q_before) < 1e-12);
  await A.p.fill('.fx-in[data-fk="attain"]', 'DISP /'); await sleep(500);
  check('a bad formula is flagged and cannot be saved', await A.p.evaluate(() => !!document.querySelector('.fx-in[data-fk="attain"].bad') && !!document.querySelector('.errline')));
  await A.p.click('#fxDiscard'); await sleep(300);

  console.log('\n2q. Excel export options');
  await A.p.click('#tabs [data-page="size"]'); await sleep(600); await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl');
  check('the Excel button opens the options dialog (full report / this page / choose sheets, breakdowns, measures, data)', await A.p.evaluate(() => document.querySelectorAll('input[name=xlWhat]').length === 3 && document.querySelectorAll('[data-xld]').length >= 11 && document.querySelectorAll('[data-xlm]').length === 17 && document.querySelectorAll('input[name=xlAll]').length === 2));
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]); let q_xw = XLSX.read(fs.readFileSync(await dl.path()));
  check('Full report keeps every standard sheet', ['Filters', 'KPIs', 'By Region', 'By Channel', 'By Size', 'Customers', 'SKUs', 'Daily', 'Weekly', 'Row-level data', 'Data quality', 'Definitions', 'By Quality', 'Item master match'].every((n) => q_xw.SheetNames.indexOf(n) >= 0), q_xw.SheetNames.join(','));
  const q_kd = XLSX.utils.sheet_to_json(q_xw.Sheets['KPI dictionary'] || {}, { header: 1 }), q_pts = q_xw.SheetNames.filter((n) => n !== 'Row-level data').map((n) => [n, XLSX.utils.sheet_to_json(q_xw.Sheets[n], { header: 1 }).flat().filter((v) => typeof v === 'string' && /\d[\d.,]*\s*(pp|pts|points?)\b|percentage points?|^(Delta|Shortfall|Oversupply) pts$|Points of the/i.test(v))]).filter((x) => x[1].length);
  check('Full report: a “KPI dictionary” sheet (KPI, question, formula, numerator, denominator, unit, level, good when, selection, where) with the 14 measures, and no sheet shows a number in pts / pp / points', q_kd.length === 15 && q_kd[0].join('|') === 'KPI|The question it answers|Formula|Numerator|Denominator|Unit|Computed at|Good when|Selection|Where it appears' && q_kd[1][0] === 'Fulfillment %' && q_pts.length === 0, JSON.stringify([q_kd.length, q_kd[0], q_pts.slice(0, 3)]));
  const q_kpi = XLSX.utils.sheet_to_json(q_xw.Sheets.KPIs, { header: 1 }), q_totK = await A.p.evaluate(() => Math.round(window.__T.agg(window.__T.slice().rows).a));
  check('KPIs sheet total dispatch equals the page', q_kpi[0][4] === 'Dispatch' && q_kpi[q_kpi.length - 1][0] === 'Total' && q_kpi[q_kpi.length - 1][4] === q_totK, q_kpi[q_kpi.length - 1].slice(0, 5).join('|'));
  await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); await A.p.check('input[name=xlWhat][value="page"]'); await A.p.uncheck('#xlRaw');
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]); q_xw = XLSX.read(fs.readFileSync(await dl.path()));
  const q_pg1 = XLSX.utils.sheet_to_json(q_xw.Sheets[q_xw.SheetNames[q_xw.SheetNames.length - 1]], { header: 1 });
  check('This page: every table on the Size page as shown, numbers parsed back to numbers', /_Size_/.test(dl.suggestedFilename()) && q_xw.SheetNames.length >= 2 && q_pg1.length > 2 && q_pg1[1].some((v) => typeof v === 'number'), q_xw.SheetNames.join(',') + ' · ' + JSON.stringify(q_pg1[1]).slice(0, 80));
  await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); await A.p.check('input[name=xlWhat][value="pick"]'); for (const c of await A.p.$$('[data-xls]')) await c.uncheck(); await A.p.check('[data-xls="KPIs"]'); await A.p.check('[data-xld="ch"]'); await A.p.check('[data-xld="s"]');
  for (const c of await A.p.$$('[data-xlm]')) await c.uncheck(); for (const k of ['a', 'f', 'fulfil', 'sha']) await A.p.check('[data-xlm="' + k + '"]');
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]); q_xw = XLSX.read(fs.readFileSync(await dl.path()));
  const q_cs = XLSX.utils.sheet_to_json(q_xw.Sheets['Custom Channel x HO-WR Size'], { header: 1 }), q_csExp = await A.p.evaluate(() => { const T = window.__T, by = {}; T.slice().rows.forEach((r) => { const k = r.ch + '|' + r.s; (by[k] = by[k] || []).push(r); }); return Object.keys(by).length; });
  check('Choose sheets + a Channel × HO/WR Size breakdown (sheet “Custom Channel x HO-WR Size”: Excel forbids “/”) with chosen measures (Dispatch, Daily FC, Fulfillment, Share of dispatch)', q_xw.SheetNames.join() === 'KPIs,Custom Channel x HO-WR Size' && q_cs[0].join('|') === 'Channel|HO/WR Size|Daily FC|Dispatch|Fulfillment|Share of dispatch' && q_cs.length === q_csExp + 2 && q_cs[q_cs.length - 1][0] === 'Total', q_cs[0].join('|') + ' · ' + q_cs.length);
  await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn:has-text("Full raw data only")')]); q_xw = XLSX.read(fs.readFileSync(await dl.path()));
  const q_rawN = XLSX.utils.sheet_to_json(q_xw.Sheets['Row-level data'], { header: 1 }).length - 1, q_allN = await A.p.evaluate(() => window.__T.S.rows.length);
  check('Full raw data only: every loaded row with every column, slicers ignored', /all_data/.test(dl.suggestedFilename()) && q_rawN === q_allN && q_xw.SheetNames.join() === 'Filters,Row-level data', q_rawN + ' of ' + q_allN);
  check('the choice is remembered', await A.p.evaluate(() => { const o = JSON.parse(localStorage.getItem('of_xl')); return o && o.what === 'pick' && o.dims.join() === 'ch,s'; }));

  console.log('\n2r. Harvest from several cages with different ABW');
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(600);
  const q_card = '[data-hvp="Lumora"] ', q_row = (i) => q_card + 'tr[data-hvcg] >> nth=' + i + ' >> ';
  check('the Harvest tool offers “Harvest from several cages” with a cage table (hidden until ticked)', await A.p.evaluate(() => !!document.querySelector('[data-hvp="Lumora"] [data-hvmulti]') && document.querySelectorAll('[data-hvp="Lumora"] tr[data-hvcg]').length === 2 && getComputedStyle(document.querySelector('[data-hvp="Lumora"] .hvcgt')).display === 'none'));
  await A.p.check(q_card + '[data-hvmulti]'); await sleep(150);
  await A.p.fill(q_row(0) + '[data-hvc="name"]', 'Cage A'); await A.p.fill(q_row(0) + '[data-hvc="abw"]', '1000'); await A.p.fill(q_row(0) + '[data-hvc="kg"]', '3000'); await A.p.fill(q_row(0) + '[data-hvc="cv"]', '15');
  await A.p.fill(q_row(1) + '[data-hvc="name"]', 'Cage B'); await A.p.fill(q_row(1) + '[data-hvc="abw"]', '1500'); await A.p.fill(q_row(1) + '[data-hvc="kg"]', '2000'); await A.p.fill(q_row(1) + '[data-hvc="cv"]', '12');
  await A.p.click(q_card + '[data-hvcgadd]'); await A.p.fill(q_row(2) + '[data-hvc="name"]', 'Cage C'); await A.p.fill(q_row(2) + '[data-hvc="abw"]', '1300'); await A.p.fill(q_row(2) + '[data-hvc="kg"]', '1000');
  await A.p.click('#hvApply'); await sleep(1200);
  const q_cg = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows.filter((r) => r.p === 'Lumora'), x = window.__T2.hvCompute('Lumora', rows), c = window.__T2.hvProd('Lumora');
    const days = new Set(rows.map((r) => r.d)).size, K = [3000, 2000, 1000].map((k) => k * days), AB = [1000, 1500, 1300], fish = K.map((k, i) => k * 1000 / AB[i]), F = fish.reduce((a, b) => a + b, 0), mu = K.reduce((a, b) => a + b, 0) * 1000 / F;
    const cvs = [15, 12, c.cv], vr = fish.reduce((s, f, i) => s + f * ((AB[i] * cvs[i] / 100) ** 2 + (AB[i] - mu) ** 2), 0) / F;
    const kgOK = x.plan ? Math.abs(x.hv.kg - x.plan.kg) < 1e-6 : Math.abs(x.hv.kg - K.reduce((a, b) => a + b, 0)) < 1e-6;
    return { n: x.hv.cages.length, abw: x.hv.abw, mu, cv: x.hv.cv, expCv: Math.sqrt(vr) / mu, kgOK, shares: x.hv.cages.map((g) => +g.share.toFixed(3)).join(), sumSize: Object.values(x.hv.bySize).reduce((a, b) => a + b, 0), kg: x.hv.kg, cfg: x.cfg.abw, stored: c.cages.length,
      cageRows: document.querySelectorAll('#page tr.hvcage').length, h3: document.querySelector('#page div.span12 > h3').textContent, barsA: Chart.getChart(document.getElementById('hvA0')).data.labels.slice(-3).join(), dayDs: Chart.getChart(document.getElementById('hvT0')).data.datasets.map((d) => d.label).slice(-3).join(), sizeCg: Chart.getChart(document.getElementById('hvS0')).data.datasets.filter((d) => /^Cage/.test(d.label)).length }; });
  check('three cages combine into the plan: fish-count-weighted mixture ABW', q_cg.n === 3 && Math.abs(q_cg.abw - q_cg.mu) < 1e-9 && Math.abs(q_cg.cfg - q_cg.mu) < 1e-9, Math.round(q_cg.abw) + ' g');
  check('mixture CV = spread inside each cage plus the spread between cages', Math.abs(q_cg.cv - q_cg.expCv) < 1e-12, (q_cg.cv * 100).toFixed(2) + '%');
  check('plan volume = cages added up (or the HP tables, split by the cage shares 50/33/17 %)', q_cg.kgOK && q_cg.shares === '0.5,0.333,0.167' && Math.abs(q_cg.sumSize - q_cg.kg) < 1e-6, q_cg.shares + ' · ' + Math.round(q_cg.kg) + ' KG');
  check('each cage is listed under the plan, as a bar on KPI-1, a line on ABW by day and a curve on the size curve', q_cg.cageRows === 3 && /from 3 cages/.test(q_cg.h3) && q_cg.barsA === 'Cage A,Cage B,Cage C' && q_cg.dayDs === 'Cage A,Cage B,Cage C' && (q_cg.sizeCg === 3 || q_cg.sizeCg === 0), q_cg.h3 + ' · ' + q_cg.barsA);
  await A.p.uncheck(q_card + '[data-hvmulti]'); await A.p.click('#hvApply'); await sleep(900);
  check('unticking returns to the single harvest plan and keeps the cages for later', await A.p.evaluate(() => { const x = window.__T2.hvCompute('Lumora', window.__T.slice().rows.filter((r) => r.p === 'Lumora')); return !x.hv.cages && x.hv.abw === 1200 && window.__T2.hvProd('Lumora').cages.length === 3 && !document.querySelector('#page tr.hvcage'); }));
  console.log('\n2s. HP cages in the harvest tool, Dune cage board, backup and restore');
  await A.p.click('#tabs [data-page="harvest"]'); await sleep(300); await A.p.click('[data-anseg="hvtab"][data-v="kpi"]'); await sleep(900);
  const q_cn = await A.p.evaluate(() => { const b = document.querySelector('[data-hvusecg="Lumora"]'), sl = window.__T.slice(); return { btn: !!b, cages: window.__T2.hvPlanCages('Lumora', sl.from, sl.to).filter((g) => g.abw > 0).length, prev: JSON.stringify(window.__T2.hvProd('Lumora')) }; });
  if (q_cn.btn) { await A.p.click('[data-hvusecg="Lumora"]'); await sleep(900); }
  const q_cu = await A.p.evaluate(() => { const c = window.__T2.hvProd('Lumora'); return { multi: c.multi, n: (c.cages || []).length, names: (c.cages || []).map((g) => g.name).join(), abw: (c.cages || []).map((g) => g.abw).join() }; });
  check('KPIs tab offers the HP-table cages and copies them into the harvest tool (cage, ABW in g, MT)', q_cn.btn && q_cu.multi && q_cu.n === q_cn.cages && /316/.test(q_cu.names) && /1250/.test(q_cu.abw), JSON.stringify(q_cu));
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(900);
  const q_cb = await A.p.evaluate(() => ({ cards: document.querySelectorAll('#page .hvcb').length, st: [...document.querySelectorAll('#page .hvcb-s')].map((e) => e.textContent).join('|') }));
  check('Dune: a cage board card per planned cage with its ABW against the acceptance range', q_cb.cards === q_cn.cages && /range/.test(q_cb.st), JSON.stringify(q_cb));
  await A.p.selectOption('#optTheme', 'light'); await sleep(300);
  await A.p.evaluate((prev) => { const c = window.__T2.hvProd('Lumora'), o = JSON.parse(prev); Object.keys(c).forEach((k) => delete c[k]); Object.assign(c, o); }, q_cn.prev); // put the tool back as it was
  // backup: taken automatically after a load, kept in this browser, restorable into a fresh copy of the dashboard
  await loadFiles(A.p, [IM]); await sleep(2600);
  const q_bk = await A.p.evaluate(() => window.__T2.bkList().then((L) => ({ n: L.length, reason: L[0] && L[0].reason, rows: L[0] && L[0].summary.rows, live: window.__T.S.rows.length, weeks: L[0] && L[0].summary.hvWeeks, kind: L[0] && L[0].kind })));
  check('a backup is taken automatically a moment after every load and kept in this browser', q_bk.n >= 1 && /after (import|item master)/.test(q_bk.reason) && q_bk.rows === q_bk.live && q_bk.weeks === 2 && q_bk.kind === 'of-backup', JSON.stringify(q_bk));
  await A.p.click('#tabs [data-page="data"]'); await sleep(700);
  const bkCard = await A.p.evaluate(() => ({ card: /Backup and restore/.test(document.getElementById('page').innerText), list: document.querySelectorAll('[data-bkre]').length }));
  const [bdl] = await Promise.all([A.p.waitForEvent('download', { timeout: 20000 }), A.p.click('#bkNow')]);
  const BK = path.join(TMP, 'backup.json'); await bdl.saveAs(BK); const bkObj = JSON.parse(fs.readFileSync(BK, 'utf8'));
  check('Data page: Backup and restore card; Take a backup now downloads the backup file', bkCard.card && bkCard.list >= 1 && /^Order_Fulfillment_backup_\d{8}_\d{4}\.json$/.test(bdl.suggestedFilename()) && bkObj.kind === 'of-backup' && bkObj.summary.rows === q_bk.live, bdl.suggestedFilename());
  const want = await A.p.evaluate(() => ({ rows: window.__T.S.rows.length, weeks: window.__T.S.hvPlan.Lumora.weeks.length, act: window.__T.S.hvAct.length, im: !!window.__T.S.im }));
  const R = await open(browser, url); R.p.on('dialog', (d) => d.accept());
  await R.p.click('#tabs [data-page="data"]'); await sleep(500);
  const [fc] = await Promise.all([R.p.waitForEvent('filechooser'), R.p.click('#bkRestore')]); await Promise.all([R.p.waitForNavigation({ timeout: 60000 }), fc.setFiles(BK)]);
  await R.p.waitForFunction(() => window.__T && window.__T.S.ready && window.__T.S.rows.length > 0, null, { timeout: 60000 }); await sleep(800);
  const got = await R.p.evaluate(() => ({ rows: window.__T.S.rows.length, weeks: (window.__T.S.hvPlan.Lumora || { weeks: [] }).weeks.length, act: window.__T.S.hvAct.length, im: !!window.__T.S.im, bar: !document.getElementById('filebar').classList.contains('hidden') }));
  check('a fresh copy of the dashboard restores the backup in one step: rows, item master, HP weeks and actual harvest all back', JSON.stringify([got.rows, got.weeks, got.act, got.im]) === JSON.stringify([want.rows, want.weeks, want.act, want.im]) && got.bar, JSON.stringify(got) + ' vs ' + JSON.stringify(want));
  check('no console errors in the restored copy', R.p.errors.length === 0, R.p.errors.slice(0, 3).join(' | ')); await R.ctx.close();
  const q_bh = await A.p.evaluate(() => { const T2 = window.__T2; return T2.bkPayload('t').then((pl) => { const html = '<!doctype html><html><body><script type="application/json" id="embedded-data" data-file="f1">' + JSON.stringify(pl).replace(/</g, '\\u003c') + '</' + 'script></body></html>'; const a = T2.bkFromText(html, 'old.html'); let e1 = '', e2 = ''; try { T2.bkFromText('<!doctype html><script type="application/json" id="embedded-data"></' + 'script>', 'x.html'); } catch (e) { e1 = e.message; } try { T2.bkFromText('{"a":1}', 'x.json'); } catch (e) { e2 = e.message; } return { ok: a.data && a.summary.rows === pl.summary.rows, e1, e2 }; }); });
  check('restore also reads a previous dashboard saved with its data, and refuses files with no data', q_bh.ok && /no saved data/.test(q_bh.e1) && /not a dashboard backup/.test(q_bh.e2), JSON.stringify(q_bh));
  check('no console errors in the harvest and backup checks', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  console.log('\n2t. Excel per chart / table, chart style, Dune pyramid and heatmap');
  await A.p.selectOption('#optTheme', 'light'); await sleep(200);
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], s: [], from: '', to: '' })); await sleep(300);
  await A.p.click('#tabs [data-page="size"]'); await sleep(1200);
  const t2xlSec = await A.p.$('#page section.v:has(canvas[id^="zS"])');
  const [t2xdl] = await Promise.all([A.p.waitForEvent('download', { timeout: 20000 }), (await t2xlSec.$('.vxl')).click()]);
  const t2XF = path.join(TMP, 'chart_export.xlsx'); await t2xdl.saveAs(t2XF);
  const t2q_xb = (() => { const buf = fs.readFileSync(t2XF), wb = XLSX.read(buf, { cellFormula: true }), ws = wb.Sheets.Chart, cfb = XLSX.CFB.read(buf, { type: 'buffer' }), get = (p) => { const e = XLSX.CFB.find(cfb, '/' + p); return e ? Buffer.from(e.content).toString('utf8') : ''; };
    const chart = get('xl/charts/chart1.xml'), sheetXml = get('xl/worksheets/sheet1.xml'), ct = get('[Content_Types].xml'), wbx = get('xl/workbook.xml');
    const f = Object.keys(ws).filter((k) => ws[k] && ws[k].f).map((k) => k + '=' + ws[k].f);
    return { sheets: wb.SheetNames.join(), bar: /<c:barChart>/.test(chart), line: /<c:lineChart>/.test(chart), second: /<c:crosses val="max"\/>/.test(chart), ref: /'Chart'!\$B\$2:\$B\$\d+/.test(chart), drawing: /<drawing r:id=/.test(sheetXml), ct: /drawingml\.chart\+xml/.test(ct), calc: /fullCalcOnLoad="1"/.test(wbx), sums: f.filter((x) => /SUM\(/.test(x)).length, title: /Daily FC, CDP and dispatch by size/.test(chart) }; })();
  check('chart Excel: data sheet, About sheet and a native combo chart (bars + line on a second axis) linked to the cells', t2q_xb.sheets === 'Chart,Table,About' || t2q_xb.sheets === 'Chart,About', JSON.stringify(t2q_xb));
  check('the native chart reads the Chart sheet ranges, is drawn on the sheet and registered in the file', t2q_xb.bar && t2q_xb.line && t2q_xb.second && t2q_xb.ref && t2q_xb.drawing && t2q_xb.ct && t2q_xb.title, JSON.stringify(t2q_xb));
  check('Total row SUM formulas for the KG series, and Excel recalculates on open', t2q_xb.sums >= 3 && t2q_xb.calc, JSON.stringify(t2q_xb));
  const t2q_xf = await A.p.evaluate(() => { const T2 = window.__T2, lab = ['Wk36', 'Wk37', 'Wk38'], disp = [812, 905, 760], dfc = [900, 950, 900], M = { title: 'Dispatch vs Daily FC', type: 'bar', labels: lab, series: [{ name: 'Daily FC', kind: 'bar', values: dfc, axis: 1 }, { name: 'Dispatch', kind: 'bar', values: disp, axis: 1 }, { name: 'Attainment %', kind: 'line', values: disp.map((v, i) => Math.round(v / dfc[i] * 1000) / 10), axis: 2 }, { name: 'Gap − KG', kind: 'bar', values: disp.map((v, i) => v - dfc[i]), axis: 1 }] };
    const wb = XLSX.read(T2.cxWorkbook('t', [M], [], []), { type: 'array', cellFormula: true }), ws = wb.Sheets.Chart; return { d2: ws.D2 && ws.D2.f, e2: ws.E2 && ws.E2.f, b2: !!(ws.B2 && ws.B2.f), dTot: ws.D6 && ws.D6.f, dTotV: ws.D6 && Math.round(ws.D6.v * 10) / 10 }; });
  check('computed series become formulas only when they give back every number: Attainment = Dispatch ÷ Daily FC × 100, Gap = Dispatch − Daily FC; volumes stay numbers', t2q_xf.d2 === 'IF(B2=0,"",C2/B2*100)' && t2q_xf.e2 === 'C2-B2' && !t2q_xf.b2 && t2q_xf.dTot === 'IF(B6=0,"",C6/B6*100)' && t2q_xf.dTotV === 90.1, JSON.stringify(t2q_xf));
  // chart style: default stays, a saved style changes the chart, reset brings the default back
  await A.p.click('#tabs [data-page="trend"]'); await sleep(1000);
  const t2csId = await A.p.evaluate(() => { const c = [...document.querySelectorAll('#page canvas')].find((x) => Chart.getChart(x) && Chart.getChart(x).config.type === 'line'); return c && c.id; });
  const t2csBefore = await A.p.evaluate((id) => { const c = Chart.getChart(document.getElementById(id)); return { type: c.config.type, col: c.data.datasets.map((d) => d.borderColor).join() }; }, t2csId);
  const t2csSec = await A.p.$('#page section.v:has(canvas#' + t2csId + ')'); await (await t2csSec.$('.vstyle')).click(); await sleep(300);
  await A.p.selectOption('[data-cs="type"]', 'bar'); await A.p.selectOption('[data-cs="palette"]', 'okabe'); await A.p.click('#modalRoot .mfoot .btn.pri'); await sleep(900);
  const t2csAfter = await A.p.evaluate((id) => { const c = Chart.getChart(document.getElementById(id)); return { type: c.config.type, col: c.data.datasets.map((d) => d.borderColor).join(), saved: JSON.parse(localStorage.getItem('of_cstyle') || '{}')[id], mark: !!document.querySelector('#page .vstyle.on') }; }, t2csId);
  check('chart style: a saved style redraws that chart (bar, colour-blind palette) and is kept for it; the button shows it is customised', t2csAfter.type === 'bar' && /#0072B2/.test(t2csAfter.col) && t2csAfter.saved && t2csAfter.saved.type === 'bar' && t2csAfter.mark, JSON.stringify(t2csAfter));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(600); await A.p.click('#tabs [data-page="trend"]'); await sleep(900);
  check('the saved style survives leaving and coming back', await A.p.evaluate((id) => Chart.getChart(document.getElementById(id)).config.type === 'bar', t2csId));
  const t2csSec2 = await A.p.$('#page section.v:has(canvas#' + t2csId + ')'); await (await t2csSec2.$('.vstyle')).click(); await sleep(300); await A.p.click('#modalRoot .mfoot .btn:first-child'); await sleep(900);
  const t2csReset = await A.p.evaluate((id) => { const c = Chart.getChart(document.getElementById(id)); return { type: c.config.type, col: c.data.datasets.map((d) => d.borderColor).join(), saved: localStorage.getItem('of_cstyle') }; }, t2csId);
  check('Reset to default brings back exactly the default chart', t2csReset.type === t2csBefore.type && t2csReset.col === t2csBefore.col && t2csReset.saved === '{}', JSON.stringify(t2csReset));
  const t2q_cf = await A.p.evaluate(() => { const T2 = window.__T2, cfg = () => ({ type: 'bar', data: { labels: ['a', 'b'], datasets: [{ type: 'bar', label: 'x', data: [[1, 2], [2, 3]] }] }, options: { plugins: {}, scales: { x: {}, y: {} } } });
    localStorage.setItem('of_cstyle', JSON.stringify({ tst: { type: 'line' } })); const c = T2.csApply('tst', cfg()), u = T2.csApply('other', cfg()); localStorage.setItem('of_cstyle', '{}'); return { floatType: c.data.datasets[0].type, untouched: JSON.stringify(u) === JSON.stringify(cfg()) }; });
  check('charts without a style are drawn exactly as before; floating-bar charts keep their type', t2q_cf.floatType === 'bar' && t2q_cf.untouched, JSON.stringify(t2q_cf));
  // Dune: size pyramid and interactive heatmap
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(300); await A.p.click('#tabs [data-page="size"]'); await sleep(1500);
  const t2q_av = await A.p.evaluate(() => { const c = Chart.getChart(document.getElementById('avPyr')), sl = window.__T.slice(), G = window.__T.groupBy(sl.rows, ['p', 's']).filter((g) => g.m.f > 0 || g.m.a > 0 || g.m.cdp > 0), weeks = new Set(sl.rows.map((r) => r.d)).size;
    return { pyr: !!c && c.data.datasets.length === 2 && c.data.datasets[0].data.every((v) => v <= 0) && c.data.datasets[1].data.every((v) => v >= 0) && c.data.labels.length === G.length, rows: document.querySelectorAll('.ahm tbody tr').length, n: G.length, cells: document.querySelectorAll('.ahm td.on').length }; });
  check('Dune Size page: size pyramid (plan to the left, result to the right) for every size', t2q_av.pyr, JSON.stringify(t2q_av));
  check('Dune heatmap: a row per size and a cell per week with data', t2q_av.rows === t2q_av.n && t2q_av.cells > t2q_av.n, JSON.stringify(t2q_av));
  await A.p.click('[data-anseg="avmetric"][data-v="short"]'); await sleep(900);
  const t2q_hm = await A.p.evaluate(() => { const td = document.querySelector('.ahm td.on'); td.dispatchEvent(new Event('mouseenter')); return { leg: /shortfall/.test(document.querySelector('.ahm-leg').textContent), tip: /fulfillment .* attainment .* Daily FC/.test(document.querySelector('.ahm-tip').textContent), key: td.getAttribute('data-avc') }; });
  await A.p.click('.ahm td.on'); await sleep(900);
  const t2q_hf = await A.p.evaluate(() => { const f = window.__T.S.f; return { p: f.p.join(), s: f.s.join(), from: f.from, to: f.to }; });
  const t2hk = t2q_hm.key.split('|');
  check('heatmap: metric switch (shortfall KG), hover tells the numbers, click filters to that size and week', t2q_hm.leg && t2q_hm.tip && t2q_hf.p === t2hk[0] && t2q_hf.s === t2hk[1] && !!t2q_hf.from && !!t2q_hf.to, JSON.stringify([t2q_hm, t2q_hf]));
  await A.p.evaluate(() => { localStorage.setItem('of_av_metric', '"fulfil"'); window.__T2.applyFilters({ p: [], s: [], from: '', to: '' }); }); await sleep(500);
  await A.p.selectOption('#optTheme', 'light'); await sleep(300);
  check('no console errors in the chart Excel, style and Dune chart checks', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  console.log('\n2u. Clean screenshots and sharper email pictures');
  await A.p.click('#tabs [data-page="trend"]'); await sleep(1000);
  const t2sc = await A.p.evaluate(() => { const T2 = window.__T2, sec = document.querySelector('#page section.v'), d = document.implementation.createHTMLDocument('x'); d.body.innerHTML = sec.outerHTML + '<section class="v"><div class="vt"><h3>t</h3><span><span class="meta">Run-rate to Sep 24 (24 of 30 days)</span></span></div></section>';
    T2.shotClean(d); const hid = (sel) => [...d.querySelectorAll(sel)].every((e) => e.style.display === 'none');
    return { wrapped: !!window.html2canvas._clean, icons: d.querySelectorAll('.vshot,.vxl,.vstyle').length >= 3 && hid('.vshot,.vxl,.vstyle'), labels: hid('.lblchk'), date: hid('section.v:first-child .meta'), other: [...d.querySelectorAll('.meta')].pop().style.display !== 'none' }; });
  check('every capture hides the Labels box, the screenshot / Excel / style icons and the exhibit date range (other corner notes stay)', t2sc.wrapped && t2sc.icons && t2sc.labels && t2sc.date && t2sc.other, JSON.stringify(t2sc));
  const [t2dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#btnShot').then(() => A.p.click('#shotQuick'))]);
  check('Page-only screenshot still captures', /\.png$/.test(t2dl.suggestedFilename()), t2dl.suggestedFilename());
  const t2eb = await A.p.evaluate(() => window.__T2.ebCaptureViews([{ page: 'trend', title: 'Trend' }]).then((v) => ({ n: v.length, w: v[0] && v[0].w, q: window.__T2.EB().q, jpeg: v[0] && /^data:image\/jpeg/.test(v[0].data) })));
  check('email pictures are captured sharper: up to 2400 px wide (was 1800 at 1.25×), JPEG quality 0.92', t2eb.n === 1 && t2eb.w > 1800 && t2eb.w <= 2400 && t2eb.q === 0.92 && t2eb.jpeg, JSON.stringify(t2eb));
  console.log('\n2v. Fulfillment 360° — root cause of every ordered KG');
  const t3u = await A.p.evaluate(() => { const T2 = window.__T2, F = (o) => Object.assign({ k: 'f', f: 0, a: 0, ch: 'Retail', dp: 'Westport' }, o), A = (o) => Object.assign({ k: 'a', f: 0, a: 0, ch: 'Retail', dp: 'Westport' }, o);
    const fc = [F({ d: '2026-09-02', bp: 'C1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'S1', desc: 'Frs-A-VN-HO20/30-1x16', f: 100 }), F({ d: '2026-09-02', bp: 'C2', p: 'Lumora', c: 'Fresh', s: '800g-1000g', sku: 'B1', desc: 'Frs-BRMQ-WR-800-1000g', f: 200 }),
      F({ d: '2026-09-03', bp: 'C3', p: 'Orvex', c: 'Frozen', s: '30/40', sku: 'S9', desc: 'A-VN-HOSO-30/40-IQF', f: 100 }), F({ d: '2026-09-04', bp: 'C4', p: 'Orvex', c: 'Fresh', s: '40/50', sku: 'S4', desc: 'Frs-A-VN-HO40/50', f: 50 })];
    const ds = [A({ d: '2026-09-02', bp: 'C1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'S1', desc: 'Frs-A-VN-HO20/30-1x16', a: 60 }), A({ d: '2026-09-02', bp: 'C1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'S1B', desc: 'Frs-B-VN-HO20/30-1x16', a: 40 }),
      A({ d: '2026-09-02', bp: 'C2', p: 'Lumora', c: 'Fresh', s: '1000g-1400g', sku: 'B2', desc: 'Frs-BRMQ-WR-1000-1400g', a: 150 }), A({ d: '2026-09-05', bp: 'C3', p: 'Orvex', c: 'Frozen', s: '30/40', sku: 'S9', desc: 'A-VN-HOSO-30/40-IQF', a: 100 }), A({ d: '2026-09-04', bp: 'C9', p: 'Orvex', c: 'Fresh', s: '40/50', sku: 'S4', desc: 'Frs-A-VN-HO40/50', a: 30 })];
    const R = T2.rcRun(fc, ds, { win: 7 }), late = R.lines.find((l) => l.bp === 'C3').al[0]; return { by: JSON.stringify(Object.fromEntries(Object.entries(R.by).filter((x) => x[1]).map((x) => [x[0], Math.round(x[1])]))), over: R.over, late: late.cause + '+' + late.days, sum: Object.values(R.by).reduce((a, b) => a + b, 0) === R.f }; });
  check('root causes: orvex ordered A sent B = quality change; fish WR 800/1000 sent 1000/1400 = size variation (+ short); frozen FC day 3 shipped day 5 = dispatch delay; nothing sent = not dispatched; extra = over-dispatch', t3u.by === '{"exact":60,"quality":40,"size":150,"late":100,"short":50,"none":50}' && t3u.over === 30 && t3u.late === 'late+2' && t3u.sum, JSON.stringify(t3u));
  const t3e = await A.p.evaluate(() => { const T2 = window.__T2, F = (o) => Object.assign({ k: 'f', f: 0, a: 0, ch: 'Retail', dp: 'Westport', bp: 'AF', p: 'Orvex', c: 'Frozen', s: '60/70', sku: 'S67', desc: 'A-VN-HOSO-60/70' }, o), A = (o) => Object.assign({ k: 'a', f: 0, a: 0, ch: 'Retail', dp: 'Westport', bp: 'AF', p: 'Orvex', c: 'Frozen', s: '60/70', sku: 'S67', desc: 'A-VN-HOSO-60/70' }, o);
    // FC Oct 15 and 16 shipped on their own day, FC Oct 18 not shipped: looking at Oct 18 only must not borrow the earlier dispatches as "early"
    const a = T2.rcRun([F({ d: '2026-10-15', f: 3567 }), F({ d: '2026-10-16', f: 5531 }), F({ d: '2026-10-18', f: 9098 })], [A({ d: '2026-10-15', a: 3567 }), A({ d: '2026-10-16', a: 5531 })], { win: 7, from: '2026-10-18', to: '2026-10-18' });
    // no FC on Oct 16 but dispatched: not on the Daily FC (forecast 2 days later), and the Oct 18 order is not dispatched
    const b = T2.rcRun([F({ d: '2026-10-18', f: 9098 })], [A({ d: '2026-10-16', a: 5531 })], { win: 7, from: '2026-10-16', to: '2026-10-18' });
    // FC Oct 14 shipped Oct 16 (late, from before the range) must not be taken by the Oct 16 order
    const c = T2.rcRun([F({ d: '2026-10-14', f: 100 }), F({ d: '2026-10-16', f: 100 })], [A({ d: '2026-10-16', a: 200 })], { win: 7, from: '2026-10-16', to: '2026-10-16' });
    const by = (R) => Object.entries(R.by).filter((x) => x[1]).map((x) => x[0] + ':' + Math.round(x[1])).join(',');
    return { a: by(a), aN: a.lines.length, b: by(b), bOver: Math.round(b.over), bNext: b.overLines[0] && b.overLines[0].nextDays, c: by(c), cOver: c.over, early: 'early' in a.by }; });
  check('dispatch before the Daily FC day is never “early”: it is not on the Daily FC; earlier FC keeps its own dispatch (Oct 15/16 shipped, Oct 18 not)', t3e.a === 'none:9098' && t3e.aN === 1 && t3e.b === 'none:9098' && t3e.bOver === 5531 && t3e.bNext === 2 && t3e.c === 'exact:100' && t3e.cOver === 0 && !t3e.early, JSON.stringify(t3e));
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], s: [], bp: [], from: '', to: '' })); await sleep(300);
  await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const t3p = await A.p.evaluate(() => { const T = window.__T, sl = T.slice(), f = Math.round(T.agg(sl.rows).f), rows = [...document.querySelectorAll('#page table.mx:not(.dk-full):not(.hl-delta):not(.su-top):not(.su-rcsum):not(.nt-tbl):not(.cn-rev):not(.ra-tbl):not(.ov-tbl):not(.fd-tbl):not(.mc-mx):not(.mc-bridge):not(.mc-rd)')][0].querySelectorAll('tbody tr'), parse = (s) => parseFloat(s.replace(/,/g, '')) || 0;
    let sumKg = 0, total = 0; rows.forEach((tr) => { const t = tr.children[0].textContent.trim(); if (tr.hasAttribute('data-rcc')) sumKg += parse(tr.children[1].textContent); if (/Total ordered/.test(t)) total = parse(tr.children[1].textContent); });
    return { f, total, sumKg: Math.round(sumKg), kpi: parse(document.querySelector('#page .kpi .val').textContent), bar: !!Chart.getChart(document.getElementById('rcBar')), lines: document.querySelectorAll('#page table.rc-lines tbody tr').length, tab: !!document.querySelector('#tabs [data-page="rca"]') }; });
  check('Fulfillment 360° page: ordered = the dashboard’s Daily FC, and the outcomes add up to it exactly', t3p.tab && t3p.kpi === t3p.f && Math.abs(t3p.total - t3p.f) <= 1 && Math.abs(t3p.sumKg - t3p.f) <= 9, JSON.stringify(t3p));
  check('root-cause chart and the order lines with a failure (date, customer, size, quality, SKU, root cause, what happened)', t3p.bar && t3p.lines > 0, JSON.stringify(t3p));
  const t3c = await A.p.evaluate(() => { const tr = document.querySelector('#page [data-rcc="late"]'); tr.click(); const vis = [...document.querySelectorAll('#page table.rc-lines tbody tr')].filter((r) => r.style.display !== 'none'); return { n: vis.length, all: vis.every((r) => /Dispatch delay/.test(r.children[9].textContent) && /later/.test(r.children[10].textContent)) }; });
  check('clicking a root cause lists its lines (dispatch delay → “dispatched N days later”)', t3c.n > 0 && t3c.all, JSON.stringify(t3c));
  await A.p.selectOption('#rcWin', '2'); await sleep(900);
  const t3w = await A.p.evaluate(() => ({ win: window.__T.S.settings.rca.win, max: Math.max(0, ...[...document.querySelectorAll('#page table.rc-lines tbody tr')].map((r) => { const m = /(\d+) days? (later|early)/.exec(r.children[10].textContent); return m ? +m[1] : 0; })) }));
  check('the dispatch delay window is a setting (2 days: no delay match beyond 2 days)', t3w.win === 2 && t3w.max <= 2, JSON.stringify(t3w));
  await A.p.selectOption('#rcWin', '7'); await sleep(700);
  const t3q = await A.p.evaluate(() => { const T = window.__T, r = T.S.rows.find((x) => x.k === 'f' && x.sku && x.sku !== '(none)'); const im = T.S.im, a = im && im.attrs.find((x) => /quality|grade/i.test(x.label)); return { q: window.__T2.rcQual(r), has: !!a, desc: window.__T2.rcDescQ('Frs-A-VN-HO20/30-1x16'), desc2: window.__T2.rcDescQ('A-VN-HOSO-30/40'), none: window.__T2.rcDescQ('Frs-BRMQ-WR-600-800g') }; });
  check('quality is looked up in the item master by item code (Grade-A → A), else read from the description (Frs-A-… → A)', t3q.desc === 'A' && t3q.desc2 === 'A' && t3q.none === '' && (!t3q.has || /^[A-D]\+?$/.test(t3q.q)), JSON.stringify(t3q));
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(1200);
  const t3a = await A.p.evaluate(() => { const c = Chart.getChart(document.getElementById('rcFlow')); const sums = c ? c.data.labels.map((_, i) => c.data.datasets.reduce((a, d) => a + (d.data[i] || 0), 0)) : []; return { flow: !!c, sums: sums.map((x) => Math.round(x)), cards: document.querySelectorAll('#page .rcb').length, act: [...document.querySelectorAll('#page .rcb-a')].every((e) => e.textContent.length > 20) }; });
  check('Dune: ordered-to-delivered mix per category (each bar 100 %) and a root-cause board with the action for each', t3a.flow && t3a.sums.every((x) => Math.abs(x - 100) <= 1) && t3a.cards >= 1 && t3a.cards <= 3 && t3a.act, JSON.stringify(t3a));
  await A.p.selectOption('#optTheme', 'light'); await sleep(300);
  const t3x = await A.p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), L = wb.Sheets['Fulfillment 360'], Sm = wb.Sheets['F360 summary'];
    const fs = (ws) => Object.keys(ws || {}).filter((k) => ws[k] && ws[k].f).map((k) => ws[k].f); return { sheets: ['F360 summary', 'Fulfillment 360', 'F360 item lookup', 'F360 customer lookup'].every((n) => wb.SheetNames.indexOf(n) >= 0), xl: fs(L).some((f) => /_xlfn\.XLOOKUP\(H\d+,'F360 item lookup'!\$A:\$A,'F360 item lookup'!\$C/.test(f)) && fs(L).some((f) => /_xlfn\.XLOOKUP\(B\d+,'F360 customer lookup'/.test(f)), sumifs: fs(Sm).some((f) => /^SUMIFS\('Fulfillment 360'!\$M\$2:\$M\$\d+,'Fulfillment 360'!\$K\$2/.test(f)) }; });
  check('Excel: Fulfillment 360 lines with live XLOOKUPs (quality by item code, customer name), lookup sheets and a SUMIFS summary', t3x.sheets && t3x.xl && t3x.sumifs, JSON.stringify(t3x));
  // the fulfilment deck: day to day and month to date
  await A.p.evaluate(() => { localStorage.setItem('of_dk_i', '0'); window.__T2.applyFilters({ p: [], s: [], bp: [], from: '', to: '' }); }); await sleep(300);
  await A.p.click('#tabs [data-page="rca"]'); await sleep(600);
  check('Fulfillment 360°: an Analysis | Deck switch', !!(await A.p.$('[data-anseg="rcview"][data-v="deck"]')));
  await A.p.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(900);
  const k6_dk = await A.p.evaluate(() => { const T2 = window.__T2, T = window.__T, X = T2.dkData(T.slice()), sumF = X.days.reduce((a, d) => a + d.f, 0), sumOk = X.days.reduce((a, d) => a + d.g.ok, 0), M = T2.rcSlice({ from: X.ms, to: X.asOf });
    return { n: document.querySelectorAll('.dk-slide').length, vis: document.querySelectorAll('.dk-slide:not([hidden])').length, titles: [...document.querySelectorAll('.dk-h2')].map((h) => h.textContent), asOf: X.asOf, ms: X.ms,
      sumOK: Math.abs(sumF - X.R.f) < 0.5 && Math.abs(sumOk / sumF - X.R.otif) < 1e-9, same: Math.abs(M.f - X.R.f) < 0.5, run: Math.abs(X.run[X.run.length - 1] - X.R.otif) < 1e-9, today: X.today.d === X.asOf, rings: document.querySelectorAll('.dk-slide:not([hidden]) .dk-ring').length }; });
  check('deck: 14 slides — title, daily stand-up, the Fulfillment delta (MECE, the day and the month to date), the full pictures and the main failures first (Orvex and Lumora full picture at 4 levels, what to fix first, orvex fresh quality, orvex frozen, Lumora sizes, MTD bridge), then day to day, the day, product × category, customers; one shown at a time', k6_dk.n === 14 && k6_dk.vis === 1 && k6_dk.rings === 2 && /^Daily stand-up/.test(k6_dk.titles[1]) && /^Fulfillment [\d.]+% month to date; the [\d.]+% delta is/.test(k6_dk.titles[2]) && /^Orvex — the full picture/.test(k6_dk.titles[3]) && /^Lumora — the full picture/.test(k6_dk.titles[4]) && /what to fix first/i.test(k6_dk.titles[5]) && /^Orvex fresh/.test(k6_dk.titles[6]) && /^Orvex frozen/.test(k6_dk.titles[7]) && /^Lumora:/.test(k6_dk.titles[8]) && /Month to date/.test(k6_dk.titles[9]) && /Day to day/.test(k6_dk.titles[10]), JSON.stringify(k6_dk.titles));
  const k6_fd = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, X = T2.dkData(T.slice()), s = T2.dkSlides(X).find((x) => x.key === 'fdelta'), rows = (f, t) => T.S.rows.filter((r) => r.d >= f && r.d <= t);
    const dd = T2.fdCalc({ from: X.asOf, to: X.asOf, rows: rows(X.asOf, X.asOf) }), dm = T2.fdCalc({ from: X.ms, to: X.asOf, rows: rows(X.ms, X.asOf) }), xd = T2.fdShown(dd), xm = T2.fdShown(dm), d = s ? s.data() : [], m = d[0] ? d[0].rows : [], lv = d[1] ? d[1].rows : [];
    const pc1 = (v) => Math.round(v * 1000) / 10, tot = (sc) => pc1((m.find((r) => r[0].indexOf(sc) === 0 && r[1] === 'Fulfillment delta') || [])[4]), sumRoots = (sc) => pc1(m.filter((r) => r[0].indexOf(sc) === 0 && r[1] !== 'Fulfillment delta').reduce((a, r) => a + r[4], 0)); // the sheet holds the shown % as fractions (v1.32: formatted 0.0%)
    const leaves = (sc, side) => pc1(lv.filter((r) => r[0].indexOf(sc) === 0 && r[1] === side && r[2] !== side).reduce((a, r) => a + r[4], 0));
    return { has: !!s, def: s && s.def, heads: d[0] ? d[0].head.join('|') : '', dayTot: tot('The day'), dayWant: xd.tot, mtdTot: tot('Month to date'), mtdWant: xm.tot, roots: sumRoots('The day') === xd.tot && sumRoots('Month to date') === xm.tot, leaves: leaves('Month to date', 'Shortfall') === xm.sh && leaves('Month to date', 'Oversupply') === xm.ov,
      title: s && s.title, html: s ? /Root cause/.test(s.html()) && /Fulfillment delta/.test(s.html()) && !/fd-pm|Before you act|Reading these numbers/.test(s.html()) : false }; });
  check('deck slide “Fulfillment and its delta, MECE”: on by default, the day and the month to date each equal the delta split (their root causes add up to it, the tree leaves to each side), titled with the month-to-date story; its Excel sheet carries both tables', k6_fd.has && k6_fd.def && k6_fd.dayTot === k6_fd.dayWant && k6_fd.mtdTot === k6_fd.mtdWant && k6_fd.roots && k6_fd.leaves && k6_fd.heads === 'Scope|Root cause|Shortfall, % of Daily FC|Oversupply, % of Daily FC|Delta, % of Daily FC|KG' && /^Fulfillment [\d.]+% month to date/.test(k6_fd.title) && k6_fd.html, JSON.stringify(k6_fd));
  check('deck numbers: the days add up to the month, the running MTD ends at the MTD rate, MTD = the 360° matching for the month', k6_dk.sumOK && k6_dk.same && k6_dk.run && k6_dk.today && k6_dk.ms === k6_dk.asOf.slice(0, 8) + '01', JSON.stringify(k6_dk));
  await A.p.focus('.dk'); await A.p.keyboard.press('ArrowRight'); await sleep(500);
  const k6_dk2 = await A.p.evaluate(() => ({ i: window.__T2.DK.i, chart: !!document.querySelector('.dk-slide:not([hidden]) .su-script'), pos: document.querySelector('.dk-pos').textContent, prog: document.querySelector('.dk-prog i').style.width }));
  await A.p.keyboard.press('End'); await sleep(400); const k6_dk3 = await A.p.evaluate(() => ({ i: window.__T2.DK.i, pot: !!Chart.getChart(document.getElementById('dkCust')), next: document.querySelector('[data-dk="next"]').disabled }));
  await A.p.keyboard.press('Home'); await sleep(300); const k6_dk4 = await A.p.evaluate(() => window.__T2.DK.i);
  check('deck navigation: arrow keys, Home / End, a progress bar; each slide draws its charts when shown', k6_dk2.i === 1 && k6_dk2.chart && k6_dk2.pos === '2 / 14' && /^14\.28/.test(k6_dk2.prog) && k6_dk3.i === 13 && k6_dk3.pot && k6_dk3.next && k6_dk4 === 0, JSON.stringify([k6_dk2, k6_dk3, k6_dk4]));
  const k6_px = await A.p.evaluate(() => { const T2 = window.__T2, png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', shots = [0, 1, 2].map(() => ({ png, w: 1600, h: 900 }));
    const F = T2.dkPptxFiles(shots), b = T2.dkPptxBlob(shots); return b.arrayBuffer().then((ab) => { const z = XLSX.CFB.read(new Uint8Array(ab), { type: 'array' }), has = (p) => !!XLSX.CFB.find(z, '/' + p);
      return { parts: ['[Content_Types].xml', '_rels/.rels', 'ppt/presentation.xml', 'ppt/slides/slide3.xml', 'ppt/media/image3.png', 'ppt/slideMasters/slideMaster1.xml', 'ppt/theme/theme1.xml'].every(has), ids: (F['ppt/presentation.xml'].match(/<p:sldId /g) || []).length, wide: /cx="12192000" cy="6858000"/.test(F['ppt/presentation.xml']), type: b.type, zip: new Uint8Array(ab)[0] === 0x50 }; }); });
  check('deck download: a PowerPoint (.pptx, 16:9) with one picture per slide, zipped in the browser', k6_px.parts && k6_px.ids === 3 && k6_px.wide && k6_px.zip && /presentationml/.test(k6_px.type), JSON.stringify(k6_px));
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(900);
  const k6_dka = await A.p.evaluate(() => ({ n: document.querySelectorAll('.dk-slide').length, heat: document.querySelectorAll('.dk-heat td.hc').length, font: getComputedStyle(document.querySelector('.dk-title h1')).fontFamily }));
  check('Dune deck: a calendar heat slide (product and category × day) and serif titles', k6_dka.n === 15 && k6_dka.heat > 20 && /Georgia|serif/i.test(k6_dka.font), JSON.stringify(k6_dka));
  await A.p.evaluate(() => { const T2 = window.__T2; T2.DK.i = 0; }); await A.p.evaluate(() => { document.querySelector('[data-dkgo="10"]').click(); }); await sleep(400);
  const k6_hd = await A.p.evaluate(() => { const td = [...document.querySelectorAll('.dk-heat td.hc')].find((x) => !x.classList.contains('na')); const d = td.getAttribute('data-dkd'); td.click(); return d; }); await sleep(700);
  const k6_hd2 = await A.p.evaluate(() => ({ from: window.__T.S.f.from, to: window.__T.S.f.to, deck: !!document.querySelector('.dk') }));
  check('Dune calendar: clicking a day opens the deck on that day', k6_hd2.from === k6_hd && k6_hd2.to === k6_hd && k6_hd2.deck, JSON.stringify([k6_hd, k6_hd2]));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(500);
  await A.p.setViewportSize({ width: 412, height: 900 }); await sleep(500);
  const k6_dkm = await A.p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(300); await A.p.selectOption('#optTheme', 'light'); await sleep(400);
  check('deck at phone width (412 px): no sideways scroll', k6_dkm.sw <= k6_dkm.cw + 1, JSON.stringify(k6_dkm));
  // motion: on by default, off with reduced motion, never in captures
  await A.p.click('[data-anseg="rcview"][data-v="lines"]'); await sleep(500);
  const k6_mo = await A.p.evaluate(() => ({ anim: typeof window.__T2.moAnim() === 'object', staggered: document.querySelectorAll('#page .mo-in').length, h2c: (() => { const e = document.querySelector('#page .mo-in'); if (!e) return 'none'; document.documentElement.classList.add('h2c'); const a = getComputedStyle(e).animationName, o = getComputedStyle(e).opacity; document.documentElement.classList.remove('h2c'); return a + '|' + o; })() }));
  await A.p.emulateMedia({ reducedMotion: 'reduce' }); await A.p.click('#tabs [data-page="overview"]'); await sleep(200); await A.p.click('#tabs [data-page="rca"]'); await sleep(500);
  const k6_mo2 = await A.p.evaluate(() => ({ anim: window.__T2.moAnim(), staggered: document.querySelectorAll('#page .mo-in').length }));
  await A.p.emulateMedia({ reducedMotion: 'no-preference' });
  check('motion: staggered entrances and growing charts on the 360° page; none with reduced motion; captures show the finished state', k6_mo.anim && k6_mo.staggered > 3 && k6_mo.h2c === 'none|1' && k6_mo2.anim === false && k6_mo2.staggered === 0, JSON.stringify([k6_mo, k6_mo2]));
  const k8_an = await A.p.evaluate(() => ({ t: document.querySelectorAll('#page table.dk-full').length, c: !!Chart.getChart(document.getElementById('rcFullOrvex')) && !!Chart.getChart(document.getElementById('rcFullLumora')), ex: document.querySelector('#rcFullOrvex').closest('section').querySelector('.exnum').textContent, first: document.querySelector('#page .exnum').textContent, want: 'Exhibit ' + ([...document.querySelectorAll('#page section')].filter((x) => x.querySelector('.exnum')).indexOf(document.querySelector('#rcFullOrvex').closest('section')) + 1), seq: [...document.querySelectorAll('#page .exnum')].every((x, i) => x.textContent === 'Exhibit ' + (i + 1)), h: ['#rcFullOrvex', '#rcFullLumora'].map((i) => document.querySelector(i).closest('section').querySelector('h3').textContent.split(':')[0]).join(' | ') }));
  check('360° Analysis page: the full picture for Orvex and for Lumora under the daily stand-up (overall, fresh, frozen, consumer pack), exhibits numbered in order', k8_an.t === 2 && k8_an.c && k8_an.ex === k8_an.want && k8_an.seq && k8_an.first === 'Exhibit 1' && k8_an.h === 'Orvex — the full picture | Lumora — the full picture', JSON.stringify(k8_an));
  // focus slides: fresh orvex quality, frozen orvex late / not delivered, Lumora sizes
  const k8_u = await A.p.evaluate(() => { const T2 = window.__T2, F = (o) => Object.assign({ k: 'f', f: 0, a: 0, ch: 'Retail', dp: 'Westport' }, o), A = (o) => Object.assign({ k: 'a', f: 0, a: 0, ch: 'Retail', dp: 'Westport' }, o), d1 = '2026-08-03', d3 = '2026-08-05';
    const fc = [F({ d: d1, bp: 'Q1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'QA', desc: 'Frs-A-VN-HO20/30', f: 100 }), F({ d: d1, bp: 'Q2', p: 'Orvex', c: 'Fresh', s: '30/40', sku: 'QB', desc: 'Frs-B-VN-HO30/40', f: 50 }),
      F({ d: d1, bp: 'Z1', p: 'Orvex', c: 'Frozen', s: '30/40', sku: 'Z9', desc: 'A-VN-HOSO-30/40', f: 100 }), F({ d: d1, bp: 'Z2', p: 'Orvex', c: 'Frozen', s: '40/50', sku: 'Z8', desc: 'A-VN-HOSO-40/50', f: 80 }), F({ d: d1, bp: 'Z3', p: 'Orvex', c: 'Frozen', s: '20/30', sku: 'Z7', desc: 'A-VN-HOSO-20/30', f: 50 }),
      F({ d: d1, bp: 'B1', p: 'Lumora', c: 'Fresh', s: '800g-1000g', sku: 'B8', desc: 'Frs-BRMQ-WR-800-1000g', f: 200 }), F({ d: d1, bp: 'B2', p: 'Lumora', c: 'Fresh', s: '1000g-1400g', sku: 'B10', desc: 'Frs-BRMQ-WR-1000-1400g', f: 100 })];
    const ds = [A({ d: d1, bp: 'Q1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'QA', desc: 'Frs-A-VN-HO20/30', a: 60 }), A({ d: d1, bp: 'Q1', p: 'Orvex', c: 'Fresh', s: '20/30', sku: 'QB2', desc: 'Frs-B-VN-HO20/30', a: 40 }), A({ d: d1, bp: 'Q2', p: 'Orvex', c: 'Fresh', s: '30/40', sku: 'QA3', desc: 'Frs-A-VN-HO30/40', a: 50 }),
      A({ d: d3, bp: 'Z1', p: 'Orvex', c: 'Frozen', s: '30/40', sku: 'Z9', desc: 'A-VN-HOSO-30/40', a: 100 }), A({ d: d1, bp: 'Z3', p: 'Orvex', c: 'Frozen', s: '20/30', sku: 'Z7', desc: 'A-VN-HOSO-20/30', a: 20 }),
      A({ d: d1, bp: 'B1', p: 'Lumora', c: 'Fresh', s: '1000g-1400g', sku: 'B10', desc: 'Frs-BRMQ-WR-1000-1400g', a: 150 }), A({ d: d1, bp: 'B2', p: 'Lumora', c: 'Fresh', s: '1000g-1400g', sku: 'B10', desc: 'Frs-BRMQ-WR-1000-1400g', a: 100 })];
    const R = T2.rcRun(fc, ds, { win: 7 }), Q = T2.dkQual(R.lines.filter((f) => f.p === 'Orvex' && f.c === 'Fresh')), Z = T2.dkFz(R.lines.filter((f) => f.p === 'Orvex' && f.c === 'Frozen')), B = T2.dkSizes(R.lines.filter((f) => f.p === 'Lumora')), k = 'Fresh|800g-1000g';
    return { q: [Q.F, Q.chg, Q.down, Q.up, Q.pairs['A → B'], Q.pairs['B → A'], Q.m.A.A, Q.m.A.B].join(','), z: [Z.F, Z.b.ok, Z.b.l2, Z.b.none, Z.b.short, Z.lateKg, Z.avg].join(','), b: [B.F, B.rep[k], B.repBy[k]['1000g-1400g'], B.short[k], B.inS['Fresh|1000g-1400g'], B.inT, B.repT].join(','), full: ['Orvex', 'Lumora'].map((p) => { const Z = T2.dkFull(R.lines.filter((f) => f.p === p), R.overLines.filter((x) => x.p === p)); return p + ':' + Object.keys(Z.b).filter((k2) => Z.b[k2] > 0.5).map((k2) => k2 + '=' + Math.round(Z.b[k2])).join(',') + '/' + Z.base; }).join(' ') }; });
  check('focus slides: fresh orvex A→B 40 KG (downgrade) and B→A 50 KG (upgrade); frozen orvex 100 KG 2 days late, 80 KG never sent, 30 KG short; Lumora 800/1000 replaced by 1000/1400 150 KG + 50 KG short', k8_u.q === '150,90,40,50,40,50,60,40' && k8_u.z === '230,20,100,80,30,100,2' && k8_u.b === '300,150,150,50,100,100,150' && k8_u.full === 'Orvex:ok=80,qdown=40,qup=50,late=100,short=30,none=80/380 Lumora:ok=100,szup=150,short=50/300', JSON.stringify(k8_u));
  await A.p.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(800);
  const k8_d = await A.p.evaluate(() => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), L = X.R.lines, Q = T2.dkQual(L.filter((f) => f.p === 'Orvex' && f.c === 'Fresh')), Z = T2.dkFz(L.filter((f) => f.p === 'Orvex' && f.c === 'Frozen')), B = T2.dkSizes(L.filter((f) => f.p === 'Lumora'));
    let qm = 0; Object.keys(Q.m).forEach((o) => Object.keys(Q.m[o]).forEach((s) => { qm += Q.m[o][s]; })); Object.keys(Q.nd).forEach((o) => { qm += Q.nd[o]; });
    const zb = Object.keys(Z.b).reduce((a, k) => a + Z.b[k], 0), bb = B.inT + B.repT + B.shortT + B.noneT, el = (k) => document.querySelector('.dk-slide[data-dkkey="' + k + '"]');
    return { q: Math.abs(qm - Q.F) < 0.5, z: Math.abs(zb - Z.F) < 0.5, b: Math.abs(bb - B.F) < 0.5, F: [Q.F, Z.F, B.F].map(Math.round), mx: !!(el('shq') && el('shq').querySelector('.dk-mx')) && !!(el('bsize') && el('bsize').querySelector('.dk-mx')), fz: !!(el('shfz') && el('shfz').querySelector('canvas#dkShFz')) }; });
  const k8_f = await A.p.evaluate(() => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), sets = T2.dkFullLevels(X.R, 'Orvex').concat(T2.dkFullLevels(X.R, 'Lumora')), dsets = T2.dkFullLevels(X.R, 'Orvex', X.asOf).concat(T2.dkFullLevels(X.R, 'Lumora', X.asOf)), ok = (S) => S.every((s) => Math.abs(Object.keys(s.Z.b).reduce((a, k) => a + s.Z.b[k], 0) - s.Z.base) < 0.5 && Math.abs(s.Z.base - s.Z.F - s.Z.floor) < 0.5);
    const tbl = document.querySelector('.dk-slide[data-dkkey="fullsh"] table.dk-full'), an = document.querySelectorAll('#page table.dk-full').length, last = tbl && tbl.querySelector('tr.tot').textContent;
    return { p: sets.map((s) => s.p).join(','), ok: ok(sets) && ok(dsets), rows: tbl ? tbl.querySelectorAll('tbody tr').length : 0, last: /100\.0%/.test(last || ''), an }; });
  check('the full picture: per product at 4 levels (overall, fresh, frozen, consumer pack), fulfilled + quality down / up + size larger / smaller + category + late + short + not dispatched + floor balance = 100% (Daily FC + floor balance), month to date and the day', k8_f.p === 'Overall,Fresh,Frozen,Consumer Pack,Overall,Fresh,Frozen,Consumer Pack' && k8_f.ok && k8_f.rows === 11 && k8_f.last, JSON.stringify(k8_f));
  check('focus slides on the deck: the quality matrix, the frozen outcomes and the Lumora size split each add up to what was ordered', k8_d.q && k8_d.z && k8_d.b && k8_d.F.every((x) => x > 0) && k8_d.mx && k8_d.fz, JSON.stringify(k8_d));
  // deck v2: one scaler, Present with a fallback, Slides… picker, Export menu
  await A.p.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(800);
  const k7_sc = await A.p.evaluate(() => { const st = document.querySelector('.dk-stage'), sc = document.querySelector('.dk-scaler'), k = window.__T2.DK.k; return { k, w: st.clientWidth, h: parseFloat(st.style.height), t: sc.style.transform, kf: (() => { for (const ss of document.styleSheets) { try { for (const r of ss.cssRules) if (r.name === 'moUp') return r.cssRules.length; } catch (e) {} } return -1; })() }; });
  await A.p.focus('.dk'); await A.p.keyboard.press('ArrowRight'); await sleep(60);
  const k7_tr = await A.p.evaluate(() => ({ t: document.querySelector('.dk-scaler').style.transform, anim: document.querySelector('.dk-slide:not([hidden]) .dk-inner').getAnimations().length, scAnim: document.querySelector('.dk-scaler').getAnimations().length, slAnim: document.querySelector('.dk-slide:not([hidden])').getAnimations().length }));
  await A.p.keyboard.press('Home'); await sleep(300);
  check('deck: every slide is laid out at 1600 × 900 in one scaler that fits the page; slide transitions move only the inner layer; entrances fade to the element’s own opacity', Math.abs(k7_sc.k - k7_sc.w / 1600) < 0.002 && Math.abs(k7_sc.h - 900 * k7_sc.k) <= 1 && /scale\(/.test(k7_sc.t) && k7_tr.t === k7_sc.t && k7_tr.anim >= 1 && k7_tr.scAnim === 0 && k7_tr.slAnim === 0 && k7_sc.kf === 1, JSON.stringify([k7_sc, k7_tr]));
  await A.p.click('[data-dk="present"]'); await sleep(700); await A.p.mouse.move(700, 450); await sleep(250);
  const k7_fs = await A.p.evaluate(() => ({ fs: window.__T2.DK.fs, cls: document.querySelector('.dk').className, cur: getComputedStyle(document.querySelector('.dk-stage')).cursor, ptr: getComputedStyle(document.querySelector('.dk-ptr')).width, op: getComputedStyle(document.querySelector('.dk-ptr')).backgroundColor, k: window.__T2.DK.k }));
  await A.p.keyboard.press('Escape'); await sleep(400); const k7_fs2 = await A.p.evaluate(() => ({ fs: window.__T2.DK.fs, cls: document.querySelector('.dk').className }));
  await A.p.evaluate(() => { window.__rfs = Element.prototype.requestFullscreen; Element.prototype.requestFullscreen = function () { return Promise.reject(new Error('blocked')); }; });
  await A.p.click('[data-dk="present"]'); await sleep(500); const k7_ov = await A.p.evaluate(() => ({ fs: window.__T2.DK.fs, pos: getComputedStyle(document.querySelector('.dk')).position, exit: getComputedStyle(document.querySelector('.dk-exit')).display }));
  await A.p.click('[data-dk="exit"]'); await sleep(300); const k7_ov2 = await A.p.evaluate(() => { Element.prototype.requestFullscreen = window.__rfs; return window.__T2.DK.fs; });
  check('Present: full screen with a small translucent presenter dot instead of the pointer; where the browser blocks full screen, a full-window overlay; Esc or Exit leaves', !!k7_fs.fs && /dk-fs/.test(k7_fs.cls) && k7_fs.cur === 'none' && k7_fs.ptr === '14px' && /rgba\(.*0\.\d+\)/.test(k7_fs.op) && k7_fs2.fs === null && !/dk-fs/.test(k7_fs2.cls) && k7_ov.fs === 'overlay' && k7_ov.pos === 'fixed' && k7_ov.exit !== 'none' && k7_ov2 === null, JSON.stringify([k7_fs, k7_fs2, k7_ov, k7_ov2]));
  await A.p.click('[data-dk="slides"]'); await sleep(300);
  const k7_pk = await A.p.evaluate(() => { const L = [...document.querySelectorAll('.dk-pick li')]; return { n: L.length, on: L.filter((li) => li.querySelector('input').checked).length, opt: document.querySelectorAll('.dk-pick .dk-opt').length }; });
  await A.p.evaluate(() => { const li = (k) => document.querySelector('.dk-pick li[data-k="' + k + '"]'); li('week').querySelector('input').checked = true; li('late').querySelector('input').checked = true; li('cust').querySelector('input').checked = false; li('pc').querySelector('[data-mv="-1"]').click(); });
  await A.p.click('#modalRoot .btn.pri'); await sleep(900);
  const k7_pk2 = await A.p.evaluate(() => ({ keys: [...document.querySelectorAll('.dk-slide')].map((s) => s.getAttribute('data-dkkey')).join(','), late: !!document.querySelector('[data-dkkey="late"] .dk-h2'), btn: document.querySelector('[data-dk="slides"]').textContent }));
  check('Slides…: 24 slides to choose from (10 optional outside Dune, where the calendar is standard; the council is optional); ticking, unticking and moving them changes the deck', k7_pk.n === 24 && k7_pk.on === 14 && k7_pk.opt === 10 && k7_pk2.keys === 'title,standup,fdelta,fullsh,fullba,act,shq,shfz,bsize,mtd,daily,day,pc,week,late' && /15 of 24/.test(k7_pk2.btn), JSON.stringify([k7_pk, k7_pk2]));
  const k7_x = await A.p.evaluate(() => window.__T2.dkXlsxBlob().arrayBuffer().then((ab) => { const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellFormula: true }), ws = wb.Sheets['11 Day to day'], fd = wb.Sheets['3 Fulfillment delta'] ? XLSX.utils.sheet_to_json(wb.Sheets['3 Fulfillment delta'], { header: 1 }) : [], fs = Object.keys(ws).filter((k) => ws[k] && ws[k].f).map((k) => ws[k].f);
    return { names: wb.SheetNames.join('|'), f: fs.length, ex: fs[0], late: !!wb.Sheets['15 Late dispatch'] && !!wb.Sheets['7 Orvex fresh quality'] && !!wb.Sheets['9 Lumora sizes'] && !!wb.Sheets['4 Orvex full picture'] && !!wb.Sheets['5 Lumora full picture'] && !!wb.Sheets['2 Daily stand-up'], fdRows: fd.filter((r) => r.some((c) => c === 'Fulfillment delta')).length }; }));
  check('Export → Excel: a Contents sheet and one sheet per slide with its figures; on-time rates are live formulas', /^Contents\|1 Summary\|2 Daily stand-up\|3 Fulfillment delta\|4 Orvex full picture\|5 Lumora full picture\|6 Main failures\|7 Orvex fresh quality\|8 Orvex frozen\|9 Lumora sizes\|10 MTD bridge\|11 Day to day\|12 The day\|13 Product and category\|14 Week by week\|15 Late dispatch$/.test(k7_x.names) && k7_x.f > 10 && /^IF\(B\d+=0,"",C\d+\/B\d+\)$/.test(k7_x.ex) && k7_x.late && k7_x.fdRows >= 4, JSON.stringify(k7_x));
  const k7_pdf = await A.p.evaluate(() => { const jpg = Uint8Array.from(atob('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='), (c) => c.charCodeAt(0));
    return window.__T2.dkPdfBlob([{ jpg, w: 1, h: 1 }, { jpg, w: 1, h: 1 }]).arrayBuffer().then((ab) => { const t = new TextDecoder('latin1').decode(new Uint8Array(ab)); const x = /startxref\n(\d+)/.exec(t); return { head: t.slice(0, 8), count: /\/Count 2 /.test(t), box: /MediaBox \[0 0 960 540\]/.test(t), eof: /%%EOF\n$/.test(t), xref: x && t.slice(+x[1], +x[1] + 4) === 'xref', imgs: (t.match(/\/DCTDecode/g) || []).length }; }); });
  check('Export → PDF: one 16:9 page per slide (960 × 540 pt, JPEG), a valid cross-reference table', k7_pdf.head === '%PDF-1.4' && k7_pdf.count && k7_pdf.box && k7_pdf.eof && k7_pdf.xref && k7_pdf.imgs === 2, JSON.stringify(k7_pdf));
  await A.p.click('[data-dk="export"]'); await sleep(200);
  const k7_menu = await A.p.evaluate(() => ({ items: [...document.querySelectorAll('.dk-menu [data-dkx]')].map((b) => b.getAttribute('data-dkx')).join(','), open: !document.querySelector('.dk-menu').hidden }));
  const [k7_dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('[data-dkx="xlsx"]')]);
  check('Export menu: PDF, PowerPoint, Excel and this slide as PNG; Excel downloads the deck figures', k7_menu.open && k7_menu.items === 'pdf,pptx,xlsx,png' && /deck_\d{4}-\d\d-\d\d\.xlsx$/.test(k7_dl.suggestedFilename()), JSON.stringify([k7_menu, k7_dl.suggestedFilename()]));
  await A.p.evaluate(() => { localStorage.removeItem('of_dk_cfg'); localStorage.setItem('of_rc_view', '"lines"'); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(200);
  const k9_fp = await A.p.evaluate(() => { const wb = window.__T2.xlBuild(Object.assign(window.__T2.xlPrefs(), { what: 'full', dims: [], raw: false })), L = wb.Sheets['Fulfillment 360'], IL = wb.Sheets['F360 item lookup'];
    const fpF = Object.keys(L).filter((k) => /^G\d+$/.test(k) && L[k].f).map((k) => L[k]), vals = fpF.filter((c) => c.v).length;
    return { head: L.G1 && L.G1.v, il: IL.D1 && IL.D1.v, f: fpF.length ? fpF[0].f : '', vals, n: fpF.length, attr: !!window.__T.S.im && window.__T.S.im.attrs.some((a) => /fp size/i.test(a.label)) }; });
  await A.p.click('#tabs [data-page="rca"]'); await sleep(900);
  const k9_ui = await A.p.evaluate(() => { const th = [...document.querySelectorAll('#page table.rc-lines thead th')].map((t) => t.textContent), i = th.indexOf('FP size'), rows = [...document.querySelectorAll('#page table.rc-lines tbody tr')];
    return { after: th[i - 1], filled: rows.filter((r) => r.children[i] && r.children[i].textContent !== '—').length, rows: rows.length }; });
  check('FP size (finished product size) next to Size ordered: looked up in the item master by item code; in Excel a live XLOOKUP (INDEX/MATCH fallback) into F360 item lookup', k9_fp.head === 'FP size' && k9_fp.il === 'FP size' && /^IFERROR\(_xlfn\.XLOOKUP\(H\d+,'F360 item lookup'!\$A:\$A,'F360 item lookup'!\$D:\$D,""\),IFERROR\(INDEX\('F360 item lookup'!\$D:\$D,MATCH\(H\d+/.test(k9_fp.f) && k9_fp.n > 0 && (!k9_fp.attr || k9_fp.vals > 0) && k9_ui.after === 'HO/WR Size ordered' && (!k9_fp.attr || k9_ui.filled > 0), JSON.stringify([k9_fp, k9_ui]));
  // daily stand-up: the 45-second update and the top 10 orders not fulfilled, with manual orders and saved actions
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_su_scope'); localStorage.removeItem('of_su_sort'); localStorage.removeItem('of_su_grp'); window.__T2.applyFilters({ p: [], c: [], from: '', to: '' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const k11_s = await A.p.evaluate(() => { const T2 = window.__T2, D = T2.suDay(window.__T.slice()), txt = document.querySelector('#suText').textContent, rows = [...document.querySelectorAll('table.su-top tbody tr[data-suk]')], miss = rows.map((r) => parseFloat(r.children[10].textContent.replace(/,/g, '')));
    const dayRows = window.__T.S.rows.filter((r) => r.d === D.d), mDay = window.__T.agg(dayRows), K = T2.fdCalc({ from: D.d, to: D.d, rows: dayRows }), top = T2.suKpiRc(D)[0];
    return { txt, x: Math.round(D.kpi.fulfil * 100), y: Math.round((1 - D.kpi.fulfil) * 100), n: D.kOrders, kpiSame: Math.abs(mDay.fulfil - D.kpi.fulfil) < 1e-9 && Math.abs(K.short - D.kpi.short) < 1e-6, otif: Math.round(D.otif * 100), topName: top ? T2.suRcName(top.k).toLowerCase() : '', rows: rows.length, sorted: miss.every((v, i) => !i || v <= miss[i - 1]), ex: document.querySelector('#suText').closest('section').querySelector('.exnum').textContent }; });
  check('daily stand-up: the 45-second update speaks the KPI — [X]% fulfillment (the Fulfillment of the day, as the KPI card), [Y]% fulfillment delta with the KG short, the orders and the KG over, the top reason codes of that shortfall and the recovery priority — first on the 360° page', new RegExp('^Yesterday, we hit ' + k11_s.x + '% fulfillment on sales dispatches, leaving a ' + k11_s.y + '% fulfillment delta \\([\\d,]+ KG short on ' + k11_s.n + ' orders?(, [\\d,]+ KG over)?\\) due to .+\\. Today, my priority is .+ to keep today.s schedule on track\\. No major blockers, though I need a quick sync with').test(k11_s.txt) && k11_s.kpiSame && (!k11_s.topName || k11_s.txt.includes('due to ' + k11_s.topName)) && k11_s.ex === 'Exhibit 1', JSON.stringify(k11_s));
  check('top 10 orders on the Daily FC not on time in full (the order view): at most 10, largest OTIF gap first', k11_s.rows > 0 && k11_s.rows <= 10 && k11_s.sorted, JSON.stringify(k11_s));
  await A.p.fill('[data-suf="team"]', 'Dispatch and Transport'); await A.p.fill('[data-suf="sync"]', 'Planning'); await sleep(150);
  const k11_t = await A.p.evaluate(() => document.querySelector('#suText').textContent);
  await A.p.evaluate(() => document.querySelector('#suSave').click()); await sleep(900);
  const k11_v = await A.p.evaluate(() => { const st = window.__T.S.standup, d = Object.keys(st.days)[0]; return { d, team: st.days[d].team, sync: st.days[d].sync, txt: document.querySelector('#suText').textContent, inPayload: true }; });
  check('stand-up fields change the text as you type, and Save keeps them for that day (in the dashboard data for editors)', /coordinating with Dispatch and Transport/.test(k11_t) && /quick sync with Planning/.test(k11_t) && k11_v.team === 'Dispatch and Transport' && k11_v.sync === 'Planning' && /Dispatch and Transport/.test(k11_v.txt), JSON.stringify(k11_v));
  await A.p.evaluate(() => document.querySelector('[data-anseg="susort"][data-v="pct"]').click()); await sleep(700);
  const k11_p = await A.p.evaluate(() => { const p = [...document.querySelectorAll('table.su-top tbody tr[data-suk]')].map((r) => parseFloat(r.children[9].textContent)); return { p, ok: p.every((v, i) => !i || v >= p[i - 1]) }; });
  const k11_g = await A.p.evaluate(() => { const b = [...document.querySelectorAll('[data-anseg="sugrp"]')].filter((x) => x.getAttribute('data-v'))[0]; b.click(); return b.textContent.split(' (')[0]; }); await sleep(700);
  const k11_g2 = await A.p.evaluate(() => [...document.querySelectorAll('table.su-top tbody tr[data-suk]')].map((r) => r.children[11].textContent.trim()));
  await A.p.evaluate(() => { localStorage.setItem('of_su_grp', '""'); localStorage.setItem('of_su_sort', '"kg"'); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(900);
  check('top 10: sorted by % fulfilled (lowest first) or by volume, and filtered by the 360° group (quality, size, category, delay, short, not dispatched)', k11_p.ok && k11_g2.length > 0 && k11_g2.every((g) => g === k11_g), JSON.stringify([k11_p, k11_g, k11_g2.slice(0, 3)]));
  await A.p.evaluate(() => document.querySelector('#suAddBtn').click()); await sleep(200);
  await A.p.fill('[data-sua="cust"]', 'Manual Test Customer'); await A.p.fill('[data-sua="ord"]', '999999'); await A.p.fill('[data-sua="ful"]', '1'); await A.p.fill('[data-sua="action"]', 'Send the balance today');
  await A.p.evaluate(() => { document.querySelector('[data-sua="grp"]').value = 'late'; }); await A.p.evaluate(() => document.querySelector('#suAddSave').click()); await sleep(900);
  const k11_m = await A.p.evaluate(() => { const r = document.querySelector('table.su-top tbody tr[data-suk]'), st = window.__T.S.standup; return { first: r.children[2].textContent, grp: r.children[11].textContent.trim(), act: r.querySelector('[data-sun="action"]').value, n: st.manual.length, payload: !!window.__T2.suState().manual.length }; });
  await A.p.fill('table.su-top tbody tr[data-suk] [data-sun="owner"]', 'Takween'); await A.p.dispatchEvent('table.su-top tbody tr[data-suk] [data-sun="owner"]', 'change'); await sleep(400);
  const k11_o = await A.p.evaluate(() => { const st = window.__T.S.standup, k = Object.keys(st.notes).filter((x) => /^m\|/.test(x))[0]; return k ? st.notes[k].owner : ''; });
  await A.p.evaluate(() => document.querySelector('table.su-top [data-sudel]').click()); await sleep(900); const k11_d = await A.p.evaluate(() => ({ n: window.__T.S.standup.manual.length, first: (document.querySelector('table.su-top tbody tr[data-suk] td:nth-child(3)') || {}).textContent || '' }));
  check('add an order manually and save it: it joins the top 10 (marked manual) with its group and action; owners and statuses save; manual orders can be deleted', /^Manual Test Customer/.test(k11_m.first) && /manual/.test(k11_m.first) && k11_m.grp === 'Dispatch delay' && k11_m.act === 'Send the balance today' && k11_m.n === 1 && k11_o === 'Takween' && k11_d.n === 0 && !/Manual Test/.test(k11_d.first), JSON.stringify([k11_m, k11_o, k11_d]));
  // Exhibit 2: the totals window on top follows the slicers; custom reason codes when the list has no fit
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_su_scope'); localStorage.removeItem('of_su_sort'); localStorage.removeItem('of_su_grp'); window.__T2.applyFilters({ p: [], c: [], from: '', to: '' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const k14w = () => A.p.evaluate(() => { const T2 = window.__T2, D = T2.suDay(window.__T.slice()), w = document.querySelector('#suWin'), num = (i) => parseFloat(w.querySelectorAll('.su-wk b')[i].textContent.replace(/,/g, '')) || 0;
    return { inEx2: /Exhibit 2/.test(w.closest('section').querySelector('.exnum').textContent), fc: num(0), ful: num(1), not: num(2), sel: num(3), pct: w.querySelectorAll('.su-wk i')[1].textContent, f: Math.round(D.f), fail: Math.round(D.failKg), filt: w.querySelector('.su-wf').textContent, lab: w.querySelectorAll('.su-wk > span')[3].textContent }; });
  const k14a = await k14w();
  await A.p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex'], c: [], from: '', to: '' })); await sleep(1300);
  const k14b = await k14w();
  await A.p.evaluate(() => { const b = [...document.querySelectorAll('[data-anseg="sugrp"]')].filter((x) => x.getAttribute('data-v'))[0]; b.click(); }); await sleep(900);
  const k14c = await A.p.evaluate(() => { const w = document.querySelector('#suWin'), sel = parseFloat(w.querySelectorAll('.su-wk b')[3].textContent.replace(/,/g, '')), rows = [...document.querySelectorAll('table.su-top tbody tr[data-suk]')]; return { sel, lab: w.querySelectorAll('.su-wk > span')[3].textContent, g: rows.length ? rows[0].children[11].textContent.trim() : '' }; });
  await A.p.evaluate(() => { localStorage.setItem('of_su_grp', '""'); window.__T2.applyFilters({ p: [], c: [], from: '', to: '' }); }); await sleep(1200);
  check('Exhibit 2 opens with a totals window — Daily FC ordered, fulfilled on time and in full (KG and %), not on time in full (the OTIF gap: KG, % and orders), the top 10 shown, the top reason code — matching the stand-up figures', k14a.inEx2 && Math.abs(k14a.fc - k14a.f) <= 1 && Math.abs(k14a.not - k14a.fail) <= 1 && Math.abs(k14a.ful - (k14a.f - k14a.fail)) <= 1 && /% of the Daily FC/.test(k14a.pct) && /Top 10/.test(k14a.lab), JSON.stringify(k14a));
  check('the totals window follows every slicer (Product = Orvex changes ordered, fulfilled and not fulfilled and names the filter) and the group filter (its KG and share)', k14b.fc < k14a.fc && Math.abs(k14b.fc - k14b.f) <= 1 && Math.abs(k14b.not - k14b.fail) <= 1 && /Product: Orvex/.test(k14b.filt) && /No filters/.test(k14a.filt) && k14c.lab === k14c.g && k14c.sel > 0 && k14c.sel <= k14b.not, JSON.stringify([k14b, k14c]));
  const k14n = await A.p.evaluate(async () => { const s = document.querySelector('table.su-top tbody tr[data-suk] select.su-rc'), key = s.closest('tr').getAttribute('data-suk'), cur = s.value, has = !!s.querySelector('option[value="__new"]');
    s.value = '__new'; s.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 300)); const m = document.querySelector('#modalRoot .modal'), inp = document.querySelector('#suRcNew'); if (!inp) return { has, modal: !!m };
    inp.value = 'Truck breakdown'; [...m.querySelectorAll('.mfoot .btn')].find((b) => /Add code/.test(b.textContent)).click(); await new Promise((r) => setTimeout(r, 1100));
    const st = window.__T.S.standup, code = (st.codes || [])[0], rows = [...document.querySelectorAll('table.su-rcsum tbody tr')].map((r) => r.children[1].textContent), sel2 = document.querySelector('table.su-top tr[data-suk="' + CSS.escape(key) + '"] select.su-rc');
    const others = [...document.querySelectorAll('table.su-top select.su-rc')].every((x) => [...x.options].some((o) => o.textContent === 'Truck breakdown')), form = [...document.querySelectorAll('[data-sua="rc"] option')].some((o) => o.textContent === 'Truck breakdown');
    return { has, cur, code, note: (st.notes[key] || {}).rc, sel: sel2 && sel2.selectedOptions[0].textContent, inSum: rows.includes('Truck breakdown'), others, form, chip: !!document.querySelector('[data-surcdel]'), txt: document.querySelector('#suText').textContent.length > 0 }; });
  const k14d = await A.p.evaluate(async () => { const st = window.__T.S.standup, k = st.codes[0].k, again = window.__T2.suRcFind(JSON.parse(JSON.stringify(st)), 'truck  BREAKDOWN'), built = window.__T2.suRcFind({ codes: [] }, 'transport');
    document.querySelector('[data-surcdel]').click(); await new Promise((r) => setTimeout(r, 300)); [...document.querySelectorAll('#modalRoot .mfoot .btn')].find((b) => /Remove/.test(b.textContent)).click(); await new Promise((r) => setTimeout(r, 1100));
    const st2 = window.__T.S.standup; return { same: again === k, built, left: st2.codes.length, stale: Object.values(st2.notes).some((n) => n.rc === k), gone: ![...document.querySelectorAll('table.su-rcsum tbody tr')].some((r) => /Truck breakdown/.test(r.textContent)) }; });
  check('custom reason code: “+ Add a custom code…” in every reason-code list opens a box; the new code is saved on that order, offered for every order and in the add form, and counted in the delta by reason code', k14n.has && k14n.code && k14n.code.n === 'Truck breakdown' && k14n.note === k14n.code.k && k14n.sel === 'Truck breakdown' && k14n.inSum && k14n.others && k14n.form && k14n.chip, JSON.stringify(k14n));
  check('custom reason codes: the same name again (any case or spacing) reuses the code, a built-in name maps to the built-in code; removing a custom code sends its orders back to the suggestion', k14d.same && k14d.built === 'transport' && k14d.left === 0 && !k14d.stale && k14d.gone, JSON.stringify(k14d));
  // speed: the 360° page renders well within budget; each period's matching is computed once and reused
  const k15 = await A.p.evaluate(async () => { const T2 = window.__T2, tab = (pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click();
    tab('overview'); await new Promise((r) => setTimeout(r, 300)); let t0 = performance.now(); tab('rca'); const open = performance.now() - t0;
    t0 = performance.now(); T2.applyFilters({ p: ['Orvex'] }); const sl1 = performance.now() - t0; t0 = performance.now(); T2.applyFilters({ p: [] }); const sl2 = performance.now() - t0;
    const sl = window.__T.slice(), a = T2.rcSlice(sl), b = T2.rcSlice(sl); T2.applyFilters({ p: ['Lumora'] }); const c = T2.rcSlice(window.__T.slice()); T2.applyFilters({ p: [] });
    return { open: Math.round(open), sl1: Math.round(sl1), sl2: Math.round(sl2), reused: a === b, refilter: c !== a && c.f < a.f }; });
  check('speed: the 360° page opens and follows a slicer in well under 3 s on 27,000 rows (was 8 s); each period’s matching is computed once and reused, and recomputed when a slicer changes', k15.open < 3000 && k15.sl1 < 3000 && k15.sl2 < 3000 && k15.reused && k15.refilter, JSON.stringify(k15));
  // the midnight rule (v2.6.1: on by default): dispatch loaded 00:00–09:00 counts for the day before (delay loaded), except four customer codes
  const k12_u = await A.p.evaluate(() => { const T2 = window.__T2, S = window.__T.S, keep = S.settings.night;
    const tm = [T2.timeMin('01:30'), T2.timeMin('1:30 AM'), T2.timeMin('12:15 am'), T2.timeMin('11:05 PM'), T2.timeMin('24-Oct-26 05:59'), T2.timeMin(46319.0625), T2.timeMin(46319), T2.timeMin('24-Oct-26')];
    const iso = [T2.toISO('24-Oct-26 01:30'), T2.toISO('24/10/2026 1:30 AM'), T2.toISO('2026-10-24T05:59:00')];
    const mk = (bp, t, k) => ({ d: '2026-09-10', k: k || 'a', bp, t, v: 100, a: k === 'f' ? 0 : 100, f: k === 'f' ? 100 : 0, p: 'Orvex', c: 'Frozen', s: '20/30', sku: '1', desc: '' });
    /* v2.6.1: on by default, 00:00–09:00, four customer codes left on their loading date (also inside a longer customer name) */
    const R = [mk('LXX1', 90), mk('LXX2', 500), mk('LXX5', 560), mk('CXA000001', 90), mk('CXA000002 - Synthetic Trading', 60), mk('CXA000003', 300), mk('Synthetic Operation - CXA000004', 120), mk('TKEP000011', 90), mk('LXX3', 90, 'f'), mk('LXX4', null)], ds0 = (x) => R.map((r) => r.d + (r.dl ? '*' : '')).join(x || ',');
    S.settings.night = undefined; const n1 = T2.nightApply(R), a1 = R.map((r) => r.d + (r.dl ? '*' : '')), n2 = T2.nightApply(R), a2 = R.map((r) => r.d + (r.dl ? '*' : ''));
    S.settings.night = { on: false, end: 360, rev: 2 }; const nOld = T2.nightApply(R), aOld = ds0(); /* the v2.6.0 "off": reads the v2.6.1 defaults once */
    S.settings.night = { on: false, rev: 3 }; T2.nightApply(R); const a3 = R.map((r) => r.d + (r.dl ? '*' : '')); /* switched off by hand: stays off */
    S.settings.night = undefined; const B = [mk('LXB1', 539), mk('LXB2', 540), mk('CXA0000021', 60)]; T2.nightApply(B); const bnd = B.map((r) => r.d + (r.dl ? '*' : '')).join(',');
    const fc = mk('LZZ', null, 'f'); fc.d = '2026-09-09'; const ds = mk('LZZ', 90); T2.nightApply([ds]); const run = T2.rcRun([fc], [ds], { win: 7 }), al = run.lines[0].al[0];
    const ds2 = mk('LZZ', 560); T2.nightApply([ds2]); const run2 = T2.rcRun([fc], [ds2], { win: 7 });
    const pk = T2.packRows([ds])[0]; S.settings.night = keep;
    return { tm, iso, bnd, nOld, aOld, n1, n2, a1, a2, a3, cause: al.cause, dl: Math.round(al.dl), otif: run.otif, cause2: run2.lines[0].al[0].cause, pk0: pk[0], pk15: pk[15] }; });
  check('loading time read from the Date cell or a time column: Excel date-time fraction, "01:30", "1:30 AM", "12:15 am" = 00:15, "24-Oct-26 05:59"; the date still reads with a time on it', k12_u.tm.join(',') === '90,90,15,1385,359,90,,' && k12_u.iso.every((d) => d === '2026-10-24'), JSON.stringify(k12_u));
  check('midnight rule on by default (v2.6.1): loaded 00:00–09:00 → the day before, flagged delay loaded (01:30 and 08:20); 09:20 stays; CXA000001, CXA000002 (inside a longer name), CXA000003 and CXA000004 (inside a longer name) stay on their loading date; TKEP000011 is no longer left out; forecasts and rows without a time stay; running it twice changes nothing', k12_u.n1 === 3 && k12_u.a1.join(',') === '2026-09-09*,2026-09-09*,2026-09-10,2026-09-10,2026-09-10,2026-09-10,2026-09-10,2026-09-09*,2026-09-10,2026-09-10' && k12_u.a2.join(',') === k12_u.a1.join(','), JSON.stringify(k12_u.a1));
  check('the window is 00:00–09:00 exactly (08:59 moves, 09:00 stays) and an exempt code matches whole codes only (CXA0000021 is not CXA000002)', k12_u.bnd === '2026-09-09*,2026-09-10,2026-09-09*', k12_u.bnd);
  check('a setting saved by v2.6.0 (off) is not used — the v2.6.1 defaults apply; switched off by hand afterwards it stays off and restores every date', k12_u.nOld === 3 && k12_u.aOld === k12_u.a1.join(',') && k12_u.a3.every((d) => d === '2026-09-10'), JSON.stringify({ aOld: k12_u.aOld, a3: k12_u.a3 }));
  check('midnight rule in the 360° matching: a 01:30 load fulfils the day-before Daily FC on time and in full (its KG carried as delay loaded); at 09:20 it is dispatch delay; saved with its original date and time', k12_u.cause === 'exact' && k12_u.dl === 100 && k12_u.otif === 1 && k12_u.cause2 === 'late' && k12_u.pk0 === '2026-09-10' && k12_u.pk15 === 90, JSON.stringify(k12_u));
  await A.p.evaluate(() => { const S = window.__T.S, sl = window.__T.slice(); window.__k12Night = S.settings.night; let i = 0; S.rows.forEach((r) => { if (r.k === 'a' && r.a > 0 && r.d > sl.from && r.d <= sl.to && i < 25) { r.t = 75; i++; } }); window.__T2.rebuildIndex(); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const k12_def = await A.p.evaluate(() => ({ title: ([...document.querySelectorAll('#page section .vt h3')].find((h) => /after midnight/.test(h.textContent)) || {}).textContent, dl: window.__T.S.rows.filter((r) => r.dl).length, on: window.__T2.nightCfg().on, end: window.__T2.nightCfg().end, ex: window.__T2.nightCfg().ex.join(',') }));
  check('by default (v2.6.1) the 360° panel is “Delay loaded after midnight — counted for the day before”, window 00:00–09:00, with the four customer codes left on their own date', /^Delay loaded after midnight/.test(k12_def.title || '') && k12_def.on && k12_def.end === 540 && k12_def.ex === 'CXA000001,CXA000002,CXA000003,CXA000004' && k12_def.dl > 0, JSON.stringify(k12_def));
  await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  const k12_dq = await A.p.evaluate(() => { const li = [...document.querySelectorAll('#page li, #page .dq li, #page div')].map((n) => n.textContent).find((t) => /^Loading times on/.test(t.trim())); return li ? li.trim() : null; });
  check('the Data page counts the loading times from the rows with the window in force: 25 loaded 00:00–09:00, 25 counted for the day before, 0 left on their date', /^Loading times on 25 dispatch rows — 25 loaded 00:00–09:00: 25 counted for the day before, 0 left on their loading date/.test(k12_dq || ''), k12_dq);
  await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  await A.p.click('#page details.nt-cfg summary'); await A.p.uncheck('#ntOn'); await A.p.click('#ntSave'); await sleep(1500);
  const k12_off = await A.p.evaluate(() => { const sec = [...document.querySelectorAll('#page section')].find((s) => /after midnight/.test((s.querySelector('.vt h3') || {}).textContent || '')); return { title: sec && sec.querySelector('.vt h3').textContent, sheet: sec && sec.querySelector('.su-sheet').textContent, dl: window.__T.S.rows.filter((r) => r.dl).length, moved: window.__T.S.rows.filter((r) => r.od).length }; });
  check('with the rule off, the 360° panel says each dispatch stays on its own date and how much was loaded after midnight; no row is moved', /each dispatch on its own date \(the midnight rule is off\)/.test(k12_off.title || '') && /25 dispatch rows, .*each counted on its own loading date/.test(k12_off.sheet || '') && k12_off.dl === 0 && k12_off.moved === 0, JSON.stringify(k12_off));
  await A.p.click('#page details.nt-cfg summary'); await A.p.check('#ntOn'); await A.p.selectOption('#ntEnd', '600'); await A.p.fill('#ntEx', 'CXA000001 - Alpha Co, CXA000002, CXA000003, CXA000004'); await A.p.click('#ntSave'); await sleep(300);
  const k12_ex = await A.p.evaluate(() => ({ ex: window.__T2.nightCfg().ex.join(','), end: window.__T2.nightCfg().end, toast: (document.querySelector('.toast, #toast') || {}).textContent || '', lab: ((([...document.querySelectorAll('#page section')].find((x) => /after midnight/.test((x.querySelector('.vt h3') || {}).textContent || '')) || {}).querySelector || (() => null)).call([...document.querySelectorAll('#page section')].find((x) => /after midnight/.test((x.querySelector('.vt h3') || {}).textContent || '')), '.su-sheet') || {}).textContent || '' })); await sleep(1300);
  check('the exempt list keeps customer codes only: a pasted name and a hyphen are left out and named; the window can go to 10:00', k12_ex.ex === 'CXA000001,CXA000002,CXA000003,CXA000004' && k12_ex.end === 600 && /Not customer codes, left out: - ALPHA CO/.test(k12_ex.toast) && /00:00–10:00/.test(k12_ex.lab), JSON.stringify(k12_ex));
  await A.p.click('#page details.nt-cfg summary'); await A.p.selectOption('#ntEnd', '540'); await A.p.click('#ntSave'); await sleep(1500);
  const k12_on = await A.p.evaluate(() => ({ cfg: JSON.stringify(window.__T.S.settings.night), dl: window.__T.S.rows.filter((r) => r.dl).length, inFile: JSON.stringify(window.__T.S.settings).includes('"rev":3') }));
  check('switching it on in the 360° panel saves it in the settings (with the file and its backups) and moves the after-midnight loads to the day before', /"on":true/.test(k12_on.cfg) && /"rev":3/.test(k12_on.cfg) && /"end":540/.test(k12_on.cfg) && k12_on.dl === 25 && k12_on.inFile, JSON.stringify(k12_on));
  const k12_p = await A.p.evaluate(() => { const rows = [...document.querySelectorAll('table.nt-tbl tbody tr')], d = (s) => new Date(s + ' 2026');
    const ok = rows.every((r) => { const c = r.children[0].textContent, l = r.children[1].textContent; return /01:15$/.test(l) && (d(l.replace(/ 01:15$/, '')) - d(c)) / 864e5 === 1 && /Delay loaded/.test(r.textContent); });
    const sec = document.querySelector('table.nt-tbl').closest('section'); return { n: rows.length, ok, kg: sec.querySelector('.su-sheet b').textContent, cfg: !!sec.querySelector('#ntOn') && !!sec.querySelector('#ntEx') }; });
  await A.p.evaluate(() => { const S = window.__T.S; S.rows.forEach((r) => { if (r.t != null) delete r.t; }); S.settings.night = window.__k12Night; window.__T2.saveSettings(); window.__T2.rebuildIndex(); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1100);
  const k12_e = await A.p.evaluate(() => ({ dl: window.__T.S.rows.filter((r) => r.dl).length, empty: /no loading time/.test(([...document.querySelectorAll('#page section')].find((s) => /after midnight/.test((s.querySelector('.vt h3') || {}).textContent || '')) || {}).textContent || '') }));
  check('360°: "Delay loaded after midnight" lists each load (counted for the day before, loaded date and time, customer, KG, flag) with what it counted as, and the rule settings; without times it says how to add them', k12_p.n === 25 && k12_p.ok && /KG/.test(k12_p.kg) && k12_p.cfg && k12_e.dl === 0 && k12_e.empty, JSON.stringify([k12_p, k12_e]));
  // reason codes on the orders not fulfilled, and the delta by reason code
  const k12_r = await A.p.evaluate(() => { const T2 = window.__T2, D = T2.suDay(window.__T.slice()), sel = [...document.querySelectorAll('table.su-top tbody tr[data-suk] select.su-rc')], tbl = document.querySelector('table.su-rcsum'), tot = tbl.querySelector('tr.tot');
    const fam = sel.map((s) => s.querySelector('optgroup').label), fz = T2.suRcDef({ c: 'Frozen', p: 'Orvex', grp: 'late' }), fs = T2.suRcDef({ c: 'Fresh', p: 'Orvex', grp: 'quality' }), fs2 = T2.suRcDef({ c: 'Fresh', p: 'Orvex', grp: 'late' });
    return { n: sel.length, rows: document.querySelectorAll('table.su-top tbody tr[data-suk]').length, fam: [...new Set(fam)], totKg: parseFloat(tot.children[2].textContent.replace(/,/g, '')), fail: Math.round(D.failKg), defs: [fz, fs, fs2], txt: document.querySelector('#suText').textContent, codes: [...tbl.querySelectorAll('tbody tr:not(.tot) td:nth-child(2)')].map((x) => x.textContent) }; });
  check('reason codes: every order not on time in full gets one, suggested from its group — frozen: transport / not available / awaiting QC release / not yet produced; fresh orvex: quality change / backlog / not dispatched / delay in dispatch', k12_r.n === k12_r.rows && k12_r.n > 0 && k12_r.defs.join(',') === 'transport,qualchg,dispdelay' && k12_r.fam.every((f) => /^(Frozen|Consumer Pack|Fresh orvex|Fresh lumora)$/.test(f)), JSON.stringify(k12_r));
  check('OTIF gap by reason code: all the day\'s orders not on time in full by family and code in KG and % of the Daily FC, totalling the OTIF gap; the stand-up reason names the top codes of the Fulfillment delta with KG and %', Math.abs(k12_r.totKg - k12_r.fail) <= 1 && k12_r.codes.length > 0 && /due to [a-z /]+ on (frozen|fresh|consumer)[^(]+\([\d,]+ KG, [\d.]+%\)/.test(k12_r.txt), JSON.stringify(k12_r));
  const k12_c = await A.p.evaluate(async () => { const s = document.querySelector('table.su-top tbody tr[data-suk] select.su-rc'), k = s.closest('tr').getAttribute('data-suk'), def = s.getAttribute('data-def'); s.value = 'qc'; s.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 1000));
    const saved = (window.__T.S.standup.notes[k] || {}).rc, inSum = [...document.querySelectorAll('table.su-rcsum tbody tr')].some((r) => /Awaiting QC release/.test(r.textContent));
    const s2 = document.querySelector('table.su-top tr[data-suk="' + CSS.escape(k) + '"] select.su-rc'); s2.value = def; s2.dispatchEvent(new Event('change')); await new Promise((r) => setTimeout(r, 1000));
    return { saved, inSum, back: (window.__T.S.standup.notes[k] || {}).rc === undefined }; });
  check('change a reason code in the top 10: it saves with the actions and moves in the delta table; back to the suggestion clears it', k12_c.saved === 'qc' && k12_c.inSum && k12_c.back, JSON.stringify(k12_c));
  // the council: five advisors, anonymous peer review, chairman's verdict — rules on the page's numbers, nothing sent anywhere
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_cn_focus'); localStorage.setItem('of_cn_open', 'true'); window.__T2.applyFilters({ p: [], c: [], from: '', to: '' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const k13 = await A.p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), F = T2.cnFacts(sl, ''), R = T2.rcRun ? null : null, sec = document.querySelector('.cn-ver').closest('section'), heads = [...sec.querySelectorAll('.cn-ver h4')].map((h) => h.textContent);
    const lists = [...sec.querySelectorAll('.cn-ver > div')].map((d) => d.querySelectorAll('li').length || (d.querySelector('p') && d.querySelector('p').textContent.length > 20 ? 1 : 0));
    const cards = [...sec.querySelectorAll('.cn-card')].map((c) => ({ l: c.querySelector('.cn-l').textContent, n: c.querySelectorAll('li').length })), rev = sec.querySelectorAll('table.cn-rev tbody tr:not(.tot)').length;
    const A = T2.cnAdvise(F), Rv = T2.cnReview(F, A), Rv2 = T2.cnReview(F, T2.cnAdvise(F)), rc0 = F.rc[0], exp = A.exp.p[0] ? A.exp.p[0].t : '';
    const q = sec.querySelector('.cn-q').textContent, kg = parseFloat((q.match(/([\d,]+) KG ordered/) || [, '0'])[1].replace(/,/g, '')), slR = window.__T2.rcRun;
    const lift = rc0 ? ((F.ok + rc0.kg) / F.f * 100).toFixed(1) + '%' : '';
    return { heads, lists, cards, rev, kg, f: Math.round(F.f), fail: Math.round(F.fail), okFail: Math.abs(F.f - F.ok - F.fail) < 1, letters: [...new Set(cards.map((c) => c.l))].sort().join(''), same: JSON.stringify(Rv.letter) === JSON.stringify(Rv2.letter), votes: Object.values(Rv.votes).reduce((a, b) => a + b, 0), expLift: !!lift && exp.indexOf(lift) >= 0, lift, exp, txt: T2.cnText(F, A, Rv, T2.cnVerdict(F, A, Rv)) }; });
  check('the council on the 360° page: the question framed from the data (KG ordered = the page’s Daily FC), the verdict in five parts — agrees, clashes, blind spots, recommendation, the one thing to do first', k13.heads.join('|') === 'Where the council agrees|Where the council clashes|Blind spots the council caught|The recommendation|The one thing to do first' && k13.lists.every((n) => n > 0) && Math.abs(k13.kg - k13.f) <= 1 && k13.okFail, JSON.stringify(k13).slice(0, 900));
  check('five advisors (Contrarian, First Principles, Expansionist, Outsider, Executor) answer from their own angle, anonymised A–E with a fixed shuffle; five reviewers each vote once for the strongest and name a blind spot', k13.cards.length === 5 && k13.cards.every((c) => c.n > 0) && k13.letters === 'ABCDE' && k13.same && k13.rev === 5 && k13.votes === 5, JSON.stringify([k13.cards, k13.votes, k13.same]));
  check('the advisors’ numbers are the page’s numbers: fixing the top reason code lifts on time in full to (fulfilled + its KG) ÷ Daily FC; Copy the verdict gives the five parts as text', k13.expLift && /Where the council agrees:[\s\S]+Where the council clashes:[\s\S]+Blind spots the council caught:[\s\S]+The recommendation:[\s\S]+The one thing to do first:/.test(k13.txt), JSON.stringify([k13.lift, k13.exp]));
  await A.p.evaluate(() => document.querySelector('[data-anseg="cnfocus"][data-v="fz"]').click()); await sleep(1200);
  const k13f = await A.p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), F = T2.cnFacts(sl, 'fz'), R = T2.rcRun, q = document.querySelector('.cn-q').textContent, all = T2.cnFacts(sl, '');
    const want = all.f ? null : 0; const Fc = T2.cnFacts(sl, 'cp'); return { q: /for frozen\?/.test(q), cp: Fc.f > 0 && Fc.f < all.f && Math.abs(F.f + Fc.f + T2.cnFacts(sl, 'fs').f + T2.cnFacts(sl, 'fo').f - all.f) <= 1, kg: parseFloat((q.match(/([\d,]+) KG ordered/) || [, '0'])[1].replace(/,/g, '')), f: Math.round(F.f), less: F.f < all.f, on: document.querySelector('[data-anseg="cnfocus"].on').getAttribute('data-v') }; });
  await A.p.evaluate(() => { localStorage.removeItem('of_cn_focus'); localStorage.removeItem('of_cn_open'); });
  check('council focus: Frozen, Consumer Pack, fresh orvex or fresh lumora re-runs the council on that family alone — the four add up to the whole', k13f.q && k13f.cp && Math.abs(k13f.kg - k13f.f) <= 1 && k13f.less && k13f.on === 'fz', JSON.stringify(k13f));
  // v1.15: consumer pack apart from frozen; insights per product; depot cleaner; presenting zones
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], from: '', to: '' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const k16c = await A.p.evaluate(() => { const T2 = window.__T2, R = T2.rcSlice(window.__T.slice()), cards = [...document.querySelectorAll('.kpis.rc-cat .kpi')], kg = (k) => parseFloat(k.querySelector('.d').textContent.replace(/,/g, '')) || 0;
    const per = {}; R.lines.forEach((f) => { const o = per[f.c] || (per[f.c] = { f: 0, ok: 0 }); o.f += f.f; f.al.forEach((a) => { if (a.cause === 'exact' || a.cause === 'pack') o.ok += a.kg; }); });
    return { names: cards.map((k) => k.querySelector('.k').textContent), sum: Math.round(cards.reduce((a, k) => a + kg(k), 0)), f: Math.round(R.f), pct: cards.map((k) => k.querySelector('.val').textContent), want: Object.keys(per).sort().map((c) => c + ':' + (per[c].ok / per[c].f * 100).toFixed(1) + '%'), fam: T2.suRcFam({ c: 'Consumer Pack', p: 'Orvex' }) + ',' + T2.suRcFam({ c: 'Frozen', p: 'Orvex' }) }; });
  check('360°: Consumer Pack is read apart from Frozen — one metrics card each for Fresh, Frozen and Consumer Pack (on time in full of that category alone, adding up to the Daily FC), and its own reason-code family', k16c.names.join('|') === 'Fresh|Frozen|Consumer Pack' && Math.abs(k16c.sum - k16c.f) <= 2 && k16c.fam === 'cp,fz' && k16c.names.every((n, i) => k16c.want.some((w) => w === n + ':' + k16c.pct[i])), JSON.stringify(k16c));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1200);
  const k16i = await A.p.evaluate(() => { const it = window.__T.insights(window.__T.slice()), txt = it.map((w) => w.html.replace(/<[^>]+>/g, ''));
    return { sizes: txt.filter((t) => /sizes cause 80%/.test(t)), cust: txt.filter((t) => /^Customer /.test(t)), neg: txt.some((t) => /\(\d[\d,]*\) KG/.test(t)) }; });
  check('Overview insights name the product: the 80% sizes per product (Orvex / Lumora each), customers with Orvex and Lumora figures on their own lines, no "(80,608) KG" negatives', k16i.sizes.length > 0 && k16i.sizes.every((t) => /^(Orvex|Lumora): \d+ of \d+ sizes cause 80% of its [\d,]+ KG shortfall/.test(t)) && k16i.cust.length > 0 && k16i.cust.every((t) => /KG short in total/.test(t) && /(Orvex|Lumora) [\d,]+ KG short|(Orvex|Lumora) nothing short/.test(t)) && !k16i.neg, JSON.stringify(k16i));
  await A.p.evaluate(() => localStorage.setItem('of_dm_ch', '"*"')); await A.p.click('#tabs [data-page="overview"]'); await sleep(300); await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  const k16d = await A.p.evaluate(async () => { const T2 = window.__T2, T = window.__T, st = T2.dmStats(), sug = T2.dmSuggest(st), plan = st.filter((x) => x.plan), disp = st.filter((x) => x.state === 'disp');
    const by = (dp) => { const g = T.groupBy(T.slice().rows, ['dp']).filter((x) => x.dp === dp)[0]; return g ? { cdp: Math.round(g.m.cdp), a: Math.round(g.m.a) } : null; };
    const has = !!document.querySelector('.dm-tbl'), A0 = plan[0], D0 = disp[0], before = by(A0.dp), dBefore = by(D0.dp);
    [...document.querySelectorAll('[data-dmsel]')].forEach((c) => { c.checked = c.getAttribute('data-dmsel') === A0.dp || c.getAttribute('data-dmsel') === D0.dp; });
    document.querySelector('#dmName').value = 'Test route'; document.querySelector('#dmMerge').click(); await new Promise((r) => setTimeout(r, 1200));
    const after = by('Test route'), goneA = by(A0.dp), goneD = by(D0.dp), row = T.S.rows.find((r) => r.odp === D0.dp), packed = row ? T2.packRows([row])[0][8] : '', route = [...document.querySelectorAll('.dm-route b')].map((b) => b.textContent);
    const slicer = [...document.querySelectorAll('.dd[data-dim="dp"] .ddpop input, .dd[data-dim="dp"] input')].map((i) => i.value);
    document.querySelector('[data-dmun="Test route"]').click(); await new Promise((r) => setTimeout(r, 1200));
    const back = by(A0.dp), back2 = by(D0.dp);
    return { has, sug: sug.length, A0: A0.dp, D0: D0.dp, before, dBefore, after, goneA, goneD, packed, route, back, back2, left: (T.S.settings.depotRules || []).length }; });
  check('depot cleaner: ticked depots merge into one route — its CDP / Monthly FC and all the dispatch read together in every figure, the old names disappear, the original depot is saved on each row; Unmerge restores both', k16d.has && k16d.after && k16d.after.cdp === k16d.before.cdp + k16d.dBefore.cdp && k16d.after.a === k16d.before.a + k16d.dBefore.a && !k16d.goneA && !k16d.goneD && k16d.packed === k16d.D0 && k16d.route.includes('Test route') && JSON.stringify(k16d.back) === JSON.stringify(k16d.before) && JSON.stringify(k16d.back2) === JSON.stringify(k16d.dBefore) && k16d.left === 0, JSON.stringify(k16d));
  const k16s = await A.p.evaluate(() => { const T2 = window.__T2, d = (dp, plan, state) => ({ dp, plan, state }), s = T2.dmSuggest([d('Westport', true, 'ok'), d('Westport Bidhalls Market', false, 'disp'), d('Centralia', true, 'ok'), d('Centralia Bidhalls Market', false, 'disp'), d('Northfield', false, 'disp'), d('Eastbay', true, 'ok')]); return s.map((x) => x.depots.join(' + ') + ' → ' + x.route); });
  check('depot cleaner suggests joining a depot that dispatches with no CDP / Monthly FC to the forecast-holding depot that shares its name (Westport Bidhalls Market → Westport, Centralia Bidhalls Market → Centralia; Northfield, sharing no name, is left to you)', k16s.join('|') === 'Westport + Westport Bidhalls Market → Westport|Centralia + Centralia Bidhalls Market → Centralia' && k16s.every((t) => { const m = t.match(/^(.+?) \+ (.+) → (.+)$/); return m && m[1] === m[3] && m[2].split(' + ').every((d) => d.toLowerCase().split(/\s+/).some((w) => m[3].toLowerCase().split(/\s+/).includes(w))); }), JSON.stringify(k16s));
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"deck"'); localStorage.removeItem('of_dk_cfg'); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  await A.p.evaluate(() => document.querySelector('[data-dk="present"]').click()); await sleep(800);
  const vw = await A.p.evaluate(() => window.innerWidth), vh = await A.p.evaluate(() => window.innerHeight), di = () => A.p.evaluate(() => window.__T2.DK.i);
  const z0 = await di(); await A.p.mouse.move(vw * 0.93, vh * 0.55); await sleep(150); const zr = await A.p.evaluate(() => document.querySelector('.dk-ptr').className);
  await A.p.mouse.click(vw * 0.93, vh * 0.55); await sleep(700); const z1 = await di(); await A.p.mouse.move(vw * 0.05, vh * 0.55); await sleep(150); const zl = await A.p.evaluate(() => document.querySelector('.dk-ptr').className);
  await A.p.mouse.click(vw * 0.05, vh * 0.55); await sleep(700); const z2 = await di(); await A.p.mouse.click(vw * 0.5, vh * 0.55); await sleep(500); const z3 = await di(), zfs = await A.p.evaluate(() => !!window.__T2.DK.fs);
  await A.p.keyboard.press('Escape'); await sleep(400); await A.p.evaluate(() => localStorage.setItem('of_rc_view', '"lines"'));
  check('presenting: on the right fifth of the screen the dot turns into › and a click goes forward; on the left fifth ‹ goes back; the middle leaves the slide alone', z0 === 0 && /zr/.test(zr) && z1 === 1 && /zl/.test(zl) && z2 === 0 && z3 === 0 && zfs, JSON.stringify({ z0, zr, z1, zl, z2, z3, zfs }));
  // depot cleaner v1.16: per channel (Retail first), kept as a setting for every future upload, setup file
  await A.p.evaluate(() => localStorage.removeItem('of_dm_ch')); await A.p.click('#tabs [data-page="overview"]'); await sleep(300); await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  const k17a = await A.p.evaluate(async () => { const T2 = window.__T2, S = window.__T.S, ch = T2.dmCh(), st = T2.dmStats(ch), two = st.slice(0, 2).map((x) => x.dp), on = document.querySelector('[data-anseg="dmch"].on');
    const cnt = () => ({ inCh: S.rows.filter((r) => r.ch === ch && r.dp === 'Retail test route').length, outCh: S.rows.filter((r) => r.ch !== ch && r.dp === 'Retail test route').length, outKept: S.rows.filter((r) => r.ch !== ch && two.indexOf(r.dp) >= 0).length });
    document.querySelectorAll('[data-dmsel]').forEach((c) => { c.checked = two.indexOf(c.getAttribute('data-dmsel')) >= 0; }); document.querySelector('#dmName').value = 'Retail test route'; document.querySelector('#dmMerge').click(); await new Promise((r) => setTimeout(r, 1300));
    return { ch, on: on && on.getAttribute('data-v'), two, rules: S.settings.depotRules, n: cnt(), saved: (document.querySelector('#dmSaved') || {}).textContent || '' }; });
  check('depot cleaner works per channel — Retail by default: the merge changes Retail rows only, the same depots in other channels keep their own name, and the saved setup lists the channel', k17a.ch === 'Retail' && k17a.on === 'Retail' && k17a.rules.length === 2 && k17a.rules.every((r) => r.ch === 'Retail' && r.to === 'Retail test route') && k17a.n.inCh > 0 && k17a.n.outCh === 0 && /Retail: 1 route \(2 depots\)/.test(k17a.saved), JSON.stringify(k17a));
  // a separate session, so clearing the data does not touch the rest of this run
  const DC = await open(browser, url); await loadFiles(DC.p, [XL]); await sleep(600);
  await DC.p.evaluate(() => { const T2 = window.__T2; T2.dmSet(T2.dmStats('Retail').slice(0, 2).map((x) => x.dp), 'Retail test route', 'Retail'); T2.rebuildIndex(); });
  const k17b = await DC.p.evaluate(async () => { const S = window.__T.S, before = S.rows.filter((r) => r.dp === 'Retail test route').length; window.confirm = () => true; document.querySelector('#tabs [data-page="data"]').click(); await new Promise((r) => setTimeout(r, 900)); document.querySelector('#btnClear').click(); await new Promise((r) => setTimeout(r, 1200)); return { before, rows: S.rows.length, rules: (S.settings.depotRules || []).length }; });
  await loadFiles(DC.p, [XL]); await sleep(800);
  const k17c = await DC.p.evaluate(() => { const S = window.__T.S; return { rows: S.rows.length, merged: S.rows.filter((r) => r.dp === 'Retail test route').length, other: S.rows.filter((r) => r.ch !== 'Retail' && r.dp === 'Retail test route').length, inData: (window.__T2.dataPayload().depotRules || []).length }; });
  await DC.ctx.close();
  check('the depot setup is a setting: it survives Clear all data, applies to the next upload exactly as before, and goes into the data and every backup', k17b.before > 0 && k17b.rows === 0 && k17b.rules === 2 && k17c.rows > 20000 && k17c.merged === k17b.before && k17c.other === 0 && k17c.inData === 2, JSON.stringify([k17b, k17c]));
  const setupFile = path.join(TMP, 'Depot_setup_test.json'); fs.writeFileSync(setupFile, JSON.stringify({ kind: 'of-depot-setup', v: 1, rules: [{ ch: 'Retail', dp: k17a.two[0], to: 'Loaded route' }, { ch: '*', dp: '__proto__', to: 'x' }, { ch: 'Retail', dp: 'Same', to: 'Same' }] }));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(300); await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  await A.p.evaluate(() => { window.confirm = () => true; }); await A.p.setInputFiles('#dmFile', setupFile); await sleep(1500);
  const k17d = await A.p.evaluate(() => { const S = window.__T.S; return { rules: S.settings.depotRules, merged: S.rows.filter((r) => r.dp === 'Loaded route').length, dl: !document.querySelector('#dmDl').disabled }; });
  await A.p.evaluate(async () => { window.__T.S.settings.depotRules = []; window.__T2.rebuildIndex(); localStorage.removeItem('of_dm_ch'); });
  check('Download depot setup / Load depot setup carry the rules to another copy; a loaded file is cleaned (no __proto__, no self-merge) and applied at once', k17d.rules.length === 1 && k17d.rules[0].to === 'Loaded route' && k17d.merged > 0 && k17d.dl, JSON.stringify(k17d));
  // depot cleaner v1.17: "Reads as" is typed or picked per depot
  await A.p.evaluate(() => localStorage.removeItem('of_dm_ch')); await A.p.click('#tabs [data-page="overview"]'); await sleep(300); await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  const k18dp = await A.p.evaluate(() => { const st = window.__T2.dmStats(window.__T2.dmCh()); return [st[0].dp, st[1].dp]; });
  const k18sel = (dp) => 'select[data-dmas="' + dp.replace(/"/g, '\\"') + '"]';
  const k18set = async (dp, v) => { if (v === '__custom' || !(await A.p.evaluate(([s, v]) => [...document.querySelector(s).options].some((o) => o.value === v), [k18sel(dp), v]))) {
      await A.p.selectOption(k18sel(dp), '__custom'); await sleep(300); await A.p.fill('#dmCustom', v); await A.p.press('#dmCustom', 'Enter'); } else await A.p.selectOption(k18sel(dp), v); await sleep(1300); };
  await k18set(k18dp[0], 'Typed route');
  const k18a = await A.p.evaluate((d) => { const S = window.__T.S, sel = document.querySelector('select[data-dmas="' + d[1] + '"]'); return { rules: S.settings.depotRules, read: S.rows.filter((r) => r.ch === 'Retail' && r.odp === d[0] && !(r._f && 'dp' in r._f)).every((r) => r.dp === 'Typed route') /* v3.0.8: a customer-master depot wins over the file's */, list: [...sel.options].map((o) => o.value), val: document.querySelector('select[data-dmas="' + d[0] + '"]').value, custom: [...sel.options].some((o) => o.value === '__custom' && /Custom name/.test(o.textContent)) }; }, k18dp);
  await k18set(k18dp[1], 'Typed route'); const k18b = await A.p.evaluate(() => (window.__T.S.settings.depotRules || []).filter((r) => r.to === 'Typed route').length);
  await k18set(k18dp[0], ''); await k18set(k18dp[1], '');
  const k18c = await A.p.evaluate((d) => ({ rules: (window.__T.S.settings.depotRules || []).length, back: window.__T.S.rows.filter((r) => r.ch === 'Retail' && (r.odp || r.dp) === d[0] && !(r._f && 'dp' in r._f)).every((r) => r.dp === d[0] && !r.odp), ph: document.querySelector('select[data-dmas="' + d[0] + '"]').selectedOptions[0].textContent }), k18dp);
  await A.p.evaluate(() => { window.__T.S.settings.depotRules = []; window.__T2.rebuildIndex(); });
  check('depot cleaner: “Reads as” is a dropdown for each depot — + Custom name… opens a box and the typed name becomes a route (in the channel shown), offered in the other depots’ lists; picking a route applies at once; “itself” undoes it', k18a.rules.length === 1 && k18a.rules[0].ch === 'Retail' && k18a.rules[0].to === 'Typed route' && k18a.read && k18a.list.includes('Typed route') && k18a.custom && k18a.val === 'Typed route' && k18b === 2 && k18c.rules === 0 && k18c.back && k18c.ph === 'itself', JSON.stringify([k18a, k18b, k18c]));
  // 360° — every angle, every delta
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); ['of_ra_dim', 'of_ra_sort', 'of_ra_all'].forEach((k) => localStorage.removeItem(k)); window.__T2.applyFilters({ p: [], c: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const k19 = await A.p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), R = T2.rcSlice(sl), pr = T2.hlPrevRange(sl.from, sl.to), P = T2.rcSlice({ from: pr.from, to: pr.to }), sec = document.querySelector('table.ra-tbl').closest('section');
    const num = (td) => parseFloat(td.textContent.replace(/[,+−]/g, '')) || 0, rows = [...sec.querySelectorAll('table.ra-tbl tbody tr:not(.tot)')], tot = sec.querySelector('table.ra-tbl tr.tot'), by = T2.raRows(R, 'bp'), pb = T2.raRows(P, 'bp');
    const sumF = Object.values(by).reduce((a, x) => a + x.f, 0), sumMiss = Object.values(by).reduce((a, x) => a + x.miss, 0), ok = R.by.exact + R.by.pack;
    const sorted = rows.every((r, i) => !i || num(rows[i - 1].children[4]) >= num(r.children[4]));
    const k = rows[0].getAttribute('data-rak'), x = by[k], y = pb[k], dpp = x && y && x.otif != null && y.otif != null ? x.otif - y.otif : null, now = x ? x.otif : null, was = y ? y.otif : null, cell = rows[0].children[3].querySelector('.ra-d');
    const ledger = [...sec.querySelectorAll('.ra-ledger .ra-li')].map((l) => l.textContent), movers = sec.querySelectorAll('.ra-mv li').length, risks = rows.map((r) => (r.querySelector('.ra-risk') || {}).textContent || '');
    const under = Math.round(rows.reduce((a, r) => a + num(r.children[7]), 0)), over = Math.round(rows.reduce((a, r) => a + num(r.children[8]), 0));
    return { dims: [...sec.querySelectorAll('[data-anseg="radim"]')].map((b) => b.textContent), nrows: rows.length, totF: num(tot.children[1]), f: Math.round(R.f), sumF: Math.round(sumF), totMiss: num(tot.children[4]), miss: Math.round(R.f - ok), sumMiss: Math.round(sumMiss), sorted, dpp, now, was, cellTip: cell ? cell.title : '', cellTxt: cell ? cell.textContent : '', cellCls: cell ? cell.className : '', ledger, movers, risks, k, hasPrev: P.f > 0, totUnder: num(tot.children[7]), wantUnder: Math.round(R.by.short + R.by.none), totOver: num(tot.children[8]), wantOver: Math.round(R.over), ex: sec.querySelector('.exnum').textContent }; });
  const k19want = k19.dpp == null ? '—' : tRate(k19.now, k19.was), k19cls = k19.dpp == null ? 'ra-na' : Math.abs(k19.dpp) < 0.0005 ? 'ra-zero' : k19.dpp < 0 ? 'ra-neg' : 'ra-pos';
  check('360° every angle: eight angles (Customer, Channel, Depot / route, Product, Family, Category, HO/WR Size, SKU); the table’s totals are the page’s Daily FC, OTIF gap, never dispatched (the backlog) and floor balance; rows sorted by OTIF gap, top 12 shown', k19.dims.join('|') === 'Customer|Channel|Depot / route|Product|Family|Category|HO/WR Size|SKU' && k19.nrows === 12 && Math.abs(k19.totF - k19.f) <= 1 && Math.abs(k19.sumF - k19.f) <= 1 && Math.abs(k19.totMiss - k19.miss) <= 1 && Math.abs(k19.sumMiss - k19.miss) <= 1 && Math.abs(k19.totUnder - k19.wantUnder) <= 1 && Math.abs(k19.totOver - k19.wantOver) <= 1 && k19.sorted, JSON.stringify(k19).slice(0, 800));
  check('every delta highlighted: Δ vs the previous period of the same length = on time in full now − then, shown as both rates and the relative change — 80.0% → 85.0% (+6.25%) — in red / green, the difference in percentage points only on hover; the ledger lists the OTIF gap, previous period, never dispatched, floor balance / net error, top reason code and day to day; the movers name what fell and what improved; each row carries a risk flag', k19.hasPrev && k19.cellTxt === k19want && (k19.dpp == null || / percentage points \(/.test(k19.cellTip)) && k19.cellCls.indexOf(k19cls) >= 0 && k19.ledger.length >= 6 && /^OTIF gap/.test(k19.ledger[0]) && /Against the previous period/.test(k19.ledger[1]) && k19.ledger.some((l) => /Never dispatched/.test(l)) && k19.ledger.some((l) => /Floor Balance \/ Off-Forecast Order/.test(l) && /net error/.test(l)) && k19.ledger.some((l) => /Top reason code/.test(l)) && k19.ledger.some((l) => /Day to day/.test(l)) && k19.movers > 0 && k19.risks.some((r) => /Short|Excess|Both/.test(r)), JSON.stringify([k19.cellTxt, k19want, k19.cellCls, k19.ledger.length, k19.movers, k19.risks.slice(0, 3)]));
  await A.p.evaluate(() => document.querySelector('[data-anseg="radim"][data-v="dp"]').click()); await sleep(900);
  const k19d = await A.p.evaluate(() => { const T2 = window.__T2, R = T2.rcSlice(window.__T.slice()), by = T2.raRows(R, 'dp'), rows = [...document.querySelectorAll('table.ra-tbl tbody tr:not(.tot)')], tot = document.querySelector('table.ra-tbl tr.tot'), num = (td) => parseFloat(td.textContent.replace(/,/g, '')) || 0;
    return { labels: rows.map((r) => r.children[0].textContent), keys: Object.keys(by).length, totF: num(tot.children[1]), f: Math.round(R.f), head: document.querySelector('table.ra-tbl th').textContent }; });
  await A.p.evaluate(() => document.querySelector('[data-anseg="radim"][data-v="bp"]').click()); await sleep(900);
  await A.p.evaluate(() => { const b = document.querySelector('#raAll'); if (b) b.click(); }); await sleep(900);
  const k19all = await A.p.evaluate(() => { const T2 = window.__T2, R = T2.rcSlice(window.__T.slice()), n = Object.keys(T2.raRows(R, 'bp')).length; return { rows: document.querySelectorAll('table.ra-tbl tbody tr:not(.tot)').length, n, btn: (document.querySelector('#raAll') || {}).textContent || '' }; });
  await A.p.evaluate(() => document.querySelector('table.ra-tbl tbody tr.click').click()); await sleep(900);
  const k19f = await A.p.evaluate(() => ({ bp: window.__T.S.f.bp.slice(), key: document.querySelector('table.ra-tbl tbody tr').getAttribute('data-rak'), rows: document.querySelectorAll('table.ra-tbl tbody tr:not(.tot)').length }));
  await A.p.evaluate(() => { ['of_ra_dim', 'of_ra_sort', 'of_ra_all'].forEach((k) => localStorage.removeItem(k)); window.__T2.applyFilters({ p: [], c: [], bp: [], from: '', to: '' }); }); await sleep(600);
  check('the angle switches (Depot / route lists the routes, same totals), Show all lists every value, and a row click filters the whole dashboard to that value', k19d.head === 'Depot / route' && k19d.labels.length === Math.min(12, k19d.keys) && k19d.keys > 0 && Math.abs(k19d.totF - k19d.f) <= 1 && k19all.rows === k19all.n && k19all.n > 12 && /Top 12 only/.test(k19all.btn) && k19f.bp.length === 1 && k19f.bp[0] === k19f.key && k19f.rows === 1, JSON.stringify([k19d, k19all, k19f]));
  // 360° overview — the OTIF gap by cause (v1.24; a measure since v1.28): product, category, HO/WR Size (setup order, product totals), channel, depot
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.setItem('of_ov_meas', '"otif"'); localStorage.removeItem('of_ov_ang'); window.__T2.applyFilters({ p: [], c: [], ch: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1500);
  const ov = await A.p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), R = T2.rcSlice(sl), sec = document.querySelector('.ov'); if (!sec) return null;
    const num = (s) => { const t = String(s).replace(/[,%+−]/g, '').trim(); return t === '—' || t === '' ? 0 : parseFloat(t) || 0; };
    const heads = [...sec.querySelectorAll('h4.ov-h')].map((h) => h.textContent), ok = R.by.exact + R.by.pack;
    const tbls = [...sec.querySelectorAll('table.ov-tbl')].map((t) => { const hs = [...t.tHead.rows[0].cells].map((c) => c.textContent.trim()), fi = hs.indexOf('Daily FC KG'), di = hs.indexOf('OTIF gap'), ci = hs.findIndex((h) => /^Quality/.test(h));
      const rows = [...t.tBodies[0].rows].filter((r) => !r.classList.contains('tot')); let sumF = 0, worst = 0;
      rows.forEach((r) => { const off = r.cells.length - hs.length, c = (i) => r.cells[i + off]; sumF += num(c(fi).textContent); let s2 = 0; for (let k = 0; k < 6; k++) s2 += num(c(ci + k).textContent); worst = Math.max(worst, Math.abs(s2 - num(c(di).textContent))); });
      return { first: hs[0], second: hs[1], causes: hs.slice(ci, ci + 6), n: rows.length, sumF: Math.round(sumF), worst: +worst.toFixed(2) }; });
    const SO = { Orvex: ['10/20', '20/30', '30/40', '35/45', '40/50', '50/60', '60/70', '70/80', '80/100', '>100', 'Mixed'], Lumora: ['Below 600g', '600g-800g', '800g-1000g', '1000g-1400g', '1400g-1800g', '1800g-2300g', '2300g-3000g', '3000g+', 'Mixed'] };
    const st = [...sec.querySelectorAll('table.ov-tbl')][2], byP = {}, totP = {}; let cur = null;
    [...st.tBodies[0].rows].forEach((r) => { if (r.classList.contains('tot')) { totP[r.cells[0].textContent.replace(' total', '')] = num(r.cells[1].textContent); return; } const pc = r.querySelector('td.ov-p'); if (pc) cur = pc.textContent; const sz = r.querySelector('td.ov-s').textContent, fc = num(r.querySelector('td.ov-s').nextElementSibling.textContent); (byP[cur] = byP[cur] || []).push([sz, fc]); });
    const order = Object.keys(byP).every((p) => { const L = byP[p].map((x) => x[0]).filter((z) => SO[p] && SO[p].includes(z)); return L.every((z, i) => !i || SO[p].indexOf(L[i - 1]) < SO[p].indexOf(z)); });
    const mixedLast = Object.keys(byP).every((p) => { const L = byP[p].map((x) => x[0]); return L.indexOf('Mixed') < 0 || L.filter((z) => !/^\(/.test(z)).pop() === 'Mixed'; });
    const totsOk = Object.keys(byP).every((p) => Math.abs(byP[p].reduce((a, x) => a + x[1], 0) - totP[p]) <= 2);
    const pr = T2.hlPrevRange(sl.from, sl.to), P = T2.rcSlice({ from: pr.from, to: pr.to }), ch = [...sec.querySelectorAll('table.ov-tbl')][3], r0 = ch.tBodies[0].rows[0], k0 = r0.cells[0].textContent;
    const now = T2.ovAgg(R.lines, (f) => f.ch)[k0], was = T2.ovAgg(P.lines, (f) => f.ch)[k0], dpp = now && was ? now.fd - was.fd : null, dTxt = r0.cells[r0.cells.length - 1].textContent;
    return { heads, tbls, f: Math.round(R.f), big: sec.querySelector('.ov-big b').textContent, want: (R.f ? (R.f - ok) / R.f * 100 : 0).toFixed(1) + '%', order, mixedLast, totsOk, byP: Object.fromEntries(Object.entries(byP).map(([p, L]) => [p, L.map((x) => x[0]).join(',')])),
      dTxt, dpp, dNow: now ? now.fd : null, dWas: was ? was.fd : null, legend: sec.querySelectorAll('.ov-leg span').length, mix: sec.querySelectorAll('.ov-mix span').length }; });
  check('360° overview, OTIF gap: five angles — product, category, HO/WR Size, channel, depot — each adds up to the page’s Daily FC; the headline OTIF gap is 100 % − on time in full; a legend and a cause bar', !!ov && ov.heads.join('|') === 'By product|By category|By HO/WR Size|By channel|By depot' && ov.tbls.every((t) => Math.abs(t.sumF - ov.f) <= 3) && ov.big === ov.want && ov.legend === 6 && ov.mix > 0, JSON.stringify(ov && { heads: ov.heads, sums: ov.tbls.map((t) => t.sumF), f: ov.f, big: ov.big, want: ov.want }));
  check('OTIF gap by cause: in every row the six cause columns (quality, size, category, delay, short, nothing dispatched — % of its Daily FC) add up to its OTIF gap', !!ov && ov.tbls.every((t) => t.causes.join('|') === 'Quality|Size|Category|Delay|Short|Nothing disp.' && t.worst <= 0.35), JSON.stringify(ov && ov.tbls.map((t) => [t.first, t.worst])));
  check('the HO/WR Size table lists sizes by product in the setup order (10/20 … >100, Mixed; Below 600g … 3000g+, Mixed), Mixed last, with product totals that add up', !!ov && ov.tbls[2].first === 'Product' && ov.tbls[2].second === 'HO/WR Size' && ov.order && ov.mixedLast && ov.totsOk, JSON.stringify(ov && ov.byP));
  check('Δ vs previous = the OTIF gap in the previous period of the same length → now, and the relative change (up is worse)', !!ov && ov.dTxt === (ov.dpp == null ? '—' : tRate(ov.dNow, ov.dWas)), JSON.stringify(ov && [ov.dTxt, ov.dNow, ov.dWas]));
  await A.p.evaluate(() => document.querySelector('[data-anseg="ovang"][data-v="s"]').click()); await sleep(900);
  const ov2 = await A.p.evaluate(() => [...document.querySelectorAll('.ov h4.ov-h')].map((h) => h.textContent));
  await A.p.evaluate(() => document.querySelector('[data-anseg="ovang"][data-v="all"]').click()); await sleep(900);
  const ovCh = await A.p.evaluate(() => { const r = [...document.querySelectorAll('.ov table.ov-tbl')][3].querySelector('tbody tr.click'); const k = r.cells[0].textContent; r.click(); return k; }); await sleep(900);
  const ovF = await A.p.evaluate(() => window.__T.S.f.ch.slice());
  await A.p.evaluate(() => { localStorage.removeItem('of_ov_ang'); window.__T2.applyFilters({ p: [], c: [], ch: [], from: '', to: '' }); }); await sleep(600);
  check('Show picks one angle (HO/WR Size alone) or all five; a row click filters the dashboard to that value', ov2.join('|') === 'By HO/WR Size' && JSON.stringify(ovF) === JSON.stringify([ovCh]), JSON.stringify([ov2, ovCh, ovF]));
  // the same overview on the Fulfillment delta (v1.28, the default): MECE by angle — the values of each angle add up to the panel, cell for cell
  await A.p.evaluate(() => { localStorage.removeItem('of_ov_meas'); localStorage.removeItem('of_ov_ang'); window.__T2.applyFilters({ p: [], c: [], ch: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const ovd = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), X = T2.fdShown(D), sec = document.querySelector('.ov'); if (!sec || !sec.querySelector('table.ovd-tbl')) return null;
    const num = (s) => { const t = String(s).replace(/[,%+−]/g, '').trim(); return t === '—' || t === '' ? 0 : parseFloat(t) || 0; }, r1 = (a) => Math.round(a * 10) / 10;
    const mx = [...document.querySelectorAll('table.mc-mx tbody tr')].filter((r) => !r.classList.contains('tot')).map((r) => num(r.cells[3].textContent));
    const tbls = [...sec.querySelectorAll('table.ovd-tbl')].map((t) => { const hs = [...t.tHead.rows[0].cells].map((c) => c.textContent.trim()), at = (re) => hs.findIndex((h) => re.test(h)), fi = at(/^Daily FC/), di = at(/^Delta, % of Daily FC/), si = at(/^Shortfall/), oi = at(/^Oversupply/), shi = at(/^Share/), r0 = at(/^Backlog/);
      const rows = [...t.tBodies[0].rows], tot = rows.find((x) => x.classList.contains('ovd-all')), mem = rows.filter((x) => !x.classList.contains('tot')), c = (x, i) => num(x.cells[i + x.cells.length - hs.length].textContent);
      const rowOk = mem.every((x) => Math.abs(c(x, si) + c(x, oi) - c(x, di)) < 0.051 && Math.abs([0, 1, 2, 3, 4].reduce((a, j) => a + c(x, r0 + j), 0) - c(x, di)) < 0.051);
      return { roots: hs.slice(r0, r0 + 5).join('|'), n: mem.length, sumF: Math.round(mem.reduce((a, x) => a + c(x, fi), 0)), sumD: r1(mem.reduce((a, x) => a + c(x, di), 0)), sumS: r1(mem.reduce((a, x) => a + c(x, si), 0)), sumO: r1(mem.reduce((a, x) => a + c(x, oi), 0)), share: mem.reduce((a, x) => a + c(x, shi), 0),
        tot: c(tot, di), totRoots: [0, 1, 2, 3, 4].map((j) => c(tot, r0 + j)), rowOk, first: mem[0] ? mem[0].cells[0].textContent : '' }; });
    const orvex = D.atoms.filter((a) => a.at.p === 'Orvex').reduce((a, x) => a + x.kg, 0) / D.F * 100, prodT = sec.querySelector('table.ovd-tbl'), shrRow = [...prodT.tBodies[0].rows].find((r) => r.cells[0].textContent === 'Orvex');
    return { title: sec.closest('section').querySelector('h3').textContent, big: sec.querySelector('.ov-big b').textContent, delta: (D.delta * 100).toFixed(1) + '%', F: Math.round(D.F), X: { tot: X.tot, sh: X.sh, ov: X.ov }, mx, tbls, orvexRaw: orvex, orvexShown: shrRow ? num(shrRow.cells[2].textContent) : null,
      seg: [...sec.querySelectorAll('[data-anseg="ovmeas"]')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join('|'), heads: [...sec.querySelectorAll('h4.ov-h')].map((h) => h.textContent).join('|') }; });
  check('360° overview, Fulfillment delta (the default measure): the headline is the panel’s delta = 100 % − Fulfillment; Measure switches to the OTIF gap; five angles', !!ovd && /Fulfillment delta, MECE by angle/.test(ovd.title) && ovd.big === ovd.delta && ovd.seg === 'Fulfillment delta*|OTIF gap (orders)' && ovd.heads === 'By product|By category|By HO/WR Size|By channel|By depot', JSON.stringify(ovd && { title: ovd.title, big: ovd.big, delta: ovd.delta, seg: ovd.seg }));
  check('MECE by angle: in every angle the values add up to the delta — Delta, Shortfall and Oversupply columns sum to the panel’s 8.4-style totals, the shares to 100 %, the Daily FC to the page’s — and the Total row’s five root causes are the panel’s matrix, cell for cell', !!ovd && ovd.tbls.length === 5 && ovd.tbls.every((t) => t.sumD === ovd.X.tot && t.tot === ovd.X.tot && t.sumS === ovd.X.sh && t.sumO === ovd.X.ov && t.share === 100 && JSON.stringify(t.totRoots) === JSON.stringify(ovd.mx) && Math.abs(t.sumF - ovd.F) <= 2), JSON.stringify(ovd && ovd.tbls.map((t) => [t.sumD, t.tot, t.sumS, t.sumO, t.share, t.sumF])));
  check('every row of every angle: Shortfall + Oversupply = its delta (% of the Daily FC), and its five root causes (Backlog / Not dispatched, Timing, Substitution, Floor Balance / Off-Forecast Order, Unexplained) add up to it too; a row is the atoms it owns (Orvex = Σ its atoms ÷ Daily FC)', !!ovd && ovd.tbls.every((t) => t.rowOk && t.roots === 'Backlog|Timing|Substitution|Floor balance / off-forecast|Unexplained') && Math.abs(ovd.orvexShown - ovd.orvexRaw) < 0.11, JSON.stringify(ovd && { roots: ovd.tbls[0].roots, orvex: [ovd.orvexShown, ovd.orvexRaw] }));
  // HO/WR Size everywhere: the slicer, the Overall Summary and every table header; a orvex size Excel stored as a date and a CSV wrote as text reads back
  const hw = await A.p.evaluate(async () => { const out = { slicer: document.querySelector('.sl .dd[data-dim="s"]').parentNode.querySelector('label').textContent, old: [] };
    for (const t of [...document.querySelectorAll('#tabs [data-page]')]) { t.click(); await new Promise((r) => setTimeout(r, 450));
      document.querySelectorAll('#page th').forEach((th) => { const x = th.textContent.trim(); if (/^(WR |HO )?Size( ordered)?$/.test(x)) out.old.push(t.getAttribute('data-page') + ':' + x); }); if (t.getAttribute('data-page') === 'summary') out.sum = [...document.querySelectorAll('#page table.sumt thead th')].map((th) => th.textContent).slice(0, 2).join('|'); }
    const N = window.__T2.normSize; out.ns = [N('20-Oct', 'Orvex'), N('Oct-20', 'Orvex'), N('10/20/2026', 'Orvex'), N('30-Oct', 'Orvex'), N('20-Oct', 'Lumora'), N('Mixed', 'Orvex')].join('|'); return out; });
  check('HO/WR Size everywhere: the slicer, the Overall Summary (Product | HO/WR Size) and no table header left as Size or WR Size on any page', hw.slicer === 'HO/WR Size' && hw.sum === 'Product|HO/WR Size' && hw.old.length === 0, JSON.stringify(hw));
  check('a orvex size Excel turned into a date and a CSV wrote as text (20-Oct, Oct-20, 10/20/2026) reads back as 10/20; nothing else is reinterpreted', hw.ns === '10/20|10/20|10/20|30-Oct|20-Oct|Mixed', hw.ns);
  await A.p.click('#tabs [data-page="overview"]'); await sleep(500);
  // data labels (v1.25): once on, every chart labels its values; a label never overlaps another; each metric has its own label colour
  const lblAudit = () => A.p.evaluate(async () => { const out = { charts: 0, cand: 0, vis: 0, ov: 0, cols: {}, daily: null };
    for (const pg of ['overview', 'size', 'trend', 'customers', 'channel', 'depot', 'rca', 'forecast', 'skus', 'category']) { document.querySelector(`#tabs [data-page="${pg}"]`).click(); await new Promise((r) => setTimeout(r, 1000));
      Object.values(Chart.instances).forEach((ch) => { if (!ch.canvas || !ch.canvas.isConnected || !ch.canvas.offsetParent) return; out.charts++;
        ch.data.datasets.forEach((d, i) => { if (ch.isDatasetVisible(i)) (d.data || []).forEach((v) => { if (v != null && v !== 0 && !(typeof v === 'object' && !Array.isArray(v))) out.cand++; }); });
        const X = ch.$datalabels, vis = X && X._labels ? X._labels.filter((l) => l.$layout && l.$layout._visible && l._model) : []; out.vis += vis.length;
        for (let a = 0; a < vis.length; a++) for (let b = a + 1; b < vis.length; b++) if (vis[a].$layout._box.intersects(vis[b].$layout._box)) out.ov++;
        vis.forEach((l) => { const k = l.$context.dataset.label; if (!out.cols[k]) out.cols[k] = l._model.color; });
        if (ch.canvas.id === 'oDaily') { const bars = ch.data.datasets.map((d, i) => ({ d, i })).filter((x) => (x.d.type || ch.config.type) === 'bar'); out.daily = { bars: bars.reduce((a, x) => a + x.d.data.filter((v) => v).length, 0), lab: vis.filter((l) => (l.$context.dataset.type || ch.config.type) === 'bar').length }; } }); }
    return out; });
  await A.p.evaluate(() => { const c = document.getElementById('optLabels'); if (!c.checked) c.click(); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '', to: '' }); }); await sleep(600);
  const lb1 = await lblAudit();
  const lv = await A.p.evaluate(() => Object.fromEntries(['dfc', 'cdp', 'disp', 'attain', 'fulfil', 'fcacc'].map((k) => [k, getComputedStyle(document.documentElement).getPropertyValue('--lbl-' + k).trim()])));
  check('data labels on: every chart labels its values (the old thinning to first/last or highest/lowest is gone) and no two labels overlap on any chart', lb1.charts >= 20 && lb1.vis / lb1.cand >= 0.75 && lb1.ov === 0, JSON.stringify({ charts: lb1.charts, vis: lb1.vis, cand: lb1.cand, ov: lb1.ov }));
  check('on the daily Dispatch vs Daily FC chart every bar carries its value', !!lb1.daily && lb1.daily.lab === lb1.daily.bars, JSON.stringify(lb1.daily));
  check('each metric keeps its own label colour on every chart — Daily FC, CDP, Dispatch, Attainment, Fulfillment, FC accuracy', lb1.cols['Daily FC'] === lv.dfc && lb1.cols.CDP === lv.cdp && lb1.cols.Dispatch === lv.disp && lb1.cols.Fulfillment === lv.fulfil && lb1.cols.Attainment === lv.attain && lb1.cols['FC accuracy'] === lv.fcacc && new Set(Object.values(lv)).size === 6, JSON.stringify([lb1.cols, lv]));
  await A.p.evaluate(() => document.getElementById('optLabels').click()); await sleep(500);
  const lb0 = await lblAudit();
  await A.p.evaluate(() => document.getElementById('optLabels').click()); await sleep(500);
  check('data labels off: no chart shows a label', lb0.vis === 0 && lb0.charts >= 20, JSON.stringify({ charts: lb0.charts, vis: lb0.vis }));
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(1500); await A.p.click('#tabs [data-page="overview"]'); await sleep(2500);
  const lbAm = await A.p.evaluate(() => { const t = [...document.querySelectorAll('#ccTrend .cc-lbls text')], bx = t.map((e) => e.getBBox()); let ov = 0; for (let a = 0; a < bx.length; a++) for (let b = a + 1; b < bx.length; b++) { const P = bx[a], Q = bx[b]; if (P.x < Q.x + Q.width && Q.x < P.x + P.width && P.y < Q.y + Q.height && Q.y < P.y + P.height) ov++; }
    const v = (k) => getComputedStyle(document.documentElement).getPropertyValue('--lbl-' + k).trim(); return { n: t.length, ov, cols: [...new Set(t.map((e) => e.getAttribute('fill')))], disp: v('disp'), dfc: v('dfc') }; });
  await A.p.selectOption('#optTheme', 'light'); await sleep(1500);
  check('Dune trend (Dispatch vs Daily FC): labels on the days that fit — not only highest, lowest and last — none overlapping, in the metric colours', lbAm.n >= 10 && lbAm.ov === 0 && lbAm.cols.includes(lbAm.disp) && lbAm.cols.includes(lbAm.dfc), JSON.stringify(lbAm));
  // Fulfillment and its delta (v1.26): pick a date — Fulfillment 70 %, delta 30 %, split exactly by what happened and by reason code
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-14', to: '2026-09-14' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const fdNum = (t) => { const x = String(t).replace(/[,%]/g, '').trim(); return x === '—' ? 0 : parseFloat(x) || 0; };
  const fd1 = await A.p.evaluate(() => { const T = window.__T, sl = T.slice(), m = T.agg(sl.rows), v = document.querySelector('.fd'); if (!v) return null; const sec = v.closest('section'), kp = document.querySelector('#page .kpis'), kpi = [...document.querySelectorAll('#page .kpi')].find((k) => /Fulfillment/.test(k.textContent));
    const tb = [...v.querySelectorAll('table.fd-tbl')], rows = (t) => [...t.tBodies[0].rows].filter((r) => !r.classList.contains('fd-sub') && !r.classList.contains('tot'));
    const whyKg = [...v.querySelectorAll('.mc-l2 .mc-kg')].map((x) => x.textContent), rcKg = rows(tb[0]).map((r) => r.cells[3].textContent), totWhy = v.querySelector('.mc-l0 .mc-kg').textContent;
    return { after: kp ? !!(kp.compareDocumentPosition(sec) & 4) : false, kpi: kpi.querySelector('.val').textContent, big: [...v.querySelectorAll('.fd-big b')].map((b) => b.textContent), fulfil: m.fulfil, devAF: m.V.DEV_AF, F: m.f, whyKg, rcKg, totWhy,
      codes: rows(tb[0]).map((r) => r.cells[0].textContent) }; });
  const fdSum = (a) => a.reduce((x, t) => x + fdNum(t), 0);
  check('pick a date: “Fulfillment and its delta” sits under the KPI row — Fulfillment = the KPI card, Delta = 100 % − Fulfillment', !!fd1 && fd1.after && fd1.big[0] === fd1.kpi && Math.abs(fdNum(fd1.big[1]) - (100 - fdNum(fd1.big[0]))) < 0.051, JSON.stringify(fd1 && { kpi: fd1.kpi, big: fd1.big, after: fd1.after }));
  check('the delta is split by what happened (shortfall: nothing dispatched, short quantity, another size, sent after the day; oversupply: floor balance, another size’s order, an earlier order) and by reason code — both add up to the delta KG = Σ |Dispatch − Daily FC| at the KPI grain', !!fd1 && Math.abs(fdSum(fd1.whyKg) - fd1.devAF) <= fd1.whyKg.length && Math.abs(fdSum(fd1.rcKg) - fd1.devAF) <= fd1.rcKg.length && Math.abs(fdNum(fd1.totWhy) - fd1.devAF) <= 1 && Math.abs(fd1.devAF / fd1.F - (1 - fd1.fulfil)) < 1e-9, JSON.stringify(fd1 && { why: fdSum(fd1.whyKg), rc: fdSum(fd1.rcKg), devAF: Math.round(fd1.devAF), codes: fd1.codes }));
  const fdG = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, out = []; for (const g of ['p_s', 'p_s_c', 'p']) { T.S.settings.grain = g; for (const [f, t] of [['2026-09-14', '2026-09-14'], ['2026-09-01', '2026-09-30']]) { T2.applyFilters({ from: f, to: t }); await new Promise((r) => setTimeout(r, 30));
      const sl = T.slice(), m = T.agg(sl.rows), D = T2.fdCalc(sl); out.push({ g, f, t, ok: Math.abs(Object.values(D.why).reduce((a, b) => a + b, 0) - m.V.DEV_AF) < 0.01 && Math.abs(D.rc.reduce((a, x) => a + x.kg, 0) - m.V.DEV_AF) < 0.01 && Math.abs(D.delta - (1 - m.fulfil)) < 1e-12 }); } }
    T.S.settings.grain = 'p_s'; T2.applyFilters({ from: '2026-09-14', to: '2026-09-14' }); return out; });
  check('exact for any dates and any KPI grain (product × size, × category, product): the reasons always add up to the delta', fdG.every((x) => x.ok), JSON.stringify(fdG.filter((x) => !x.ok)));
  await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const fdRc = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, first = [...document.querySelectorAll('#page .grid > section.v')][0], sel = document.querySelector('table.su-top select[data-sun="rc"]'); if (!sel) return { first: !!(first && first.querySelector('.fd')), sel: false };
    const key = sel.closest('tr').getAttribute('data-suk'), before = T2.fdCalc(T.slice()).rc.filter((x) => x.side === 'short' && x.k === 'other').reduce((a, x) => a + x.kg, 0);
    sel.value = 'other'; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 1500));
    const after = T2.fdCalc(T.slice()).rc.filter((x) => x.side === 'short' && x.k === 'other').reduce((a, x) => a + x.kg, 0), shown = [...document.querySelectorAll('.fd table.fd-tbl')][0].textContent.includes('Other');
    const s2 = document.querySelector(`table.su-top tr[data-suk="${CSS.escape(key)}"] select[data-sun="rc"]`); if (s2) { s2.value = s2.getAttribute('data-def'); s2.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 1200)); } // back to the suggested code
    const back = T2.fdCalc(T.slice()).rc.filter((x) => x.side === 'short' && x.k === 'other').reduce((a, x) => a + x.kg, 0);
    return { first: !!(first && first.querySelector('.fd')), sel: true, key, before, after, shown, back }; });
  check('on the Fulfillment 360° page the panel comes first, and setting an order’s reason code (the stand-up order list) moves its KG to that code in the delta', !!fdRc.first && fdRc.sel && fdRc.after > fdRc.before + 0.5 && fdRc.shown && Math.abs(fdRc.back - fdRc.before) < 0.5, JSON.stringify(fdRc));
  // MECE (v1.28): the tree, the root-cause matrix and the bridge — every KG of the delta in one place, nothing left out, and what is shown adds up
  const mc = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, out = [];
    const num = (s) => { const t = String(s).replace(/[,%]/g, '').trim(); return t === '—' || t === '·' || t === '' ? 0 : parseFloat(t) || 0; }, r1 = (a) => Math.round(a * 10) / 10;
    for (const [f, t] of [['2026-09-14', '2026-09-14'], ['2026-09-01', '2026-09-30']]) { T2.applyFilters({ p: [], c: [], ch: [], s: [], from: f, to: t }); await new Promise((r) => setTimeout(r, 1500));
      const sl = T.slice(), m = T.agg(sl.rows), D = T2.fdCalc(sl), R = T2.rcSlice(sl), v = document.querySelector('.fd'), sec = v.closest('section');
      const l0 = num(v.querySelector('.mc-l0 b').textContent), l0kg = num(v.querySelector('.mc-l0 .mc-kg').textContent), l1 = [...v.querySelectorAll('.mc-l1 b')].map((b) => num(b.textContent)), l1kg = [...v.querySelectorAll('.mc-l1 .mc-kg')].map((b) => num(b.textContent));
      const leaves = (cls, q) => r1([...v.querySelectorAll('.' + cls + ' .mc-l2 ' + q)].reduce((a, b) => a + num(b.textContent), 0));
      const mrows = [...v.querySelectorAll('table.mc-mx tbody tr')], mb = mrows.filter((r) => !r.classList.contains('tot')), mt = mrows.find((r) => r.classList.contains('tot')), col = (i) => r1(mb.reduce((a, r) => a + num(r.cells[i].textContent), 0));
      const rcT = v.querySelector('table.fd-tbl'), rcRows = [...rcT.tBodies[0].rows].filter((r) => !r.classList.contains('fd-sub') && !r.classList.contains('tot')), rcTot = rcT.querySelector('tr.tot');
      const br = [...v.querySelectorAll('table.mc-bridge tbody tr')].map((r) => [r.cells[0].textContent.trim(), num(r.cells[2].textContent), num(r.cells[3].textContent)]), bsum = br.reduce((a, x, i) => i === 0 ? x[1] : x[0] === '−' ? a - x[1] : x[0] === '+' && !/Oversupply/.test(sec.querySelectorAll('table.mc-bridge tbody tr')[i].textContent) ? a + x[1] : a, 0);
      const whys = Object.keys(T2.FD_ROOT), mapOk = T2.FD_SH.concat(T2.FD_OV).every((k) => T2.FD_ROOTS.some((r) => r[0] === T2.FD_ROOT[k])) && whys.length === T2.FD_SH.length + T2.FD_OV.length && D.atoms.every((a) => a.root === T2.FD_ROOT[a.why] && (a.side === 'short') === T2.FD_SH.includes(a.why));
      const shKgRow = br.find((x) => x[0] === '=' ), deltaRow = br[br.length - 1];
      out.push({ f, t, atoms: Math.abs(D.atoms.reduce((a, x) => a + x.kg, 0) - m.V.DEV_AF) < 0.01, short: Math.abs(D.short - m.short * -1) < 0.5 || Math.abs(D.short - Math.abs(m.short)) < 0.5, over: Math.abs(D.over - m.over) < 0.5,
        tree: Math.abs(r1(l1[0] + l1[1]) - l0) < 0.001 && leaves('mc-sh', 'b') === l1[0] && leaves('mc-ov', 'b') === l1[1] && l1kg[0] + l1kg[1] === l0kg && Math.abs(l0kg - m.V.DEV_AF) <= 1,
        matrix: mb.every((r) => Math.abs(num(r.cells[1].textContent) + num(r.cells[2].textContent) - num(r.cells[3].textContent)) < 0.051) && col(1) === num(mt.cells[1].textContent) && col(2) === num(mt.cells[2].textContent) && col(3) === num(mt.cells[3].textContent) && num(mt.cells[3].textContent) === l0 && mb.reduce((a, r) => a + num(r.cells[5].textContent), 0) === 100 && mb.length === 5,
        check: /^✓ MECE/.test(v.querySelector('.mc-check').textContent), rc: r1(rcRows.reduce((a, r) => a + num(r.cells[2].textContent), 0)) === num(rcTot.cells[1].textContent) && num(rcTot.cells[1].textContent) === l0,
        bridge: br.length >= 6 && Math.abs(D.otifGap - (R.f - R.by.exact - R.by.pack)) < 0.01 && Math.abs(D.otifGap - D.same - D.covered + D.chanShort + D.unex - D.short) < 1e-6 && br[0][1] === r1((R.f - R.by.exact - R.by.pack) / D.F * 100) && Math.abs(r1(bsum) - shKgRow[1]) < 0.051 && deltaRow[1] === l0 && shKgRow[1] === l1[0],
        mapOk, subst: (D.why.size_in || 0) < 0.5 || num(mb.find((r) => /Substitution/.test(r.cells[0].textContent)).cells[2].textContent) > 0, l0, l1, br: br.map((x) => x.join(' ')).join(' | ') }); }
    T2.applyFilters({ from: '', to: '' }); return out; });
  check('MECE tree: Fulfillment delta → Shortfall | Oversupply → causes; every level adds up on screen (points and KG) and the delta KG = Σ |Dispatch − Daily FC| at the KPI grain; Shortfall and Oversupply are the Overview card’s figures', mc.every((x) => x.atoms && x.tree && x.short && x.over), JSON.stringify(mc.map((x) => ({ f: x.f, atoms: x.atoms, tree: x.tree, short: x.short, over: x.over, l0: x.l0, l1: x.l1 }))));
  check('MECE matrix: five root causes × shortfall / oversupply — each row adds across, each column adds down, both to the delta, the shares to 100 %; a size swap is one substitution (its two legs in one row); the check line confirms it; the reason codes add up to the same delta', mc.every((x) => x.matrix && x.check && x.rc && x.subst && x.mapOk), JSON.stringify(mc.map((x) => ({ f: x.f, matrix: x.matrix, check: x.check, rc: x.rc, subst: x.subst, map: x.mapOk }))));
  check('the bridge from the order view is exact: OTIF gap (100 % − on time in full) − changed or late at the same grain − covered by other dispatch (+ unexplained) = Shortfall; + Oversupply = the Fulfillment delta', mc.every((x) => x.bridge), JSON.stringify(mc.map((x) => ({ f: x.f, bridge: x.bridge, br: x.br }))));
  const rnd = await A.p.evaluate(() => { const R = window.__T2.fdRound; const a = R([1.04, 2.03, 3.04], 1), b = R([0.35, 0.35, 0.3], 1, 1), c = R([33.33, 33.33, 33.34], 0); return { a, b, c, sa: Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10, sb: Math.round(b.reduce((x, y) => x + y, 0) * 10) / 10, sc: c.reduce((x, y) => x + y, 0) }; });
  check('rounding: the shown parts add up to the shown whole (largest remainder, with an optional target)', rnd.sa === 6.1 && rnd.sb === 1 && rnd.sc === 100, JSON.stringify(rnd));
  const voc = await A.p.evaluate(async () => { window.__T2.applyFilters({ p: [], c: [], ch: [], from: '2026-09-13', to: '2026-09-24' }); document.querySelector('#tabs [data-page="rca"]').click(); await new Promise((r) => setTimeout(r, 1800));
    const txt = document.querySelector('#page').innerText, R = window.__T2.rcSlice(window.__T.slice()), card = [...document.querySelectorAll('#page .kpis .kpi')].find((k) => /Backlog \/ Not dispatched/.test(k.textContent));
    return { failure: (txt.match(/failure delta/gi) || []).length, notDel: (txt.match(/not delivered/gi) || []).length, otif: /OTIF gap/.test(txt), card: card ? card.querySelector('.val').textContent : '', want: (R.missed * 100).toFixed(1) + '%' }; });
  check('one word, one number on the 360° page: no “failure delta” and no “not delivered” left; the order view says OTIF gap; Backlog / Not dispatched = short quantity + nothing dispatched', voc.failure === 0 && voc.notDel === 0 && voc.otif && voc.card === voc.want, JSON.stringify(voc));
  // premortem (v1.28): the flags above the numbers — netting, hand-set codes, days still open, codes that lost their order — each shown exactly when it applies
  const pm = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, S = T.S, wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    const go = async (f, t) => { T2.applyFilters({ p: [], c: [], ch: [], s: [], from: f, to: t }); document.querySelector('#tabs [data-page="rca"]').click(); await wait(1600); const sl = T.slice(), D = T2.fdCalc(sl), box = document.querySelector('.fd .fd-pm');
      return { D, F: D.F, txt: box ? box.innerText : '', hand: (document.querySelector('.fd table.fd-tbl tr.tot td:last-child') || {}).textContent }; };
    const last = T2.fdLastDispatch(), W = 7;
    let a = await go('2026-09-13', '2026-09-13');
    out.box = !!a.txt || !!document.querySelector('.fd-pm');
    const covRow = [...document.querySelectorAll('.fd table.mc-bridge tbody tr')].find((r) => /Covered by other dispatch/.test(r.textContent)); out.covRow = !!covRow && /%/.test(covRow.cells[2].textContent);
    const cov = a.D.short > 0.5 ? a.D.hand / a.D.short : null; out.cov = cov == null ? null : +cov.toFixed(3);
    out.handCell = a.hand === (a.D.short > 0.5 ? Math.round(a.D.hand / a.D.short * 100) + '%' : '—');
    out.oldDay = a.D.flags.open.length;
    // set one order's code by hand: its shortfall KG moves to "set by hand"
    const atom = a.D.atoms.find((x) => x.side === 'short' && x.ok), kgOf = atom ? a.D.atoms.filter((x) => x.side === 'short' && x.ok === atom.ok).reduce((s2, x) => s2 + x.kg, 0) : 0;
    if (atom) { S.standup.notes[atom.ok] = { rc: 'qc', action: '', owner: '', status: 'open' }; const b = await go('2026-09-13', '2026-09-13'); out.handMoves = Math.abs(b.D.hand - a.D.hand - kgOf) < 0.01; delete S.standup.notes[atom.ok]; }
    // a code whose order line is gone (keys change when the data or a master changes)
    S.standup.notes['2026-09-13|NOPE|Orvex|Fresh|20/30||X1'] = { rc: 'transport' }; const c = await go('2026-09-13', '2026-09-13'); out.orphan = c.D.flags.orphan === 1; delete S.standup.notes['2026-09-13|NOPE|Orvex|Fresh|20/30||X1'];
    // the last day of the dispatch data is still open for late dispatch; a day more than the window before it is not
    const e = await go(last, last); out.open = e.D.flags.open.length === 1 && e.D.flags.last === last;
    out.last = last; T2.applyFilters({ from: '', to: '' }); await wait(600); return out; });
  check('the delta panel carries no “Before you act” / “Reading these numbers” box (removed in v2.4.1 at the user’s request), and its netting row still states the covered share', !pm.box && pm.covRow, JSON.stringify(pm));
  check('reason codes: the By reason code table says how much of the shortfall KG was set by hand (a column and a total), and setting one order’s code moves exactly its KG to “set by hand”', pm.handCell && pm.handMoves !== false, JSON.stringify({ cov: pm.cov, handCell: pm.handCell, handMoves: pm.handMoves }));
  check('reason-code flags (for the audit and the Committee): a reason code whose order line no longer exists is counted; the days whose late dispatch may still come (within the delay window of the last dispatch date) are listed — and an older day is not', pm.orphan && pm.open && pm.oldDay === 0, JSON.stringify({ orphan: pm.orphan, open: pm.open, last: pm.last, oldDay: pm.oldDay }));
  // premortem: the paths the synthetic data never takes — a return (negative dispatch), a dispatch with no customer, a line booked under another channel — keep every MECE identity at every grain
  const edge = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, S = T.S, keep = S.rows.slice(), g0 = S.settings.grain, out = [], d = '2026-09-14';
    const ad = S.rows.find((r) => r.k === 'a' && r.d === d && r.a > 50 && r.bp), fc = S.rows.find((r) => r.k === 'f' && r.d === d && r.f > 50 && r.bp);
    S.rows.push(Object.assign({}, ad, { a: -3000, _f: undefined }), Object.assign({}, ad, { bp: '', a: 25, _f: undefined }), Object.assign({}, fc, { sku: 'EDGE-1', bp: 'EDGE-BP', f: 30, _f: undefined }), Object.assign({}, fc, { k: 'a', f: 0, a: 30, sku: 'EDGE-1', bp: 'EDGE-BP', ch: 'Zz edge channel', _f: undefined })); /* v3.0.8: a customer outside the customer master — inside it, the master's channel wins */
    T2.rebuildIndex();
    for (const g of ['p_s', 'p_s_ch', 'p']) { S.settings.grain = g; T2.applyFilters({ p: [], c: [], ch: [], s: [], from: d, to: d }); await new Promise((r) => setTimeout(r, 60));
      const sl = T.slice(), m = T.agg(sl.rows), D = T2.fdCalc(sl), X = T2.fdShown(D), sumC = Object.values(X.cell).reduce((a, c) => a + c.pts, 0);
      out.push({ g, atoms: Math.abs(D.atoms.reduce((a, x) => a + x.kg, 0) - m.V.DEV_AF) < 0.01, bridge: Math.abs(D.otifGap - D.same - D.covered + D.chanShort + D.unex - D.short) < 1e-6, cells: Math.abs(sumC - X.tot) < 0.051 && Math.abs(X.sh + X.ov - X.tot) < 0.051,
        roots: D.atoms.every((a) => a.root === T2.FD_ROOT[a.why]), un: Math.round((D.why.ushort || 0) + (D.why.uover || 0)), na: D.atoms.some((a) => a.at.u), chan: Math.round((D.why.chan || 0) + (D.why.chan_in || 0)) }); }
    S.rows = keep; S.settings.grain = g0; T2.rebuildIndex(); T2.applyFilters({ from: '', to: '' }); return out; });
  check('MECE holds on the paths real data takes and the synthetic data does not — a return, a dispatch with no customer, a line booked under another channel — at product × size, × channel and product: Σ atoms = DEV_AF, the bridge is exact, the cells add up; the return shows as Unexplained, the channel swap as a substitution', edge.every((x) => x.atoms && x.bridge && x.cells && x.roots) && edge[0].un > 0 && edge[0].na && edge[1].chan > 0, JSON.stringify(edge));
  // the split once per slice (v1.29): the panel and the overview share it; nothing is recomputed unless something it reads changes
  const fdc = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, w = (ms) => new Promise((r) => setTimeout(r, ms));
    document.querySelector('#tabs [data-page="overview"]').click(); await w(1200); const ra = T2.fdRuns();
    T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-10', to: '2026-09-20' }); await w(1500); const r0 = T2.fdRuns();
    document.querySelector('#tabs [data-page="rca"]').click(); await w(1800); const r1 = T2.fdRuns();
    T2.applyFilters({}); await w(1500); const r2 = T2.fdRuns();
    const D1 = T2.fdCalc(T.slice()), atom = D1.atoms.find((x) => x.side === 'short' && x.ok); if (!atom) return { r0, r1, r2, atom: false };
    T.S.standup.notes[atom.ok] = { rc: 'qc', action: '', owner: '', status: 'open' }; const D2 = T2.fdCalc(T.slice()), r3 = T2.fdRuns();
    delete T.S.standup.notes[atom.ok]; const D3 = T2.fdCalc(T.slice()), r4 = T2.fdRuns(); T2.applyFilters({ from: '', to: '' }); await w(400);
    return { overview: r0 - ra, rca: r1 - r0, again: r2 - r1, recomputed: r3 > r2, moved: D2.hand > D1.hand, back: D3.hand === D1.hand && D3.dev === D1.dev && D3.atoms.length === D1.atoms.length, evicted: r4 > r3 }; });
  check('the split is computed once per slice: the Overview computes the dates once and the 360° page reuses them (adding only the previous period and the stand-up day), a re-render with nothing changed computes nothing, and setting a reason code recomputes it (its KG moves) — clearing it brings back the same result, and the entry from before the change was dropped (the cache does not grow with every code)', fdc.overview === 1 && fdc.rca >= 1 && fdc.rca <= 2 && fdc.again === 0 && fdc.recomputed && fdc.moved && fdc.back && fdc.evicted, JSON.stringify(fdc));
  // the tree in Excel (v1.29): a visually hidden table, so Excel of the panel carries the tree too (the last "Table N" sheet, so the sheets it already had keep their names), adding up
  await A.p.evaluate(() => { window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); document.querySelector('#tabs [data-page="rca"]').click(); }); await sleep(1800);
  const trVis = await A.p.evaluate(() => { const t = document.querySelector('.fd table.mc-tree-tbl'), r = t ? t.parentElement.getBoundingClientRect() : null; return { has: !!t, w: r ? Math.round(r.width) : null, h: r ? Math.round(r.height) : null, mx: !!(t && t.classList.contains('mx')), total: (document.querySelector('table.mc-mx tr.tot td:nth-child(4)') || {}).textContent }; });
  const [trDl] = await Promise.all([A.p.waitForEvent('download'), A.p.evaluate(() => document.querySelector('.fd').closest('section').querySelector('.vxl').click())]);
  const trWb = XLSX.read(fs.readFileSync(await trDl.path())), trTabs = trWb.SheetNames.filter((n) => /^Table( \d+)?$/.test(n)), trWs = trWb.Sheets[trTabs[trTabs.length - 1]], trT1 = trWb.Sheets['Table 1'] ? XLSX.utils.sheet_to_json(trWb.Sheets['Table 1'], { header: 1 })[0] : null, trRows = trWs ? XLSX.utils.sheet_to_json(trWs, { header: 1 }) : [];
  const trNum = (v) => typeof v === 'number' ? v : /%\s*$/.test(String(v)) ? (parseFloat(String(v).replace(/,/g, '')) || 0) / 100 : parseFloat(String(v).replace(/,/g, '')) || 0, trBody = trRows.slice(1).filter((r) => r.length), r1 = (a) => Math.round(a * 1000) / 10; // since v1.32 the % cells are real percentages in Excel (0.097 = 9.7 %), as on screen; compared in % to one decimal
  const trL0 = trBody.find((r) => trNum(r[0]) === 0), trSides = trBody.filter((r) => trNum(r[0]) === 1), trLeaf = (sd) => r1(trBody.filter((r) => trNum(r[0]) === 2 && r[1] === sd).reduce((a, r) => a + trNum(r[4]), 0));
  const trOk = !!trL0 && trSides.length === 2 && trSides.every((r) => trLeaf(r[1]) === r1(trNum(r[4]))) && r1(trSides.reduce((a, r) => a + trNum(r[4]), 0)) === r1(trNum(trL0[4])) && r1(trNum(trL0[4])) === r1(trNum(trVis.total));
  check('Excel of the delta panel carries the MECE tree (its last “Table N” sheet: level, side, cause, root cause, % of the Daily FC, KG; “Table 1” is still the matrix): the leaves add up to each side and the sides to the delta = the matrix total; on screen the table is invisible and is not a .mx table', trVis.has && !trVis.mx && trVis.w <= 1 && trVis.h <= 1 && trOk && /Level/.test(String(trRows[0] && trRows[0][0])) && trTabs.length > 1 && /Root cause/.test(String(trT1 && trT1[0])), JSON.stringify({ trVis, tabs: trTabs, t1: trT1, head: trRows[0], n: trBody.length, L0: trL0, sides: trSides }));
  const trHead = (n) => trWb.Sheets[n] ? String((XLSX.utils.sheet_to_json(trWb.Sheets[n], { header: 1 })[0] || []).join('|')) : '';
  check('the delta panel’s Excel keeps the sheet numbers it had before v2.7.0 — Table 2 the bridge, Table 3 the reason codes — with the new readings table after them and the tree last', /From the order view/.test(trHead('Table 2')) && /Reason code/.test(trHead('Table 3')) && /Root cause/.test(trHead('Table 4')) && /Daily FC/.test(trHead('Table 4')) && /Level/.test(trHead(trTabs[trTabs.length - 1])), JSON.stringify([2, 3, 4].map((i) => trHead('Table ' + i).slice(0, 60))));
  // the stand-up's reason table carries the Fulfillment delta per code (v1.29), so the spoken reason and the table agree
  const suk = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, w = (ms) => new Promise((r) => setTimeout(r, ms)); localStorage.setItem('of_su_scope', '"day"');
    T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '', to: '' }); document.querySelector('#tabs [data-page="rca"]').click(); await w(1800);
    const t = document.querySelector('table.su-rcsum'), hs = [...t.tHead.rows[0].cells].map((c) => c.textContent), ki = hs.indexOf('Fulfillment delta KG'), num = (x) => parseFloat(String(x).replace(/,/g, '')) || 0;
    const body = [...t.tBodies[0].rows].filter((r) => !r.classList.contains('tot')), tot = t.querySelector('tr.tot'), D = T2.suDay(T.slice()), off = (r) => r.cells.length - hs.length;
    const col = body.map((r) => [r.cells[1].textContent, r.cells[0].textContent, num(r.cells[ki + off(r)].textContent)]), sumK = col.reduce((a, x) => a + x[2], 0), top = col.slice().sort((a, b) => b[2] - a[2])[0];
    const txt = document.querySelector('#suText').textContent; return { ki, sumK, totK: num(tot.cells[ki + off(tot)].textContent), shKg: D.kShown.shKg, top: top && top[0], said: (txt.match(/due to (.+?) on /) || [])[1] }; });
  check('the stand-up’s reason table adds a Fulfillment delta KG column: it adds up to the day’s shortfall in the update (the KPI), and its largest code is the one the update names first', suk.ki > 0 && suk.sumK === suk.shKg && suk.totK === suk.shKg && !!suk.top && suk.said && suk.top.toLowerCase() === suk.said.toLowerCase(), JSON.stringify(suk));
  // two angles of analysis (v1.29): the Admin reads what to do, management reads what is going on — same numbers, no instruction in the management angle
  const PV_RX = [/\b(confirm|fix(ed)? first|fix them|fix it|re-?set|recommend(ation)?|should|what to do|to do first|priority|chase|book trucks|agree volumes|plan stock|review it|protect the plan|watch the|serve the|write the action|save actions|add an order)\b/i,
    /(^|[.:!?—–]\s+|\n)(Check|Load|Release|Align|Confirm|Agree|Book|Review|Fix|Protect|Watch|Keep|Hold|Set|Make|Plan|Ask|Call|Send|Serve|Re-set)\s/].map((r) => [r.source, r.flags]);
  const pvScan = () => A.p.evaluate((rx) => { document.querySelectorAll('#page details').forEach((d) => { d.open = true; }); const t = document.querySelector('#page').innerText, hits = [];
    rx.forEach((x) => { const r = new RegExp(x[0], x[1] + 'g'); let m; while ((m = r.exec(t)) && hits.length < 20) hits.push(t.slice(Math.max(0, m.index - 40), m.index + 50).replace(/\s+/g, ' ')); }); return hits; }, PV_RX);
  const pvNums = () => A.p.evaluate(() => ({ fd: [...document.querySelectorAll('.fd .fd-big b')].map((b) => b.textContent).join('|'), mx: (document.querySelector('table.mc-mx tr.tot') || {}).textContent, su: [...document.querySelectorAll('.su-sheet > div b')].slice(0, 3).map((b) => b.textContent).join('|') }));
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_pv'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const pvA0 = await A.p.evaluate(() => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), sl = X ? T2.dkSlides(X) : [], act = sl.find((x) => x.key === 'act'), su = sl.find((x) => x.key === 'standup');
    return { a: T2.pvA(), sw: !!document.querySelector('.hpv:not([hidden])'), fdOn: !!document.querySelector('.fd .fd-big'), box: (document.querySelector('.fd-pm > b') || {}).textContent, todo: document.querySelectorAll('.fd-pm .fd-pm-do').length, script: /^Yesterday, we hit/.test((document.querySelector('#suText') || {}).textContent || ''),
      fields: !!document.querySelector('[data-suf="priority"]'), acts: [...document.querySelectorAll('table.su-top thead th')].some((h) => h.textContent === 'Owner'), rec: !!document.querySelector('#page .cn-rec') && !!document.querySelector('#page .cn-first'), actLbl: act && act.label, suLbl: su && su.label }; });
  const pvNa = await pvNums(), pvHa = await pvScan();
  await A.p.click('.hpv [data-pv="mgmt"]'); await sleep(1800);
  const pvM0 = await A.p.evaluate(() => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), sl = X ? T2.dkSlides(X) : [], act = sl.find((x) => x.key === 'act'), su = sl.find((x) => x.key === 'standup'), ad = act ? act.data() : [];
    return { a: T2.pvA(), cls: document.documentElement.classList.contains('pv-mgmt'), fdOn: !!document.querySelector('.fd .fd-big'), box: (document.querySelector('.fd-pm > b') || {}).textContent, todo: document.querySelectorAll('.fd-pm .fd-pm-do').length, sum: (document.querySelector('#suText') || {}).textContent || '',
      fields: !!document.querySelector('[data-suf], #suCopy, #suSaveAll, [data-sun]'), acts: [...document.querySelectorAll('table.su-top thead th')].some((h) => /^(Action|Owner|Status)$/.test(h.textContent)), rec: !!document.querySelector('#page .cn-rec, #page .cn-first') || /the recommendation|the one thing to do first/i.test(document.querySelector('#page').innerText),
      actLbl: act && act.label, actHead: ad[0] ? ad[0].head.join('|') : '', suLbl: su && su.label }; });
  const pvNm = await pvNums(), pvHm = await pvScan();
  // what management copies and exports reads the same way: the council's copied readings and every deck slide's label, title, body and data sheet
  const pvOut = await A.p.evaluate((rx) => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), sl = X ? T2.dkSlides(X) : [], R = rx.map((x) => new RegExp(x[0], x[1])), hits = [], d = document.createElement('div');
    window.__cp = ''; const sel = HTMLTextAreaElement.prototype.select; HTMLTextAreaElement.prototype.select = function () { window.__cp = this.value; return sel.call(this); };
    try { if (navigator.clipboard) navigator.clipboard.writeText = (t) => { window.__cp = t; return Promise.resolve(); }; } catch (e) {}
    const cb = document.querySelector('#cnCopy'); if (cb) cb.click(); HTMLTextAreaElement.prototype.select = sel;
    const scan = (where, t) => { t = String(t == null ? '' : t); R.forEach((r) => { const m = r.exec(t); if (m) hits.push(where + ': ' + t.slice(Math.max(0, m.index - 40), m.index + 50).replace(/\s+/g, ' ')); }); };
    scan('council copy', window.__cp);
    sl.forEach((x) => { scan(x.key + ' label', x.label); scan(x.key + ' title', x.title); d.innerHTML = typeof x.html === 'function' ? x.html() : ''; d.querySelectorAll('p,li,div,td,th,h3,h4,b,span').forEach((e) => e.append(' ')); scan(x.key + ' body', d.textContent);
      (typeof x.data === 'function' ? x.data() : []).forEach((sh) => { scan(x.key + ' sheet', sh.name); scan(x.key + ' sheet', (sh.head || []).join(' · ')); (sh.rows || []).slice(0, 400).forEach((r) => scan(x.key + ' sheet', r.join(' · '))); }); });
    return { copied: /^Council readings/.test(window.__cp || ''), slides: sl.map((x) => x.key).join(','), hits: hits.slice(0, 8), n: hits.length }; }, PV_RX);
  // the Boardroom toolkit (Dune Overview): no Actions tab, descriptive names, and no instruction on any tab
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(1300); await A.p.click('#tabs [data-page="overview"]'); await sleep(1800);
  const pvTabs = await A.p.evaluate(() => [...document.querySelectorAll('[data-anseg="tktab"]')].map((b) => b.textContent).join('|')), pvTk = {};
  await A.p.evaluate(() => { window.__ft = []; const P = CanvasRenderingContext2D.prototype; window.__ftO = P.fillText; P.fillText = function (t, ...r) { window.__ft.push(String(t)); return window.__ftO.call(this, t, ...r); }; }); // canvas text is not in innerText
  for (const t of ['brief', 'tree', 'hyp', 'whys', 'pareto', 'matrix', 'bridge', 'levers']) { await A.p.evaluate((t) => { const b = document.querySelector('[data-anseg="tktab"][data-v="' + t + '"]'); if (b) b.click(); }, t); await sleep(900); const h = await pvScan(); if (h.length) pvTk[t] = h; }
  const pvFt = await A.p.evaluate(() => { CanvasRenderingContext2D.prototype.fillText = window.__ftO; return [...new Set(window.__ft.filter((t) => /^(FIX FIRST|PROTECT|MONITOR|MAINTAIN|LARGE, |SMALL, )/.test(t)))].join('|'); });
  const pvBrief = await A.p.evaluate(() => { document.querySelector('[data-anseg="tktab"][data-v="brief"]').click(); return new Promise((r) => setTimeout(() => r([...document.querySelectorAll('.tk-scqa b.k')].map((b) => b.textContent).join('|')), 900)); });
  await A.p.click('.hpv [data-pv="admin"]'); await sleep(1500);
  const pvTabsA = await A.p.evaluate(() => [...document.querySelectorAll('[data-anseg="tktab"]')].map((b) => b.textContent).join('|'));
  await A.p.selectOption('#optTheme', 'light'); await sleep(1300);
  // a signed-in Viewer always reads the management angle and has no switch
  const pvV = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, k = [S.protected, S.user, S.role]; S.protected = true; S.user = 'viewer.test'; S.role = 'viewer'; T2.pvApply();
    const out = { a: T2.pvA(), locked: T2.pvLocked(), hidden: document.querySelector('.hpv').hidden, mgmt: document.documentElement.classList.contains('pv-mgmt') }; S.protected = k[0]; S.user = k[1]; S.role = k[2]; T2.pvApply(); out.back = T2.pvA(); return out; });
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(500);
  check('two angles — Admin: no “Before you act” box under the delta (removed in v2.4.1), the stand-up keeps its script, priority and action columns, the council its recommendation, the deck “Main failures — what to fix first”; the header switch is there', pvA0.a && pvA0.sw && pvA0.fdOn && !pvA0.box && pvA0.todo === 0 && pvA0.script && pvA0.fields && pvA0.acts && pvA0.rec && pvA0.actLbl === 'Main failures — what to fix first' && pvA0.suLbl === 'Daily stand-up — 45-second update', JSON.stringify(pvA0));
  check('two angles — management: no “Reading these numbers” box under the delta (removed in v2.4.1), a daily summary instead of the speaker’s script, no input fields or action / owner / status columns, no recommendation; the deck says “Main failures” with “What it means” instead of an action, and “Daily summary”', !pvM0.a && pvM0.cls && pvM0.fdOn && !pvM0.box && pvM0.todo === 0 && /^On .+, fulfillment was [\d.]+%\. The [\d.]+% fulfillment delta is/.test(pvM0.sum) && !pvM0.fields && !pvM0.acts && !pvM0.rec && pvM0.actLbl === 'Main failures' && /What it means/.test(pvM0.actHead) && !/Action/.test(pvM0.actHead) && pvM0.suLbl === 'Daily summary', JSON.stringify(pvM0));
  check('two angles: the numbers are the same in both — Fulfillment and its delta, the matrix total, the day’s figures — and the management text of the 360° page carries no instruction (confirm, fix, check, load, should, priority, recommend…), while the Admin text does', JSON.stringify(pvNa) === JSON.stringify(pvNm) && pvHm.length === 0 && pvHa.length > 0, JSON.stringify({ pvNa, pvNm, hits: pvHm.slice(0, 5), adminHits: pvHa.length }));
  check('two angles on the executive board (Boardroom toolkit): management has no Actions tab, “Volume × fulfillment” and “Scenarios” instead of “Priority matrix” and “Levers”, a key question and main finding instead of question and answer, and no instruction on any tab; the Admin keeps them all', pvTabs === 'Executive brief|Issue tree|Hypotheses|Five whys|Pareto 80/20|Volume × fulfillment|Plan-to-actual bridge|Scenarios' && /Key question\|Main finding/.test(pvBrief) && Object.keys(pvTk).length === 0 && /Priority matrix\|Plan-to-actual bridge\|Levers\|Actions$/.test(pvTabsA), JSON.stringify({ pvTabs, pvBrief, pvTk, pvTabsA }));
  check('two angles: a signed-in Viewer always reads the management angle and gets no switch', !pvV.a && pvV.locked && pvV.hidden && pvV.mgmt && pvV.back, JSON.stringify(pvV));
  // v1.29.1: a Viewer reads the reason codes saved in the file, with their own browser's on top; the browser keeps only the difference
  const vc = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, S = T.S, w = (ms) => new Promise((r) => setTimeout(r, ms)), k0 = [S.protected, S.user, S.role], ls0 = localStorage.getItem('of_standup');
    T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); await w(800);
    const D0 = T2.fdCalc(T.slice()), atoms = D0.atoms.filter((x) => x.side === 'short' && x.ok), a1 = atoms[0], a2 = atoms.find((x) => x.ok !== a1.ok);
    const st = T2.suStore(); st.notes[a1.ok] = { action: '', owner: '', status: 'open', rc: 'qc' }; T2.suSave(st); await w(400); const DA = T2.fdCalc(T.slice()); // the Admin saves a code into the file
    localStorage.removeItem('of_standup'); S.protected = true; S.user = 'viewer.test'; S.role = 'viewer'; // a signed-in Viewer with no codes of their own
    const v1 = T2.suStore(), DV = T2.fdCalc(T.slice()), seen = (v1.notes[a1.ok] || {}).rc, same = DV.hand === DA.hand && JSON.stringify(T2.fdShown(DV).P) === JSON.stringify(T2.fdShown(DA).P);
    const v2 = T2.suStore(); v2.notes[a2.ok] = { action: '', owner: '', status: 'open', rc: 'transport' }; delete v2.notes[a1.ok]; T2.suSave(v2); // their browser sets its own code and removes the file's
    const kept = JSON.parse(localStorage.getItem('of_standup') || '{}'), v3 = T2.suStore();
    const diffOnly = Object.keys(kept.notes || {}).join(',') === a2.ok && ((kept.gone || {}).notes || []).join(',') === a1.ok && !Object.keys(kept.days || {}).length, mine = (v3.notes[a2.ok] || {}).rc === 'transport' && !v3.notes[a1.ok], fileKept = (S.standup.notes[a1.ok] || {}).rc === 'qc' && !S.standup.notes[a2.ok];
    localStorage.setItem('of_standup', '{"notes":{"__proto__":{"rc":"qc","polluted":1}},"days":{"constructor":{"x":1}},"gone":{"notes":["__proto__","constructor"]}}');
    const v4 = T2.suStore(), clean = ({}).polluted === undefined && !Object.prototype.hasOwnProperty.call(v4.notes, '__proto__') && !Object.prototype.hasOwnProperty.call(v4.days, 'constructor') && (v4.notes[a1.ok] || {}).rc === 'qc';
    S.protected = k0[0]; S.user = k0[1]; S.role = k0[2]; if (ls0 == null) localStorage.removeItem('of_standup'); else localStorage.setItem('of_standup', ls0);
    const sa = T2.suStore(); delete sa.notes[a1.ok]; T2.suSave(sa); T2.applyFilters({ from: '', to: '' }); await w(400);
    return { seen, same, hand: [DA.hand, DV.hand], diffOnly, kept: { notes: Object.keys(kept.notes || {}).length, gone: kept.gone }, mine, fileKept, clean, back: !T.S.standup.notes[a1.ok] }; });
  check('v1.29.1: a Viewer reads the reason codes saved in the file (the same KG as the Admin) with their own browser’s codes on top; the browser keeps only the difference and what it removed, the file is untouched, and a tampered browser copy cannot pollute', vc.seen === 'qc' && vc.same && vc.hand[0] > 0 && vc.diffOnly && vc.mine && vc.fileKept && vc.clean && vc.back, JSON.stringify(vc));
  // the real panel path (review): an Editor under the read-only lock types an owner on one order — only that row is kept, and the Admin's later code on another order still reaches them
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(600); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const vu0 = await A.p.evaluate(() => { const T2 = window.__T2, S = window.__T.S, rows = [...document.querySelectorAll('table.su-top tbody tr[data-suk]')].map((r) => r.getAttribute('data-suk')), K = rows[0], J = rows[1];
    const st = T2.suStore(); st.notes[K] = { action: '', owner: '', status: 'open', rc: 'qc' }; T2.suSave(st); window.__vu = { K, J, k0: [S.protected, S.user, S.role], ls0: localStorage.getItem('of_standup') };
    localStorage.removeItem('of_standup'); S.protected = true; S.user = 'editor.test'; S.role = 'editor'; return { K, J, locked: !T2.suCanEdit(), angle: T2.pvA() }; });
  await A.p.click('#tabs [data-page="overview"]'); await sleep(600); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const vu1 = await A.p.evaluate(async () => { const T2 = window.__T2, S = window.__T.S, { K, J } = window.__vu, w = (ms) => new Promise((r) => setTimeout(r, ms));
    const inp = document.querySelector('table.su-top tbody tr[data-suk="' + CSS.escape(J) + '"] [data-sun="owner"]'); if (!inp) return { input: false };
    inp.value = 'Ops'; inp.dispatchEvent(new Event('change', { bubbles: true })); await w(400);
    const kept = JSON.parse(localStorage.getItem('of_standup') || '{}'), keys = Object.keys(kept.notes || {});
    S.protected = false; const a = T2.suStore(); a.notes[K] = { action: '', owner: '', status: 'open', rc: 'transport' }; a.codes.push({ k: 'cfile1', n: 'Truck breakdown' }); T2.suSave(a); S.protected = true; // the Admin changes K and adds a code
    const v = T2.suStore(), follows = (v.notes[K] || {}).rc === 'transport' && (v.notes[J] || {}).owner === 'Ops';
    localStorage.setItem('of_standup', JSON.stringify({ codes: [{ k: 'cown1', n: 'truck  breakdown' }], notes: { [J]: { action: '', owner: '', status: 'open', rc: 'cown1' } } })); // their own code, named like the file's
    const v2 = T2.suStore(), mapped = (v2.notes[J] || {}).rc === 'cfile1' && !v2.codes.some((c) => c.k === 'cown1');
    const k0 = window.__vu.k0; S.protected = false; const b = T2.suStore(); delete b.notes[K]; b.codes = b.codes.filter((c) => c.k !== 'cfile1'); T2.suSave(b);
    S.protected = k0[0]; S.user = k0[1]; S.role = k0[2]; if (window.__vu.ls0 == null) localStorage.removeItem('of_standup'); else localStorage.setItem('of_standup', window.__vu.ls0); T2.applyFilters({ from: '', to: '' }); await w(400);
    return { input: true, keys: keys.length, onlyJ: keys.length === 1 && keys[0] === J && !((kept.gone || {}).notes || []).length, follows, mapped, clean: !S.standup.notes[K] && !S.standup.codes.some((c) => c.k === 'cfile1') }; });
  check('v1.29.1 through the panel: an Editor under the read-only lock types an owner on one order — the browser keeps that row only (not every row on screen), a code the Admin changes later on another order still reaches them, and their own code named like a file code becomes the file’s code', vu0.locked && vu0.angle && vu1.input && vu1.onlyJ && vu1.follows && vu1.mapped && vu1.clean, JSON.stringify({ vu0, vu1 }));
  // the daily scorecard (v1.30): the sheet's layout as a third view on the 360° page; every cell is the dashboard's own measure on the same rows
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"score"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-30' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(500); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const sc = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, Z = T2.scData(T.slice()), t = document.querySelector('table.sc-tbl'); if (!t || !Z) return { table: !!t, Z: !!Z };
    const H = [...t.tHead.rows[0].cells].map((c) => c.textContent), B = [...t.tBodies[0].rows], col = (d) => H.indexOf(d), pc = (v) => v == null ? '—' : Math.round(v * 100) + '%';
    const rowsOf = (from, to, p, c) => T.S.rows.filter((r) => r.d >= from && r.d <= to && r.p === p && (!c || r.c === c)), find = (l, s) => B.find((r) => r.cells[0].textContent === l && r.cells[1].textContent === s);
    const r1 = find('Order Fulfillment - Orvex', 'Overall'), r2 = find('Forecast Accuracy - Lumora', 'Frozen'), r3 = find('Sales Attainment - Lumora', 'Consumer Pack');
    const g = [r1.cells[col('13-Sep')].textContent, pc(T.agg(rowsOf('2026-09-13', '2026-09-13', 'Orvex')).fulfil), r2.cells[r2.cells.length - 1].textContent, pc(T.agg(rowsOf(Z.ms, Z.asOf, 'Lumora', 'Frozen')).fcacc), r3.cells[col('2-Sep')].textContent, pc(T.agg(rowsOf('2026-09-02', '2026-09-02', 'Lumora', 'Consumer Pack')).attain)];
    let bad = 0, n = 0, neg = 0; Z.lines.forEach((l) => { Z.days.forEach((d) => { if (d > Z.asOf) return; n++; const v = T.agg(rowsOf(d, d, l.p, l.c === '*' ? null : l.c))[l.m]; if (pc(v) !== pc(Z.val(l.m, l.p, l.c, d))) bad++; if (l.m === 'fcacc' && v != null && v < 0) neg++; });
      if (pc(T.agg(rowsOf(Z.ms, Z.asOf, l.p, l.c === '*' ? null : l.c))[l.m]) !== pc(l.mtd)) bad++; });
    const fut = r1.cells[col('30-Sep')], tint = r1.cells[col('13-Sep')].className;
    return { table: true, head: H.slice(0, 4).concat(H.slice(-1)), nH: H.length, nB: B.length, srcs: [...new Set(B.map((r) => r.cells[1].textContent))].join('|'), g, bad, n, neg, asOf: Z.asOf, fut: fut.textContent, futCls: fut.className, ok1: (parseInt(g[0], 10) >= 90) === /sc-ok/.test(tint),
      title: document.querySelector('.pagehead h2').textContent, panels: document.querySelectorAll('#page .fd, #page .su-sheet, #page .cn-ver').length, sw: !!document.querySelector('[data-anseg="rcview"][data-v="score"].on'), tbtn: !!document.querySelector('#scTargets'), def: [T2.scTarget('fcacc', 'Orvex'), T2.scTarget('fulfil', 'Lumora'), T2.scTarget('attain', 'Orvex'), T2.scTarget('attain', 'Lumora')].join(',') }; });
  const [scDl] = await Promise.all([A.p.waitForEvent('download'), A.p.evaluate(() => document.querySelector('table.sc-tbl').closest('section').querySelector('.vxl').click())]);
  const scWb = XLSX.read(fs.readFileSync(await scDl.path())), scSh = scWb.Sheets[scWb.SheetNames.find((x) => /^Table/.test(x))], scR = scSh ? XLSX.utils.sheet_to_json(scSh, { header: 1 }) : [];
  const scRow = scR.find((r) => r[0] === 'Order Fulfillment - Orvex' && r[1] === 'Overall'), scCol = (scR[0] || []).indexOf('13-Sep'), scX = { v: scRow ? scRow[scCol] : null, srcAll: scR.slice(1).every((r) => !r.length || (typeof r[1] === 'string' && r[1].length > 0)), n: scR.length };
  await A.p.click('.hpv [data-pv="mgmt"]'); await sleep(1500); const scM = await A.p.evaluate(() => document.querySelector('.pagehead h2').textContent); await A.p.click('.hpv [data-pv="admin"]'); await sleep(1200);
  // targets: the Admin changes one, the table follows, back to the sheet's values; a Viewer has no Targets button
  await A.p.click('#scTargets'); await sleep(300); await A.p.fill('[data-sct="attain|Lumora"]', '80'); await A.p.click('#modalRoot .btn.pri'); await sleep(1200);
  const scT1 = await A.p.evaluate(() => ({ t: window.__T2.scTarget('attain', 'Lumora'), cell: [...document.querySelectorAll('table.sc-tbl tbody tr')].find((r) => r.cells[0].textContent === 'Sales Attainment - Lumora').cells[2].textContent }));
  await A.p.click('#scTargets'); await sleep(300); await A.p.click('#modalRoot [data-mb="0"]'); await sleep(1200);
  const scT2 = await A.p.evaluate(() => { const T = window.__T, S = T.S, k = [S.protected, S.user, S.role], back = window.__T2.scTarget('attain', 'Lumora'); S.protected = true; S.user = 'viewer.test'; S.role = 'viewer'; window.__T2.renderPage(true);
    const v = !document.querySelector('#scTargets') && !!document.querySelector('table.sc-tbl'); S.protected = k[0]; S.user = k[1]; S.role = k[2]; window.__T2.renderPage(true); return { back, viewerNoBtn: v, adminBtn: !!document.querySelector('#scTargets') }; });
  await A.p.setViewportSize({ width: 412, height: 900 }); await sleep(800); const scPh = await A.p.evaluate(() => ({ page: document.documentElement.scrollWidth - innerWidth, inner: (() => { const w = document.querySelector('.sc-wrap'); return w ? w.scrollWidth > w.clientWidth : false; })() }));
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(600);
  // headers and tinted cells stay readable in every theme (the review found invisible date headers in Dune), and a category slicer names the first block honestly
  const scCon = {}; for (const th of ['abyss', 'dark', 'light', 'glass']) { await A.p.selectOption('#optTheme', th); await sleep(300); await A.p.waitForFunction(() => !document.getAnimations().some((x) => x.effect && /view-transition/.test(x.effect.pseudoElement || '')), null, { timeout: 8000 }).catch(() => {}); await sleep(400);
    scCon[th] = await A.p.evaluate(() => { const L = (c) => { const m = (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
      const bg = (e) => { const L2 = []; while (e) { const cs = getComputedStyle(e), a = (cs.backgroundColor.match(/[\d.]+/g) || []).map(Number); if (a.length >= 3) { const al = a.length < 4 ? 1 : a[3]; if (al > 0) L2.push([a[0], a[1], a[2], al]); if (al >= 1) break; }
          if (/gradient/.test(cs.backgroundImage)) { const st = (cs.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map((x) => x.match(/[\d.]+/g).map(Number)).sort((x, y) => L('rgb(' + x.slice(0, 3) + ')') - L('rgb(' + y.slice(0, 3) + ')'))[0]; if (st) { L2.push([st[0], st[1], st[2], 1]); break; } } e = e.parentElement; } // a card painted with a gradient: its darkest stop, the worst case for dark text
        let c = [255, 255, 255]; for (let i = L2.length - 1; i >= 0; i--) { const [r, g, b, al] = L2[i]; c = [r * al + c[0] * (1 - al), g * al + c[1] * (1 - al), b * al + c[2] * (1 - al)]; } return 'rgb(' + c.map(Math.round).join(',') + ')'; }; // translucent tints composited over what is under them
      const cr = (e) => { if (!e) return 0; const a = L(getComputedStyle(e).color), b = L(bg(e)); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2); }, t = document.querySelector('table.sc-tbl');
      return t ? { day: cr(t.querySelector('thead th.sc-d')), mtd: cr(t.querySelector('thead th.sc-mtd')), tgt: cr(t.querySelector('thead th.sc-t')), ok: cr(t.querySelector('tbody td.sc-ok')), no: cr(t.querySelector('tbody td.sc-no')) } : null; }); }
  const scCat = await A.p.evaluate(async () => { window.__T2.applyFilters({ c: ['Fresh'] }); await new Promise((r) => setTimeout(r, 900)); const src = [...new Set([...document.querySelectorAll('table.sc-tbl tbody tr')].map((r) => r.cells[1].textContent))].join('|'); window.__T2.applyFilters({ c: [] }); await new Promise((r) => setTimeout(r, 700)); return src; });
  await A.p.click('[data-anseg="rcview"][data-v="lines"]'); await sleep(1800); const scBack = await A.p.evaluate(() => ({ panels: document.querySelectorAll('#page .fd, #page .su-sheet').length, table: !!document.querySelector('table.sc-tbl') }));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(400);
  check('daily scorecard (v1.30): a third view on the 360° page laid out like the sheet — Metrics | Category | Target | 1-Sep … 30-Sep | MTD-SEP, 24 lines in four sources — and every cell (each day and the MTD) equals the dashboard’s own measure on the same rows; days after the as-of day are blank', sc.table && sc.head.join('|') === 'Metrics|Category|Target|1-Sep|MTD-SEP' && sc.nH === 34 && sc.nB === 24 && sc.srcs === 'Overall|Fresh|Frozen|Consumer Pack' && sc.g[0] === sc.g[1] && sc.g[2] === sc.g[3] && sc.g[4] === sc.g[5] && sc.bad === 0 && sc.n > 400 && sc.fut === '' && /sc-fut/.test(sc.futCls) && sc.sw && sc.panels === 0, JSON.stringify(sc));
  check('daily scorecard: Forecast Accuracy is floored at 0 % (the sheet’s rule, now the default formula), cells are tinted against the line’s target on the whole percentage shown, the targets start at the sheet’s values, the title is the same in both angles, and Excel gets numbers with the Source on every row', sc.neg === 0 && sc.ok1 && sc.def === '0.6,0.9,0.9,0.95' && scM === sc.title && /^Month to date: \d+ of 24 lines on target/.test(sc.title) && scX.v != null && Math.abs(scX.v - parseInt(sc.g[0], 10) / 100) < 0.006 && scX.srcAll, JSON.stringify({ title: sc.title, scM, def: sc.def, neg: sc.neg, scX }));
  check('daily scorecard: the Admin changes a target and the table follows, “Back to the sheet’s targets” restores it, a Viewer gets no Targets button; at 412 px only the table scrolls sideways, and Analysis brings every 360° panel back', scT1.t === 0.8 && scT1.cell === '80%' && scT2.back === 0.95 && scT2.viewerNoBtn && scT2.adminBtn && scPh.page === 0 && scPh.inner && scBack.panels > 0 && !scBack.table, JSON.stringify({ scT1, scT2, scPh, scBack }));
  check('daily scorecard: headers and tinted cells keep at least 4.5:1 contrast in Dune, dark, light and Glass, and with a category slicer the first block is “Selected categories”, not “Overall”', ['abyss', 'dark', 'light', 'glass'].every((th) => scCon[th] && Object.values(scCon[th]).every((v) => v >= 4.5)) && scCat === 'Selected categories|Fresh', JSON.stringify({ scCon, scCat }));
  // TAKWEEN own products vs Trade/Imports (v1.31): the item master's "Source" groups whole products — Orvex, filled from both sources, stays one product with one fulfillment
  const IMS = path.join(TMP, 'item-master-source-synthetic.csv');
  const srN = await A.p.evaluate(() => { const T = window.__T, R = T.S.rows; window.__srIm0 = T.S.im ? JSON.stringify(T.S.im) : null; localStorage.setItem('of_rc_view', '"lines"');
    const X = [['9301990000100', 'Frs-Celtra-HOG-2-3-1x20-NOR-SYN-NB', 'Celtra', '2-3'], ['9301990000101', 'Frs-Celtra-HOG-4-5-1x20-NOR-SYN-NB', 'Celtra', '4-5'], ['9401990000100', 'Frs-FishCommon-Mixed-1x16XQSYNBR', 'Ferra Mix', 'Mixed'], ['9401990000101', 'FISH-Milk-1x16-XQ-SYN-NB', 'Ferra Mix', 'Mixed']];
    const add = R.filter((r) => r.p === 'Lumora').filter((r, i) => i % 12 === 0).map((r, i) => { const x = X[i % 4]; return Object.assign({}, r, { sku: x[0], desc: x[1], p: x[2], s: x[3], c: 'Fresh', ds: 'test-src' }); });
    add.forEach((r) => R.push(r)); window.__T2.rebuildIndex(); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-30' }); return add.length; });
  await loadFiles(A.p, [IMS]); await sleep(1200);
  const sr = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, M = T2.psMix() || {}, grp = {}; Object.keys(M).forEach((k) => { grp[k] = M[k].grp; });
    T2.applyFilters({ srcg: [] }); const shAll = T.agg(T.slice().rows.filter((r) => r.p === 'Orvex')).fulfil;
    T2.applyFilters({ srcg: ['TAKWEEN + Trade/Imports'] }); const shF = T.agg(T.slice().rows).fulfil, onlySh = T2.prodsIn(T.slice().rows).join(',');
    T2.applyFilters({ srcg: ['Trade/Imports'] }); const tr = T2.prodsIn(T.slice().rows).join(',');
    T2.applyFilters({ srcg: [] }); const sl = T.slice(), G = T2.srcGroups(sl.rows), tot = T.agg(sl.rows), sumF = G.reduce((x, g) => x + T.agg(g.rows).f, 0), sumA = G.reduce((x, g) => x + T.agg(g.rows).a, 0);
    const via = Object.values(M).map((m) => m.via).join(','), fl = T2.flowData(sl), flP = fl.cols[0].filter((n) => n.kind === 'p'), flSum = flP.reduce((x, n) => x + n.kg, 0);
    return { grp, via, flow: { prods: flP.map((n) => n.label).sort().join(','), sum: Math.round(flSum), total: Math.round(fl.total) }, shAll, shF, onlySh, tr, groups: G.map((g) => g.grp).join('|'), dF: Math.abs(sumF - tot.f), dA: Math.abs(sumA - tot.a), mix: T2.srcMixText(sl.rows.filter((r) => r.p === 'Orvex'), 'a'), slicer: !!document.querySelector('#slicebar .sl.pssl .dd[data-dim="srcg"]'), noAttr: Object.keys(S.f).indexOf('x_source') < 0 && !S.im.attrs.some((x) => x.src && x.use) }; });
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const srO = await A.p.evaluate(() => ({ cards: [...document.querySelectorAll('.src-card')].map((c) => c.getAttribute('data-src') + ':' + c.querySelector('.src-p').textContent).join('|'), mix: !!document.querySelector('.src-card[data-src="TAKWEEN + Trade/Imports"] .src-mix'),
    cardsN: document.querySelectorAll('.src-card').length, share: [...document.querySelectorAll('.src-card .src-share')].map((s) => s.textContent), hint: !!document.querySelector('.src-hint'),
    sumF: [...document.querySelectorAll('.src-card .src-share b:first-child')].reduce((a, b) => a + parseFloat(b.textContent), 0), sumA: [...document.querySelectorAll('.src-card .src-share b:last-child')].reduce((a, b) => a + parseFloat(b.textContent), 0) }));
  check('Source cards (v2.0.2) state each group’s contribution — its share of the Daily FC and of the Dispatch — on every card, and the shares add up to 100 %', srO.cardsN > 0 && srO.share.length === srO.cardsN && srO.share.every((s) => /^Contribution: [\d.]+% of the Daily FC · [\d.]+% of the Dispatch$/.test(s)) && Math.abs(srO.sumF - 100) < 0.35 && Math.abs(srO.sumA - 100) < 0.35 && !srO.hint, JSON.stringify({ n: srO.cardsN, share: srO.share.slice(0, 2), sumF: srO.sumF, sumA: srO.sumA }));
  await A.p.click('#tabs [data-page="forecast"]'); await sleep(1500);
  const srF = await A.p.evaluate(() => [...document.querySelectorAll('table.src-plan tbody tr')].map((r) => r.cells[0].textContent).join('|'));
  await A.p.click('#tabs [data-page="size"]'); await sleep(600); await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); await A.p.check('input[name="xlWhat"][value="full"]');
  const [srDl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]); const srWb = XLSX.read(fs.readFileSync(await srDl.path()));
  const srS = srWb.Sheets['By Source'] ? XLSX.utils.sheet_to_json(srWb.Sheets['By Source'], { header: 1 }) : [], srRaw = srWb.Sheets['Row-level data'] ? (XLSX.utils.sheet_to_json(srWb.Sheets['Row-level data'], { header: 1 })[0] || []) : [];
  const srRawH = await A.p.evaluate(() => window.__T2.imRawHeads()), srShr = srS.find((r) => r[1] === 'Orvex'), srSal = srS.find((r) => r[1] === 'Celtra'), srTot = srS.find((r) => r[0] === 'Total'), srGrpF = srS.filter((r) => r[0] !== 'Total' && r[0] !== 'Source' && (/^All /.test(String(r[1])) || !srS.some((q) => q[0] === r[0] && /^All /.test(String(q[1]))))).reduce((x, r) => x + (+r[2] || 0), 0);
  await A.p.evaluate(() => localStorage.setItem('of_rc_view', '"score"')); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const srC = await A.p.evaluate(() => { const B = [...document.querySelectorAll('table.sc-tbl tbody tr')]; return { n: B.length, prods: [...new Set(B.map((r) => r.cells[0].textContent.split(' - ').pop()))].join('|') }; });
  // v2.1: the Source column as the user will fill it — header and value tolerance, the lookup report, an unknown value kept
  const srU = await A.p.evaluate(() => { const T2 = window.__T2; return { col: ['Source', ' source ', 'SOURCE', 'Item Source', 'Product Source', 'Source (TAKWEEN / Trade)', 'Source(TAKWEEN/Trade)'].map((h) => T2.srcIsCol(h)), not: ['Data Source-2', 'Resource', 'Source Code', 'Sourcing'].map((h) => T2.srcIsCol(h)), norm: ['takween', ' TAKWEEN ', 'Takween own farms', 'In-house', 'Trade / Imports', 'imported', 'TRADE', 'Import', 'TAKWEEN + Trade/Imports', 'Local', ''].map((v) => T2.srcNorm(v)), kept: ['Brown', 'Township', 'Unknown', 'Non-TAKWEEN', 'Not imported', 'Important', 'Fairtrade', 'Own brand'].map((v) => T2.srcNorm(v)) }; });
  check('Source column (v2.1): the header is accepted as “Source”, “Item Source”, “Product Source” or with a note in brackets, in any case and spacing — not “Data Source”, “Resource”, “Source Code” or “Sourcing”; the values normalise in any case, spacing and wording (takween, own farms, in-house → TAKWEEN; trade, import(s), imported → Trade/Imports; both words → both), an unknown value, a negation (“Non-TAKWEEN”, “Not imported”) and a word that merely contains one (“Important”, “Fairtrade”, “Own brand”, “Brown”) stay as written, and a blank stays blank', srU.col.every(Boolean) && !srU.not.some(Boolean) && srU.norm.join('|') === 'TAKWEEN|TAKWEEN|TAKWEEN|TAKWEEN|Trade/Imports|Trade/Imports|Trade/Imports|Trade/Imports|TAKWEEN + Trade/Imports|Local|' && srU.kept.join('|') === 'Brown|Township|Unknown|Non-TAKWEEN|Not imported|Important|Fairtrade|Own brand', JSON.stringify(srU));
  const srR = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, rep = T2.srcReport(), A = S.im.attrs.find((a) => a.src), cnt = { TAKWEEN: 0, 'Trade/Imports': 0, blank: 0, takween: 0, tradeSp: 0 }; S.im.items.forEach((it) => { const raw = String(it[2][A.i] == null ? '' : it[2][A.i]).trim(), v = T2.srcNorm(raw); if (!v) cnt.blank++; else if (cnt[v] !== undefined) cnt[v]++; if (raw === 'takween') cnt.takween++; if (raw === 'Trade / Imports') cnt.tradeSp++; });
    const rows = { ok: 0, blank: 0, none: 0 }; S.rows.forEach((r) => { if (r.xs === '(not in item master)') rows.none++; else if (r.xs === '(not set)') rows.blank++; else if (r.xs === 'TAKWEEN' || r.xs === 'Trade/Imports' || r.xs === 'TAKWEEN + Trade/Imports') rows.ok++; });
    return { rep: { items: { TAKWEEN: rep.items.TAKWEEN, 'Trade/Imports': rep.items['Trade/Imports'], blank: rep.items.blank, other: rep.items.other }, folded: { takween: (rep.folded.TAKWEEN || {}).takween || 0, tradeSp: (rep.folded['Trade/Imports'] || {})['Trade / Imports'] || 0 }, toFill: rep.toFill.length, rows: { ok: rep.rows.ok.n, blank: rep.rows.blank.n, none: rep.rows.none.n }, gaps: rep.gaps.length, prods: rep.prods.map((x) => x.p + ':' + x.grp + ':' + x.via).join('|') }, cnt, rows, gapsOk: rep.gaps.every((g) => g.sku && (g.why === 'blank' || g.why === 'none' || g.why === 'other') && g.f + g.a > 0.5) }; });
  check('Source lookup report (v2.1): the item counts per Source and the row counts (found with a Source, found with a blank Source, not in the item master) equal an independent count over the item master and the rows; every gap is a SKU with volume whose item has no recognised Source; Orvex’s group comes from the item master itself; the spellings “takween” and “Trade / Imports” are counted as folded, and the master’s items to fill are its blanks', srR.rep.items.TAKWEEN === srR.cnt.TAKWEEN && srR.rep.items['Trade/Imports'] === srR.cnt['Trade/Imports'] && srR.rep.items.blank === srR.cnt.blank && Object.keys(srR.rep.items.other).length === 0 && srR.rep.rows.ok === srR.rows.ok && srR.rep.rows.blank === srR.rows.blank && srR.rep.rows.none === srR.rows.none && srR.gapsOk && /Orvex:TAKWEEN \+ Trade\/Imports:item master/.test(srR.rep.prods) && srR.rep.folded.takween === srR.cnt.takween && srR.cnt.takween > 0 && srR.rep.folded.tradeSp === srR.cnt.tradeSp && srR.cnt.tradeSp > 0 && srR.rep.toFill === srR.cnt.blank, JSON.stringify(srR));
  await A.p.click('#tabs [data-page="data"]'); await sleep(1200);
  const srD = await A.p.evaluate(() => { const T2 = window.__T2, rep = T2.srcReport(), el = document.querySelector('.src-rep'), t = el ? el.innerText.replace(/\s+/g, ' ') : ''; return { has: !!el, items: t.indexOf('TAKWEEN ' + rep.items.TAKWEEN.toLocaleString('en-US') + ' ') >= 0 && t.indexOf('Trade/Imports ' + rep.items['Trade/Imports'].toLocaleString('en-US') + ' ') >= 0, rowsOk: t.indexOf(rep.rows.ok.n.toLocaleString('en-US') + ' rows') >= 0, btn: !!document.getElementById('srcGaps') === (rep.gaps.length > 0), prodRows: document.querySelectorAll('.src-rep table.src-prods tbody tr').length === rep.prods.length, gapRows: document.querySelectorAll('.src-rep table.src-gaps tbody tr').length === Math.min(10, rep.gaps.length), xl: T2.srcGapsRows().length === rep.gaps.length && T2.srcGapsRows().every((r) => r.length === 12 && (r[5] === 'item code' || r[5] === 'description' || r[3] === 'no')), gaps: rep.gaps.length, blanks: rep.rows.blank.n }; });
  check('the Data page shows the Source lookup report under the item master: the item counts, the rows found with a Source, every product with its group and how it was found, the largest gaps, and “Download Source gaps (Excel)” for an Admin when there are gaps; the workbook rows carry the twelve columns with the master’s item code and the match route; there are gaps and blank-Source rows to show (not a vacuous pass)', srD.has && srD.items && srD.rowsOk && srD.btn && srD.prodRows && srD.gapRows && srD.xl && srD.gaps > 0 && srD.blanks > 0, JSON.stringify(srD));
  const srX = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, A = S.im.attrs.find((a) => a.src), row = S.rows.find((r) => r.xs === 'TAKWEEN' && ((r.f || 0) + (r.a || 0)) > 0.5), hit = row && T2.imLookup(row); if (!hit) return { noItem: true };
    const it = hit.it, keep = it[2][A.i]; it[2][A.i] = 'Local'; T2.imPrepare(); T2.rebuildIndex();
    const rep = T2.srcReport(), out = { other: rep.items.other, otherRows: rep.rows.other.n, otherKg: rep.rows.other.kg, gapOther: rep.gaps.filter((g) => g.why === 'other' && g.raw === 'Local').length, grpLocal: rep.prods.filter((x) => /Local/.test(x.grp)).length }; it[2][A.i] = keep; T2.imPrepare(); T2.rebuildIndex(); return out; });
  check('an unknown Source value (“Local”) is kept as written and reported as its own value with its rows, its gaps and its product’s group — never folded into TAKWEEN or Trade/Imports', !srX.noItem && srX.other.Local === 1 && srX.otherRows > 0 && srX.otherKg > 0.5 && srX.gapOther >= 1 && srX.grpLocal >= 1, JSON.stringify(srX));
  // v2.4: Item source — Orvex's TAKWEEN items and its Trade/Imports items
  const x45 = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, ps = document.querySelector('#slicebar .sl.pssl'), xsl = document.querySelector('#slicebar .sl.xssl');
    T2.applyFilters({ p: ['Orvex'], srcg: [], xs: [] }); const base = T.slice(), tot = T.agg(base.rows), fulfil0 = tot.fulfil, keys = [...new Set(base.rows.map((r) => r.xs))];
    let sf = 0, sa = 0, sn = 0; const exact = [], same = [];
    keys.forEach((k) => { T2.applyFilters({ p: ['Orvex'], xs: [k] }); const sl = T.slice(), m = T.agg(sl.rows), ind = T.S.rows.filter((r) => r.p === 'Orvex' && r.xs === k && (!sl.from || r.d >= sl.from) && (!sl.to || r.d <= sl.to)), mi = T.agg(ind); sf += m.f || 0; sa += m.a || 0; sn += sl.rows.length;
      exact.push(sl.rows.every((r) => r.p === 'Orvex' && r.xs === k)); same.push(ind.length === sl.rows.length && (m.fulfil === mi.fulfil || Math.abs(m.fulfil - mi.fulfil) < 1e-12)); });
    T2.applyFilters({ p: ['Orvex'], xs: [] }); const back = T.agg(T.slice().rows).fulfil;
    return { slicer: !!xsl && !!ps && ps.nextElementSibling === xsl && xsl.querySelector('label').textContent, keys, n: base.rows.length, sn, dF: Math.abs(sf - (tot.f || 0)), dA: Math.abs(sa - (tot.a || 0)), exact: exact.every(Boolean), same: same.every(Boolean), fulfil0, back }; });
  check('Item source (v2.4): a slicer right after Source; with Orvex picked it offers TAKWEEN and Trade/Imports (and the items with no Source or not in the item master); each pick keeps exactly Orvex’s items of that Source, measured as on those rows alone; the picks add up to Orvex’s rows, Daily FC and Dispatch; clearing it brings Orvex’s own fulfillment back', x45.slicer === 'Item source' && x45.keys.includes('TAKWEEN') && x45.keys.includes('Trade/Imports') && x45.sn === x45.n && x45.dF < 1 && x45.dA < 1 && x45.exact && x45.same && x45.back === x45.fulfil0, JSON.stringify(x45));
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], xs: [] })); await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const x45all = await A.p.evaluate(() => ({ cards: document.querySelectorAll('.src-card').length, other: [...document.querySelectorAll('.src-card:not([data-src="TAKWEEN + Trade/Imports"]) .src-from')].length, both: !!document.querySelector('.src-card[data-src="TAKWEEN + Trade/Imports"] .src-from') }));
  await A.p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex'], xs: [] })); await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const x45o = await A.p.evaluate(() => { const T = window.__T, rows = T.slice().rows, tot = T.agg(rows), card = document.querySelector('.src-card[data-src="TAKWEEN + Trade/Imports"]'), trs = card ? [...card.querySelectorAll('.src-from tbody tr')] : [];
    const kg = (v) => Math.round(v || 0).toLocaleString('en-US'), pc = (v) => (v == null || !isFinite(v) ? '—' : (v * 100).toFixed(1) + '%');
    const bad = trs.filter((tr) => { const k = tr.querySelector('.src-xs').getAttribute('data-xs'), m = T.agg(rows.filter((r) => (r.xs || '(not set)') === k)), c = [...tr.cells].map((x) => x.textContent);
      return !(c[0] === k && c[1] === kg(m.a) && c[2] === pc((m.a || 0) / tot.a) && c[3] === kg(m.f) && c[4] === pc((m.f || 0) / tot.f) && c[5] === pc(m.fulfil)); }).map((tr) => tr.cells[0].textContent);
    return { card: !!card, n: trs.length, keys: trs.map((tr) => tr.cells[0].textContent), bad }; });
  await A.p.click('.src-card .src-xs[data-xs="Trade/Imports"]'); await sleep(1500);
  const x45c = await A.p.evaluate(() => { const T = window.__T, S = T.S, n = document.querySelector('.xs-note'), h = document.querySelector('#page .pagehead') || document.querySelector('#page .hero'); const trs = [...document.querySelectorAll('.src-card[data-src="TAKWEEN + Trade/Imports"] .src-from tbody tr')], on = trs.filter((tr) => tr.querySelector('.src-xs').getAttribute('aria-pressed') === 'true').map((tr) => tr.cells[0].textContent);
    return { xs: S.f.xs, p: S.f.p, rows: T.slice().rows.every((r) => r.xs === 'Trade/Imports' && r.p === 'Orvex'), note: n && n.textContent, underHead: !!(n && h && n.previousElementSibling === h), chip: [...document.querySelectorAll('#chips *')].some((c) => /^Item source: Trade\/Imports/.test(c.textContent)), stillAll: trs.length, on, focus: document.activeElement && document.activeElement.getAttribute('data-xs') }; });
  // the note under each page's own headline (Overall Summary has .sumhead), never on Data or Sales; Sales compares with dispatch that ignores Item source and says so
  const x45p = {}; for (const pg of ['summary', 'data', 'sales']) { await A.p.click('#tabs [data-page="' + pg + '"]'); await sleep(900); x45p[pg] = await A.p.evaluate(() => { const n = document.querySelector('.xs-note'), el = document.getElementById('page'), h = el.querySelector('.pagehead') || el.querySelector('.sumhead') || el.querySelector('.hero'), lg = el.querySelector('.corplogo'), a = n && n.getBoundingClientRect(), b = lg && lg.getBoundingClientRect(); return { note: !!n, underHead: !!(n && h && n.previousElementSibling === h), clearOfLogo: !a || !b || a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom }; }); }
  const x45s = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, sl = T.slice(), sum = (L) => Math.round(L.reduce((x, r) => x + (r.a || 0), 0)), dX = sum(T2.dispatchForSales(sl.from, sl.to)), vX = T2.salesView().naS.slice(), shX = T2.srcItemSheet(sl.rows); T2.applyFilters({ xs: [] }); const sl0 = T.slice(), d0 = sum(T2.dispatchForSales(sl0.from, sl0.to)), v0 = T2.salesView().naS.slice(), sh0 = T2.srcItemSheet(sl0.rows); T2.applyFilters({ xs: ['Trade/Imports'] });
    return { dX, d0, vX, v0, totX: shX.filter((r) => /^All /.test(r[1])).map((r) => r[1]), tot0: sh0.filter((r) => /^All /.test(r[1])).map((r) => r[1]) }; });
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1200); await A.p.click('.src-card .src-xs[data-xs="Trade/Imports"]'); await sleep(1200);
  const x45t = await A.p.evaluate(() => window.__T.S.f.xs.length);
  check('“Fulfilled from” on the Overview (v2.4): the “TAKWEEN + Trade/Imports” card (Orvex) lists each item Source with its Dispatch and share, Daily FC and share, and Fulfillment, equal to an independent sum over the rows; no other card has it; a row sets the Item source slicer, the chip shows it and the page says under its headline what the figures are — with no instruction', x45all.cards >= 3 && x45all.both && x45all.other === 0 && x45o.card && x45o.n >= 2 && x45o.keys.includes('TAKWEEN') && x45o.keys.includes('Trade/Imports') && !x45o.bad.length && x45c.stillAll === x45o.n && x45c.on.join() === 'Trade/Imports' && x45c.focus === 'Trade/Imports' && x45t === 0 && x45c.xs.join() === 'Trade/Imports' && x45c.p.join() === 'Orvex' && x45c.rows && x45c.chip && x45c.underHead && /^Item source: Trade\/Imports\. The figures are the Daily FC and the Dispatch of the items with this Source\./.test(x45c.note || '') && !PV_RX.some((x) => new RegExp(x[0], x[1]).test(x45c.note || '')), JSON.stringify({ x45all, x45o, x45c, x45t }));
  check('Item source on the other pages (v2.4): on Overall Summary the note sits under its own headline; Data and Sales carry no note; Sales lists Item source among the filters that do not apply and compares with dispatch that ignores it (the same KG with and without the slicer); the “By item source” sheet calls its total “All selected item sources” under the slicer and “All item sources” without it', x45p.summary.note && x45p.summary.underHead && x45p.summary.clearOfLogo && !x45p.data.note && !x45p.sales.note && x45s.dX === x45s.d0 && x45s.dX > 0 && x45s.vX.includes('Item source') && !x45s.v0.includes('Item source') && x45s.totX.length > 0 && x45s.totX.every((t) => t === 'All selected item sources') && x45s.tot0.length >= x45s.totX.length && x45s.tot0.every((t) => t === 'All item sources'), JSON.stringify({ x45p, x45s }));
  const x45q = await A.p.evaluate(() => { const T2 = window.__T2, a = T2.askParse('fulfillment for TAKWEEN this month'); T2.applyFilters({ p: [], xs: [] }); return { f: a.f }; });
  const xsSh = srWb.Sheets['By item source'] ? XLSX.utils.sheet_to_json(srWb.Sheets['By item source'], { header: 1 }) : [], shrParts = xsSh.filter((r) => r[0] === 'Orvex' && r[1] !== 'All item sources'), shrAll = xsSh.find((r) => r[0] === 'Orvex' && r[1] === 'All item sources') || [];
  check('the full report’s “By item source” sheet (v2.4): product × item source with Daily FC, Dispatch, their shares, Fulfillment, Shortfall and Oversupply; Orvex’s TAKWEEN and Trade/Imports rows add up (with the other item sources) to its “All item sources” row, which equals Orvex in “By Source”; the Ask box still reads TAKWEEN as the Source group, never as an Item source', xsSh.length > 3 && xsSh[0].join('|') === "Product|Item source|Daily FC KG|Dispatch KG|Share of the product's Daily FC|Share of the product's Dispatch|Fulfillment|Shortfall KG|Oversupply KG" && shrParts.some((r) => r[1] === 'TAKWEEN') && shrParts.some((r) => r[1] === 'Trade/Imports') && Math.abs(shrParts.reduce((x, r) => x + r[2], 0) - shrAll[2]) <= shrParts.length && Math.abs(shrParts.reduce((x, r) => x + r[3], 0) - shrAll[3]) <= shrParts.length && !!srShr && shrAll[2] === srShr[2] && shrAll[3] === srShr[3] && !x45q.f.xs && (x45q.f.srcg || []).includes('TAKWEEN'), JSON.stringify({ head: xsSh[0], shrParts, shrAll, src: srShr && srShr.slice(0, 4), ask: x45q.f }));
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; localStorage.setItem('of_rc_view', '"lines"'); T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-src'); T.S.im = window.__srIm0 ? JSON.parse(window.__srIm0) : null; T2.imPrepare(); T2.rebuildIndex(); T2.applyFilters({ from: '', to: '' }); }); await sleep(800);
  const srBack = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; T2.applyFilters({ p: ['Orvex'] }); const mp = (T2.monthProjection(T.slice()) || []).map((x) => x.p).join(','); T2.applyFilters({ p: [] });
    return { ps: !!document.querySelector('#slicebar .sl.pssl') || !!document.querySelector('#slicebar .sl.xssl') || T.S.f.xs !== undefined, prods: T2.prodsIn().join(','), all: T2.prodsAll().join(','), mp, xs: T.S.rows.some((r) => r.xs !== undefined || r.srcg !== undefined) }; });
  check('Source (v1.31): the item master’s Source makes product groups, from the item master itself — Orvex “TAKWEEN + Trade/Imports” (both sources, merged), Lumora and Ferra Mix “TAKWEEN”, Celtra “Trade/Imports”; the KG flow lists every product and adds up to its total; the Source slicer selects whole products, so Orvex’s fulfillment with it is the same as without; the groups add up to the total KG for KG', sr.grp.Orvex === 'TAKWEEN + Trade/Imports' && sr.grp.Lumora === 'TAKWEEN' && sr.grp['Ferra Mix'] === 'TAKWEEN' && sr.grp.Celtra === 'Trade/Imports' && /^item master(,item master)*$/.test(sr.via) && sr.flow.prods === 'Celtra,Ferra Mix,Lumora,Orvex' && Math.abs(sr.flow.sum - sr.flow.total) <= 1 && Math.abs(sr.shF - sr.shAll) < 1e-12 && sr.onlySh === 'Orvex' && sr.tr === 'Celtra' && sr.groups === 'TAKWEEN|TAKWEEN + Trade/Imports|Trade/Imports' && sr.dF < 0.01 && sr.dA < 0.01 && /TAKWEEN \d+% · Trade\/Imports \d+%/.test(sr.mix) && sr.slicer && sr.noAttr, JSON.stringify(sr));
  check('Source on the pages and in the full report: Overview cards per group (with Orvex’s mix), orders planning by source on the Forecast page, a “By Source” Excel sheet (Orvex once, at its merged fulfillment; groups add up to the total) and Source columns in the row-level data; the scorecard keeps every product (Celtra, Ferra Mix)', srN > 100 && srO.cards === 'TAKWEEN:Lumora, Ferra Mix|TAKWEEN + Trade/Imports:Orvex|Trade/Imports:Celtra' && srO.mix && /^TAKWEEN — Lumora, Ferra Mix\|TAKWEEN \+ Trade\/Imports — Orvex\|Trade\/Imports — Celtra\|Total$/.test(srF) && srShr && srShr[0] === 'TAKWEEN + Trade/Imports' && Math.abs(srShr[5] - sr.shAll) < 1e-9 && srS.filter((r) => r[1] === 'Orvex').length === 1 && srSal && srSal[0] === 'Trade/Imports' && srTot && Math.abs(srGrpF - srTot[2]) <= 3 && srRawH.indexOf('Source') >= 0 && srRawH.indexOf('Item source') >= 0 && (!srRaw.length || (srRaw.indexOf('Source') >= 0 && srRaw.indexOf('Item source') >= 0)) && srC.n === 48 && srC.prods === 'Orvex|Lumora|Celtra|Ferra Mix', JSON.stringify({ srN, srO, srF, orvex: srShr, celtra: srSal, total: srTot, srGrpF, raw: srRaw.slice(-3), rawHeads: srRawH.slice(-3), srC }));
  check('Source: removing the item master’s Source column takes the Source slicer and every Source tag away again; with Orvex and Lumora only, pages list exactly what they did (the month projection filtered to Orvex still has its Lumora line)', !srBack.ps && !srBack.xs && srBack.prods === 'Orvex,Lumora' && srBack.all === 'Orvex,Lumora' && srBack.mp === 'Orvex,Lumora,Total', JSON.stringify(srBack));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const srH = await A.p.evaluate(() => ({ hint: !!document.querySelector('.src-hint'), cards: document.querySelectorAll('.src-card').length, txt: ((document.querySelector('.src-hint') || {}).textContent || '').slice(0, 120) }));
  check('without a Source column the Overview says, where the Source cards would be, exactly what to load and what then appears (v2.0.2) — and shows no card', srH.hint && srH.cards === 0 && /^Products by source\. Not available yet — /.test(srH.txt) && /“Source” column/.test(srH.txt), JSON.stringify(srH));
  check('two angles — what management copies and exports carries no instruction either: the council’s copied readings, every deck slide (label, title, body, data sheet), and the words drawn on the Boardroom matrix chart (“Large, below target”, not “Fix first”)', pvOut.copied && pvOut.n === 0 && /fdelta/.test(pvOut.slides) && /LARGE, BELOW TARGET/.test(pvFt) && !/FIX FIRST|PROTECT|MONITOR|MAINTAIN/.test(pvFt), JSON.stringify({ pvOut, pvFt }));
  // a customised formula or the 0 % floor: every view that states delta = Shortfall + Oversupply says why the sum does not hold (fdWarnText)
  const fw0 = await A.p.evaluate(() => { const f = window.__T2.fdWarnText; return { c: f({ std: false, delta: 0.2, devPct: 0.18 }, ' below'), z: f({ std: true, clamp: true, devPct: 1.25 }), n: f({ std: true, clamp: false }) }; });
  await A.p.click('#tabs [data-page="formulas"]'); await sleep(500); await A.p.fill('.fx-in[data-fk="fulfil"]', 'min(1, DISP / DFC)'); await sleep(600);
  A.p.once('dialog', (d) => d.accept()); await A.p.click('#fxSave'); await sleep(800);
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' })); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const fw1 = await A.p.evaluate(() => { const T2 = window.__T2, X = T2.dkData(window.__T.slice()), fd = (X ? T2.dkSlides(X) : []).find((x) => x.key === 'fdelta'), d = document.createElement('div'); d.innerHTML = fd ? fd.html() : '';
    return { panel: [...document.querySelectorAll('.fd .fd-note')].some((e) => /customised/.test(e.textContent)), slide: /customised/.test(d.textContent), title: fd && fd.title }; });
  await A.p.click('#tabs [data-page="formulas"]'); await sleep(400); await A.p.click('#fxReset'); await sleep(300); A.p.once('dialog', (d) => d.accept()); await A.p.click('#fxSave'); await sleep(800);
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(400);
  check('a customised formula or the 0 % floor: the panel, the deck slide and its title say the delta is not exactly Shortfall + Oversupply (one text, fdWarnText); with the workbook formula nothing is added', /customised.*the split below is of the latter/.test(fw0.c) && /stops at 0 %; the split adds up to 125\.0%/.test(fw0.z) && fw0.n === '' && fw1.panel && fw1.slide && /\|Dispatch − Daily FC\| of/.test(fw1.title || ''), JSON.stringify({ fw0, fw1 }));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(500);
  // hover and zoom (v1.27): the tooltip reads the category under the pointer; it lights up (band, outline, bold label); names never leave bars short; zoom − / + / Reset
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '', to: '' })); await A.p.click('#tabs [data-page="customers"]'); await sleep(2500);
  const hv1 = await A.p.evaluate(() => { const out = {}; ['uShort', 'uTop'].forEach((id) => { const ch = Chart.getChart(document.getElementById(id)); if (!ch) return; const sx = ch.scales.x, ds = ch.data.datasets[0], m = ch.getDatasetMeta(0), X = ch.$datalabels;
      out[id] = { cm: !!window.__T.S.cm, worst: Math.round(Math.max(...m.data.map((e, i) => Math.abs(e.x - sx.getPixelForValue(ds.data[i])))) * 10) / 10, behind: X ? X._labels.filter((l) => l.$layout._visible && l._model && l.$layout._box._rect.x < ch.chartArea.left - 1).length : 0 }; }); return out; });
  check('with customer names on the axis every bar lands on its value and no label sits behind the names (the names are set before the chart is drawn; an instant update stops a running animation first)', !!hv1.uShort && hv1.uShort.cm && hv1.uShort.worst <= 1 && hv1.uTop.worst <= 1 && hv1.uShort.behind === 0 && hv1.uTop.behind === 0, JSON.stringify(hv1));
  await A.p.evaluate(() => document.getElementById('uShort').closest('.v').scrollIntoView({ block: 'center' })); await sleep(400);
  const hvPix = (row) => A.p.evaluate((row) => { const ch = Chart.getChart(document.getElementById('uShort')), e = ch.getDatasetMeta(0).data[row], d = ch.canvas.getContext('2d').getImageData(Math.round((ch.chartArea.right - 6) * devicePixelRatio), Math.round(e.y * devicePixelRatio), 1, 1).data; return d[3]; }, row); // the canvas is transparent: the band paints the pixel (alpha up)
  const hvRows = []; let hvBand = null;
  for (const row of [0, 5, 10]) { const pt = await A.p.evaluate((row) => { const ch = Chart.getChart(document.getElementById('uShort')), r = ch.canvas.getBoundingClientRect(), e = ch.getDatasetMeta(0).data[row]; return e ? { x: r.left + ch.chartArea.left + 8, y: r.top + e.y } : null; }, row); if (!pt) continue;
    const before = row === 5 ? await hvPix(5) : null; await A.p.mouse.move(pt.x, pt.y); await sleep(300);
    hvRows.push([row, await A.p.evaluate(() => { const ch = Chart.getChart(document.getElementById('uShort')); return { tip: (ch.tooltip.dataPoints || []).map((d) => d.dataIndex), act: ch.getActiveElements().map((a) => a.index) }; })]);
    if (row === 5) hvBand = { before, during: await hvPix(5), reg: await A.p.evaluate(() => !!Chart.registry.plugins.get('ofHover')) }; }
  await A.p.mouse.move(5, 5); await sleep(300);
  check('hovering a row of a horizontal chart — even right at the axis — shows that row in the tooltip, and that row is the one highlighted', hvRows.length === 3 && hvRows.every(([r, x]) => x.tip.length > 0 && x.tip.every((i) => i === r) && x.act.every((i) => i === r)), JSON.stringify(hvRows));
  check('the pointed category lights up: a band is painted behind its row while hovered', !!hvBand && hvBand.during > hvBand.before + 5 && hvBand.reg, JSON.stringify(hvBand));
  const hvKey = await A.p.evaluate(async () => { const cv = document.getElementById('uShort'); cv.focus(); const ch = Chart.getChart(cv), ev = (k) => cv.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), w = () => new Promise((r) => setTimeout(r, 120));
    ev('ArrowDown'); await w(); const a = ch.getActiveElements().map((x) => x.index); ev('ArrowDown'); await w(); const b = ch.getActiveElements().map((x) => x.index), tip = (ch.tooltip.dataPoints || []).map((d) => d.dataIndex); ev('Escape'); await w();
    return { tab: cv.tabIndex, a, b, tip, cleared: ch.getActiveElements().length }; });
  check('keyboard: Tab to a chart, the arrow keys walk its categories with the same highlight and tooltip, Esc clears', hvKey.tab === 0 && hvKey.a.every((i) => i === 0) && hvKey.b.every((i) => i === 1) && hvKey.tip.every((i) => i === 1) && hvKey.tip.length > 0 && hvKey.cleared === 0, JSON.stringify(hvKey));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const zSt = () => A.p.evaluate(() => { const ch = Chart.getChart(document.getElementById('oCat')); return { u: parseFloat(document.documentElement.style.getPropertyValue('--u')), v: document.querySelector('.hzoom .hz-v').textContent, h: parseFloat(getComputedStyle(document.querySelector('.kpi .val')).fontSize), tick: ch.options.scales.x.ticks.font.size, saved: localStorage.getItem('of_zoom') }; });
  const zm0 = await zSt(); await A.p.click('.hzoom [data-z="1"]'); await sleep(1300); const zm1 = await zSt(); await A.p.click('.hzoom [data-z="0"]'); await sleep(1300); const zm2 = await zSt();
  check('zoom − 100 % + Reset in the header: + makes text, spacing and chart fonts larger together (one factor on --u) and is remembered; Reset goes back to 100 %', zm0.v === '100%' && zm1.v === '110%' && Math.abs(zm1.u / zm0.u - 1.1) < 0.01 && zm1.h > zm0.h && zm1.tick > zm0.tick && zm1.saved === '1.1' && zm2.v === '100%' && Math.abs(zm2.u - zm0.u) < 0.001 && zm2.tick === zm0.tick, JSON.stringify([zm0, zm1, zm2]));
  // Fit to screen (v1.20): the body never scrolls, the report scrolls inside; fluid sizes; charts and tables fill their boxes
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '', to: '' })); await A.p.click('#tabs [data-page="overview"]'); await sleep(1000);
  const k22a = await A.p.evaluate(() => { const de = document.documentElement, r = document.getElementById('report'), tabs = document.getElementById('tabs').getBoundingClientRect(), hb = document.querySelector('.appbar').getBoundingClientRect(), sb = document.getElementById('slicebar').getBoundingClientRect();
    const cb = document.querySelector('#page .grid > .v > .chartbox'), ch = cb && Chart.getChart(cb.querySelector('canvas')), tw = document.querySelector('#page .grid > .v > .tblwrap'), th = tw && tw.querySelector('thead th');
    return { fit: de.classList.contains('fit'), body: document.scrollingElement.scrollHeight <= innerHeight + 1, rep: getComputedStyle(r).overflowY, repScroll: r.scrollHeight > r.clientHeight, tabsIn: (() => { const d = document.getElementById('navDock'); if (d && d.open) { const q = d.getBoundingClientRect(); return Math.round(q.bottom) <= innerHeight && q.top >= hb.bottom - 1; } return Math.round(tabs.bottom) <= innerHeight && tabs.top > sb.bottom; })(), hdr: hb.top >= 0 && sb.top >= hb.bottom - 1, wh: parseInt(de.style.getPropertyValue('--wh'), 10), rh: r.clientHeight, scr: window.__T2.scrEl() === r,
      chart: ch ? { resp: ch.options.responsive, mar: ch.options.maintainAspectRatio, fill: Math.abs(ch.canvas.getBoundingClientRect().height - cb.clientHeight) <= 2 && Math.abs(ch.canvas.getBoundingClientRect().width - cb.clientWidth) <= 2, pos: getComputedStyle(cb).position, flex: getComputedStyle(cb).flexGrow } : null,
      table: tw ? { ov: getComputedStyle(tw).overflowY, sticky: getComputedStyle(th).position, max: parseFloat(getComputedStyle(tw).maxHeight) } : null }; });
  check('Fit to screen: the body never scrolls — header, slicers and the page navigation (sidebar or tab bar) stay on screen and the report area scrolls inside; the work area is measured (--wh)', k22a.fit && k22a.body && k22a.rep === 'auto' && k22a.repScroll && k22a.tabsIn && k22a.hdr && k22a.scr && Math.abs(k22a.wh - k22a.rh) <= 2, JSON.stringify(k22a));
  check('auto-scaling charts and scrollable tables: the chart box is relative and flexible and Chart.js fills it (responsive, no fixed aspect ratio); tables scroll inside with a sticky header row, at most one work area tall', k22a.chart && k22a.chart.resp && k22a.chart.mar === false && k22a.chart.fill && k22a.chart.pos === 'relative' && k22a.chart.flex === '1' && k22a.table && /auto|scroll/.test(k22a.table.ov) && k22a.table.sticky === 'sticky' && k22a.table.max <= k22a.wh, JSON.stringify(k22a));
  const k22u = async (w, h) => { await A.p.setViewportSize({ width: w, height: h }); await sleep(1400); return A.p.evaluate(() => { const cb = document.querySelector('#page .grid > .v > .chartbox'), ch = cb && Chart.getChart(cb.querySelector('canvas')), r = document.getElementById('report');
    // the header's one-line height (since v4.6.2 the header wraps onto a second line when its controls do not fit, so its
    // height also counts its lines; hdrNow is the height on screen)
    return { u: window.__T2.fitU(), hdr: parseFloat(getComputedStyle(document.querySelector('.appbar')).minHeight), hdrNow: Math.round(document.querySelector('.appbar').getBoundingClientRect().height), h3: parseFloat(getComputedStyle(document.querySelector('#page .vt h3')).fontSize), tick: ch ? ch.options.scales.y.ticks.font.size : null, box: cb ? cb.getBoundingClientRect().height : null, off: getComputedStyle(document.getElementById('offscreen')).getPropertyValue('--u').trim(), sw: r.scrollWidth <= r.clientWidth && document.documentElement.scrollWidth <= innerWidth, body: document.scrollingElement.scrollHeight <= innerHeight + 1 }; }); };
  const k22s = [await k22u(1440, 900), await k22u(1920, 1080), await k22u(3840, 2160)];
  check('fluid sizes from a laptop to 4K: text, controls and chart fonts unchanged up to 1440 px, then smoothly larger (1.1× at 1920, 1.5× at 3840); charts grow with the screen; off-screen renders keep 1px; nothing scrolls sideways', Math.abs(k22s[0].u - 1) < 0.001 && Math.abs(k22s[1].u - 1.1) < 0.01 && Math.abs(k22s[2].u - 1.5) < 0.01 && Math.abs(k22s[2].hdr / k22s[0].hdr - 1.5) < 0.02 && Math.abs(k22s[2].h3 / k22s[0].h3 - 1.5) < 0.02 && Math.abs(k22s[2].tick / k22s[0].tick - 1.5) < 0.05 && k22s[2].box > k22s[0].box * 1.8 && k22s[0].off === '1px' && k22s.every((x) => x.sw && x.body), JSON.stringify(k22s));
  await A.p.setViewportSize({ width: 412, height: 860 }); await sleep(1400);
  const k22p = await A.p.evaluate(() => { const c = document.getElementById('capture'); return { scr: window.__T2.scrEl() === c, body: document.scrollingElement.scrollHeight <= innerHeight + 1, sw: c.scrollWidth <= c.clientWidth, tabs: window.__T2.navState().on ? !!document.getElementById('navLaunch').offsetParent : Math.round(document.getElementById('tabs').getBoundingClientRect().bottom) <= innerHeight, fitBtn: !document.getElementById('btnFit').offsetParent }; });
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(1200);
  check('Fit to screen on a phone (412 px): the slicers scroll with the report, the page navigation stays (the Pages button, or the tab bar), no sideways scroll, the body never scrolls', k22p.scr && k22p.body && k22p.sw && k22p.tabs && k22p.fitBtn, JSON.stringify(k22p));
  await A.p.click('#tabs [data-page="rca"]'); await sleep(1500);
  const k22f = await A.p.evaluate(() => { const v = document.querySelector('.fit-follow'); if (!v) return null; const t = v.querySelector(':scope > .tblwrap'), nb = [...v.parentElement.children].find((x) => x !== v && Math.abs(x.offsetTop - v.offsetTop) < 4 && x.querySelector(':scope > .chartbox')); return { same: !!nb && Math.abs(v.getBoundingClientRect().height - nb.getBoundingClientRect().height) <= 2, scrolls: t.scrollHeight > t.clientHeight, ov: getComputedStyle(t).overflowY }; });
  check('balanced rows: a table next to a chart takes the chart’s height and scrolls inside (flex-1, overflow auto)', k22f && k22f.same && k22f.scrolls && k22f.ov === 'auto', JSON.stringify(k22f));
  await A.p.click('#btnFit'); await sleep(1300);
  const k22c = await A.p.evaluate(() => ({ fit: document.documentElement.classList.contains('fit'), body: document.scrollingElement.scrollHeight > innerHeight + 1, tabs: getComputedStyle(window.__T2.navState().on ? document.getElementById('navDock') : document.getElementById('tabs')).position, scr: window.__T2.scrEl() === document.scrollingElement, pressed: document.getElementById('btnFit').getAttribute('aria-pressed') }));
  await A.p.click('#tabs [data-page="channel"]'); await sleep(600);
  await A.p.evaluate(() => { window.scrollTo(0, 400); const t = document.querySelectorAll('#page .tblwrap')[1]; t.scrollIntoView(); window.scrollBy(0, -250); });
  const k22k = () => A.p.evaluate(() => Math.round(document.querySelectorAll('#page .tblwrap')[1].getBoundingClientRect().top)), k22k0 = await k22k();
  await A.p.click('.dd[data-dim="ch"] .ddbtn'); await A.p.check('.ddpop input[value="Retail"]'); await sleep(400); const k22k1 = await k22k();
  await A.p.keyboard.press('Escape'); await A.p.click('#chips [data-x="all"]'); await sleep(300);
  check('classic layout: tables still stay where they are on screen while ticking a slicer (the window scrolls)', Math.abs(k22k1 - k22k0) <= 2, JSON.stringify([k22k0, k22k1]));
  await A.p.click('#btnFit'); await sleep(1300);
  const k22d = await A.p.evaluate(() => ({ fit: document.documentElement.classList.contains('fit'), saved: localStorage.getItem('of_fit') }));
  check('Fit screen in the header switches to the classic long page (the window scrolls, the page navigation stays fixed) and back; the choice is remembered', !k22c.fit && k22c.body && k22c.tabs === 'fixed' && k22c.scr && k22c.pressed === 'false' && k22d.fit && k22d.saved === 'true', JSON.stringify([k22c, k22d]));
  check('no console errors with Fit to screen', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  // Dune × skiper-ui (v1.21): spotlight cards, coin bezels, gold sheen, pill call to action, theme reveal
  await A.p.click('#tabs [data-page="overview"]'); await sleep(700);
  const k23v = await A.p.evaluate(() => !!document.startViewTransition);
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(1300);
  const k23t = await A.p.evaluate(() => ({ th: document.documentElement.getAttribute('data-theme'), saved: localStorage.getItem('of_theme'), x: document.documentElement.style.getPropertyValue('--vt-x'), r: document.documentElement.style.getPropertyValue('--vt-r') }));
  check('theme reveal: changing the theme opens the new one in a circle from the Theme box (View Transitions), and the theme is applied and remembered as before', k23v && k23t.th === 'abyss' && k23t.saved === 'abyss' && /px$/.test(k23t.x) && parseInt(k23t.r, 10) > 400, JSON.stringify([k23v, k23t]));
  // the arrival window is 700 ms from the render: armed here through a hook and read in the same call, so the check measures the mechanism, not the machine's speed (a 1300 ms sleep across two round trips once failed it under load)
  await A.p.evaluate(() => { window.__T2.amArm(4000); window.__T2.renderPage(true); }); await sleep(600);
  const k23c = await A.p.evaluate(() => { const cs = [...document.querySelectorAll('#page canvas')].map((c) => Chart.getChart(c)).filter(Boolean), bar = cs.map((c) => c.config.data.datasets.find((d) => (d.type || c.config.type) === 'bar' && d.animation && typeof d.animation.delay === 'function')).find(Boolean), line = cs.map((c) => c.config.data.datasets.find((d) => (d.type || c.config.type) === 'line' && d.animations && d.animations.x && d.animations.y)).find(Boolean);
    return { bar: bar ? bar.animation.easing : null, line: !!line, fresh: window.__T2.amFresh() }; });
  check('Dune chart choreography on arrival: bars rise in a staggered wave (ease-out), lines draw themselves point by point', k23c.bar === 'easeOutQuart' && k23c.line, JSON.stringify(k23c));
  // the theme reveal is a View Transition: while it runs, its overlay takes the pointer (events land on <html>), so hover only once it has finished — not after a guessed sleep
  await A.p.waitForFunction(() => !document.getAnimations().some((x) => x.effect && /view-transition/.test(x.effect.pseudoElement || '')), null, { timeout: 8000 }).catch(() => {});
  const k23box = await A.p.evaluate(() => { const k = document.querySelector('#page .kpi, #page .cc-card'); k.scrollIntoView({ block: 'center' }); const r = k.getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.6 }; });
  await A.p.mouse.move(k23box.x, k23box.y); await sleep(150); await A.p.mouse.move(k23box.x + 6, k23box.y + 2); await sleep(250);
  const k23s = await A.p.evaluate(() => { const k = document.querySelector('#page .am-lit'), b = k && getComputedStyle(k, '::before'), a = k && getComputedStyle(k, '::after');
    const out = k ? { kpi: k.classList.contains('kpi') || k.classList.contains('cc-card'), mx: parseInt(k.style.getPropertyValue('--mx'), 10), edge: /radial-gradient/.test(b.backgroundImage) && b.pointerEvents === 'none', light: /radial-gradient/.test(a.backgroundImage) && a.pointerEvents === 'none', pos: getComputedStyle(k).position } : null;
    document.documentElement.classList.add('shot-full'); if (k) out.hiddenInCapture = getComputedStyle(k, '::after').display === 'none' && getComputedStyle(k, '::before').display === 'none'; document.documentElement.classList.remove('shot-full'); return out; });
  await A.p.mouse.move(5, 300); await sleep(250); const k23off = await A.p.evaluate(() => document.querySelectorAll('.am-lit').length);
  check('Dune spotlight cards: a gold light and a gold edge follow the pointer over a card (click-through), leave with it, and never show in captures', k23s && k23s.kpi && k23s.mx > 0 && k23s.edge && k23s.light && k23s.pos === 'relative' && k23s.hiddenInCapture && k23off === 0, JSON.stringify([k23s, k23off]));
  // the KG flow (Sankey) on the 360° page: Dune opens Exhibit 7 on Flow
  await A.p.evaluate(() => { localStorage.removeItem('of_wkg'); localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1800);
  const k23f = await A.p.evaluate(() => { const f = document.querySelector('#kgFlow .fl'), tree = document.getElementById('hlTree'); if (!f) return null; const links = [...f.querySelectorAll('.fl-link')], kg = (sel) => links.filter(sel).reduce((a, l) => a + (+l.getAttribute('data-kg')), 0);
    const pc = kg((l) => l.getAttribute('data-s').startsWith('p:')), co = kg((l) => l.getAttribute('data-s').startsWith('c:')), acc = f.querySelector('.fl-link.acc');
    return { cols: [...f.querySelectorAll('.fl-eye')].map((e) => e.textContent), nodes: f.querySelectorAll('.fl-node').length, balance: Math.abs(pc - co) <= links.length, pc, co, acc: acc ? acc.getAttribute('data-t') : null, anim: f.classList.contains('fl-anim'), live: f.classList.contains('fl-live'), tok: !!f.querySelector('.fl-tok'), treeHidden: tree.hidden }; });
  const k23n = await A.p.evaluate(() => { const acc = document.querySelector('#kgFlow .fl-link.acc'), id = acc && acc.getAttribute('data-t'), node = id && document.querySelector('#kgFlow .fl-node[data-id="' + id + '"]'); if (!node) return null; node.dispatchEvent(new PointerEvent('pointerenter')); const cap = document.querySelector('#kgFlow .fl-cap').textContent; node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const rows = [...document.querySelectorAll('#page table.rc-lines tbody tr')].filter((tr) => tr.style.display !== 'none').map((tr) => tr.querySelector('.rc-cause').textContent.trim()); return { cap, rows: rows.length, one: new Set(rows).size === 1 }; });
  await A.p.mouse.move(5, 300); await sleep(200);
  const k23b = await A.p.evaluate(() => { const k = document.querySelector('#page .kpi:not(:hover)'), v = document.querySelector('#page .kpi .val'), fb = document.getElementById('fbSave') || document.getElementById('dsSave');
    return { ring: /243, 235, 214\) 0px 0px 0px 3px/.test(getComputedStyle(k).boxShadow), sheen: getComputedStyle(v, '::after').animationName, pill: fb ? { r: getComputedStyle(fb).borderTopLeftRadius, arrow: getComputedStyle(fb, '::after').content } : 'no save bar' }; });
  check('Dune coin bezels (parchment rim + gold ring) on KPI tiles, a gold sheen crosses each value once, Save into file is a pill with an arrow in a ring', k23b.ring && k23b.sheen === 'am-sheen' && (k23b.pill === 'no save bar' || (parseFloat(k23b.pill.r) > 100 && /→/.test(k23b.pill.arrow))), JSON.stringify(k23b));
  await A.p.click('[data-anseg="wkg"][data-v="tiles"]'); await sleep(400);
  const k23g = await A.p.evaluate(() => ({ tree: !document.getElementById('hlTree').hidden, flow: document.getElementById('kgFlow').hidden, saved: localStorage.getItem('of_wkg') }));
  await A.p.evaluate(() => localStorage.removeItem('of_wkg'));
  check('KG flow (Sankey): three columns (product → category → outcome) whose ribbons balance, outcomes in the page’s words, one gold accent path into the largest failure, a staged reveal and one flow token in Dune', k23f && k23f.cols.join() === 'PRODUCT,CATEGORY,OUTCOME' && k23f.nodes >= 6 && k23f.nodes <= 11 && k23f.balance && k23f.pc > 0 && /^o:(chg|late|miss)$/.test(k23f.acc) && k23f.anim && k23f.live && k23f.tok && k23f.treeHidden, JSON.stringify(k23f));
  check('KG flow reads and acts: pointing at the accent outcome reads its KG and split; a click lists its order lines (one cause); Tiles switches back and is remembered', k23n && /KG, [\d.]+% of Daily FC \+ floor balance/.test(k23n.cap) && k23n.rows > 0 && k23n.one && k23g.tree && k23g.flow && k23g.saved === '"tiles"', JSON.stringify([k23n, k23g]));
  await A.p.click('#tabs [data-page="overview"]'); await sleep(900);
  await A.p.selectOption('#optTheme', 'light'); await sleep(1100);
  await A.p.mouse.move(k23box.x, k23box.y); await sleep(150); await A.p.mouse.move(k23box.x + 6, k23box.y + 2); await sleep(250);
  const k23l = await A.p.evaluate(() => ({ lit: document.querySelectorAll('.am-lit').length, th: document.documentElement.getAttribute('data-theme'), ring: /243, 235, 214\) 0px 0px 0px 3px/.test(getComputedStyle(document.querySelector('#page .kpi')).boxShadow) }));
  check('the other themes stay as they were: no spotlight, no coin bezels outside Dune', k23l.lit === 0 && k23l.th === 'light' && !k23l.ring, JSON.stringify(k23l));
  await A.p.click('#tabs [data-page="channel"]'); await sleep(800);
  const k23q = await A.p.evaluate(() => [...document.querySelectorAll('#page canvas')].map((c) => Chart.getChart(c)).filter(Boolean).some((c) => c.config.data.datasets.some((d) => d.animation && typeof d.animation.delay === 'function')));
  await A.p.emulateMedia({ reducedMotion: 'reduce' }); await A.p.selectOption('#optTheme', 'abyss'); await sleep(900); await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const k23r = await A.p.evaluate(() => { const v = document.querySelector('#page .kpi .val'); return { chor: [...document.querySelectorAll('#page canvas')].map((c) => Chart.getChart(c)).filter(Boolean).some((c) => c.config.data.datasets.some((d) => (d.animation && typeof d.animation.delay === 'function') || (d.animations && d.animations.x))), sheen: v ? getComputedStyle(v, '::after').animationName : 'no kpi', flow: !!document.querySelector('#kgFlow .fl.fl-anim, #kgFlow .fl.fl-live') }; });
  await A.p.emulateMedia({ reducedMotion: 'no-preference' }); await A.p.selectOption('#optTheme', 'light'); await sleep(900);
  await A.p.click('#tabs [data-page="overview"]'); await sleep(700);
  check('choreography only in Dune and never with reduced motion (the resting chart, no sheen, the KG flow still)', !k23q && !k23r.chor && k23r.sheen === 'none' && !k23r.flow, JSON.stringify([k23q, k23r]));
  check('no console errors with the Dune effects', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  // 360° day widgets (v1.22, Dune only): the playback line, the on-time dial and the failure pulse share one day player
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(500);
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(900); await A.p.click('#tabs [data-page="rca"]'); await sleep(1300);
  const k24a = await A.p.evaluate(() => { const T2 = window.__T2, st = T2.dwState(), days = T2.dwDaysNow(), q = (s) => document.querySelector(s);
    return { cards: document.querySelectorAll('.dw .dw-card').length, n: days.length, bars: document.querySelectorAll('.dw-bars span').length, ticks: document.querySelectorAll('.dw-ticks line').length, playing: st.playing, pill: q('.dw-pl').textContent, i: st.i, sum: days.every((o) => Math.abs(o.ok + o.miss - o.f) < 0.01), after: !!q('.kpis.rc-cat + .dw') }; });
  check('360° day widgets in Dune: the playback line, the on-time dial (49 ticks over 270°) and the failure pulse (one bar per day with Daily FC) sit under the KPI rows, and the period replays once on arrival', k24a.cards === 3 && k24a.n >= 5 && k24a.bars === k24a.n && k24a.ticks === 49 && k24a.playing && k24a.pill === 'Replaying' && k24a.i < k24a.n - 1 && k24a.sum && k24a.after, JSON.stringify(k24a));
  await A.p.focus('.dw-line'); await A.p.keyboard.press('End'); await sleep(1600);
  const k24read = () => A.p.evaluate(() => { const T2 = window.__T2, st = T2.dwState(), days = T2.dwDaysNow(), o = days[st.i], q = (s) => document.querySelector(s);
    return { i: st.i, n: days.length, playing: st.playing, num: q('.dw-num').textContent, want: (o.otif * 100).toFixed(1), dial: q('.dw-dnum').textContent, wantDial: Math.round(o.otif * 100) + '%', band: q('.dw-dial').getAttribute('data-band'), wantBand: T2.dwBand(o.otif), pv: q('.dw-pv').textContent.replace(/\s+/g, ''), wantPv: Math.round(o.miss).toLocaleString('en-US') + 'KG', cur: [...document.querySelectorAll('.dw-bars span')].findIndex((b) => b.classList.contains('cur')), lit: document.querySelectorAll('.dw-bars span.lit').length, pill: q('.dw-pl').textContent, play: q('.dw-play').getAttribute('aria-label') }; });
  const k24e = await k24read();
  check('the day player reads the data: End jumps to the latest day — the reading, the dial (after its spring), the band pill and the not-fulfilled KG match that day; the bars before it are lit, it is the current one', k24e.i === k24e.n - 1 && !k24e.playing && k24e.num === k24e.want && k24e.dial === k24e.wantDial && k24e.band === k24e.wantBand && k24e.pv === k24e.wantPv && k24e.cur === k24e.i && k24e.lit === k24e.i && k24e.pill === 'Latest day' && /Replay/.test(k24e.play), JSON.stringify(k24e));
  await A.p.click('.dw-prev'); await sleep(1600); const k24p = await k24read();
  await A.p.click('.dw-play'); await sleep(1300); const k24c = await k24read();
  await A.p.click('.dw-play'); await sleep(700); const k24r = await k24read();
  await A.p.click('.dw-play'); await sleep(300); const k24s = await k24read();
  await A.p.click('.dw-next'); await sleep(300); const k24n = await k24read();
  check('previous / play-pause / next: Previous steps back a day (paused); Play carries on to the latest day and stops; Play there replays from the first day; Pause stops where it is; Next steps forward', k24p.i === k24p.n - 2 && !k24p.playing && k24p.num === k24p.want && k24p.pill === 'Paused' && k24c.i === k24c.n - 1 && !k24c.playing && k24c.pill === 'Latest day' && k24r.playing && k24r.i <= 2 && k24r.pill === 'Replaying' && !k24s.playing && k24s.play === 'Play' && k24n.i === k24s.i + 1, JSON.stringify([k24p, k24c, k24r, k24s, k24n]));
  const k24box = await A.p.evaluate(() => { const r = document.querySelector('.dw-line').getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.75 }; });
  await A.p.mouse.move(k24box.x, k24box.y); await sleep(300); await A.p.mouse.move(k24box.x + 3, k24box.y); await sleep(500); const k24h = await k24read();
  await A.p.mouse.move(5, 300); await sleep(300);
  await A.p.click('.dw-bars span:nth-child(2)'); await sleep(1600); const k24b = await k24read();
  check('pointing at the line scrubs to the day under the pointer; a click on a bar selects its day', !k24h.playing && k24h.i > 0 && k24h.i < k24h.n - 1 && k24h.num === k24h.want && k24b.i === 1 && k24b.num === k24b.want && k24b.dial === k24b.wantDial, JSON.stringify([k24h, k24b]));
  const k24d = await A.p.evaluate(() => window.__T2.dwDaysNow()[1].d); await A.p.click('.dw-open'); await sleep(900);
  const k24o = await A.p.evaluate(() => ({ from: window.__T.S.f.from, to: window.__T.S.f.to }));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-13', to: '2026-09-24' })); await sleep(800);
  check('Open day sets the dashboard to the selected day', k24o.from === k24d && k24o.to === k24d, JSON.stringify([k24d, k24o]));
  await A.p.selectOption('#optTheme', 'light'); await sleep(1000);
  const k24l = await A.p.evaluate(() => document.querySelectorAll('.dw').length);
  await A.p.emulateMedia({ reducedMotion: 'reduce' }); await A.p.selectOption('#optTheme', 'abyss'); await sleep(900); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(900);
  const k24m = await k24read(); await A.p.click('.dw-play'); await sleep(300); const k24m2 = await k24read();
  await A.p.emulateMedia({ reducedMotion: 'no-preference' }); await A.p.selectOption('#optTheme', 'light'); await sleep(900);
  check('only in Dune; with reduced motion no replay and no spring — the latest day, still, and Play steps a day', k24l === 0 && !k24m.playing && k24m.i === k24m.n - 1 && k24m.dial === k24m.wantDial && !k24m2.playing && k24m2.i === 0, JSON.stringify([k24l, k24m, k24m2]));
  check('no console errors with the day widgets', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  // hairline figures on the 360° page: failure tree, outcome hub, delta against the previous period
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="rca"]'); await sleep(1200);
  const k10_a = await A.p.evaluate(() => { const q = (s) => document.querySelector(s), tree = q('#hlTree svg'), hub = q('#hlHub svg'), br = q('#hlBridge') && Chart.getChart(q('#hlBridge')), dm = q('#hlDumb') && Chart.getChart(q('#hlDumb')), rows = [...document.querySelectorAll('#page table.hl-delta tbody tr:not(.tot)')];
    const now = rows.reduce((a, r) => a + (parseFloat(r.children[1].textContent) || 0), 0), before = rows.reduce((a, r) => a + (parseFloat(r.children[2].textContent) || 0), 0);
    return { tree: tree ? tree.querySelectorAll('path.sil').length : 0, hub: hub ? hub.querySelectorAll('path.sil').length : 0, bridge: br && br.$dl ? { n: br.data.datasets[0].data.length, steps: br.$dl.steps.length, walk: Math.abs(br.$dl.steps.reduce((a, c) => a + c, 0) - (br.$dl.ok - br.$dl.ok0) * 100) < 1e-6, ends: Math.abs((br.data.datasets[0].data[0][0] + br.data.datasets[0].data[0][1]) / 2 - br.$dl.ok0 * 100) < 1e-6, labels: typeof br.config.options.plugins.datalabels.display === 'function' && br.config.options.plugins.datalabels.display() === 'auto' } : null, dumb: dm ? { rows: dm.data.labels.length, sets: dm.data.datasets.length, axis: dm.options.indexAxis } : null, tiles: document.querySelectorAll('.dl-head .dl-t').length, vols: [...document.querySelectorAll('#hlTree .hl-v, #hlHub .hl-v')].map((t) => t.textContent), rows: rows.length, now: Math.round(now * 10) / 10, before: Math.round(before * 10) / 10, delta: [...document.querySelectorAll('#page table.hl-delta td .cf')].length, title: (q('#hlBridge') && q('#hlBridge').closest('section').querySelector('h3').textContent) || '' }; });
  check('360° figures: failure tree (ordered → product → category) and outcome hub with the KG volume next to every percentage; the delta against the previous period of the same length: four headline tiles, a fulfillment bridge whose steps add up exactly to the change in on time in full (level marks at both ends, labels on every step), a dumbbell before → now, and the figures table', k10_a.tree === 9 && k10_a.hub >= 4 && k10_a.bridge && k10_a.bridge.walk && k10_a.bridge.ends && k10_a.bridge.labels && k10_a.bridge.n === k10_a.bridge.steps + 2 && k10_a.bridge.steps >= 3 && k10_a.dumb && k10_a.dumb.rows >= 3 && k10_a.dumb.sets === 3 && k10_a.dumb.axis === 'y' && k10_a.tiles === 4 && k10_a.vols.length >= 12 && k10_a.vols.every((v) => /^(on time, in full · )?\d+(\.\d)?%( fulfilled)?( · [\d.]+[KM]? KG)?$|^on time, in full · [\d.]+[KM]? KG$/.test(v) && / KG$/.test(v)) && k10_a.rows === 10 && Math.abs(k10_a.now - 100) <= 0.3 && Math.abs(k10_a.before - 100) <= 0.3 && k10_a.delta === 10 && /Sep 1 – Sep 12/.test(k10_a.title), JSON.stringify(k10_a));
  await A.p.focus('#hlTree .hl'); await A.p.keyboard.press('ArrowRight'); await sleep(200); await A.p.keyboard.press('ArrowRight'); await sleep(700);
  const k10_k = await A.p.evaluate(() => ({ cap: document.querySelector('#hlTree .hl-cap').textContent, hi: [...document.querySelectorAll('#hlTree path.sil.hi')].length }));
  await A.p.keyboard.press('Enter'); await sleep(900); const k10_f = await A.p.evaluate(() => window.__T.S.f.p.join(','));
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [], c: [] })); await sleep(700);
  await A.p.focus('#hlHub .hl'); await A.p.keyboard.press('ArrowRight'); await sleep(400); const k10_h = await A.p.evaluate(() => document.querySelector('#hlHub .hl-cap').textContent);
  check('hairline figures answer the keyboard: arrows walk the tiles and the caption reads them; Enter on a tree tile filters to it', /^Orvex — [\d,]+ KG .*fulfilled; largest failure/.test(k10_k.cap) && k10_k.hi === 1 && k10_f === 'Orvex' && /KG, [\d.]+% of Daily FC \+ floor balance/.test(k10_h), JSON.stringify([k10_k, k10_f, k10_h]));
  await A.p.selectOption('#optTheme', 'abyss'); await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(500);
  const k10_am = {};
  for (const [pg, id] of [['overview', 'hlOvT'], ['size', 'hlSzT'], ['customers', 'hlCuH']]) { await A.p.click('#tabs [data-page="' + pg + '"]'); await sleep(900); k10_am[id] = await A.p.evaluate((i) => { const s = document.querySelector('#' + i + ' svg'); return s ? s.querySelectorAll('path.sil').length : 0; }, id); }
  await A.p.selectOption('#optTheme', 'light'); await sleep(500); await A.p.click('#tabs [data-page="overview"]'); await sleep(600); const k10_l = await A.p.evaluate(() => !document.querySelector('#hlOvT'));
  check('Dune major pages: Daily FC terrain on Overview, size × week terrain on Size, customer hub on Customers (Dune only)', k10_am.hlOvT > 10 && k10_am.hlSzT > 10 && k10_am.hlCuH >= 4 && k10_l, JSON.stringify([k10_am, k10_l]));
  check('no console errors in Fulfillment 360°', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  await A.p.evaluate(() => { localStorage.removeItem('of_xl'); window.__T.S.an.tab = 'tree'; window.__T.S.an.ask = []; }); // the Analyze section below expects the tree tab
  console.log('\n2w. v1.32 — the three questions as %: percent everywhere, the KPI dictionary and the reason-code card');
  const pc = await A.p.evaluate(() => { const T2 = window.__T2, pairs = []; let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let i = 0; i < 300; i++) { const a = Math.round(rnd() * 1000) / 1000, b = i % 50 === 0 ? 0 : Math.round(rnd() * 1000) / 1000; pairs.push([a, b, T2.relChg(a, b), T2.rateChg(a, b)]); }
    return { pairs, ex: [T2.relChg(0.85, 0.8), T2.relChg(0.8, 0.85), T2.rateChg(0.85, 0.8), T2.rateChgTip(0.85, 0.8), T2.pctSgn(-0.012), T2.rateChg(0.05, 0), T2.relChg(0.8, 0.8), T2.chgPill(0.85, 0.8, 'up')] }; });
  const pcBad = pc.pairs.filter((x) => x[2] !== tRel(x[0], x[1]) || x[3] !== tRate(x[0], x[1]));
  check('percent display: 80% → 85% reads “80.0% → 85.0% (+6.25%)” and 85% → 80% is −5.88%; the 5.0 percentage points only on hover; a contribution is a signed % (−1.2%); from 0 % there is no relative change; 300 pairs match an independent copy', pc.ex[0] === '+6.25%' && pc.ex[1] === '−5.88%' && pc.ex[2] === '80.0% → 85.0% (+6.25%)' && pc.ex[3] === '+5.0 percentage points (80.0% → 85.0%)' && pc.ex[4] === '−1.2%' && pc.ex[5] === '0.0% → 5.0%' && pc.ex[6] === '0.00%' && /class="ra-d ra-pos" title="\+5\.0 percentage points/.test(pc.ex[7]) && pcBad.length === 0, JSON.stringify(pc.ex.slice(0, 7)) + ' ' + JSON.stringify(pcBad.slice(0, 3)));
  const lo = await A.p.evaluate(async () => { const RE = /\d[\d.,]*\s*(pp|pts|points?|percentage points?)\b/i, hits = [], w = (ms) => new Promise((r) => setTimeout(r, ms)), go = async (t, ms) => { document.querySelector('#tabs [data-page="' + t + '"]').click(); await w(ms); };
    window.__T2.applyFilters({ p: [], c: [], ch: [], bp: [], s: [], dp: [], from: '2026-09-01', to: '2026-09-30' }); const tabs = [...document.querySelectorAll('#tabs [data-page]')].map((t) => t.getAttribute('data-page')), scan = (where) => { const m = (document.getElementById('page').innerText.match(RE) || [])[0]; if (m) hits.push(where + ': ' + m); Object.values((window.Chart && Chart.instances) || {}).forEach((c) => { (c.data.datasets || []).forEach((d) => { if (RE.test(String(d.label || '')) || /\((pp|pts|points)\)/i.test(String(d.label || ''))) hits.push(where + ' chart: ' + d.label); }); }); }; // canvas text: the legend names
    let n = 0; for (const pv of ['admin', 'mgmt']) { localStorage.setItem('of_pv', JSON.stringify(pv));
      for (const t of tabs) for (const v of (t === 'rca' ? ['lines', 'deck', 'score'] : [''])) { if (v) { localStorage.setItem('of_rc_view', JSON.stringify(v)); await go('overview', 300); } await go(t, t === 'rca' ? 2200 : 600); scan(pv + '/' + t + (v ? '/' + v : '')); n++;
        if (v === 'deck') for (const b of [...document.querySelectorAll('[data-dkgo]')].map((x) => x.getAttribute('data-dkgo'))) { const x = document.querySelector('[data-dkgo="' + b + '"]'); if (x) { x.click(); await w(450); scan(pv + '/deck#' + b); n++; } } } }
    localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_pv'); return { tabs: tabs.length, n, hits }; });
  check('no number on any page reads pts / pp / points: every page in both angles, the 360° analysis, deck (every slide) and scorecard views, and every chart’s series names — the % of the Daily FC everywhere', lo.tabs >= 18 && lo.n >= 60 && lo.hits.length === 0, JSON.stringify(lo).slice(0, 400));
  // the reason-code card, checked from the screen: opened with Enter on the shortfall code with the fewest order lines (so all its lines are listed) and with a click on the largest oversupply code
  const rccProbe = async (pv) => { await A.p.evaluate((v) => { localStorage.setItem('of_pv', JSON.stringify(v)); window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); }, pv); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(2200);
    return A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), X = T2.fdShown(D), RS = T2.fdRcShown(D, X), w = (ms) => new Promise((r) => setTimeout(r, ms)), kgOf = (t) => parseFloat(String(t).replace(/,/g, '')) || 0;
      const trs = [...document.querySelectorAll('.fd table.fd-tbl tr[data-fdrc]')], idx = (tr) => +tr.getAttribute('data-fdrc');
      const sh = trs.filter((tr) => D.rc[idx(tr)].side === 'short' && D.rc[idx(tr)].k !== 'ushort' && D.rc[idx(tr)].n > 0).sort((a, b) => D.rc[idx(a)].n - D.rc[idx(b)].n)[0], ov = trs.filter((tr) => D.rc[idx(tr)].side === 'over')[0];
      const read = (tr) => { const m = document.querySelector('#modalRoot .modal'); if (!m) return { open: false }; const i = idx(tr), tile = (l) => { const sp = [...m.querySelectorAll('.rcc-k span')].find((x) => x.querySelector('i').textContent === l); return sp ? sp.querySelector('b').textContent : null; };
        const grp = Object.fromEntries([...m.querySelectorAll('.rcc-g > div')].map((g) => [g.querySelector('h5').textContent, [...g.querySelectorAll('li b')].map((b) => kgOf(b.textContent))]));
        const lines = [...m.querySelectorAll('.rcc-lines tbody tr')].map((r) => kgOf(r.cells[r.cells.length - 2].textContent));
        return { open: true, title: m.querySelector('h3').textContent, rowName: tr.cells[0].textContent, rowTitle: tr.title, rowPct: tr.cells[2].textContent, rowKg: tr.cells[3].textContent, rowN: tr.cells[4].textContent, pct: tile('% of the Daily FC'), kg: tile('KG'), n: tile('Order lines'), share: tile('Share of the delta'), wantShare: Math.round(RS.kg[i] / X.tKg * 100) + '%', conf: tile('Confirmed / inferred'),
          act: !!m.querySelector('.rcc-act'), grp, nLinesShown: lines.length, sumLinesShown: Math.round(lines.reduce((a, v) => a + v, 0)), small: Object.entries(grp).filter(([, v]) => v.length < 5).map(([k, v]) => [k, Math.round(v.reduce((a, x) => a + x, 0))]), side: D.rc[i].side }; };
      const out = {}; if (sh) { sh.focus(); sh.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await w(500); out.sh = read(sh); const c = document.querySelector('#modalRoot [data-close]'); if (c) c.click(); await w(200); }
      if (ov) { ov.click(); await w(500); out.ov = read(ov); const c = document.querySelector('#modalRoot [data-close]'); if (c) c.click(); await w(200); } return out; }); };
  const rcA = await rccProbe('admin'), rcS = rcA.sh || {}, rcO = rcA.ov || {}, kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0;
  await A.p.evaluate(() => { const tr = document.querySelector('.fd table.fd-tbl tr[data-fdrc]'); if (tr) tr.click(); }); await sleep(400); await A.p.keyboard.press('Escape'); await sleep(300); const rcAClosed = await A.p.evaluate(() => !document.querySelector('#modalRoot .modal'));
  check('reason-code card (shortfall, opened with Enter): the same % of the Daily FC, KG and orders as its row, its share of the delta, confirmed vs inferred; every order line listed and their KG (summed on screen) = the code’s KG; a breakdown with fewer than 5 values adds up to it; Esc closes the card', rcS.open && rcS.title === 'Reason code — ' + rcS.rowName && rcS.pct === rcS.rowPct && rcS.kg === rcS.rowKg && rcS.n === rcS.rowN && rcS.share === rcS.wantShare && /^\d+% \/ \d+%$/.test(rcS.conf) && rcS.nLinesShown === +rcS.rowN && Math.abs(rcS.sumLinesShown - kgN(rcS.kg)) <= 1 && rcS.small.length > 0 && rcS.small.every((g) => Math.abs(g[1] - kgN(rcS.kg)) <= 2) && ['Customers', 'Products', 'HO/WR Sizes', 'SKUs', 'Channels', 'Depots'].every((g) => rcS.grp[g]) && rcAClosed, JSON.stringify(rcS).slice(0, 700));
  check('reason-code card (oversupply): no order behind it — no order lines, where its KG sits at the grain (products, HO/WR Sizes) adding up to its KG', rcO.open && rcO.side === 'over' && rcO.n === '—' && rcO.nLinesShown === 0 && rcO.pct === rcO.rowPct && rcO.kg === rcO.rowKg && !!rcO.grp.Products && rcO.small.every((g) => Math.abs(g[1] - kgN(rcO.kg)) <= 2), JSON.stringify(rcO).slice(0, 500));
  const rcM = await rccProbe('mgmt'), rcMS = rcM.sh || {}; await A.p.evaluate(() => { localStorage.removeItem('of_pv'); });
  check('the corrective action shows in the Admin angle only — management reads the same facts, and neither the card nor the row’s tooltip carries the action', rcS.act && /corrective action/.test(rcS.rowTitle) && rcMS.open && !rcMS.act && !/corrective action/i.test(rcMS.rowTitle) && rcMS.pct === rcS.pct && rcMS.kg === rcS.kg, JSON.stringify([rcS.act, rcS.rowTitle, rcMS.act, rcMS.rowTitle]));
  await A.p.click('#tabs [data-page="formulas"]'); await sleep(1200);
  const kd = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), t = document.querySelector('#kpiDict table'); if (!t) return null; const rows = [...t.tBodies[0].rows], m = T.agg(sl.rows), D = T2.fdCalc(sl), X = T2.fdShown(D), get = (k) => rows.find((r) => r.getAttribute('data-kd') === k);
    return { n: rows.length, keys: rows.map((r) => r.getAttribute('data-kd')).join(','), fulF: get('fulfil').cells[2].textContent, fText: T2.fText('fulfil'), fulV: get('fulfil').cells[8].textContent, want: (m.fulfil * 100).toFixed(1) + '%', dV: get('delta').cells[8].textContent, dWant: (D.delta * 100).toFixed(1) + '%', shV: get('short').cells[8].textContent, shWant: X.sh.toFixed(1) + '%', ovV: get('over').cells[8].textContent, ovWant: X.ov.toFixed(1) + '%', sheet: T2.kdSheet(sl).length }; });
  check('KPI dictionary on the Formulas page: the 14 measures with the question each answers, the formula in use, numerator, denominator, unit, level and where it appears; Fulfillment, Delta, Shortfall and Oversupply show the same values as the pages', !!kd && kd.n === 14 && kd.keys === 'fulfil,delta,short,over,share,rc,attain,fcacc,cov,udp,bias,otif,otifgap,chg' && kd.fulF === kd.fText && kd.fulV === kd.want && kd.dV === kd.dWant && kd.shV === kd.shWant && kd.ovV === kd.ovWant && kd.sheet === 15, JSON.stringify(kd));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(400);

  console.log('\n2x. v1.33 — the Command Center (L1–L5) and the match audit trail');
  const x33u = await A.p.evaluate(() => { const T2 = window.__T2, F = (o) => Object.assign({ d: '2026-09-07', bp: 'C1', p: 'Orvex', c: 'Frozen', s: '40/50', sku: 'S1', ch: 'Retail', dp: 'X', k: 'f', v: 0, f: 0, a: 0, desc: '' }, o);
    const fc = [F({ f: 10, v: 10 }), F({ f: 10, v: 10 })], dsA = [F({ k: 'a', s: '30/40', sku: 'S2', a: 8, v: 8 }), F({ k: 'a', s: '50/60', sku: 'S3', a: 8, v: 8 }), F({ k: 'a', s: '60/70', sku: 'S4', a: 8, v: 8 })], dsB = [F({ k: 'a', s: '30/40', sku: 'S2', a: 10, v: 10 }), F({ k: 'a', s: '50/60', sku: 'S3', a: 10, v: 10 })];
    const RA = T2.rcRun(fc, dsA, { win: 3 }), RB = T2.rcRun(fc, dsB, { win: 3 }), fa = RA.lines[0], fb = RB.lines[0];
    return { n: RA.lines.length, rows: fa.rows.length, alA: fa.al.map((a, i) => [a.cause, a.kg, a.alt, fa.srcs[i] ? fa.srcs[i].s : null, T2.auConf(a)]), alB: fb.al.map((a) => [a.cause, a.kg, a.alt, T2.auConf(a)]), dup: T2.auDups(fa.rows), over: RA.over, json: JSON.stringify(fa.al) + JSON.stringify(fa), lineConf: [T2.auLineConf(fa), T2.auLineConf(fb)] }; });
  check('match audit on hand-made rows: two identical Daily FC rows make one 20 KG line with one duplicate; three other sizes (24 KG) for it make an ambiguous size step (2 other kinds, confidence Low), two that fit exactly (20 KG) do not (Medium); the source rows and dispatch lines stay out of JSON', x33u.n === 1 && x33u.rows === 2 && x33u.dup.n === 1 && x33u.dup.kg === 10 && JSON.stringify(x33u.alA) === JSON.stringify([['size', 8, 2, '30/40', 'Low'], ['size', 8, 2, '50/60', 'Low'], ['size', 4, 2, '60/70', 'Low']]) && Math.abs(x33u.over - 4) < 1e-9 && JSON.stringify(x33u.alB) === JSON.stringify([['size', 10, 0, 'Medium'], ['size', 10, 0, 'Medium']]) && !/"rows"|"srcs?"/.test(x33u.json) && x33u.lineConf.join() === 'Low,Medium', JSON.stringify(x33u));
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"cc"'); localStorage.setItem('of_pv', '"admin"'); window.__T2.applyFilters({ p: [], c: [], ch: [], bp: [], s: [], dp: [], from: '2026-09-01', to: '2026-09-30' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(2600);
  const x33c = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), X = T2.fdShown(D), m = T.agg(sl.rows), A = T2.auSlice(sl), R = T2.rcSlice(sl), q = (s) => [...document.querySelectorAll(s)], tv = (row, l) => { const t = q('.cmd-row')[row] ? [...q('.cmd-row')[row].querySelectorAll('.cmd-t')].find((x) => x.querySelector('.cmd-l').textContent === l) : null; return t ? t.querySelector('.cmd-v').textContent : null; };
    const sh = T2.fdSideShare(X), lookAmb = q('.au-look li').some((l) => l.textContent.indexOf(A.ambN + ' ambiguous matching step') === 0), ambList = q('[data-au-amb]').length === Math.min(50, A.ambLines.length);
    return { sw: q('[data-anseg="rcview"]').map((b) => b.getAttribute('data-v') + (b.classList.contains('on') ? '*' : '')).join(','), heads: q('.grid.cmd > section h3').map((h) => h.textContent.split(' — ')[0]).join('|'),
      L1: [tv(0, 'Fulfillment %') === (D.fulfil * 100).toFixed(1) + '%', tv(0, 'Fulfillment Delta %') === (D.delta * 100).toFixed(1) + '%', tv(0, 'Attainment %') === (m.attain * 100).toFixed(1) + '%', tv(0, 'Forecast Accuracy %') === (m.fcacc * 100).toFixed(1) + '%'],
      L2: [tv(1, 'Shortfall %') === X.sh.toFixed(1) + '%', tv(1, 'Oversupply %') === X.ov.toFixed(1) + '%', tv(1, 'Reconciliation')], subSh: q('.cmd-t.cmd-sh .cmd-s')[0].textContent, shWant: sh[0] + '% of the delta', roots: q('.cmd-t3:not(.cmd-rc) tbody tr').length, codes: q('.cmd-rc tbody tr').length, nrc: D.rc.length,
      checks: A.checks.map((c) => c.ok), shownChecks: q('.au-checks li').length, ambN: A.ambN, lookAmb, ambList, l5: q('.cmd-t5 tbody tr').length, l5Head: q('.cmd-t5 thead th')[4].textContent }; });
  check('Command Center: the 360° page’s first view (Analysis stays the default) with five levels; L1 Fulfillment, Delta, Attainment and Forecast Accuracy equal the KPI engine; L2 Shortfall and Oversupply as % of the Daily FC with their share of the delta and the reconciliation status (5 checks, all ✓ on this data); L3 the 5 root causes and every reason code; L5 up to 8 actions', x33c.sw.split(',').slice(0, 5).join(',') === 'cc*,lines,deck,score,dd' /* v4.3.0 adds Size × Channel after Dispatch Data */ && x33c.heads === 'L1|L2|L3|L4|L5|Repeated shortfall|This period against the previous one|Before and after the actions|Match audit trail' /* v1.34 adds three parts below L5 */ && x33c.L1.every(Boolean) && x33c.L2[0] && x33c.L2[1] && x33c.L2[2] === '✓ Reconciled' && x33c.subSh.indexOf(x33c.shWant) === 0 && x33c.roots === 5 && x33c.codes === x33c.nrc && x33c.checks.length === 5 && x33c.checks.every(Boolean) && x33c.shownChecks === 5 && x33c.ambN > 0 && x33c.lookAmb && x33c.ambList && x33c.l5 === Math.min(8, x33c.nrc) && x33c.l5Head === 'Corrective action', JSON.stringify(x33c));
  await A.p.click('.cmd-rc tbody tr:first-child td:first-child'); await sleep(2200);
  const x33s = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), on = document.querySelector('.cmd-rc tr.on'), kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0, x = D.rc.slice().sort((a, b) => b.kg - a.kg)[0];
    return { sel: !!on, bar: document.querySelector('.cmd-selbar b').textContent, l4: kgN(document.querySelector('.cmd-t4 tr.tot').cells[1].textContent), rowKg: on ? kgN(on.cells[3].textContent) : null, raw: Math.round(D.rc[0].kg), l5: [...document.querySelectorAll('.cmd-t5 tbody tr')].map((r) => r.cells[0].textContent), name: on ? on.cells[0].textContent : '' }; });
  await A.p.click('[data-anseg="ccdim"][data-v="dp"]'); await sleep(1800);
  const x33s2 = await A.p.evaluate(() => ({ head: document.querySelector('.cmd-t4 thead th').textContent, l4: parseFloat(document.querySelector('.cmd-t4 tr.tot').cells[1].textContent.replace(/,/g, '')), first: document.querySelector('.cmd-t4 tbody tr[data-f]') ? document.querySelector('.cmd-t4 tbody tr[data-f]').getAttribute('data-f') : '' }));
  check('a reason code selected in L3 is followed by L4 and L5: L4 adds up to its KG (by customer, and again by depot), L5 is that code; a row of L4 carries its slicer', x33s.sel && x33s.bar.indexOf(x33s.name) === 0 && Math.abs(x33s.l4 - x33s.rowKg) <= 1 && x33s.l5.length === 1 && x33s.l5[0].indexOf(x33s.name) === 0 && x33s2.head === 'Depot' && Math.abs(x33s2.l4 - x33s.l4) <= 1 && /^dp\|/.test(x33s2.first), JSON.stringify([x33s, x33s2]));
  await A.p.click('.cmd-t5 tbody tr'); await sleep(700); await A.p.click('#modalRoot .rcc-lines tbody tr'); await sleep(600);
  const x33t = await A.p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); if (!m) return null; const kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0, rows = [...m.querySelectorAll('.au-steps tbody tr:not(.tot)')], tot = m.querySelector('.au-steps tr.tot'), names = ['On time, in full', 'SKU / pack change', 'Quality change', 'Size variation', 'Category change', 'Dispatch delay', 'Short quantity', 'Nothing dispatched'];
    return { steps: rows.length, sum: Math.round(rows.reduce((a, r) => a + kgN(r.cells[4].textContent), 0)), tot: kgN(tot.cells[2].textContent), ok: /✓/.test(tot.cells[3].textContent), named: rows.every((r) => names.includes(r.cells[1].textContent)), conf: rows.every((r) => /^(High|Medium|Low)$/.test(r.cells[5].textContent)), src: m.querySelectorAll('.au-src tbody tr').length, rc: m.querySelector('.au-rc').textContent }; });
  await A.p.click('#modalRoot [data-rcc-back]'); await sleep(300); const x33back = await A.p.evaluate(() => !!document.querySelector('#modalRoot .rcc-k')); await A.p.keyboard.press('Escape'); await sleep(300);
  check('drill to the transaction: an L5 action opens its reason-code card, an order line opens its match trace — each step named by its rule with the dispatch line used and a confidence label, the steps add up to the line’s Daily FC, its source rows and its reason code (inferred or confirmed); Back returns to the card', !!x33t && x33t.steps >= 1 && Math.abs(x33t.sum - x33t.tot) <= 1 && x33t.ok && x33t.named && x33t.conf && x33t.src >= 1 && /Reason code: .+ — (suggested|set by hand)/.test(x33t.rc) && x33back, JSON.stringify(x33t));
  await A.p.evaluate(() => { const d = document.querySelector('.au-det summary'); if (d) d.click(); }); await sleep(200); await A.p.evaluate(() => { const b = document.querySelector('[data-au-amb]'); if (b) b.click(); }); await sleep(600);
  const x33a = await A.p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); if (!m) return null; const BASE = { 'On time, in full': 'High', 'SKU / pack change': 'High', 'Quality change': 'Medium', 'Size variation': 'Medium', 'Category change': 'Medium', 'Dispatch delay': 'Medium', 'Short quantity': 'Medium', 'Nothing dispatched': 'High' }, DOWN = { High: 'Medium', Medium: 'Low' };
    const amb = [...m.querySelectorAll('.au-steps tbody tr:not(.tot)')].filter((r) => /Ambiguous: \d+ other kind/.test(r.cells[2].textContent)); return { title: m.querySelector('h3').textContent, amb: amb.length, low: amb.length > 0 && amb.every((r) => r.cells[5].textContent === DOWN[BASE[r.cells[1].textContent]]) }; }); await A.p.keyboard.press('Escape'); await sleep(300);
  check('Match audit trail: the ambiguous order lines are listed and each opens its trace, which names the ambiguous step and rates it one level below its rule', !!x33a && /^Match trace — /.test(x33a.title) && x33a.amb > 0 && x33a.low, JSON.stringify(x33a));
  // a root cause selected with the keyboard: L4 adds up to that root's KG, L5 lists the codes with KG in it and their KG in it adds up to the root (when 8 or fewer)
  await A.p.evaluate(() => { const r = document.querySelector('[data-ccsel="root|backlog"]'); if (r) { r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } }); await sleep(2200);
  const x33r = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, X = T2.fdShown(T2.fdCalc(T.slice())), kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0, l5 = [...document.querySelectorAll('.cmd-t5 tbody tr[data-cc5]')];
    return { on: !!document.querySelector('.cmd-t3 tr.on[data-ccsel="root|backlog"]'), focus: document.activeElement && document.activeElement.getAttribute('data-ccsel'), l4: kgN(document.querySelector('.cmd-t4 tr.tot').cells[1].textContent), root: Math.round(X.cell.backlog.kg), n5: l5.length, s5: Math.round(l5.reduce((a, r) => a + kgN(r.cells[3].textContent), 0)), roots5: l5.every((r) => r.cells[2].textContent === 'Backlog / Not dispatched') }; });
  check('a root cause chosen with the keyboard (focus kept): L4 adds up to its KG, and L5 lists each code’s KG in that root — together the root’s KG when 8 codes or fewer', x33r.on && x33r.focus === 'root|backlog' && Math.abs(x33r.l4 - x33r.root) <= 1 && x33r.n5 > 0 && x33r.roots5 && (x33r.n5 === 8 ? x33r.s5 <= x33r.root + 1 : Math.abs(x33r.s5 - x33r.root) <= x33r.n5), JSON.stringify(x33r));
  await A.p.click('[data-anseg="ccdim"][data-v="bp"]'); await sleep(1600);
  await A.p.evaluate(() => { const D = window.__T2.fdCalc(window.__T.slice()), x = D.rc.find((r) => r.side === 'over'); if (x) { const r = document.querySelector('[data-ccsel="rc|over||' + x.k + '"]'); if (r) r.click(); } }); await sleep(2200);
  const x33o = await A.p.evaluate(() => { const on = document.querySelector('.cmd-rc tr.on'), kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0; return { on: !!on && /Oversupply/.test(on.cells[1].textContent), l4: kgN(document.querySelector('.cmd-t4 tr.tot').cells[1].textContent), kg: on ? kgN(on.cells[3].textContent) : -1, first: (document.querySelector('.cmd-t4 tbody td') || {}).textContent }; });
  check('an oversupply code selected: L4 adds up to its KG and says there is no order behind it (customers)', x33o.on && Math.abs(x33o.l4 - x33o.kg) <= 1 && /no order — oversupply/.test(x33o.first), JSON.stringify(x33o));
  // the reconciliation catches a delta that is not Shortfall + Oversupply: a customised Fulfillment formula turns that check ✗
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; window.__f0 = T.S.settings.formulas; T.S.settings.formulas = Object.assign({}, window.__f0 || {}, { fulfil: 'max(0, 1 - DEV_AF / DFC) * 0.99' }); T2.compileFormulas(); T2.renderPage(true); }); await sleep(2400);
  const x33n = await A.p.evaluate(() => ({ tile: [...document.querySelectorAll('#ccL2 .cmd-t')].map((t) => t.querySelector('.cmd-v').textContent)[2], bad: [...document.querySelectorAll('.au-checks li.au-no')].map((l) => l.textContent.slice(0, 60)) }));
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; if (window.__f0 === undefined) delete T.S.settings.formulas; else T.S.settings.formulas = window.__f0; T2.compileFormulas(); T2.renderPage(true); }); await sleep(2000);
  check('reconciliation is not a formality: with a customised Fulfillment formula the “Shortfall + Oversupply = Fulfillment delta” check shows ✗ and L2 reads “✗ 1 of 5 checks”', x33n.tile === '✗ 1 of 5 checks' && x33n.bad.length === 1 && /Shortfall \+ Oversupply = Fulfillment delta/.test(x33n.bad[0]), JSON.stringify(x33n));
  await A.p.setViewportSize({ width: 412, height: 900 }); await sleep(900); const x33p = await A.p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(600);
  check('the Command Center fits a phone (412 px): no sideways scroll', x33p <= 0, String(x33p));
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"mgmt"'); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(2400);
  const x33m = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, D = T2.fdCalc(T.slice()), t = document.querySelector('.cmd-t5'), heads = [...t.tHead.rows[0].cells].map((c) => c.textContent); return { head: heads[4], heads: heads.join('|'), title: t.closest('section').querySelector('h3').textContent, leak: D.rc.map((x) => T2.rccAct(x)).filter((a) => a && a.length > 12 && t.textContent.indexOf(a) >= 0) }; });
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_pv'); localStorage.removeItem('of_cc_dim'); window.__T2.applyFilters({ from: '', to: '' }); }); await sleep(400);
  check('L5 in the management angle reads what each code means — no corrective action of any code, no owner, no status', x33m.head === 'What it means' && x33m.heads === 'Problem|Evidence|Root cause|KG impact|What it means' && /What each reason code means/.test(x33m.title) && x33m.leak.length === 0, JSON.stringify(x33m));

  console.log('\n2y. v1.34 — repeated shortfall, this period against the previous one, did the actions work, the audit report');
  const x34k = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, L = T2.rcSlice({ from: '2026-09-01', to: '2026-09-30' }).lines, by = {}; L.forEach((f) => { const k = f.bp + '|' + f.sku; (by[k] = by[k] || []).push(f); });
    const k = Object.keys(by).find((x) => by[x].length >= 6 && !/\|\(none\)$/.test(x) && new Set(by[x].map((y) => y.d)).size >= 4), fs = by[k].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0), f = fs[2], key = [f.d, f.bp, f.p, f.c, f.s, f.q || '', f.sku].join('|');
    T.S.standup.notes[key] = { action: 'Book a second truck for the morning loads', owner: 'Dispatch lead', status: 'done', rc: '' };
    const ok = (g) => g.reduce((a, x) => a + x.al.filter((y) => y.cause === 'exact' || y.cause === 'pack').reduce((b, y) => b + y.kg, 0), 0), fk = (g) => g.reduce((a, x) => a + x.f, 0), bf = fs.filter((x) => x.d < f.d), af = fs.filter((x) => x.d > f.d);
    const before = bf.length ? ok(bf) / fk(bf) : null, after = af.length ? ok(af) / fk(af) : null; return { key, bp: f.bp, sku: f.sku, d: f.d, before, after, nb: bf.length, na: af.length, verdict: af.length < 2 || before == null ? 'Not enough data yet' : after > before + 0.0005 ? 'Improved' : after < before - 0.0005 ? 'Worse' : 'No change' }; });
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"cc"'); localStorage.setItem('of_pv', '"admin"'); window.__T2.applyFilters({ p: [], c: [], ch: [], bp: [], s: [], dp: [], from: '2026-09-16', to: '2026-09-30' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(2800);
  const x34 = await A.p.evaluate((K) => { const T = window.__T, T2 = window.__T2, sl = T.slice(), R = T2.rcSlice(sl), D = T2.fdCalc(sl), kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0, q = (s) => [...document.querySelectorAll(s)];
    const rep = q('.pt-rep tbody tr[data-pt-rep]').map((r) => ({ days: +r.cells[3].textContent, kg: kgN(r.cells[4].textContent) })), Z = T2.ptRepeat(D), byPair = {};
    D.atoms.forEach((a) => { if (a.side !== 'short' || a.why === 'ushort' || !a.ok) return; const v = a.ok.split('|'), k = v[1] + '|' + v[6] + (v[6] === '(none)' ? '|' + v[2] : ''), g = byPair[k] || (byPair[k] = { d: {}, kg: 0 }); g.d[v[0]] = 1; g.kg += a.kg; }); /* from the raw atoms and their order keys — not from the reason codes */
    const pairs = Object.values(byPair).filter((g) => Object.keys(g.d).length >= 2), indep = pairs.map((g) => Math.round(g.kg)).sort((a, b) => b - a), repTot = pairs.reduce((a, g) => a + g.kg, 0);
    const ps = { from: '2026-09-01', to: '2026-09-15' }; ps.rows = T.S.rows.filter((r) => r.d >= ps.from && r.d <= ps.to); const PD = T2.fdCalc(ps), per = q('.pt-per tbody tr').map((r) => [...r.cells].map((c) => c.textContent));
    const act = q('.pt-act tbody tr').map((r) => [...r.cells].map((c) => c.textContent)).find((c) => c[0].indexOf(K.bp) >= 0 && c[1] === K.sku);
    const PX = T2.fdShown(PD), RS = T2.fdRcShown(D, T2.fdShown(D)), PRS = T2.fdRcShown(PD, PX), top = D.rc.map((x, i) => ({ x, i })).sort((a, b) => b.x.kg - a.x.kg)[0], key = (x) => x.side + '|' + (x.fam || '') + '|' + x.k, pi = PD.rc.findIndex((x) => key(x) === key(top.x)), rcRow = per.find((r) => r[0].indexOf('Reason code: ') === 0);
    return { sections: q('.grid.cmd > section h3').map((h) => h.textContent.split(/ — |\?/)[0]).join('|'), rep, nRep: Z.length, indepN: indep.length, indep: indep.slice(0, 15), shown: rep.map((r) => Math.round(r.kg)), repDays: rep.every((r) => r.days >= 2), per0: per[0], perWant: [(PD.fulfil * 100).toFixed(1) + '%', (D.fulfil * 100).toFixed(1) + '%'], perNow: D.fulfil, perWas: PD.fulfil, act, rcRow, rcNow: RS.pt[top.i], rcWas: pi >= 0 ? PRS.pt[pi] : 0, repTot: Math.round(repTot), shNet: Math.round(D.short - (D.unex || 0)), heads: q('.pt-act thead th').map((t) => t.textContent).join('|'), xlBtn: !!document.querySelector('#ptXl') }; }, x34k);
  check('repeated shortfall: every customer × SKU short on two days or more in the dates, largest first — the KG of each matches an independent grouping of the delta’s raw atoms by order key, and together they stay within the explained shortfall', x34.sections.indexOf('Repeated shortfall|This period against the previous one|Before and after the actions') > 0 && x34.nRep === x34.indepN && x34.repDays && JSON.stringify(x34.shown.map((v) => Math.round(v))) === JSON.stringify(x34.indep.slice(0, x34.shown.length)) && x34.repTot <= x34.shNet + 1, JSON.stringify({ s: x34.sections, n: [x34.nRep, x34.indepN], shown: x34.shown.slice(0, 5), indep: x34.indep.slice(0, 5), tot: [x34.repTot, x34.shNet] }));
  check('this period against the previous one (Sep 16–30 vs Sep 1–15): Fulfillment of each period from the KPI engine, and the change is the relative change of the two rates', x34.per0[0] === 'Fulfillment' && x34.per0[1] === x34.perWant[0] && x34.per0[2] === x34.perWant[1] && x34.per0[3] === tRel(x34.perNow, x34.perWas) && !!x34.rcRow && x34.rcRow[1] === x34.rcWas.toFixed(1) + '%' && x34.rcRow[2] === x34.rcNow.toFixed(1) + '%' && x34.rcRow[3] === tRel(x34.rcNow / 100, x34.rcWas / 100), JSON.stringify([x34.per0, x34.perWant, x34.rcRow, x34.rcNow, x34.rcWas]));
  check('before and after the actions: an action noted on an order splits that customer × SKU’s order lines into before and after its day (the day itself on neither side) — on time in full of each side, the relative change and the reading that matches the pill, with the action, owner and status in the Admin angle', !!x34.act && x34.act[2] === x34k.d.replace(/^\d{4}-(\d\d)-(\d\d)$/, (m, mo, d) => ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+mo] + ' ' + (+d)) && x34.act[3] === (x34k.before * 100).toFixed(1) + '%' && x34.act[4] === (x34k.after * 100).toFixed(1) + '%' && x34.act[5] === tRel(x34k.after, x34k.before) && x34.act[6] === x34k.nb + ' · ' + x34k.na && x34.act[7] === x34k.verdict && x34k.na >= 2 && x34.act[8] === 'Book a second truck for the morning loads' && x34.act[9] === 'Dispatch lead' && x34.heads.indexOf('Action|Owner|Status') > 0, JSON.stringify([x34.act, x34k]));
  const x34v = await A.p.evaluate(() => { const T2 = window.__T2, O = (o) => Object.assign({ _sug: false, c: 'Fresh', p: 'Orvex', _fam: 'fs' }, o);
    return [T2.auRcCheck(O({ _rc: 'sizechg', p: 'Lumora', _fam: 'fo', grp: 'late' })), T2.auRcCheck(O({ _rc: 'qualchg', grp: 'size' })), T2.auRcCheck(O({ _rc: 'transport', grp: 'none' })), T2.auRcCheck(O({ _rc: 'cabc123', grp: 'none' })), T2.auRcCheck(O({ _rc: 'sizechg', p: 'Lumora', _fam: 'fo', grp: 'late', _sug: true }))]; });
  check('reason-code validation on hand-made orders: a code naming a change the matching did not find is flagged, a code outside its family is flagged; confirming the suggestion by hand, a custom code and a suggested code are not', /^Size change was set by hand, but the matching found dispatch delay$/.test(x34v[0]) && x34v[1] === '' && /^Transport is not a Fresh orvex code$/.test(x34v[2]) && x34v[3] === '' && x34v[4] === '', JSON.stringify(x34v));
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#ptXl')]); const x34w = XLSX.read(fs.readFileSync(await dl.path())), x34s = (n) => XLSX.utils.sheet_to_json(x34w.Sheets[n] || {}, { header: 1 });
  const x34d = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl); return { rc: D.rc.length, rep: T2.ptRepeat(D).length, amb: T2.auSlice(sl).ambLines.reduce((a, f) => a + f.al.filter((x) => x.alt > 0).length, 0) }; });
  check('Audit report (Excel): ten sheets — checks (5, all ✓), confidence, reason codes, codes to check, ambiguous steps, identical rows, data quality, repeated shortfall, period comparison, actions before-after — each with the page’s rows; percentages are real percentages', x34w.SheetNames.join('|') === 'Checks|Confidence|Reason codes|Codes to check|Ambiguous steps|Identical rows|Data quality|Repeated shortfall|Period comparison|Actions before-after' && /^Fulfillment_audit_2026-09-16_to_2026-09-30\.xlsx$/.test(dl.suggestedFilename()) && x34s('Checks').slice(1).length === 5 && x34s('Checks').slice(1).every((r) => r[1] === '✓') && x34s('Reason codes').length - 1 === x34d.rc && x34s('Repeated shortfall').length - 1 === x34d.rep && x34s('Ambiguous steps').length - 1 === x34d.amb && typeof x34s('Period comparison')[1][2] === 'number' && x34s('Period comparison')[1][2] < 1 && x34s('Actions before-after')[0].indexOf('Owner') > 0, JSON.stringify([x34w.SheetNames, x34d, x34s('Checks').length]));
  await A.p.click('.pt-rep tbody tr'); await sleep(600); const x34l = await A.p.evaluate(() => { const kgN = (t) => parseFloat(String(t).replace(/,/g, '')) || 0, rows = [...document.querySelectorAll('#modalRoot .pt-lines tbody tr')]; return { n: rows.length, days: new Set(rows.map((r) => r.cells[0].textContent)).size, kg: Math.round(rows.reduce((a, r) => a + kgN(r.cells[4].textContent), 0)) }; });
  await A.p.click('#modalRoot .pt-lines tbody tr'); await sleep(500); const x34t = await A.p.evaluate(() => !!document.querySelector('#modalRoot .au-steps')); await A.p.keyboard.press('Escape'); await sleep(300);
  check('a repeated pair lists its order lines (two days or more, adding up to its KG) and each opens its match trace', x34l.n >= 2 && x34l.days >= 2 && Math.abs(x34l.kg - Math.round(x34.rep[0].kg)) <= x34l.n && x34t, JSON.stringify([x34l, x34.rep[0], x34t]));
  await A.p.evaluate(() => { const r = document.querySelector('.pt-rep tbody tr[data-pt-rep]'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(600);
  await A.p.evaluate(() => { const r = document.querySelector('#modalRoot .pt-lines tbody tr[data-pt-l]'); r.focus(); r.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await sleep(500);
  const x34kb = await A.p.evaluate(() => ({ trace: !!document.querySelector('#modalRoot .au-steps'), focusBack: !!(document.activeElement && document.activeElement.hasAttribute('data-pt-back')) }));
  await A.p.evaluate(() => document.querySelector('#modalRoot [data-pt-back]').click()); await sleep(300); const x34kb2 = await A.p.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-pt-l')); await A.p.keyboard.press('Escape'); await sleep(300);
  check('keyboard: Enter on a repeated pair opens its list, Enter on a line opens its trace with the focus on Back, and Back returns the focus to that line', x34kb.trace && x34kb.focusBack && x34kb2 === '0', JSON.stringify([x34kb, x34kb2]));
  const x34x = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = { p: S.protected, u: S.user, r: S.role, e: S.settings.viewerExport }; S.protected = true; S.user = S.user || { u: 'viewer-test' }; S.role = 'viewer'; S.settings.viewerExport = false;
    let out; try { T2.renderPage(true); out = { btn: !!document.querySelector('#ptXl'), call: T2.ptXlsx(T.slice()), can: T2.can('export') }; } finally { S.protected = keep.p; S.user = keep.u; S.role = keep.r; if (keep.e === undefined) delete S.settings.viewerExport; else S.settings.viewerExport = keep.e; T2.renderPage(true); }
    out.back = !!document.querySelector('#ptXl'); return out; }); await sleep(1500);
  check('a Viewer whose export is switched off gets no Audit report button, and the export itself refuses — as every other export', x34x.can === false && x34x.btn === false && x34x.call === false && x34x.back === true, JSON.stringify(x34x));
  await A.p.evaluate(() => localStorage.setItem('of_pv', '"mgmt"')); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(2600);
  const x34m = await A.p.evaluate(() => ({ heads: [...document.querySelectorAll('.pt-act thead th')].map((t) => t.textContent).join('|'), txt: (document.querySelector('.pt-act') || {}).textContent || '' }));
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#ptXl')]); const x34mw = XLSX.read(fs.readFileSync(await dl.path())), x34mh = XLSX.utils.sheet_to_json(x34mw.Sheets['Actions before-after'], { header: 1 })[0];
  await A.p.evaluate((k) => { delete window.__T.S.standup.notes[k]; localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_pv'); window.__T2.applyFilters({ from: '', to: '' }); }, x34k.key); await sleep(400);
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"cc"'); localStorage.setItem('of_pv', '"admin"'); window.__T2.renderPage(true); }); await sleep(2400);
  const x34e = await A.p.evaluate(() => ((document.querySelector('.pt-act') ? 'table' : '') + ((([...document.querySelectorAll('.grid.cmd > section')].find((s) => /Before and after the actions/.test(s.querySelector('h3').textContent)) || {}).textContent) || '')).slice(0, 300));
  await A.p.evaluate(() => { localStorage.setItem('of_rc_view', '"lines"'); localStorage.removeItem('of_pv'); window.__T2.applyFilters({ from: '', to: '' }); }); await sleep(400);
  check('with no action in the stand-up order list, the section says so instead of an empty table', x34e.indexOf('table') !== 0 && /No action is set in the stand-up order list yet/.test(x34e), x34e);
  check('management reads the before/after without the action text or the owner — on the page and in the audit report', x34m.heads === 'Customer|SKU|Noted order’s day|On time in full before|After|Change|Order lines before · after|Reading' && !/Book a second truck|Dispatch lead/.test(x34m.txt) && x34mh.indexOf('Action') < 0 && x34mh.indexOf('Owner') < 0, JSON.stringify([x34m.heads, x34mh]));

  console.log('\n2z. v1.35 — the Overview: order fulfillment at a glance (all products, each main product, by Source)');
  const x35open = async () => { await tabGo(A.p, 'summary'); await sleep(400); await tabGo(A.p, 'overview'); await sleep(2600); };
  /* what a tile must show, from the panel's data: compared with the tile's own text, so a wrong field or a wrong "Other codes" fails */
  const x35shown = () => A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, E = T2.exData(T.slice()), K = (v) => Math.round(v).toLocaleString('en-US'), P = (v) => v.toFixed(1) + '%';
    const miss = (el, o) => { if (!el) return ['no tile']; const X = o.X, t = el.innerText.replace(/\s+/g, ' '), C = X.codes.filter((c) => c.kgS > 0 || c.pt > 0), top = C.slice(0, 3), rest = C.slice(3);
      const want = [(o.m.fulfil * 100).toFixed(1) + '%', 'Delta ' + P(X.tot) + ' of the Daily FC · ' + K(X.tKg) + ' KG', 'Shortfall ' + P(X.sh) + ' · ' + K(X.shKg) + ' KG', 'Oversupply ' + P(X.ov) + ' · ' + K(X.ovKg) + ' KG'].concat(top.map((c) => P(c.pt) + ' ' + K(c.kgS) + ' KG'));
      if (rest.length) want.push('Other codes (' + rest.length + ') ' + P(Math.round((X.tot - top.reduce((a, c) => a + c.pt, 0)) * 10) / 10) + ' ' + K(X.tKg - top.reduce((a, c) => a + c.kgS, 0)) + ' KG');
      return want.filter((w) => t.indexOf(w) < 0); };
    const tiles = [...document.querySelectorAll('.exo-t')];
    return { all: miss(document.querySelector('.exo-all'), E.all), tiles: E.tiles.map((o, i) => o.name + ':' + miss(tiles[i], o).join(';')), n: tiles.length === E.tiles.length }; });
  const x35th0 = await A.p.evaluate(() => (document.getElementById('optTheme') || {}).value || ''); if (x35th0 !== 'light') { await A.p.selectOption('#optTheme', 'light'); await sleep(1300); } /* the KPI cards to compare with are the corporate overview's */
  await A.p.evaluate(() => { localStorage.removeItem('of_pv'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-30' }); }); await x35open();
  const x35a = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), E = T2.exData(sl), D = E.D, X = T2.fdShown(D), RS = T2.fdRcShown(D, X), z = { sh: 0, ov: 0, rc: {} };
    const k = document.querySelector('.kpis') || document.querySelector('#page > .cc') || document.querySelector('.hero') || document.querySelector('.pagehead'), sec = document.querySelector('section:has(.exo)'), all = E.all.X, top = all.codes.slice(0, 3);
    const kpi = [...document.querySelectorAll('.kpi')].find((c) => (c.querySelector('.k') || {}).textContent === 'Fulfillment');
    const prods = E.tiles.map((o) => { const s = E.P[o.name] || z, ck = Object.values(s.rc).reduce((a, v) => a + v, 0);
      return { p: o.name, raw: Math.abs(s.sh + s.ov - ck) < 0.01 && Math.abs(o.X.raw - ck) < 0.01, pt: Math.abs(o.X.codes.reduce((a, c) => a + c.pt, 0) - o.X.tot) < 0.051, kg: o.X.codes.reduce((a, c) => a + c.kgS, 0) === o.X.tKg, comp: Math.abs((1 - o.m.fulfil) * 100 - o.X.tot) < 0.06 }; });
    const tileTxt = [...document.querySelectorAll('.exo-all, .exo-t')].map((x) => x.innerText).join(' ');
    return { first: !!(k && k.nextElementSibling && k.nextElementSibling.querySelector('.exo')), title: sec ? sec.querySelector('h3').textContent : '',
      kpiAll: kpi ? kpi.querySelector('.val').textContent.trim() === (document.querySelector('.exo-all .exo-v') || {}).textContent : false, same: all.tot === X.tot && all.sh === X.sh && all.ov === X.ov && all.shKg === X.shKg && all.ovKg === X.ovKg,
      top: top.length === 3 && top.every((c) => c.pt === RS.pt[c.i] && c.kgS === RS.kg[c.i]), sumP: Math.abs(Object.values(E.P).reduce((a, s) => a + s.sh + s.ov, 0) - (D.short + D.over)) < 0.01, prods, n: E.tiles.length,
      tileTxt, tables: sec ? [...sec.querySelectorAll('table')].map((t) => t.className + ':' + t.rows.length).join('|') : '', srBox: sec ? [...sec.querySelectorAll('table')].every((t) => t.parentElement.classList.contains('sr') && t.parentElement.getBoundingClientRect().width <= 1) : false, tileTables: document.querySelectorAll('.exo-t table, .exo-all table').length,
      a11y: [...document.querySelectorAll('.exo-t')].every((t) => !t.hasAttribute('role') && !t.hasAttribute('aria-label') && t.querySelector('button.exo-btn[aria-pressed]')) }; });
  const x35d = await x35shown();
  check('Overview (v1.35): “Order fulfillment — products at a glance” sits directly under the KPI cards', x35a.first && x35a.title === 'Order fulfillment — products at a glance', x35a.title);
  check('the All products tile shows the KPI card’s Fulfillment and exactly the delta panel’s split: the delta, Shortfall and Oversupply in % of the Daily FC and KG, and its three largest reason codes', x35a.kpiAll && x35a.same && x35a.top, JSON.stringify({ kpiAll: x35a.kpiAll, same: x35a.same, top: x35a.top }));
  check('each product tile: its reason codes add up to its delta in % and in KG, Fulfillment + delta = 100 %, and the products’ KG add up to the overall delta', x35a.n >= 2 && x35a.sumP && x35a.prods.every((x) => x.raw && x.pt && x.kg && x.comp), JSON.stringify(x35a.prods));
  check('every tile shows its own figures: Fulfillment, the delta, Shortfall, Oversupply, the three largest codes and “Other codes”, each in % and KG', x35d.n && x35d.all.length === 0 && x35d.tiles.every((x) => /:$/.test(x)), JSON.stringify(x35d));
  check('the tiles read in % of the Daily FC and KG with no “pts” or “pp”; Excel gets the figures as two tables (products, reason codes by product); the tiles hold no table, and screen readers read each tile with its product name as a toggle button', !/\bpts\b|\bpp\b/.test(x35a.tileTxt) && /of the Daily FC/.test(x35a.tileTxt) && / KG/.test(x35a.tileTxt) && /^exo-tbl:\d+\|exo-tbl:\d+$/.test(x35a.tables) && x35a.srBox && x35a.tileTables === 0 && x35a.a11y, x35a.tables);
  const x35t = () => A.p.evaluate(() => (document.querySelector('section:has(.exo)') || {}).innerText || '');
  await A.p.evaluate(() => localStorage.setItem('of_pv', '"admin"')); await x35open(); const x35ad = await x35t();
  await A.p.evaluate(() => localStorage.setItem('of_pv', '"mgmt"')); await x35open(); const x35mg = await x35t();
  await A.p.evaluate(() => localStorage.removeItem('of_pv'));
  check('facts only: the panel reads the same in the Admin and the Management angle', x35ad.length > 200 && x35ad === x35mg, x35ad.length + ' / ' + x35mg.length + ' characters');
  await A.p.evaluate(() => { const T = window.__T, R = T.S.rows; window.__x35Im = T.S.im ? JSON.stringify(T.S.im) : null;
    const X = [['9301990000100', 'Frs-Celtra-HOG-2-3-1x20-NOR-SYN-NB', 'Celtra', '2-3'], ['9301990000101', 'Frs-Celtra-HOG-4-5-1x20-NOR-SYN-NB', 'Celtra', '4-5'], ['9401990000100', 'Frs-FishCommon-Mixed-1x16XQSYNBR', 'Ferra Mix', 'Mixed'], ['9401990000101', 'FISH-Milk-1x16-XQ-SYN-NB', 'Ferra Mix', 'Mixed']];
    R.filter((r) => r.p === 'Lumora').filter((r, i) => i % 12 === 0).map((r, i) => { const x = X[i % 4]; return Object.assign({}, r, { sku: x[0], desc: x[1], p: x[2], s: x[3], c: 'Fresh', ds: 'test-src' }); }).forEach((r) => R.push(r));
    window.__T2.rebuildIndex(); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-30' }); });
  await loadFiles(A.p, [path.join(TMP, 'item-master-source-synthetic.csv')]); await sleep(1200); await x35open();
  const x35s = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), E = T2.exData(sl), tot = T.agg(sl.rows).f;
    return { chips: E.tiles.map((o) => o.name + ':' + o.src).join('|'), shown: [...document.querySelectorAll('.exo-t')].map((t) => t.querySelector('.exo-h b').textContent + ':' + ((t.querySelector('.exo-src') || {}).textContent || '')).join('|'),
      groups: E.groups.map((g) => g.name + ':' + g.sub).join('|'), gF: Math.abs(E.groups.reduce((a, g) => a + g.m.f, 0) - tot) < 0.01, gKg: Math.abs(E.groups.reduce((a, g) => a + (g.X ? g.X.raw : 0), 0) - (E.D.short + E.D.over)) < 0.01,
      gFul: E.groups.every((g) => Math.abs(g.m.fulfil - T.agg(sl.rows.filter((r) => r.srcg === g.name)).fulfil) < 1e-12), line: (document.querySelector('.exo-srcs') || {}).innerText || '' }; });
  const x35d4 = await x35shown();
  check('the Source on every product tile, from the item master — Orvex “TAKWEEN + Trade/Imports” (one product), Lumora and Ferra Mix “TAKWEEN”, Celtra “Trade/Imports” — and four tiles show their own figures', x35s.chips === x35s.shown && /(^|\|)Orvex:TAKWEEN \+ Trade\/Imports(\||$)/.test(x35s.chips) && /(^|\|)Lumora:TAKWEEN(\||$)/.test(x35s.chips) && /(^|\|)Celtra:Trade\/Imports(\||$)/.test(x35s.chips) && /(^|\|)Ferra Mix:TAKWEEN(\||$)/.test(x35s.chips) && x35d4.n && x35d4.all.length === 0 && x35d4.tiles.length === 4 && x35d4.tiles.every((x) => /:$/.test(x)), x35s.chips + ' ' + JSON.stringify(x35d4));
  check('By Source: each group’s Fulfillment is the measure on its whole products, the groups add up to the Daily FC and to the delta in KG, and each says on or below target in words', x35s.gF && x35s.gKg && x35s.gFul && /^By Source/.test(x35s.line) && x35s.groups.split('|').length === 3 && /(on|below) target/.test(x35s.line), x35s.groups);
  await A.p.evaluate(() => { window.__x35T = window.__T.S.settings.scTargets; window.__T.S.settings.scTargets = Object.assign({}, window.__x35T || {}, { 'fulfil|Celtra': 0.5 }); window.__T2.exSetMax(3); window.__T2.renderPage(true); }); await sleep(1800);
  const x35f = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), E = T2.exData(sl), o = E.tiles[E.tiles.length - 1], L = o.list, s = L.reduce((a, p) => a + E.P[p].sh + E.P[p].ov, 0), F = (p) => T.agg(sl.rows.filter((r) => r.p === p)).f;
    const wt = (F('Celtra') * 0.5 + F('Ferra Mix') * 0.9) / (F('Celtra') + F('Ferra Mix'));
    return { names: E.tiles.map((x) => x.name).join('|'), L: L.join('|'), f: Math.abs(o.m.fulfil - T.agg(sl.rows.filter((r) => L.indexOf(r.p) >= 0)).fulfil) < 1e-12, kg: Math.abs(o.X.raw - s) < 0.01, n: document.querySelectorAll('.exo-t').length,
      t: Math.abs(o.t - wt) < 1e-9, chip: o.src, celtraT: T2.exData(sl).groups.find((g) => g.name === 'Trade/Imports').t }; });
  await A.p.evaluate(() => { if (window.__x35T === undefined) delete window.__T.S.settings.scTargets; else window.__T.S.settings.scTargets = window.__x35T; });
  await A.p.locator('.exo-t').last().click(); await sleep(1500); const x35fc = await A.p.evaluate(() => window.__T.S.f.p.slice().sort().join('|'));
  await A.p.evaluate(() => { window.__T2.exSetMax(6); window.__T2.applyFilters({ p: [] }); }); await sleep(1500);
  const x35bv = await A.p.evaluate(() => { const t = [...document.querySelectorAll('.exo-t')].find((x) => x.querySelector('.exo-h b').textContent === 'Lumora'); return t ? t.querySelector('.exo-v').textContent : ''; });
  await A.p.locator('.exo-t:has(.exo-h b:text-is("Lumora")) .exo-btn').focus(); await A.p.keyboard.press('Enter'); await sleep(1500);
  const x35k = await A.p.evaluate(() => { const a = document.activeElement, kpi = [...document.querySelectorAll('.kpi')].find((c) => (c.querySelector('.k') || {}).textContent === 'Fulfillment');
    return { f: window.__T.S.f.p.join('|'), on: [...document.querySelectorAll('.exo-t.on .exo-h b')].map((b) => b.textContent).join('|'), n: document.querySelectorAll('.exo-t').length, pressed: (document.querySelector('.exo-t.on .exo-btn') || {}).getAttribute ? document.querySelector('.exo-t.on .exo-btn').getAttribute('aria-pressed') : '',
      focus: a && a.classList.contains('exo-btn') ? a.textContent : '', kpi: kpi ? kpi.querySelector('.val').textContent.trim() : '' }; });
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [] })); await sleep(1200);
  check('more products than tiles: the smallest fold into “Other products” (Source chip “Mixed sources”), whose Fulfillment and delta are those of its products together and whose target is theirs weighted by Daily FC; a click filters the dashboard to them', x35f.names === 'Orvex|Lumora|Other products' && x35f.L === 'Celtra|Ferra Mix' && x35f.f && x35f.kg && x35f.n === 3 && x35f.t && x35f.chip === 'Mixed sources' && Math.abs(x35f.celtraT - 0.5) < 1e-9 && x35fc === 'Celtra|Ferra Mix', JSON.stringify({ x35f, x35fc }));
  check('a product tile filters the dashboard to that product from the keyboard (Enter on its name), shows it as pressed, keeps the keyboard on it after the page redraws, and the KPI card then reads the Fulfillment the tile showed', x35k.f === 'Lumora' && x35k.on === 'Lumora' && x35k.n === 1 && x35k.pressed === 'true' && x35k.focus === 'Lumora' && x35bv !== '' && x35k.kpi === x35bv, JSON.stringify({ x35k, x35bv }));
  const x35g = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, g0 = S.settings.grain; S.settings.grain = 'all'; T2.compileFormulas(); T2.renderPage(true);
    const sec = document.querySelector('section:has(.exo)'), E = T2.exData(T.slice()), X = T2.fdShown(E.D), out = { txt: sec ? sec.innerText : '', codes: document.querySelectorAll('.exo-t .exo-rc').length, allCodes: document.querySelectorAll('.exo-all .exo-rc').length, tiles: document.querySelectorAll('.exo-t').length, same: E.all.X.tot === X.tot && E.all.X.tKg === X.tKg };
    if (g0 === undefined) delete S.settings.grain; else S.settings.grain = g0; T2.compileFormulas(); T2.renderPage(true); return out; }); await sleep(1500);
  check('with the deviation level “Whole selection” products net against each other: the panel says so and splits no product, while All products keeps the delta panel’s split', /Whole selection/.test(x35g.txt) && x35g.codes === 0 && x35g.allCodes === 1 && x35g.same && x35g.tiles >= 2, JSON.stringify({ codes: x35g.codes, allCodes: x35g.allCodes, same: x35g.same }));
  const x35vp = A.p.viewportSize();
  await A.p.selectOption('#optTheme', 'abyss'); await A.p.setViewportSize({ width: 390, height: 900 }); await x35open();
  const x35am = await A.p.evaluate(() => { const sw = () => ['report', 'capture'].map((id) => { const e = document.getElementById(id); return e ? e.scrollWidth : 0; }).join(','), cc = document.querySelector('#page > .cc'), ex = document.querySelector('#page > .exo-grid');
    const out = { tiles: document.querySelectorAll('.exo-t').length, over: [...document.querySelectorAll('.exo *')].filter((e) => !e.closest('.sr') && e.getBoundingClientRect().right > window.innerWidth + 1).length, under: !cc || !!(ex && cc.compareDocumentPosition(ex) & Node.DOCUMENT_POSITION_FOLLOWING), with: sw() };
    if (ex) ex.remove(); out.without = sw(); out.sw = out.with === out.without; return out; }); /* the panel adds no sideways scroll (the Dune actions table's own width at 390 px is older than v1.35) */
  await A.p.setViewportSize(x35vp); await A.p.selectOption('#optTheme', x35th0 || 'light'); await sleep(1300);
  check('the Dune overview carries the panel too, under its cards; at phone width (390 px) nothing in it runs off the screen and it adds no sideways scroll to the report', x35am.tiles >= 2 && x35am.over === 0 && x35am.sw && x35am.under, JSON.stringify(x35am));
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-src'); T.S.im = window.__x35Im ? JSON.parse(window.__x35Im) : null; T2.imPrepare(); T2.rebuildIndex(); T2.applyFilters({ from: '', to: '' }); }); await sleep(800);

  console.log('\n2za. v1.36 — the Committee of Six: a new page, independent of the Council');
  const x36th0 = await A.p.evaluate(() => (document.getElementById('optTheme') || {}).value || ''); if (x36th0 !== 'light') { await A.p.selectOption('#optTheme', 'light'); await sleep(1300); }
  const x36go = async (pg) => { await tabGo(A.p, 'overview'); await sleep(400); await tabGo(A.p, pg); await sleep(3200); };
  const x36cn = () => A.p.evaluate(() => { const s = [...document.querySelectorAll('#page section')].find((x) => /^The council/.test((x.querySelector('.vt h3') || {}).textContent || '')); return s ? s.innerText.replace(/^EXHIBIT \d+\n/, '') : null; });
  const x36tile = (sel) => A.p.evaluate((q) => { const o = {}; document.querySelectorAll(q + ' .cmd-t').forEach((x) => { o[x.querySelector('.cmd-l').textContent] = x.querySelector('.cmd-v').textContent; }); return o; }, sel);
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"admin"'); localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); });
  await x36go('rca'); const x36cnA = await x36cn();
  await x36go('committee');
  const x36a = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, R = T2.cmReview(T.slice()), tabs = [...document.querySelectorAll('#tabs button')].map((b) => b.getAttribute('data-page'));
    return { tabs: tabs.indexOf('committee') === tabs.indexOf('rca') + 1, label: (document.querySelector('#tabs [data-page="committee"]') || {}).textContent, title: ((document.querySelector('#page .pagehead .kicker') || {}).textContent || '').indexOf('Committee of Six — Operational Performance Review') === 0,
      secs: [...document.querySelectorAll('.cm-sec')].map((s) => s.id).join(','), cards: [...document.querySelectorAll('.cm-card')].map((c) => c.getAttribute('data-cm')).join(','), verdict: (document.querySelector('.cm-head') || {}).textContent, raw: [R.F.cur.fulfil, R.F.prv ? R.F.prv.fulfil : null] }; });
  const x36A = await x36tile('#cmA');
  await x36go('rca'); const x36cnB = await x36cn();
  await A.p.evaluate(() => localStorage.setItem('of_rc_view', '"cc"')); await x36go('rca'); const x36cc = await x36tile('#page'); await A.p.evaluate(() => localStorage.setItem('of_rc_view', '"lines"'));
  const x36src = fs.readFileSync(path.join(ROOT, 'src/app/98_committee.js'), 'utf8');
  check('Committee (v1.36): its own page, “Committee” in the main navigation right after Fulfillment 360°, titled “Committee of Six — Operational Performance Review”, with the summary, three rounds, the decision matrix and the other metrics, and six member panels', x36a.tabs && x36a.label === 'Committee' && x36a.title && x36a.secs === 'cmA,cmR1,cmR2,cmR3,cmE,cmO' && x36a.cards === 'pes,opt,skp,pug,fas,bia', JSON.stringify(x36a));
  check('independent of the Council: the Council reads the same before and after the Committee runs, the Committee calls no Council function, and the two verdicts are different texts', !!x36cnA && x36cnA === x36cnB && !/\bcn[A-Z][A-Za-z]*\(/.test(x36src) && !!x36a.verdict && x36cnA.indexOf(x36a.verdict) < 0, JSON.stringify({ same: x36cnA === x36cnB, calls: (x36src.match(/\bcn[A-Z][A-Za-z]*\(/g) || []).join(',') }));
  check('Section A is the Command Center: Fulfillment, delta, Shortfall, Oversupply and the reconciliation read the same, and the relative change is both periods’ Fulfillment as everywhere', ['Fulfillment %', 'Fulfillment Delta %', 'Shortfall %', 'Oversupply %', 'Reconciliation'].every((k) => x36A[k] && x36A[k] === x36cc[k]) && x36A['Relative change %'] === tRel(x36a.raw[0], x36a.raw[1]) && x36A['Previous Fulfillment %'] === (x36a.raw[1] * 100).toFixed(1) + '%', JSON.stringify({ cm: x36A, cc: x36cc }));
  await x36go('committee');
  const x36m = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), R = T2.cmReview(sl), F = R.F, D = T2.fdCalc(sl), X = T2.fdShown(D), RS = T2.fdRcShown(D, X);
    const cur = R.matrix.filter((r) => r.i != null), sum = (side) => Math.round(cur.filter((r) => r.side === side).reduce((a, r) => a + r.pt, 0) * 10) / 10, kg = cur.reduce((a, r) => a + r.kg, 0);
    const pr = T2.hlPrevRange(sl.from, sl.to), prows = T.filterRows(Object.assign({}, T.S.f, { from: pr.from, to: pr.to })), PD = T2.fdCalc({ from: pr.from, to: pr.to, rows: prows }), PX = T2.fdShown(PD), PRS = T2.fdRcShown(PD, PX), pk = {};
    PD.rc.forEach((x, i) => { pk[x.side + '|' + (x.fam || '') + '|' + x.k] = PRS.pt[i]; });
    return { sh: sum('Shortfall'), ov: sum('Oversupply'), kg, X: { sh: X.sh, ov: X.ov, tKg: X.tKg }, same: cur.every((r) => r.pt === RS.pt[r.i] && r.kg === RS.kg[r.i]), rows: document.querySelectorAll('.cm-mx tbody tr:not(.tot)').length, n: R.matrix.length,
      prev: { from: F.prv.from, to: F.prv.to, F: F.prv.F, want: [pr.from, pr.to], wantF: T.agg(prows).f }, prevOk: F.codes.every((x) => x.prevPt === (pk[x.key] != null ? pk[x.key] : 0)) }; });
  check('decision matrix: every reason code at the delta panel’s % of the Daily FC and KG, one row per code; the codes add up to Shortfall, Oversupply and the delta KG', x36m.same && Math.abs(x36m.sh - x36m.X.sh) < 0.051 && Math.abs(x36m.ov - x36m.X.ov) < 0.051 && Math.abs(x36m.kg - x36m.X.tKg) <= 1 && x36m.rows === x36m.n, JSON.stringify(x36m));
  check('previous against current: the previous period is the same number of days just before, measured on its own Daily FC, and each code’s previous % is that period’s', x36m.prev.from === x36m.prev.want[0] && x36m.prev.to === x36m.prev.want[1] && Math.abs(x36m.prev.F - x36m.prev.wantF) < 0.01 && x36m.prevOk, JSON.stringify(x36m.prev));
  const x36e = await A.p.evaluate(() => { const R = window.__T2.cmReview(window.__T.slice()), M = R.M, tok = (s) => (String(s).match(/\d[\d,]*(\.\d+)?%?/g) || []);
    const noEv = []; Object.keys(M).forEach((k) => M[k].findings.forEach((f) => { if (!f.ev.length && !f.lim) noEv.push(k + ':' + f.tag); }));
    const fab = []; R.Db.pug.concat(R.Db.other).forEach((d) => { const pool = d.ev.concat(d.rev).map((e) => e.t).join(' '); tok(d.counter + ' ' + d.reply).forEach((x) => { if (pool.indexOf(x) < 0) fab.push(d.by + '→' + d.to + ':' + x); }); });
    const claims = R.Db.pug.concat(R.Db.other).filter((d) => d.ctag !== 'verify').every((d) => (M[d.to].findings || []).some((f) => f.text === d.claim));
    const dirs = { pes: M.pes.findings.every((f) => f.dir !== 'better'), opt: M.opt.findings.every((f) => f.dir !== 'worse'), skp: M.skp.findings.every((f) => f.kind === 'limitation' || f.kind === 'check'), fas: M.fas.findings.every((f) => f.kind === 'check') };
    const seen = {}; let dup = 0; Object.keys(M).forEach((k) => M[k].findings.forEach((f) => { if (seen[f.text] && seen[f.text] !== k) dup++; seen[f.text] = k; }));
    return { noEv, fab, claims, dirs, dup, pug: R.Db.pug.length, n: Object.keys(M).map((k) => M[k].findings.length), ok: R.V.ok }; });
  check('every finding cites the figures it rests on or names its limitation, three to five per member', x36e.noEv.length === 0 && x36e.n.every((v) => v >= 3 && v <= 5), JSON.stringify({ noEv: x36e.noEv, n: x36e.n }));
  check('the debate fabricates nothing: every number in a challenge or an answer is one of its cited figures, and every challenge quotes a real finding of the member it challenges', x36e.fab.length === 0 && x36e.claims, JSON.stringify(x36e.fab.slice(0, 5)));
  check('each member follows its own rules: the Pessimist reports no improvement, the Optimist no deterioration, the Skeptic only limitations and checks, the Fastidious One only checks; no two members say the same sentence; the Pugnacious One raises at least two challenges on these dates', Object.values(x36e.dirs).every(Boolean) && x36e.dup === 0 && x36e.pug >= 2 && x36e.ok, JSON.stringify(x36e));
  const x36dom = await A.p.evaluate(() => ({ cmp: [...document.querySelectorAll('.cm-cmp tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent)), mx: [...document.querySelectorAll('.cm-mx tbody tr:not(.tot)')].map((tr) => [...tr.cells].map((c) => c.textContent)), nf: document.querySelectorAll('.cm-f').length, acts: document.querySelectorAll('.cm-act tbody tr').length, btn: document.querySelectorAll('[data-cm-x]').length }));
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('[data-cm-x="xlsx"]')]);
  const x36w = XLSX.read(fs.readFileSync(await dl.path())), x36s = (n) => x36w.Sheets[n] ? XLSX.utils.sheet_to_json(x36w.Sheets[n], { header: 1, raw: false, defval: '' }) : [];
  const x36sum = x36s('Summary'), x36i = x36sum.findIndex((r) => r[0] === 'Metric'), x36cmpX = x36sum.slice(x36i + 1).map((r) => r.slice(0, 6).map(String)), x36mxX = x36s('Decision matrix').slice(1);
  const x36mxOk = x36mxX.length === x36dom.mx.length && x36mxX.every((r, i) => { const d = x36dom.mx[i]; return String(r[4]) === d[2].replace(/,/g, '') && r[5] === d[3] && r[6] === d[4] && r[7] === d[5] && r[8] === d[6] && r[9] === d[7] && r[10] === d[8] && r[11] === d[9]; });
  check('the Committee’s Excel holds the page’s own figures: the comparison table and the decision matrix cell for cell, every finding, the debate, the verdict and the actions (Admin)', JSON.stringify(x36cmpX) === JSON.stringify(x36dom.cmp) && x36mxOk && x36s('Members').length - 1 === x36dom.nf && x36s('Actions').length - 1 === x36dom.acts && x36dom.acts === 3 && x36s('Debate').length > 2 && x36s('Verdict').length > 5 && x36s('Other metrics').length === 10, JSON.stringify({ sheets: x36w.SheetNames, cmp: x36cmpX.length, mx: [x36mxX.length, x36dom.mx.length], nf: x36dom.nf }));
  const x36f = {}; for (const k of ['pdf', 'pptx', 'png']) { const [d2] = await Promise.all([A.p.waitForEvent('download', { timeout: 120000 }), A.p.click('[data-cm-x="' + k + '"]')]); x36f[k] = [d2.suggestedFilename(), fs.statSync(await d2.path()).size]; await sleep(500); }
  check('PDF, PowerPoint and PNG of the review download from the page (one slide per section; the PNG is the whole review)', ['pdf', 'pptx', 'png'].every((k) => new RegExp('^Committee_of_Six_.*\\.' + k + '$').test(x36f[k][0]) && x36f[k][1] > 20000), JSON.stringify(x36f));
  await A.p.evaluate(() => localStorage.setItem('of_pv', '"mgmt"')); await x36go('committee');
  const x36mg = await A.p.evaluate(() => ({ acts: document.querySelectorAll('.cm-act').length, note: /show in the Admin angle/.test((document.querySelector('#cmR3') || {}).textContent || '') }));
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('[data-cm-x="xlsx"]')]); const x36wm = XLSX.read(fs.readFileSync(await dl.path())), x36acts = x36dom.acts ? await A.p.evaluate(() => { const T2 = window.__T2; localStorage.setItem('of_pv', '"admin"'); const R = T2.cmReview(window.__T.slice()); localStorage.setItem('of_pv', '"mgmt"'); return R.V.acts.map((a) => a.act); }) : [];
  const x36mgTxt = x36wm.SheetNames.map((n) => JSON.stringify(XLSX.utils.sheet_to_json(x36wm.Sheets[n], { header: 1 }))).join(' ');
  check('Management angle: the verdict without corrective actions or suggested owners, on the page and in the Excel (no Actions sheet, no action text)', x36mg.acts === 0 && x36mg.note && x36wm.SheetNames.indexOf('Actions') < 0 && x36acts.length === 3 && x36acts.every((a) => x36mgTxt.indexOf(a.slice(0, 40)) < 0), JSON.stringify({ x36mg, sheets: x36wm.SheetNames }));
  const x36v = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = { p: S.protected, u: S.user, r: S.role, e: S.settings.viewerExport }; S.protected = true; S.user = S.user || { u: 'viewer-test' }; S.role = 'viewer'; S.settings.viewerExport = false;
    let out; try { T2.renderPage(true); out = { btn: document.querySelectorAll('[data-cm-x]').length, call: T2.cmXlsx(T.slice()), can: T2.can('export'), page: document.querySelectorAll('.cm-card').length }; } finally { S.protected = keep.p; S.user = keep.u; S.role = keep.r; if (keep.e === undefined) delete S.settings.viewerExport; else S.settings.viewerExport = keep.e; T2.renderPage(true); }
    out.back = document.querySelectorAll('[data-cm-x]').length; return out; }); await sleep(1200);
  check('a Viewer whose export is switched off reads the Committee but gets no export buttons, and the export itself refuses — as every other export', x36v.can === false && x36v.btn === 0 && x36v.call === false && x36v.page === 6 && x36v.back === 4, JSON.stringify(x36v));
  const x36n = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, d0 = [...new Set(T.S.rows.filter((r) => r.k === 'f' && r.f > 0).map((r) => r.d))].sort()[0]; T2.applyFilters({ from: d0, to: d0 }); T2.renderPage(true);
    const R = T2.cmReview(T.slice()), t = {}; document.querySelectorAll('#cmA .cmd-t').forEach((x) => { t[x.querySelector('.cmd-l').textContent] = x.querySelector('.cmd-v').textContent; });
    return { d0, prv: !!(R && R.F.prv), st: R ? [...new Set(R.V.cmp.map((x) => x.status))].join(',') : '', pf: t['Previous Fulfillment %'], rel: t['Relative change %'], first: R ? R.M.pes.findings[0].kind + '/' + R.M.opt.findings[0].kind : '',
      opt: [...document.querySelectorAll('.cm-oth tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent)) }; });
  check('missing data gives explicit unavailable states: with no previous period, the previous figures read “—”, every comparison “Not Available”, the Pessimist and the Optimist say they cannot compare; the nine operational metrics without source data read “Not Available — Required Source Data Not Provided” with the fields they need', !x36n.prv && x36n.st === 'Not Available' && x36n.pf === '—' && x36n.rel === '—' && x36n.first === 'limitation/limitation' && x36n.opt.length === 9 && x36n.opt.every((r) => r[1] === 'Not Available — Required Source Data Not Provided' && r[2].length > 10), JSON.stringify(x36n).slice(0, 400));
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"admin"'); window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-13', to: '2026-09-24' }); }); await x36go('committee');
  // review of v1.36: the previous period checked through another path (the delta panel on the previous dates), the Chairman withholding on a failed check, the drill-through, a stand-up code refreshing the review, the dark theme at phone width
  const x36pv = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, F = T2.cmReview(T.slice()).F, want = {};
    T2.applyFilters({ from: F.prv.from, to: F.prv.to }); const PD = T2.fdCalc(T.slice()), PX = T2.fdShown(PD), PRS = T2.fdRcShown(PD, PX); PD.rc.forEach((x, i) => { want[x.side + '|' + (x.fam || '') + '|' + x.k] = PRS.pt[i]; });
    T2.applyFilters({ from: '2026-09-13', to: '2026-09-24' });
    const miss = F.codes.filter((x) => (want[x.key] != null ? want[x.key] : 0) !== x.prevPt).map((x) => x.key + ' ' + x.prevPt + ' ' + want[x.key]);
    return { miss, n: F.codes.length, tot: [F.prv.tot, PX.tot] }; });
  check('the previous period, read independently on its own dates through the delta panel, gives every code the same previous % and the same delta as the Committee shows', x36pv.miss.length === 0 && x36pv.tot[0] === x36pv.tot[1], JSON.stringify(x36pv));
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; window.__f36 = T.S.settings.formulas; T.S.settings.formulas = Object.assign({}, window.__f36 || {}, { fulfil: 'max(0, 1 - DEV_AF / DFC) * 0.99' }); T2.compileFormulas(); T2.renderPage(true); }); await sleep(3200);
  const x36w0 = await A.p.evaluate(() => { const R = window.__T2.cmReview(window.__T.slice()), t = {}; document.querySelectorAll('#cmA .cmd-t').forEach((x) => { t[x.querySelector('.cmd-l').textContent] = x.querySelector('.cmd-v').textContent; });
    return { ok: R.V.ok, fas: R.M.fas.ok, bad: R.M.fas.findings.filter((f) => f.dir === 'bad').length, head: R.V.head, st: [...new Set(R.V.cmp.filter((x) => x.status !== '—').map((x) => x.status))].join(','), mx: [...new Set(R.matrix.map((r) => r.status))].join(','), ben: (R.V.acts || []).map((a) => a.benefit), agree: R.V.agree.join(' '), tile: t['Reconciliation'], verify: R.Db.other.filter((d) => d.by === 'fas').map((d) => d.counter + ' ' + d.ev.length).join('') }; });
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; if (window.__f36 === undefined) delete T.S.settings.formulas; else T.S.settings.formulas = window.__f36; T2.compileFormulas(); T2.renderPage(true); }); await sleep(2600);
  check('a failed reconciliation is never overridden: with a customised formula the Fastidious One shows the failing check, Section A reads ✗, the Chairman withholds its conclusions, every comparison and code turns Unreliable and no benefit is calculated', !x36w0.ok && !x36w0.fas && x36w0.bad >= 1 && /withholds/.test(x36w0.head) && x36w0.st === 'Unreliable' && /^(Unreliable|Not Available|Gone)(,(Unreliable|Not Available|Gone))*$/.test(x36w0.mx) && x36w0.ben.every((b) => /^Withheld/.test(b)) && /no numerical agreement/.test(x36w0.agree) && /^✗/.test(x36w0.tile) && /^Not verified: .+ [1-9]/.test(x36w0.verify), JSON.stringify(x36w0).slice(0, 500));
  await A.p.click('[data-cm-go="cc"]'); await sleep(2600); const x36g1 = await A.p.evaluate(() => ({ page: window.__T.S.page, view: localStorage.getItem('of_rc_view'), from: window.__T.S.f.from, to: window.__T.S.f.to }));
  await A.p.evaluate(() => localStorage.setItem('of_rc_view', '"lines"')); await x36go('committee');
  const x36g2 = await A.p.evaluate(() => { const b = document.querySelector('[data-cm-f]'); if (!b) return null; const v = b.getAttribute('data-cm-f'), i = v.indexOf('|'); b.click(); return { dim: v.slice(0, i), val: v.slice(i + 1) }; }); await sleep(2600);
  const x36g3 = await A.p.evaluate((g) => ({ set: g ? (window.__T.S.f[g.dim] || []).join('|') : '', page: window.__T.S.page }), x36g2); await A.p.evaluate((g) => { if (g) window.__T2.applyFilters({ [g.dim]: [] }); }, x36g2); await sleep(2000);
  await A.p.click('.cm-mx tbody tr.click'); await sleep(900); const x36g4 = await A.p.evaluate(() => { const m = document.querySelector('#modalRoot .modal h3'); return m ? m.textContent : ''; }); await A.p.click('#modalRoot [data-close]').catch(() => {}); await sleep(400);
  check('drill-through keeps the dates: Command Center opens the 360° page’s Command Center; a customer, product or depot named by a member sets that slicer and stays on the Committee; a matrix row opens the reason-code card', x36g1.page === 'rca' && x36g1.view === '"cc"' && x36g1.from === '2026-09-13' && x36g1.to === '2026-09-24' && x36g2 && x36g3.set === x36g2.val && x36g3.page === 'committee' && /^Reason code — /.test(x36g4), JSON.stringify({ x36g1, x36g2, x36g3, x36g4 }));
  const x36su = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, h0 = T2.cmReview(T.slice()).F.hand, D = T2.fdCalc(T.slice()), x = D.rc.find((r) => r.side === 'short' && r.k !== 'ushort' && r.ol && r.ol.length), o = x.ol[0].o, st = T2.suStore(), had = st.notes[o.key];
    st.notes[o.key] = Object.assign({ action: '', owner: '', status: 'open' }, had || {}, { rc: o._rc }); T2.suSave(st); const h1 = T2.cmReview(T.slice()).F.hand;
    if (had) st.notes[o.key] = had; else delete st.notes[o.key]; T2.suSave(st); const h2 = T2.cmReview(T.slice()).F.hand; return { h0, h1, h2 }; }); await sleep(800);
  check('a reason code set by hand in the stand-up reaches the Committee at once (no stale review), and taking it back restores the review', x36su.h1 > x36su.h0 && Math.abs(x36su.h2 - x36su.h0) < 1e-12, JSON.stringify(x36su));
  const x36vp = A.p.viewportSize(); await A.p.selectOption('#optTheme', 'dark'); await A.p.setViewportSize({ width: 390, height: 900 }); await x36go('committee');
  const x36dk = await A.p.evaluate(() => ({ cards: document.querySelectorAll('.cm-card').length, over: [...document.querySelectorAll('.cm *')].filter((e) => !e.closest('.tblwrap') && e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 5), dark: document.documentElement.getAttribute('data-theme') }));
  await A.p.setViewportSize(x36vp); await A.p.selectOption('#optTheme', 'light'); await sleep(1300);
  check('dark theme at phone width (390 px): the Committee reads in one column with nothing running off the screen (tables scroll inside their box)', x36dk.cards === 6 && x36dk.over.length === 0, JSON.stringify(x36dk));
  await A.p.evaluate(() => { localStorage.removeItem('of_pv'); localStorage.removeItem('of_rc_view'); window.__T2.applyFilters({ from: '', to: '' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(600);
  const B36 = await open(browser, url); await loadFiles(B36.p, [XL]);
  await B36.p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-13', to: '2026-09-24' })); await B36.p.click('#tabs [data-page="committee"]'); await sleep(3200);
  const x36r1 = await B36.p.evaluate(() => document.querySelectorAll('.cm-card').length); await B36.p.click('#tabs [data-page="rca"]'); await sleep(3200);
  const x36r2 = await B36.p.evaluate(() => !![...document.querySelectorAll('#page section')].find((x) => /^The council/.test((x.querySelector('.vt h3') || {}).textContent || ''))), x36rErr = B36.p.errors.slice(), x36rReq = B36.p.requests.slice(); await B36.ctx.close();
  check('a fresh copy of the file with the workbook loaded again: the Committee and the Council are both there and work, with no console error and no outside request', x36r1 === 6 && x36r2 && x36rErr.length === 0 && x36rReq.length === 0, JSON.stringify({ x36r1, x36r2, err: x36rErr.slice(0, 2), req: x36rReq.slice(0, 2) }));
  if (x36th0 && x36th0 !== 'light') { await A.p.selectOption('#optTheme', x36th0); await sleep(1300); }

  console.log('\n2zb. v2.0 — the Meridian Trade Sales Master: supplier-direct Trade sales as a labelled 1:1 reporting proxy');
  const MTX = path.join(TMP, 'meridian-trade-synthetic.xlsx'), MTE = JSON.parse(fs.readFileSync(path.join(TMP, 'meridian-trade-synthetic.expect.json'), 'utf8'));
  const x40kpi = () => A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, m = T.agg(T.S.rows); T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); const D = T2.fdCalc(T.slice()), X = T2.fdShown(D), RS = T2.fdRcShown(D, X);
    const o = JSON.stringify({ f: m.f, a: m.a, cdp: m.cdp, fulfil: m.fulfil, attain: m.attain, cov: m.cov, d: D.delta, sh: D.short, ov: D.over, pt: RS.pt, kg: RS.kg }); T2.applyFilters({ from: '', to: '' }); return o; });
  const x40sec = (re) => A.p.evaluate((r) => { const s = [...document.querySelectorAll('#page section')].find((x) => new RegExp(r).test((x.querySelector('.vt h3') || {}).textContent || '')); return s ? s.innerText : ''; }, re);
  await A.p.evaluate(() => { localStorage.removeItem('of_mt_view'); localStorage.setItem('of_pv', '"admin"'); window.__x40Im = window.__T.S.im ? JSON.stringify(window.__T.S.im) : null; });
  await A.p.click('#tabs [data-page="data"]'); await sleep(900); const x40d0 = await x40sec('^Meridian Trade Sales Master');
  await A.p.click('#tabs [data-page="summary"]'); await sleep(1300); const x40s0 = await x40sec('^Trade direct sales');
  check('without Meridian data: a Meridian Trade Sales Master box on the Data page beside the masters, and on the Overall Summary “Awaiting Meridian sample data/mapping” with “Actual source records not connected”', /Awaiting Meridian sample data\/mapping/.test(x40d0) && /Load Meridian Trade sales file/.test(x40d0) && /Awaiting Meridian sample data\/mapping/.test(x40s0) && /Actual source records not connected/.test(x40s0), x40s0.slice(0, 200));
  await loadFiles(A.p, [path.join(TMP, 'item-master-source-synthetic.csv')]); await sleep(1200);
  const x40k0 = await x40kpi(); /* the snapshot to hold: taken with the item master in, since the item master itself feeds the matching */
  const exTiles = async () => { await A.p.click('#tabs [data-page="overview"]'); await sleep(1800); return A.p.evaluate(() => ({ tiles: [...document.querySelectorAll('.exo-all, .exo-tiles, .exo-srcs')].map((e) => e.innerText).join('\n'), trade: !!document.querySelector('.exo-trade') })); };
  const x212a = await exTiles();
  await A.p.click('#tabs [data-page="data"]'); await sleep(900);
  await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 });
  const x40m = await A.p.evaluate(() => { const o = {}; document.querySelectorAll('#modalRoot [data-mtk]').forEach((s) => { o[s.getAttribute('data-mtk')] = s.value === '' ? '' : s.options[s.selectedIndex].text; }); return o; });
  await A.p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(900); const x40pv = await A.p.evaluate(() => (document.querySelector('#mtPrev') || {}).innerText || '');
  await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2200);
  const x40want = { date: 'Invoice Date', inv: 'Invoice Number', so: 'Sales Order', sost: 'Sales Order Status', sku: 'Item 2', desc: 'Item Description 2', product: 'Product-2', size: 'Size 2', sizegrp: 'HO Size Range', grp: 'Sub Group Prd 2', quality: 'Quality-2', cat: 'Frzn/Frsh', qty: 'Weight', unit: 'UOM', custcode: 'Customer', custname: 'Customer Name', channel: 'Channel Major-2', depot: 'Channel Minor-2', chreg: 'Channel Region-2', region: 'Terrotory' }; /* v3.0.3: size group, product group, depot and channel region; the territory takes Region */
  check('the import matches the sample’s columns by itself (Invoice Date, Invoice Number, Item 2, Product-2, Weight, Customer, Channel Major-2 …), and the preview counts the rows that pass and those that don’t, before anything is stored', JSON.stringify(x40m) === JSON.stringify(x40want) && /rows pass the checks/.test(x40pv) && /Missing or invalid invoice date: 1/.test(x40pv), JSON.stringify({ x40m, x40pv: x40pv.slice(0, 300) }));
  const x40r = await A.p.evaluate(() => { const T2 = window.__T2, R = T2.mtRows(), st = T2.mtStats(R), M = T2.mtMonthly(R), ex = {}; Object.keys(st.ex).forEach((k) => { ex[k] = st.ex[k].n; });
    return { n: R.length, files: window.__T.S.mt.files.map((f) => [f.rows, f.dup, f.same || 0]), ok: st.ok, okKg: Math.round(st.okKg * 10) / 10, ex, months: M.map((g) => ({ k: g.ym + '|' + g.p, kg: Math.round(g.kg * 10) / 10, cr: Math.round(g.cr * 10) / 10, n: g.n, eq: g.cdp === g.kg && g.df === g.kg && g.disp === g.kg, cov: g.cov, src: g.src })) }; });
  const x40mOk = x40r.months.length === Object.keys(MTE.months).length && x40r.months.every((g) => { const w = MTE.months[g.k]; return w && Math.abs(g.kg - w.kg) < 0.05 && Math.abs(g.cr - w.credits) < 0.05 && g.n === w.rows && g.eq && g.cov === 1; });
  check('imported as the generator expects: every valid line kept, the identical line inside the file kept and counted, credits netted into their month, and each month × product’s Reported CDP = DF = Dispatch proxy = its net KG, at a modeled 100 %', x40r.n === MTE.imported && x40r.files[0][1] === 0 && x40r.files[0][2] === MTE.identicalInFile && x40r.ok === MTE.eligibleRows && Math.abs(x40r.okKg - MTE.eligibleKg) < 0.05 && x40mOk, JSON.stringify({ x40r: Object.assign({}, x40r, { months: x40r.months.length }), want: { n: MTE.imported, ok: MTE.eligibleRows, kg: MTE.eligibleKg } }));
  check('nothing unknown is assumed valid: the missing date, the zero quantity, the missing customer, the two carton lines and the TAKWEEN product stay in the Unmapped / Excluded Trade bucket with their reasons', JSON.stringify(x40r.ex) === JSON.stringify({ date: 1, zero: 1, cust: 1, unit: 2, takween: 1 }) || (x40r.ex.date === 1 && x40r.ex.zero === 1 && x40r.ex.cust === 1 && x40r.ex.unit === 2 && x40r.ex.takween === 1 && Object.keys(x40r.ex).length === 5), JSON.stringify(x40r.ex));
  check('Celtra (Trade/Imports in the item master) and Varnia (not in it) both appear month by month, with no normal Dispatch behind them', x40r.months.some((g) => /\|Celtra$/.test(g.k) && g.src === 'Trade/Imports') && x40r.months.some((g) => /\|Varnia$/.test(g.k) && /not in the item master/.test(g.src)), JSON.stringify(x40r.months.map((g) => g.k + ':' + g.src)));
  const x40k1 = await x40kpi();
  check('the TAKWEEN KPIs, the delta and every reason code are exactly the same with the Meridian rows loaded: the proxies never enter the Daily FC, Dispatch, CDP or any KPI', x40k1 === x40k0, x40k1 === x40k0 ? 'identical' : 'differs');
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-01', to: '2026-10-31' })); await A.p.click('#tabs [data-page="summary"]'); await sleep(1300); /* the block follows the page's dates: both synthetic months */
  const x40s1 = await x40sec('^Trade direct sales'), x40t = await A.p.evaluate(() => [...document.querySelectorAll('.mt-tbl tbody tr:not(.tot)')].map((tr) => [...tr.cells].map((c) => c.textContent)));
  const x40tOk = x40t.length === x40r.months.length && x40t.every((r, i) => { const g = x40r.months[i]; return r[1] === g.k.split('|')[1] && r[4].replace(/,/g, '') === String(Math.round(g.kg)) && r[5] === r[4] && r[6] === r[4] && r[7] === '100.0% (modeled)' && r[8] === 'Modeled, not transaction-verified'; });
  const x40sl = await A.p.evaluate(() => (document.querySelector('#page .srcline') || {}).textContent || '');
  check('the Overall Summary shows the Trade direct sales apart from the TAKWEEN tables: actual Meridian KG, the three proxy columns, modeled coverage and the evidence basis, with the 1:1 note on the visual and the source line naming the proxy', x40tOk && x40s1.indexOf("Trade 100% is a sales-based 1:1 reporting assumption; independent CDP, Daily FC and Dispatch are not yet supplied.") >= 0 && /Unmapped \/ Excluded Trade/.test(x40s1) && /Trade direct \(Meridian\).*1:1 reporting proxy/.test(x40sl), JSON.stringify(x40t.slice(0, 2)));
  await A.p.click('[data-mtv="combined"]'); await sleep(1300);
  const x40c = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, m = T.agg(T.slice().rows), px = T2.mtStats().okKg, rows = [...document.querySelectorAll('.mt-cmb tbody tr.mt-pop')].map((tr) => [...tr.cells].map((c) => c.textContent)), K = (v) => Math.round(v).toLocaleString('en-US'), P = (v) => (v * 100).toFixed(1) + '%';
    return { rows, want: [K(m.f + px), K(m.a + px), K(m.cdp + px), P(Math.max(0, 1 - m.V.DEV_AF / (m.f + px))) + ' (incl. proxy)', P((m.a + px) / (m.cdp + px)) + ' (incl. proxy)'], nq: [K(m.f), P(m.fulfil)], tr: rows[1] ? rows[1][5] : '' }; });
  // v2.2: the same figures per product under each population, each with its Source; the product rows add up to their population
  const x43 = await A.p.evaluate(() => { const T2 = window.__T2, C = T2.mtCombined(), sum = (k, g) => C.prods.reduce((a, x) => a + (x[g] ? x[g][k] : 0), 0), near = (a, b) => Math.abs(a - b) < 0.5;
    const subs = [...document.querySelectorAll('.mt-cmb tbody tr.mt-sub')].map((tr) => [...tr.cells].map((c) => c.textContent)), pops = [...document.querySelectorAll('.mt-cmb tbody tr.mt-pop')].map((tr) => [...tr.cells].map((c) => c.textContent));
    const nqP = C.prods.filter((x) => x.nq).length, trP = C.prods.filter((x) => x.tr).length;
    return { pops: pops.length, subs: subs.length, expectSubs: nqP + trP + C.prods.length, trP, sums: { nqF: near(sum('f', 'nq'), C.nq.f), nqA: near(sum('a', 'nq'), C.nq.a), nqC: near(sum('cdp', 'nq'), C.nq.cdp), trF: near(sum('f', 'tr'), C.tr.f), cbF: near(sum('f', 'cb'), C.cb.f), cbA: near(sum('a', 'cb'), C.cb.a), cbC: near(sum('cdp', 'cb'), C.cb.cdp) },
      perProd: C.prods.every((x) => near(x.cb.f, (x.nq ? x.nq.f : 0) + x.px) && near(x.cb.a, (x.nq ? x.nq.a : 0) + x.px) && near(x.cb.cdp, (x.nq ? x.nq.cdp : 0) + x.px) && (!x.nq || x.nq.fulfil == null || Math.abs(x.nq.fulfil - T2.aggFulfil(x.p)) < 1e-9)),
      srcAll: subs.every((r) => r[1].trim().length > 0), meridianSrc: C.prods.filter((x) => x.tr).map((x) => x.p + ':' + x.src), monthlySrc: [...new Set(T2.mtMonthly().map((g) => g.p + ':' + g.src))], mix: pops.map((r) => r[1]), proxyTag: subs.filter((r) => /incl\. proxy/.test(r[5])).length, cbWithPx: C.prods.filter((x) => x.px > 0).length }; });
  check('the combined view lists each product under its population with its Source (v2.2): the product rows add up to the population row for Daily FC, Dispatch and CDP in all three populations; each product’s combined figures are its workbook figures plus its own proxy and its observed fulfillment is the product’s own; a Meridian product carries the Source the monthly table gives it; the TAKWEEN row’s Source cell is the mix of its Daily FC and the combined row’s says “incl. proxy”; only products with a proxy are tagged', x43.pops === 3 && x43.subs === x43.expectSubs && x43.trP > 0 && Object.values(x43.sums).every(Boolean) && x43.perProd && x43.srcAll && x43.meridianSrc.every((s) => x43.monthlySrc.indexOf(s) >= 0) && /TAKWEEN \d+%/.test(x43.mix[0]) && /incl\. proxy/.test(x43.mix[2]) && x43.proxyTag === x43.cbWithPx, JSON.stringify(x43));
  // v2.3: the product's dispatch by item Source under it (Orvex: TAKWEEN items and Trade/Imports items), information only; the Ledgra label
  const x45m = await A.p.evaluate(() => { const T2 = window.__T2, f0 = T2.mtCombined().tr.f; T2.applyFilters({ xs: ['TAKWEEN'] }); const nq = T2.mtCombined().tr.f; T2.applyFilters({ xs: ['Trade/Imports'] }); const tr = T2.mtCombined().tr.f; T2.applyFilters({ xs: [] }); return { f0, nq, tr, xsl: !!document.querySelector('#slicebar .sl.xssl') }; });
  check('Item source (v2.4) and the Meridian proxy: the proxy is Trade/Imports supplier-direct, so it drops out when the Item source slicer excludes Trade/Imports and stays whole when it holds it', x45m.xsl && x45m.f0 > 0 && x45m.nq === 0 && x45m.tr === x45m.f0, JSON.stringify(x45m));
  const x44 = await A.p.evaluate(() => { const T2 = window.__T2, C = T2.mtCombined(), near = (a, b) => Math.abs(a - b) < 0.5, both = C.prods.filter((x) => x.det), rows = [...document.querySelectorAll('.mt-cmb tbody tr')].map((tr) => ({ cls: tr.className, c: [...tr.cells].map((c) => c.textContent) }));
    const pops = rows.filter((r) => /mt-pop/.test(r.cls)).map((r) => r.c[0]), det = rows.filter((r) => /mt-det/.test(r.cls)).map((r) => r.c), items = det.filter((r) => / items/.test(r[0]));
    const ok = both.length > 0 && both.every((x) => x.det.length > 1 && near(x.det.reduce((a, d) => a + d.a, 0), x.nq.a) && near(x.det.reduce((a, d) => a + d.f, 0), x.nq.f) && x.det.every((d) => d.src && d.shA != null));
    return { label: pops[0], both: both.map((x) => x.p + ':' + x.det.map((d) => d.src + ' ' + Math.round(d.a)).join('|')), detRows: det.length, expectDet: both.reduce((a, x) => a + x.det.length * 2, 0) + C.prods.filter((x) => x.tr && x.nq).length, dashes: items.every((r) => r[4] === '—' && r[5] === '—' && r[6] === '—'), shares: items.every((r) => /^[\d.]+% of the product’s (combined )?Dispatch · by item source/.test(r[7])), plainSrc: items.every((r) => !/^\(/.test(r[1])), ok, orvex: both.some((x) => / \+ /.test(x.src)) }; });
  check('under a product whose items come from more than one Source (Orvex, v2.3) the “items” rows show Daily FC and Dispatch by item Source and add up to the product; their percentage cells are “—” (the fulfillment is never split), their basis starts with the share of the product’s Dispatch and their Source cell reads in words (“No Source”, “Not in the item master”); the rows appear under the product in the TAKWEEN and the Combined blocks; the TAKWEEN population reads “Ledgra”', x44.label === 'TAKWEEN operational (Ledgra)' && x44.orvex && x44.ok && x44.detRows === x44.expectDet && x44.dashes && x44.shares && x44.plainSrc, JSON.stringify(x44));
  // v2.3: a product with both workbook rows and a Meridian proxy shows the proxy as a detail row in the combined block — made so with one temporary workbook row, then removed
  const x44p = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, base = S.rows.find((r) => r.p === 'Lumora' && r.f > 0); if (!base) return { none: true };
    S.rows.push(Object.assign({}, base, { p: 'Celtra', ds: 'test-mt23' })); T2.rebuildIndex(); T2.renderPage(true);
    const C = T2.mtCombined(), x = C.prods.find((y) => y.p === 'Celtra'), row = [...document.querySelectorAll('.mt-cmb tbody tr.mt-det')].map((tr) => [...tr.cells].map((c) => c.textContent)).find((r) => r[0] === 'Celtra · Meridian proxy (supplier-direct)'), want = x && x.tr && x.nq ? (x.px / x.cb.a * 100).toFixed(1) + '% of the product’s combined Dispatch · 1:1 proxy — modeled' : '';
    const out = { both: !!(x && x.tr && x.nq), row: row || null, want, kg: x ? Math.round(x.px).toLocaleString('en-US') : '' };
    S.rows = S.rows.filter((r) => r.ds !== 'test-mt23'); T2.rebuildIndex(); T2.renderPage(true); out.back = !T.S.rows.some((r) => r.ds === 'test-mt23') && !T2.mtCombined().prods.some((y) => y.p === 'Celtra' && y.nq); return out; });
  check('a product with both workbook rows and a Meridian proxy (made so with one temporary workbook row, then removed) shows the proxy as a detail row under it in the combined block, with its KG and its share of the product’s combined Dispatch (v2.3)', !x44p.none && x44p.both && !!x44p.row && x44p.row[1] === 'Trade/Imports (supplier-direct)' && x44p.row[3] === x44p.kg && x44p.row[7] === x44p.want && x44p.back, JSON.stringify(x44p));
  await A.p.click('[data-mtp]'); await sleep(900); const x43t = await A.p.evaluate(() => ({ subs: document.querySelectorAll('.mt-cmb tbody tr.mt-sub').length, pops: document.querySelectorAll('.mt-cmb tbody tr.mt-pop').length, lbl: (document.querySelector('[data-mtp]') || {}).textContent, st: localStorage.getItem('of_mt_prods'), det: document.querySelectorAll('.mt-cmb tbody tr.mt-det').length }));
  await A.p.click('[data-mtp]'); await sleep(900); const x43b = await A.p.evaluate(() => document.querySelectorAll('.mt-cmb tbody tr.mt-sub').length);
  check('“Hide products” folds the product rows away and keeps the three population rows (remembered in this browser); “Show products” brings them back', x43t.subs === 0 && x43t.det === 0 && x43t.pops === 3 && /Show products/.test(x43t.lbl) && x43t.st === '"0"' && x43b === x43.subs, JSON.stringify(x43t));
  const x43n = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, C0 = T2.mtCombined(), only = C0.prods.find((x) => x.tr && !x.nq); if (!only) return { none: true };
    const flipped = []; S.mt.rows.forEach((r) => { if (r.p === only.p && r.kg) { r.kg = -r.kg; flipped.push(r); } }); S.mt.v = (S.mt.v || 0) + 1; T2.renderPage(true);
    const C = T2.mtCombined(), x = C.prods.find((y) => y.p === only.p), sub = [...document.querySelectorAll('.mt-cmb tbody tr.mt-sub')].filter((tr) => tr.cells[0].textContent === only.p).map((tr) => [...tr.cells].map((c) => c.textContent));
    const sumTr = C.prods.reduce((a, y) => a + (y.tr ? y.tr.f : 0), 0), out = { p: only.p, px: Math.round(x.px), trRow: !!x.tr, trPct: x.tr && x.tr.fulfil, cbBasis: sub.length ? sub[sub.length - 1][7] : '', cbTag: sub.length ? sub[sub.length - 1][5] : '', trSum: Math.abs(sumTr - C.tr.f) < 0.5, trNeg: sub.length ? sub[0][2] : '' };
    flipped.forEach((r) => { r.kg = -r.kg; }); S.mt.v = (S.mt.v || 0) + 1; T2.renderPage(true); return out; });
  check('a product whose Meridian credits exceed its sales (made so in the page, then restored) keeps a negative proxy row with no percentage, its combined row stays tagged “(incl. proxy)” as “Proxy only — modeled”, and the Trade product rows still add up to the Trade population row', !x43n.none && x43n.px < 0 && x43n.trRow && x43n.trPct == null && /^−|^-/.test(x43n.trNeg) && x43n.cbBasis === 'Proxy only — modeled' && /incl\. proxy|—/.test(x43n.cbTag) && x43n.trSum, JSON.stringify(x43n));
  // v2.12: Exhibit 1 on the Overview lists the same Trade direct rows, as soon as Meridian data is in, and its tiles do not move
  const x212c = await A.p.evaluate(() => { const rows = [...document.querySelectorAll('.mt-cmb tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent).join(' | ')), i = rows.findIndex((r) => /^Trade direct \(Meridian\)/.test(r)), j = rows.findIndex((r) => /^Combined management/.test(r)); return rows.slice(i + 1, j); });
  const x212b = await exTiles();
  const x212 = await A.p.evaluate(() => { const t = document.querySelector('.exo-trade'), sec = t && t.closest('section'), C = window.__T2.mtCombined(), P = C.prods.filter((x) => x.tr);
    return { inEx1: !!sec && /products at a glance/.test((sec.querySelector('.vt h3') || {}).textContent || ''), head: t ? [...t.querySelectorAll('thead th')].map((h) => h.textContent).join('|') : '', rows: t ? [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((c) => c.textContent).join(' | ')) : [],
      n: P.length, tot: Math.round(C.tr.f), sum: Math.round(P.reduce((a, x) => a + x.tr.f, 0)), note: t ? t.innerText : '' }; });
  // a Trade-only product (Celtra is not in the workbook): Exhibit 1 still shows its Trade row, with a note that the workbook has no rows there
  await A.p.evaluate(() => window.__T2.applyFilters({ p: ['Celtra'] })); await A.p.click('#tabs [data-page="overview"]'); await sleep(1800);
  const x212s = await A.p.evaluate(() => { const t = document.querySelector('.exo-trade'), sec = t && t.closest('section'); return { rows: t ? [...t.querySelectorAll('tbody tr')].map((tr) => tr.cells[0].textContent) : [], note: sec ? (sec.querySelector('.exo-nofc') || {}).textContent || '' : '', tiles: !!document.querySelector('.exo-all') }; });
  await A.p.evaluate(() => window.__T2.applyFilters({ p: [] }));
  await A.p.click('#tabs [data-page="summary"]'); await sleep(1300);
  check('Exhibit 1 on the Overview lists the Trade direct (Meridian) products under its tiles as soon as Meridian data is loaded — Population, Source, Daily FC, Dispatch and CDP KG, Daily and Monthly Fulfillment, Basis — row for row as the Overall Summary’s combined view, with an all-products line; the tiles above are unchanged; a Trade-only product (Celtra) still shows its row', !x212a.trade && x212.inEx1 && x212.head === 'Population|Source|Daily FC KG|Dispatch KG|CDP KG|Daily Fulfillment|Monthly Fulfillment|Basis' && x212.n >= 2 && x212c.length === x212.n && JSON.stringify(x212.rows.slice(0, x212.n)) === JSON.stringify(x212c) && x212.rows.length === x212.n + 1 && new RegExp('all products \\| Trade/Imports \\(supplier-direct\\) \\| ' + x212.tot.toLocaleString('en-US')).test(x212.rows[x212.n]) && x212.tot === x212.sum && /excluded/.test(x212.note) && x212b.tiles === x212a.tiles && x212s.rows.join() === 'Celtra' && /No workbook rows for these slicers/.test(x212s.note) && !x212s.tiles, JSON.stringify({ before: x212a.trade, rows: x212.rows, cmb: x212c, tilesSame: x212b.tiles === x212a.tiles, celtraOnly: x212s }).slice(0, 800));
  await A.p.click('[data-mtv="trade"]'); await sleep(900);
  check('the combined management view adds numerators and denominators (never averages percentages), marks the Trade row “(modeled)” and the combined row “(incl. proxy)”, and leaves the TAKWEEN operational row as the workbook’s', x40c.rows.length === 3 && /includes Trade proxy values/.test(x40c.rows[2][0]) && JSON.stringify(x40c.rows[2].slice(2, 7)) === JSON.stringify(x40c.want) && x40c.rows[0][2] === x40c.nq[0] && x40c.rows[0][5] === x40c.nq[1] && x40c.tr === '100.0% (modeled)', JSON.stringify(x40c));
  await A.p.evaluate(() => { const T = window.__T, R = T.S.rows; R.filter((r) => r.p === 'Lumora' && r.d >= '2026-09-01' && r.d <= '2026-09-30').filter((r, i) => i % 15 === 0).forEach((r) => R.push(Object.assign({}, r, { p: 'Celtra', ds: 'test-mt' }))); window.__T2.rebuildIndex(); });
  const x40o = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, d = T2.mtRows(), dflt = { held: d.filter((r) => r.why === 'overlap' || r.why === 'dupsale').length, sepCeltra: d.filter((r) => r.p === 'Celtra' && r.ym === '2026-09' && r.ok).length, mode: T2.mtOvMode() };
    T.S.settings.mtOverlap = 'month'; const R = T2.mtRows(), o = { ov: R.filter((r) => r.why === 'overlap').map((r) => r.p + '|' + r.ym), months: T2.mtMonthly(R).map((g) => g.ym + '|' + g.p), dflt }; delete T.S.settings.mtOverlap; return o; });
  await A.p.evaluate(() => { const T = window.__T; T.S.rows = T.S.rows.filter((r) => r.ds !== 'test-mt'); window.__T2.rebuildIndex(); });
  const x40ns = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, keep = T.S.im; T.S.im = null; T2.imPrepare(); const R = T2.mtRows(), out = { nosrc: R.filter((r) => r.why === 'nosrc').map((r) => r.p), varnia: R.filter((r) => r.p === 'Varnia' && r.ok).length }; T.S.im = keep; T2.imPrepare(); return out; });
  check('without an item master Source, a product the workbook carries is excluded as “no Source information” and a product it does not (Varnia) still passes', x40ns.nosrc.length > 0 && x40ns.nosrc.every((p) => p === 'Celtra' || p === 'Lumora') && x40ns.varnia > 0, JSON.stringify(x40ns).slice(0, 200));
  check('source ownership (v3.0.3): by default the Meridian direct sales of a product the Compiled Data also carries that month still count (they never pass through Ledgra’s Dispatch, and none of these lines is the same sale); with the v2.0 rule chosen, those September Celtra rows move to the overlap exceptions (counted once, in the operational figures) and October’s stay', x40o.dflt.mode === 'sale' && x40o.dflt.held === 0 && x40o.dflt.sepCeltra > 0 && x40o.ov.length > 0 && x40o.ov.every((k) => k === 'Celtra|2026-09') && x40o.months.indexOf('2026-09|Celtra') < 0 && x40o.months.indexOf('2026-10|Celtra') >= 0, JSON.stringify(x40o).slice(0, 300));
  await A.p.click('#tabs [data-page="data"]'); await sleep(900);
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#mtRec')]); const x40w = XLSX.read(fs.readFileSync(await dl.path())), x40s = (n) => XLSX.utils.sheet_to_json(x40w.Sheets[n], { header: 1, defval: '' });
  const x40mp = x40s('Monthly proxy').slice(1), x40sum = JSON.stringify(x40s('Summary'));
  check('the reconciliation workbook: the monthly proxies as on the screen, every row with its eligibility and reason, the exceptions, the overlap and the import audit, all carrying the 1:1 note and the evidence basis', x40mp.length === x40r.months.length && x40mp.every((r, i) => Math.abs(r[3] - x40r.months[i].kg) < 0.05 && r[3] === r[4] && r[4] === r[5] && r[5] === r[6] && r[7] === '100.0% (modeled)') && x40s('Rows').length - 1 === x40r.n && x40s('Exceptions').length - 1 === x40r.n - x40r.ok && x40sum.indexOf('1:1 reporting assumption') >= 0 && /✓/.test(x40sum) && x40s('Files').length === 2 && x40w.SheetNames.indexOf('Overlap with workbook') >= 0, JSON.stringify({ sheets: x40w.SheetNames, mp: x40mp.length }));
  await A.p.click('#tabs [data-page="summary"]'); await sleep(1200); /* the full report is offered on the report pages */
  await A.p.click('#btnExcel'); await A.p.waitForSelector('.xl'); /* the Excel button opens the options dialog; Download = the full report */
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]); const x40fw = XLSX.read(fs.readFileSync(await dl.path())), x40fs = x40fw.Sheets['Trade direct (Meridian)'];
  await A.p.click('#tabs [data-page="data"]'); await sleep(900);
  check('the full Excel report carries the Trade direct sales on their own sheet, with the note, apart from every TAKWEEN sheet', !!x40fs && /1:1 reporting assumption/.test(JSON.stringify(XLSX.utils.sheet_to_json(x40fs, { header: 1 })[0])), x40fw.SheetNames.slice(-4).join(', '));
  const x43x = x40fw.Sheets['Combined by product (Meridian)'] ? XLSX.utils.sheet_to_json(x40fw.Sheets['Combined by product (Meridian)'], { header: 1 }) : null;
  check('the full Excel report carries the combined view by product on its own sheet (v2.2): Population, Product, Source and the figures, the three “All products” rows and a row per product', !!x43x && x43x[0].join('|') === 'Population|Product|Source|Daily FC KG|Dispatch KG|CDP KG|Daily Fulfillment|Monthly Fulfillment|Basis' && x43x.filter((r) => r[1] === 'All products').length === 3 && x43x.length > 6 && (() => { const all = x43x.filter((r) => r[1] === 'All products'); return typeof all[2][6] === 'number' && all[2][6] > 0 && all[2][6] < 1 && x43x.some((r) => r[0] === 'Combined management' && r[8] === 'Proxy only — modeled') && x43x.some((r) => / items$/.test(String(r[1])) && /% of the product’s (combined )?Dispatch · by item source/.test(String(r[8]))) && all[0][0] === 'TAKWEEN operational (Ledgra)'; })(), JSON.stringify(x43x && x43x.slice(0, 2)));
  await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); const x40again = await A.p.evaluate(() => /imported before/.test((document.querySelector('#modalRoot .modal') || {}).innerText || ''));
  await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1800);
  const x40re = await A.p.evaluate(() => { const T2 = window.__T2, st = T2.mtStats(T2.mtRows()); return { rows: window.__T.S.mt.rows.length, files: window.__T.S.mt.files.length, kg: Math.round(st.okKg * 10) / 10, open: !!document.querySelector('#modalRoot .modal [data-mtk]'), txt: (document.querySelector('#mtPrev') || {}).innerText || '' }; });
  const x40mk = await A.p.evaluate(() => { const hdr = []; document.querySelectorAll('#modalRoot select[data-mtk="date"] option').forEach((o) => { if (o.value !== '') hdr[+o.value] = o.text; }); const sv = JSON.parse(localStorage.getItem(window.__T2.mtMapKey(hdr)) || 'null'); return { unitCol: sv && sv.map && sv.map.unit != null ? hdr[sv.map.unit] : '', unit: sv && sv.unit }; });
  await A.p.click('#modalRoot [data-close]').catch(() => {}); await sleep(300);
  check('a refused re-import leaves the remembered matching alone: the unit column (UOM) and KG stay saved for these headers', x40mk.unitCol === 'UOM' && x40mk.unit === 'KG', JSON.stringify(x40mk));
  check('importing the same file again adds nothing: it is recognised, every row is found already imported, and the import is refused with that reason', x40again && x40re.rows === x40r.n && x40re.files === 1 && Math.abs(x40re.kg - x40r.okKg) < 0.05 && x40re.open && new RegExp('Not imported\\. Nothing to import: every row of this file was already imported \\(' + MTE.rows + ' rows skipped as duplicates\\)').test(x40re.txt), JSON.stringify(x40re).slice(0, 300));
  const x40p = await A.p.evaluate(() => { const T2 = window.__T2, a = T2.dataPayload(), b = T2.scopedPayload({ p: ['Celtra'] }), c = T2.scopedPayload({ rg: ['International Sales'] }), e = T2.scopedPayload({ rg: ['KSA Sales'] }); return { saved: !!(a.mt && a.mt.rows.length === window.__T.S.mt.rows.length), scoped: b.mt ? [...new Set(b.mt.rows.map((r) => r.p))].join(',') : 'none', region: c.mt ? c.mt.rows.length : 0, ksa: e.mt ? e.mt.rows.length : 0, back: window.__T.S.mt.rows.length }; });
  check('saved with the data; a user limited to Celtra carries only Celtra’s Meridian rows in their file; a user limited by region carries the rows of their region (v3.0.3: each row has its channel region, here all KSA) and none of another', x40p.saved && x40p.scoped === 'Celtra' && x40p.region === 0 && x40p.ksa === x40p.back && x40p.back === x40r.n, JSON.stringify(x40p));
  const x40v = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = { p: S.protected, u: S.user, r: S.role, e: S.settings.viewerExport }; S.protected = true; S.user = S.user || { u: 'viewer-test' }; S.role = 'viewer'; S.settings.viewerExport = false;
    let out; try { T2.renderPage(true); out = { load: !!document.getElementById('mtLoad'), del: !!document.getElementById('mtDel'), rec: !!document.getElementById('mtRec'), call: T2.mtXlsx() }; } finally { S.protected = keep.p; S.user = keep.u; S.role = keep.r; if (keep.e === undefined) delete S.settings.viewerExport; else S.settings.viewerExport = keep.e; T2.renderPage(true); } return out; }); await sleep(1000);
  check('a Viewer can neither load nor remove Meridian data, and with export off gets no reconciliation and the export refuses', !x40v.load && !x40v.del && !x40v.rec && x40v.call === false, JSON.stringify(x40v));
  // v2.0.1: the user's own layout has no unit column, and a wrong unit choice once excluded a whole file silently
  const x42dlg = async (file) => { await A.p.evaluate(() => { document.getElementById('mtFile').value = ''; }); await A.p.setInputFiles('#mtFile', [path.join(TMP, file)]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 });
    return A.p.evaluate(() => { const o = {}; document.querySelectorAll('#modalRoot [data-mtk]').forEach((s) => { o[s.getAttribute('data-mtk')] = s.value === '' ? '' : s.options[s.selectedIndex].text; }); return { unit: o.unit, qty: o.qty, sel: document.querySelector('#mtUnit').value, maps: Object.keys(localStorage).filter((k) => /^of_mt_map_/.test(k)).length }; }); };
  const x42prev = async () => { await A.p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(700); return A.p.evaluate(() => (document.querySelector('#mtPrev') || {}).innerText || ''); };
  A.p.once('dialog', (d) => d.accept()); await A.p.click('#mtDel'); await sleep(1500);
  const x42a = await x42dlg('meridian-trade-synthetic-nounit.xlsx'), x42ap = await x42prev();
  await A.p.evaluate(() => { const s = document.querySelector('#modalRoot select[data-mtk="unit"]'), i = [...s.options].findIndex((o) => o.text === 'Currency'); s.value = s.options[i].value; }); const x42bp = await x42prev();
  await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(900); const x42b = await A.p.evaluate(() => ({ open: !!document.querySelector('#modalRoot .modal [data-mtk]'), mt: !!(window.__T.S.mt && window.__T.S.mt.rows.length), txt: (document.querySelector('#mtPrev') || {}).innerText || '', maps: Object.keys(localStorage).filter((k) => /^of_mt_map_/.test(k)).length }));
  await A.p.evaluate(() => { const s = document.querySelector('#modalRoot select[data-mtk="unit"]'); s.value = ''; }); await A.p.selectOption('#mtUnit', 'CTN'); const x42cp = await x42prev();
  // the user's v2.0.0 situation: a remembered wrong unit mapping for these headers — the next load opens with it, the import is refused, and the memory is corrected
  // (the dialog is still open on the no-unit file: the headers and the current matching are read from it, then the wrong unit is planted in the memory)
  const x42hk = await A.p.evaluate(() => { const hdr = []; document.querySelectorAll('#modalRoot select[data-mtk="date"] option').forEach((o) => { if (o.value !== '') hdr[+o.value] = o.text; }); const key = window.__T2.mtMapKey(hdr), map = {}; document.querySelectorAll('#modalRoot [data-mtk]').forEach((s) => { if (s.value !== '') map[s.getAttribute('data-mtk')] = +s.value; }); map.unit = hdr.indexOf('Currency'); localStorage.setItem(key, JSON.stringify({ map, unit: 'KG' })); return key; });
  await A.p.click('#modalRoot [data-close]'); await sleep(300); const x42r1 = await x42dlg('meridian-trade-synthetic-nounit.xlsx');
  await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(900); const x42r2 = await A.p.evaluate((k) => ({ txt: (document.querySelector('#mtPrev') || {}).innerText || '', saved: JSON.parse(localStorage.getItem(k) || 'null') }), x42hk);
  await A.p.click('#modalRoot [data-close]'); await sleep(300); const x42r3 = await x42dlg('meridian-trade-synthetic-nounit.xlsx'); // the dialog stays open for the KG import below
  check('a wrong unit mapping remembered from v2.0.0 opens preselected, is refused on Import with the reason, and is corrected in the memory: the next load opens with the unit left “— not in file —” and KG', x42r1.unit === 'Currency' && /Not imported\. No row passes: the field “Unit of the quantity” points at the column “Currency”/.test(x42r2.txt) && x42r2.saved && x42r2.saved.map.unit == null && x42r2.saved.unit === 'KG' && x42r3.unit === '' && x42r3.sel === 'KG', JSON.stringify({ r1: x42r1.unit, r3: x42r3.unit, saved: x42r2.saved && x42r2.saved.unit }));
  await A.p.selectOption('#mtUnit', 'KG'); await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2200);
  const x42d = await A.p.evaluate(() => { const T2 = window.__T2, R = T2.mtRows(), st = T2.mtStats(R), M = window.__T.S.mt; return { n: R.length, ok: st.ok, ex: Object.keys(st.ex).sort().join(','), card: (document.querySelector('section:has(#mtDel)') || {}).innerText || '', files: M ? M.files.map((f) => f.name + ':' + f.rows + '/' + f.dup).join(' ') : 'no mt' }; });
  check('your layout (no unit column) matches by itself with the unit left “— not in file —” and KG chosen, and every KG row passes the preview', x42a.unit === '' && x42a.qty === 'Weight' && x42a.sel === 'KG' && new RegExp('^' + (MTE.rows - MTE.excluded.date - MTE.excluded.zero - MTE.excluded.cust) + ' rows pass').test(x42ap.replace(/,/g, '')) /* the preview is before source ownership: the TAKWEEN line is set aside after the import */, JSON.stringify({ x42a, head: x42ap.slice(0, 60) }));
  check('a matching under which no row passes is stopped and explained: the unit field pointed at Currency names the column and its values and says what to change; the import is refused, nothing is stored and the wrong matching is not remembered', /Stopped\. No row passes: the field “Unit of the quantity” points at the column “Currency”, whose values \(‘SAR’\) are not units/.test(x42bp) && x42b.open && !x42b.mt && /Not imported/.test(x42b.txt) && x42b.maps === x42a.maps /* no new remembered matching for this file's headers */, JSON.stringify({ head: x42bp.slice(0, 160), x42b: Object.assign({}, x42b, { txt: x42b.txt.slice(0, 60) }) }));
  check('choosing Cartons as the unit is stopped the same way, with the reason in words', /Stopped\. No row passes: you chose Cartons as the unit, and no conversion to KG is known/.test(x42cp), x42cp.slice(0, 160));
  check('with KG chosen the file imports; the two synthetic carton lines count as KG because the file has no unit column (as in your layout)', x42d.n === MTE.imported && x42d.ok === MTE.noUnitEligibleRows && x42d.ex === 'cust,date,takween,zero', JSON.stringify({ n: x42d.n, ok: x42d.ok, ex: x42d.ex, files: x42d.files }));
  A.p.once('dialog', (d) => d.accept()); await A.p.click('#mtDel'); await sleep(1500);
  await A.p.evaluate(() => { document.getElementById('mtFile').value = ''; }); await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2200);
  const x42e = await A.p.evaluate(() => { const M = window.__T.S.mt, T2 = window.__T2, s = T2.mtStats(T2.mtRows()); return { card: (document.querySelector('section:has(#mtDel)') || {}).innerText || '', n: s.rows, ex: Object.keys(s.ex).join(','), files: M ? M.files.map((f) => f.name + ':' + f.rows + '/' + f.dup).join(' ') : 'no mt', unitSel: 'n/a' }; });
  check('an excluded unit names its value on the Data page (“Unit is not KG (no conversion known): ‘CTN’”)', /Unit is not KG \(no conversion known\): ‘CTN’ 2/.test(x42e.card), JSON.stringify({ n: x42e.n, ex: x42e.ex, files: x42e.files, unitLine: (x42e.card.replace(/\s+/g, ' ').match(/Unit is not KG[^.]*/) || [''])[0] }));
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"admin"'); window.__T2.applyFilters({ from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="committee"]'); await sleep(3200);
  const x40cm = await A.p.evaluate(() => { const R = window.__T2.cmReview(window.__T.slice()); return { open: R.V.open.join(' '), sk: R.M.skp.findings.map((f) => f.tag).join(','), verified: /verified dispatch/.test(R.M.skp.findings.map((f) => f.text).join(' ')) }; });
  check('the Committee keeps the Trade proxy apart: it names it as a 1:1 reporting assumption, never as verified dispatch', /shown apart, on the Overall Summary, as a 1:1 reporting proxy: it is not verified dispatch/.test(x40cm.open), JSON.stringify(x40cm).slice(0, 300));
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await A.p.click('#tabs [data-page="data"]'); await sleep(900);
  A.p.once('dialog', (d) => d.accept()); await A.p.click('#mtDel'); await sleep(1500);
  const x40k2 = await x40kpi(); await A.p.click('#tabs [data-page="summary"]'); await sleep(1300); const x40s2 = await x40sec('^Trade direct sales');
  check('removing the Meridian data restores exactly the TAKWEEN-only figures, and the Overall Summary waits for Meridian data again', x40k2 === x40k0 && /Awaiting Meridian sample data\/mapping/.test(x40s2), x40k2 === x40k0 ? 'identical' : 'differs');
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; T.S.im = window.__x40Im ? JSON.parse(window.__x40Im) : null; T2.imPrepare(); T2.rebuildIndex(); localStorage.removeItem('of_pv'); localStorage.removeItem('of_mt_view'); T2.applyFilters({ from: '', to: '' }); }); await sleep(800);

  console.log('\n2zb2. v2.13 — Trade / Imports — Other Species (Meridian Direct) in the email: the section, its as-of date, every case and every output');
  {
    const TITLE = 'Trade / Imports — Other Species (Meridian Direct)', LEAD = 'Since these species are dispatched directly from Meridian, the figures below are taken directly from Meridian Sales data received from the Sales Business Analyst team, updated as of ';
    const F0 = { p: [], c: [], ch: [], s: [], rg: [], dp: [], g: [], bp: [], sku: [], xs: [], from: '', to: '' };
    const filt = (f) => A.p.evaluate((x) => window.__T2.applyFilters(x), Object.assign({}, F0, f || {}));
    // synthetic fixture rows on the imported template row (invented values); the imported rows are kept and put back
    const mtFix = (rows) => A.p.evaluate((rs) => { const S = window.__T.S, t = (window.__mtKeep || S.mt.rows).find((r) => !r.bad); if (!window.__mtKeep) window.__mtKeep = S.mt.rows;
      S.mt.rows = rs.map((x, i) => Object.assign({}, t, { h: 'fx' + i, bad: undefined, ym: (x.d || x.ym || '').slice(0, 7) }, x)); S.mt.v = (S.mt.v || 0) + 1; return S.mt.rows.length; }, rows);
    const mtBack = () => A.p.evaluate(() => { const S = window.__T.S; if (window.__mtKeep) { S.mt.rows = window.__mtKeep; delete window.__mtKeep; } S.mt.v = (S.mt.v || 0) + 1; });
    // the Meridian section above ends by removing its data: load the item master with Source and the synthetic Meridian file again, and put both back as found at the end
    await A.p.evaluate(() => { window.__v213Im = window.__T.S.im ? JSON.stringify(window.__T.S.im) : null; });
    await loadFiles(A.p, [path.join(TMP, 'item-master-source-synthetic.csv')]); await sleep(800);
    await A.p.click('#tabs [data-page="data"]'); await sleep(900); await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 });
    await A.p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(800); await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1500);
    const chs = await A.p.evaluate(() => [...new Set(window.__T.S.rows.map((r) => r.ch))].filter(Boolean).sort());
    // the builder, opened as a person does, on the Short daily preset, without the page pictures (they only slow the outputs)
    const ebOpen = async () => { await A.p.click('#tabs [data-page="overview"]'); await sleep(900); await A.p.click('#btnEmail'); await A.p.waitForSelector('#ebPrev'); await sleep(600);
      await A.p.click('input[name="ebPre"][value="short"]'); await sleep(600);
      await A.p.evaluate(() => { document.querySelectorAll('#modalRoot input[data-eb^="v_"]').forEach((i) => { if (i.checked) i.click(); }); }); await sleep(500); };
    const ebClose = async () => { await A.p.keyboard.press('Escape'); await sleep(300); };
    const secOf = (t) => { const i = t.indexOf(TITLE); if (i < 0) return ''; return t.slice(i).split(/\n\s*(?:Dashboard views are below|Regards,|Focus points)/)[0].trim(); };
    const ebRead = () => A.p.evaluate(() => { const L = window.__ebLast(); return { mt: L.res.meridian || null, text: document.getElementById('ebPrev').innerText, warn: L.res.warnings.map((w) => w.text), tick: !!(document.querySelector('#modalRoot input[data-eb="n_meridian"]') || {}).checked }; });
    const facts = (t) => { const s = secOf(t), a = (s.match(/updated as of ([^.\n]+)\./) || [])[1] || (/No Meridian direct sales for the selected period\./.test(s) ? 'NONE' : /not available/.test(s) ? 'NA' : '?');
      return a + '|' + [...s.matchAll(/([A-Za-z][A-Za-z ]*): (−?-?[\d,]+) KG/g)].map((m) => m[1].trim() + '=' + m[2]).join('|') + (/Modeled 1:1/.test(s) ? '|modeled' : ''); };
    const one = async (f) => { await filt(f); await ebOpen(); const r = await ebRead(); await ebClose(); return Object.assign(r, { sec: secOf(r.text), f: facts(r.text) }); };

    // the formatter (unit level) and the date reader under the import
    const fmt = await A.p.evaluate(() => { const T2 = window.__T2, d = T2.ebLongDate, iso = T2.toISO || window.__T.toISO; return { a: ['2026-11-06', '2026-01-01', '2024-02-29', '2026-10-31', '2026-02-29', '2026-13-01', '2026-11-6', '', null].map((x) => d(x)), b: iso ? ['2026-11-06T23:30:00Z', '2026-11-06T00:15:00+14:00', '6-Nov-2026', '06/11/2026'].map((x) => iso(x)) : null }; });
    check('formatter: “6 November 2026”, day without zero, full month, four-digit year; a 29 February only in a leap year; a bad date is refused; an import date with a time and a zone keeps its calendar day', JSON.stringify(fmt.a) === JSON.stringify(['6 November 2026', '1 January 2026', '29 February 2024', '31 October 2026', null, null, null, null, null]) && (!fmt.b || fmt.b.every((x) => x === '2026-11-06')), JSON.stringify(fmt));

    // the real imported synthetic Meridian file: the section in the default email, its rows and its date
    const r0 = await one({});
    const exp0 = await A.p.evaluate(() => { const c = window.__T2.ebCtx(), to = window.__T.S.f.to || (c.asOf.slice(0, 8) + String(new Date(Date.UTC(+c.asOf.slice(0, 4), +c.asOf.slice(5, 7), 0)).getUTCDate()).padStart(2, '0')); /* v3.0.4: the chosen end, or else the report month's last day */
      const R = window.__T2.mtRows().filter((r) => r.ok && r.d >= c.from && r.d <= to && r.p !== 'Orvex' && r.p !== 'Lumora'), G = {}; R.forEach((r) => { G[r.p] = (G[r.p] || 0) + r.kg; }); return { from: c.from, to, last: R.map((r) => r.d).sort().pop(), G, n: R.length }; });
    const fmtK = (v) => Math.round(v).toLocaleString('en-US');
    check('the section is in the default email once Meridian sales are loaded (its tick on): the title, the exact sentence with the as-of date in bold, each other species with its actual Meridian KG, the total, and the Modeled 1:1 line apart', r0.tick && r0.mt && r0.mt.state === 'ok' && r0.sec.startsWith(TITLE) && r0.sec.indexOf(LEAD + r0.mt.asOfText + '.') > 0 && Object.keys(exp0.G).every((p) => r0.sec.indexOf(p + ': ' + fmtK(exp0.G[p]) + ' KG actual Meridian sales') >= 0) && /Total: [\d,]+ KG/.test(r0.sec) && /Modeled 1:1 — not an operational KPI/.test(r0.sec) && !/Orvex|Lumora/.test(r0.sec), JSON.stringify({ sec: r0.sec.slice(0, 400), exp0 }));
    check('meridian_as_of_date is the latest invoice date among the rows that count, inside the email’s own window (its start to the chosen end date, or else the report month’s last day — v3.0.4; Meridian reports on its own days, not to Ledgra’s as-of day) — not today, not the import', r0.mt.asOf === exp0.last && r0.mt.asOfText === (await A.p.evaluate((d) => window.__T2.ebLongDate(d), exp0.last)) && r0.mt.rows.length === exp0.n && r0.mt.rows.every((x) => x.d >= exp0.from && x.d <= exp0.to), JSON.stringify({ asOf: r0.mt.asOf, last: exp0.last, window: [exp0.from, exp0.to] }));
    check('a Meridian row with a missing or invalid invoice date is left out and counted in a warning', r0.mt.undated >= 1 && r0.warn.some((w) => /missing or invalid invoice date and (is|are) left out of the Meridian section/.test(w)), JSON.stringify({ undated: r0.mt.undated }));

    // every output carries the same figures and date: preview, copy (HTML and plain text), .eml and .docx
    await filt({}); await ebOpen();
    await A.p.evaluate(() => { window.__clip = null; Object.defineProperty(navigator.clipboard, 'write', { configurable: true, value: (items) => Promise.all(items.map((it) => Promise.all(it.types.map((t) => it.getType(t).then((b) => b.text()).then((x) => [t, x]))))).then((r) => { window.__clip = Object.fromEntries(r.flat()); }) }); });
    const prev = (await ebRead()).text;
    await A.p.click('#modalRoot .mfoot button:has-text("Copy for email")'); await A.p.waitForFunction(() => window.__clip, null, { timeout: 30000 });
    const clip = await A.p.evaluate(() => window.__clip);
    const [emlD] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .mfoot button:has-text("Open in Outlook (.eml)")')]);
    const eml = fs.readFileSync(await emlD.path(), 'utf8'), emlHtml = Buffer.from((eml.split('Content-Transfer-Encoding: base64\r\n\r\n')[1] || '').split('\r\n--')[0].replace(/\r\n/g, ''), 'base64').toString('utf8');
    const [docD] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .mfoot button:has-text("Download Word")')]);
    const cfb = XLSX.CFB.read(fs.readFileSync(await docD.path()), { type: 'buffer' }), dxi = cfb.FullPaths.findIndex((q) => /word\/document\.xml$/.test(q)), docXml = dxi >= 0 ? Buffer.from(cfb.FileIndex[dxi].content).toString('utf8') : 'paths: ' + cfb.FullPaths.join(',');
    await ebClose();
    const untag = (h) => h.replace(/<\/(p|li|h\d|div|tr)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, '’').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
    const docTxt = docXml.split('</w:p>').map((pp) => (pp.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join('')).join('\n').replace(/&amp;/g, '&');
    const V = { preview: facts(prev), copyHtml: facts(untag(clip['text/html'] || '')), copyText: facts(clip['text/plain'] || ''), eml: facts(untag(emlHtml)), docx: facts(docTxt) };
    check('every output of one draft carries the same Meridian figures and as-of date: the preview, the copy (HTML and plain text), the Outlook .eml and the Word .docx', Object.values(V).every((x) => x === V.preview) && V.preview === r0.f && !/\?/.test(V.preview.split('|')[0]), JSON.stringify(V));

    // the KPI figures do not move: the headline with and without the section
    const hl = await A.p.evaluate(() => { const c = window.__T2.ebCtx(); return JSON.stringify([c.tot.a, c.tot.f, c.tot.cdp, c.tot.fulfil, c.tot.attain]); });
    await filt({}); await ebOpen(); const withS = (await ebRead()).text.split(TITLE)[0]; await A.p.click('#modalRoot input[data-eb="n_meridian"]'); await sleep(600); const r1 = await ebRead(); await ebClose();
    check('the tick takes the section out and leaves every other line of the email as it was; the email’s KPI totals are the dashboard’s, Meridian outside them', r1.text.indexOf(TITLE) < 0 && r1.text.indexOf(withS.trim().slice(0, 300)) === 0 && hl === (await A.p.evaluate(() => { const T = window.__T, c = window.__T2.ebCtx(), m = T.agg(c.rows); return JSON.stringify([m.a, m.f, m.cdp, m.fulfil, m.attain]); })), withS.length + ' chars before the section');

    // re-importing the same Meridian file: refused, the same figures and the same date
    await A.p.click('#tabs [data-page="data"]'); await sleep(900); await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal', { timeout: 30000 }); await sleep(600);
    await A.p.click('#modalRoot .mfoot button:has-text("Preview")').catch(() => {}); await sleep(600); await A.p.click('#modalRoot .mfoot .btn.pri').catch(() => {}); await sleep(900); await A.p.keyboard.press('Escape').catch(() => {}); await sleep(400);
    const rr = await one({});
    check('re-importing the same Meridian file adds nothing: the same figures and the same as-of date', rr.f === r0.f && rr.mt.asOf === r0.mt.asOf, JSON.stringify({ before: r0.f, after: rr.f }));

    // the cases (synthetic fixture rows on the template row; hand-computed expectations)
    const [CH1, CH2] = [chs[0], chs[1] || chs[0]];
    await mtFix([{ p: 'Celtra', d: '2026-09-01', kg: 100, ch: CH1 }, { p: 'Celtra', d: '2026-09-06', kg: 50.4, ch: CH1 }, { p: 'Varnia', d: '2026-09-04', kg: 70, ch: CH2 }, { p: 'Varnia', d: '2026-09-04', kg: 70, ch: CH2 }, /* the same line twice in a file: both kept, as the import keeps them */
      { p: 'Varnia', d: '2026-09-05', kg: -20, ch: CH2 }, /* a credit, netted */ { p: 'Celtra', d: '2026-09-12', kg: 999, ch: CH1 }, /* after the report window */
      { p: 'Orvex', d: '2026-09-06', kg: 500, ch: CH1 }, { p: 'Lumora', d: '2026-09-06', kg: 400, ch: CH1 }, /* never in this section */
      { p: 'Pangasius', d: '', ym: '', kg: 30, ch: CH1, bad: 'date' } /* no valid date */]);
    const c1 = await one({ from: '2026-09-01', to: '2026-09-09' });
    check('case 1 — Meridian rows run to 6 September, the report to 9 September: “updated as of 6 September 2026”; Celtra 150 KG, Varnia 70 + 70 − 20 = 120 KG (the duplicate line kept, the credit netted), total 270 KG; Orvex and Lumora rows stay out', c1.mt.asOfText === '6 September 2026' && c1.f === '6 September 2026|Celtra=150|Varnia=120|Total=270|modeled' && !/Orvex|Lumora|Pangasius/.test(c1.sec) && c1.mt.undated === 1, JSON.stringify({ f: c1.f, undated: c1.mt.undated }));
    const c1ch = await one({ from: '2026-09-01', to: '2026-09-09', ch: [CH2] });
    check('case 3 — a slicer that leaves the newest invoice out: the date is the latest remaining one (channel ' + CH2 + ': Varnia only, 5 September)', CH1 !== CH2 ? c1ch.mt.asOfText === '5 September 2026' && c1ch.f === '5 September 2026|Varnia=120|modeled' : true, JSON.stringify({ f: c1ch.f, channels: [CH1, CH2] }));
    const c6 = await one({ from: '2026-09-07', to: '2026-09-11' });
    check('case 6 — no eligible Meridian rows in the window: only “No Meridian direct sales for the selected period.”, no as-of sentence', c6.mt.state === 'none' && c6.sec === TITLE + '\n\nNo Meridian direct sales for the selected period.' && c6.sec.indexOf('updated as of') < 0, JSON.stringify(c6.sec));
    const cna = await one({ from: '2026-09-01', to: '2026-09-09', sku: [await A.p.evaluate(() => window.__T.S.rows.find((r) => r.sku && r.sku !== '(none)').sku)] }), cnr = await one({ from: '2026-09-01', to: '2026-09-09', rg: ['KSA Sales'] }), cn0 = await one({ from: '2026-09-01', to: '2026-09-09' });
    check('a SKU slicer: “not available” and no figures (the Meridian item codes are not Ledgra’s); a region slicer (v3.0.3): the rows carry their channel region, so KSA Sales gives the same figures and date as no region filter', cna.mt.state === 'na' && /not available with a SKU filter/.test(cna.sec) && cna.sec.indexOf('updated as of') < 0 && cnr.mt.state === 'ok' && cnr.f === cn0.f, JSON.stringify({ sku: cna.sec.slice(0, 160), rg: cnr.f, all: cn0.f }));
    // v3.0.10 (found by the user: the email said "not available with a region filter" while the dashboard showed the figures):
    // with rows imported before v3.0.3 among them, a region slicer keeps the rows that carry their region, as the dashboard does
    await mtFix([{ p: 'Celtra', d: '2026-09-03', kg: 100, x3: 1, crg: 'KSA Sales' }, { p: 'Celtra', d: '2026-09-04', kg: 7, x3: 1, crg: 'International Sales' }, { p: 'Varnia', d: '2026-09-04', kg: 50, x3: undefined, crg: undefined }]);
    const cmx = await one({ from: '2026-09-01', to: '2026-09-09', rg: ['KSA Sales'] }), cm0 = await one({ from: '2026-09-01', to: '2026-09-09' });
    check('v3.0.10 — older Meridian rows among them and a region slicer: the section shows the rows that carry KSA Sales (Celtra 100 KG), not “not available”; the builder warns that 1 older line is left out; without the slicer all three count', cmx.mt.state === 'ok' && /Celtra=100/.test(cmx.f) && !/Varnia/.test(cmx.f) && !/not available/.test(cmx.sec) && cmx.warn.some((w) => /1 Meridian line was imported before v3\.0\.3/.test(w)) && /Celtra=107/.test(cm0.f) && /Varnia=50/.test(cm0.f) && !cm0.warn.some((w) => /before v3\.0\.3/.test(w)), JSON.stringify({ rg: cmx.f, all: cm0.f, warn: cmx.warn.filter((w) => /v3\.0\.3/.test(w)) }));
    await mtFix([{ p: 'Celtra', d: '2026-08-28', kg: 10 }, { p: 'Celtra', d: '2026-08-31', kg: 20 }, { p: 'Varnia', d: '2026-09-02', kg: 30 }, { p: 'Varnia', d: '2026-09-03', kg: 40 }, { p: 'Varnia', d: '2026-09-04', kg: 99 }]);
    const c2 = await one({ from: '2026-08-28', to: '2026-09-03' });
    check('case 2 — the rows cross a month boundary (28 August to 3 September): “updated as of 3 September 2026”, Celtra 30 KG, Varnia 70 KG', c2.mt.asOfText === '3 September 2026' && c2.f === '3 September 2026|Varnia=70|Celtra=30|Total=100|modeled', JSON.stringify({ f: c2.f, window: c2.mt && [c2.mt.rows.map((x) => x.d).sort()[0]] }));
    await mtFix([{ p: 'Celtra', d: '', ym: '2026-09', kg: 300 }, { p: 'Varnia', d: '', ym: '2026-09', kg: 200 }]);
    const c5 = await one({ from: '2026-09-01', to: '2026-09-09' });
    check('case 5 — month-only figures with no day cutoff: the monthly figures, and “Meridian Sales reporting date unavailable” in place of the date', c5.mt.asOfText === 'Meridian Sales reporting date unavailable' && c5.f === 'Meridian Sales reporting date unavailable|Celtra=300|Varnia=200|Total=500|modeled', JSON.stringify(c5.f));
    // overlap with the workbook: a product-month the Compiled Data carries is counted there, not here (one temporary workbook row, then removed)
    await mtFix([{ p: 'Celtra', d: '2026-09-03', kg: 40 }, { p: 'Varnia', d: '2026-09-02', kg: 25 }]);
    await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, t = S.rows.find((r) => r.k === 'a'); S.rows.push(Object.assign({}, t, { p: 'Celtra', sku: 'v213-celtra', desc: 'Synthetic Celtra line', d: '2026-09-02', a: 5, v: 5, w: 5, ds: 'test-v213', _f: undefined })); /* v3.0.8: its own item code — the item master wins over a copied orvex code */ T2.rebuildIndex(); });
    const cov2 = await one({ from: '2026-09-01', to: '2026-09-09' }); /* v3.0.3 default: Meridian direct sales never pass through Ledgra's Dispatch, so they count */
    await A.p.evaluate(() => { window.__T.S.settings.mtOverlap = 'month'; }); const cov = await one({ from: '2026-09-01', to: '2026-09-09' }); await A.p.evaluate(() => { delete window.__T.S.settings.mtOverlap; });
    await A.p.evaluate(() => { const T = window.__T, S = T.S, m = S.mt.rows.find((r) => r.p === 'Celtra'), t = S.rows.find((r) => r.k === 'a'); S.rows.push(Object.assign({}, t, { p: 'Celtra', sku: 'v303-celtra', desc: 'Synthetic Celtra line', d: m.d, bp: m.bp, a: m.kg, v: m.kg, w: m.kg, ds: 'test-v303s', _f: undefined })); window.__T2.rebuildIndex(); });
    const cov3 = await one({ from: '2026-09-01', to: '2026-09-09' });
    await A.p.evaluate(() => { const T = window.__T, S = T.S; S.rows = S.rows.filter((r) => r.ds !== 'test-v213' && r.ds !== 'test-v303s'); window.__T2.rebuildIndex(); });
    check('the workbook carries Celtra in September (v3.0.3): by default the Meridian Celtra line still counts (Celtra 40 + Varnia 25, as of 3 September); with the v2.0 rule chosen it is counted in the operational figures only (Varnia alone, as of 2 September); and when Ledgra’s Dispatch has the very same sale (product, day, customer code, KG) it is held back under the default too', cov2.f === '3 September 2026|Celtra=40|Varnia=25|Total=65|modeled' && cov.f === '2 September 2026|Varnia=25|modeled' && cov3.f === '2 September 2026|Varnia=25|modeled', JSON.stringify({ dflt: cov2.f, month: cov.f, same: cov3.f }));
    // a restricted role: the rows a user limited to Varnia carries in their file; a region-limited user carries none
    await mtFix([{ p: 'Celtra', d: '2026-09-08', kg: 11 }, { p: 'Varnia', d: '2026-09-03', kg: 22 }, { p: 'Varnia', d: '2026-09-05', kg: 33 }]);
    const sc = await A.p.evaluate(() => { const T2 = window.__T2, a = T2.scopedPayload({ p: ['Varnia'] }), b = T2.scopedPayload({ rg: ['KSA'] }); return { a: a.mt ? a.mt.rows : [], b: b.mt ? b.mt.rows.length : 0 }; });
    await A.p.evaluate((rows) => { const S = window.__T.S; S.mt.rows = rows; S.mt.v = (S.mt.v || 0) + 1; }, sc.a);
    const crole = await one({ from: '2026-09-01', to: '2026-09-09' });
    check('a restricted role: with only the rows a Varnia-limited user’s file carries, the date comes from those rows (5 September, not Celtra’s 8 September); a region-limited user’s file carries no Meridian rows', crole.f === '5 September 2026|Varnia=55|modeled' && sc.b === 0, JSON.stringify({ f: crole.f, regionRows: sc.b }));
    await mtBack(); await filt({});
    await A.p.click('#tabs [data-page="data"]'); await sleep(900); A.p.once('dialog', (d) => d.accept()); await A.p.click('#mtDel'); await sleep(1500);
    await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; T.S.im = window.__v213Im ? JSON.parse(window.__v213Im) : null; T2.imPrepare(); T2.rebuildIndex(); T2.applyFilters({ from: '', to: '' }); }); await sleep(800);
    check('no console errors in the Meridian email checks', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  }
  // the timezone edge: the same email in browsers at UTC−10 and UTC+14 shows the same as-of date
  {
    const tzs = {};
    for (const tz of ['Pacific/Honolulu', 'Pacific/Kiritimati']) {
      const Z = await open(browser, url, { timezoneId: tz }); await loadFiles(Z.p, [XL]);
      await Z.p.click('#tabs [data-page="data"]'); await sleep(900); await Z.p.setInputFiles('#mtFile', [MTX]); await Z.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 });
      await Z.p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(800); await Z.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1500);
      await Z.p.evaluate(() => { const S = window.__T.S, t = S.mt.rows.find((r) => !r.bad); S.mt.rows = [Object.assign({}, t, { h: 'tz1', p: 'Varnia', d: '2026-09-06', ym: '2026-09', kg: 12, bad: undefined })]; S.mt.v = (S.mt.v || 0) + 1; window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-09' }); });
      await Z.p.click('#tabs [data-page="overview"]'); await sleep(900); await Z.p.click('#btnEmail'); await Z.p.waitForSelector('#ebPrev'); await sleep(600); await Z.p.click('input[name="ebPre"][value="short"]'); await sleep(800);
      tzs[tz] = await Z.p.evaluate(() => ({ asOf: (window.__ebLast().res.meridian || {}).asOfText, iso: (window.__T2.toISO || window.__T.toISO)('2026-09-06T23:30:00Z'), tz: Intl.DateTimeFormat().resolvedOptions().timeZone }));
      await Z.ctx.close();
    }
    check('timezone: in browsers at UTC−10 and UTC+14 a row dated 6 September reads “6 September 2026”, and an import date “2026-09-06T23:30:00Z” stays 6 September', Object.values(tzs).every((x) => x.asOf === '6 September 2026' && x.iso === '2026-09-06'), JSON.stringify(tzs));
  }

  console.log('\n2zc. v2.0 — Floor Balance / Off-Forecast Order: four sub-codes set by hand per dispatch line');
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"admin"'); localStorage.setItem('of_rc_view', '"lines"'); window.__T2.applyFilters({ from: '2026-09-13', to: '2026-09-24' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="rca"]'); await sleep(3000);
  const x41a = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), R = T2.rcSlice(sl), i = D.rc.findIndex((x) => x.side === 'over' && x.k === 'floor'), kg0 = D.rc[i].kg, L = T2.ofLines(sl); T2.rccOpen(i);
    const box = document.querySelector('#modalRoot .of-box'), sel = box && box.querySelector('select[data-ofk]'), K = (v) => Math.round(v).toLocaleString('en-US');
    return { i, kg0, over: R.over, n: L.length, sum: L.reduce((a, l) => a + l.kg, 0), opts: sel ? [...sel.options].map((o) => o.text) : [], rows: box ? box.querySelectorAll('tbody tr').length : 0, txt: box ? box.querySelector('.of-sum').innerText : '', key: sel ? sel.getAttribute('data-ofk') : '', note: box ? box.querySelector('.vnote').textContent : '', both: box ? box.querySelector('.vnote').textContent.indexOf(K(L.reduce((a, l) => a + l.kg, 0)) + ' KG') >= 0 && box.querySelector('.vnote').textContent.indexOf(K(kg0) + ' KG of that is in the Fulfillment delta') >= 0 : false }; });
  check('the Floor Balance / Off-Forecast Order card lists every dispatch line with no Daily FC behind it (together the matching’s off-forecast KG) with a sub-code each — Floor balance cleared, Spot sale from stock, Backlog released after production / QC, VAP / special B2B order — every line starting as “Sub-code not set”, and says how much of that KG is in the delta as this code', x41a.i >= 0 && x41a.n > 0 && Math.abs(x41a.sum - x41a.over) < 0.5 && x41a.kg0 <= x41a.sum + 0.5 && x41a.both && JSON.stringify(x41a.opts) === JSON.stringify(['Sub-code not set', 'Floor balance cleared', 'Spot sale from stock', 'Backlog released after production / QC', 'VAP / special B2B order']) && x41a.rows === Math.min(40, x41a.n) && /^Sub-code not set/.test(x41a.txt), JSON.stringify(x41a).slice(0, 400));
  await A.p.selectOption('#modalRoot select[data-ofk]', 'spot'); await sleep(900);
  const x41b = await A.p.evaluate((k) => { const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), x = D.rc.find((r) => r.side === 'over' && r.k === 'floor'), L = T2.ofLines(sl), Z = T2.ofSplit(L), line = L.find((l) => l.key === k);
    return { saved: (T2.suStore().notes[k] || {}).sub, spot: Z.by.spot, line: line && line.kg, kg: x.kg, txt: document.querySelector('#modalRoot .of-sum').innerText, payload: ((T2.dataPayload().standup || {}).notes || {})[k] }; }, x41a.key);
  check('a sub-code set on a line is saved with the stand-up (and in the file), splits the code’s KG without changing it, and shows in the card at once', x41b.saved === 'spot' && Math.abs(x41b.spot - x41b.line) < 0.01 && Math.abs(x41b.kg - x41a.kg0) < 0.01 && /Spot sale from stock/.test(x41b.txt) && x41b.payload && x41b.payload.sub === 'spot', JSON.stringify(x41b).slice(0, 300));
  await A.p.click('#modalRoot [data-close]'); await sleep(300);
  const x41v = await A.p.evaluate((k) => { const T = window.__T, T2 = window.__T2, S = T.S, keep = [S.protected, S.user, S.role]; S.protected = true; S.user = 'viewer.test'; S.role = 'viewer'; let out;
    try { const D = T2.fdCalc(T.slice()), i = D.rc.findIndex((x) => x.side === 'over' && x.k === 'floor'); T2.rccOpen(i); const box = document.querySelector('#modalRoot .of-box'); out = { sel: box ? box.querySelectorAll('select').length : -1, txt: box ? box.innerText : '', can: T2.ofSet(k, 'vap') }; }
    finally { S.protected = keep[0]; S.user = keep[1]; S.role = keep[2]; } return out; }, x41a.key); await A.p.click('#modalRoot [data-close]').catch(() => {}); await sleep(300);
  check('a Viewer reads the sub-codes (“Spot sale from stock”) but cannot change them', x41v.sel === 0 && /Spot sale from stock/.test(x41v.txt) && x41v.can === false, JSON.stringify(x41v).slice(0, 200));
  await A.p.evaluate((k) => { window.__T2.ofSet(k, ''); localStorage.removeItem('of_pv'); localStorage.removeItem('of_rc_view'); window.__T2.applyFilters({ from: '', to: '' }); }, x41a.key); await sleep(600);

  console.log('\n2zd. v2.5 — the Executive Brief (one screen, 30 seconds) and the Weekly Board removed');
  await A.p.evaluate(() => { const S = window.__T.S; window.__xbKeep = JSON.stringify({ sales: S.sales, budget: S.budget, ds: S.datasets, im: S.im }); localStorage.setItem('of_pv', '"admin"'); window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); });
  const xbTabs = await A.p.evaluate(() => [...document.querySelectorAll('#tabs button')].map((b) => b.getAttribute('data-page')));
  check('the Executive Brief is a tab right after the Overview, the Weekly Board tab is gone, and the Overview stays first', xbTabs[0] === 'overview' && xbTabs[1] === 'brief' && !xbTabs.includes('board'), xbTabs.slice(0, 5).join(','));
  await loadFiles(A.p, [path.join(TMP, 'item-master-source-synthetic.csv')]); await sleep(1200);
  await A.p.evaluate(() => { const S = window.__T.S; S.sales = []; S.budget = []; S.datasets = S.datasets.filter((d) => d.type !== 'sales' && d.type !== 'budget'); });
  await A.p.click('#tabs [data-page="brief"]'); await sleep(1200);
  const xbTxt = () => A.p.evaluate(() => document.querySelector('#page').innerText);
  const xb0 = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), m = T.agg(sl.rows), o = T2.xbData(sl), K = {}; document.querySelectorAll('.xb-kpis .kpi').forEach((c) => { K[c.querySelector('.k').textContent] = c.querySelector('.val').textContent; });
    const by = (re) => { const R = sl.rows.filter((r) => re.test(r.p)); return R.length ? T.agg(R) : null; }, sh = by(/^Orvex$/), ba = by(/^Lumora$/), sx = (k) => { const R = sl.rows.filter((r) => r.p === 'Orvex' && r.xs === k); return R.length ? T.agg(R).fulfil : null; };
    const E = T2.exData(sl), P = (n) => o.prods.find((x) => x.name === n), card = (lab) => { const c = [...document.querySelectorAll('.xb-p')].find((x) => x.querySelector('.kpi .d') && x.querySelector('.kpi .d').textContent.startsWith(lab)); return c ? c.querySelector('.val').textContent : null; };
    const pxs = [...document.querySelectorAll('.xb-px span')].map((x) => x.textContent);
    return { K, f: (m.fulfil * 100).toFixed(1) + '%', at: (m.attain * 100).toFixed(1) + '%', d: o.delta, sh: o.sh, ov: o.ov, ref: Math.round((1 - m.fulfil) * 1000) / 10, recon: o.recon, allX: E.all.X.tot, split: o.split, codes: o.codes.length, cpt: o.codes.map((c) => c.pt), side: o.codes.every((c) => c.pt <= (c.side === 'short' ? o.sh : o.ov) + 0.05),
      restOk: Math.abs(o.codes.reduce((a, c) => a + c.pt, 0) + (o.rest ? o.rest.pt : 0) - o.split) < 0.05 && (!o.rest || /^Other codes \(\d+\): /.test((document.querySelector('.xb-oth') || {}).textContent || '')),
      reconTxt: (document.querySelector('.xb-card[aria-label="Why the delta"] .xb-foot') || {}).textContent || '',
      shC: card('Orvex'), shE: (sh.fulfil * 100).toFixed(1) + '%', baC: card('Lumora'), baE: (ba.fulfil * 100).toFixed(1) + '%', nq: sx('TAKWEEN'), tr: sx('Trade/Imports'), pxs, avg: (sx('TAKWEEN') + sx('Trade/Imports')) / 2, shF: sh.fulfil,
      ovCards: [...document.querySelectorAll('#page .xb-kpis .kpi')].length, drill: !!document.querySelector('.xb-p[data-drillp="Orvex"] .kpi') }; });
  check('first 5 seconds: Fulfillment, Fulfillment Delta and Attainment are the engine’s own (agg on the slice), as three large figures', xb0.K.Fulfillment === xb0.f && xb0.K.Attainment === xb0.at && xb0.K['Fulfillment Delta'] === xb0.d.toFixed(1) + '%' && xb0.d === xb0.ref && xb0.ovCards === 3, JSON.stringify(xb0.K));
  check('the delta reconciles: Shortfall + Oversupply = Delta = 100 % − Fulfillment, the same split as the Overview panel, with the ✓ line under “Why the delta”', xb0.recon && Math.abs(Math.round((xb0.sh + xb0.ov) * 10) / 10 - xb0.d) < 0.05 && Math.abs(xb0.d - xb0.ref) < 0.05 && xb0.split === xb0.allX && xb0.d === xb0.split && /= Delta .* = 100% − Fulfillment .* ✓$/.test(xb0.reconTxt.trim()), xb0.reconTxt);
  check('at most three reason codes, each within its side; with “Other codes (n)” they add up to the split', xb0.codes >= 1 && xb0.codes <= 3 && xb0.side && xb0.restOk, xb0.cpt.join(', '));
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; window.__xbF0 = T.S.settings.formulas; T.S.settings.formulas = Object.assign({}, window.__xbF0 || {}, { fulfil: 'max(0, 1 - 1.5 * DEV_AF / DFC)' }); T2.compileFormulas(); T2.renderPage(true); }); await sleep(1500);
  const xbCF = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), m = T.agg(sl.rows), D = T2.fdCalc(sl), o = T2.xbData(sl); return { card: document.querySelectorAll('.xb-kpis .kpi .val')[1].textContent, eng: (D.delta * 100).toFixed(1) + '%', ref: ((1 - m.fulfil) * 100).toFixed(1) + '%', split: o.split, recon: o.recon, foot: (document.querySelector('.xb-card[aria-label="Why the delta"] .xb-foot') || {}).textContent || '', head: document.querySelector('#page .pagehead h2').textContent, conc: document.querySelector('.xb-conc').textContent }; });
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2; if (window.__xbF0 === undefined) delete T.S.settings.formulas; else T.S.settings.formulas = window.__xbF0; T2.compileFormulas(); T2.renderPage(true); }); await sleep(1200);
  check('with a customised Fulfillment formula the card, the headline and the conclusion show the engine’s delta (100 % − Fulfillment), the split is called a split and the warning replaces the ✓', xbCF.card === xbCF.eng && xbCF.eng === xbCF.ref && xbCF.head.includes('delta ' + xbCF.eng) && !xbCF.recon && /customised/.test(xbCF.foot) && !/✓/.test(xbCF.foot) && /splits into/.test(xbCF.conc), JSON.stringify(xbCF).slice(0, 300));
  const xbPx = xb0.pxs.length === 2 && xb0.pxs[0] === 'TAKWEEN items ' + (xb0.nq * 100).toFixed(1) + '%' && xb0.pxs[1] === 'Trade/Imports items ' + (xb0.tr * 100).toFixed(1) + '%';
  check('Orvex: combined Fulfillment on all its rows, its TAKWEEN items and its Trade/Imports items each on their own rows (never averaged)', xb0.shC === xb0.shE && xbPx && Math.abs(xb0.avg - xb0.shF) > 1e-6, JSON.stringify({ c: xb0.shC, px: xb0.pxs }));
  check('Lumora: its Fulfillment is agg on its rows, and its figure opens the drill-down for Lumora', xb0.baC === xb0.baE && xb0.drill, xb0.baC);
  const xbN0 = await xbTxt();
  check('no sales loaded: “Actual Sales — Reporting Date Not Available”, no date invented; Trade direct says no Meridian file is loaded', /Actual Sales — Reporting Date Not Available/.test(xbN0) && !/Reported Through/.test(xbN0) && /No Meridian Trade file loaded/.test(xbN0));
  // synthetic sales from the synthetic dispatch: up to 3 days before the last actual, with no rows on the 3rd, 10th and 17th
  const xbS = await A.p.evaluate(() => { const S = window.__T.S, ad = [...new Set(S.rows.filter((r) => r.k === 'a').map((r) => r.d))].sort(), last = ad[ad.length - 1], c = new Date(last + 'T00:00:00Z'); c.setUTCDate(c.getUTCDate() - 3); const cut = c.toISOString().slice(0, 10);
    const g = {}; S.rows.forEach((r) => { if (r.k !== 'a' || r.d < '2026-09-01' || r.d > cut || +r.d.slice(8) % 7 === 3) return; const k = [r.d, r.sku, r.ch, r.bp, r.p].join('|'); g[k] = (g[k] || 0) + r.a; });
    const rows = Object.keys(g).map((k) => { const [d, sku, ch, bp, p] = k.split('|'), q = Math.round(g[k] * 0.93); return { d, sku, ch, bp, p, q, v: q * 25 }; }).filter((x) => x.q > 0);
    const dmy = (d) => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4), line = (x, d) => [d, x.sku, x.p, x.ch, x.bp, x.q, x.v].join(',');
    const snap = (asOf, f, dm) => { const t = {}; rows.forEach((x) => { if (x.d > asOf) return; const k = [x.sku, x.p, x.ch, x.bp].join('|'); t[k] = (t[k] || 0) + x.q; }); return ['Date,Item,Product,Channel Major,Customer,Weight,Value'].concat(Object.keys(t).map((k) => { const [sku, p, ch, bp] = k.split('|'), q = Math.round(t[k] * f); return [dm ? dmy(asOf) : asOf, sku, p, ch, bp, q, q * 25].join(','); })).join('\n'); };
    return { cut, last, rows: rows.length, tx: ['Invoice Date,Item,Product,Channel Major,Customer,Weight,Value'].concat(rows.map((x) => line(x, dmy(x.d)))).join('\n'), s10: snap('2026-09-10', 1), s14: snap('2026-09-14', 1), s12: snap('2026-09-12', 1), sAmb: snap('2026-09-10', 1, true),
      later: ['Invoice Date,Item,Product,Channel Major,Customer,Weight,Value'].concat(rows.filter((x) => x.d >= '2026-09-13' && x.d <= '2026-09-16').map((x) => line(x, dmy(x.d)))).join('\n'),
      inside: ['Invoice Date,Item,Product,Channel Major,Customer,Weight,Value'].concat(rows.filter((x) => x.d >= '2026-09-11' && x.d <= '2026-09-14').map((x) => line(x, dmy(x.d)))).join('\n'),
      nodate: ['Item,Product,Channel Major,Customer,Weight,Value'].concat(rows.slice(0, 40).map((x) => [x.sku, x.p, x.ch, x.bp, x.q, x.v].join(','))).join('\n'), nd: rows.slice(0, 40).reduce((a, x) => a + x.v, 0) }; });
  const xbF = {}; ['tx', 's10', 's14', 's12', 'later', 'inside', 'nodate', 'sAmb'].forEach((k) => { xbF[k] = path.join(TMP, 'sales-' + k + '-synthetic.csv'); fs.writeFileSync(xbF[k], xbS[k]); });
  const xbLoad = async (f, mode, asOf, cancel) => { await A.p.click('#tabs [data-page="data"]'); await sleep(400); await A.p.setInputFiles('#fileIn', [f]); await A.p.waitForSelector('#modalRoot .modal #gMode', { timeout: 30000 });
    if (mode) await A.p.selectOption('#modalRoot #gMode', mode); if (asOf) await A.p.fill('#modalRoot #gAsOf', asOf); await A.p.click('#modalRoot .modal .btn.pri'); await sleep(800);
    const rv = await A.p.evaluate(() => { const m = document.querySelector('#modalRoot .modal'); if (!m) return null; const a = m.querySelector('#gAct'); return { title: m.querySelector('.mhead h3').textContent, text: m.querySelector('.mbody').innerText, act: a ? a.value : null, acts: a ? [...a.options].map((o) => o.value) : [] }; });
    if (rv && rv.act && !cancel) { await A.p.click('#modalRoot .modal .btn.pri'); await sleep(1500); } else if (rv) { await A.p.click('#modalRoot [data-close]'); await sleep(300); } return rv; };
  const xbSA = (asOf) => A.p.evaluate((d) => { const T = window.__T, T2 = window.__T2, sl = T.slice(), sa = T2.saReport(sl, d || null), S = T.S, to = sa.asOf || sl.to;
    const V = S.sales.filter((r) => r.d >= sl.from && r.d <= to), v = V.reduce((a, r) => a + (r.val || 0), 0); return { reported: sa.reported, q: sa.q, v: sa.v, vInd: v, maxD: V.reduce((a, r) => (r.d > a ? r.d : a), ''), missing: sa.missing, stale: sa.stale, loadedAt: sa.loadedAt, warn: sa.warn, hand: sa.hand, snaps: sa.snaps, n: S.sales.length,
      ds: S.datasets.filter((x) => x.type === 'sales').map((x) => [x.mode, x.asOf || '', x.asOfHand || 0, x.rows]) }; }, asOf);
  const xbL1 = await xbLoad(xbF.tx); await A.p.click('#tabs [data-page="brief"]'); await sleep(1200);
  const xs1 = await xbSA(), xt1 = await xbTxt(), lab = (d) => A.p.evaluate((x) => window.__T2.dLabel(x, true), d), cutL = await lab(xbS.cut);
  check('transactions load as before (default “Transactions — each sale once”, add)', xbL1 && xbL1.act === 'add' && xs1.ds.length === 1 && xs1.ds[0][0] === 'tx', JSON.stringify(xbL1 && { act: xbL1.act, acts: xbL1.acts }));
  check('the reporting date is the latest transaction date (' + xbS.cut + '), not today and not the load date; the label reads “Actual Sales — Reported Through [date]”', xs1.reported === xbS.cut && xs1.reported === xs1.maxD && xs1.loadedAt !== xs1.reported && new RegExp('Actual Sales — Reported Through ' + cutL).test(xt1) && /a load date, not a sales date/.test(xt1), xs1.reported + ' · loaded ' + xs1.loadedAt);
  check('sales value is the sum of the reported transactions in the period, once; the volume says it was converted with item yields', Math.abs(xs1.v - xs1.vInd) < 0.5 && xs1.v > 0 && /Volume converted to KG \(HO-eq\.\) with item yields: [\d,]+ of [\d,]+ rows/.test(xt1), Math.round(xs1.v) + ' vs ' + Math.round(xs1.vInd));
  const xbFX = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, sl = T.slice(), v0 = T2.saReport(sl).v, cu = S.sales[0].cu, keep = JSON.stringify(S.fx); S.fx = { ch: [], cu: [cu] }; const a = T2.saReport(sl); S.fx = JSON.parse(keep);
    const kb = S.budget; S.budget = [{ k: 'bu', mo: '2026-09', d: '2026-09-01', p: '', c: '', s: '', dp: '', ach: 'Retail', rg: '', bq: 900000, bv: 20000000, ds: 'dsB' }]; const b0 = T2.saReport(sl); T2.applyFilters({ p: ['Orvex'] }); const b1 = T2.saReport(T.slice()); T2.applyFilters({ p: [] }); S.budget = kb;
    return { same: Math.abs(a.v - v0) < 1e-6, fxNote: a.notes.some((n) => /Major channel and Actual customer filters don’t apply here/.test(n)), b0: b0.ach, b1: b1.ach, b1n: b1.notes.some((n) => /The budget has no Product split, so no achievement/.test(n)) }; });
  check('the Sales page’s own Major channel / Actual customer filters don’t change the brief (and it says so); no achievement against a budget that has no split for the slicer', xbFX.same && xbFX.fxNote && xbFX.b0 > 0 && xbFX.b1 == null && xbFX.b1n, JSON.stringify(xbFX));
  check('missing reporting days are named, not read as zero (the 3rd, 10th and 17th)', xs1.missing.join() === '2026-09-03,2026-09-10,2026-09-17' && /3 days with no sales rows .*: missing, not counted as zero/.test(xt1), xs1.missing.join());
  check('sales that stop before the operational actuals carry a warning naming both periods', xs1.stale === 3 && /Sales cover .* – .*, fulfillment .* – .*: sales stop 3 days earlier\./.test(xt1), String(xs1.stale));
  const xbSP = await (async () => { const b = { q: xs1.q, v: xs1.v }; await A.p.click('#tabs [data-page="sales"]'); await sleep(1500); const K = await A.p.evaluate(() => { const o = {}; document.querySelectorAll('#page .kpis .kpi').forEach((c) => { o[c.querySelector('.k').textContent] = c.querySelector('.val').textContent; }); return o; });
    const f = await A.p.evaluate((x) => [window.__T2.fmtShort(x.q), window.__T2.fmtShort(x.v)], b); return { K, f }; })();
  check('the brief’s sales volume and value are the Sales page’s own figures', xbSP.f[0] && xbSP.K.Sales && xbSP.K.Sales.startsWith(xbSP.f[0]) && xbSP.K['Sales value'].startsWith(xbSP.f[1]), JSON.stringify({ K: [xbSP.K.Sales, xbSP.K['Sales value']], f: xbSP.f }));
  await A.p.click('#tabs [data-page="data"]'); await sleep(700); await A.p.click('#btnUndo'); await sleep(900); const xbU = await A.p.evaluate(() => ({ n: window.__T.S.sales.length, ds: window.__T.S.datasets.filter((d) => d.type === 'sales').length }));
  const xbL1b = await xbLoad(xbF.tx); const xs1b = await xbSA();
  check('Undo after adding a sales file takes its rows out again (the import builds a new table instead of pushing into the one Undo keeps)', xbU.n === 0 && xbU.ds === 0 && xs1b.n === xs1.n && Math.abs(xs1b.v - xs1.v) < 0.5, JSON.stringify(xbU));
  await A.p.click('#tabs [data-page="brief"]'); await sleep(1000); await A.p.fill('#xbAsOf', '2026-09-14'); await sleep(1200);
  const xs2 = await xbSA('2026-09-14'), xt2 = await xbTxt();
  check('historical as-of: the brief reads the sales through the date chosen (14 Sep), equal to an independent sum, and keeps the date picked', xs2.reported === '2026-09-14' && Math.abs(xs2.v - xs2.vInd) < 0.5 && xs2.v < xs1.v && xt2.includes('Reported Through ' + (await lab('2026-09-14'))) && (await A.p.evaluate(() => document.getElementById('xbAsOf').value)) === '2026-09-14', Math.round(xs2.v) + ' of ' + Math.round(xs1.v));
  await A.p.fill('#xbAsOf', ''); await sleep(800);
  // a cumulative snapshot replaces what it covers; a later one replaces it; an older one is refused; later transactions skip what it covers
  const xbLA = await xbLoad(xbF.sAmb, 'snap', null, true), xsA = await xbSA();
  check('a snapshot whose single date reads either way (10/09/2026) says how it was read and offers the as-of date by hand; cancelling loads nothing', xbLA && /The file’s date reads either way \(day\/month or month\/day\): it was read as /.test(xbLA.text) && xsA.n === xs1.n, xbLA && xbLA.text.split('\n').find((l) => /either way/.test(l)));
  const xbL2 = await xbLoad(xbF.s10, 'snap'); const xs3 = await xbSA();
  const indep = (asOf) => { let t = 0; xbS.tx.split('\n').slice(1).forEach((l) => { const c = l.split(','), d = c[0].slice(6) + '-' + c[0].slice(3, 5) + '-' + c[0].slice(0, 2); if (d > asOf) t += +c[6]; }); return t; };
  const sumCsv = (t) => t.split('\n').slice(1).reduce((a, l) => a + +l.split(',')[6], 0);
  check('a cumulative snapshot (as of 10 Sep) is offered “Replace sales dated 1 – 10 Sep”, replaces the transactions it covers, and is counted once', xbL2 && xbL2.act === 'replaceSnap' && !xbL2.acts.includes('add') && /Cumulative snapshot as of/.test(xbL2.text) && Math.abs(xs3.v - (sumCsv(xbS.s10) + indep('2026-09-10'))) < 0.5 && xs3.ds.some((d) => d[0] === 'snap' && d[1] === '2026-09-10'), JSON.stringify(xs3.ds));
  const xbL3 = await xbLoad(xbF.s14, 'snap'); const xs4 = await xbSA();
  check('a later snapshot (as of 14 Sep) replaces the earlier one and the transactions to 14 Sep: the latest cumulative value, never a sum of snapshots', Math.abs(xs4.v - (sumCsv(xbS.s14) + indep('2026-09-14'))) < 0.5 && xs4.ds.filter((d) => d[0] === 'snap').length === 1 && xs4.ds.find((d) => d[0] === 'snap')[1] === '2026-09-14' && /including the snapshot as of/.test(xbL3.text), JSON.stringify(xs4.ds));
  const xbL4 = await xbLoad(xbF.s12, 'snap'); const xs5 = await xbSA();
  check('an older snapshot (as of 12 Sep) is not loaded: the latest cumulative figure is kept', xbL4 && /^Not loaded/.test(xbL4.title) && /is not loaded: the latest cumulative figure is kept/.test(xbL4.text) && Math.abs(xs5.v - xs4.v) < 0.5, xbL4 && xbL4.title);
  const xbLI = await xbLoad(xbF.inside, null, null, true);
  check('a transaction file wholly inside the held snapshot is offered “Skip” (default) or “Replace ALL”, and says how to use its rows instead', xbLI && xbLI.act === 'skip' && xbLI.acts.join() === 'skip,replaceAll' && /remove the snapshot on the Data page first/.test(xbLI.text), xbLI && xbLI.acts.join());
  const xbL5 = await xbLoad(xbF.later); const xs6 = await xbSA();
  check('a later transaction file (13–16 Sep) leaves out its rows inside the snapshot and replaces the overlapping dates: every sale still counted once', xbL5 && /rows are dated inside a cumulative snapshot already loaded/.test(xbL5.text) && Math.abs(xs6.v - xs4.v) < 0.5, Math.round(xs6.v) + ' vs ' + Math.round(xs4.v));
  await A.p.click('#tabs [data-page="brief"]'); await sleep(1000); await A.p.fill('#xbAsOf', '2026-09-12'); await sleep(1200);
  const xs7 = await xbSA('2026-09-12'), xt7 = await xbTxt();
  check('as of a date inside the snapshot, the month-to-date total is not cut or invented: it is left out and the brief says why', xs7.warn.some((w) => /can't be read at an earlier date/.test(w)) && /a month-to-date total can't be read at an earlier date/.test(xt7) && (xs7.v == null || xs7.v === 0 || Math.abs(xs7.v - xs7.vInd) < 0.5), JSON.stringify({ v: xs7.v, rep: xs7.reported }));
  await A.p.fill('#xbAsOf', ''); await sleep(600);
  await A.p.click('#tabs [data-page="sales"]'); await sleep(1300);
  check('the Sales page says a cumulative snapshot is in its figures', /Includes a cumulative snapshot \(1 – .*2026\): its totals sit on its as-of date/.test(await xbTxt()));
  const xbL6 = await xbLoad(xbF.nodate, 'tx', '2026-09-23'); const xs8 = await xbSA(); await A.p.click('#tabs [data-page="data"]'); await sleep(900); const xd8 = await xbTxt(); await A.p.click('#tabs [data-page="brief"]'); await sleep(1000); const xt8 = await xbTxt();
  check('a file with no date column loads with a reporting as-of date entered by hand, labelled so on the review, the Data page and the brief', xbL6 && /No date column: every row is dated .*entered by hand/.test(xbL6.text) && xs8.ds.some((d) => d[1] === '2026-09-23' && d[2] === 1) && /as-of date .*entered by hand at import/.test(xd8) && /Dated by hand at import: sales-nodate-synthetic\.csv \(as of /.test(xt8) && xs8.reported === '2026-09-23', JSON.stringify(xs8.hand));
  // Meridian: shown apart as modeled coverage and never added to Actual Sales
  const xs9a = await xbSA(); await A.p.click('#tabs [data-page="data"]'); await sleep(800); await A.p.setInputFiles('#mtFile', [MTX]); await A.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await A.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(2200);
  await A.p.click('#tabs [data-page="brief"]'); await sleep(1300); const xs9 = await xbSA(), xt9 = await xbTxt();
  const xm = await A.p.evaluate(() => { const T2 = window.__T2, sl = window.__T.slice(), st = T2.mtStats(T2.mtSliceX(sl)), o = T2.xbData(sl); return { ok: st.ok, kg: st.okKg, tr: o.trade, card: (document.querySelector('.xb-mod') || {}).innerText || '' }; });
  check('Trade direct (Meridian): 100 % modeled coverage of its eligible 1:1 records, marked “Modeled — not measured”, the count from the Meridian load', xm.ok > 0 && xm.tr.n === xm.ok && /^100%/.test(xm.card.split('\n')[1] || '') && /Modeled — not measured/i.test(xm.card) && new RegExp(xm.ok.toLocaleString('en-US') + ' eligible 1:1 records').test(xm.card), xm.card.replace(/\n/g, ' | '));
  check('no Trade double counting: Actual Sales are the same with the Meridian file loaded, and the strip says it is not added', Math.abs(xs9.v - xs9a.v) < 1e-6 && Math.abs(xs9.q - xs9a.q) < 1e-6 && /Meridian Trade direct \(modeled\) is not added to Actual Sales/.test(xt9));
  // decisions: the three largest issues; Admin reads action + owner (never invented), management reads what each means
  const xi = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, o = T2.xbData(T.slice()), lis = [...document.querySelectorAll('.xb-card[aria-label="Executive decisions"] .xb-rc li')]; return { n: o.issues.length, sorted: o.issues.every((x, i, a) => !i || a[i - 1].kg >= x.kg), owners: lis.map((l) => (l.querySelector('.xb-ro') || {}).textContent || ''), acts: lis.map((l) => !!l.querySelector('.xb-ra')), i0: o.issues[0] }; });
  check('decisions: one conclusion and at most three issues, largest KG first; Admin: an action, the owner (“not set yet” when the stand-up list has none, never invented) and the Committee’s suggested function, labelled suggested', xi.n >= 1 && xi.n <= 3 && xi.sorted && xi.acts.every(Boolean) && xi.owners.every((t) => /^Owner /.test(t)) && xi.owners.some((t) => /^Owner not set yet/.test(t)) && xi.owners.some((t) => /· Function .+ \(suggested\)$/.test(t)) && !!(await A.p.$('.xb-conc')), xi.owners.join(' | '));
  const xbOwn = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), o = T2.xbData(sl), x = o.D.rc[o.issues[0].i], L = (x.ol || []).filter((l) => l.o && l.o._f && l.o._f.p === o.issues[0].prod), st = T2.suStore(); if (!L.length) return null; window.__xbNote = L[0].o.key; window.__xbNoteWas = st.notes[L[0].o.key] ? JSON.stringify(st.notes[L[0].o.key]) : null; st.notes[L[0].o.key] = Object.assign({}, st.notes[L[0].o.key] || {}, { owner: 'Synthetic Owner', status: 'open' }); return L.length; });
  await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="brief"]'); await sleep(1100);
  const xo = await A.p.evaluate(() => (document.querySelector('.xb-card[aria-label="Executive decisions"] .xb-rc li .xb-ro') || {}).textContent || '');
  check('an owner set in the stand-up order list is the owner the brief shows (Admin angle)', xbOwn && /^Owner Synthetic Owner/.test(xo), xo);
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"mgmt"'); window.__T2.pvApply(); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(400); await A.p.click('#tabs [data-page="brief"]'); await sleep(1100);
  const xbM = await pvScan(), xbMo = await A.p.evaluate(() => ({ own: document.querySelectorAll('.xb-ro,.xb-ra').length, desc: document.querySelectorAll('.xb-card[aria-label="What needs attention"] .xb-rd').length, title: (document.querySelector('.xb-card:last-child h3') || {}).textContent }));
  check('management angle: what each issue means, no action, no owner, no instruction on the page', xbM.length === 0 && xbMo.own === 0 && xbMo.desc >= 1 && xbMo.title === 'What needs attention', xbM.slice(0, 3).join(' | '));
  await A.p.evaluate(() => { localStorage.setItem('of_pv', '"admin"'); window.__T2.pvApply(); const st = window.__T2.suStore(); if (window.__xbNoteWas) st.notes[window.__xbNote] = JSON.parse(window.__xbNoteWas); else delete st.notes[window.__xbNote]; });
  // the hidden table (Excel “what is on screen”), the links, phone width, one screen
  const xh = await A.p.evaluate(() => { const t = document.querySelector('section.v.sr table.xb-tbl'), r = t ? [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent)) : []; return { n: r.length, f: (r.find((x) => x[0] === 'Fulfillment') || [])[1], k: (document.querySelector('.xb-kpis .kpi .val') || {}).textContent, title: t ? t.closest('section').querySelector('.vt h3').textContent : null, links: [...document.querySelectorAll('[data-xbgo]')].map((b) => b.getAttribute('data-xbgo')).join(',') }; });
  check('one hidden table carries the brief’s figures for Excel (“what is on screen”); each card links to the page with the detail', xh.n >= 12 && xh.f === xh.k && xh.title === 'Executive Brief' && xh.links === 'sales,summary,rca,rca', JSON.stringify(xh));
  await A.p.click('[data-xbgo="rca"]'); await sleep(1300);
  check('“Fulfillment 360° →” opens the 360° page on the Command Center', await A.p.evaluate(() => window.__T.S.page === 'rca' && !!document.querySelector('.cmd-t5, [class*="cmd-"]')));
  await A.p.click('#tabs [data-page="brief"]'); await sleep(900);
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(700);
  // v2.10: the budget is 636 px under the standard header with the tab bar at the bottom; with the sidebar the brief also has the
  // height the tab bar no longer takes (measured here by showing the bar for a moment, then putting the layout back)
  const xfitBar = () => A.p.evaluate(() => { const T2 = window.__T2, S = window.__T.S; if (!T2.navState().on) return 0; const had = Object.prototype.hasOwnProperty.call(S.settings, 'navLayout'), prev = S.settings.navLayout;
    T2.navSet('bottom'); const bar = Math.round(innerHeight - document.getElementById('tabs').getBoundingClientRect().top); if (had) T2.navSet(prev); else { delete S.settings.navLayout; T2.applyPermsUI(); } return bar; });
  const xfitM = () => A.p.evaluate(() => { const fb = document.getElementById('filebar'); if (fb) fb.style.display = 'none'; const k = document.querySelector('.xb-kpis').getBoundingClientRect(), cards = [...document.querySelectorAll('.xb-card')], tabs = window.__T2.navState().on ? innerHeight : document.getElementById('tabs').getBoundingClientRect().top;
    const bottom = Math.max(...cards.map((c) => c.getBoundingClientRect().bottom)), ph = document.querySelector('#page .pagehead').getBoundingClientRect().top, r = { block: Math.round(bottom - ph), room: Math.round(tabs - ph), tabs: Math.round(tabs), row: Math.abs(k.top - document.querySelectorAll('.xb-kpis .kpi')[2].getBoundingClientRect().top) < 1, cols: new Set(cards.map((c) => Math.round(c.getBoundingClientRect().top))).size, over: cards.filter((c) => c.scrollHeight - c.clientHeight > 1).length }; if (fb) fb.style.display = ''; return r; });
  const xfit = {}; for (const th of ['light', 'abyss']) { await A.p.selectOption('#optTheme', th); await sleep(400); await A.p.click('#tabs [data-page="brief"]'); await sleep(1200); xfit[th] = await xfitM(); xfit[th].bar = await xfitBar(); await sleep(300); }
  await A.p.selectOption('#optTheme', 'light'); await sleep(400); await A.p.click('#tabs [data-page="brief"]'); await sleep(900);
  check('at 1440 px the brief, title to last card, fits one 1440 × 900 screen in Light and Dune — at most 636 px under the standard header (two slicer rows and the chips) with the tab bar at the bottom, plus the height the bar no longer takes with the sidebar: three KPIs in a row, three cards side by side, nothing cut', ['light', 'abyss'].every((t) => xfit[t].row && xfit[t].cols === 1 && xfit[t].over === 0 && xfit[t].block <= 636 + xfit[t].bar), JSON.stringify(xfit));
  await A.p.setViewportSize({ width: 412, height: 860 }); await sleep(800);
  const xph = await A.p.evaluate(() => ({ sw: document.documentElement.scrollWidth, vw: window.innerWidth, kp: getComputedStyle(document.querySelector('.xb-kpis')).gridTemplateColumns.split(' ').length, gc: getComputedStyle(document.querySelector('.xb-grid')).gridTemplateColumns.split(' ').length }));
  check('phone width (412 px): the cards in one column, KPI tiles two per row as on every page, no sideways scroll', xph.sw <= xph.vw && xph.kp <= 2 && xph.gc === 1, JSON.stringify(xph));
  await A.p.setViewportSize({ width: 1440, height: 900 }); await sleep(500);
  // the Weekly Board: gone as a page, its saved log kept (file, Excel), never in a limited user's copy
  const xbB = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S; const had = T2.bdHasLog(); S.board = { goals: {}, meet: {}, log: [{ d: '2026-09-07', wf: '2026-08-31', wt: '2026-09-06', key: 'k', start: 'Synthetic start', stop: 'Synthetic stop', why: '', check: { metric: 'fulfil', op: 'ge', target: 0.95 }, qs: [], outcome: 'yes', by: 'synthetic', at: '2026-09-07T08:00:00Z' }] };
    const o = T2.dataPayload(), sc = T2.scopedPayload({ p: ['Orvex'] }); return { had, kept: !!(o.board && o.board.log.length === 1), scoped: 'board' in sc, has: T2.bdHasLog() }; });
  await A.p.click('#btnExcel'); await A.p.waitForSelector('#modalRoot .xl', { timeout: 15000 });
  const xbX = await A.p.evaluate(() => !!document.querySelector('#modalRoot [data-xls="Board log"]')); await A.p.click('#modalRoot [data-close]'); await sleep(300);
  await A.p.evaluate(() => { window.__T.S.board = null; }); await A.p.click('#btnExcel'); await A.p.waitForSelector('#modalRoot .xl', { timeout: 15000 });
  const xbX0 = await A.p.evaluate(() => !!document.querySelector('#modalRoot [data-xls="Board log"]')); await A.p.click('#modalRoot [data-close]'); await sleep(300);
  check('a Weekly Board log saved by an earlier version stays in the file, stays out of a limited user’s copy, and the Excel “Board log” sheet is offered only while there is one', !xbB.had && xbB.kept && !xbB.scoped && xbB.has && xbX && !xbX0, JSON.stringify({ b: xbB, xl: [xbX, xbX0] }));
  check('no console errors on the Executive Brief', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  await A.p.click('#tabs [data-page="data"]'); await sleep(700); A.p.once('dialog', (d) => d.accept()); await A.p.click('#mtDel').catch(() => {}); await sleep(1200);
  await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, k = JSON.parse(window.__xbKeep); S.sales = k.sales; S.budget = k.budget; S.datasets = k.ds; S.im = k.im; T2.imPrepare(); T2.rebuildIndex(); T2.setAsOf(null); localStorage.removeItem('of_pv'); localStorage.removeItem('of_rc_view'); T2.applyFilters({ from: '', to: '' }); });
  await A.p.click('#tabs [data-page="overview"]'); await sleep(600);

  console.log('\n2ze. v2.7 — the MECE tree opens a card: by customer, SKU and date, with the Daily FC, Dispatch and CDP it reads from');
  await A.p.evaluate(() => { window.__T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-24' }); document.querySelector('#tabs [data-page="rca"]').click(); }); await sleep(2200);
  const fn1 = await A.p.evaluate(() => {
    const T = window.__T, T2 = window.__T2, sl = T.slice(), D = T2.fdCalc(sl), X = T2.fdShown(D), sku = (v) => (v == null || v === '' ? '(none)' : String(v));
    const ids = [...new Set([...document.querySelectorAll('.fd [data-fdn]')].map((n) => n.getAttribute('data-fdn')))];
    const leaves = T2.FD_SH.concat(T2.FD_OV).filter((k) => (D.why[k] || 0) > 0.5).map((k) => 'why:' + k), roots = T2.FD_ROOTS.filter((r) => X.cell[r[0]].kg > 0).map((r) => 'root:' + r[0]);
    const want = ['all', 'side:short', 'side:over'].concat(leaves, roots), cover = want.every((id) => ids.includes(id)) && ids.every((id) => want.includes(id));
    const pick = (id) => { const t = id.split(':')[0], k = id.split(':')[1]; return D.atoms.filter((a) => id === 'all' || (t === 'side' ? a.side === k : t === 'why' ? a.why === k : a.root === k)); };
    const res = want.map((id) => { const Z = T2.fdnData(D, X, T2.fdnSel(id)), A = pick(id), s = (L) => L.reduce((a, e) => a + e.shown, 0);
      const byC = {}, byS = {}, byD = {}; A.forEach((a) => { const u = !a.src; byC[u ? '\u0000u' : a.src.bp || '(none)'] = (byC[u ? '\u0000u' : a.src.bp || '(none)'] || 0) + a.kg; byS[u ? '\u0000u' : sku(a.src.sku)] = (byS[u ? '\u0000u' : sku(a.src.sku)] || 0) + a.kg; byD[u ? '\u0000u' : a.src.d] = (byD[u ? '\u0000u' : a.src.d] || 0) + a.kg; });
      const same = (L, M) => L.length === Object.keys(M).length && L.every((e) => Math.abs(e.kg - (M[e.k] || 0)) < 0.01);
      const keys = new Set(A.filter((a) => a.src).map((a) => a.src.d + '|' + sku(a.src.sku))); let f = 0, av = 0, c = 0, nr = 0;
      sl.rows.forEach((r) => { if ((r.f || r.a || r.cdp) && keys.has(r.d + '|' + sku(r.sku))) { f += r.f; av += r.a; c += r.cdp; nr++; } });
      const shown = id === 'all' ? X.tKg : id === 'side:short' ? X.shKg : id === 'side:over' ? X.ovKg : id.indexOf('why:') === 0 ? X.G[id.slice(4)] : X.cell[id.slice(5)].kg;
      return { id, kg: Z.kg, shown, pts: Z.pts, sums: [s(Z.cust), s(Z.sku), s(Z.date)], lists: same(Z.cust, byC) && same(Z.sku, byS) && same(Z.date, byD), rd: Math.abs(Z.rd.f - f) < 0.5 && Math.abs(Z.rd.a - av) < 0.5 && Math.abs(Z.rd.cdp - c) < 0.5 && Z.rd.n === nr, un: Z.unKg }; });
    // every traced KG reads from a real line of the slice: a shortfall from a Daily FC line, an oversupply from a dispatch line, on that date, customer and SKU
    const fk = new Set(), ak = new Set(); sl.rows.forEach((r) => { const k = r.d + '|' + (r.bp || '(none)') + '|' + sku(r.sku); if (r.f > 0) fk.add(k); if (r.a > 0) ak.add(k); });
    const src = D.atoms.every((a) => !a.src || (a.side === 'short' ? fk : ak).has(a.src.d + '|' + (a.src.bp || '(none)') + '|' + sku(a.src.sku))), traced = D.atoms.filter((a) => a.src).length;
    // each line's own readings: Daily FC and Dispatch of that customer, SKU and date; CDP of that SKU and date
    const Zs = T2.fdnData(D, X, T2.fdnSel('side:short')), lineOk = Zs.lines.slice(0, 40).every((l) => { let f = 0, av = 0, c = 0; sl.rows.forEach((r) => { if (r.d === l.d && sku(r.sku) === l.sku) { c += r.cdp; if ((r.bp || '(none)') === l.bp) { f += r.f; av += r.a; } } }); return Math.abs(l.f - f) < 0.5 && Math.abs(l.a - av) < 0.5 && Math.abs(l.cdp - c) < 0.5; });
    // the readings table: each root cause equals its card, "behind the whole delta" the delta's card, the last line the main cards (agg of the slice)
    const m = T.agg(sl.rows), num = (t) => parseFloat(String(t).replace(/[^0-9.\-−]/g, '').replace('−', '-')) || 0, I = T2.fdnIndex(D);
    const tr = [...document.querySelectorAll('.fd table.mc-rd tbody tr')], tbl = tr.map((r) => ({ id: r.getAttribute('data-fdn'), v: [...r.cells].slice(1, 4).map((c) => num(c.textContent)), tot: r.classList.contains('tot') }));
    const tblOk = tbl.length === roots.length + 2 && tbl.filter((r) => !r.tot).every((r) => { const o = I.R[r.id]; return o && r.v[0] === Math.round(o.f) && r.v[1] === Math.round(o.a) && r.v[2] === Math.round(o.cdp); }) &&
      tbl.filter((r) => r.tot).length === 1 && tbl[tbl.length - 1].tot && tbl[tbl.length - 1].v[0] === Math.round(m.f) && tbl[tbl.length - 1].v[1] === Math.round(m.a) && tbl[tbl.length - 1].v[2] === Math.round(m.cdp);
    return { cover, ids: ids.length, res, src, traced, atoms: D.atoms.length, lineOk, tblOk, tbl: tbl.map((r) => r.id + ':' + r.v.join('/')), m: [Math.round(m.f), Math.round(m.a), Math.round(m.cdp)] }; });
  check('every node of the MECE tree (the delta, both sides, each cause with KG) and every root cause with KG opens a card — and nothing else does', fn1.cover, fn1.ids + ' ids');
  check('each card shows the node’s % and KG exactly as the tree does, and its customers, SKUs and dates each add up to that KG', fn1.res.every((r) => r.kg === r.shown && r.sums.every((v) => v === r.kg)), JSON.stringify(fn1.res.filter((r) => !(r.kg === r.shown && r.sums.every((v) => v === r.kg)))).slice(0, 400));
  check('each card’s lists equal an independent grouping of the KG by the line it reads from (customer, SKU, date), with nothing shared out', fn1.res.every((r) => r.lists), JSON.stringify(fn1.res.filter((r) => !r.lists).map((r) => r.id)));
  check('every traced KG reads from a real line of the slice — a shortfall from a Daily FC line, an oversupply from a dispatch line, on its date, customer and SKU', fn1.src && fn1.traced > 0, fn1.traced + ' of ' + fn1.atoms + ' atoms traced');
  check('each card’s Daily FC, Dispatch and CDP equal an independent sum of the slice rows on the same dates and SKUs; each line’s own readings equal their rows', fn1.res.every((r) => r.rd) && fn1.lineOk, JSON.stringify(fn1.res.filter((r) => !r.rd).map((r) => r.id)));
  check('the readings table at the end of the panel: each root cause equals its card, “The whole delta” the delta’s card, and the last line the main cards (Daily FC, Dispatch, CDP of the whole selection)', fn1.tblOk, JSON.stringify({ t: fn1.tbl, m: fn1.m }));
  // the panel: click, keyboard, one open node, follows the slicers, closes off the page
  const fn2 = await A.p.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), T2 = window.__T2, P = () => document.getElementById('fdnPanel'), num = (t) => parseFloat(String(t).replace(/[^0-9.]/g, '')) || 0, out = {};
    const leaf = document.querySelector('.fd .mc-l2[data-fdn]'); leaf.click(); await w(400);
    out.open = !!P() && !P().hidden; out.title = document.getElementById('fdnTitle').textContent === leaf.querySelector('.mc-nm').textContent; out.focus = document.activeElement && document.activeElement.id === 'fdnTitle';
    out.kg = num(P().querySelectorAll('.fdn-k span b')[1].textContent) === num(leaf.querySelector('.mc-kg').textContent); out.pct = P().querySelector('.fdn-k span b').textContent === leaf.querySelector('b').textContent;
    out.marked = leaf.classList.contains('fdn-on') && leaf.querySelector('.fdn-btn').getAttribute('aria-expanded') === 'true' && !leaf.hasAttribute('role') && !leaf.hasAttribute('tabindex');
    out.lists = [...P().querySelectorAll('.fdn-l h4')].map((h) => h.firstChild.textContent.trim()); out.rd = [...P().querySelectorAll('.fdn-m i')].map((i) => i.textContent.trim());
    const more = P().querySelector('[data-fdn-more]'); if (more) { const ol = more.closest('section').querySelector('ol'), vis0 = [...ol.children].filter((li) => li.offsetParent).length; more.click(); await w(100); out.more = [vis0, [...ol.children].filter((li) => li.offsetParent).length, ol.children.length]; }
    document.querySelector('.fd [data-fdn="side:over"]').click(); await w(400);
    out.switched = document.getElementById('fdnTitle').textContent === 'Oversupply' && document.querySelectorAll('.fd .mc-n.fdn-on').length === 1 && !leaf.classList.contains('fdn-on');
    T2.applyFilters({ p: ['Orvex'] }); await w(1800); const D = T2.fdCalc(window.__T.slice()), X = T2.fdShown(D), st = T2.fdnState();
    out.follow = !P().hidden && st.sel === 'side:over' && st.Z.kg === X.ovKg && document.querySelectorAll('.fd .mc-n.fdn-on').length === 1;
    T2.applyFilters({ p: [] }); await w(1500); document.querySelector('#tabs [data-page="data"]').click(); await w(900); out.closedOff = P().hidden && T2.fdnState().sel === null;
    document.querySelector('#tabs [data-page="rca"]').click(); await w(2000); return out; });
  check('a click opens the card next to the tree: its title, % and KG are the node’s, focus moves to the card, and the node is marked open', fn2.open && fn2.title && fn2.focus && fn2.kg && fn2.pct && fn2.marked, JSON.stringify(fn2));
  check('the card lists by customer, by SKU (item code and description) and by date, and reads Daily FC, Dispatch, CDP; “Show all” shows the rest', fn2.lists.join('|') === 'By customer|By SKU — item code and description|By date' && /Daily FC/.test(fn2.rd[0]) && /Dispatch/.test(fn2.rd[1]) && /CDP/.test(fn2.rd[2]) && (!fn2.more || (fn2.more[0] === 8 && fn2.more[1] === fn2.more[2])), JSON.stringify({ l: fn2.lists, rd: fn2.rd, more: fn2.more }));
  check('a click on another node changes the card (one node open at a time); the card follows the slicers, and closes when the page has no tree', fn2.switched && fn2.follow && fn2.closedOff, JSON.stringify(fn2));
  await A.p.focus('.fd .mc-l2[data-fdn] .fdn-btn'); await A.p.keyboard.press('Enter'); await sleep(400);
  const kb1 = await A.p.evaluate(() => ({ open: !document.getElementById('fdnPanel').hidden, focus: document.activeElement && document.activeElement.id }));
  await A.p.keyboard.press('Escape'); await sleep(300);
  const kb2 = await A.p.evaluate(() => ({ open: !document.getElementById('fdnPanel').hidden, back: document.activeElement && document.activeElement.closest('[data-fdn]') && document.activeElement.closest('[data-fdn]').getAttribute('data-fdn') }));
  await A.p.focus('.fd table.mc-mx tr[data-fdn^="root:"] .fdn-btn'); await A.p.keyboard.press('Enter'); await sleep(400);
  const kb3 = await A.p.evaluate(() => ({ open: !document.getElementById('fdnPanel').hidden, eye: (document.querySelector('#fdnPanel .fdn-eye') || {}).textContent }));
  check('keyboard: Enter on a tree node or a matrix row opens its card, Esc closes it and focus returns to the node', kb1.open && kb1.focus === 'fdnTitle' && !kb2.open && /^why:/.test(kb2.back || '') && kb3.open && /root cause/.test(kb3.eye || ''), JSON.stringify({ kb1, kb2, kb3 }));
  // the review's findings (v2.7.0): the readings row gets the focus back; the card sits below the header and slicers; Esc closes an open dropdown first; a vanished node closes its card; focus survives a redraw
  await A.p.keyboard.press('Escape'); await sleep(300);
  await A.p.focus('.fd table.mc-rd tr[data-fdn^="root:"] .fdn-btn'); await A.p.keyboard.press('Enter'); await sleep(400); await A.p.keyboard.press('Escape'); await sleep(300);
  const rv1 = await A.p.evaluate(() => { const a = document.activeElement; return { inRd: !!(a && a.closest('table.mc-rd')), open: !document.getElementById('fdnPanel').hidden }; });
  await A.p.evaluate(() => document.querySelector('.fd [data-fdn="side:short"]').click()); await sleep(400);
  const rv2 = await A.p.evaluate(() => { const P = document.getElementById('fdnPanel').getBoundingClientRect(), sb = document.querySelector('.slicebar').getBoundingClientRect(), tb = document.getElementById('tabs').getBoundingClientRect(), dd = [...document.querySelectorAll('.slicebar .dd, .slicebar select, .slicebar button')].filter((e) => e.getBoundingClientRect().width > 0);
    const hit = (e) => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(Math.min(innerWidth - 2, r.left + r.width / 2), r.top + r.height / 2); return x && !x.closest('#fdnPanel'); };
    const nv = window.__T2.navState().on, dk = document.getElementById('navDock').getBoundingClientRect(); // v2.10: with the sidebar the card may reach the window's foot but never covers the sidebar
    return { top: Math.round(P.top), sb: Math.round(sb.bottom), bottom: Math.round(P.bottom), tabs: Math.round(nv ? innerHeight : tb.top), dockFree: !nv || P.left >= dk.right - 1, free: dd.filter(hit).length, all: dd.length, tabFree: hit(document.querySelector('#tabs [data-page="data"]')) }; });
  check('the card opens below the sticky header and slicers, above the tab bar and clear of the sidebar, so every slicer and page button stays usable; Esc on a card opened from the readings table returns the focus to that row', rv1.inRd && !rv1.open && rv2.top >= rv2.sb - 1 && rv2.bottom <= rv2.tabs + 1 && rv2.dockFree && rv2.free === rv2.all && rv2.tabFree, JSON.stringify({ rv1, rv2 }));
  const ddBtn = await A.p.$('.slicebar .dd button, .slicebar .ddbtn, .slicebar .dd'); if (ddBtn) { await ddBtn.click(); await sleep(300); }
  const rv3a = await A.p.evaluate(() => !!document.querySelector('.ddpop')); await A.p.keyboard.press('Escape'); await sleep(250);
  const rv3b = await A.p.evaluate(() => ({ pop: !!document.querySelector('.ddpop'), open: !document.getElementById('fdnPanel').hidden })); await A.p.keyboard.press('Escape'); await sleep(250);
  const rv3c = await A.p.evaluate(() => !document.getElementById('fdnPanel').hidden);
  check('Esc with a slicer dropdown open closes only the dropdown; the next Esc closes the card', rv3a && !rv3b.pop && rv3b.open && !rv3c, JSON.stringify({ rv3a, rv3b, rv3c }));
  const rv4 = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, w = (ms) => new Promise((r) => setTimeout(r, ms)), out = {};
    document.querySelector('.fd [data-fdn="side:short"]').click(); await w(400); document.querySelector('#fdnPanel [data-fdn-close]').focus(); T2.applyFilters({ p: ['Orvex'] }); await w(1800);
    out.kept = document.activeElement && document.activeElement.hasAttribute('data-fdn-close') && !document.getElementById('fdnPanel').hidden; T2.applyFilters({ p: [] }); await w(1500);
    const f0 = T.S.f.from, t0 = T.S.f.to; let day = null; for (let d = 1; d <= 24 && !day; d++) { const dd = '2026-09-' + String(d).padStart(2, '0'); T.S.f.from = dd; T.S.f.to = dd; const D = T2.fdCalc(T.slice()); if (D.F && (D.why.none || 0) <= 0.5) day = dd; } T.S.f.from = f0; T.S.f.to = t0;
    const n = document.querySelector('.fd [data-fdn="why:none"]'); if (!n || !day) return Object.assign(out, { day, n: !!n }); n.click(); await w(400); document.getElementById('fdnTitle').focus();
    T2.applyFilters({ from: day, to: day }); await w(1800); out.day = day; out.closed = document.getElementById('fdnPanel').hidden; out.focus = document.activeElement && document.activeElement.closest('[data-fdn]') && document.activeElement.closest('[data-fdn]').getAttribute('data-fdn');
    T2.applyFilters({ from: '2026-09-01', to: '2026-09-24' }); await w(1800); return out; });
  check('a slicer change keeps the focus on the card’s button; a node that leaves the tree closes its card and the focus goes to the tree', rv4.kept && rv4.closed && rv4.focus === 'all', JSON.stringify(rv4));
  // every card adds up after rounding: each day × channel (the review found Substitution cards 1 KG off), and the delta's card under a customised formula carries the warning
  const rv5 = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = JSON.stringify(S.f), chs = [...new Set(S.rows.map((r) => r.ch))].filter(Boolean), bad = []; let cards = 0;
    for (let d = 1; d <= 24; d++) { const dd = '2026-09-' + String(d).padStart(2, '0'); for (const c of [null].concat(chs)) { S.f.from = dd; S.f.to = dd; S.f.ch = c ? [c] : []; const sl = T.slice(); if (!sl.rows.length) continue; const D = T2.fdCalc(sl); if (!D.F || D.fulfil == null) continue; const X = T2.fdShown(D);
      const ids = ['all', 'side:short', 'side:over'].concat(T2.FD_SH.concat(T2.FD_OV).filter((k) => (D.why[k] || 0) > 0.5).map((k) => 'why:' + k), T2.FD_ROOTS.filter((r) => X.cell[r[0]].kg > 0).map((r) => 'root:' + r[0]));
      ids.forEach((id) => { const Z = T2.fdnData(D, X, T2.fdnSel(id)), s = (L) => L.reduce((a, e) => a + e.shown, 0); cards++; if (Z.cust.length && !(s(Z.cust) === Math.round(Z.kg) && s(Z.sku) === Math.round(Z.kg) && s(Z.date) === Math.round(Z.kg) && Z.adds)) bad.push(dd + '|' + c + '|' + id + ':' + Z.kg + '/' + s(Z.cust) + '/' + s(Z.date)); }); } }
    Object.assign(S.f, JSON.parse(keep)); return { cards, bad: bad.slice(0, 5), n: bad.length }; });
  check('every card of every day × channel in September adds up after rounding: customers, SKUs and dates each equal the node’s KG, and the ✓ is printed only then', rv5.cards > 500 && rv5.n === 0, JSON.stringify(rv5));
  const rv6 = await A.p.evaluate(async () => { const T = window.__T, T2 = window.__T2, w = (ms) => new Promise((r) => setTimeout(r, ms)), f0 = T.S.settings.formulas; T.S.settings.formulas = Object.assign({}, f0 || {}, { fulfil: 'min(1, DISP / DFC)' }); T2.compileFormulas(); T2.renderPage(true); await w(2200);
    document.querySelector('.fd [data-fdn="all"]').click(); await w(400); const P = document.getElementById('fdnPanel'), out = { eye: P.querySelector('.fdn-eye').textContent, warn: !!P.querySelector('.fdn-warn'), std: T2.fdCalc(T.slice()).std };
    T2.fdnClose(false); T.S.settings.formulas = f0; T2.compileFormulas(); T2.renderPage(true); await w(2200); out.after = (() => { document.querySelector('.fd [data-fdn="all"]').click(); return document.querySelector('#fdnPanel .fdn-eye').textContent; })(); T2.fdnClose(false); return out; });
  check('with a customised Fulfillment formula the delta’s card does not claim “100 % − Fulfillment” and carries the formula warning; with the standard formula it does', !rv6.std && rv6.eye === 'Fulfillment delta' && rv6.warn && /^100 % − Fulfillment /.test(rv6.after), JSON.stringify(rv6));
  // Excel of the card: Card, By customer, By SKU, By date, Lines — adding up to the card
  await A.p.evaluate(() => document.querySelector('.fd [data-fdn="side:short"]').click()); await sleep(400);
  const [fnDl] = await Promise.all([A.p.waitForEvent('download'), A.p.click('#fdnPanel [data-fdn-xl]')]);
  const fnWb = XLSX.read(fs.readFileSync(await fnDl.path())), fnZ = await A.p.evaluate(() => { const Z = window.__T2.fdnState().Z; return { kg: Z.kg, lines: Z.lines.length, f: Math.round(Z.rd.f) }; });
  const fnSh = (n) => XLSX.utils.sheet_to_json(fnWb.Sheets[n], { header: 1 }).slice(1).filter((r) => r.length), fnSum = (n, i) => fnSh(n).reduce((a, r) => a + (+r[i] || 0), 0);
  const fnCard = fnWb.Sheets.Card, fnPct = fnCard && fnCard.B6;
  check('the card’s Excel keeps numbers as numbers: the % of the Daily FC is a number formatted as a percentage', !!fnPct && fnPct.t === 'n' && Math.abs(fnPct.v * 100 - (await A.p.evaluate(() => window.__T2.fdnState().Z.pts))) < 1e-9, JSON.stringify(fnPct));
  check('the card’s Excel: Card, By customer, By SKU, By date and Lines; each list adds up to the card’s KG and Lines holds every line', fnWb.SheetNames.join('|') === 'Card|By customer|By SKU|By date|Lines' && fnSum('By customer', 1) === fnZ.kg && fnSum('By SKU', 2) === fnZ.kg && fnSum('By date', 1) === fnZ.kg && fnSh('Lines').length === fnZ.lines && /^Order_Fulfillment_delta_Shortfall\.xlsx$/.test(fnDl.suggestedFilename()), JSON.stringify({ s: fnWb.SheetNames, kg: fnZ.kg, c: fnSum('By customer', 1), sk: fnSum('By SKU', 2), d: fnSum('By date', 1), l: [fnSh('Lines').length, fnZ.lines], name: fnDl.suggestedFilename() }));
  // KG no line explains: shown as such at its grain key, never shared out to customers (a dispatch row the matching does not see)
  const fnU = await A.p.evaluate(() => { const T = window.__T, T2 = window.__T2, sl = T.slice(), r0 = sl.rows.find((r) => r.k === 'a' && r.a > 100), fake = Object.assign({}, r0, { a: 60000, v: 60000 }), sl2 = { from: sl.from, to: sl.to, rows: sl.rows.concat([fake]) };
    const D = T2.fdCalc(sl2), X = T2.fdShown(D), Z = T2.fdnData(D, X, T2.fdnSel('why:uover')), K = T2.fdKeyFn(), g = K(fake.p, fake.s, fake.c, fake.ch); let f = 0, a = 0, c = 0; sl2.rows.forEach((r) => { if ((r.f || r.a || r.cdp) && K(r.p, r.s, r.c, r.ch) === g) { f += r.f; a += r.a; c += r.cdp; } });
    return { un: Math.round(Z.unKg), why: Math.round(D.why.uover || 0), cust: Z.cust.map((e) => e.k === '\u0000u' ? 'U' : e.k), line: Z.lines.filter((l) => l.un).map((l) => l.gk === g), rd: [Math.abs(Z.rd.f - f) < 0.5, Math.abs(Z.rd.a - a) < 0.5, Math.abs(Z.rd.cdp - c) < 0.5], sum: Z.cust.reduce((s, e) => s + e.shown, 0) === Z.kg }; });
  check('KG no line explains (“Unexplained”) is shown as “not traced to a line” at its product × size — never shared out to customers — and reads the rows of that key', fnU.un > 0 && fnU.un === fnU.why && fnU.cust.join() === 'U' && fnU.line.length === 1 && fnU.line[0] && fnU.rd.every(Boolean) && fnU.sum, JSON.stringify(fnU));
  // Dune and the phone
  await A.p.selectOption('#optTheme', 'abyss'); await sleep(900); await A.p.evaluate(() => document.querySelector('.fd [data-fdn="why:short"]').click()); await sleep(500);
  const fnAm = await A.p.evaluate(() => { const P = document.getElementById('fdnPanel'), cs = getComputedStyle(P), t = getComputedStyle(document.getElementById('fdnTitle')), n = getComputedStyle(document.querySelector('.fd .mc-n')); return { bg: cs.backgroundColor, font: t.fontFamily, node: n.backgroundColor, on: getComputedStyle(document.querySelector('.fd .mc-n.fdn-on')).boxShadow }; });
  if (process.env.SHOT_DIR) await A.p.screenshot({ path: path.join(process.env.SHOT_DIR, 'v270_card_dune.png') }).catch(() => {});
  check('Dune: the card is a cream sheet with the serif title, the tree nodes are cream, and the open node carries the gold ring', fnAm.bg === 'rgb(247, 241, 225)' && /Georgia/.test(fnAm.font) && fnAm.node === 'rgb(251, 246, 233)' && /176, 141, 87/.test(fnAm.on), JSON.stringify(fnAm));
  await A.p.setViewportSize({ width: 412, height: 860 }); await sleep(700);
  const fnPh = await A.p.evaluate(() => { const r = document.getElementById('fdnPanel').getBoundingClientRect(); return { w: Math.round(r.width), bottom: Math.round(r.bottom), vh: innerHeight, sx: document.documentElement.scrollWidth - innerWidth, inner: document.querySelector('#fdnPanel .fdn-b').scrollWidth - document.querySelector('#fdnPanel .fdn-b').clientWidth }; });
  check('phone width: the card is a bottom sheet across the screen, with no sideways scroll', fnPh.w === 412 && fnPh.bottom === fnPh.vh && fnPh.sx <= 0 && fnPh.inner <= 0, JSON.stringify(fnPh));
  await A.p.setViewportSize({ width: 1440, height: 900 }); await A.p.keyboard.press('Escape'); await A.p.selectOption('#optTheme', 'light'); await sleep(600);
  check('no console errors with the node card', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  await A.p.evaluate(() => { window.__T2.applyFilters({ from: '', to: '' }); }); await A.p.click('#tabs [data-page="overview"]'); await sleep(600);

  const MB0 = require('../tools/make-builder-files.cjs');
  console.log('\n2zf. v2.8 — the Compiled Data builder: CDP and Monthly FC monthly, Daily FC weekly, Dispatch daily');
  {
    // synthetic inputs in the layouts of the user's files, made from the synthetic Compiled Data (tools/make-builder-files.cjs)
    const MB = require('../tools/make-builder-files.cjs'), cbm = MB.read(XL), CBD = path.join(TMP, 'cb'); fs.mkdirSync(CBD, { recursive: true });
    const cbf = (n, buf) => { const f = path.join(CBD, n); fs.writeFileSync(f, buf); return f; };
    const wks = ['2026-08-29', '2026-09-05', '2026-09-12', '2026-09-19'].map((s) => cbf('fc-' + s + '.xlsx', MB.forecastWeek(cbm, s)));
    const ds10 = cbf('ds-10.xlsx', MB.dispatchMTD(cbm, '2026-09-01', '2026-09-10')), ds24 = cbf('ds-24.xlsx', MB.dispatchMTD(cbm, '2026-09-01', '2026-09-24'));
    const C = await open(browser, url); await loadFiles(C.p, [XL]); // the reference: the same month loaded as a workbook
    const kpis = () => C.p.evaluate(() => { const T = window.__T, T2 = window.__T2; T2.applyFilters({ p: [], c: [], ch: [], s: [], from: '2026-09-01', to: '2026-09-30' }); const sl = T.slice(), m = T.agg(sl.rows), D = T2.fdCalc(sl), r6 = (x) => x == null ? null : Math.round(x * 1e6) / 1e6, by = {};
      sl.rows.forEach((r) => { const k = r.k + '|' + r.d + '|' + r.p + '|' + r.s; by[k] = (by[k] || 0) + r.v; }); const byDp = {}, byCu = {}, code = (b) => ((String(b || '').match(/[A-Za-z]{1,6}\d{3,10}/) || [String(b || '')])[0]).toUpperCase(); sl.rows.forEach((r) => { const k = r.k + '|' + r.d + '|' + r.dp; byDp[k] = (byDp[k] || 0) + r.v; if (r.k === 'a') { const q = r.d + '|' + code(r.bp); byCu[q] = (byCu[q] || 0) + r.v; } });
      return { byDp, byCu, kg: { f: Math.round(m.f * 100) / 100, a: Math.round(m.a * 100) / 100, cdp: Math.round(m.cdp * 100) / 100, m: Math.round(m.m * 100) / 100 }, fulfil: r6(m.fulfil), attain: r6(m.attain), fcacc: r6(m.fcacc), delta: r6(D.delta), by }; });
    const before = await kpis();
    await C.p.click('#tabs [data-page="data"]'); await sleep(900);
    const cbMsg = () => C.p.evaluate(() => (document.querySelector('#cbSec .cb-msg') || {}).textContent || '');
    const cbLoad = async (kind, file) => { const prev = await cbMsg(), [ch] = await Promise.all([C.p.waitForEvent('filechooser'), C.p.click('#cbSec [data-cb="' + kind + '"]')]); await ch.setFiles(file);
      await C.p.waitForFunction((pv) => { const t = (document.querySelector('#cbSec .cb-msg') || {}).textContent || ''; return t && t !== pv; }, prev, { timeout: 30000 }).catch(() => {}); await sleep(400); };
    const card0 = await C.p.evaluate(() => { const s = document.getElementById('cbSec'); return s ? { steps: s.querySelectorAll('.cb-step').length, btns: [...s.querySelectorAll('[data-cb]')].map((b) => b.getAttribute('data-cb')) } : null; });
    check('the Data page has the Compiled Data builder for an Admin: monthly Compiled Data, weekly forecast and daily dispatch, each with its own button', !!card0 && card0.steps === 3 && ['ref', 'fc', 'ds'].every((k) => card0.btns.includes(k)), JSON.stringify(card0));
    await cbLoad('ref', XL); for (const w of wks) await cbLoad('fc', w);
    await cbLoad('ds', ds10); const s10 = await C.p.evaluate(() => { const c = window.__T2.cbStore(); return Object.keys(c.ds).sort(); });
    await cbLoad('ds', ds24);
    const st = await C.p.evaluate(() => { const T2 = window.__T2, c = T2.cbStore(), Z = T2.cbAssemble('2026-09'), sumKg = (d) => (c.ds[d] || []).reduce((a, l) => a + l[10], 0);
      return { ref: Object.keys(c.ref), weeks: Object.keys(c.fc).sort(), days: Object.keys(c.ds).sort(), items: Object.keys(c.items).length, custs: Object.keys(c.custs).length, np: Z.notPlaced.length, st: { f: Math.round(Z.stats.f.kg * 100) / 100, a: Math.round(Z.stats.a.kg * 100) / 100, cdp: Math.round(Z.stats.cdp.kg * 100) / 100, m: Math.round(Z.stats.m.kg * 100) / 100, other: Z.stats.other.n }, kg1to10: Math.round([...Array(10)].reduce((a, _, i) => a + sumKg('2026-09-' + String(i + 1).padStart(2, '0')), 0) * 100) / 100,
        fcDays: Object.keys(Z.stats.fcDays).length, rows: Z.rows.length, table: [...document.querySelectorAll('#cbSec .cb-t tbody tr')].map((r) => r.cells[0].textContent + ':' + r.cells[2].textContent) }; });
    const exp10 = Math.round(cbm.rows.filter((r) => r.k === 'Dispatch' && r.d <= '2026-09-10').reduce((a, r) => a + r.kg, 0) * 100) / 100;
    check('the monthly Compiled Data gives September\'s CDP and Monthly FC and the SKU and customer lookups; four weeks of forecast and a month-to-date dispatch file loaded', st.ref.join() === '2026-09' && st.weeks.length === 4 && st.items > 20 && st.custs > 10 && st.np === 0, JSON.stringify({ ref: st.ref, weeks: st.weeks, items: st.items, custs: st.custs, np: st.np }));
    check('a month-to-date dispatch file loaded again replaces the days it covers — Sep 1–10 are not counted twice', s10.length === 10 && st.days.length === 24 && Math.abs(st.kg1to10 - exp10) < 0.05, JSON.stringify({ s10: s10.length, days: st.days.length, kg1to10: st.kg1to10, exp10 }));
    check('the card counts what will load: CDP, Monthly FC, Daily FC and Dispatch equal the same month loaded as a workbook (other products named and left out, as the loader does)', ['f', 'a', 'cdp', 'm'].every((k) => Math.abs(st.st[k] - before.kg[k]) < 0.05) && st.table.length === 4, JSON.stringify({ card: st.st, workbook: before.kg, table: st.table }));
    await cbLoad('fc', wks[1]); const wk2 = await C.p.evaluate(() => ({ n: Object.keys(window.__T2.cbStore().fc).length, msg: document.querySelector('#cbSec .cb-msg').textContent }));
    check('the same week loaded again replaces it (still four weeks, the message says replaced)', wk2.n === 4 && /replaced/.test(wk2.msg), JSON.stringify(wk2));
    // build September and load it through the standard review: the round trip
    await C.p.click('#cbSec [data-cb="build"]'); await C.p.waitForSelector('#modalRoot .modal'); await sleep(400);
    const rv = await C.p.evaluate(() => ({ act: document.querySelector('#modalRoot [data-o="action"]').value, meta: document.querySelector('#modalRoot .meta').textContent, name: document.querySelector('#modalRoot .filecard h4').textContent }));
    await C.p.click('#modalRoot .btn.pri'); await sleep(2500);
    const after = await kpis(), keys = new Set(Object.keys(before.by).concat(Object.keys(after.by))); let diff = 0, worst = 0; keys.forEach((k) => { const d = Math.abs((before.by[k] || 0) - (after.by[k] || 0)); if (d > 0.01) diff++; worst = Math.max(worst, d); });
    check('“Build” opens the standard import review (Replace overlapping dates by default) for “Compiled Data - built Sep 2026”', rv.act === 'replaceOverlap' && /built Sep 2026/.test(rv.name) && /Daily FC/.test(rv.meta), JSON.stringify(rv).slice(0, 300));
    check('round trip: the built September gives the same Fulfillment, Attainment, FC accuracy, delta and KG as the Compiled Data loaded directly — every day × measure × product × size within 0.01 KG', diff === 0 && after.fulfil === before.fulfil && after.attain === before.attain && after.fcacc === before.fcacc && after.delta === before.delta && JSON.stringify(after.kg) === JSON.stringify(before.kg), JSON.stringify({ diff, worst, of: keys.size, before: [before.fulfil, before.attain, before.fcacc, before.delta], after: [after.fulfil, after.attain, after.fcacc, after.delta] }));
    // by depot group: CDP, Monthly FC and Daily FC exactly; Dispatch exactly by day × customer. The Dispatch Summary has no depot, so a
    // pallet takes its customer's depot (the one most of the workbook's rows give it): the depot cells can move by at most twice the KG
    // of the workbook's dispatch rows whose depot or Channel / Depot differs from that choice — computed here from the workbook
    const dpKeys = new Set(Object.keys(before.byDp).concat(Object.keys(after.byDp))), dpOff = { f: 0, cdp: 0, m: 0 }; let aMoved = 0, dpEx = '';
    dpKeys.forEach((k) => { const d = Math.abs((before.byDp[k] || 0) - (after.byDp[k] || 0)), m = k.split('|')[0]; if (m === 'a') aMoved += d; else if (d > 0.01) { dpOff[m]++; if (!dpEx) dpEx = k; } });
    const cuKeys = new Set(Object.keys(before.byCu).concat(Object.keys(after.byCu))); let cuDiff = 0; cuKeys.forEach((k) => { if (Math.abs((before.byCu[k] || 0) - (after.byCu[k] || 0)) > 0.01) cuDiff++; });
    const chosen = await C.p.evaluate(() => { const c = window.__T2.cbStore().custs, o = {}; Object.keys(c).forEach((k) => { o[k] = [c[k][3], c[k][4]]; }); return o; });
    const cde = (b) => ((String(b || '').match(/[A-Za-z]{1,6}\d{3,10}/) || [String(b || '')])[0]).toUpperCase(), str0 = (x) => String(x == null ? '' : x).trim();
    const bound = 2 * cbm.rows.filter((r) => r.k === 'Dispatch' && /^(orvex|lumora)/i.test(String(r.p)) && chosen[cde(r.bp)] && (str0(r.dp) !== str0(chosen[cde(r.bp)][0]) || str0(r.cd) !== str0(chosen[cde(r.bp)][1]))).reduce((a, r) => a + r.v, 0);
    check('round trip by depot: CDP, Monthly FC and Daily FC land on the workbook\'s DG-Plan depot groups (every day × depot within 0.01 KG); Dispatch matches by day × customer, and its depot moves stay within what the workbook\'s off-depot pallets allow', dpOff.f + dpOff.cdp + dpOff.m === 0 && cuDiff === 0 && aMoved <= bound + 0.01, JSON.stringify({ dpOff, ex: dpEx, cuDiff, of: cuKeys.size, aMoved: Math.round(aMoved), bound: Math.round(bound) }));
    // the download is a Compiled Data workbook the dashboard reads
    const [cbDl] = await Promise.all([C.p.waitForEvent('download'), C.p.click('#cbSec [data-cb="dl"]')]);
    const cbWb = XLSX.read(fs.readFileSync(await cbDl.path())), cbA = XLSX.utils.sheet_to_json(cbWb.Sheets['Compiled Data'], { header: 1, defval: null }), cbH = (cbA[0] || []).map((h) => String(h).trim());
    const cbVol = {}; cbA.slice(1).forEach((r) => { cbVol[r[2]] = (cbVol[r[2]] || 0) + (+r[15] || 0); });
    check('“Download Compiled Data (Excel)”: a “Compiled Data” sheet in the Compiled Data layout (Date, Data, Product, BP, Channel, Depot, ItemCode, Frs/Frz, Weight, Volume, YIELD, Ho Size Group, Sub Group Prd …) with every built row', cbWb.SheetNames.join() === 'Compiled Data' && ['Date', 'Data', 'Product', 'BP', 'Channel', 'Depot', 'ItemCode', 'Frs/Frz', 'Weight', 'Volume', 'YIELD', 'Ho Size Group', 'Sub Group Prd', 'Channel Region'].every((h) => cbH.includes(h)) && cbA.length - 1 === st.rows && cbDl.suggestedFilename() === 'Compiled Data - built Sep 2026.xlsx', JSON.stringify({ h: cbH.length, rows: cbA.length - 1, st: st.rows, vol: cbVol, name: cbDl.suggestedFilename() }));
    const fsafe = await C.p.evaluate(() => { const f = window.__T2.fileSafe; return [f('Compiled Data \u2014 built Sep 2026.xlsx'), f('Brief \u00b7 Sep 1\u20137 \u00d7 \u201call\u201d cafe\u0301\u2026 HO/WR.png'), f('\u0646\u0642\u0648\u0629.xlsx'), f('Order_Fulfillment_Dispatch_by_d.csv')]; });
    check('download names are plain ASCII, which every browser keeps — Chromium names a file “download”, with no extension, when its name has an em dash, an accent or any other non-ASCII character', fsafe.join('|') === "Compiled Data - built Sep 2026.xlsx|Brief - Sep 1-7 x 'all' cafe... HO-WR.png|file.xlsx|Order_Fulfillment_Dispatch_by_d.csv", JSON.stringify(fsafe));
    // a week across two months, a SKU and customers the monthly workbook doesn't know, and a load after midnight
    const known = cbm.rows.find((r) => r.k === 'Daily FC'), knownD = cbm.rows.find((r) => r.k === 'Dispatch' && !/^(CXA000001|CXA000002|CXA000003|CXA000004)$/.test(r.bp));
    const xw = cbf('fc-2026-09-26.xlsx', MB.forecastWeek(cbm, '2026-09-26', { extra: [{ r: known, kg: [100, 100, 100, 100, 100, 100, 100] }, { r: Object.assign({}, known, { bp: 'ZZF000001', chln: 'Retail', ch: 'Retail', dp: 'Centralia' }), kg: [50, 0, 0, 0, 0, 0, 0] }] }));
    const ds25 = cbf('ds-25.xlsx', MB.dispatchMTD(cbm, '2026-09-01', '2026-09-24', { extra: [Object.assign({}, knownD, { d: '2026-09-25', kg: 80 }), Object.assign({}, knownD, { d: '2026-09-25', sku: '999999999', kg: 30 }), Object.assign({}, knownD, { d: '2026-09-25', bp: 'ZZD000001', kg: 20 })],
      times: { [knownD.bp + '|' + knownD.sku + '|2026-09-25']: 90 } }));
    await cbLoad('fc', xw); await cbLoad('ds', ds25);
    const ex = await C.p.evaluate((a) => { const T2 = window.__T2, Zs = T2.cbAssemble('2026-09'), Zo = T2.cbAssemble('2026-10'), y = +T2.cbStore().items[a.sku][4] > 1.5 ? +T2.cbStore().items[a.sku][4] / 100 : +T2.cbStore().items[a.sku][4];
      return { months: T2.cbMonths(), sepDays: Object.keys(Zs.stats.fcDays).filter((d) => d >= '2026-09-26').sort(), octDays: Object.keys(Zo.stats.fcDays).sort(), octF: Math.round(Zo.stats.f.kg * 1000) / 1000, octExp: Math.round(200 / y * 1000) / 1000,
        np: Zs.notPlaced.map((r) => [r[0], r[3], r[5], r[6]]), fb: Zs.stats.custFb, blank: Zs.stats.custBlank, warn: [...document.querySelectorAll('#cbSec .warnline')].map((w) => w.textContent.slice(0, 240)) }; }, { sku: String(known.sku) });
    check('a forecast week across two months: each day goes to its own date — Sep 26–30 to September, Oct 1–2 to October (a month of its own in the builder)', ex.months.includes('2026-10') && ex.sepDays.join() === '2026-09-26,2026-09-27,2026-09-28,2026-09-29,2026-09-30' && ex.octDays.join() === '2026-10-01,2026-10-02' && Math.abs(ex.octF - ex.octExp) < 0.01, JSON.stringify(ex).slice(0, 400));
    check('a SKU the monthly workbook doesn\'t know is not placed — left out and listed with its KG, never guessed', ex.np.length === 1 && ex.np[0][1] === '999999999' && Math.abs(ex.np[0][2] - 30) < 1e-9 && /SKU not in the monthly/.test(ex.np[0][3]) && ex.warn.some((w) => /not placed/.test(w) && /KG weight/.test(w)), JSON.stringify(ex.np));
    check('a customer known only to the weekly forecast takes its channel from it; one neither file knows has a blank channel — both counted on the card', ex.fb.n === 1 && ex.blank.n === 1 && ex.warn.some((w) => /from the weekly forecast/.test(w)) && ex.warn.some((w) => /neither file knows/.test(w)), JSON.stringify({ fb: ex.fb, blank: ex.blank }));
    await C.p.click('#cbSec [data-cb="build"]'); await C.p.waitForSelector('#modalRoot .modal'); await sleep(300); await C.p.click('#modalRoot .btn.pri'); await sleep(2500);
    const night = await C.p.evaluate((a) => { const r = window.__T.S.rows.find((x) => x.k === 'a' && x.sku === String(a.sku) && x.od === '2026-09-25'); return r ? { d: r.d, od: r.od, t: r.t, dl: !!r.dl } : null; }, { sku: knownD.sku });
    check('a dispatch loaded at 01:30 (column C) counts for the day before through the midnight rule, as in any loaded file', !!night && night.d === '2026-09-24' && night.od === '2026-09-25' && night.t === 90 && night.dl, JSON.stringify(night));
    // the month boundary: a pallet loaded at 01:30 on Oct 1 counts for Sep 30, and loading the October build removes nothing
    // from September — Replace overlapping dates works on each row's file date and measure
    const ds1 = cbf('ds-oct1.xlsx', MB.dispatchMTD(cbm, '2026-10-01', '2026-10-01', { extra: [Object.assign({}, knownD, { d: '2026-10-01', kg: 60 })], times: { [knownD.bp + '|' + knownD.sku + '|2026-10-01']: 90 } }));
    const sepNow = () => C.p.evaluate(() => { const R = window.__T.S.rows.filter((r) => (r.od || r.d).slice(0, 7) === '2026-09'); return { n: R.length, v: Math.round(R.reduce((a, r) => a + r.v, 0) * 1000) / 1000 }; });
    const sep0 = await sepNow(); await cbLoad('ds', ds1);
    await C.p.selectOption('#cbSec #cbMonth', '2026-10'); await sleep(300);
    await C.p.click('#cbSec [data-cb="build"]'); await C.p.waitForSelector('#modalRoot .modal'); await sleep(300);
    await C.p.selectOption('#modalRoot [data-o="action"]', 'replaceOverlap'); await sleep(200); // the risky choice, on purpose
    const rvO = await C.p.evaluate(() => ({ act: document.querySelector('#modalRoot [data-o="action"]').value, name: document.querySelector('#modalRoot .filecard h4').textContent }));
    await C.p.click('#modalRoot .btn.pri'); await sleep(2500);
    const sep1 = await sepNow(), oct1 = await C.p.evaluate((a) => { const r = window.__T.S.rows.find((x) => x.k === 'a' && x.sku === String(a.sku) && x.od === '2026-10-01'); return r ? { d: r.d, od: r.od, t: r.t } : null; }, { sku: knownD.sku });
    check('the month boundary: a pallet loaded at 01:30 on Oct 1 counts for Sep 30, and loading the October build (Replace overlapping dates) leaves every September row in place', rvO.act === 'replaceOverlap' && /built Oct 2026/.test(rvO.name) && !!oct1 && oct1.d === '2026-09-30' && oct1.od === '2026-10-01' && sep1.n === sep0.n && sep1.v === sep0.v, JSON.stringify({ rvO, oct1, sep0, sep1 }));
    /* v3.0.2: the October build is still being saved and the page drawn again for a while after the 2.5 s above (on a slow or
       busy machine), and a redraw then takes the keyboard from the list. The check is about the list, so it starts once the page
       has not been drawn again for 1 s (it failed once in the full run; it fails on v3.0.1 too with the CPU slowed 4×). */
    await C.p.evaluate(() => new Promise((res) => { const pg = document.getElementById('page'); let t = null, end = null; const done = () => { mo.disconnect(); clearTimeout(t); clearTimeout(end); res(); }; const mo = new MutationObserver(() => { clearTimeout(t); t = setTimeout(done, 1000); }); mo.observe(pg, { childList: true }); t = setTimeout(done, 1000); end = setTimeout(done, 20000); }));
    await C.p.focus('#cbSec #cbMonth'); await C.p.keyboard.press('ArrowUp'); await sleep(400); const kb1 = await C.p.evaluate(() => ({ id: document.activeElement && document.activeElement.id, v: document.getElementById('cbMonth').value }));
    await C.p.keyboard.press('ArrowUp'); await sleep(400); const kb2 = await C.p.evaluate(() => ({ id: document.activeElement && document.activeElement.id, v: document.getElementById('cbMonth').value }));
    check('the month list keeps the keyboard: each arrow key changes the month, the card is rebuilt and the focus stays on the list', kb1.id === 'cbMonth' && kb2.id === 'cbMonth' && kb1.v === '2026-09' && kb2.v === '2026-08', JSON.stringify({ kb1, kb2 }));
    // saved in the file, never in a limited user's copy; survives a reload
    const sv = await C.p.evaluate(() => { const T2 = window.__T2, pl = T2.dataPayload(), sc = T2.scopedPayload({ p: ['Orvex'] }); return { cb: !!pl.cb, weeks: pl.cb ? Object.keys(pl.cb.fc).length : 0, scoped: 'cb' in sc }; });
    await C.p.reload(); await C.p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden') && window.__T.S.ready, null, { timeout: 30000 }); await sleep(800);
    const sv2 = await C.p.evaluate(() => { const c = window.__T2.cbStore(); return { weeks: Object.keys(c.fc).length, days: Object.keys(c.ds).length, ref: Object.keys(c.ref).length, built: Object.keys(c.built || {}) }; });
    check('what the builder keeps is saved with the data (and in the file), survives a reload, and is left out of a limited user\'s copy', sv.cb && sv.weeks === 5 && !sv.scoped && sv2.weeks === 5 && sv2.days === 26 && sv2.ref === 1 && sv2.built.includes('2026-09') && sv2.built.includes('2026-10'), JSON.stringify({ sv, sv2 }));
    check('no console errors with the Compiled Data builder', C.p.errors.length === 0, C.p.errors.slice(0, 3).join(' | '));
    await C.ctx.close();
  }

  console.log('\n2zg. v2.8 review fixes — DG-Plan depot groups, sizes stored as numbers, untimed and moved pallets, returns, Saturday weeks, the check against the workbook, the ordinary box, the SSO copy, two months kept');
  {
    const D = await open(browser, url), CBG = path.join(TMP, 'cbg'); fs.mkdirSync(CBG, { recursive: true });
    const H = await D.p.evaluate(() => window.__T2.CB_OUT.slice()), low = (h) => String(h).trim().toLowerCase();
    const book = (aoa, name) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name); return Buffer.from(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' })); };
    const put = (n, buf) => { const f = path.join(CBG, n); fs.writeFileSync(f, buf); return f; }, ser = (iso, min) => MB0.iso2serial(iso) + (min == null ? 0 : min / 1440);
    // the monthly workbook for October: one SKU whose sizes Excel stored as a date number, one customer, the DG-Plan map beside the data
    const SIZE = 46315, base = { product: 'Orvex', 'frs/frz': 'Fresh', 'fp size': SIZE, 'ho size': SIZE, yield: 0.8, 'ho size group': SIZE, 'sub group prd': 'Vannamei', 'product type': 'TAKWEEN', description: 'Synthetic orvex', bp: 'ZZA000001 - Synthetic A', 'channel ln': 'Retail', channel: 'Retail', depot: 'Centralia', 'channel / depot': 'Retail', 'channel region': 'KSA', itemcode: 900000001 };
    const row = (o) => H.map((h) => { const v = Object.assign({}, base, o)[low(h)]; return v === undefined ? '' : v; });
    const M = [H.concat(['', 'Depot ', 'Depot Group as per DG-Plan'])];
    for (let d = 1; d <= 10; d++) { const iso = '2026-10-' + String(d).padStart(2, '0'); M.push(row({ date: ser(iso), data: 'CDP', volume: 100, weight: 80 })); M.push(row({ date: ser(iso), data: 'Monthly FC', volume: 120, weight: 96 })); }
    for (let d = 3; d <= 9; d++) M.push(row({ date: ser('2026-10-0' + d), data: 'Daily FC', volume: 100, weight: 80 }));
    M.push(row({ date: ser('2026-10-05'), data: 'Dispatch', volume: 100, weight: 80 }));
    M.push(row({ date: ser('2026-11-01'), data: 'CDP', volume: 50, weight: 40 })); // a stray row of the next month
    M[1] = M[1].concat(['', 'Centralia', 'Central']); M[2] = M[2].concat(['', 'Westport', 'Western']);
    const fMonthly = put('monthly-oct.xlsx', book(M, 'Compiled Data'));
    const fm = { rows: [3, 4, 5, 6, 7, 8, 9].map((d) => ({ k: 'Daily FC', d: '2026-10-0' + d, p: 'Orvex', bp: 'ZZA000001', chln: 'Retail', ch: 'Retail', dp: 'Centralia', sku: '900000001', desc: 'Synthetic orvex', cat: 'Fresh', size: '10/20', y: 0.8, v: 100, kg: 80 })) };
    const fSat = put('fc-sat.xlsx', Buffer.from(MB0.forecastWeek(fm, '2026-10-03'))), fSun = put('fc-sun.xlsx', Buffer.from(MB0.forecastWeek(fm, '2026-10-04')));
    const DH = ['Pallet Number', 'Dispatch On', 'Shipment Dispatched on', 'Planned Delivery Date', 'Order Code', 'Material Type', 'Customer Name', 'Product code', 'Product name', 'Customer Code', 'Grade/Size', 'Order Series', 'MC', 'ERP Weight(kg)'];
    const pal = (no, when, kg, ord) => [no, when, when, null, ord || 'SSO000001', 'TAKWEEN ORVEXS', 'Synthetic A', 900000001, 'Synthetic orvex', 'ZZA000001', '10/20', 'SSO', 1, kg];
    const fDs1 = put('ds-1.xlsx', book([DH, pal('PALZZ-7781', ser('2026-10-05', 600), 80), pal('PALZZ-7782', ser('2026-10-06'), 40, 'SSO000002'), pal('PALZZ-7783', ser('2026-10-06', 660), -8, 'SSO000003'), pal('PALZZ-7784', ser('2026-10-07', 720), 0, 'SSO000004')], 'Sheet'));
    const fDs2 = put('ds-2.xlsx', book([DH, pal('PALZZ-7781', ser('2026-10-05', 600), 80), pal('PALZZ-7782', ser('2026-10-07'), 40, 'SSO000002')], 'Sheet'));
    const fDec = put('ds-dec.xlsx', book([DH, pal('PALZZ-9001', ser('2026-12-01', 600), 80, 'SSO000009')], 'Sheet'));
    await D.p.click('#tabs [data-page="data"]'); await sleep(900);
    const msgD = () => D.p.evaluate(() => (document.querySelector('#cbSec .cb-msg') || {}).textContent || '');
    const loadD = async (kind, file) => { const prev = await msgD(), [ch] = await Promise.all([D.p.waitForEvent('filechooser'), D.p.click('#cbSec [data-cb="' + kind + '"]')]); await ch.setFiles(file);
      await D.p.waitForFunction((pv) => { const t = (document.querySelector('#cbSec .cb-msg') || {}).textContent || ''; return t && t !== pv; }, prev, { timeout: 30000 }).catch(() => {}); await sleep(400); return msgD(); };
    const m1 = await loadD('ref', fMonthly), it = await D.p.evaluate(() => { const c = window.__T2.cbStore(); return { ref: Object.keys(c.ref), item: c.items['900000001'], dmap: c.dmap }; });
    check('a monthly workbook gives one month: October kept, the stray November row counted and left out; the DG-Plan map and a size stored as a date number are kept as the workbook has them', it.ref.join() === '2026-10' && /10 CDP and 10 Monthly FC rows kept/.test(m1) && /1 row\(s\) of Nov 2026 left out/.test(m1) && /2 DG-Plan depot groups/.test(m1) && it.item && it.item[2] === SIZE && it.item[5] === SIZE && it.dmap.centralia && it.dmap.centralia[1] === 'Central', JSON.stringify({ m1, it }));
    const m2 = await loadD('fc', fSun), w0 = await D.p.evaluate(() => Object.keys(window.__T2.cbStore().fc).length);
    const m3 = await loadD('fc', fSat), w1 = await D.p.evaluate(() => Object.keys(window.__T2.cbStore().fc));
    check('a forecast week must start on a Saturday: a Sunday-to-Saturday week is refused (it would share six days with its neighbour), a Saturday week loads', w0 === 0 && /starts on Sunday/.test(m2) && w1.join() === '2026-10-03' && /Oct 3 – Oct 9/.test(m3), JSON.stringify({ m2, m3, w1 }));
    const m4 = await loadD('ds', fDs1), m5 = await loadD('ds', fDs2), dd = await D.p.evaluate(() => Object.keys(window.__T2.cbStore().ds).sort());
    check('dispatch: a return (negative KG) is kept and a 0 KG row skipped, both said; a re-exported file replaces every day of its range — the pallet moved from Oct 6 to Oct 7 is not counted twice', /1 return row\(s\) \(negative KG\) kept/.test(m4) && /1 row\(s\) of 0 KG skipped/.test(m4) && /1 day\(s\) replaced/.test(m5) && /1 day\(s\) of this range have no dispatch in the file and were cleared/.test(m5) && dd.join() === '2026-10-05,2026-10-07', JSON.stringify({ m4, m5, dd }));
    const chk = await D.p.evaluate(() => (document.querySelector('#cbSec .cb-chk') || {}).textContent || '');
    check('the card checks the build against the monthly workbook\'s own Daily FC and Dispatch on the days both have: equal here (+0.0 %), so the files\' KG reads as weight', /Daily FC built 700 KG volume vs 700 KG in the workbook over 7 day\(s\) \(\+0\.0 %\)/.test(chk) && /Dispatch built 100 KG volume vs 100 KG in the workbook over 1 day\(s\) \(\+0\.0 %\)/.test(chk) && /✓/.test(chk), chk);
    // the store survives a reload, then the month is built and loaded
    await D.p.reload(); await D.p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 30000 }); await sleep(1500); // no data rows yet: the page is ready when the loader hides
    await D.p.click('#tabs [data-page="data"]'); await sleep(900);
    await D.p.click('#cbSec [data-cb="build"]'); await D.p.waitForSelector('#modalRoot .modal'); await sleep(300); await D.p.click('#modalRoot .btn.pri'); await sleep(2500);
    const got = await D.p.evaluate(() => { const R = window.__T.S.rows, by = (f) => [...new Set(R.map(f))].sort(); const a7 = R.filter((r) => r.k === 'a' && (r.od || r.d) === '2026-10-07');
      return { n: R.length, dp: by((r) => r.dp), s: by((r) => r.s), k: by((r) => r.k), a6: R.filter((r) => r.k === 'a' && (r.od || r.d) === '2026-10-06').length, a7: a7.map((r) => ({ d: r.d, t: r.t == null ? null : r.t, v: Math.round(r.v * 1000) / 1000 })) }; });
    check('the built October loads with the workbook\'s DG-Plan depot group (Central) and one size for every measure — a size stored as a date number lands where the workbook\'s own rows do', got.k.join() === 'a,cdp,f,m' && got.dp.join() === 'Central' && got.s.length === 1 && got.n === 10 + 10 + 7 + 2, JSON.stringify(got));
    check('a pallet with a date and no time stays on its date after the store comes back from a reload (no 00:00, no midnight move), and the moved pallet is on Oct 7 only', got.a6 === 0 && got.a7.length === 1 && got.a7[0].d === '2026-10-07' && got.a7[0].t === null && got.a7[0].v === 50, JSON.stringify(got.a7));
    // the SSO hosted copy is plain text: it never carries the builder's store (pallet numbers, orders, customer names)
    const [sso] = await Promise.all([D.p.waitForEvent('download'), D.p.evaluate(() => window.__T2.writeApp('sso', true, null, {}))]);
    const ssoTxt = fs.readFileSync(await sso.path(), 'utf8'), kept = await D.p.evaluate(() => Object.keys(window.__T2.cbStore().ds).length);
    check('the copy for hosting with company sign-in (SSO) leaves the builder\'s store out — no pallet number in it — and the store is still here after', /hosted_SSO\.html$/.test(sso.suggestedFilename()) && ssoTxt.length > 100000 && !ssoTxt.includes('PALZZ-778') && kept === 2, JSON.stringify({ name: sso.suggestedFilename(), len: ssoTxt.length, kept }));
    // the builder's files dropped in the ordinary "Load data" box
    await D.p.setInputFiles('#fileIn', [fSat]); await D.p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => {}); await sleep(400);
    const wrong = await D.p.evaluate(() => (document.querySelector('#modalRoot') || {}).textContent || '');
    await D.p.click('#modalRoot [data-close]').catch(() => {}); await sleep(300);
    check('the weekly forecast dropped in the ordinary “Load data” box is refused with a pointer to the builder\'s step 2 (it is not a sales file)', /Load it in the Compiled Data builder on the Data page, step 2/.test(wrong), wrong.slice(0, 200));
    // two months kept: a dispatch for December leaves October behind
    const m6 = await loadD('ds', fDec), pr = await D.p.evaluate(() => { const c = window.__T2.cbStore(); return { ref: Object.keys(c.ref), fc: Object.keys(c.fc), ds: Object.keys(c.ds), months: window.__T2.cbMonths() }; });
    check('the builder keeps the newest month and the one before: a December dispatch removes October from the builder, says so, and leaves the loaded data', /Oct 2026 removed from the builder/.test(m6) && pr.ref.length === 0 && pr.fc.length === 0 && pr.ds.join() === '2026-12-01' && pr.months.join() === '2026-12' && got.n > 0, JSON.stringify({ m6: m6.slice(-160), pr }));
    check('no console errors in the review-fix checks', D.p.errors.length === 0, D.p.errors.slice(0, 3).join(' | '));
    await D.ctx.close();
  }

  console.log('\n2zh. v2.9 — the Glass theme: frosted surfaces, blur only on bars and overlays, smooth hover, always light, as readable as Light');
  {
    const G = await open(browser, url); await loadFiles(G.p, [XL]); const gp = G.p;
    const opt = await gp.evaluate(() => [...document.querySelectorAll('#optTheme option')].map((o) => o.value + ':' + o.textContent));
    await gp.selectOption('#optTheme', 'glass'); await gp.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'glass'); await sleep(300);
    const ap = await gp.evaluate(() => ({ attr: document.documentElement.getAttribute('data-theme'), ls: localStorage.getItem('of_theme') }));
    const G2ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), g2 = await G2ctx.newPage(); await g2.addInitScript(() => { try { localStorage.setItem('of_theme', 'glass'); } catch (e) {} });
    await g2.goto(url); await g2.waitForFunction(() => document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    const ap2 = await g2.evaluate(() => ({ attr: document.documentElement.getAttribute('data-theme'), sel: document.getElementById('optTheme').value })); await G2ctx.close();
    check('Glass is in the Theme menu right after Light (corporate); choosing it applies it and stores it, and a dashboard that starts with Glass stored opens in Glass', opt[opt.indexOf('glass:Glass') - 1] === 'light:Light (corporate)' && ap.attr === 'glass' && ap.ls === 'glass' && ap2.attr === 'glass' && ap2.sel === 'glass', JSON.stringify({ opt, ap, ap2 }));
    await gp.click('#tabs [data-page="overview"]'); await sleep(1800);
    const sf = await gp.evaluate(() => { const cs = (s) => getComputedStyle(document.querySelector(s)), v = cs('#page .v'), k = cs('#page .kpi:not(.xb-pk)'), a = cs('.appbar'), sb = cs('.slicebar'), tb = document.getElementById('navDock') && document.getElementById('navDock').open ? cs('#navDock') : cs('.tabs'), body = cs('body'); // v2.10: the sidebar carries the navigation's blur
      const alpha = (c) => { const m = (c || '').match(/[\d.]+/g) || []; return m.length > 3 ? +m[3] : 1; }, cards = [...document.querySelectorAll('#page .v, #page .kpi, #page .cc-card, #page .xb-card, #page .src-card')];
      return { vA: alpha(v.backgroundColor), vImg: /radial-gradient/.test(v.backgroundImage), vR: v.borderTopLeftRadius, kR: k.borderTopLeftRadius, blur: [a.backdropFilter, sb.backdropFilter, tb.backdropFilter], grads: (body.backgroundImage.match(/radial-gradient/g) || []).length,
        cardFx: cards.filter((e) => { const c = getComputedStyle(e); return c.backdropFilter !== 'none' || c.transform !== 'none' || c.filter !== 'none'; }).length, cards: cards.length }; });
    check('Glass surfaces: frosted page cards (translucent white, rounded 14 px, the pointer light in their own background), a soft gradient behind the page, real blur on the header, slicer bar and tab bar — and no blur, filter or transform on any card at rest, so nothing fixed inside a card loses its place', sf.vA > 0.5 && sf.vA < 0.8 && sf.vImg && sf.vR === '14px' && sf.kR === '14px' && sf.blur.every((b) => /blur\(18px\)/.test(b)) && sf.grads === 3 && sf.cardFx === 0 && sf.cards > 5, JSON.stringify(sf));
    const tp = [];
    for (const pg of ['category', 'customers', 'trend', 'guide']) { await gp.click('#tabs [data-page="' + pg + '"]'); await sleep(1300);
      tp.push(await gp.evaluate((pg) => { const v = document.querySelector('#page .v'), r = document.getElementById('report'); if (!v) return pg + ':none'; const c = getComputedStyle(v), m = (c.backgroundColor.match(/[\d.]+/g) || []).map(Number);
        return pg + ':' + (r.getAttribute('data-tpl') || '-') + ':' + (m.length > 3 && m[3] < 0.8 ? 'frosted' : 'opaque') + ':' + (/radial-gradient/.test(c.backgroundImage) ? 'light' : 'nolight') + ':' + (getComputedStyle(r).backgroundColor === 'rgba(0, 0, 0, 0)' ? 'clear' : 'painted'); }, pg)); }
    check('Glass surfaces on the template pages too (category, customers, trend, guide): frosted cards with the pointer light, and the page canvas lets the gradient through (the template artwork stays)', tp.every((x) => /:frosted:light:clear$/.test(x)), tp.join(' '));
    await gp.click('#tabs [data-page="size"]'); await sleep(1300);
    const gb = await gp.evaluate(() => { const td = document.querySelector('#page .mx tr.grp td:first-child'); return td ? getComputedStyle(td).backgroundImage.slice(0, 60) : null; });
    check('table group rows keep their band in Glass (the first cell of a product row is tinted like the rest of the row)', !!gb && /gradient/.test(gb), String(gb));
    await gp.evaluate(() => window.__T2.toast('Synthetic error message', true)); await sleep(200);
    const te = await gp.evaluate(() => getComputedStyle(document.getElementById('toast')).backgroundColor);
    check('an error message stays red in Glass (only the ordinary messages are teal)', te === 'rgb(184, 49, 47)', te);
    await gp.click('#tabs [data-page="overview"]'); await sleep(1500);
    await gp.emulateMedia({ colorScheme: 'dark' }); await sleep(400);
    const dk = await gp.evaluate(() => { const r = getComputedStyle(document.documentElement); return { ink: r.getPropertyValue('--ink').trim(), card: r.getPropertyValue('--card').trim(), bg: getComputedStyle(document.body).backgroundColor }; });
    await gp.emulateMedia({ colorScheme: 'light' }); await sleep(300);
    check('Glass stays light when the computer is in dark mode (the System setting’s dark colours exclude it)', dk.ink.toUpperCase() === '#1A1A1A' && dk.card.toUpperCase() === '#FFFFFF' && dk.bg === 'rgb(238, 244, 247)', JSON.stringify(dk));
    // hover: a KPI tile lifts, the light in a card follows the pointer; reduced motion turns movement off
    const at = (sel, dx, dy) => gp.evaluate(([sel, dx, dy]) => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + (dx == null ? r.width / 2 : dx), y: r.top + (dy == null ? r.height / 2 : dy) }; }, [sel, dx, dy]);
    let pt = await at('#page .kpi:not(.xb-pk)'); await gp.mouse.move(pt.x, pt.y); await sleep(450);
    const hv = await gp.evaluate(() => { const c = getComputedStyle(document.querySelector('#page .kpi:not(.xb-pk)')); return { t: c.transform, td: c.transitionDuration, sh: c.boxShadow.slice(0, 80) }; });
    pt = await at('#page .v', 120, 40); await gp.mouse.move(2, 2); await sleep(400);
    const fade = gp.evaluate(() => new Promise((res) => { const e = document.querySelector('#page .v'), t0 = performance.now(), out = []; (function tick() { out.push(+getComputedStyle(e).getPropertyValue('--g-glow')); if (performance.now() - t0 < 360) requestAnimationFrame(tick); else res(out); })(); }));
    await gp.mouse.move(pt.x, pt.y, { steps: 4 }); const fd0 = await fade; await sleep(300);
    const gl = await gp.evaluate(() => { const e = document.querySelector('#page .v'), c = getComputedStyle(e); return { gx: e.style.getPropertyValue('--gx'), gy: e.style.getPropertyValue('--gy'), glow: c.getPropertyValue('--g-glow').trim() }; });
    check('hover: a KPI tile lifts 2 px with a deeper shadow, smoothly (0.18 s), and the light in a card follows the pointer (set where the pointer is, faded in)', /matrix\(1, 0, 0, 1, 0, -2\)/.test(hv.t) && /0\.18s/.test(hv.td) && gl.gx === '120px' && gl.gy === '40px' && gl.glow === '1' && fd0.some((x) => x > 0.05 && x < 0.95), JSON.stringify({ hv, gl, fade: fd0.map((x) => +x.toFixed(2)).filter((x, i, a) => i === 0 || x !== a[i - 1]).slice(0, 12) }));
    await gp.emulateMedia({ reducedMotion: 'reduce' }); await gp.mouse.move(2, 2); await sleep(300); pt = await at('#page .kpi:not(.xb-pk)'); await gp.mouse.move(pt.x, pt.y); await sleep(400);
    const rmk = await gp.evaluate(() => { const c = getComputedStyle(document.querySelector('#page .kpi:not(.xb-pk)')); return { t: c.transform, td: c.transitionDuration }; });
    pt = await at('#page .v', 120, 40); await gp.mouse.move(pt.x, pt.y, { steps: 3 }); await sleep(400);
    const rm = await gp.evaluate(() => { const v = document.querySelector('#page .v'); return { glow: getComputedStyle(v).getPropertyValue('--g-glow').trim(), onCard: v.matches(':hover') }; }); rm.t = rmk.t; rm.td = rmk.td;
    await gp.emulateMedia({ reducedMotion: 'no-preference' });
    check('reduced motion: with the system asking for less motion, nothing in Glass lifts, glows or animates', rm.t === 'none' && !/0\.18s/.test(rm.td) && rm.onCard && rm.glow === '0', JSON.stringify(rm));
    // readable: text on six pages is as readable in Glass as in Light, measured against what is really under it (translucent
    // surfaces composited down to the page, and the page's gradient at its darkest)
    const readable = () => gp.evaluate(() => { const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const rgba = (s) => { const m = (s.match(/[\d.]+/g) || []).map(Number); return m.length >= 3 ? [m[0], m[1], m[2], m.length > 3 ? m[3] : 1] : null; };
      const under = (e) => { const L = []; let base = null, baseEl = null; for (let x = e; x; x = x.parentElement) { const cs = getComputedStyle(x), c = rgba(cs.backgroundColor); if (c && c[3] > 0) { L.push(c); if (c[3] >= 1) { base = c; baseEl = x; break; } } }
        if (!base) base = [255, 255, 255, 1];
        if (base && (baseEl === document.body || baseEl === document.documentElement)) { const bi = getComputedStyle(document.body).backgroundImage; const st = (bi.match(/rgba?\([^)]*\)/g) || []).map(rgba).filter((c) => c && c[3] > 0 && c[3] < 1); // the gradient's tints over the base: the darkest point
          if (st.length && L[L.length - 1] === base) { let worst = base, wl = lum(base); st.forEach((s) => { const c = [s[0] * s[3] + base[0] * (1 - s[3]), s[1] * s[3] + base[1] * (1 - s[3]), s[2] * s[3] + base[2] * (1 - s[3]), 1]; if (lum(c) < wl) { wl = lum(c); worst = c; } }); L[L.length - 1] = worst; } }
        let c = [255, 255, 255]; for (let i = L.length - 1; i >= 0; i--) { const [r, g, b, a] = L[i]; c = [r * a + c[0] * (1 - a), g * a + c[1] * (1 - a), b * a + c[2] * (1 - a)]; } return c; };
      const els = [...document.querySelectorAll('#page *, .appbar *, .slicebar *, .tabs button')].filter((e) => { if (!e.childNodes.length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility === 'visible' && +cs.opacity > 0 && parseFloat(cs.fontSize) < 30; }).slice(0, 500);
      const cr = els.map((e) => { const a = lum(rgba(getComputedStyle(e).color)), b = lum(under(e)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); });
      return { n: cr.length, under: cr.filter((x) => x < 4.5).length, min: +Math.min(...cr).toFixed(2) }; });
    const rd = {};
    for (const th of ['light', 'glass']) { await gp.selectOption('#optTheme', th); await gp.waitForFunction((t) => document.documentElement.getAttribute('data-theme') === t, th); await sleep(300); rd[th] = {};
      for (const pg of ['overview', 'brief', 'summary', 'rca', 'category', 'data']) { await gp.click('#tabs [data-page="' + pg + '"]'); await sleep(1500); await gp.mouse.move(2, 2); await sleep(250); rd[th][pg] = await readable(); } }
    const rdOk = Object.keys(rd.glass).every((pg) => rd.glass[pg].n > 20 && rd.glass[pg].under <= rd.light[pg].under && rd.glass[pg].min >= rd.light[pg].min - 0.3);
    check('readable: on six pages, Glass has no more text under 4.5:1 than Light and its weakest text is as strong (contrast against the frosted surface composited down to the page and the gradient’s darkest point)', rdOk, JSON.stringify(rd));
    // overlays: the side card stays against the window edge, dialogs blur the page behind them
    await gp.click('#tabs [data-page="rca"]'); await sleep(2200); await gp.click('[data-anseg="rcview"][data-v="lines"]').catch(() => {}); await sleep(1500);
    const fd = await gp.evaluate(async () => { const w = (ms) => new Promise((r) => setTimeout(r, ms)), b = document.querySelector('.fd [data-fdn="all"]'); if (!b) return null; b.click(); await w(500); const P = document.getElementById('fdnPanel'); if (!P) return { open: false };
      const r = P.getBoundingClientRect(), c = getComputedStyle(P); const out = { open: true, right: Math.round(r.right), vw: window.innerWidth, top: Math.round(r.top), h: Math.round(r.height), blur: c.backdropFilter, pos: c.position }; window.__T2.fdnClose(false); return out; });
    await gp.click('#tabs [data-page="overview"]'); await sleep(1500); await gp.click('#page .kpi:not(.xb-pk)'); await sleep(900);
    const md = await gp.evaluate(() => { const b = document.querySelector('#modalRoot .modal-back'), m = document.querySelector('#modalRoot .modal'); return b && m ? { back: getComputedStyle(b).backdropFilter, modal: getComputedStyle(m).backdropFilter, r: getComputedStyle(m).borderTopLeftRadius } : null; });
    await gp.click('#modalRoot [data-close]').catch(() => {}); await sleep(300);
    check('overlays in Glass: the MECE node card still opens fixed against the window’s right edge, and a dialog blurs the page behind it (frosted panel, rounded 16 px)', !!fd && fd.open && fd.pos === 'fixed' && Math.abs(fd.right - fd.vw) <= 1 && /blur/.test(fd.blur) && !!md && /blur\(6px\)/.test(md.back) && /blur\(18px\)/.test(md.modal) && md.r === '16px', JSON.stringify({ fd, md }));
    await gp.setViewportSize({ width: 390, height: 844 }); await sleep(700); await gp.click('.flt-toggle').catch(() => {}); await sleep(300);
    await gp.click('.dd[data-dim="sku"] .ddbtn'); await sleep(400);
    const ph = await gp.evaluate(() => { const d = document.querySelector('.ddpop'); if (!d) return null; const r = d.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, 120), e = document.elementFromPoint(x, y); return { inside: !!e && d.contains(e), hit: e ? e.tagName + '.' + e.className : null }; });
    await gp.keyboard.press('Escape'); await sleep(200); await gp.setViewportSize({ width: 1440, height: 900 }); await sleep(700);
    check('phone width (390 px) in Glass: an open slicer dropdown sits above the page (its options take the clicks)', !!ph && ph.inside, JSON.stringify(ph));
    await gp.click('#btnShot'); const [gsh] = await Promise.all([gp.waitForEvent('download', { timeout: 60000 }), gp.click('#shotQuick')]);
    const gbuf = fs.readFileSync(await gsh.path());
    check('a screenshot export works in Glass (a PNG of the page)', gbuf.slice(1, 4).toString() === 'PNG' && gbuf.length > 40000, gsh.suggestedFilename() + ' ' + gbuf.length + ' bytes');
    check('no console errors in Glass across the pages, hovers, dialogs and the export', G.p.errors.length === 0, G.p.errors.slice(0, 3).join(' | '));
    await G.ctx.close();
  }

  console.log('\n2zi. v2.10 — page navigation: the sidebar (the default), its search, compact rail and phone drawer, every theme, and Admin’s choice of the bottom tab bar');
  {
    const N = await open(browser, url); await loadFiles(N.p, [XL]); const np = N.p;
    const ns = () => np.evaluate(() => window.__T2.navState());
    const vis = () => np.evaluate(() => [...document.querySelectorAll('#tabs button[data-page]')].filter((b) => b.offsetParent && getComputedStyle(b).visibility === 'visible').map((b) => b.getAttribute('data-page')));
    await np.click('#tabs [data-page="overview"]'); await sleep(1200);
    const n0 = await np.evaluate(() => { const d = document.getElementById('navDock'), t = document.getElementById('tabs'), c = document.getElementById('capture'), dr = d.getBoundingClientRect(), cr = c.getBoundingClientRect(), pages = [...t.querySelectorAll('button[data-page]')].map((b) => b.getAttribute('data-page'));
      return { st: window.__T2.navState(), groups: [...d.querySelectorAll('.nav-group-title')].map((e) => e.textContent), n: pages.length, uniq: new Set(pages).size, cur: [...t.querySelectorAll('[aria-current="page"]')].map((b) => b.getAttribute('data-page')),
        gap: Math.round(cr.left - dr.right), top: Math.round(dr.top - document.querySelector('.appbar').getBoundingClientRect().bottom), sw: document.documentElement.scrollWidth <= innerWidth + 1, saved: window.__T.S.settings.navLayout === undefined, icons: t.querySelectorAll('.nav-icon svg').length }; });
    check('the sidebar is the default: every page once, in four groups (Executive, Performance, Planning, Data & access), each with its icon, the current page marked, beside the report (no overlap, no sideways scroll) and under the header; below 1,500 px it starts as the compact rail', n0.st.on && n0.st.inDock && n0.st.open && n0.st.compact && n0.saved && n0.groups.join('|') === 'Executive|Performance|Planning|Data & access' && n0.n === n0.uniq && n0.n >= 21 && n0.icons === n0.n && n0.cur.join() === 'overview' && n0.gap >= 8 && n0.top >= 0 && n0.sw, JSON.stringify(n0));
    await np.click('#navCtl'); await sleep(600);
    const ex = await np.evaluate(() => ({ st: window.__T2.navState(), ls: localStorage.getItem('of_nav_compact'), labels: [...document.querySelectorAll('#tabs .nav-label')].filter((e) => e.offsetParent).length, search: !!document.getElementById('navQuery').offsetParent, groups: [...document.querySelectorAll('.nav-group-title')].filter((e) => e.offsetParent).length }));
    check('one click opens the full sidebar — names, group titles and the search box — and this browser remembers it', !ex.st.compact && ex.ls === 'false' && ex.labels >= 21 && ex.search && ex.groups === 4, JSON.stringify(ex));
    await np.click('.dd[data-dim="ch"] .ddbtn'); await np.check('.ddpop input[value="Retail"]'); await sleep(300); await np.keyboard.press('Escape'); await sleep(200);
    await np.click('#tabs [data-page="channel"]'); await sleep(1200);
    const n1 = await np.evaluate(() => ({ page: window.__T.S.page, cur: [...document.querySelectorAll('#tabs [aria-current="page"]')].map((b) => b.getAttribute('data-page')).join(), chips: document.querySelectorAll('#chips .chip').length, title: document.querySelector('#tabs [data-page="channel"]').title }));
    check('a page opens from the sidebar, is marked as current, and the slicers stay as they were', n1.page === 'channel' && n1.cur === 'channel' && n1.chips >= 1 && /Channel/.test(n1.title), JSON.stringify(n1));
    await np.fill('#navQuery', 'cust'); await sleep(200); const q1 = await vis();
    await np.press('#navQuery', 'Enter'); await sleep(1200); const q2 = await np.evaluate(() => ({ page: window.__T.S.page, q: document.getElementById('navQuery').value }));
    await np.fill('#navQuery', 'zzz'); await sleep(200); const q3 = await np.evaluate(() => ({ empty: !document.getElementById('navEmpty').hidden, text: document.getElementById('navEmpty').textContent }));
    await np.press('#navQuery', 'Escape'); await sleep(150); const q4 = await np.evaluate(() => document.getElementById('navQuery').value);
    check('“Find a page”: typing narrows the list (cust → Customers), Enter opens the first match and clears the box, no match says so, Escape clears', q1.join() === 'customers' && q2.page === 'customers' && q2.q === '' && q3.empty && /No page matches/.test(q3.text) && q4 === '', JSON.stringify({ q1, q2, q3, q4 }));
    const w0 = await np.evaluate(() => document.getElementById('capture').getBoundingClientRect().width);
    await np.click('#navCtl'); await sleep(500);
    const c1 = await np.evaluate(() => ({ st: window.__T2.navState(), ls: localStorage.getItem('of_nav_compact'), dw: Math.round(document.getElementById('navDock').getBoundingClientRect().width), labels: [...document.querySelectorAll('#tabs .nav-label')].filter((e) => e.offsetParent).length, cw: document.getElementById('capture').getBoundingClientRect().width, aria: document.getElementById('navCtl').getAttribute('aria-expanded'), chart: (() => { const cv = document.querySelector('#page canvas'); return cv ? Math.round(cv.getBoundingClientRect().width) : 0; })() }));
    await np.click('#navCtl'); await sleep(500);
    const c2 = await np.evaluate(() => ({ st: window.__T2.navState(), ls: localStorage.getItem('of_nav_compact'), aria: document.getElementById('navCtl').getAttribute('aria-expanded') }));
    check('the compact rail: icons only, the report widens, the choice is remembered in this browser (of_nav_compact), and it opens again', c1.st.compact && c1.ls === 'true' && c1.dw < 90 && c1.labels === 0 && c1.cw > w0 + 100 && c1.aria === 'false' && !c2.st.compact && c2.ls === 'false' && c2.aria === 'true', JSON.stringify({ w0, c1, c2 }));
    // the headline keeps clear of the corner logo with the sidebar open and folded (the logo's room was keyed to the window)
    const hl = {}; for (const st of ['open', 'folded']) { if ((await ns()).compact !== (st === 'folded')) { await np.click('#navCtl'); await sleep(500); } hl[st] = [];
      for (const pg of ['overview', 'rca', 'trend', 'customers']) { await np.click('#tabs [data-page="' + pg + '"]'); await sleep(1300);
        if (await np.evaluate(() => { const l = document.querySelector('#page > .corplogo'), h = document.querySelector('#page .pagehead h2, #page .sumhead h2'); if (!l || !h) return false; const a = l.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(h); return [...r.getClientRects()].some((x) => x.right > a.left + 1 && x.bottom > a.top && x.top < a.bottom); })) hl[st].push(pg); } }
    if ((await ns()).compact) { await np.click('#navCtl'); await sleep(500); }
    check('with the sidebar open or folded at 1440 px, no page headline runs under the corner logo (Overview, 360°, Trend, Customers)', !hl.open.length && !hl.folded.length, JSON.stringify(hl));
    // Admin's choice: the bottom tab bar, saved with the settings
    const order0 = await np.evaluate(() => window.__T2.navState().order);
    await np.click('#tabs [data-page="admin"]'); await sleep(1000);
    const a0 = await np.evaluate(() => ({ card: !!document.getElementById('navLayoutSel'), val: (document.getElementById('navLayoutSel') || {}).value, first: (document.querySelector('#page .grid > .v .vt, #page .grid > .v h3') || {}).textContent }));
    await np.selectOption('#navLayoutSel', 'bottom'); await np.click('#navLayoutSave'); await np.waitForFunction(() => !window.__T2.navState().on, null, { timeout: 10000 }).catch(() => {}); await sleep(400);
    const a1 = await np.evaluate(() => { const t = document.getElementById('tabs'), r = t.getBoundingClientRect(); return { st: window.__T2.navState(), saved: window.__T.S.settings.navLayout, order: [...t.querySelectorAll('button[data-page]')].map((b) => b.getAttribute('data-page')), parent: t.parentElement.tagName, pos: getComputedStyle(t).position, bottom: Math.round(r.bottom) === innerHeight, page: window.__T.S.page, chips: document.querySelectorAll('#chips .chip').length, toast: document.getElementById('toast').textContent, icons: t.querySelectorAll('.nav-icon').length, launch: !!document.getElementById('navLaunch').offsetParent, margin: getComputedStyle(document.getElementById('capture')).marginLeft }; });
    check('Admin → Access → “Page navigation”: choosing the bottom tab bar saves it with the settings and puts the original tab bar back — same order, at the bottom of the window, no icons — keeping the page and the slicers', a0.card && a0.val === 'sidebar' && a1.saved === 'bottom' && !a1.st.on && a1.parent === 'BODY' && ['fixed', 'relative'].includes(a1.pos) && a1.bottom && a1.order.join() === order0.join() && a1.icons === 0 && a1.page === 'admin' && a1.chips >= 1 && /Bottom tab bar saved/.test(a1.toast) && !a1.launch && a1.margin === '0px', JSON.stringify({ a0, a1 }));
    await np.reload(); await np.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await sleep(1500);
    const a2 = await np.evaluate(() => ({ st: window.__T2.navState(), saved: window.__T.S.settings.navLayout, rows: window.__T.S.rows.length, focus: document.activeElement === document.body }));
    await np.click('#tabs [data-page="admin"]'); await sleep(900); await np.selectOption('#navLayoutSel', 'sidebar'); await np.click('#navLayoutSave'); await np.waitForFunction(() => window.__T2.navState().on, null, { timeout: 10000 }).catch(() => {}); await sleep(400);
    const a3 = await np.evaluate(() => ({ st: window.__T2.navState(), saved: window.__T.S.settings.navLayout, page: window.__T.S.page, focus: document.activeElement && document.activeElement.id }));
    check('the layout survives a reload, and Admin can switch back to the sidebar; the sidebar never takes the keyboard focus (nothing focused after a reload, the focus stays on Save)', a2.rows > 0 && a2.saved === 'bottom' && !a2.st.on && a2.focus && a3.st.on && a3.st.inDock && a3.saved === 'sidebar' && a3.page === 'admin' && a3.focus === 'navLayoutSave', JSON.stringify({ a2, a3 }));
    // roles: an Editor and a Viewer see the layout Admin chose, only their pages, and no layout setting
    const rl = await np.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = [S.protected, S.user, S.role], out = {};
      try { for (const r of ['editor', 'viewer']) { S.protected = true; S.user = r + '.test'; S.role = r; T2.applyPermsUI(); T2.renderPage(true);
          const a = document.querySelector('#tabs [data-page="admin"]'); out[r] = { on: T2.navState().on, access: !!a && !!a.offsetParent, shown: [...document.querySelectorAll('#tabs button[data-page]')].filter((b) => b.offsetParent).length }; } }
      finally { S.protected = keep[0]; S.user = keep[1]; S.role = keep[2]; T2.applyPermsUI(); T2.renderPage(true); }
      out.back = T2.navState().on && !!document.querySelector('#tabs [data-page="admin"]').offsetParent; return out; });
    check('an Editor and a Viewer get the sidebar Admin chose, without the Access page (so no layout setting); Admin gets it back', rl.editor.on && !rl.editor.access && rl.viewer.on && !rl.viewer.access && rl.viewer.shown >= 20 && rl.back, JSON.stringify(rl));
    // phones: the Pages button opens the list as a drawer
    await np.click('#tabs [data-page="overview"]'); await sleep(1000);
    await np.setViewportSize({ width: 390, height: 844 }); await sleep(900);
    const p0 = await np.evaluate(() => ({ st: window.__T2.navState(), launch: !!document.getElementById('navLaunch').offsetParent, tabsShown: !!document.getElementById('tabs').offsetParent, sw: document.documentElement.scrollWidth <= innerWidth + 1, margin: getComputedStyle(document.getElementById('capture')).marginLeft }));
    await np.click('#navLaunch'); await sleep(500);
    const p1 = await np.evaluate(() => { const d = document.getElementById('navDock'); return { st: window.__T2.navState(), modal: d.matches(':modal'), focus: (document.activeElement.getAttribute && document.activeElement.getAttribute('data-page')) || document.activeElement.id, exp: document.getElementById('navLaunch').getAttribute('aria-expanded'), w: Math.round(d.getBoundingClientRect().width), lock: getComputedStyle(document.body).overflow }; });
    await np.keyboard.press('Escape'); await sleep(400);
    const p2 = await np.evaluate(() => ({ st: window.__T2.navState(), focus: document.activeElement.id }));
    await np.click('#navLaunch'); await sleep(400); await np.mouse.click(372, 420); await sleep(400);
    const p3 = await np.evaluate(() => window.__T2.navState());
    await np.click('#navLaunch'); await sleep(400); await np.click('#tabs [data-page="trend"]'); await sleep(1200);
    const p4 = await np.evaluate(() => ({ st: window.__T2.navState(), page: window.__T.S.page, focus: document.activeElement.id, sw: document.documentElement.scrollWidth <= innerWidth + 1 }));
    check('phone (390 px): a Pages button in the header, no tab bar; it opens the list as a drawer with the current page focused; Escape, a tap outside or choosing a page closes it, and the focus goes back where it belongs', p0.st.on && !p0.st.open && p0.launch && !p0.tabsShown && p0.sw && p0.margin === '0px' && p1.st.drawer && p1.modal && p1.focus === 'overview' && p1.exp === 'true' && p1.w <= 320 && p1.lock === 'hidden' && !p2.st.drawer && p2.focus === 'navLaunch' && !p3.drawer && !p4.st.drawer && p4.page === 'trend' && p4.focus === 'report' && p4.sw, JSON.stringify({ p0, p1, p2, p3, p4 }));
    await np.setViewportSize({ width: 1440, height: 900 }); await sleep(900);
    // every theme: the sidebar's text is readable on its own background
    const nr = {};
    for (const th of ['light', 'glass', 'dark', 'abyss', 'system-dark']) {
      if (th === 'system-dark') await np.emulateMedia({ colorScheme: 'dark' });
      await np.selectOption('#optTheme', th === 'system-dark' ? 'system' : th); await sleep(700);
      nr[th] = await np.evaluate(() => { const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
        const rgba = (s) => { const m = (s.match(/[\d.]+/g) || []).map(Number); return m.length >= 3 ? [m[0], m[1], m[2], m.length > 3 ? m[3] : 1] : null; };
        const mix = (top, under) => [top[0] * top[3] + under[0] * (1 - top[3]), top[1] * top[3] + under[1] * (1 - top[3]), top[2] * top[3] + under[2] * (1 - top[3])];
        const d = document.getElementById('navDock'), dc = getComputedStyle(d), page = rgba(getComputedStyle(document.body).backgroundColor), stops = (dc.backgroundImage.match(/rgba?\([^)]*\)/g) || []).map(rgba);
        const bases = stops.length ? stops.map((s) => mix(s, page)) : [mix(rgba(dc.backgroundColor), page)];
        const cr = (e) => { const own = rgba(getComputedStyle(e).backgroundColor), fg = lum(rgba(getComputedStyle(e).color)); return Math.min(...bases.map((b) => { const bg = lum(own && own[3] > 0 ? mix(own, b) : b); return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05); })); };
        const on = document.querySelector('#tabs button.on'), off = document.querySelector('#tabs button:not(.on)'), gt = document.querySelector('.nav-group-title');
        return { theme: document.documentElement.getAttribute('data-theme'), on: +cr(on).toFixed(2), off: +cr(off).toFixed(2), group: +cr(gt).toFixed(2), shown: window.__T2.navState().on }; });
      if (th === 'system-dark') await np.emulateMedia({ colorScheme: 'light' });
    }
    await np.selectOption('#optTheme', 'light'); await sleep(500);
    check('the sidebar reads well in every theme — Light, Glass, Dark, Dune and System in dark mode: page names, group titles and the current page at 4.5:1 or more', Object.values(nr).every((r) => r.shown && r.on >= 4.5 && r.off >= 4.5 && r.group >= 4.5), JSON.stringify(nr));
    // the deck's full screen, print, and a screenshot never show the sidebar
    await np.click('#tabs [data-page="rca"]'); await sleep(2200); await np.click('[data-anseg="rcview"][data-v="deck"]'); await sleep(1500);
    await np.click('[data-dk="present"]'); await sleep(700);
    const pr = await np.evaluate(() => ({ fs: !!window.__T2.DK.fs, dock: getComputedStyle(document.getElementById('navDock')).display }));
    await np.keyboard.press('Escape'); await sleep(500); await np.click('[data-anseg="rcview"][data-v="lines"]').catch(() => {}); await sleep(800);
    // print on a page without charts: emulating print and back on the 360° charts logs Chromium's benign “ResizeObserver loop”
    // notice, with either layout and in v2.9.0 alike (Test_Results_v2.10.0.md)
    await np.click('#tabs [data-page="guide"]'); await sleep(1000);
    await np.emulateMedia({ media: 'print' }); await sleep(300);
    const pp = await np.evaluate(() => ({ dock: getComputedStyle(document.getElementById('navDock')).display, margin: getComputedStyle(document.getElementById('capture')).marginLeft }));
    await np.emulateMedia({ media: 'screen' }); await sleep(300);
    await np.click('#tabs [data-page="overview"]'); await sleep(1500);
    await np.click('#btnShot'); const [nsh] = await Promise.all([np.waitForEvent('download', { timeout: 60000 }), np.click('#shotQuick')]);
    const nbuf = fs.readFileSync(await nsh.path()), ign = await np.evaluate(() => ({ dock: document.getElementById('navDock').getAttribute('data-html2canvas-ignore'), launch: document.getElementById('navLaunch').getAttribute('data-html2canvas-ignore'), inCap: !!document.getElementById('capture').querySelector('#navDock,#navLaunch') }));
    check('presenting the deck, printing and the page screenshot never show the sidebar (the picture is the report only)', pr.fs && pr.dock === 'none' && pp.dock === 'none' && pp.margin === '0px' && nbuf.slice(1, 4).toString() === 'PNG' && ign.dock === 'true' && ign.launch === 'true' && !ign.inCap, JSON.stringify({ pr, pp, ign, png: nbuf.length }));
    check('no console errors with the sidebar across pages, search, the rail, the drawer, the themes and the exports', N.p.errors.length === 0, N.p.errors.slice(0, 3).join(' | '));
    await N.ctx.close();
  }

  console.log('\n2zj. v2.11 — the Decision Room, Report checks and Executive 3D (your Codex v3.1.4 pages, merged): the same numbers, the period comparison, the what-if, the decision journal, the evidence CSV, the 3D modes, motion, presentation and the fallback');
  {
    const R = await open(browser, url); const rp = R.p; rp.on('dialog', (d) => d.accept()); // “Remove this saved decision?” is a confirm()
    await loadFiles(rp, [XL]);
    const pc = (v) => v == null ? '—' : (v * 100).toFixed(1) + '%';
    const model = () => rp.evaluate(() => { const M = window.__T2.nqd().E.model(); return { ready: M.scenarioReady, readable: M.readable, dup: M.coverage.duplicates, range: !!document.getElementById('nqdScenarioRange'), C: M.compare }; });
    const filt = async (f) => { await rp.evaluate((x) => window.__T2.applyFilters(Object.assign({ p: [], c: [], ch: [], s: [], from: '', to: '' }, x)), f); await sleep(900); };
    // the pages and where they sit: Executive Brief → Decision Room → Executive 3D in the Executive group, Report checks first in Data & access
    await rp.click('#tabs [data-page="overview"]'); await sleep(900);
    const nv = await rp.evaluate(() => { const pages = [...document.querySelectorAll('#tabs button[data-page]')].map((b) => b.getAttribute('data-page')), at = (k) => pages.indexOf(k), ic = (k) => !!document.querySelector('#tabs [data-page="' + k + '"] .nav-icon svg');
      return { pages, ex: ['overview', 'brief', 'decision', 'exec3d', 'summary', 'sales'].map(at), rd: [at('reporting'), at('data')], icons: ['decision', 'exec3d', 'reporting'].map(ic), names: ['decision', 'exec3d', 'reporting'].map((k) => (document.querySelector('#tabs [data-page="' + k + '"] .nav-label') || document.querySelector('#tabs [data-page="' + k + '"]')).textContent.trim()), uniq: new Set(pages).size === pages.length, start: window.__T.S.page }; });
    check('the three pages sit in the sidebar once each, with their icons: Decision Room and Executive 3D after the Executive Brief, Report checks before Data; the Overview stays the first page', nv.uniq && nv.ex.every((x, i) => x >= 0 && (i === 0 || x === nv.ex[i - 1] + 1)) && nv.rd[0] >= 0 && nv.rd[1] === nv.rd[0] + 1 && nv.icons.every(Boolean) && nv.names.join('|') === 'Decision Room|Executive 3D|Report checks' && nv.pages[0] === 'overview', JSON.stringify({ ex: nv.ex, rd: nv.rd, icons: nv.icons, names: nv.names }));
    // 1 · the Decision Room reads the dashboard's own numbers
    await tabGo(rp, 'decision'); await rp.waitForSelector('#page .nqd-room', { timeout: 15000 }); await sleep(600);
    const d0 = await rp.evaluate(() => { const T = window.__T, T2 = window.__T2, M = T2.nqd().E.model(), sl = T.slice(), m = T.agg(sl.rows), o = T2.xbData(sl), txt = document.querySelector('#page .nqd-room').innerText;
      return { fulfil: M.m.fulfil, attain: M.m.attain, f: M.m.f, a: M.m.a, exp: { fulfil: m.fulfil, attain: m.attain, f: m.f, a: m.a }, gap: o.recon ? o.shKg + o.ovKg : null, readable: M.readable, lastF: M.coverage.lastF, lastA: M.coverage.lastA, expF: sl.rows.filter((r) => r.k === 'f').map((r) => r.d).sort().pop(), expA: sl.rows.filter((r) => r.k === 'a').map((r) => r.d).sort().pop(), txt }; });
    check('Decision Room: fulfillment, attainment, Daily FC and dispatch KG are the dashboard’s own (agg of the same slice), shown on the page, with the reporting dates', d0.readable && d0.fulfil === d0.exp.fulfil && d0.attain === d0.exp.attain && d0.f === d0.exp.f && d0.a === d0.exp.a && d0.txt.indexOf(pc(d0.fulfil)) >= 0 && d0.txt.indexOf(pc(d0.attain)) >= 0 && d0.lastF === d0.expF && d0.lastA === d0.expA, JSON.stringify({ fulfil: d0.fulfil, attain: d0.attain, lastF: d0.lastF, lastA: d0.lastA, expF: d0.expF, expA: d0.expA, onPage: [d0.txt.indexOf(pc(d0.fulfil)) >= 0, d0.txt.indexOf(pc(d0.attain)) >= 0] }));
    // 2 · the what-if: off when the selection has repeated rows or a custom formula, on for clean dates, and the same arithmetic as the formula
    const w0 = await model();
    check('the what-if stays off on the full data, which has repeated-row candidates (it never models on doubtful rows)', !w0.ready && w0.dup > 0 && !w0.range, JSON.stringify({ ready: w0.ready, dup: w0.dup, range: w0.range }));
    await filt({ from: '2026-09-01', to: '2026-09-07' });
    const w1 = await rp.evaluate(() => { const E = window.__T2.nqd().E, M = E.model(), r = document.getElementById('nqdScenarioRange'), pick = document.getElementById('nqdScenarioCode'); if (!r) return { ready: M.scenarioReady, range: false, dup: M.coverage.duplicates };
      r.value = '50'; r.dispatchEvent(new Event('input', { bubbles: true })); const code = M.causes.find((c) => c.index === +pick.value), V = M.m.V, red = Math.min(V.DEV_AF, code.kg * 0.5), exp = Math.max(0, 1 - (V.DEV_AF - red) / V.DFC);
      return { ready: M.scenarioReady, range: true, shown: document.getElementById('nqdProjected').textContent.trim(), exp, share: document.getElementById('nqdShare').textContent.trim(), api: E.scenario(M, code.index, 50).projected, bad: [E.scenario(M, code.index, 101), E.scenario(M, code.index, -1), E.scenario(M, code.index, 12.5)] }; });
    check('Sep 1–7 (no repeated rows): the what-if is on; at 50 % of the top reason code it shows max(0, 1 − (DEV_AF − ½·KG) / DFC), and 101 %, −1 % and 12.5 % are refused', w1.ready && w1.range && Math.abs(w1.api - w1.exp) < 1e-12 && w1.shown === pc(w1.exp) && w1.share === '50%' && w1.bad.every((x) => x === null), JSON.stringify(w1));
    const w2 = await rp.evaluate(() => { const S = window.__T.S, keep = S.settings.formulas; S.settings.formulas = Object.assign({}, keep || {}, { fulfil: 'min(1, max(0, 1 - DEV_AF / DFC))' }); window.__T2.renderPage(true);
      const M = window.__T2.nqd().E.model(), out = { ready: M.scenarioReady, range: !!document.getElementById('nqdScenarioRange'), formula: M.formula }; S.settings.formulas = keep; window.__T2.renderPage(true); out.back = window.__T2.nqd().E.model().scenarioReady; return out; });
    check('a custom fulfillment formula turns the what-if off (it is written for the standard formula only), and the standard formula turns it back on', !w2.ready && !w2.range && w2.back, JSON.stringify(w2));
    // 3 · the period comparison: whole windows and matched day offsets, against an independent sum of the same rows
    await filt({ from: '2026-09-08', to: '2026-09-14' });
    const c1 = await rp.evaluate(() => { const T = window.__T, C = window.__T2.nqd().E.model().compare, rows = T.S.rows, a = T.agg(rows.filter((r) => r.d >= '2026-09-08' && r.d <= '2026-09-14')), b = T.agg(rows.filter((r) => r.d >= '2026-09-01' && r.d <= '2026-09-07')), el = document.getElementById('nqdComparison');
      return { range: C.range, cp: C.currentPaired, pp: C.priorPaired, pairs: C.pairs.length, first: C.pairs[0], raw: C.raw, matched: C.matched, exp: { current: a.fulfil, prior: b.fulfil, relative: (a.fulfil - b.fulfil) / b.fulfil, dd: a.a - b.a }, txt: el ? el.innerText : '' }; });
    const near = (x, y) => x != null && y != null && Math.abs(x - y) < 1e-9;
    check('period comparison, Sep 8–14 against Sep 1–7: 7 paired days each, 7 matched offsets (Sep 8 ↔ Sep 1), and the rates, the relative change and the dispatch difference equal an independent sum of the same rows', c1.range && c1.range.from === '2026-09-01' && c1.range.to === '2026-09-07' && c1.cp === 7 && c1.pp === 7 && c1.pairs === 7 && c1.first.join() === '2026-09-08,2026-09-01' && near(c1.raw.current, c1.exp.current) && near(c1.raw.prior, c1.exp.prior) && near(c1.raw.relative, c1.exp.relative) && near(c1.raw.dispatchDifference, c1.exp.dd) && near(c1.matched.relative, c1.exp.relative), JSON.stringify({ range: c1.range, cp: c1.cp, pp: c1.pp, raw: c1.raw }));
    await rp.click('[data-nqd-pairs]'); await sleep(400);
    const pm = await rp.evaluate(() => ({ rows: document.querySelectorAll('#modalRoot .nqd-pairs tbody tr').length, first: (document.querySelector('#modalRoot .nqd-pairs tbody tr') || {}).innerText }));
    await rp.keyboard.press('Escape'); await sleep(300);
    // dated zero against missing: a dispatch row of 0 KG on a date is reported (the day pairs, the prior rate is 0, so no relative change); no row is not reported
    const z = await rp.evaluate(() => { const S = window.__T.S, E = window.__T2.nqd().E, keep = S.rows, inPrior = (r) => r.k === 'a' && r.d >= '2026-09-01' && r.d <= '2026-09-07'; try {
      S.rows = keep.map((r) => inPrior(r) ? Object.assign({}, r, { v: 0, w: 0, a: 0 }) : r); const Z = E.model().compare; window.__T2.renderPage(true); const zTxt = document.getElementById('nqdComparison').innerText;
      S.rows = keep.filter((r) => !inPrior(r)); const Mi = E.model().compare;
      return { zero: { pp: Z.priorPaired, pairs: Z.pairs.length, prior: Z.raw && Z.raw.prior, rel: Z.raw && Z.raw.relative }, miss: { pp: Mi.priorPaired, pairs: Mi.pairs.length, raw: Mi.raw }, zTxt: zTxt.slice(0, 600) }; } finally { S.rows = keep; window.__T2.renderPage(true); } });
    check('matched reporting dates open as a list of the 7 pairs; dated zero dispatch counts as reported (7 pairs, prior rate 0 %, relative change unavailable), missing dispatch does not (0 pairs, no comparison)', pm.rows === 7 && z.zero.pp === 7 && z.zero.pairs === 7 && z.zero.prior === 0 && z.zero.rel === null && /unavailable|—/i.test(z.zTxt) && z.miss.pp === 0 && z.miss.pairs === 0 && z.miss.raw === null, JSON.stringify({ pm, zero: z.zero, miss: z.miss }));
    // Executive 3D reads coverage as the Decision Room does (v2.11 review): no dispatch rows for Sep 10–12 is "not reported", never 0 %; a prior window without dispatch gives no comparison
    await rp.evaluate(() => { window.__keepRows = window.__T.S.rows; window.__T.S.rows = window.__keepRows.filter((r) => !(r.k === 'a' && r.d >= '2026-09-10' && r.d <= '2026-09-12')); });
    await filt({ from: '2026-09-10', to: '2026-09-12' }); await tabGo(rp, 'exec3d'); await sleep(1500);
    const md1 = await rp.evaluate(() => ({ kf: ((document.querySelector('#page [data-tx-kpi="fulfil"]') || {}).innerText || '').replace(/\s+/g, ' '), txt: document.getElementById('page').innerText }));
    await filt({ from: '2026-09-13', to: '2026-09-15' }); await sleep(800);
    const md2 = await rp.evaluate(() => document.getElementById('page').innerText);
    await rp.evaluate(() => { window.__T.S.rows = window.__keepRows; delete window.__keepRows; }); await tabGo(rp, 'decision'); await filt({});
    check('Executive 3D with no dispatch rows for the dates says “Dispatch is not reported for these dates” (no 0.0 % fulfillment); with a prior window lacking dispatch it shows no 0.0 % comparison', /Dispatch is not reported for these dates/.test(md1.txt) && !/0\.0%/.test(md1.kf) && !/0\.0% →/.test(md2), JSON.stringify({ kf: md1.kf, hasMsg: /not reported/.test(md1.txt), cmp: (md2.match(/\d+\.\d% → \d+\.\d%[^\n]*/) || [''])[0] }));
    // 4 · the decision journal: create, reload, edit, a stale second window, remove
    await filt({ from: '2026-09-01', to: '2026-09-07' });
    await rp.waitForSelector('[data-nqd-new]:not([hidden])', { timeout: 10000 });
    const ACT = 'Recheck the Daily FC for depot 7 <img src=x onerror="window.__xss=1">';
    await rp.click('[data-nqd-new]'); await rp.waitForSelector('#modalRoot [data-nqd-action]');
    const ctx0 = await rp.evaluate(() => document.querySelector('#modalRoot .nqd-entry-context').innerText);
    await rp.fill('#modalRoot [data-nqd-action]', ACT); await rp.fill('#modalRoot [data-nqd-owner]', 'Planning lead'); await rp.fill('#modalRoot [data-nqd-due]', '2026-09-21');
    await rp.click('#modalRoot button:has-text("Save follow-up")');
    await rp.waitForFunction(() => !document.querySelector('#modalRoot [data-nqd-action]') && document.querySelectorAll('#page [data-nqd-entry]').length === 1, null, { timeout: 10000 }).catch(() => {});
    const KEY = 'nq-decision-v1:open', rawRec = async (k) => (await idbRaw(rp, k)).rec;
    const j1 = await rp.evaluate(async () => { const J = window.__T2.nqd().J, s = J.session(), r = await J.read(s), e = document.querySelector('#page [data-nqd-entry]'); return { key: s.key, n: r.entries.length, e: r.entries[0], ui: e ? e.innerText : '', note: document.querySelector('[data-nqd-journal-status]').textContent, xss: !!window.__xss, img: !!document.querySelector('#nqdJournal img') }; });
    const r1 = await rawRec(KEY);
    check('journal: a follow-up is saved with its evidence snapshot (dates, scope, fulfillment, reporting dates, formula), listed as text (no markup ran), under one key for this browser', j1.key === KEY && j1.n === 1 && j1.e.action === ACT && j1.e.owner === 'Planning lead' && j1.e.due === '2026-09-21' && j1.e.status === 'open' && j1.e.snapshot.from === '2026-09-01' && j1.e.snapshot.to === '2026-09-07' && j1.e.snapshot.forecastThrough === '2026-09-07' && /max\(0, 1 - DEV_AF \/ DFC\)/.test(j1.e.snapshot.formula) && j1.ui.indexOf('Recheck the Daily FC') >= 0 && !j1.xss && !j1.img && /1 of 1/.test(j1.note) && /Sep 1, 2026/.test(ctx0) && r1 && r1.data && r1.data.enc === 0, JSON.stringify({ key: j1.key, n: j1.n, note: j1.note, enc: r1 && r1.data && r1.data.enc, xss: j1.xss, img: j1.img, ui: j1.ui.slice(0, 80), ctx: ctx0.slice(0, 80), e: j1.e && [j1.e.action === ACT, j1.e.owner, j1.e.due, j1.e.status] }).slice(0, 500));
    await rp.reload(); await rp.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden') && window.__T.S.ready, null, { timeout: 60000 }); await sleep(800);
    await tabGo(rp, 'decision'); await rp.waitForSelector('#page [data-nqd-history]'); await rp.selectOption('#page [data-nqd-history]', 'all'); await sleep(400);
    const j2 = await rp.evaluate(() => [...document.querySelectorAll('#page [data-nqd-entry]')].map((e) => e.innerText));
    await rp.click('#page [data-nqd-entry]'); await rp.waitForSelector('#modalRoot [data-nqd-action]');
    const ed = await rp.evaluate(() => ({ action: document.querySelector('#modalRoot [data-nqd-action]').value, owner: document.querySelector('#modalRoot [data-nqd-owner]').value, rm: !!document.querySelector('#modalRoot button.danger, #modalRoot .btn.danger') || /Remove entry/.test(document.querySelector('#modalRoot').innerText) }));
    await rp.selectOption('#modalRoot [data-nqd-status]', 'working'); await rp.click('#modalRoot button:has-text("Save follow-up")'); await sleep(900);
    const j3 = await rp.evaluate(async () => { const J = window.__T2.nqd().J, r = await J.read(J.session()); return { e: r.entries[0], n: r.entries.length, ui: (document.querySelector('#page [data-nqd-entry]') || {}).innerText }; });
    check('journal: after a reload the entry is still there; it opens with its values and saves an edit (In progress) under a new revision', j2.length === 1 && /Planning lead/.test(j2[0]) && ed.action === ACT && ed.owner === 'Planning lead' && ed.rm && j3.n === 1 && j3.e.status === 'working' && j3.e.rev !== j1.e.rev && /In progress/.test(j3.ui), JSON.stringify({ j2, ed: { owner: ed.owner, rm: ed.rm }, status: j3.e && j3.e.status }));
    // a second window opens the same entry; the first saves a change; the second's save is refused, nothing of it is written
    const rp2 = await R.ctx.newPage(); rp2.errors = []; rp2.on('pageerror', (e) => rp2.errors.push('pageerror: ' + e.message)); rp2.on('console', (m) => { if (m.type() === 'error') rp2.errors.push(m.text()); });
    await rp2.addInitScript(() => { window.__TEST__ = true; }); await rp2.goto(url); await rp2.waitForFunction(() => window.__T && window.__T.S.ready, null, { timeout: 60000 }); await sleep(600);
    await tabGo(rp2, 'decision'); await rp2.waitForSelector('#page [data-nqd-history]'); await rp2.selectOption('#page [data-nqd-history]', 'all'); await sleep(400);
    await rp2.click('#page [data-nqd-entry]'); await rp2.waitForSelector('#modalRoot [data-nqd-action]');
    await rp.click('#page [data-nqd-entry]'); await rp.waitForSelector('#modalRoot [data-nqd-owner]'); await rp.fill('#modalRoot [data-nqd-owner]', 'Depot lead'); await rp.click('#modalRoot button:has-text("Save follow-up")'); await sleep(900);
    await rp2.fill('#modalRoot [data-nqd-action]', 'A stale edit from the second window'); await rp2.click('#modalRoot button:has-text("Save follow-up")'); await sleep(900);
    const st = await rp2.evaluate(() => ({ open: !!document.querySelector('#modalRoot [data-nqd-action]'), msg: (document.querySelector('#modalRoot [data-nqd-save-error]') || {}).textContent }));
    const j4 = await rp.evaluate(async () => { const J = window.__T2.nqd().J, r = await J.read(J.session()); return r.entries.map((e) => [e.action, e.owner, e.status]); });
    check('journal: a stale edit from a second window is refused (“This entry changed in another window. Reopen it to continue.”), its dialog stays open, and the first window’s change is the one kept', st.open && st.msg === 'This entry changed in another window. Reopen it to continue.' && j4.length === 1 && j4[0][0] === ACT && j4[0][1] === 'Depot lead', JSON.stringify({ st, j4 }));
    await rp2.keyboard.press('Escape'); await sleep(200); check('no console errors in the second window', rp2.errors.length === 0, rp2.errors.slice(0, 2).join(' | ')); await rp2.close();
    await rp.click('#page [data-nqd-entry]'); await rp.waitForSelector('#modalRoot [data-nqd-action]'); await rp.click('#modalRoot button:has-text("Remove entry")'); await sleep(900);
    const j5 = await rp.evaluate(async () => { const J = window.__T2.nqd().J, r = await J.read(J.session()); return { n: r.entries.length, ui: document.querySelectorAll('#page [data-nqd-entry]').length, note: document.querySelector('[data-nqd-journal-status]').textContent }; });
    check('journal: Remove entry (after the confirmation) removes it from this browser', j5.n === 0 && j5.ui === 0 && /0 of 0/.test(j5.note), JSON.stringify(j5));
    // sign-out ends the session the journal holds; company sign-in (SSO) and limited copies get no journal
    await rp.click('[data-nqd-new]'); await rp.waitForSelector('#modalRoot [data-nqd-action]');
    const so = await rp.evaluate(async () => { const J = window.__T2.nqd().J, s0 = J.session(); window.dispatchEvent(new CustomEvent('takween-auth:signout', { detail: { reason: 'test' } })); await new Promise((r) => setTimeout(r, 300)); let err = ''; try { await J.read(s0); } catch (e) { err = e.message; }
      return { dialog: !!document.querySelector('#modalRoot [data-nqd-action]'), room: !!document.querySelector('#page .nqd-room'), current: J.current(s0), err, fresh: !!J.session() }; });
    check('a sign-out (the app’s takween-auth:signout) closes the open journal dialog, removes the room and invalidates the session it held; a new session can be opened', !so.dialog && !so.room && !so.current && so.err === 'The dashboard session changed. Reopen the journal.' && so.fresh, JSON.stringify(so));
    await tabGo(rp, 'overview'); await sleep(500);
    const rs = {};
    for (const [k, v] of [['sso', { u: 'x@example.test' }], ['scope', { p: ['Orvex'] }]]) { await rp.evaluate(([kk, vv]) => { window.__keep = window.__T.S[kk]; window.__T.S[kk] = vv; }, [k, v]); await tabGo(rp, 'decision'); await sleep(600);
      rs[k] = await rp.evaluate(() => { const J = window.__T2.nqd().J; return { msg: J.unavailable(), session: !!J.session(), note: (document.querySelector('[data-nqd-journal-status]') || {}).textContent, add: !!document.querySelector('[data-nqd-new]:not([hidden])') }; });
      await rp.evaluate((kk) => { window.__T.S[kk] = window.__keep; }, k); await tabGo(rp, 'overview'); await sleep(400); }
    check('company sign-in (SSO) and limited sessions get no journal: “available to editors and admins with full local access”, no session, no Record button', ['sso', 'scope'].every((k) => rs[k] && !rs[k].session && !rs[k].add && /editors and admins with full local access/.test(rs[k].msg) && rs[k].note === rs[k].msg), JSON.stringify(rs));
    // 5 · the evidence CSV: the measures, dates and comparison, never journal text or raw rows, and formulas made inert
    await tabGo(rp, 'decision'); await filt({ from: '2026-09-01', to: '2026-09-07' }); await rp.waitForSelector('#page [data-nqd-export]'); await sleep(500);
    await rp.click('[data-nqd-new]'); await rp.waitForSelector('#modalRoot [data-nqd-action]'); await rp.fill('#modalRoot [data-nqd-action]', 'JOURNAL-ONLY-TEXT ' + ACT); await rp.click('#modalRoot button:has-text("Save follow-up")'); await sleep(900);
    const [ev] = await Promise.all([rp.waitForEvent('download', { timeout: 30000 }), rp.click('#page [data-nqd-export]')]);
    const evCsv = fs.readFileSync(await ev.path(), 'utf8');
    const ids = await rp.evaluate(() => { const r = window.__T.slice().rows; return { bp: [...new Set(r.map((x) => x.bp))].slice(0, 300), sku: [...new Set(r.map((x) => x.sku))].slice(0, 300), f: window.__T.agg(r).fulfil }; });
    const cells = await rp.evaluate(() => { const c = window.__T2.nqd().E.cell; return ['=1+1', '+1', '-2', '@SUM(A1)', ' =1', '\t=1', '​=1', '＝1', 'plain'].map(c); });
    check('evidence CSV: named for the selection, the measures, reporting dates and comparison — no journal text, no customer or SKU from the rows', ev.suggestedFilename() === 'TAKWEEN_decision_evidence_2026-09-07.csv' && evCsv.charCodeAt(0) === 0xfeff && /TAKWEEN Decision Room/.test(evCsv) && /Daily FC reported through,2026-09-07/.test(evCsv) && evCsv.indexOf(pc(ids.f)) >= 0 && /Matched relative day offsets/.test(evCsv) && evCsv.indexOf('JOURNAL-ONLY-TEXT') < 0 && evCsv.indexOf('Planning lead') < 0 && !ids.bp.some((b) => evCsv.indexOf(b) >= 0) && !ids.sku.some((s) => evCsv.indexOf(s) >= 0) && evCsv.split('\r\n').length < 120, evCsv.split('\r\n').length + ' lines · ' + JSON.stringify(evCsv.slice(0, 160)));
    check('evidence CSV cells: text starting with = + - @ (also after spaces, a tab, a zero-width space or full-width ＝) is made inert with a leading apostrophe', cells.slice(0, 8).every((x) => /^"?'/.test(x)) && cells[8] === 'plain', JSON.stringify(cells));
    // 6 · Report checks: the coverage checks as a page and a CSV, each check linking to its page
    await tabGo(rp, 'reporting'); await sleep(900);
    const rc = await rp.evaluate(() => { const Z = window.__T2.rdChecks(window.__T.slice(), {}), el = document.querySelector('#page'); return { n: Z.checks.length, ids: Z.checks.map((c) => c.id + ':' + c.status), labels: Z.checks.map((c) => c.label), txt: el.innerText, links: [...el.querySelectorAll('[data-rd-page]')].map((b) => b.getAttribute('data-rd-page')), exp: !!el.querySelector('[data-rd-export]') }; });
    const [rdl] = await Promise.all([rp.waitForEvent('download', { timeout: 30000 }), rp.click('#page [data-rd-export]')]); const rdCsvTxt = fs.readFileSync(await rdl.path(), 'utf8');
    const lk = rc.links[0]; if (lk) { await rp.click('#page [data-rd-page="' + lk + '"] >> nth=0'); await sleep(700); } const lkTo = await rp.evaluate(() => window.__T.S.page);
    check('Report checks: every check on the page and in its CSV (no row data), and a check opens its page', rc.n >= 4 && rc.labels.every((l) => rc.txt.indexOf(l) >= 0 && rdCsvTxt.indexOf(l.split(',')[0]) >= 0) && /^﻿?"?Report checks/.test(rdCsvTxt) && !ids.bp.some((b) => rdCsvTxt.indexOf(b) >= 0) && rc.exp && !!lk && lkTo === lk, JSON.stringify({ n: rc.n, ids: rc.ids, links: rc.links, to: lkTo }));
    // 7 · Executive 3D: the reading order, the same numbers, the three modes, the objects as buttons, drag, motion, presentation, clean-up
    await filt({});
    await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX && window.__TX.state().renderer && window.__TX.state().world, null, { timeout: 30000 }); await sleep(800);
    const e0 = await rp.evaluate(() => { const T = window.__T, m = T.agg(T.slice().rows), pg = document.getElementById('page'), at = (sel) => { const el = pg.querySelector(sel); return el ? [...pg.querySelectorAll('*')].indexOf(el) : -1; };
      const k = (key) => ((pg.querySelector('[data-tx-kpi="' + key + '"]') || {}).innerText || '').replace(/\s+/g, ' ');
      return { order: ['.exv-hero', '.exv-kpis', '.exv-product', '#txStage'].map(at), kf: k('fulfil'), ka: k('attain'), f: m.fulfil, at: m.attain, gl: !pg.querySelector('#txStage canvas').hidden, fb: pg.querySelector('.tx-fallback').hidden, nodes: pg.querySelectorAll('[data-tx-node]').length }; });
    check('Executive 3D reads in the executive order (status, KPIs, the products, then the scene to explore) with the dashboard’s fulfillment and attainment, the WebGL scene on and its objects also as buttons', e0.order.every((x, i) => x >= 0 && (i === 0 || x > e0.order[i - 1])) && e0.kf.indexOf(pc(e0.f)) >= 0 && e0.ka.indexOf(pc(e0.at)) >= 0 && e0.gl && e0.fb && e0.nodes >= 2, JSON.stringify(e0));
    const modes = {};
    for (const md of ['reasons', 'trend', 'products']) { await rp.click('[data-tx-mode="' + md + '"]'); await rp.waitForFunction((x) => window.__TX.state().mode === x && window.__TX.state().world, md, { timeout: 15000 }); await sleep(500);
      modes[md] = await rp.evaluate((x) => { const s = window.__TX.state(), b = document.querySelector('[data-tx-mode="' + x + '"]'); return { mode: s.mode, pressed: b.getAttribute('aria-pressed'), tag: (document.querySelector('.tx-stage-tag') || {}).textContent, nodes: s.world.nodes.length, focus: document.activeElement && document.activeElement.getAttribute('data-tx-mode') }; }, md); }
    check('the three modes — Reasons, Daily trend, Products — rebuild the scene, mark the pressed button and keep the keyboard focus on it', ['reasons', 'trend', 'products'].every((md) => modes[md].mode === md && modes[md].pressed === 'true' && modes[md].nodes >= 1 && modes[md].focus === md) && /day/i.test(modes.trend.tag), JSON.stringify(modes));
    await rp.click('#page [data-tx-kpi="fulfil"]'); await sleep(700); const kd = await rp.evaluate(() => !!document.querySelector('#modalRoot .drbody')); await rp.keyboard.press('Escape'); await sleep(300);
    await rp.click('#page [data-tx-node="fulfillment"]'); await sleep(700); const nd = await rp.evaluate(() => !!document.querySelector('#modalRoot .drbody')); await rp.keyboard.press('Escape'); await sleep(300);
    const cv = await rp.evaluate(() => { const c = window.__TX.state().host.querySelector('canvas'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, turn: window.__TX.state().world.turn || 0 }; }); await sleep(300);
    await rp.mouse.move(cv.x + 20, cv.y + cv.h * 0.9); await rp.mouse.down(); for (let dx = 0; dx <= 300; dx += 30) { await rp.mouse.move(cv.x + 20 + dx, cv.y + cv.h * 0.9); await sleep(30); } await rp.mouse.up(); await sleep(300);
    const turned = await rp.evaluate(() => window.__TX.state().world.turn || 0);
    check('the KPI card and the fulfillment object open the dashboard’s drilldown; a drag turns the scene', kd && nd && Math.abs(turned - cv.turn) > 1, JSON.stringify({ kd, nd, turn: [cv.turn, turned] }));
    // motion: Pause stops the clock and is remembered; reduced motion pauses it too
    const clk = async () => { const a = await rp.evaluate(() => window.__TX.state().clock); await sleep(700); return [a, await rp.evaluate(() => window.__TX.state().clock)]; };
    const run1 = await clk(); await rp.click('#txPause'); await sleep(300); const run2 = await clk();
    const pz = await rp.evaluate(() => ({ paused: window.__TX.state().paused, ls: localStorage.getItem('of_3d_motion'), pressed: document.getElementById('txPause').getAttribute('aria-pressed'), label: document.getElementById('txPause').textContent }));
    // the next page load reads the stored choice. The value is given at document start: this headless Chromium sometimes drops the last
    // localStorage write across a reload (7 of 133 reloads with the app in this container, none of 40 on a bare page; the app only calls getItem/setItem — Test_Results_v2.11.0.md)
    await rp.addInitScript(() => { try { localStorage.setItem('of_3d_motion', JSON.stringify('off')); } catch (e) {} });
    await rp.reload(); await rp.waitForFunction(() => window.__T && window.__T.S.ready, null, { timeout: 60000 }); const pz1 = await rp.evaluate(() => ({ ls: localStorage.getItem('of_3d_motion'), paused: window.__TX.state().paused })); await sleep(500); await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX && window.__TX.state().world, null, { timeout: 30000 }); await sleep(500);
    const pz2 = await rp.evaluate(() => ({ paused: window.__TX.state().paused, state: window.__TX.pauseState(), ls: localStorage.getItem('of_3d_motion'), btn: document.getElementById('txPause').getAttribute('aria-pressed') })); pz2.atLoad = pz1; await rp.click('#txPause'); await rp.evaluate(() => window.__TX.state().host.scrollIntoView({ block: 'center' })); await sleep(400); const run3 = await clk();
    await rp.emulateMedia({ reducedMotion: 'reduce' }); await sleep(300); const rm = await rp.evaluate(() => window.__TX.pauseState()); await tabGo(rp, 'decision'); await sleep(700);
    const rmb = await rp.evaluate(() => { const b = document.querySelector('[data-nqd-motion]'); return { dis: b.disabled, label: b.textContent }; }); await rp.emulateMedia({ reducedMotion: 'no-preference' }); await sleep(200);
    check('Pause motion stops the scene’s clock, is pressed and stored for this browser (of_3d_motion off); a page opened with it stored starts paused; reduced motion pauses it and the Decision Room’s button says “Reduced motion”', run1[1] > run1[0] && run2[1] === run2[0] && pz.paused && pz.ls === '"off"' && pz.pressed === 'true' && pz2.paused && pz2.state && run3[1] > run3[0] && rm && rmb.dis && rmb.label === 'Reduced motion', JSON.stringify({ run1, run2, run3, pz, pz2, rm, rmb }));
    // Pause motion stays on the new pages (v2.11 review): on the Overview the cards, buttons and charts behave as with motion on
    const ovMotion = async () => { await tabGo(rp, 'overview'); await sleep(1400); return rp.evaluate(() => { const v = document.querySelector('#page .v'), bt = document.querySelector('#page .btn'), ch = Object.values((window.Chart && window.Chart.instances) || {});
      return { still: document.documentElement.classList.contains('tx-still'), v: v ? getComputedStyle(v).transition : '', btn: bt ? getComputedStyle(bt).transition : '', off: ch.filter((c) => c.config.options.animation === false).length, n: ch.length }; }); };
    const om1 = await ovMotion(); await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX.state().world, null, { timeout: 30000 }); await rp.click('#txPause'); await sleep(300);
    const om2 = await ovMotion(); await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX.state().world, null, { timeout: 30000 }); await rp.click('#txPause'); await sleep(300);
    check('Pause motion is for the new pages only: with it on, the Overview’s cards, buttons and charts keep exactly their motion-on behaviour', om2.still && om1.n > 0 && om1.v === om2.v && om1.btn === om2.btn && om1.off === om2.off, JSON.stringify({ om1, om2 }));
    // presentation mode: on, Escape leaves it, the focus goes back to its button; leaving the page always ends it
    await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX.state().world, null, { timeout: 30000 }); await sleep(400);
    await rp.click('#txPresent'); await sleep(300); const pr1 = await rp.evaluate(() => ({ on: document.documentElement.classList.contains('tx-focus'), pressed: document.getElementById('txPresent').getAttribute('aria-pressed'), label: document.getElementById('txPresent').textContent }));
    await rp.keyboard.press('Escape'); await sleep(300); const pr2 = await rp.evaluate(() => ({ on: document.documentElement.classList.contains('tx-focus'), focus: document.activeElement && document.activeElement.id }));
    await rp.click('#txPresent'); await sleep(200); await rp.evaluate(() => document.querySelector('#tabs [data-page="overview"]').click()); await sleep(600); const pr3 = await rp.evaluate(() => ({ on: document.documentElement.classList.contains('tx-focus'), renderer: !!window.__TX.state().renderer, world: !!window.__TX.state().world }));
    check('Present enlarges the scene (pressed, “Exit presentation”); Escape ends it with the focus back on Present; leaving the page ends it and frees the WebGL renderer', pr1.on && pr1.pressed === 'true' && pr1.label === 'Exit presentation' && !pr2.on && pr2.focus === 'txPresent' && !pr3.on && !pr3.renderer && !pr3.world, JSON.stringify({ pr1, pr2, pr3 }));
    // leaving while the scene is still starting, three times over: no errors, nothing left running
    for (let i = 0; i < 3; i++) { await rp.evaluate(() => { const go = (pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(); go('exec3d'); go('overview'); }); await sleep(150); }
    await sleep(600); const cl = await rp.evaluate(() => ({ renderer: !!window.__TX.state().renderer, page: window.__T.S.page }));
    // the pages link to each other
    await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX.state().world, null, { timeout: 30000 }); await rp.click('#page .nqd-link'); await sleep(700); const l1 = await rp.evaluate(() => window.__T.S.page);
    await rp.click('#page [data-nqd-route="exec3d"] >> nth=0'); await sleep(900); const l2 = await rp.evaluate(() => window.__T.S.page);
    await rp.click('#page [data-tx-page="reporting"] >> nth=0'); await sleep(700); const l3 = await rp.evaluate(() => window.__T.S.page);
    check('the pages link to each other (Executive 3D → Decision Room → Executive 3D → Report checks), and leaving the 3D page while it starts leaves nothing running', l1 === 'decision' && l2 === 'exec3d' && l3 === 'reporting' && !cl.renderer && cl.page === 'overview', JSON.stringify({ l1, l2, l3, cl }));
    // the logos: one product selected — TAKWEEN (centre) and the product logo stay apart and in frame through a full turn, at a phone and a desktop width
    const measure = () => rp.evaluate(() => { const T = TAKWEEN_THREE, s = window.__TX.state(), W = s.world, host = s.host, cam = W.camera, w = host.clientWidth, h = host.clientHeight;
      const rect = (o) => { const at = o.getWorldPosition(new T.Vector3()), right = new T.Vector3(o.scale.x / 2, 0, 0).applyQuaternion(cam.quaternion), up = new T.Vector3(0, o.scale.y / 2, 0).applyQuaternion(cam.quaternion), tl = at.clone().sub(right).add(up).project(cam), br = at.clone().add(right).sub(up).project(cam); return { l: (tl.x * .5 + .5) * w, r: (br.x * .5 + .5) * w, t: (.5 - tl.y * .5) * h, b: (.5 - br.y * .5) * h }; };
      return { w, h, nodes: W.nodes.length, logos: W.objects.filter((o) => o.isSprite).map((o) => Object.assign({ mark: o.userData.mark }, rect(o))) }; });
    const lg = {};
    for (const [vw, vh] of [[390, 844], [1440, 900]]) { await rp.setViewportSize({ width: vw, height: vh }); await sleep(300); await filt({ p: ['Orvex'] }); await tabGo(rp, 'exec3d'); await rp.waitForFunction(() => window.__TX.state().world && window.__TX.state().world.nodes.length === 1, null, { timeout: 30000 }); await sleep(600);
      const r = { frames: 0, overlap: 0, out: 0, marks: '' };
      for (let i = 0; i < 24; i++) { await rp.evaluate((t) => { window.__TX.state().world.turn = t; }, i * Math.PI / 12); await sleep(60); const f = await measure(); r.frames++; r.marks = f.logos.map((l) => l.mark).join();
        const nq = f.logos.find((l) => l.mark === 'takween'), pd = f.logos.find((l) => l.mark !== 'takween'); if (!nq || !pd) { r.out++; continue; }
        if (Math.max(nq.l - pd.r, pd.l - nq.r, nq.t - pd.b, pd.t - nq.b) <= 0) r.overlap++; if ([nq, pd].some((g) => g.l < 0 || g.t < 0 || g.r > f.w || g.b > f.h)) r.out++; }
      lg[vw] = Object.assign(r, { sw: await rp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) }); }
    await filt({});
    check('one product selected (Orvex): TAKWEEN and the Markb logo stay apart and inside the scene through a full turn at 390 and 1,440 px, and the phone page does not scroll sideways', [390, 1440].every((w) => lg[w].frames === 24 && lg[w].overlap === 0 && lg[w].out === 0 && lg[w].sw && /takween/.test(lg[w].marks) && /markb/.test(lg[w].marks)), JSON.stringify(lg));
    check('no console errors and no request outside the file across the Decision Room, the journal, the exports, Report checks and Executive 3D', R.p.errors.length === 0 && R.p.requests.length === 0, R.p.errors.slice(0, 3).join(' | ') + ' ' + R.p.requests.slice(0, 2).join(' '));
    await R.ctx.close();
    // the WebGL fallback: no 3D context on this device — the message, no canvas, and every figure and action still as labelled buttons
    const G = await open(browser, url); await loadFiles(G.p, [XL]);
    await G.p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return /webgl/i.test(String(t)) ? null : g.call(this, t, o); }; });
    await G.p.reload(); await G.p.waitForFunction(() => window.__T && window.__T.S.ready, null, { timeout: 60000 }); await sleep(600);
    await tabGo(G.p, 'exec3d'); await sleep(1500);
    const fb = await G.p.evaluate(() => { const pg = document.getElementById('page'), f = pg.querySelector('.tx-fallback'), cvs = pg.querySelector('#txStage canvas'), named = (sel) => [...pg.querySelectorAll(sel)].filter((b) => b.offsetParent && (b.textContent.trim() || b.getAttribute('aria-label'))).length;
      return { msg: f && !f.hidden ? f.textContent : '', canvas: cvs ? cvs.hidden : null, cls: pg.querySelector('#txStage').classList.contains('tx-no-gl'), renderer: !!window.__TX.state().renderer, kpis: named('[data-tx-kpi]'), links: named('[data-tx-page]'), modes: named('[data-tx-mode]') }; });
    await G.p.click('#page [data-tx-kpi="fulfil"]'); await sleep(700); const fbd = await G.p.evaluate(() => !!document.querySelector('#modalRoot .drbody')); await G.p.keyboard.press('Escape'); await sleep(300);
    await G.p.click('[data-tx-mode="reasons"]'); await sleep(900); const fbm = await G.p.evaluate(() => ({ mode: window.__TX.state().mode, msg: !document.querySelector('#page .tx-fallback').hidden }));
    check('without WebGL: “3D is unavailable on this device…”, no canvas, no renderer; the KPI cards, page links and mode buttons stay as labelled buttons and still work', /3D is unavailable on this device/.test(fb.msg) && fb.canvas === true && fb.cls && !fb.renderer && fb.kpis >= 4 && fb.links >= 2 && fb.modes === 3 && fbd && fbm.mode === 'reasons' && fbm.msg, JSON.stringify({ fb, fbd, fbm }));
    check('no console errors without WebGL', G.p.errors.length === 0, G.p.errors.slice(0, 3).join(' | '));
    await G.ctx.close();
  }

  console.log('\n2zk. v3.0.0 — the Trend Explorer: one model for the strip, chart, table, comparison, records and export; Saturday–Friday weeks; every cell recomputed');
  {
    const E = await open(browser, url); await E.p.evaluate(() => localStorage.removeItem('of_trx'));
    await loadFiles(E.p, [XL]); await loadFiles(E.p, [IMS]); await sleep(1000);
    const zkX = { blobs: async () => E.p.evaluate(() => { window.__zkBlobs = []; if (!window.__zkHooked) { const o = URL.createObjectURL; URL.createObjectURL = function (b) { if (b && b.type && /spreadsheet/.test(b.type)) window.__zkBlobs.push(b); return o.call(URL, b); }; window.__zkHooked = true; } }),
      last: async () => { const b64 = await E.p.evaluate(() => new Promise((res) => { const b = window.__zkBlobs[window.__zkBlobs.length - 1]; if (!b) return res(''); const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(b); })); return b64 ? XLSX.read(Buffer.from(b64, 'base64'), { type: 'buffer' }) : null; } };
    const zkOrder = await E.p.evaluate(() => { const L = [...document.querySelectorAll('#tabs [data-page]')].map((b) => b.getAttribute('data-page')); return { i: L.indexOf('trendx'), t: L.indexOf('trend'), txt: (document.querySelector('#tabs [data-page="trendx"]') || {}).textContent }; });
    check('a "Trend Explorer" page sits right after Trend in the Performance group', zkOrder.i === zkOrder.t + 1 && /Trend Explorer/.test(zkOrder.txt || ''), JSON.stringify(zkOrder));
    await tabGo(E.p, 'trendx'); await sleep(1500);
    const zk0 = await E.p.evaluate(() => { const T = window.__T, M = window.__TRX.model(), sl = T.slice(), m = T.agg(sl.rows), val = (i) => (document.querySelectorAll('.tre-strip .kpi .val')[i] || {}).textContent || '';
      return { head: document.querySelector('.pagehead h2').textContent, st: M.st, fulfil: m.fulfil, attain: m.attain, a: m.a, sh: m.V.SHORT, ov: m.V.OVER, v: [0, 1, 2, 3].map(val), bk: document.getElementById('treBk').textContent,
        B: M.C.buckets.map((b) => [b.key, b.label, b.partial, b.inDays, b.days]), rep: [...document.querySelectorAll('.tre-replist li')].map((l) => l.textContent) }; });
    const zkShort = (n) => { const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K' : String(Math.round(n)); };
    check('it opens on weeks by product; the headline and the strip are the dashboard’s own measures on the selection (fulfillment, attainment, dispatched KG, shortfall / oversupply)',
      zk0.st.grain === 'week' && zk0.st.g1 === 'p' && zk0.head.indexOf('Fulfillment ' + (zk0.fulfil * 100).toFixed(1) + '%') === 0 && zk0.v[0] === (zk0.fulfil * 100).toFixed(1) + '%' && zk0.v[1] === (zk0.attain * 100).toFixed(1) + '%' && zk0.v[2].indexOf(zkShort(zk0.a)) === 0 && zk0.v[3].indexOf(zkShort(zk0.sh)) === 0 && zk0.v[3].indexOf(zkShort(zk0.ov)) > 0, JSON.stringify([zk0.head, zk0.v]));
    check('weeks run Saturday to Friday and the cut ones are labelled partial: 29 Aug (4 of 7 days) and 26 Sep (5 of 7 days) for 1–30 September', JSON.stringify(zk0.B.map((b) => b[0])) === JSON.stringify(['2026-08-29', '2026-09-05', '2026-09-12', '2026-09-19', '2026-09-26']) &&
      zk0.B[0][1] === 'Sat 29 Aug – Fri 4 Sep 2026' && zk0.B[0][2] && zk0.B[0][3] === 4 && zk0.B[4][2] && zk0.B[4][3] === 5 && !zk0.B[1][2] && /partial: Sat 29 Aug \(4 of 7 days\), Sat 26 Sep \(5 of 7 days\)/.test(zk0.bk), zk0.bk);
    check('each source’s reporting date is in the strip (Dispatch, Daily FC, CDP, Monthly FC)', ['Dispatch', 'Daily FC', 'CDP', 'Monthly FC'].every((k) => zk0.rep.some((r) => r.indexOf(k) === 0 && !/not reported/.test(r))), zk0.rep.join(' | '));
    // every product × week cell is the dashboard's own agg on filterRows for that product and those dates
    const zkCells = await E.p.evaluate(() => { const T = window.__T, M = window.__TRX.model(), K = ['a', 'f', 'cdp', 'fulfil', 'attain', 'fcacc', 'short', 'over'], bad = []; let n = 0;
      M.C.groups.forEach((g) => M.C.buckets.forEach((b) => { const c = M.C.cells[g.key + '|' + b.key], L = T.filterRows({ from: b.from, to: b.to, p: [g.vals[0]] }), m = T.agg(L); n++; if (!c) { if (L.length) bad.push(g.key + b.key); return; }
        K.forEach((k) => { const x = k === 'short' ? m.V.SHORT : k === 'over' ? m.V.OVER : m[k]; if (!((x == null && c[k] == null) || Math.abs(x - c[k]) < 1e-9)) bad.push(g.key + ' ' + b.key + ' ' + k); }); })); return { n, bad: bad.slice(0, 4), nb: bad.length }; });
    check('every product × week cell equals the dashboard’s agg on filterRows for that product and week (8 measures)', zkCells.nb === 0 && zkCells.n >= 10, zkCells.n + ' cells' + (zkCells.nb ? ' · ' + zkCells.bad.join('; ') : ''));
    // SKU × customer by day: groups, paging, search, sort, chart top 5 + Other recomputed
    await E.p.selectOption('#treG1', 'sku'); await sleep(900); await E.p.selectOption('#treG2', 'bp'); await sleep(900); await E.p.click('[data-tre-grain="day"]'); await sleep(1200);
    const zk1 = await E.p.evaluate(() => { const T = window.__T, M = window.__TRX.model(), sl = T.slice(), keys = new Set(sl.rows.map((r) => (r.sku || '(blank)') + '\u0001' + (r.bp == null || r.bp === '' ? '(blank)' : r.bp)));
      const ch = Chart.getChart(document.getElementById('treChart')), top = M.top.map((g) => g.key), oth = M.other, bad = [];
      M.C.buckets.forEach((b, i) => { const L = sl.rows.filter((r) => r.d >= b.from && r.d <= b.to && top.indexOf((r.sku || '(blank)') + '\u0001' + (r.bp == null || r.bp === '' ? '(blank)' : r.bp)) < 0), m = L.length ? T.agg(L) : null, want = m && m.fulfil != null ? Math.round(m.fulfil * 1000) / 10 : null, got = ch.data.datasets[5].data[i];
        if (!((want == null && got == null) || want === got)) bad.push(b.key + ':' + want + '/' + got); });
      return { ng: M.C.groups.length, want: keys.size, rows: document.querySelectorAll('.tre-tbl tbody tr').length, cnt: document.querySelector('.tre-cnt').textContent, ds: ch.data.datasets.map((d) => d.label.replace(/ ·.*$/, '')), other: oth ? M.rest : 0, bad, cols: document.querySelectorAll('.tre-tbl thead th').length }; });
    check('SKU × customer by day: one group per SKU and customer pair, 25 a page, top 5 + “Other” + all selected on the chart, and “Other” is recomputed from its own rows on every day', zk1.ng === zk1.want && zk1.rows === 26 && /^Groups 1–25 of /.test(zk1.cnt) && zk1.ds.length === 7 && /^Other \(\d+ groups\)$/.test(zk1.ds[5]) && zk1.ds[6] === 'All selected' && zk1.bad.length === 0, JSON.stringify([zk1.ng, zk1.want, zk1.cnt, zk1.ds.slice(5), zk1.bad.slice(0, 3)]));
    await E.p.click('[data-tre-pg="1"]'); await sleep(500); const zkPg = await E.p.evaluate(() => document.querySelector('.tre-cnt').textContent);
    await E.p.fill('#treQ', 'TKWJ'); await sleep(700); const zkQ = await E.p.evaluate(() => ({ cnt: document.querySelector('.tre-cnt').textContent, all: [...document.querySelectorAll('.tre-tbl tbody tr:not(.tot)')].every((r) => /TKWJ/.test(r.textContent)), n: window.__TRX.list().length }));
    await E.p.fill('#treQ', ''); await sleep(600); await E.p.click('[data-tre-sk="short"]'); await sleep(600);
    const zkS = await E.p.evaluate(() => { const L = window.__TRX.list(), M = window.__TRX.model(), mx = Math.max.apply(null, M.C.groups.map((g) => g.tot.short)); return { first: L[0].tot.short, mx, cell: (document.querySelector('.tre-tbl tbody tr:not(.tot) td:nth-child(7)') || {}).textContent }; });
    check('paging, search and sorting: Next shows groups 26–50; a search keeps only the matching groups; a click on Shortfall sorts the largest first', /^Groups 26–50 of /.test(zkPg) && zkQ.all && zkQ.n > 0 && zkQ.n < zk1.ng && /search: “TKWJ”/.test(zkQ.cnt) && Math.abs(zkS.first - zkS.mx) < 1e-9, JSON.stringify([zkPg, zkQ.cnt, zkS]));
    await E.p.selectOption('#treMet', 'fcacc'); await sleep(900);
    const zkNa = await E.p.evaluate(() => ({ box: (document.querySelector('.tre-app .empty') || {}).textContent || '', na: [...document.querySelectorAll('.tre-tbl tbody tr.tot td')].some((t) => t.textContent === 'n/a') }));
    check('FC accuracy by customer is “not available” with the reason (CDP and Monthly FC rows carry no customer), in the chart and the table', /not available by customer/.test(zkNa.box) && zkNa.na, zkNa.box);
    // records: a chart point and a table row open the drill-down on that group and those dates
    await E.p.selectOption('#treG2', ''); await sleep(700); await E.p.selectOption('#treG1', 'p'); await sleep(700); await E.p.click('[data-tre-grain="week"]'); await sleep(700); await E.p.selectOption('#treMet', 'fulfil'); await sleep(900);
    const zkR = await E.p.evaluate(async () => { const T = window.__T, M = window.__TRX.model(), g = M.top[0], b = M.C.buckets[1]; window.__TRX.point(g.key, b.key); await new Promise((r) => setTimeout(r, 900));
      const o = { modal: !!document.querySelector('#modalRoot .drbody'), text: (document.querySelector('#modalRoot .drbody') || {}).textContent || '', n: window.__TRX.drRows(), want: T.filterRows({ from: b.from, to: b.to, p: [g.vals[0]] }).length, range: window.__TRX.drRange() };
      document.querySelector('#modalRoot [data-close]') && document.querySelector('#modalRoot [data-close]').click(); await new Promise((r) => setTimeout(r, 400));
      document.querySelector('.tre-rec').click(); await new Promise((r) => setTimeout(r, 900)); o.row = window.__TRX.drRows(); o.rowWant = T.filterRows({ from: M.sl.from, to: M.sl.to, p: [M.C.groups.filter((x) => x.key === document.querySelector('.tre-rec').getAttribute('data-tre-rec'))[0].vals[0]] }).length;
      document.querySelector('#modalRoot [data-close]') && document.querySelector('#modalRoot [data-close]').click(); await new Promise((r) => setTimeout(r, 400)); return o; });
    check('a chart point opens the existing drill-down on its group and week (the same rows as filterRows), and a table row on its group over the whole window', zkR.modal && /Dates: /.test(zkR.text) && zkR.n === zkR.want && zkR.n > 0 && zkR.row === zkR.rowWant, JSON.stringify({ n: zkR.n, want: zkR.want, row: zkR.row, rowWant: zkR.rowWant }));
    // keyboard on the chart and its hidden data table
    await E.p.focus('#treChart'); await E.p.keyboard.press('ArrowRight'); await E.p.keyboard.press('ArrowRight'); await E.p.keyboard.press('ArrowDown'); await sleep(300);
    const zkK = await E.p.evaluate(() => ({ live: (document.getElementById('treLive') || {}).textContent || '', tab: document.getElementById('treChart').tabIndex, label: document.getElementById('treChart').getAttribute('aria-label'), sr: document.querySelectorAll('.sr table.tre-srt tbody tr').length, nb: window.__TRX.model().C.buckets.length }));
    await E.p.keyboard.press('Enter'); await sleep(900); const zkK2 = await E.p.evaluate(() => !!document.querySelector('#modalRoot .drbody')); await E.p.keyboard.press('Escape'); await sleep(400);
    check('the chart takes the focus, the arrow keys read out a point (series, period, value), Enter opens its records, and a hidden table carries every value for screen readers', zkK.tab === 0 && /Arrow keys/.test(zkK.label) && /, Sat 5 Sep – Fri 11 Sep 2026: /.test(zkK.live) && zkK2 && zkK.sr === zkK.nb, JSON.stringify(zkK));
    // the comparison: August made from September (×0.9 plan, ×0.85 dispatch) so both windows have rows
    await E.p.evaluate(() => { const S = window.__T.S, add = []; S.rows.forEach((r) => { if (r.d >= '2026-09-01' && r.d <= '2026-09-30') add.push(Object.assign({}, r, { d: '2026-08-' + r.d.slice(8), m: r.m * 0.9, cdp: r.cdp * 0.9, f: r.f * 0.9, a: r.a * 0.85 })); }); S.rows = S.rows.concat(add); window.__T2.rebuildIndex(); window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-30' }); });
    await sleep(1200); await E.p.click('[data-tre-cmp="prev"]'); await sleep(1200);
    const zkC = await E.p.evaluate(() => { const T = window.__T, C = window.__TRX.cmp(), M = window.__TRX.model(), P = T.agg(T.filterRows({ from: '2026-08-02', to: '2026-08-31' })), rows = [...document.querySelectorAll('.tre-cmp tbody tr')].map((r) => [...r.cells].map((c) => c.textContent));
      const g = M.C.groups[0], gp = T.agg(T.filterRows({ from: '2026-08-02', to: '2026-08-31', p: [g.vals[0]] })); return { prev: C.prev, label: C.label, flags: C.flags, pf: P.fulfil, cf: C.total.fulfil, pa: P.a, ca: C.total.a, rows, gf: C.groupTot[g.key].fulfil, gpf: gp.fulfil, head: [...document.querySelectorAll('.tre-tbl thead th')].map((t) => t.textContent),
        rsn: [...document.querySelectorAll('.tre-rsn tbody tr td:last-child')].map((t) => t.textContent) }; });
    check('Previous period: 1–30 Sep against 2–31 Aug, under the same filters; the previous fulfillment and dispatch are agg on filterRows for those dates, for the selection and for each product', zkC.prev.from === '2026-08-02' && zkC.prev.to === '2026-08-31' && /previous 30 days/.test(zkC.label) && Math.abs(zkC.pf - zkC.cf) < 1e-12 && Math.abs(zkC.pa - zkC.ca) < 1e-6 && Math.abs(zkC.gf - zkC.gpf) < 1e-12 && zkC.head.some((h) => /^Before: Fulfillment/.test(h)) && zkC.head.some((h) => /^Change/.test(h)), JSON.stringify([zkC.prev, zkC.label]));
    check('coverage is flagged: this window has dispatch on 24 of its 30 days (to 24 September); the previous window (2–31 August, copied from September) on 23 of its 30', zkC.flags.some((f) => /This window has dispatch rows on 24 of its 30 days \(dispatch reported to/.test(f)) && zkC.flags.some((f) => /previous window has dispatch rows on 23 of its 30 days/.test(f)), zkC.flags.join(' | '));
    check('every compared value names its source and denominator (e.g. “Dispatch and Daily FC rows · base Daily FC … KG now, … KG before”), and the reasons say whether each was set by hand or inferred', zkC.rows.length >= 7 && /Dispatch and Daily FC rows · base Daily FC [\d,]+ KG now, Daily FC [\d,]+ KG before/.test(zkC.rows[0][4]) && zkC.rsn.length > 0 && zkC.rsn.every((t) => /Set by hand|Inferred|Rule|by hand/.test(t)), JSON.stringify([zkC.rows[0], zkC.rsn.slice(0, 3)]));
    await E.p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-24' })); await sleep(900); await E.p.click('[data-tre-cmp="md"]'); await sleep(1100);
    const zkMd = await E.p.evaluate(() => { const T = window.__T, C = window.__TRX.cmp(), P = T.agg(T.filterRows({ from: '2026-08-01', to: '2026-08-24' })); return { prev: C.prev, label: C.label, ok: Math.abs(P.fulfil - C.total.fulfil) < 1e-12 }; });
    check('Same days last month: 1–24 September against 1–24 August', zkMd.prev.from === '2026-08-01' && zkMd.prev.to === '2026-08-24' && /days 1–24 of August 2026/.test(zkMd.label) && zkMd.ok, JSON.stringify(zkMd));
    // export: three views; the sheet's totals and rows are the ones on screen
    await zkX.blobs();
    const zkScreen = () => E.p.evaluate(() => ({ head: [...document.querySelectorAll('.tre-tbl thead th')].map((t) => t.textContent.replace(/[▲▼ⁿ]/g, '').trim()), tot: [...document.querySelectorAll('.tre-tbl tbody tr.tot td')].map((t) => t.textContent.trim()), n: window.__TRX.list().length, nl: window.__TRX.model().dims.length || 1 }));
    /* the sheet and the screen side by side, column by column (the Change columns are text pills on screen and numbers in the sheet, so they are left out) */
    const zkExp = async (tag, kg) => { const sc = await zkScreen(); await E.p.click('[data-tre-x]'); await sleep(900); const wb = await zkX.last();
      const A2 = wb ? XLSX.utils.sheet_to_json(wb.Sheets['Trend Explorer'], { header: 1, raw: true, defval: '' }) : [], H = A2[0] || [], T = A2[1] || [], bad = [];
      const ex = H.map((h, i) => [String(h), T[i]]).filter((x) => !/^Change/.test(x[0])), on = sc.head.map((h, i) => [h, sc.tot[i]]).filter((x) => !/^Change/.test(x[0]));
      if (ex.length !== on.length) bad.push('columns ' + ex.length + ' vs ' + on.length);
      ex.forEach((x, i) => { if (i < sc.nl) return; const h = x[0], v = x[1], isKg = /KG/.test(h) || (kg && !/^(Fulfillment|Attainment)$/.test(h));
        const got = v === '' || v == null ? '—' : v === 'n/a' ? 'n/a' : isKg ? Math.round(v).toLocaleString('en-US') : (v * 100).toFixed(1) + '%', want = on[i] ? on[i][1] : undefined; if (got !== want) bad.push(h + ': ' + want + ' vs ' + got); });
      return { tag, rows: A2.length, n: sc.n, bad: bad.slice(0, 4), nbad: bad.length, cols: ex.length, sheets: wb ? wb.SheetNames : [] }; };
    await E.p.click('[data-tre-cmp="prev"]'); await sleep(900);
    const e1 = await zkExp('fulfillment by product × week, compared', false);
    await E.p.evaluate(() => window.__T2.applyFilters({ p: ['Orvex'], from: '2026-09-01', to: '2026-09-30' })); await sleep(900); await E.p.selectOption('#treMet', 'a'); await sleep(700); await E.p.selectOption('#treG1', 'c'); await sleep(700); await E.p.selectOption('#treG2', 'ch'); await sleep(700); await E.p.click('[data-tre-grain="month"]'); await sleep(900);
    const e2 = await zkExp('dispatch by category × channel × month, Orvex only', true);
    await E.p.evaluate(() => window.__T2.applyFilters({ p: [], from: '2026-09-01', to: '2026-09-30' })); await sleep(900); await E.p.selectOption('#treMet', 'short'); await sleep(700); await E.p.selectOption('#treG1', 'sku'); await sleep(700); await E.p.selectOption('#treG2', 'bp'); await sleep(700); await E.p.click('[data-tre-grain="day"]'); await sleep(900); await E.p.fill('#treQ', 'TKW'); await sleep(700);
    const e3 = await zkExp('shortfall by SKU × customer × day, searched', true);
    check('export 1 of 3 (fulfillment by product × week, compared): every group, and the total row equals the screen (measures, before, every week)', e1.rows === e1.n + 2 && e1.nbad === 0 && e1.cols > 8 && e1.sheets.indexOf('Chart series') >= 0 && e1.sheets.indexOf('Compare') >= 0 && e1.sheets.indexOf('About') >= 0, JSON.stringify(e1));
    check('export 2 of 3 (dispatch by category × channel × month, Orvex only): every group, and the total row equals the screen', e2.rows === e2.n + 2 && e2.nbad === 0, JSON.stringify(e2));
    check('export 3 of 3 (shortfall by SKU × customer × day, searched): the searched groups on every page, and the total row equals the screen (every day)', e3.rows === e3.n + 2 && e3.n > 25 && e3.nbad === 0 && e3.cols > 30, JSON.stringify(e3));
    await E.p.click('#btnExcel'); await sleep(600); const hasPage = await E.p.$('#modalRoot input[name="xlWhat"][value="page"]'); if (hasPage) { await E.p.check('#modalRoot input[name="xlWhat"][value="page"]'); await sleep(200); await E.p.click('#modalRoot .modal .btn.pri'); await sleep(1200); }
    const wbP = await zkX.last(), sp = wbP && wbP.Sheets['Trend Explorer'] ? XLSX.utils.sheet_to_json(wbP.Sheets['Trend Explorer'], { header: 1 }).length : 0;
    check('the header’s Excel “This page” writes the same Trend Explorer sheet (every group, not the 25 on screen)', sp === e3.rows, sp + ' vs ' + e3.rows);
    const zkV = await E.p.evaluate(() => { const T = window.__T, T2 = window.__T2, S = T.S, keep = { p: S.protected, u: S.user, r: S.role, e: S.settings.viewerExport }; S.protected = true; S.user = S.user || { u: 'viewer-test' }; S.role = 'viewer'; S.settings.viewerExport = false;
      let out; try { T2.renderPage(true); out = { btn: !!document.querySelector('[data-tre-x]'), call: window.__TRX.excel(), can: T2.can('export') }; } finally { S.protected = keep.p; S.user = keep.u; S.role = keep.r; if (keep.e === undefined) delete S.settings.viewerExport; else S.settings.viewerExport = keep.e; T2.renderPage(true); }
      out.back = !!document.querySelector('[data-tre-x]'); return out; }); await sleep(800);
    check('a Viewer whose export is switched off gets no Excel button on the explorer, and its export refuses', zkV.can === false && zkV.btn === false && zkV.call === false && zkV.back === true, JSON.stringify(zkV));
    // the view is kept in this browser; a page opened with it starts on it
    const zkKeep = await E.p.evaluate(() => JSON.parse(localStorage.getItem('of_trx') || 'null'));
    check('the explorer’s view (period, groupings, measure, top N, comparison) is kept in this browser', zkKeep && zkKeep.grain === 'day' && zkKeep.g1 === 'sku' && zkKeep.g2 === 'bp' && zkKeep.met === 'short' && zkKeep.cmp === 'prev', JSON.stringify(zkKeep));
    // links into the explorer from Trend, Customers, Executive 3D and the Decision Room, on the same filters
    await E.p.evaluate(() => window.__T2.applyFilters({ ch: [], from: '2026-09-01', to: '2026-09-30' })); await tabGo(E.p, 'customers'); await sleep(1200);
    const zkL1 = await E.p.evaluate(() => !!document.querySelector('#page .tre-open [data-trx-open]')); await E.p.click('#page .tre-open [data-trx-open]'); await sleep(1300);
    const zkL2 = await E.p.evaluate(() => ({ page: window.__T.S.page, g1: window.__TRX.model().st.g1, from: window.__T.S.f.from }));
    await tabGo(E.p, 'trend'); await sleep(1500); const zkL3 = await E.p.evaluate(() => { const b = document.querySelector('#page .tre-open [data-trx-open]'), src = document.querySelector('#page .srcline'); return !!b && !!src && !!(b.compareDocumentPosition(src) & Node.DOCUMENT_POSITION_FOLLOWING); });
    await tabGo(E.p, 'exec3d'); await sleep(1800); const zkL4 = await E.p.evaluate(() => { const b = document.querySelector('#page .tre-open [data-trx-open]'), f = document.querySelector('#page .tx-foot'); return !!b && !!f && b.closest('.tre-open').nextElementSibling === f; });
    await tabGo(E.p, 'decision'); await sleep(1800); const zkL5 = await E.p.evaluate(() => { const b = document.querySelector('#page .tre-open [data-trx-open]'), f = document.querySelector('#page .nqd-footer'); return !!b && !!f && b.closest('.tre-open').nextElementSibling === f; });
    await E.p.click('#page .tre-open [data-trx-open]'); await sleep(1300); const zkL6 = await E.p.evaluate(() => ({ page: window.__T.S.page, g1: window.__TRX.model().st.g1, grain: window.__TRX.model().st.grain }));
    check('Customers, Trend, Executive 3D and the Decision Room end with a button into the explorer (above the source line / footer), which opens it on the same dates, grouped the way that page reads', zkL1 && zkL2.page === 'trendx' && zkL2.g1 === 'bp' && zkL2.from === '2026-09-01' && zkL3 && zkL4 && zkL5 && zkL6.page === 'trendx' && zkL6.g1 === 'p' && zkL6.grain === 'week', JSON.stringify([zkL1, zkL2, zkL3, zkL4, zkL5, zkL6]));
    // other sources: Meridian direct sales and sales / budget achievement, each through its own measure
    await E.p.evaluate(() => document.querySelector('#tabs [data-page="data"]').click()); await sleep(900);
    await E.p.setInputFiles('#mtFile', [MTX]); await E.p.waitForSelector('#modalRoot .modal [data-mtk]', { timeout: 30000 }); await E.p.click('#modalRoot .modal .mfoot button:has-text("Preview")'); await sleep(800); await E.p.click('#modalRoot .modal .mfoot .btn.pri'); await sleep(1500);
    await E.p.evaluate(() => { const S = window.__T.S, g = {}; S.rows.forEach((r) => { if (r.k !== 'a' || r.d < '2026-09-01' || r.d > '2026-09-20') return; const k = [r.d, r.sku, r.p, r.bp].join('|'); g[k] = (g[k] || 0) + r.a; });
      S.sales = Object.keys(g).map((k) => { const [d, sku, pr, bp] = k.split('|'), q = Math.round(g[k] * 0.93); return { k: 'sa', d, sku, p: pr, c: '', s: '', g: '', desc: '', dp: '', rg: '', ach: +d.slice(8) % 2 ? 'Retail' : 'HoReCa', cu: bp, cun: '', q, qh: q, val: q * 25, ds: 'dsS', srcg: '' }; }).filter((x) => x.q > 0);
      S.budget = [{ k: 'bu', mo: '2026-09', d: '2026-09-01', p: '', c: '', s: '', dp: '', ach: 'Retail', rg: '', bq: 300000, bv: 0, ds: 'dsB' }]; window.__T2.rebuildIndex(); window.__TRX.set({ q: '' }); });
    await tabGo(E.p, 'trendx'); await sleep(1300);
    const zkSrc = await E.p.evaluate(async () => { const T = window.__T, S = T.S, out = {}, go = async (o) => { window.__TRX.set(o); window.__T2.renderPage(); await new Promise((r) => setTimeout(r, 900)); return window.__TRX.model(); };
      out.mets = [...document.querySelectorAll('#treMet option')].map((o) => o.value);
      let M = await go({ met: 'mkg', g1: 'p', g2: '', grain: 'month' }); const want = {}; window.__T2.mtRows().filter((r) => r.ok && r.d >= '2026-09-01' && r.d <= '2026-09-30').forEach((r) => { want[r.p] = (want[r.p] || 0) + r.kg; });
      out.mt = M.C.groups.map((g) => [g.key, g.tot.mkg, want[g.key]]); out.mtOk = M.C.groups.length === Object.keys(want).length && M.C.groups.every((g) => Math.abs(g.tot.mkg - want[g.key]) < 1e-6);
      M = await go({ met: 'mkg', g1: 'sku' }); out.mtSku = M.av.ok === false && /carry no SKU/.test(M.av.why);
      M = await go({ met: 'sq', g1: '', grain: 'week' }); out.sq = M.C.total.sq; out.sqWant = S.sales.reduce((a, r) => a + r.qh, 0);
      M = await go({ met: 'bach', g1: 'ch', grain: 'month' }); const ret = M.C.groups.filter((g) => g.key === 'Retail')[0], rs = S.sales.filter((r) => r.ach === 'Retail').reduce((a, r) => a + r.qh, 0), last = S.sales.map((r) => r.d).sort().pop();
      out.bach = ret && ret.tot.bach; out.bachWant = rs / (300000 * (+last.slice(8)) / 30); out.hore = (M.C.groups.filter((g) => g.key === 'HoReCa')[0] || {}).tot;
      M = await go({ met: 'bach', g1: 'bp' }); out.bachBp = M.av.ok === false && /not shown by customer/.test(M.av.why);
      await go({ met: 'fulfil', g1: 'p', g2: '', grain: 'week' }); return out; });
    check('with the files loaded, the measure list offers actual sales, budget achievement and Meridian direct sales', ['sq', 'bach', 'mkg'].every((k) => zkSrc.mets.indexOf(k) >= 0), zkSrc.mets.join(' '));
    check('Meridian direct sales by species and month are the eligible Meridian rows of September (credits netted); by SKU it says why not', zkSrc.mtOk && zkSrc.mtSku, JSON.stringify(zkSrc.mt));
    check('actual sales sum the sales rows; budget achievement for Retail is its sales ÷ the budget prorated to the last day with sales, as on the Sales page; HoReCa has no budget, so no achievement; by customer it says why not', Math.abs(zkSrc.sq - zkSrc.sqWant) < 1e-6 && Math.abs(zkSrc.bach - zkSrc.bachWant) < 1e-9 && zkSrc.hore && zkSrc.hore.bach == null && zkSrc.bachBp, JSON.stringify([zkSrc.sq, zkSrc.sqWant, zkSrc.bach, zkSrc.bachWant, zkSrc.hore]));
    // dark theme: the series take the dark steps of the same palette
    await E.p.selectOption('#optTheme', 'dark'); await sleep(900); await tabGo(E.p, 'trendx'); await sleep(1200);
    const zkDk = await E.p.evaluate(() => Chart.getChart(document.getElementById('treChart')).data.datasets[0].borderColor);
    await E.p.selectOption('#optTheme', 'light'); await sleep(900); await tabGo(E.p, 'trendx'); await sleep(1200);
    const zkLt = await E.p.evaluate(() => Chart.getChart(document.getElementById('treChart')).data.datasets[0].borderColor);
    check('series colours: the first series is #2a78d6 in Light and its dark step #3987e5 in Dark', zkLt.trim().toLowerCase() === '#2a78d6' && zkDk.trim().toLowerCase() === '#3987e5', zkLt + ' / ' + zkDk);
    check('no console errors and no request outside the file on the Trend Explorer', E.p.errors.length === 0 && E.p.requests.length === 0, E.p.errors.slice(0, 3).join(' | '));
    await E.ctx.close();
    // a page opened with a kept view starts on it; a phone (375 px) does not scroll sideways
    const F = await open(browser, url); await F.p.addInitScript(() => { try { localStorage.setItem('of_trx', JSON.stringify({ grain: 'month', g1: 'ch', g2: '', met: 'a', n: 3, cmp: '' })); } catch (e) {} });
    await F.p.reload(); await F.p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 }); await loadFiles(F.p, [XL]); await sleep(800);
    await F.p.setViewportSize({ width: 375, height: 812 }); await sleep(900); await tabGo(F.p, 'trendx'); await sleep(1600);
    const zkF = await F.p.evaluate(() => { const M = window.__TRX.model(), sw = document.documentElement.scrollWidth, rp = document.getElementById('report'); return { st: M.st, sw, w: innerWidth, rep: rp ? rp.scrollWidth <= rp.clientWidth + 1 : true, g1w: document.getElementById('treG1').getBoundingClientRect().width }; });
    check('a page opened with a kept view starts on it (month, by channel, dispatch, top 3, no comparison)', zkF.st.grain === 'month' && zkF.st.g1 === 'ch' && zkF.st.met === 'a' && zkF.st.n === 3 && zkF.st.cmp === '', JSON.stringify(zkF.st));
    check('at 375 px the explorer does not scroll sideways (the table scrolls in its own box) and the controls stack', zkF.sw <= zkF.w + 1 && zkF.rep && zkF.g1w > 250, JSON.stringify(zkF));
    check('no console errors on the phone', F.p.errors.length === 0, F.p.errors.slice(0, 3).join(' | '));
    await F.ctx.close();
  }

  console.log('\n3. Analyze page');
  await A.p.click('#tabs [data-page="analyze"]'); await sleep(300);
  await A.p.click('[data-dtl="0"] >> nth=0'); await sleep(300);
  await A.p.click('[data-dtl="1"] >> nth=0'); await sleep(300);
  check('decomposition tree drills with auto splits', (await A.p.$$('.dtcol')).length >= 4 && /Path:/.test(await A.p.textContent('#page')));
  await A.p.click('#dtApply'); await sleep(300);
  check('apply path as filters', await A.p.evaluate(() => document.querySelectorAll('#chips .chip').length >= 2));
  await A.p.click('#chips [data-x="all"]');
  await A.p.click('#tabs [data-page="analyze"]'); await A.p.click('[data-anseg="tab"][data-v="compare"]'); await sleep(300);
  for (const pr of ['wk', '7d', 'mtd']) {
    await A.p.click(`[data-anseg="cmp"][data-v="${pr}"]`); await sleep(250);
    const b = await A.p.evaluate(() => window.__anBridge);
    if (pr === 'mtd' && b.dAtt == null) check('bridge mtd: no previous month loaded → “needs Daily FC in both periods”', /Needs Daily FC in both periods/.test(await A.p.textContent('#page')));
    else check('bridge ' + pr + ' adds up exactly', b.dAtt != null && Math.abs(b.dAtt - b.sum) < 1e-9, (b.dAtt * 100).toFixed(3) + ' pp');
  }
  await A.p.click('[data-anseg="cmp"][data-v="wk"]'); await sleep(250);
  await A.p.selectOption('#cDim', qKey); await sleep(250);
  let b2 = await A.p.evaluate(() => window.__anBridge);
  check('bridge by an item attribute adds up', Math.abs(b2.dAtt - b2.sum) < 1e-9);
  await A.p.click('[data-anseg="tab"][data-v="whatif"]'); await sleep(300);
  check('targets computed', /attainment for the month/.test(await A.p.textContent('#page')));
  const wiOn = /% of Monthly FC/.test(await A.p.textContent('#page')); await A.p.uncheck('#optMfc'); await sleep(400);
  const wiOffT = await A.p.textContent('#page'); await A.p.check('#optMfc'); await sleep(400); if (await A.p.$('[data-anseg="tab"][data-v="whatif"]')) { await A.p.click('[data-anseg="tab"][data-v="whatif"]'); await sleep(300); }
  check('Use Monthly FC off (v2.4.1): the What-if leaves out its Monthly FC target (it read “— KG: already reached”); with it on, the line is there', wiOn && /attainment for the month/.test(wiOffT) && !/% of Monthly FC/.test(wiOffT) && !/\(— KG\)/.test(wiOffT), JSON.stringify({ wiOn, off: (wiOffT.match(/[^.]*Monthly FC[^.]*/) || [''])[0].slice(0, 120) }));
  await A.p.evaluate(() => { const r = document.getElementById('wP'); r.value = '100'; r.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(300);
  const wi = await A.p.evaluate(() => window.__anWhatIf);
  check('what-if 100% removes the shortfall', Math.abs(wi.sc.short) < 1e-6 && wi.sc.fulfil >= wi.base.fulfil, (wi.base.fulfil * 100).toFixed(1) + '% → ' + (wi.sc.fulfil * 100).toFixed(1) + '%');
  const w0 = await A.p.evaluate(() => { const T = window.__T, P = window.__T2.wiPrep(T.slice().rows, 'ch'), e = window.__T2.wiEval(P, null, 0, false), m = T.agg(T.slice().rows); return [e.fulfil, m.fulfil, e.attain, m.attain]; });
  check('what-if at 0% equals the page measures', Math.abs(w0[0] - w0[1]) < 1e-12 && Math.abs(w0[2] - w0[3]) < 1e-12);
  await A.p.click('[data-anseg="tab"][data-v="ask"]'); await sleep(200);
  const qs = [['top 5 sizes by shortage', (x) => x.rows === 5], ['compare Retail vs Bidhalls', (x) => x.rows === 2], ['why did fulfillment drop this week', (x) => /Comparing/.test(x.sum)], ['attainment trend by week', (x) => x.rows >= 2], ['fulfillment by quality', (x) => x.rows >= 3]];
  for (const [q, ok] of qs) {
    await A.p.click('#chips [data-x="all"]').catch(() => {});
    if (!(await A.p.$('#askQ'))) { await A.p.click('#tabs [data-page="analyze"]'); await A.p.click('[data-anseg="tab"][data-v="ask"]'); }
    await A.p.fill('#askQ', q); await A.p.press('#askQ', 'Enter'); await sleep(400);
    const x = await A.p.evaluate(() => { const a = window.__T.S.an.ask[0]; return { rows: a.rows.length, sum: a.summary }; });
    check('ask: "' + q + '"', ok(x), x.rows + ' rows');
  }
  await A.p.click('#chips [data-x="all"]').catch(() => {});

  console.log('\n4. Sharing with data forces sign-in');
  // v2.11 review: a journal entry saved while this browser is open (no sign-in)…
  await A.p.evaluate(() => window.__T2.applyFilters({ from: '2026-09-01', to: '2026-09-07' })); await sleep(600);
  const preJ = await A.p.evaluate(async () => { const E = window.__T2.nqd().E, J = window.__T2.nqd().J, M = E.model(), s = J.session(), h = await E.selectionKey(M); return (await J.add(s, { action: 'BEFORE-SIGN-IN-ACTION', owner: 'Early owner', due: '', status: 'open' }, E.snapshot(M, h, M.causes[0]))).length; });
  const preRec = await idbRaw(A.p, 'nq-decision-v1:open'); await A.p.evaluate(() => window.__T2.applyFilters({ from: '', to: '' })); await sleep(600);
  await A.p.click('#btnApp'); await A.p.check('input[name="dlMode"][value="data"]'); await sleep(200);
  check('download dialog asks to set up sign-in first', !!(await A.p.$('#dlAu')));
  await A.p.fill('#dlAu', 'ayoub'); await A.p.fill('#dlAp', 'Admin#2026x'); await A.p.fill('#dlAp2', 'Admin#2026x');
  await A.p.fill('.rcp [data-r="u"]', 'viewer1'); await A.p.fill('.rcp [data-r="p"]', 'Viewer#2026');
  await A.p.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  [dl] = await Promise.all([A.p.waitForEvent('download', { timeout: 60000 }), A.p.click('#modalRoot .btn.pri')]);
  const shared = path.join(TMP, 'shared.html'); await dl.saveAs(shared);
  const html = fs.readFileSync(shared, 'utf8'), pl = JSON.parse(html.match(/<script type="application\/json" id="embedded-data"[^>]*>([\s\S]*?)<\/script>/)[1]);
  check('shared copy is encrypted and carries the accounts', pl.data.enc === 1 && pl.users.length === 2 && pl.users[1].scope && pl.users[1].scope.p.join() === 'Orvex' && !/Grade-A|compiled-data/.test(html.slice(html.indexOf('id="embedded-data"'), html.indexOf('id="embedded-data"') + 200000)), pl.users.map((u) => u.u + ':' + u.role + (u.scope ? '(limited)' : '')).join(', '));
  check('this browser is now protected, signed in as admin', await A.p.evaluate(() => window.__T.S.protected && window.__T.S.role === 'admin'));
  // …moves into the Admin's sealed journal once the browser is protected, and the plain record is deleted
  await A.p.click('#tabs [data-page="overview"]'); await sleep(1500);
  const adJ = await A.p.evaluate(async () => { const J = window.__T2.nqd().J, s = J.session(), r = s ? await J.read(s) : null; return { key: s && s.key, acts: r ? r.entries.map((e) => e.action) : [] }; });
  const openLeft = await idbRaw(A.p, 'nq-decision-v1:open'), adRec = adJ.key ? await idbRaw(A.p, adJ.key) : {};
  check('a journal entry saved before sign-in was set up moves into the Admin’s journal, sealed (enc 1, no text in clear), and the plain record is deleted', preJ === 1 && preRec.rec && preRec.rec.data.enc === 0 && adJ.key === 'nq-decision-v1:login:ayoub' && adJ.acts.indexOf('BEFORE-SIGN-IN-ACTION') >= 0 && openLeft.rec === null && !openLeft.err && adRec.rec && adRec.rec.data.enc === 1 && !/BEFORE-SIGN-IN-ACTION|Early owner/.test(JSON.stringify(adRec.rec)), JSON.stringify({ preJ, pre: preRec.rec && preRec.rec.data.enc, adJ, openLeft, adEnc: adRec.rec && adRec.rec.data.enc }));

  console.log('\n5. Opening the shared copy');
  const B = await open(browser, 'file://' + shared, { offline: true });
  check('shared copy opens on the sign-in screen', !!(await B.p.$('#lgU')));
  await signIn(B.p, 'viewer1', 'wrong-password');
  check('wrong password refused', /Wrong username or password/.test(await B.p.textContent('#lgMsg')));
  await B.p.evaluate(() => { localStorage.setItem('of_theme', 'abyss'); document.documentElement.setAttribute('data-theme', 'abyss'); document.getElementById('optTheme').value = 'abyss'; });
  await signIn(B.p, 'viewer1', 'Viewer#2026');
  const th = await B.p.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme'), stored: localStorage.getItem('of_theme'), hidden: document.querySelector('#optTheme option[value="abyss"]').hidden }));
  check('Admin turned Dune off: the user is switched to Light and Dune is not offered', th.theme === 'light' && th.stored === 'light' && th.hidden, JSON.stringify(th));
  const v = await B.p.evaluate(() => { const T = window.__T, S = T.S; return { ready: S.ready, role: S.role, prods: [...new Set(S.rows.map((r) => r.p))], n: S.rows.length, imp: window.__T2.can('import'), dl: window.__T2.can('downloadData'), im: !!S.im, scope: S.scope }; });
  check('limited viewer signs in', v.ready && v.role === 'viewer', JSON.stringify(v.scope));
  const vNav = await B.p.evaluate(() => { const a = document.querySelector('#tabs [data-page="admin"]'); return { st: window.__T2.navState(), access: !!a && !!a.offsetParent, shown: [...document.querySelectorAll('#tabs button[data-page]')].filter((x) => x.offsetParent).length }; });
  check('a signed-in Viewer gets the sidebar Admin chose, without the Access page (so no layout setting)', vNav.st.on && vNav.st.inDock && !vNav.access && vNav.shown >= 20, JSON.stringify(vNav));
  check('limited viewer sees only Orvex', v.prods.length === 1 && v.prods[0] === 'Orvex', v.n + ' rows');
  check('viewer cannot load or download data', !v.imp && !v.dl);
  const vCb = await B.p.evaluate(async () => { const tab = document.querySelector('#tabs [data-page="data"]'); if (tab) { tab.click(); await new Promise((r) => setTimeout(r, 700)); } return { tab: !!tab, card: !!document.getElementById('cbSec'), store: !!window.__T.S.cb }; });
  check('a limited viewer gets neither the Compiled Data builder nor its store', !vCb.card && !vCb.store, JSON.stringify(vCb));
  check('limited user gets only their own customers from the customer master', await B.p.evaluate(() => { const S = window.__T.S, bps = new Set(S.rows.map((r) => r.bp)); return !!S.cm && S.cm.items.length > 0 && S.cm.items.every((it) => it[0].some((c) => bps.has(c))); }));
  check('limited user gets no Weekly Board data (goals, answers, log)', await B.p.evaluate(() => { const b = window.__T2.bdState(); return b.log.length === 0 && !Object.keys(b.meet).length && !Object.keys(b.goals).length; }));
  await B.p.click('#tabs [data-page="brief"]'); await sleep(900);
  const bvx = await B.p.evaluate(() => ({ prods: [...document.querySelectorAll('.xb-p')].map((x) => x.innerText.replace(/\n/g, ' ')), own: document.querySelectorAll('.xb-ro,.xb-ra').length, f: (document.querySelector('.xb-kpis .kpi .val') || {}).textContent, exp: (window.__T.agg(window.__T.slice().rows).fulfil * 100).toFixed(1) + '%' }));
  check('a limited viewer reads the Executive Brief on their own scope (Orvex only; Lumora “Not in the selected data”), in the management angle: no action, no owner', bvx.f === bvx.exp && bvx.prods.some((t) => /^Lumora — Not in the selected data/.test(t)) && bvx.own === 0, JSON.stringify(bvx).slice(0, 240));
  // v2.11: a limited Viewer in the Decision Room — their own scope, no journal (limited copies get none), the evidence CSV only with the export permission
  await tabGo(B.p, 'decision'); await B.p.waitForSelector('#page .nqd-room', { timeout: 15000 }); await sleep(600);
  const vdr = await B.p.evaluate(() => ({ msg: (document.querySelector('[data-nqd-journal-status]') || {}).textContent, add: !!document.querySelector('[data-nqd-new]:not([hidden])'), exp: !!document.querySelector('[data-nqd-export]'), canExp: window.__T2.can('export'), fx: window.__T2.nqd().E.model().m.fulfil, own: window.__T.agg(window.__T.slice().rows).fulfil, prods: [...new Set(window.__T.slice().rows.map((r) => r.p))] }));
  check('a limited Viewer opens the Decision Room on their own rows (Orvex), gets no journal, and gets the evidence CSV only with the export permission', /editors and admins with full local access/.test(vdr.msg) && !vdr.add && vdr.exp === vdr.canExp && vdr.fx === vdr.own && vdr.prods.join() === 'Orvex', JSON.stringify(vdr));
  await B.p.click('#tabs [data-page="overview"]'); await sleep(300);
  check('a viewer without the email permission gets no Email Draft Builder', await B.p.evaluate(() => { window.__T.S.settings.viewerEmail = false; window.__T2.can('email'); document.getElementById('btnEmail').click(); return !window.__T2.can('email') && !document.querySelector('.ebmodal'); }));
  check('item master arrived inside the shared copy', v.im);
  check('Download app hidden for viewers', await B.p.evaluate(() => document.getElementById('btnApp').classList.contains('hidden')));
  await B.p.evaluate(() => { const d = document.createElement('div'); d.id = 'edOnly'; d.setAttribute('data-auth-min', 'editor'); document.body.appendChild(d); window.TakweenAuth.refresh(); });
  check('data-auth-min="editor" hides content from viewers', await B.p.evaluate(() => document.getElementById('edOnly').classList.contains('hidden')));
  check('TakweenAuth API reports the session', await B.p.evaluate(() => window.TakweenAuth.user === 'viewer1' && window.TakweenAuth.role === 'viewer' && !window.TakweenAuth.hasRole('editor')));
  await B.p.click('#acctBtn'); await sleep(150);
  const menu = await B.p.textContent('#acctMenu');
  check('badge menu: change password + sign out, limited note', /Change my password/.test(menu) && /Sign out/.test(menu) && /limited/i.test(menu) && !/Users & settings/.test(menu));
  await B.p.click('[data-acct="pw"]'); await B.p.fill('#cpOld', 'Viewer#2026'); await B.p.fill('#cpNew', 'Viewer#2027'); await B.p.fill('#cpNew2', 'Viewer#2027');
  await B.p.click('#modalRoot .btn.pri'); await sleep(2500);
  check('change my password', !(await B.p.$('#modalRoot .modal')));
  await B.p.click('#btnLock'); await sleep(300);
  await signIn(B.p, 'viewer1', 'Viewer#2027');
  check('new password works after sign-out', await B.p.evaluate(() => window.__T.S.ready && window.__T.S.user === 'viewer1'));
  await B.p.click('#btnLock'); await sleep(300);
  await signIn(B.p, 'ayoub', 'Admin#2026x');
  const ad = await B.p.evaluate(() => ({ prods: [...new Set(window.__T.S.rows.map((r) => r.p))].sort().join(), n: window.__T.S.rows.length }));
  // v2.11: the Admin's journal in a protected copy is sealed with the session key under their login's key; signing out ends it, signing in opens it again
  await tabGo(B.p, 'decision'); await B.p.waitForSelector('[data-nqd-new]:not([hidden])', { timeout: 15000 });
  await B.p.click('[data-nqd-new]'); await B.p.waitForSelector('#modalRoot [data-nqd-action]'); await B.p.fill('#modalRoot [data-nqd-action]', 'SEALED-ACTION-TEXT'); await B.p.fill('#modalRoot [data-nqd-owner]', 'Owner-Sealed');
  await B.p.click('#modalRoot button:has-text("Save follow-up")'); await sleep(1200);
  const sj = await B.p.evaluate(async () => { const J = window.__T2.nqd().J, s = J.session(); return s ? { key: s.key, n: (await J.read(s)).entries.length } : { key: null, why: J.unavailable() }; });
  if (sj.key) { const rr = await idbRaw(B.p, sj.key), txt = rr.rec ? JSON.stringify(rr.rec) : ''; sj.enc = rr.rec && rr.rec.data ? rr.rec.data.enc : null; sj.plain = /SEALED-ACTION-TEXT|Owner-Sealed/.test(txt); sj.err = rr.err; sj.db = rr.name; }
  await B.p.click('#btnLock'); await sleep(400);
  const sj1 = await B.p.evaluate(() => ({ room: !!document.querySelector('#page .nqd-room'), login: !!document.querySelector('#lgU') }));
  await signIn(B.p, 'ayoub', 'Admin#2026x'); await tabGo(B.p, 'decision'); await B.p.waitForSelector('#page [data-nqd-history]', { timeout: 15000 }); await B.p.selectOption('#page [data-nqd-history]', 'all'); await sleep(900);
  const sj2 = await B.p.evaluate(() => [...document.querySelectorAll('#page [data-nqd-entry]')].map((e) => e.innerText));
  check('protected copy: the Admin’s journal is sealed with the session key (enc 1, no action or owner in clear) under their login’s key, in this file’s own database; signing out removes the room; signing in again opens the entry', sj.key === 'nq-decision-v1:login:ayoub' && /^of_dashboard_v1_./.test(sj.db || '') && sj.enc === 1 && !sj.plain && sj.n === 1 && !sj1.room && sj1.login && sj2.length === 1 && /SEALED-ACTION-TEXT/.test(sj2[0]), JSON.stringify({ sj, sj1, sj2 }));
  check('harvest plan and actual harvest travel in the shared copy', await B.p.evaluate(() => window.__T.S.hvAct.length === 22 && window.__T.S.hvPlan.Lumora.weeks.length === 2));
  check('admin sees everything in the shared copy', ad.prods === 'Lumora,Orvex' && ad.n === tNew.n, ad.n + ' rows');
  await B.p.click('#tabs [data-page="admin"]'); await sleep(300);
  const adm = await B.p.textContent('#page');
  check('Admins keep the Dune theme; Access page has the Appearance setting (off)', await B.p.evaluate(() => !document.querySelector('#optTheme option[value="abyss"]').hidden && !!document.getElementById('thAbyss') && !document.getElementById('thAbyss').checked));
  check('Access page lists users with limits, SSO card and limits note', /viewer1/.test(adm) && /limited/.test(adm) && /Company sign-in/.test(adm) && /How shared copies are protected/.test(adm));
  await B.p.click('#acctBtn'); await B.p.click('[data-acct="log"]'); await sleep(200);
  check('activity log opens', /Sign in/.test(await B.p.textContent('#modalRoot')));
  await B.p.click('#modalRoot [data-close]');
  check('no console errors in the shared copy', B.p.errors.length === 0, B.p.errors.slice(0, 3).join(' | '));
  check('no network requests from the shared copy', B.p.requests.length === 0, B.p.requests.join(' '));
  await B.ctx.close();

  console.log('\n6. Tampering and lockout');
  const pl2 = JSON.parse(JSON.stringify(pl)); pl2.users = pl2.users.map((u) => u.u === 'viewer1' ? Object.assign({}, u, { scope: { p: ['Lumora', 'Orvex'] } }) : u);
  const tampered = path.join(TMP, 'tampered.html');
  fs.writeFileSync(tampered, html.replace(/(<script type="application\/json" id="embedded-data"[^>]*>)[\s\S]*?(<\/script>)/, (m, a, b) => a + JSON.stringify(pl2).replace(/</g, '\\u003c') + b));
  const C = await open(browser, 'file://' + tampered, { offline: true });
  await signIn(C.p, 'viewer1', 'Viewer#2026');
  check('editing a user’s data limits breaks that login', /Wrong username or password/.test(await C.p.textContent('#lgMsg')));
  for (let i = 0; i < 5; i++) await signIn(C.p, 'viewer1', 'nope-' + i);
  check('5 failures pause sign-in', /paused|Too many attempts/.test(await C.p.textContent('#lgMsg')));
  await C.ctx.close();

  console.log('\n6b. File lock: separate limit keys, tamper check, read-only lock, no dev tools');
  const v1 = pl.users.find((u) => u.u === 'viewer1');
  check('limited user has their own key and slice in the file', v1.sk === 1 && pl.scoped && Object.keys(pl.scoped).length === 1, Object.keys(pl.scoped || {}).join());
  const L = await open(browser, 'file://' + shared, { offline: true });
  const guard0 = await L.p.evaluate(() => { const e1 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.body.dispatchEvent(e1);
    const e2 = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }); document.dispatchEvent(e2);
    const e3 = new KeyboardEvent('keydown', { key: 'u', ctrlKey: true, bubbles: true, cancelable: true }); document.dispatchEvent(e3); return [e1.defaultPrevented, e2.defaultPrevented, e3.defaultPrevented]; });
  check('right-click, F12 and Ctrl+U blocked on the sign-in screen', guard0.every(Boolean), guard0.join());
  await signIn(L.p, 'viewer1', 'Viewer#2026');
  const lk = await L.p.evaluate(async (pd) => { const S = window.__T.S; let full = false;
    try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Uint8Array.from(atob(pd.iv), (c) => c.charCodeAt(0)) }, S.dek, Uint8Array.from(atob(pd.ct), (c) => c.charCodeAt(0))); full = true; } catch (e) {}
    return { full, sk: S.skSession, n: S.rows.length, prods: [...new Set(S.rows.map((r) => r.p))].join(), im: !!S.im }; }, pl.data);
  check('the limited key can’t decrypt the full data', !lk.full && lk.sk, JSON.stringify(lk));
  check('limited user gets no harvest plan or actual harvest of other products', await L.p.evaluate(() => !window.__T.S.hvAct.some((r) => r.p === 'Lumora') && !window.__T.S.hvPlan.Lumora));
  check('limited user gets only their slice (with item master)', lk.prods === 'Orvex' && lk.n > 0 && lk.im, lk.n + ' rows');
  await L.ctx.close();
  // someone edits the program code inside the shared file
  const codeEdited = path.join(TMP, 'code-edited.html');
  fs.writeFileSync(codeEdited, html.replace('function scopeApply(){var sc=S.scope;if(!sc)return;', 'function scopeApply(){var sc=S.scope;return;'));
  check('(test) the code edit was applied', fs.readFileSync(codeEdited, 'utf8') !== html);
  const M = await open(browser, 'file://' + codeEdited, { offline: true });
  await signIn(M.p, 'viewer1', 'Viewer#2026'); await sleep(300);
  check('edited code: other users can’t sign in', /changed outside the dashboard/.test(await M.p.textContent('#loginRoot')) && !(await M.p.evaluate(() => window.__T.S.ready && !!window.__T.S.user)));
  await signIn(M.p, 'ayoub', 'Admin#2026x'); await sleep(300);
  check('edited code: the Admin is warned', /program code has changed/.test(await M.p.textContent('#modalRoot')));
  await M.ctx.close();
  // read-only lock (on by default) and the Access page card
  const lockT = await A.p.evaluate(() => { const S = window.__T.S, c = window.__T2.can, r0 = S.role; S.role = 'editor';
    const on = [c('import'), c('remove'), c('formulas'), c('downloadData'), c('view')]; S.settings.lockEdits = false; const off = c('import'); S.settings.lockEdits = true; S.role = r0; return { on, off, admin: c('import') }; });
  check('read-only lock: editors can’t load, remove, change formulas or share data', lockT.on.slice(0, 4).every((x) => !x) && lockT.on[4], JSON.stringify(lockT));
  // under the read-only lock an Admin still edits the depot cleaner and the stand-up; an Editor sees why not
  const lockDm = await A.p.evaluate(async () => { const S = window.__T.S, T2 = window.__T2, go = async (pg) => { document.querySelector('#tabs [data-page="overview"]').click(); await new Promise((r) => setTimeout(r, 300)); document.querySelector('#tabs [data-page="' + pg + '"]').click(); await new Promise((r) => setTimeout(r, 1200)); };
    const r0 = S.role, lk = S.settings.lockEdits; S.settings.lockEdits = true; await go('data'); const admin = { locked: S.protected && S.settings.lockEdits !== false, role: S.role, selects: document.querySelectorAll('select.dm-as').length, lock: !!document.querySelector('.dm-lock'), su: T2.suCanEdit ? T2.suCanEdit() : null };
    S.role = 'editor'; await go('data'); const editor = { selects: document.querySelectorAll('select.dm-as').length, lock: (document.querySelector('.dm-lock') || {}).textContent || '' }; S.role = r0; S.settings.lockEdits = lk; await go('data'); return { admin, editor }; });
  check('read-only lock: an Admin can still change the depot cleaner (dropdowns shown) and saves stand-up notes into the file; an Editor sees the setup read-only with the reason', lockDm.admin.locked && lockDm.admin.role === 'admin' && lockDm.admin.selects > 0 && !lockDm.admin.lock && lockDm.admin.su !== false && lockDm.editor.selects === 0 && /Read-only lock is on/.test(lockDm.editor.lock), JSON.stringify(lockDm));
  check('turning the lock off gives editors their rights back; admins keep theirs', lockT.off && lockT.admin);
  const q_ctrlS = await A.p.evaluate(async () => { const S = window.__T.S, r0 = S.role, l0 = S.settings.lockEdits, sp = window.showSaveFilePicker; window.showSaveFilePicker = () => Promise.reject(Object.assign(new Error('cancelled'), { name: 'AbortError' }));
    const probe = () => { let got = false; const h = () => { got = true; }; window.addEventListener('keydown', h); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })); window.removeEventListener('keydown', h); return got; };
    S.role = 'editor'; S.settings.lockEdits = false; const free = probe(); S.settings.lockEdits = true; const locked = probe(); S.role = r0; S.settings.lockEdits = l0; await new Promise((r) => setTimeout(r, 400)); window.showSaveFilePicker = sp; return { free, locked }; });
  check('Ctrl+S reaches Save for an editor who may save; the deterrent still blocks it when the lock forbids saving', q_ctrlS.free && !q_ctrlS.locked, JSON.stringify(q_ctrlS));
  await A.p.click('#tabs [data-page="admin"]'); await sleep(300);
  check('Access page shows the File lock card with the tamper check', /File lock/.test(await A.p.textContent('#page')) && /Tamper check/.test(await A.p.textContent('#page')));
  const guardA = await A.p.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'F12', bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; });
  check('admins keep developer tools', !guardA);
  await A.p.click('#tabs [data-page="overview"]'); await sleep(200);

  console.log('\n7. Company sign-in (SSO) copy');
  const D = A; // the protected local dashboard (admin signed in)
  await D.p.click('#btnApp'); await D.p.check('input[name="dlMode"][value="sso"]'); await sleep(200);
  await D.p.fill('[data-dlsso="admin"]', 'OF-Admins'); await D.p.fill('[data-dlsso="viewer"]', 'OF-Viewers');
  [dl] = await Promise.all([D.p.waitForEvent('download', { timeout: 60000 }), D.p.click('#modalRoot .btn.pri')]);
  const hosted = path.join(TMP, 'hosted.html'); await dl.saveAs(hosted);
  const hostedHtml = fs.readFileSync(hosted, 'utf8');
  async function hostedOpen(principal) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route('https://dash.example.com/**', (route) => {
      const u = route.request().url();
      if (u.endsWith('/.auth/me')) return route.fulfill({ contentType: 'application/json', body: JSON.stringify(principal ? { clientPrincipal: principal } : { clientPrincipal: null }) });
      return route.fulfill({ contentType: 'text/html', body: hostedHtml });
    });
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()); });
    await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
    await p.goto('https://dash.example.com/index.html');
    await p.waitForFunction(() => (window.__T && window.__T.S.ready) || document.querySelector('#loginRoot .login'), null, { timeout: 60000 });
    return { ctx, p };
  }
  let E = await hostedOpen({ userDetails: 'sara@takween.example', userRoles: ['authenticated', 'OF-Viewers'] });
  const sv = await E.p.evaluate(() => ({ via: window.__T.S.via, role: window.__T.S.role, n: window.__T.S.rows.length, imp: window.__T2.can('import') }));
  check('mapped Entra group signs in automatically', sv.via === 'sso' && sv.role === 'viewer' && sv.n === tNew.n, JSON.stringify(sv));
  check('hosted copy is read-only', !sv.imp);
  check('no console errors in the hosted copy', E.p.errors.length === 0, E.p.errors.slice(0, 2).join(' | '));
  await E.ctx.close();
  E = await hostedOpen({ userDetails: 'guest@other.com', userRoles: ['authenticated'] });
  check('user outside the groups sees “No access”', /No access/.test(await E.p.textContent('#loginRoot')));
  await E.ctx.close();
  const F = await open(browser, 'file://' + hosted, { offline: true });
  check('hosted copy opened from a file falls back to password sign-in', !!(await F.p.$('#lgU')));
  await signIn(F.p, 'viewer1', 'Viewer#2026');
  check('password fallback works offline', await F.p.evaluate(() => window.__T.S.ready && window.__T.S.role === 'viewer'));
  await F.ctx.close();

  console.log('\n7b. Save into the dashboard file (data + sign-in travel with the HTML)');
  const pickerStub = () => { window.showSaveFilePicker = async (o) => ({ name: (o && o.suggestedName) || 'saved.html', queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    getFile: async () => new Blob([window.__diskHtml != null ? window.__diskHtml : (window.__savedHtml || '')], { type: 'text/html' }),
    createWritable: async () => ({ write: async (b) => { if (window.__slow) await new Promise((r) => setTimeout(r, window.__slow)); window.__savedHtml = await b.text(); window.__saves = (window.__saves || 0) + 1; }, close: async () => {} }) }); };
  const G = await open(browser, url);
  await G.p.addInitScript(pickerStub); await G.p.evaluate(pickerStub);
  await loadFiles(G.p, [CSV, IM]);
  check('after loading, a bar warns the data is only in this browser', await G.p.isVisible('#filebar') && /Not saved into the file yet/.test(await G.p.textContent('#filebar')) && await G.p.isVisible('#btnSaveFile'));
  await G.p.click('#btnSaveFile'); await sleep(200);
  check('saving needs sign-in first when access control is off', /Turn on sign-in/.test(await G.p.textContent('#modalRoot')));
  await G.p.fill('#ptU', 'owner'); await G.p.fill('#ptP', 'Owner#2026x'); await G.p.fill('#ptP2', 'Owner#2026x');
  await G.p.click('#modalRoot .btn.pri');
  await G.p.waitForFunction(() => !!window.__savedHtml, null, { timeout: 60000 });
  const savedHtml = await G.p.evaluate(() => window.__savedHtml); const savedPath = path.join(TMP, 'Order_Fulfillment_Dashboard.html'); fs.writeFileSync(savedPath, savedHtml);
  const spl = JSON.parse(savedHtml.match(/<script type="application\/json" id="embedded-data" data-file="(f[0-9a-f]+)">([\s\S]*?)<\/script>/)[2]);
  check('the data, item master and accounts were written into the file, encrypted', spl.data.enc === 1 && spl.users.length === 1 && spl.users[0].u === 'owner' && !/"im"/.test(savedHtml.slice(savedHtml.indexOf('id="embedded-data"'), savedHtml.indexOf('id="embedded-data"') + 300000)));
  await sleep(300);
  check('saved: the warning bar goes away', !(await G.p.isVisible('#filebar')));
  // v2.6.0: auto-save — after the first save every change goes into the same file by itself
  const asWait = async (n0, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 8000)) { if ((await G.p.evaluate(() => window.__saves || 0)) > n0) return true; await sleep(250); } return false; };
  await G.p.click('#tabs [data-page="rca"]'); await sleep(1500); const asN = await G.p.evaluate(() => window.__saves || 0);
  await G.p.click('#page details.nt-cfg summary'); await G.p.check('#ntOn'); await G.p.selectOption('#ntEnd', '300'); await G.p.click('#ntSave'); await sleep(300); /* the 360° panel's own Apply */
  const as0 = await G.p.evaluate((n) => ({ n, auto: window.__T2.fsAutoState().state, h: !!window.__T2.fsAutoState().h, night: JSON.stringify(window.__T.S.settings.night) }), asN);
  const as0w = await asWait(as0.n), as0b = await G.p.evaluate(() => ({ bar: !document.getElementById('filebar').classList.contains('hidden'), st: window.__T2.fsAutoState().state, at: window.__T2.fsAutoState().at, html: (window.__savedHtml || '').length }));
  check('auto-save: a settings change (the midnight rule switched on) is written into the same file by itself a few seconds later, with no dialog and no bar', as0.h && as0w && as0b.st === 'ok' && !as0b.bar && as0b.html > 100000 && !(await G.p.$('#modalRoot .modal')), JSON.stringify({ as0, as0b: { st: as0b.st, bar: as0b.bar } }));
  const bkS = await G.p.evaluate(async () => { await new Promise((r) => setTimeout(r, 2200)); const L = await window.__T2.bkList(); return L.length ? { reason: L[0].reason, settings: !!L[0].settings } : null; });
  check('a settings change also takes a backup in this browser (the setting is in it)', !!bkS && /settings/i.test(bkS.reason) && bkS.settings, JSON.stringify(bkS));
  const as1 = await G.p.evaluate(() => { const T2 = window.__T2, h = T2.fsAutoState().h; h.queryPermission = async () => 'prompt'; h.requestPermission = async () => { window.__asked = 1; h.queryPermission = async () => 'granted'; return 'granted'; }; window.__T.S.settings.night = { on: false, end: 360, rev: 2 }; T2.saveSettings(); T2.rebuildIndex(); return window.__saves || 0; });
  const as1w = await asWait(as1, 5000), as1b = await G.p.evaluate(() => ({ txt: document.getElementById('filebar').textContent, vis: !document.getElementById('filebar').classList.contains('hidden'), st: window.__T2.fsAutoState().state }));
  check('when the browser needs the permission again, nothing is written and the bar asks once: “Auto-save is waiting for your permission … Allow and save”', !as1w && as1b.vis && as1b.st === 'need' && /Auto-save is waiting for your permission/.test(as1b.txt) && /Allow and save/.test(as1b.txt), JSON.stringify(as1b).slice(0, 220));
  await G.p.click('#fbSave'); const as2w = await asWait(as1, 8000);
  await G.p.waitForFunction(() => document.getElementById('filebar').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => {}); // the bar is updated after the write completes (afterSaved), not at the write itself
  const as2 = await G.p.evaluate(() => ({ asked: window.__asked === 1, st: window.__T2.fsAutoState().state, vis: !document.getElementById('filebar').classList.contains('hidden') }));
  check('one click on “Allow and save” is the permission: the file is written and the bar goes away', as2w && as2.asked && as2.st === 'ok' && !as2.vis, JSON.stringify(as2));
  await G.p.click('#tabs [data-page="data"]'); await sleep(900);
  const asD = await G.p.evaluate(() => { const c = document.getElementById('dsAuto'); return { has: !!c, on: c && c.checked, txt: c ? c.closest('.frow').textContent : '' }; });
  await G.p.uncheck('#dsAuto'); await sleep(600);
  const as3 = await G.p.evaluate(() => { window.__T.S.settings.night = { on: false, end: 540, rev: 3, x: 1 }; window.__T2.saveSettings(); return window.__saves || 0; });
  const as3w = await asWait(as3, 5000), as3b = await G.p.evaluate(() => ({ vis: !document.getElementById('filebar').classList.contains('hidden'), txt: document.getElementById('filebar').textContent }));
  check('the Data page switch “Auto-save into the file” (on, with where and when it last saved); switched off, changes wait for Save into file as before', asD.has && asD.on && /On — into “/.test(asD.txt) && !as3w && as3b.vis && /Not saved into the file yet/.test(as3b.txt), JSON.stringify({ asD, as3b: as3b.txt.slice(0, 80) }));
  await G.p.check('#dsAuto'); await sleep(600); await asWait(as3, 8000);
  // an auto-save does not redraw the page someone is typing on (the Data page's status line updates in place)
  const as8 = await G.p.evaluate(async () => { const inp = [...document.querySelectorAll('#page input[type="text"], #page input[type="date"], #page input:not([type])')].find((x) => x.offsetParent); if (!inp) return null; inp.focus(); const n = window.__saves || 0;
    window.__T.S.settings.asTest = 'typing'; window.__T2.saveSettings(); const t0 = Date.now(); while ((window.__saves || 0) === n && Date.now() - t0 < 8000) await new Promise((r) => setTimeout(r, 200)); await new Promise((r) => setTimeout(r, 300));
    return { wrote: (window.__saves || 0) > n, same: document.activeElement === inp, connected: inp.isConnected, status: (document.getElementById('dsAutoTxt') || {}).textContent || '' }; });
  check('an auto-save keeps the focus where the user is typing on the Data page (no redraw); its status line updates in place', !!as8 && as8.wrote && as8.same && as8.connected && /On — into “/.test(as8.status), JSON.stringify(as8));
  const bkM = await G.p.evaluate(async () => { const T2 = window.__T2; await T2.bkRun('after import', { download: false, quiet: true }); await T2.bkRun('after settings', { download: false, quiet: true }); await T2.bkRun('after settings', { download: false, quiet: true }); await T2.bkRun('after settings', { download: false, quiet: true }); const L = await T2.bkList(); return L.map((x) => x.reason); });
  check('settings changes in a row share one backup slot (three in a row after a load leave one), so the backup taken after each load is kept', bkM[0] === 'after settings' && bkM[1] === 'after import', JSON.stringify(bkM));
  // a change made while the file is being written is not lost: it stays unsaved and the next auto-save writes it
  const as4 = await G.p.evaluate(() => { window.__slow = 1500; window.__T.S.settings.asTest = 'A'; window.__T2.saveSettings(); return window.__saves || 0; });
  await sleep(3200); await G.p.evaluate(() => { window.__T.S.settings.asTest = 'B'; window.__T2.saveSettings(); }); await asWait(as4 + 1, 12000);
  const as4b = await G.p.evaluate(() => { window.__slow = 0; return { n: window.__saves || 0, dirty: !document.getElementById('filebar').classList.contains('hidden') || !!window.__T2.fsAutoState().timer && false }; });
  const as4c = await G.p.evaluate(async () => { await new Promise((r) => setTimeout(r, 500)); const T = window.__T; return { st: window.__T2.fsAutoState().state, bar: !document.getElementById('filebar').classList.contains('hidden') }; });
  check('a change made while the file is being written is written by the next auto-save (never marked saved without being in the file)', as4b.n >= as4 + 2 && as4c.st === 'ok' && !as4c.bar, JSON.stringify({ as4, as4b, as4c }));
  // the file on disk saved later from another computer or window: auto-save refuses rather than overwrite it
  const as5 = await G.p.evaluate(() => { const h = window.__savedHtml; window.__diskHtml = h.replace(/"exportedAt":"[^"]+"/, '"exportedAt":"2099-01-01T00:00:00.000Z"'); window.__T.S.settings.asTest = 'C'; window.__T2.saveSettings(); return window.__saves || 0; });
  const as5w = await asWait(as5, 5000), as5b = await G.p.evaluate(() => ({ st: window.__T2.fsAutoState().state, txt: document.getElementById('filebar').textContent }));
  check('the file saved later from another computer or window is never overwritten by auto-save: nothing is written and the bar says why, keeping the changes in this browser', !as5w && as5b.st === 'error' && /saved from another computer or window/.test(as5b.txt) && /kept in this browser/.test(as5b.txt), as5b.txt.slice(0, 160));
  await G.p.evaluate(() => { window.__diskHtml = null; window.__T2.fsAutoState().state = ''; window.__T.S.settings.asTest = 'D'; window.__T2.saveSettings(); }); await asWait(as5, 8000);
  const asF = await G.p.evaluate(() => window.__savedHtml); fs.writeFileSync(savedPath, asF); /* the file as auto-saved: opened below in a clean browser */
  // a copy of the dashboard never saved into a file (no file id) never auto-saves, even if it finds a file to write to
  const G2 = await G.ctx.newPage(); await G2.addInitScript(pickerStub); await G2.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} }); await G2.goto(url);
  await G2.waitForSelector('#lgU', { timeout: 60000 }); await signIn(G2, 'owner', 'Owner#2026x');
  const as6 = await G2.evaluate(async () => { const T2 = window.__T2; T2.fsAutoState().h = await window.showSaveFilePicker({}); window.__T.S.settings.asTest = 'stale'; await T2.saveSettings(); await new Promise((r) => setTimeout(r, 4500)); return { saves: window.__saves || 0, fid: document.getElementById('embedded-data').getAttribute('data-file') || '' }; });
  check('a copy of the dashboard without a file id (an older download, the next version) never auto-saves over the saved file', as6.saves === 0 && as6.fid === '', JSON.stringify(as6));
  await G2.close();
  // signing out cancels a pending auto-save; nothing is ever written without the key
  const as7 = await G.p.evaluate(async () => { const n = window.__saves || 0; window.__T.S.settings.asTest = 'E'; window.__T2.saveSettings(); window.TakweenAuth.signOut(); await new Promise((r) => setTimeout(r, 4000)); const h = window.__savedHtml, pl = JSON.parse(h.match(/<script type="application\/json" id="embedded-data" data-file="f[0-9a-f]+">([\s\S]*?)<\/script>/)[1]); return { n, after: window.__saves || 0, enc: [pl.data.enc, pl.settings.enc, pl.audit.enc] }; });
  check('signing out cancels a pending auto-save (the change stays in this browser for the next sign-in) and the file stays encrypted', as7.after === as7.n && as7.enc.join() === '1,1,1', JSON.stringify(as7));
  await G.ctx.close();
  // a different computer / a browser that cleared its storage: the file still has its data and asks for sign-in
  const H = await open(browser, 'file://' + savedPath, { offline: true });
  check('saved file opened in a clean browser asks for sign-in', !!(await H.p.$('#lgU')));
  await signIn(H.p, 'owner', 'Owner#2026x');
  const hs = await H.p.evaluate(() => ({ n: window.__T.S.rows.length, im: !!window.__T.S.im, night: JSON.stringify(window.__T.S.settings.night || null), on: window.__T2.nightCfg().on }));
  check('after sign-in the data and item master are there', hs.n > 20000 && hs.im, hs.n + ' rows');
  check('the midnight rule setting travels in the auto-saved file: opened elsewhere it is as last set (off), without setting it again', /"rev":3/.test(hs.night) && hs.on === false, hs.night);
  await H.p.close();
  const H2 = await H.ctx.newPage(); await H2.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} }); await H2.goto('file://' + savedPath);
  await H2.waitForSelector('#lgU', { timeout: 60000 });
  check('closing and reopening the file: still asks for sign-in', !!(await H2.$('#lgU')));
  await H.ctx.close();
  // a browser that already holds unprotected data from another copy can't skip the sign-in
  const K = await open(browser, url, { offline: true });
  await loadFiles(K.p, [CSV]);
  const K2 = await K.ctx.newPage(); await K2.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} }); await K2.goto('file://' + savedPath);
  await K2.waitForFunction(() => document.querySelector('#loginRoot .login') || (window.__T && window.__T.S.ready), null, { timeout: 60000 });
  check('other unprotected data in the same browser doesn’t bypass the file’s sign-in', !!(await K2.$('#lgU')) && !(await K2.evaluate(() => window.__T && window.__T.S.ready)));
  await K.ctx.close();

  console.log('\n7c. Sign-in where the browser switches off its encryption (http:// intranet, some preview windows)');
  const insecure = async (html) => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route(/.*\/dash\.html$/, (r) => r.fulfill({ contentType: 'text/html', body: html }));
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.errors.push(m.text()); });
    await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} }); await p.goto('http://intranet.takween.local/dash.html');
    await p.waitForFunction(() => document.querySelector('#loginRoot .login') || (window.__T && document.getElementById('loading').classList.contains('hidden')), null, { timeout: 60000 }); return { ctx, p }; };
  let I = await insecure(savedHtml);
  check('page is not a secure context, fallback encryption is in use', await I.p.evaluate(() => window.isSecureContext === false && window.__takweenSoftCrypto === true));
  await signIn(I.p, 'owner', 'not-the-password');
  check('wrong password is refused there too (no endless “Checking…”)', /Wrong username or password/.test(await I.p.textContent('#lgMsg')));
  await signIn(I.p, 'owner', 'Owner#2026x');
  check('sign-in works and the encrypted data opens', await I.p.evaluate(() => window.__T.S.ready && window.__T.S.rows.length > 20000));
  check('no console errors on the insecure page', I.p.errors.length === 0, I.p.errors.slice(0, 2).join(' | '));
  await I.ctx.close();
  I = await insecure(fs.readFileSync(APP, 'utf8'));
  await loadFiles(I.p, [CSV]);
  await I.p.click('#btnSaveFile'); await I.p.fill('#ptU', 'boss'); await I.p.fill('#ptP', 'Boss#2026x'); await I.p.fill('#ptP2', 'Boss#2026x');
  let [dlI] = await Promise.all([I.p.waitForEvent('download', { timeout: 120000 }), I.p.click('#modalRoot .btn.pri')]);
  const insecureSaved = path.join(TMP, 'insecure-saved.html'); await dlI.saveAs(insecureSaved);
  check('saving on an insecure page turns on sign-in and downloads the file', /data-file="f/.test(fs.readFileSync(insecureSaved, 'utf8').slice(0, 4000000)));
  await I.ctx.close();
  const J = await open(browser, 'file://' + insecureSaved, { offline: true });
  await signIn(J.p, 'boss', 'Boss#2026x');
  check('a file encrypted by the fallback opens with the browser’s own encryption', await J.p.evaluate(() => window.__T.S.ready && window.__T.S.rows.length > 20000));
  await J.ctx.close();

  console.log('\n7e. Sign-in inside a OneDrive / SharePoint preview (sandboxed frame, forms blocked)');
  for (const sb of ['allow-scripts', 'allow-scripts allow-same-origin allow-popups']) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.route('https://sp.example.com/host.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"><iframe id="fr" sandbox="' + sb + '" src="https://preview.example.net/dash.html" style="width:100%;height:880px;border:0"></iframe></body>' }));
    await ctx.route('https://preview.example.net/dash.html', (r) => r.fulfill({ contentType: 'text/html', body: savedHtml }));
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
    await p.goto('https://sp.example.com/host.html');
    const fr = await (await p.waitForSelector('#fr')).contentFrame();
    await fr.waitForSelector('#lgU', { timeout: 60000 });
    const blocked = await fr.evaluate(() => { let fired = false; const f = document.createElement('form'); f.addEventListener('submit', (e) => { fired = true; e.preventDefault(); }); document.body.appendChild(f); try { f.requestSubmit(); } catch (e) {} f.remove(); return !fired; });
    if (sb === 'allow-scripts') check('(test) the preview frame blocks form submission — the old button did nothing here', blocked);
    check('[' + sb + '] preview note shown on the sign-in screen', /Opened in a preview/.test(await fr.textContent('#loginRoot')));
    await fr.fill('#lgU', 'owner'); await fr.fill('#lgP', 'wrong-pass-1'); await fr.click('#lgBtn');
    await fr.waitForFunction(() => /Wrong|couldn/.test(document.getElementById('lgMsg').textContent), null, { timeout: 30000 });
    check('[' + sb + '] wrong password shows a message', /Wrong username or password/.test(await fr.textContent('#lgMsg')));
    await fr.fill('#lgP', 'Owner#2026x'); await fr.press('#lgP', 'Enter');
    await fr.waitForFunction(() => window.__T && window.__T.S.ready && window.__T.S.rows.length > 0, null, { timeout: 60000 }).catch(() => {});
    check('[' + sb + '] correct password (Enter key) opens the data', await fr.evaluate(() => !!(window.__T && window.__T.S.ready && window.__T.S.rows.length > 20000)));
    check('[' + sb + '] no page errors in the preview', errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  console.log('\n7d. Guide without skills');
  check('the shipped file contains no skill prompts or skill files', !/skill prompt|SKILL\.md|takween-rf-dashboard|"k":"prompt"/i.test(fs.readFileSync(APP, 'utf8')));

  // every page: one h1 (the app title) and headings that never skip a level (v1.23.1)
  const hdOrd = await A.p.evaluate(async () => { const out = [], vis = (e) => !!(e.offsetWidth || e.offsetHeight || e.getClientRects().length);
    for (const t of [...document.querySelectorAll('#tabs [data-page]')]) { t.click(); await new Promise((r) => setTimeout(r, 500));
      const h = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(vis).map((e) => +e.tagName[1]);
      if (h.filter((x) => x === 1).length !== 1 || h.some((x, i) => i && x > h[i - 1] + 1)) out.push(t.getAttribute('data-page') + ':' + h.join('')); }
    return out; });
  check('every page has one h1 and its headings never skip a level', hdOrd.length === 0, hdOrd.join(' '));

  console.log('\n8. Privacy');
  check('the file asks search engines not to list, follow or cache it (meta robots noindex, nofollow, noarchive)', /<meta name="robots" content="noindex, nofollow, noarchive">/.test(fs.readFileSync(APP, 'utf8')));
  check('no console errors in the main session', A.p.errors.length === 0, A.p.errors.slice(0, 3).join(' | '));
  check('no network requests in the main session', A.p.requests.length === 0, A.p.requests.join(' '));
  const built = fs.readFileSync(APP, 'utf8');
  const bigSvg = built.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+\/=]{20000,}/g) || [];
  check('each large picture is embedded once — the slide-template artwork is referenced, not repeated (v1.23.1)', bigSvg.length > 0 && bigSvg.length === new Set(bigSvg).size, bigSvg.length + ' large pictures, ' + Math.round(built.length / 1048576 * 100) / 100 + ' MB');
  check('shipped file has an EMPTY embedded-data block', /<script type="application\/json" id="embedded-data"><\/script>/.test(built));
  // v2.11 bundles Three.js r170: its file and image-bitmap loaders contain fetch(); the wrapper exports neither, so nothing in the page can call them
  const appJs = built.slice(built.lastIndexOf('<script>')), threeJs = (built.match(/<script id="takween-three-vendor">([\s\S]*?)<\/script>/) || [, ''])[1], threeKeys = await A.p.evaluate(() => Object.keys(window.TAKWEEN_THREE || {}));
  check('only network call in the app code is the same-origin SSO identity lookup; the other fetch() calls sit in the bundled Three.js loaders, which the app does not export or use', (appJs.match(/fetch\(/g) || []).length === 1 && /fetch\("\/\.auth\/me"/.test(appJs) && !/XMLHttpRequest\(|sendBeacon/.test(appJs) && (built.match(/fetch\(/g) || []).length === 1 + (threeJs.match(/fetch\(/g) || []).length && threeKeys.length > 10 && !threeKeys.some((k) => /Loader|Cache/.test(k)), 'Three.js exports: ' + threeKeys.length + ', fetch( in Three.js ' + (threeJs.match(/fetch\(/g) || []).length);
  await browser.close();
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
  console.log('\n' + (n - fails) + '/' + n + ' checks passed');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
