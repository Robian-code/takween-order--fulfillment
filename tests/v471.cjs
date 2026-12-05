/* v4.7.1 · pictures with every colour the browser writes. Synthetic data only.
 * You sent "Couldn't capture the visuals." (Screenshot) and "Couldn't build the email: Attempting to parse an unsupported
 * color function "color". Nothing was copied." With "Show FP weight" on, the FP weight columns are tinted with
 * color-mix(), the browser writes that colour as color(srgb …), and html2canvas 1.4.1 (every picture) stopped on it.
 * Checked here, with "Show FP weight" on, on real clicks: Screenshot › Page only, Screenshot › Charts & tables, the email
 * builder's Word and Outlook files; the FP weight cell keeps its tint in the picture; the page itself is not touched;
 * oklch(), lab(), color-mix() in a ::before and in a gradient are pictured too; Dark; with the tick off as before.
 * Run:  node build.mjs && node tests/v471.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v471 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v471-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

(async () => {
  console.log('v4.7.1 — pictures with every colour the browser writes');
  make(TMP, 3000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const open = async (fp) => { const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto","false");localStorage.setItem("of_fp_show",' + JSON.stringify(String(fp)) + ')</script>'); { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(), toasts = []; p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    await p.exposeFunction('__toastSeen', (t) => toasts.push(t)); await p.evaluate(() => { const t = document.getElementById('toast'); let last = ''; new MutationObserver(() => { const x = t.textContent || ''; if (x && x !== last) { last = x; window.__toastSeen(x); } else if (!/show/.test(t.className)) last = ''; }).observe(t, { childList: true, subtree: true, characterData: true, attributes: true }); });
    const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(1300); };
    await go('data'); await p.setInputFiles('#fileIn', path.join(TMP, 'compiled-data-synthetic.xlsx'));
    for (let i = 0; i < 5; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 15000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; }
    await sleep(1200); await go('overview'); return { ctx, p, go, toasts }; };
  const bad = (t) => t.filter((x) => /Couldn.t (capture|build)|unsupported color/i.test(x));

  console.log('\n1. "Show FP weight" on');
  const A = await open(true), p = A.p;
  { const r = await p.evaluate(() => { const td = document.querySelector('td.fpcol'); return { n: document.querySelectorAll('td.fpcol').length, bg: td ? getComputedStyle(td).backgroundColor : '', wrapped: !!(window.__H2C && window.__H2C.wrapped()) }; });
    check('the FP weight columns are shown, tinted with a colour the browser writes as color(srgb …) (what stopped the pictures)', r.n > 0 && /^color\(srgb /.test(r.bg) && r.wrapped, JSON.stringify(r)); }
  { const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }).catch(() => null), p.click('#btnShot').then(() => p.click('#shotQuick'))]);
    await sleep(800); check('Screenshot › Page only (no slicers): the picture is downloaded, no error', !!dl && /\.png$/i.test(dl.suggestedFilename()) && !bad(A.toasts).length, dl ? dl.suggestedFilename() : 'no download · ' + A.toasts.join(' | ')); }
  { await p.click('#btnShot'); await p.click('#shotPick'); await p.waitForSelector('#modalRoot .modal'); await sleep(500);
    await p.evaluate(() => { const a = document.getElementById('spAll'); if (a) a.click(); }); await sleep(300);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), p.click('#modalRoot .modal .btn.pri')]);
    await sleep(800); check('Screenshot › Charts & tables, every visual of the page (where "Couldn\'t capture the visuals." came from): downloaded, no error', !!dl && !bad(A.toasts).length, dl ? dl.suggestedFilename() : 'no download · ' + A.toasts.join(' | ')); }
  { await p.click('#btnEmail'); await p.waitForSelector('#modalRoot .ebmodal', { timeout: 30000 }); await sleep(1500);
    const btn = (label) => p.evaluate((l) => { const x = [...document.querySelectorAll('#modalRoot .ebmodal .mfoot .btn')].find((b) => b.textContent.trim() === l); if (x) x.click(); return !!x; }, label);
    const [dw] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), btn('Download Word')]); await sleep(800);
    const st1 = await p.evaluate(() => (document.getElementById('ebStat') || {}).textContent || '');
    check('the email builder › Download Word: the views are pictured and the file is saved (where "Couldn\'t build the email" came from)', !!dw && /\.docx$/i.test(dw.suggestedFilename()) && !/Couldn.t build/.test(st1) && !bad(A.toasts).length, (dw ? dw.suggestedFilename() : 'no download') + ' · ' + st1);
    const [de] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }).catch(() => null), btn('Open in Outlook (.eml)')]); await sleep(800);
    const st2 = await p.evaluate(() => (document.getElementById('ebStat') || {}).textContent || '');
    check('and › Open in Outlook (.eml): saved, no error', !!de && /\.eml$/i.test(de.suggestedFilename()) && !/Couldn.t build/.test(st2), (de ? de.suggestedFilename() : 'no download') + ' · ' + st2);
    await p.keyboard.press('Escape'); await sleep(600); }
  { const r = await p.evaluate(async () => { const td = document.querySelector('td.fpcol'); td.scrollIntoView({ block: 'center' }); const cs = getComputedStyle(td).backgroundColor, m = /color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/.exec(cs);
      let a = td.parentElement, under = [255, 255, 255]; while (a) { const c = getComputedStyle(a).backgroundColor, q = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c); if (q && (q[4] == null || +q[4] === 1)) { under = [+q[1], +q[2], +q[3]]; break; } a = a.parentElement; }
      const al = m[4] == null ? 1 : +m[4], want = [0, 1, 2].map((i) => Math.round(+m[i + 1] * 255 * al + under[i] * (1 - al)));
      const cv = await html2canvas(td, { scale: 1, logging: false, backgroundColor: 'rgb(' + under.join(',') + ')' }), d = cv.getContext('2d').getImageData(2, 2, 1, 1).data;
      return { want, got: [d[0], d[1], d[2]], inline: td.getAttribute('style') || '', after: getComputedStyle(td).backgroundColor }; });
    check('the FP weight cell keeps its tint in the picture (the same colour, read as rgba)', r.want.every((v, i) => Math.abs(v - r.got[i]) <= 3), JSON.stringify(r.want) + ' vs ' + JSON.stringify(r.got));
    check('the page itself is not touched: the cell has no new style, and still reads color(srgb …)', !r.inline && /^color\(srgb /.test(r.after), r.inline + ' · ' + r.after); }
  { const r = await p.evaluate(async () => { const box = document.createElement('div'); box.id = 'h2cProbe'; box.style.cssText = 'position:absolute;left:0;top:0;width:200px;padding:10px;background:#fff';
      box.innerHTML = '<style>#h2cProbe .a{color:oklch(0.5 0.15 250)}#h2cProbe .b{border:2px solid lab(50% 40 30)}#h2cProbe .c::before{content:"x";background:color-mix(in srgb, red 30%, transparent)}#h2cProbe .d{background-image:linear-gradient(color-mix(in srgb, blue 20%, white), oklab(0.7 0.1 0.1))}#h2cProbe .e{box-shadow:0 0 4px color-mix(in srgb, green 50%, transparent)}</style><span class="a">oklch</span><div class="b">lab</div><div class="c">before</div><div class="d" style="height:20px"></div><div class="e">shadow</div>';
      document.body.appendChild(box); let out; try { const cv = await html2canvas(box, { scale: 1, logging: false }); out = { ok: cv.width > 0, fixed: window.__H2C ? window.__H2C.last() : 0 }; } catch (e) { out = { ok: false, err: e.message }; } box.remove(); return out; });
    check('other colour forms the browser may write are pictured too: oklch(), lab(), oklab(), color-mix() in a ::before, a gradient and a shadow', r.ok && r.fixed >= 5, JSON.stringify(r)); }
  { const r = await p.evaluate(() => window.__H2C ? ({ a: window.__H2C.rgba('color(srgb 1 0 0 / 0.5)'), b: window.__H2C.rgba('color(srgb 0 0.5 1)'), c: window.__H2C.rgba('oklch(0.6279 0.2577 29.23)') }) : {});
    check('colour by colour: color(srgb 1 0 0 / 0.5) → rgba(255, 0, 0, 0.5); color(srgb 0 0.5 1) → rgba(0, 128, 255, 1); oklch red → about rgb(255, 0, 0)', r.a === 'rgba(255, 0, 0, 0.5)' && r.b === 'rgba(0, 128, 255, 1)' && /^rgba\((25[0-5]|24\d), ([0-9]|1\d), ([0-9]|1\d), 1\)$/.test(r.c), JSON.stringify(r)); }
  { await p.evaluate(() => { const s = document.getElementById('optTheme'); s.value = 'dark'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(1500);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }).catch(() => null), p.click('#btnShot').then(() => p.click('#shotQuick'))]); await sleep(800);
    check('Dark theme: Screenshot › Page only works too', !!dl && !bad(A.toasts).length, dl ? dl.suggestedFilename() : A.toasts.join(' | '));
    await p.evaluate(() => { const s = document.getElementById('optTheme'); s.value = 'light'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(800); }
  await A.ctx.close();

  console.log('\n2. "Show FP weight" off, as before');
  const B = await open(false);
  { const r = await B.p.evaluate(() => document.querySelectorAll('td.fpcol').length);
    const [dl] = await Promise.all([B.p.waitForEvent('download', { timeout: 60000 }).catch(() => null), B.p.click('#btnShot').then(() => B.p.click('#shotQuick'))]); await sleep(800);
    check('no FP weight column; Screenshot › Page only works as before', r === 0 && !!dl && !bad(B.toasts).length, dl ? dl.suggestedFilename() : B.toasts.join(' | ')); }
  await B.ctx.close();
  check('no page error or console error', !errs.length, errs.slice(0, 3).join(' | '));
  check('no request left the machine', !reqs.length, reqs.slice(0, 3).join(' | '));
  await b.close();
  console.log(fails ? '\nv471 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv471 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
