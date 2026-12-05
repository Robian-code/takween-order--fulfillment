/* v3.0.10 · major and minor slicers: with a major slicer on, the minor ones left with one value or none are disabled and
 * taken off the bar; the others say how many values remain. Synthetic data only.
 * Run:  node build.mjs && node tests/slicers-v3010.cjs [dist/Order_Fulfillment_Dashboard.html]
 * The init script never touches localStorage (CLAUDE.md, v3.0.6). */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-sl3010-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const MAJOR = ['rg', 'p', 'c', 'ch', 'dp', 's'];

(async () => {
  console.log('v3.0.10 — major and minor slicers');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), errs = [], reqs = [];
  ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
  const go = async (pg) => { await p.evaluate((pg) => document.querySelector('#tabs [data-page="' + pg + '"]').click(), pg); await sleep(1200); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 3; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(700); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  await load([path.join(TMP, 'compiled-data-synthetic.xlsx')]); await load([path.join(TMP, 'item-master-packing-synthetic.csv')]); await load([path.join(TMP, 'customer-master-synthetic.csv')]);
  await go('overview');
  const state = () => p.evaluate(() => [...document.querySelectorAll('.dd[data-dim]')].filter((b) => !b.closest('#page') && b.closest('.sl')).map((b) => { const sl = b.closest('.sl'), btn = b.querySelector('.ddbtn'); return { dim: b.getAttribute('data-dim'), label: btn.querySelector('.dv').textContent, dis: btn.disabled, hidden: getComputedStyle(sl).display === 'none', off: sl.classList.contains('sl-off') }; }));
  // what each minor slicer should offer, worked out here from the rows
  const expect = (sel) => p.evaluate(([sel, MAJOR]) => { const S = window.__T.S, dims = [...document.querySelectorAll('.dd[data-dim]')].filter((b) => !b.closest('#page') && b.closest('.sl')).map((b) => b.getAttribute('data-dim')), out = {};
    dims.filter((d) => MAJOR.indexOf(d) < 0).forEach((d) => { const v = new Set(), tot = new Set(); S.rows.forEach((r) => { if (r[d]) tot.add(r[d]); if (Object.keys(sel).every((k) => k === d || sel[k].indexOf(r[k]) >= 0) && r[d]) v.add(r[d]); }); out[d] = [v.size, tot.size, [...v][0]]; }); return out; }, [sel, MAJOR]);
  const pick = async (dim, val) => { await p.click('.dd[data-dim="' + dim + '"] .ddbtn'); await p.waitForSelector('.ddpop'); await p.check('.ddpop input[value="' + val + '"]'); await sleep(400); await p.mouse.click(5, 5); await sleep(900); };

  console.log('\n1. No major slicer on');
  let st = await state();
  const minors = st.filter((x) => MAJOR.indexOf(x.dim) < 0);
  check('every slicer is on the bar and enabled; minor ones (' + minors.map((x) => x.dim).join(', ') + ') read "All"', st.every((x) => !x.hidden && !x.dis && !x.off) && minors.every((x) => x.label === 'All') && minors.length >= 4, st.length + ' slicers');
  const k0 = await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)));

  // the first major selection (in the data) that leaves at least one minor slicer with a single value
  const [MD, MV] = await p.evaluate(([MAJOR]) => { const S = window.__T.S, dims = [...document.querySelectorAll('.dd[data-dim]')].filter((b) => !b.closest('#page') && b.closest('.sl')).map((b) => b.getAttribute('data-dim')).filter((d) => MAJOR.indexOf(d) < 0);
    for (const md of ['s', 'dp', 'c', 'ch', 'p', 'rg']) { const vals = [...new Set(S.rows.map((r) => r[md]).filter((v) => v && v.charAt(0) !== '('))].sort();
      for (const v of vals) { const R = S.rows.filter((r) => r[md] === v); let one = 0, many = 0; dims.forEach((d) => { const n = new Set(R.map((r) => r[d]).filter(Boolean)).size; if (n <= 1) one++; else many++; }); if (one && many) return [md, v]; } } return ['p', 'Lumora']; }, [MAJOR]);
  console.log('\n2. A major slicer on: ' + MD + ' = ' + MV);
  await pick(MD, MV); st = await state(); let E = await expect({ [MD]: [MV] }); let bad = [], nOff = 0, nNum = 0;
  minors.forEach((m) => { const x = st.find((y) => y.dim === m.dim), e = E[m.dim];
    if (e[0] <= 1) { nOff++; if (!(x.hidden && x.dis && x.off)) bad.push(m.dim + ' should be off'); }
    else if (e[0] < e[1]) { nNum++; if (x.hidden || x.dis || x.label !== 'All · ' + e[0] + ' of ' + e[1]) bad.push(m.dim + ': ' + x.label + ' ≠ ' + e[0] + ' of ' + e[1]); }
    else if (x.hidden || x.dis || x.label !== 'All') bad.push(m.dim + ' changed'); });
  check('each minor slicer matches the rows: one value or none → disabled and off the bar; fewer values → "All · n of N"', bad.length === 0 && nOff > 0 && nNum > 0, nOff + ' taken off, ' + nNum + ' narrowed' + (bad.length ? ' · ' + bad.slice(0, 3).join(' | ') : ''));
  check('the major slicers stay as they are', st.filter((x) => MAJOR.indexOf(x.dim) >= 0).every((x) => !x.hidden && !x.dis));
  const note = await p.evaluate(() => (document.querySelector('.sl-note') || {}).textContent || '');
  check('a line says how many slicers were taken off, and which', new RegExp('^' + nOff + ' slicers? taken off').test(note) && /Show them/.test(note), note.slice(0, 120));
  await p.click('.sl-note button'); await sleep(400); st = await state();
  check('"Show them": they come back greyed and disabled ("Only …" / "None here")', st.filter((x) => x.off).length === nOff && st.filter((x) => x.off).every((x) => !x.hidden && x.dis && /^(Only |None here)/.test(x.label)));
  await p.click('.sl-note button'); await sleep(400); st = await state();
  check('"Hide them" takes them off again', st.filter((x) => x.off).every((x) => x.hidden));
  const k1 = await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.slice().rows)));
  check('the figures are the dashboard\'s own for the selection (this only changes which slicers are offered)', k1 === (await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.filterRows(window.__T.S.f))))));

  console.log('\n3. A minor slicer with its own selection stays; two majors narrow further');
  const nm = minors.find((m) => E[m.dim][0] > 1).dim, nmVal = await p.evaluate(([d, MD, MV]) => { const S = window.__T.S; return S.rows.find((r) => r[MD] === MV && r[d])[d]; }, [nm, MD, MV]);
  await pick(nm, nmVal); st = await state();
  check('the minor slicer you set (' + nm + ') stays, enabled, with your choice', (() => { const x = st.find((y) => y.dim === nm); return x && !x.hidden && !x.dis && x.label.indexOf(nmVal.slice(0, 10)) === 0; })(), nmVal);
  const MD2 = MD === 'ch' ? 'dp' : 'ch', ch = await p.evaluate(([MD, MV, nm, nmVal, MD2]) => window.__T.S.rows.find((r) => r[MD] === MV && r[nm] === nmVal && r[MD2] && r[MD2].charAt(0) !== '(')[MD2], [MD, MV, nm, nmVal, MD2]);
  await pick(MD2, ch); st = await state(); const sel2 = { [MD]: [MV], [MD2]: [ch] }; sel2[nm] = [nmVal]; E = await expect(sel2); bad = [];
  minors.forEach((m) => { if (m.dim === nm) return; const x = st.find((y) => y.dim === m.dim), e = E[m.dim]; if ((e[0] <= 1) !== x.off) bad.push(m.dim + ' ' + e[0] + ' values, off=' + x.off); });
  check('with two majors and that slicer on, every other minor slicer follows all three', bad.length === 0, bad.slice(0, 3).join(' | '));

  console.log('\n4. Cleared');
  await p.evaluate(() => { document.querySelectorAll('#chips .chip button, #chips [data-chip]').forEach(() => {}); });
  for (const d of [MD2, nm, MD]) { await p.click('.dd[data-dim="' + d + '"] .ddbtn'); await p.waitForSelector('.ddpop'); await p.click('.ddpop [data-a="clear"]'); await sleep(300); await p.mouse.click(5, 5); await sleep(700); }
  st = await state();
  check('with no major slicer on, every slicer is back, enabled, reading "All", and the line is gone', st.every((x) => !x.hidden && !x.dis && !x.off) && minors.every((m) => st.find((y) => y.dim === m.dim).label === 'All') && !(await p.$('.sl-note')));
  check('the figures are back to the whole data', (await p.evaluate(() => JSON.stringify(window.__T.agg(window.__T.S.rows)))) === k0);

  console.log('\n5. Phone width, errors, requests');
  await pick('p', 'Lumora'); await p.setViewportSize({ width: 375, height: 800 }); await sleep(900);
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('at 375 px the page does not scroll sideways', ov.sw <= ov.cw + 1, ov.sw + ' ≤ ' + ov.cw);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
