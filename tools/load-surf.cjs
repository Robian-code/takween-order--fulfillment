/* Load and browse ("surfing") test, synthetic data only.
 * Run:  node --max-old-space-size=8192 tools/load-surf.cjs <small|standard|large|huge|hugexlsx> [dist/Order_Fulfillment_Dashboard.html] [dataDir]
 *   small     one month, about 2,000 rows (CSV; every 13th row of the generated month, so every measure is still there)
 *   standard  one month, 27,168 rows (the e2e workbook, XLSX)
 *   large     three months in three CSV files loaded together, 60,000 generated rows each (v4.4.0: a busy quarter)
 *   huge      three months in three CSV files loaded together, each over 100 MB (July, August, September)
 *   hugexlsx  one month in one Excel file over 100 MB, about a million rows (Excel's own limit for a sheet is 1,048,576);
 *             written by a small writer with native deflate, because SheetJS takes too long to write that size
 * The files come from tools/synth.js (fixed seeds) and are kept in dataDir (default: the system temp folder), so a second
 * run reuses them. The browser is plain Chromium with its default memory limits, as a person would have.
 * Measured, in the page:
 *   - loading: from choosing the files to the rows being in, through the dashboard's own Data page and review dialogs;
 *     the JS heap afterwards (after a forced clean-up, so it is what the rows really keep);
 *   - browsing: every page in the tab list, opened in order; "shown" is the click to the next painted frame, "busy" adds
 *     the long tasks that follow within 2 s (charts, deferred work);
 *   - the Trend Explorer's regroups, a slicer change, and reopening the file with the data in the browser.
 * Prints one table and exits 1 on a crash or a console error. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
global.self = global;
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
require('./synth.js');
const MODE = process.argv[2] || 'standard', APP = path.resolve(process.argv[3] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const DATA = path.resolve(process.argv[4] || path.join(os.tmpdir(), 'of-load-surf-data'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), MB = (b) => (b / 1048576).toFixed(1) + ' MB';
const PLAN = {
  small: [{ name: 'compiled-data-small-sep.csv', month: 8, rows: 15000, fmt: 'csv', keep: 13 }],
  standard: [{ name: 'compiled-data-standard-sep.xlsx', month: 8, rows: 15000, fmt: 'xlsx' }],
  large: [{ name: 'compiled-data-large-jul.csv', month: 6, rows: 60000, fmt: 'csv' }, { name: 'compiled-data-large-aug.csv', month: 7, rows: 60000, fmt: 'csv' }, { name: 'compiled-data-large-sep.csv', month: 8, rows: 60000, fmt: 'csv' }],
  huge: [{ name: 'compiled-data-huge-jul.csv', month: 6, rows: 450000, fmt: 'csv' }, { name: 'compiled-data-huge-aug.csv', month: 7, rows: 450000, fmt: 'csv' }, { name: 'compiled-data-huge-sep.csv', month: 8, rows: 450000, fmt: 'csv' }],
  hugexlsx: [{ name: 'compiled-data-huge-sep.xlsx', month: 8, rows: 1050000, fmt: 'xlsx', fast: true }]
}[MODE];
if (!PLAN) { console.error('Mode: small, standard, large, huge or hugexlsx'); process.exit(2); }
/* a minimal .xlsx writer for very large test files: one sheet, shared strings as Excel writes them, native deflate (zlib) */
function fastXlsx(file, aoa) { const zlib = require('zlib'), col = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }, C = []; for (let i = 0; i < 64; i++) C.push(col(i));
  const x = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), sst = new Map(), sid = (v) => { v = String(v); let i = sst.get(v); if (i === undefined) { i = sst.size; sst.set(v, i); } return i; }, parts = [Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>')]; let buf = '';
  for (let r = 0; r < aoa.length; r++) { const row = aoa[r]; buf += '<row r="' + (r + 1) + '">'; for (let c = 0; c < row.length; c++) { const v = row[c]; if (v == null || v === '') continue; buf += typeof v === 'number' ? '<c r="' + C[c] + (r + 1) + '"><v>' + v + '</v></c>' : '<c r="' + C[c] + (r + 1) + '" t="s"><v>' + sid(v) + '</v></c>'; } buf += '</row>'; if (buf.length > 4e6) { parts.push(Buffer.from(buf)); buf = ''; } }
  parts.push(Buffer.from(buf + '</sheetData></worksheet>'));
  const E = [['[Content_Types].xml', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>')],
    ['_rels/.rels', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
    ['xl/workbook.xml', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Compiled Data" sheetId="1" r:id="rId1"/></sheets></workbook>')],
    ['xl/_rels/workbook.xml.rels', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>')],
    ['xl/sharedStrings.xml', Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="' + sst.size + '" uniqueCount="' + sst.size + '">' + [...sst.keys()].map((k) => '<si><t xml:space="preserve">' + x(k) + '</t></si>').join('') + '</sst>')],
    ['xl/worksheets/sheet1.xml', Buffer.concat(parts)]];
  const fd = fs.openSync(file, 'w'), cd = []; let off = 0;
  E.forEach(([name, raw]) => { const z = zlib.deflateRawSync(raw, { level: 1 }), crc = zlib.crc32(raw), n = Buffer.from(name), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(crc, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    fs.writeSync(fd, h); fs.writeSync(fd, n); fs.writeSync(fd, z); const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(off, 42); cd.push(Buffer.concat([c, n])); off += 30 + n.length + z.length; });
  const dir = Buffer.concat(cd), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(E.length, 8); e.writeUInt16LE(E.length, 10); e.writeUInt32LE(dir.length, 12); e.writeUInt32LE(off, 16); fs.writeSync(fd, dir); fs.writeSync(fd, e); fs.closeSync(fd); }
function makeFiles() {
  fs.mkdirSync(DATA, { recursive: true });
  return PLAN.map((f) => { const p = path.join(DATA, f.name); if (!fs.existsSync(p)) { const t0 = Date.now(), g = self.OFSynth.generate({ rows: f.rows, seed: 20260924 + f.month, format: f.fmt, month: f.month }); if (f.keep) g.rows = g.rows.filter((r, i) => i % f.keep === 0);
      if (f.fmt === 'csv') fs.writeFileSync(p, self.OFSynth.toCsv(g, false));
      else if (f.fast) fastXlsx(p, self.OFSynth.toSheetAoa(g));
      else { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(self.OFSynth.toSheetAoa(g)), 'Compiled Data'); fs.writeFileSync(p, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true })); }
      console.log('  made ' + f.name + ' · ' + g.rows.length.toLocaleString('en-US') + ' rows · ' + MB(fs.statSync(p).size) + ' · ' + Math.round((Date.now() - t0) / 1000) + ' s'); }
    return p; }); }
(async () => {
  console.log('Load and browse · ' + MODE + ' · ' + path.basename(APP)); const files = makeFiles();
  files.forEach((f) => console.log('  ' + path.basename(f) + ' · ' + MB(fs.statSync(f).size)));
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage(), errs = [];
  let crashed = false; p.on('crash', () => { crashed = true; }); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.__TEST__ = true; window.__ZFREEZE = false; try { localStorage.setItem('of_bk_auto', 'false'); localStorage.removeItem('of_trx'); } catch (e) {} });
  const cdp = await ctx.newCDPSession(p); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage').catch(() => {}); await sleep(400); /* what is really kept, not what is waiting to be cleaned up */ const m = (await cdp.send('Performance.getMetrics')).metrics; const g = (k) => (m.find((x) => x.name === k) || {}).value || 0; return g('JSHeapUsedSize'); };
  await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const out = { mode: MODE, files: files.map((f) => [path.basename(f), MB(fs.statSync(f).size)]) };
  // loading, through the Data page and its dialogs
  await p.click('#tabs [data-page="data"]'); await sleep(600); const t0 = Date.now(); await p.setInputFiles('#fileIn', files); out.handedMs = Date.now() - t0;
  /* follow the load as a person would see it: the progress bar's text, a dialog to confirm, a message, or a crash */
  let last = '', idle = 0; const LIMIT = 20 * 60000;
  while (Date.now() - t0 < LIMIT && !crashed) { const st = await Promise.race([p.evaluate(() => ({ rows: window.__T.S.rows.length, sync: document.getElementById('syncbar').classList.contains('hidden') ? '' : document.getElementById('syncbar').textContent.trim().slice(0, 90),
      modal: !!document.querySelector('#modalRoot .modal .btn.pri'), mtxt: ((document.querySelector('#modalRoot .modal') || {}).textContent || '').replace(/\s+/g, ' ').slice(0, 200), toast: document.getElementById('toast').className.indexOf('show') >= 0 ? document.getElementById('toast').textContent : '' })).catch((e) => ({ err: String(e).slice(0, 120) })), sleep(30000).then(() => ({ busy: true }))]);
    const line = st.busy ? 'the page is busy (no answer for 30 s)' : st.err ? 'error: ' + st.err : (st.sync || (st.modal ? 'dialog: ' + st.mtxt : '') || st.toast || (st.rows ? 'rows in: ' + st.rows : 'waiting'));
    if (line !== last) { console.log('  [' + ((Date.now() - t0) / 1000).toFixed(0) + ' s] ' + line); last = line; idle = 0; } else idle++;
    if (st.modal) { await p.click('#modalRoot .modal .btn.pri', { timeout: 60000 }).catch(() => {}); await sleep(500); continue; }
    if (st.rows > 0 && !st.sync && !st.modal) break; if (st.err && /crash|closed/i.test(st.err)) { crashed = true; break; }
    await sleep(1000); }
  out.loadMs = Date.now() - t0; if (crashed) { console.log('THE PAGE CRASHED while loading'); process.exit(1); }
  out.rows = await p.evaluate(() => window.__T.S.rows.length); await sleep(1500); out.heapAfterLoad = await heap();
  // browsing: every page in the tab list, in order
  const pages = await p.evaluate(() => [...document.querySelectorAll('#tabs [data-page]')].map((x) => x.getAttribute('data-page')));
  await p.evaluate(() => { window.__lt = []; try { new PerformanceObserver((l) => { l.getEntries().forEach((e) => window.__lt.push([e.startTime, e.duration])); }).observe({ type: 'longtask', buffered: false }); } catch (e) {} });
  out.surf = [];
  for (const pg of pages) { if (crashed) break;
    const r = await p.evaluate(async (pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); const t0 = performance.now(); window.__lt = []; b.click();
      await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0))); const shown = performance.now() - t0; await new Promise((res) => setTimeout(res, 2000));
      const busy = window.__lt.filter((x) => x[0] >= t0).reduce((a, x) => a + x[1], 0); return { pg, shown: Math.round(shown), busy: Math.round(Math.max(shown, busy)) }; }, pg).catch((e) => ({ pg, err: String(e).slice(0, 120) }));
    out.surf.push(r); }
  // the Trend Explorer: regroups at this volume
  out.trx = await p.evaluate(async () => { const X = window.__TRX, T2 = window.__T2, m = []; document.querySelector('#tabs [data-page="trendx"]').click(); await new Promise((r) => setTimeout(r, 800));
    for (const v of [['SKU × customer by day', { g1: 'sku', g2: 'bp', grain: 'day' }], ['category by month', { g1: 'c', g2: '', grain: 'month' }], ['product by week', { g1: 'p', g2: '', grain: 'week' }]]) { X.set(v[1]); const t0 = performance.now(); T2.renderPage(); m.push([v[0], Math.round(performance.now() - t0)]); }
    return m; }).catch((e) => [['error', String(e).slice(0, 100)]]);
  // a slicer change on the Overview
  out.slicer = await p.evaluate(async () => { document.querySelector('#tabs [data-page="overview"]').click(); await new Promise((r) => setTimeout(r, 800)); const t0 = performance.now(); window.__T2.applyFilters({ p: ['Orvex'] }); const a = Math.round(performance.now() - t0); const t1 = performance.now(); window.__T2.applyFilters({ p: [] }); return [a, Math.round(performance.now() - t1)]; }).catch((e) => String(e).slice(0, 100));
  out.heapEnd = await heap();
  // reopening: the data comes back from the browser's storage
  const t2 = Date.now(); await p.reload(); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden') && window.__T.S.rows.length > 0, null, { timeout: 10 * 60000, polling: 250 }).catch(() => {}); out.reopenMs = Date.now() - t2;
  out.rowsAfterReopen = await p.evaluate(() => window.__T.S.rows.length).catch(() => -1);
  out.errors = errs.slice(0, 5); out.crashed = crashed;
  console.log('rows ' + out.rows.toLocaleString('en-US') + ' · load ' + (out.loadMs / 1000).toFixed(1) + ' s · heap after load ' + MB(out.heapAfterLoad) + ' · heap at the end ' + MB(out.heapEnd) + ' · reopen ' + (out.reopenMs / 1000).toFixed(1) + ' s (' + out.rowsAfterReopen.toLocaleString('en-US') + ' rows)');
  console.log('page'.padEnd(14) + 'shown ms'.padStart(10) + 'busy ms'.padStart(10)); out.surf.forEach((s) => console.log(s.pg.padEnd(14) + String(s.err ? 'ERR' : s.shown).padStart(10) + String(s.err ? s.err : s.busy).padStart(10)));
  console.log('Trend Explorer regroup: ' + out.trx.map((x) => x[0] + ' ' + x[1] + ' ms').join(' · ') + ' · slicer on the Overview: ' + JSON.stringify(out.slicer) + ' ms');
  console.log('errors: ' + (out.errors.length ? out.errors.join(' | ') : 'none') + (crashed ? ' · CRASHED' : ''));
  fs.writeFileSync(path.join(DATA, 'load-surf-' + MODE + '.json'), JSON.stringify(out, null, 1));
  await b.close(); process.exit(out.errors.length || crashed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
