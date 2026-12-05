/* v4.3.0 · Size × Channel — the 360° page's view after Dispatch Data (your sheet's layout, with the dashboard's figures).
 * Synthetic data only. Every cell is checked against this test's own sum of the page's rows (Daily FC, CDP, Dispatch by
 * product, size and channel), and the blocks against the whole slice, so no KG is lost. Run:
 *   node build.mjs && node tests/v430.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v430 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
global.self = global; const XLSX = require(path.join(ROOT, 'vendor', 'xlsx.full.0.18.5.min.js'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v430-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const fmt = (x) => Math.round(x).toLocaleString('en-US');
const CH = [['Retail', 'Retail'], ['Dining FS', 'DNG'], ['B2B', 'B2B'], ['Processor FS', 'PRFS'], ['Bidhalls', 'Bidhall'], ['Ecommerce', 'Ecomm']];

(async () => {
  console.log('v4.3.0 — Size × Channel on Fulfillment 360°');
  make(TMP, 3000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), IMS = path.join(TMP, 'item-master-source-synthetic.csv');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  /* this test's own sums of the page's rows: product (and Source block) × size × channel × measure, and what falls outside the six channels */
  const own = () => p.evaluate((CH) => { const sl = window.__T.slice(), chs = {}, o = {}, tot = {}, src = !!window.__SXC.data().src; CH.forEach((c) => { chs[c[0]] = 1; });
    sl.rows.forEach((r) => { if (r.k !== 'f' && r.k !== 'cdp' && r.k !== 'a') return; const q = r[r.k] || 0; if (!q) return;
      const blk = r.p === 'Orvex' ? (!src ? 'sh' : r.xs === 'TAKWEEN' ? 'nq' : r.xs === 'Trade/Imports' ? 'im' : 'ns') : 'p:' + r.p;
      tot[r.p + '|' + r.k] = (tot[r.p + '|' + r.k] || 0) + q; const k = chs[r.ch] ? blk + '|' + (r.s || '(blank)') + '|' + r.ch + '|' + r.k : blk + '|out|' + r.k; o[k] = (o[k] || 0) + q; });
    return { o, tot }; }, CH);
  const view = () => p.evaluate(() => ({ sw: Array.from(document.querySelectorAll('[data-anseg=rcview]')).map((x) => x.textContent + (x.classList.contains('on') ? '*' : '')),
    blocks: Array.from(document.querySelectorAll('#page table.sxc-t')).map((t) => ({ k: t.getAttribute('data-sxc'), title: t.closest('.v').querySelector('h3, .vt, .title') ? t.closest('.v').querySelector('h3, .vt, .title').textContent.trim() : '',
      h1: Array.from(t.tHead.rows[0].cells).map((c) => c.textContent.trim()), h2: Array.from(t.tHead.rows[1].cells).map((c) => c.textContent.trim()),
      rows: Array.from(t.tBodies[0].rows).map((tr) => ({ x: tr.classList.contains('sxc-x'), c: Array.from(tr.cells).map((c) => c.textContent.trim()) })) })),
    hint: !!document.querySelector('#page .sxc-hint'), out: Array.from(document.querySelectorAll('#page .sxc-out')).map((x) => x.textContent) }));
  const cellOf = (V, k, label, chi, mi) => { const B = V.blocks.find((x) => x.k === k); if (!B) return null; const r = B.rows.find((x) => x.c[0] === label); return r ? r.c[1 + chi * 3 + mi] : null; };

  await load([XL]); await go('rca');
  /* ---------- 1. the view ---------- */
  await p.click('[data-anseg=rcview][data-v="sxc"]'); await sleep(1800);
  let V = await view();
  check('the view "Size × Channel" sits right after "Dispatch Data" and opens', V.sw.slice(-2).join('|') === 'Dispatch Data|Size × Channel*' && V.blocks.length >= 2, V.sw.slice(-3).join(' | '));
  check('no item master Source: one Orvex block and Lumora, with a note naming the Source column', V.blocks.map((x) => x.k).join() === 'sh,p:Lumora' && V.hint && await p.evaluate(() => /item master’s Source column/.test(document.querySelector('#page .sxc-hint').textContent)));
  check('your sheet’s header: the six channels, then Forecast | CDP | Actual Dispatched under each', V.blocks[0].h1.slice(1).join('|') === 'Retail|DNG|B2B|PRFS|Bidhall|Ecomm' && V.blocks[0].h2.length === 19 && /^HOSO KG$/.test(V.blocks[0].h2[0]) && V.blocks[0].h2[1].endsWith('Forecast') && V.blocks[0].h2[2].endsWith('CDP') && V.blocks[0].h2[3].endsWith('Actual Dispatched') && V.blocks[0].h2[16].indexOf('Ecomm') === 0,
    V.blocks[0].h2.slice(0, 4).join(' | '));
  check('your sheet’s sizes and labels (more than 100; Below 600 … 2300/3000), then Total; Lumora in WR KG', V.blocks[0].rows.map((r) => r.c[0]).slice(0, 10).join('|') === '10/20|20/30|30/40|40/50|50/60|60/70|70/80|80/100|more than 100|Mixed' && V.blocks[0].rows[V.blocks[0].rows.length - 1].c[0] === 'Total' &&
    V.blocks[1].rows.map((r) => r.c[0]).slice(0, 7).join('|') === 'Below 600|600/800|800/1000|1000/1400|1400/1800|1800/2300|2300/3000' && V.blocks[1].h2[0] === 'WR KG');
  const ex = V.blocks.map((B) => B.rows.filter((r) => r.x).map((r) => r.c[0]));
  check('a size beyond your list gets its own row, in italics (never dropped)', ex[0].indexOf('35/45') >= 0 && ex[1].indexOf('3000g+') >= 0, ex.map((x) => x.join('/')).join(' · '));
  let O = await own();
  const SZ = { '10/20': '10/20', '40/50': '40/50', 'more than 100': '>100', 'Below 600': 'Below 600g', '1000/1400': '1000g-1400g' };
  const cellsOk = (V, O, blk, label) => CH.every((c, i) => ['f', 'cdp', 'a'].every((m, j) => { const want = O.o[blk + '|' + SZ[label] + '|' + c[0] + '|' + m] || 0, got = cellOf(V, blk, label, i, j); return got === (want ? fmt(want) : ''); }));
  check('every cell of a row is this test’s own sum (Orvex 40/50, more than 100; Lumora 1000/1400, Below 600)', cellsOk(V, O, 'sh', '40/50') && cellsOk(V, O, 'sh', 'more than 100') && cellsOk(V, O, 'p:Lumora', '1000/1400') && cellsOk(V, O, 'p:Lumora', 'Below 600'), cellOf(V, 'sh', '40/50', 0, 0) + ' / ' + cellOf(V, 'sh', '40/50', 0, 2));
  const recon = (Z, O) => ['Orvex', 'Lumora'].every((pr) => ['f', 'cdp', 'a'].every((m) => { let s = 0; Z.blocks.filter((x) => x.p === pr).forEach((B) => { Object.values(B.tot).forEach((t) => { s += t[m] || 0; }); Object.values(B.out).forEach((t) => { s += t[m] || 0; }); }); return Math.abs(s - (O.tot[pr + '|' + m] || 0)) < 0.01; }));
  let Z = await p.evaluate(() => window.__SXC.data());
  check('the blocks and the Export / Unassigned note add up to every Daily FC, CDP and Dispatch KG of the slice', recon(Z, O));
  const totRow = V.blocks[1].rows[V.blocks[1].rows.length - 1].c, bT = Z.blocks[1].tot;
  check('the Total row is the block’s sum per channel and measure', CH.every((c, i) => ['f', 'cdp', 'a'].every((m, j) => totRow[1 + i * 3 + j] === fmt((bT[c[0]] || {})[m] || 0))), totRow.slice(1, 4).join(' | '));
  check('Export and Unassigned KG are named under each block', V.out.length === V.blocks.length && V.out.every((t) => /^Not in this table \(not one of the six channels\): Export — /.test(t)), V.out[0].slice(0, 90));
  /* ---------- 2. TAKWEEN and Imported Orvex ---------- */
  await load([IMS]); await go('rca'); V = await view(); O = await own(); Z = await p.evaluate(() => window.__SXC.data());
  check('with the item master’s Source: TAKWEEN Orvex, Imported Orvex, Orvex — Source not set, Lumora; the note goes', Z.blocks.map((x) => x.name).join('|') === 'TAKWEEN Orvex|Imported Orvex|Orvex — Source not set|Lumora' && !V.hint, Z.blocks.map((x) => x.name + ' ' + x.n).join(', '));
  check('TAKWEEN and Imported cells are this test’s own sums by each line’s item Source', cellsOk(V, O, 'nq', '40/50') && cellsOk(V, O, 'im', '40/50') && cellsOk(V, O, 'ns', '40/50'));
  check('the three Orvex blocks add up to every Orvex KG (nothing split away)', recon(Z, O));
  /* ---------- 3. slicers, dates and the Volume slicer ---------- */
  await p.evaluate(() => { document.querySelector('.qbtn[data-q="7d"]').click(); }); await sleep(1500); O = await own(); Z = await p.evaluate(() => window.__SXC.data()); V = await view();
  check('the page’s dates apply (7 days): every KG follows', recon(Z, O) && cellsOk(V, O, 'nq', '40/50') && Z.blocks.reduce((s, x) => s + x.n, 0) > 0);
  await p.evaluate(() => { document.querySelector('.qbtn[data-q="all"]').click(); }); await sleep(1200);
  await p.click('#volSeg [data-vb="fp"]'); await sleep(1800); V = await view(); O = await own(); Z = await p.evaluate(() => window.__SXC.data());
  check('FP weight on the Volume slicer: FP KG in the header and every cell', V.blocks.every((x) => x.h2[0] === 'FP KG') && cellsOk(V, O, 'nq', '40/50') && cellsOk(V, O, 'p:Lumora', '1000/1400') && recon(Z, O));
  await p.click('#volSeg [data-vb="ho"]'); await sleep(1500);
  /* ---------- 4. Excel ---------- */
  const [d1] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#sxcXl')]); const f1 = path.join(TMP, 'sx.xlsx'); await d1.saveAs(f1);
  const w1 = XLSX.read(fs.readFileSync(f1), { type: 'buffer' }), A = XLSX.utils.sheet_to_json(w1.Sheets[w1.SheetNames[0]], { header: 1, raw: true, defval: '' });
  Z = await p.evaluate(() => window.__SXC.data()); const nq = Z.blocks[0], iB = A.findIndex((r) => r[0] === 'TAKWEEN Orvex'), iT = A.findIndex((r, i) => i > iB && r[0] === 'Total');
  check('Excel: "Size x Channel", your layout (block, channel row, measure row, sizes, Total), file name plain ASCII', w1.SheetNames[0] === 'Size x Channel' && /^Size_x_Channel_[0-9_\-to]+\.xlsx$/.test(d1.suggestedFilename()) && A[iB + 1][1] === 'Retail' && A[iB + 1][4] === 'DNG' && A[iB + 2].slice(0, 4).join('|') === 'HOSO KG|Forecast|CDP|Actual Dispatched' && A[iB + 3][0] === '10/20',
    d1.suggestedFilename());
  check('Excel: the Total row matches the screen', iT > iB && CH.every((c, i) => ['f', 'cdp', 'a'].every((m, j) => A[iT][1 + i * 3 + j] === Math.round((nq.tot[c[0]] || {})[m] || 0))));
  await p.click('#btnExcel'); await p.waitForSelector('.xl');
  const [d2] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .btn.pri')]); const f2 = path.join(TMP, 'full.xlsx'); await d2.saveAs(f2);
  const w2 = XLSX.read(fs.readFileSync(f2), { type: 'buffer' });
  check('the full Excel report carries "Size x Channel" after its earlier sheets', w2.SheetNames.indexOf('Size x Channel') > w2.SheetNames.indexOf('Dispatch Data') && w2.SheetNames.indexOf('Dispatch Data') >= 0, w2.SheetNames.slice(-4).join(', '));
  /* ---------- 5. the other views stay as they were ---------- */
  await p.click('[data-anseg=rcview][data-v="dd"]'); await sleep(1500);
  check('Dispatch Data still opens as before (no Size × Channel table on it)', await p.evaluate(() => document.querySelectorAll('#page table.dd-tbl').length === 3 && !document.querySelector('#page table.sxc-t')));
  await p.click('[data-anseg=rcview][data-v="lines"]'); await sleep(1500);
  check('Analysis still opens as before', await p.evaluate(() => !document.querySelector('#page table.sxc-t') && !!document.querySelector('#page .kpis')));
  check('no page errors or console errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing sent anywhere (no network request)', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv430 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv430 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
