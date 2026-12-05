/* v4.4.1 · the Executive page's Screenshot button, with the dashboard's own options (synthetic data only).
 * The Executive files are made through the real panel (the hidden click, its password, its ticks, the download), opened as
 * a reader would, and every picture is taken through the menu and read back as the downloaded PNG or .zip. Run:
 *   node build.mjs && node tests/v441.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v441 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v441-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const PANEL_PW = 'Harbor-Lantern-42';
const png = (b) => ({ ok: b.length > 24 && b[0] === 0x89 && b.slice(1, 4).toString() === 'PNG', w: b.readUInt32BE(16), h: b.readUInt32BE(20), kb: Math.round(b.length / 1024) });
/* the files inside a .zip, read from its central directory (stored or deflated) */
const unzip = (b) => { const out = []; let at = b.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])); const count = b.readUInt16LE(at + 10); let p = b.readUInt32LE(at + 16);
  for (let i = 0; i < count; i++) { const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nlen = b.readUInt16LE(p + 28), elen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42), name = b.slice(p + 46, p + 46 + nlen).toString('utf8');
    const ln = b.readUInt16LE(off + 26), le = b.readUInt16LE(off + 28), raw = b.slice(off + 30 + ln + le, off + 30 + ln + le + csize); out.push({ name, data: method === 8 ? zlib.inflateRawSync(raw) : raw }); p += 46 + nlen + elen + clen; } return out; };

(async () => {
  console.log('v4.4.1 — Screenshot on the Executive page');
  make(TMP, 3000);
  const XLF = path.join(TMP, 'compiled-data-synthetic.xlsx');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(900); };
  await go('data'); await p.setInputFiles('#fileIn', [XLF]); for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); await go('overview');
  const dashMenu = await p.evaluate(() => ({ items: [...document.querySelectorAll('#shotMenu > button')].map((x) => x.textContent.trim()), tick: document.querySelector('#shotMenu label').textContent.trim() }));
  /* the panel: create its password, then make files through it */
  await p.keyboard.press('Alt+Shift+E'); await p.waitForSelector('#xfP1'); await p.fill('#xfP1', PANEL_PW); await p.fill('#xfP2', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
  const tick0 = await p.evaluate(() => { const c = document.querySelector('[data-xfs="shot"]'); return c ? { on: c.checked, label: c.parentNode.textContent.trim() } : null; });
  check('the panel has a tick “Screenshot button”, on by default', tick0 && tick0.on && tick0.label === 'Screenshot button', JSON.stringify(tick0));
  let seq = 0;
  const create = async (shot) => { await p.evaluate((shot) => { const c = document.querySelector('[data-xfs="shot"]'); if (c.checked !== shot) c.click(); const a = document.querySelector('input[name="xfScope"][value="all"]'); if (!a.checked) a.click(); }, shot); await sleep(150);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 90000 }), p.click('#modalRoot .modal .mfoot .btn.pri')]); const f = path.join(TMP, 'exec' + (++seq) + '.html'); await dl.saveAs(f); await sleep(400); return f; };
  const reopen = async () => { await p.keyboard.press('Alt+Shift+E'); await p.waitForSelector('#xfPw'); await p.fill('#xfPw', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 30000 }); };
  const F1 = await create(true); await reopen(); const F0 = await create(false);
  const html1 = fs.readFileSync(F1, 'utf8');
  check('the file stays small and carries no screenshot library: the page draws the picture itself (' + Math.round(fs.statSync(F1).size / 1024) + ' KB)', fs.statSync(F1).size < 400 * 1024 && !/html2canvas/i.test(html1) && !/[^\x00-\x7F]/.test(html1) && /connect-src 'none'/.test(html1));
  const openExec = async (file, w, h) => { const x = await ctx.newPage(), xe = []; x.on('pageerror', (e) => xe.push('pageerror: ' + e.message)); x.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') xe.push(m.type() + ': ' + m.text().slice(0, 160)); });
    await x.addInitScript(() => { window.__TEST__ = true; }); await x.setViewportSize({ width: w || 1600, height: h || 1000 }); await x.goto('file://' + file); await x.waitForFunction(() => window.__XV, null, { timeout: 30000 }); await x.evaluate(() => { window.showSaveFilePicker = undefined; }); x._errs = xe; return x; };
  const x0 = await openExec(F0); const off = await x0.evaluate(() => ({ btn: document.getElementById('shW').hidden, word: /screenshot/i.test(document.getElementById('fit').innerText) })); await x0.close();
  check('with the tick off, the file has no Screenshot button', off.btn && !off.word, JSON.stringify(off));
  const x = await openExec(F1);
  const grab = async (act, ext) => { const [d] = await Promise.all([x.waitForEvent('download', { timeout: 60000 }), act()]); const f = path.join(TMP, 's' + (++seq) + '.' + (ext || 'png')); await d.saveAs(f); await sleep(250); return { buf: fs.readFileSync(f), name: d.suggestedFilename(), info: await x.evaluate(() => window.__XV.lastShot()), toast: await x.evaluate(() => document.getElementById('toast').textContent) }; };
  const menu = async (id) => { await x.click('#bSh'); await sleep(80); await x.click('#' + id); await sleep(150); };

  console.log('The button and its menu');
  const ui = await x.evaluate(() => { const hd = [...document.querySelectorAll('#hd > *')].filter((e) => !e.hidden && getComputedStyle(e).display !== 'none'), i = hd.findIndex((e) => e.id === 'shW'); return { next: hd[i + 1] && hd[i + 1].id, label: document.getElementById('bSh').textContent, shut: document.getElementById('shM').hidden }; });
  await x.click('#bSh'); await sleep(100);
  const mn = await x.evaluate(() => ({ open: !document.getElementById('shM').hidden, items: [...document.querySelectorAll('#shM > button')].map((b) => b.textContent.trim()), tick: document.querySelector('#shM label').textContent.trim(), box: document.getElementById('shHide').type === 'checkbox' && !document.getElementById('shHide').checked, exp: document.getElementById('bSh').getAttribute('aria-expanded') }));
  check('a “Screenshot” button sits right beside “Print / PDF”; its menu opens on a click', ui.next === 'bPr' && ui.label === 'Screenshot' && ui.shut && mn.open && mn.exp === 'true', JSON.stringify(ui));
  check('the menu holds the dashboard’s own options, word for word and in the same order, with the same tick at the foot', JSON.stringify(mn.items) === JSON.stringify(dashMenu.items) && mn.tick === dashMenu.tick && mn.items.length === 4 && mn.box, mn.items.join(' | ') + ' | ☐ ' + mn.tick);
  await x.mouse.click(300, 500); await sleep(100); check('a click elsewhere closes the menu', await x.evaluate(() => document.getElementById('shM').hidden));

  console.log('Page only (no slicers)');
  await x.click('#bSh'); const q = await grab(() => x.click('#shQuick')), qp = png(q.buf);
  check('one click downloads a PNG with a plain name ending “- overview.png”', qp.ok && /^[A-Za-z0-9._ -]+ - overview\.png$/.test(q.name) && /Screenshot downloaded/.test(q.toast), q.name + ' · ' + qp.w + '×' + qp.h + ' · ' + qp.kb + ' KB');
  check('the picture is the page’s 1,600 px design at twice the size, with the logo header and every part of the page, and without the slicers or the filter chips', qp.w === 3200 && qp.w === q.info.w && qp.h === q.info.h && q.info.k === 2 && q.info.head && !q.info.hasSl && !q.info.chips && q.info.blocks.length === 8 && q.info.blocks[0] === 'KPI cards' && q.info.colours > 150, JSON.stringify({ blocks: q.info.blocks.length, colours: q.info.colours }));
  check('a line under the header says what the picture is: the view, the days, the KG, when it was taken and the filters', /^Overview · \d+ \w+ \d{4} – \d+ \w+ \d{4} · HO\/WR KG · captured \d+ \w+ \d{4}, \d{2}:\d{2} · Filters: none — all data in the file$/.test(q.info.line), q.info.line);
  const still = await x.evaluate(() => ({ sl: !!document.querySelector('#fit #sl .sg'), stage: document.querySelectorAll('#fit').length, zoom: document.getElementById('fit').style.zoom, shot: document.querySelectorAll('.shot').length }));
  check('the page itself is untouched by a capture (its slicers are still there, nothing is left behind)', still.sl && still.stage === 1 && still.shot === 0 && parseFloat(still.zoom) === 1, JSON.stringify(still));
  const cssOff = await x.evaluate(() => { const d = document.createElement('div'); d.className = 'shot'; d.innerHTML = '<button class="hb">x</button><button class="gear">x</button><button class="lk">x</button><button class="tb">x</button><div class="mw">x</div>'; document.body.appendChild(d); const r = [...d.children].map((c) => getComputedStyle(c).display); document.body.removeChild(d); return r; });
  check('buttons never appear in a picture (Print, Screenshot, the settings button, Table, Clear, Reset)', cssOff.every((v) => v === 'none'), cssOff.join());

  console.log('Full page…');
  await x.click('.sb[data-s="p"]:not(.na)'); await sleep(120); const selName = await x.evaluate(() => document.querySelector('.sb[data-s="p"].on').textContent);
  await menu('shFull');
  const fd = await x.evaluate(() => ({ title: document.getElementById('popT').textContent, head: document.getElementById('shHead').checked, line: document.getElementById('shLine').checked, sl: [...document.querySelectorAll('input[name="shSl"]')].map((r) => r.value + (r.checked ? '*' : '')).join(), chips: document.getElementById('shChips').checked, bl: [...document.querySelectorAll('[data-hb]')].map((c) => c.checked).join(), wide: document.getElementById('shWide').checked, pick: getComputedStyle(document.getElementById('shPk')).display }));
  check('“Full page…” opens “Screenshot options”: logo header, the filters line, slicers (All · Only the ones with a selection · Choose… · None), filter chips, every part of the page ticked, and “One visual per row”; the list of slicers to choose from stays folded until “Choose…” is picked', fd.title === 'Screenshot options' && fd.head && fd.line && fd.sl === 'all*,filtered,pick,none' && fd.chips && fd.bl.split(',').length === 8 && fd.bl.indexOf('false') < 0 && !fd.wide && fd.pick === 'none', JSON.stringify(fd));
  const f1 = await grab(() => x.click('#shG'));
  check('captured as it stands: the slicers (all seven groups) and the chips are in the picture, and the line names the selection', png(f1.buf).ok && f1.info.mode === 'full' && f1.info.hasSl && f1.info.slN === 7 && f1.info.chips && f1.info.line.indexOf('Filters: Product: ' + selName) > 0, f1.info.slN + ' groups · ' + f1.info.line.slice(-40));
  await menu('shFull'); await x.check('input[name="shSl"][value="filtered"]'); await x.uncheck('#shHead'); await x.uncheck('#shChips'); await x.uncheck('#shLine');
  await x.evaluate(() => { [...document.querySelectorAll('[data-hb]')].slice(0, 2).forEach((c) => c.click()); }); await x.check('#shWide');
  const f2 = await grab(() => x.click('#shG')), wd = f2.info.widths;
  check('with choices: no logo header, no chips, no filters in the line, only the slicer that has a selection, two parts left out, one visual per row (every card the same full width)', png(f2.buf).ok && !f2.info.head && !f2.info.chips && f2.info.hasSl && f2.info.slN === 1 && f2.info.blocks.length === 6 && f2.info.blocks.indexOf('KPI cards') < 0 && f2.info.line.indexOf('Filters') < 0 && wd.every((w) => w === wd[0]) && wd[0] > 1200, JSON.stringify({ slN: f2.info.slN, blocks: f2.info.blocks.length, widths: wd }));
  await menu('shFull'); const kept = await x.evaluate(() => ({ sl: document.querySelector('input[name="shSl"]:checked').value, head: document.getElementById('shHead').checked, wide: document.getElementById('shWide').checked, off: [...document.querySelectorAll('[data-hb]')].filter((c) => !c.checked).length }));
  await x.check('input[name="shSl"][value="pick"]'); await sleep(80); const pk = await x.evaluate(() => ({ shown: getComputedStyle(document.getElementById('shPk')).display !== 'none', opts: [...document.querySelectorAll('[data-sk]')].map((c) => c.parentNode.textContent.trim()) }));
  await x.check('[data-sk="ch"]'); await x.check('[data-sk="rg"]'); await x.click('#shAll'); await x.uncheck('#shWide'); const f3 = await grab(() => x.click('#shG'));
  check('the dialog remembers the last choices; “Choose…” lists the slicers and the picture holds only the two ticked', kept.sl === 'filtered' && !kept.head && kept.wide && kept.off === 2 && pk.shown && pk.opts.join() === 'Days,Region,Product,Category,Channel,Depot,HO/WR Size' && f3.info.slN === 2 && f3.info.blocks.length === 8, JSON.stringify(kept) + ' → ' + f3.info.slN + ' slicers');
  await menu('shFull'); await x.check('input[name="shSl"][value="none"]'); await x.check('#shHead'); await x.check('#shChips'); await x.check('#shLine'); const f4 = await grab(() => x.click('#shG'));
  check('slicers “None”: the content takes the whole width', !f4.info.hasSl && f4.info.chips && f4.info.head && Math.max.apply(null, f4.info.widths) > 1500, 'widest part ' + Math.max.apply(null, f4.info.widths) + ' px');
  await menu('shFull'); await x.keyboard.press('Escape'); await sleep(120); check('Esc closes the dialog without a picture', await x.evaluate(() => document.getElementById('ovl').hidden));

  console.log('Charts & tables…');
  await menu('shPick');
  const pd = await x.evaluate(() => ({ title: document.getElementById('popT').textContent, list: [...document.querySelectorAll('[data-ob]')].map((c) => c.getAttribute('data-ob') + (c.checked ? '*' : '')), mode: document.querySelector('input[name="shMode"]:checked').value, cols: document.querySelector('input[name="shCols"]:checked').value }));
  check('“Charts & tables…” lists every chart, table and card row of the page; the charts and tables come ticked, as one image, laid out as on the page', pd.title === 'Charts & tables' && pd.list.length === 8 && pd.list.filter((v) => /\*$/.test(v)).length === 6 && pd.list[0] === 'KPI cards' && pd.mode === 'stack' && pd.cols === 'page', pd.list.join(' | '));
  await x.click('#shNone'); await x.click('#shG'); await sleep(120); const none = await x.evaluate(() => document.getElementById('shE').textContent);
  await x.evaluate(() => { const c = [...document.querySelectorAll('[data-ob]')]; c[2].click(); c[3].click(); c[6].click(); }); await x.check('input[name="shCols"][value="2"]');
  const c1 = await grab(() => x.click('#shG'));
  check('nothing ticked is refused with the reason; three ticked visuals come as one image named “- charts.png”, two per row, under the logo header and without the slicers', /at least one/.test(none) && png(c1.buf).ok && /- charts\.png$/.test(c1.name) && c1.info.blocks.length === 3 && c1.info.head && !c1.info.hasSl && !c1.info.chips && c1.info.widths.every((w) => Math.abs(w - c1.info.widths[0]) < 2) && c1.info.widths[0] > 700 && c1.info.widths[0] < 800, c1.info.blocks.join(' | ') + ' · ' + c1.info.widths.join());
  await menu('shPick'); await x.check('input[name="shMode"][value="sep"]'); const z = await grab(() => x.click('#shG'), 'zip'), files = unzip(z.buf);
  check('“Separate images”: one .zip with a PNG per visual, each named after it and each a real picture', /- charts\.zip$/.test(z.name) && files.length === 3 && files.every((f) => /\.png$/.test(f.name) && png(f.data).ok && png(f.data).w > 600) && new Set(files.map((f) => f.name)).size === 3 && files.some((f) => /Fulfillment by channel/.test(f.name)), files.map((f) => f.name + ' ' + png(f.data).w + '×' + png(f.data).h).join(' | '));
  await menu('shPick'); await x.click('#shNone'); await x.evaluate(() => [...document.querySelectorAll('[data-ob]')][7].click()); const one = await grab(() => x.click('#shG'));
  check('a single visual as “Separate images” comes as a PNG of its own, named after it', png(one.buf).ok && /\.png$/.test(one.name) && /channel x region|channel _ region|channel/.test(one.name) && !/\.zip$/.test(one.name), one.name);

  console.log('Select an area…');
  await x.click('#slR'); await sleep(100); await menu('shArea');
  const selOn = await x.evaluate(() => ({ ov: !document.getElementById('selO').hidden, hint: document.getElementById('selH').textContent, cur: getComputedStyle(document.getElementById('selO')).cursor }));
  await x.keyboard.press('Escape'); await sleep(80); const selOff = await x.evaluate(() => document.getElementById('selO').hidden);
  check('“Select an area…” puts a crosshair over the page with the dashboard’s hint; Esc cancels it', selOn.ov && /Drag a box around the area to capture · Esc to cancel/.test(selOn.hint) && selOn.cur === 'crosshair' && selOff, selOn.hint);
  await menu('shArea'); await x.mouse.move(40, 150); await x.mouse.down(); await x.mouse.move(700, 620, { steps: 5 }); const a1 = await grab(() => x.mouse.up()), ap = png(a1.buf);
  check('a dragged box of 660 × 470 px comes out as that area at twice the size, named “- selection.png”', ap.ok && Math.abs(ap.w - 1320) <= 2 && Math.abs(ap.h - 940) <= 2 && /- selection\.png$/.test(a1.name) && a1.info.mode === 'area' && a1.info.colours > 60, ap.w + '×' + ap.h + ' ' + JSON.stringify(a1.info.sel));
  await menu('shArea'); await x.mouse.move(300, 300); await x.mouse.down(); await x.mouse.move(305, 304); await x.mouse.up(); await sleep(150); const small = await x.evaluate(() => ({ t: document.getElementById('toast').textContent, ov: document.getElementById('selO').hidden }));
  check('a box too small to be meant is not captured, with a word why', /too small/.test(small.t) && small.ov, small.t);
  await x.setViewportSize({ width: 1280, height: 800 }); await sleep(400); await menu('shArea'); await x.mouse.move(80, 120); await x.mouse.down(); await x.mouse.move(480, 420, { steps: 4 }); const a2 = await grab(() => x.mouse.up()), ap2 = png(a2.buf);
  check('in a smaller window (the page scaled to 80%) the same drag gives the same part of the page: 400 × 300 px on screen is 500 × 375 of the design, at twice the size', Math.abs(ap2.w - 1000) <= 3 && Math.abs(ap2.h - 750) <= 3 && JSON.stringify(a2.info.sel) === JSON.stringify([100, 150, 500, 375]), ap2.w + '×' + ap2.h + ' ' + JSON.stringify(a2.info.sel));
  await x.setViewportSize({ width: 1600, height: 1000 }); await sleep(350);

  console.log('“Hide slicers & filter chips in every screenshot”');
  await x.click('#bSh'); await x.check('#shHide'); await sleep(120); const hv = await x.evaluate(() => ({ ls: localStorage.getItem('xf_shot_hide'), toast: document.getElementById('toast').textContent, menuOpen: !document.getElementById('shM').hidden }));
  check('ticking it is remembered in this browser and says what it does; the menu stays open', hv.ls === '1' && /left out of every screenshot/.test(hv.toast) && hv.menuOpen, JSON.stringify(hv));
  await x.click('#shFull'); await sleep(150); const hd = await x.evaluate(() => ({ dis: [...document.querySelectorAll('input[name="shSl"]')].every((r) => r.disabled) && document.getElementById('shChips').disabled, why: /is ticked in the menu/.test(document.getElementById('shD').textContent) }));
  const h1 = await grab(() => x.click('#shG'));
  check('with the tick on, a full-page picture has no slicers and no chips whatever the dialog said, and the dialog says why its slicer choices are off', hd.dis && hd.why && !h1.info.hasSl && !h1.info.chips, JSON.stringify(hd));
  await menu('shArea'); await x.mouse.move(1320, 140); await x.mouse.down(); await x.mouse.move(1590, 500, { steps: 4 }); const h2 = await grab(() => x.mouse.up());
  const blank = await x.evaluate(async (b64) => { const img = new Image(); await new Promise((r) => { img.onload = r; img.src = 'data:image/png;base64,' + b64; }); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4 * 53) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return seen.size; }, h2.buf.toString('base64'));
  check('with the tick on, an area dragged over the slicers comes out empty (they are hidden in the picture, their room kept)', png(h2.buf).ok && blank <= 3, blank + ' colours');
  const SET2 = path.join(TMP, 'setup2.html'); fs.writeFileSync(SET2, '<!doctype html><title>setup</title><script>localStorage.setItem("xf_shot_hide", "1")</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SET2); await sp.close(); }
  const xr = await openExec(F1); const again = await xr.evaluate(() => document.getElementById('shHide').checked); await xr.close();
  check('a file opened later in the same browser comes with the tick as it was left', again === true);
  await x.click('#bSh'); await x.uncheck('#shHide'); await sleep(100); await x.mouse.click(300, 500);

  console.log('Other views, other screens');
  await x.click('#tabs [data-tab="an"]'); await sleep(250); await x.click('#bSh'); const an = await grab(() => x.click('#shQuick'));
  check('on the Analysis tab the picture is the Analysis page, named “- analysis.png”', png(an.buf).ok && /- analysis\.png$/.test(an.name) && /^Analysis · /.test(an.info.line) && an.info.blocks.some((k) => /Top 10 shortfalls/.test(k)) && an.info.blocks.some((k) => /Dispatch, Daily FC and CDP by day/.test(k)), an.info.blocks.length + ' parts');
  await x.click('#tabs [data-tab="ov"]'); await sleep(200);
  await x.setViewportSize({ width: 390, height: 844 }); await sleep(450); await x.click('#bSh'); await sleep(100);
  const phm = await x.evaluate(() => { const r = document.getElementById('shM').getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), iw: window.innerWidth }; });
  const ph = await grab(() => x.click('#shQuick')), phs = await x.evaluate(() => ({ phone: document.body.classList.contains('phone'), page: document.documentElement.scrollWidth - window.innerWidth }));
  check('on a phone the menu fits the screen, the picture is still the full 1,600 px design, and the page stays in its phone layout', phm.l >= 0 && phm.r <= phm.iw && png(ph.buf).w === 3200 && ph.info.W === 1600 && !ph.info.phone && phs.phone && phs.page <= 1, JSON.stringify(phm) + ' ' + png(ph.buf).w + ' px');
  await x.setViewportSize({ width: 1600, height: 1000 }); await sleep(350);
  await x.emulateMedia({ media: 'print' }); await sleep(120); const pr = await x.evaluate(() => getComputedStyle(document.getElementById('shW')).display); await x.emulateMedia({ media: 'screen' });
  check('the Screenshot button stays off a printed page', pr === 'none', pr);
  await x.evaluate(() => { HTMLCanvasElement.prototype.toBlob = function () { throw new DOMException('The canvas has been tainted', 'SecurityError'); }; });
  await x.click('#bSh'); await x.click('#shQuick'); await x.waitForFunction(() => /could not make the picture/.test(document.getElementById('toast').textContent), null, { timeout: 15000 }).catch(() => {}); const ref = await x.evaluate(() => ({ t: document.getElementById('toast').textContent, err: document.getElementById('toast').className }));
  check('a browser that refuses to hand over the picture gets a plain message pointing to Print / PDF, not an error', /could not make the picture\. Use Print \/ PDF/.test(ref.t) && ref.err === 'err', ref.t);
  check('the Executive page logged no error and no warning through all of it', x._errs.length === 0, x._errs.slice(0, 3).join(' | ')); await x.close();

  check('no page errors or console errors in the dashboard', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing sent anywhere (no network request from the dashboard or from any Executive file)', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv441 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv441 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
