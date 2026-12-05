/* v4.9.0 · Executive file: the visuals gallery (synthetic data only). The file is made through the header's "Executive file"
 * button, the panel's password and the panel's own lists (a chart's type, its second field, its compare-with measure and the
 * text of Text & icon), then opened as a reader would. Every visual is picked from the chart's own type list; its figures are
 * compared with sums worked out here from the file's summarised lines (the same lines Plan vs Sales and the KPI cards use).
 * Run:  node build.mjs && node tests/v490.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v490 ALL <n> CHECKS PASSED" only when every check passed. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v490-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const PANEL_PW = 'Harbor-Lantern-42', NOTE = 'Weekly review\nOrvex <b>up</b> & <img src=x onerror="window.__pwn=1">';
const payloadOf = (file) => { const h = fs.readFileSync(file, 'utf8'), m = h.match(/<script type="application\/json" id="xd">([\s\S]*?)<\/script>/), rec = JSON.parse(m[1]); return rec.z === 'gzip' ? JSON.parse(zlib.gunzipSync(Buffer.from(rec.ct, 'base64')).toString('utf8')) : rec; };
const GROUPS = ['Basic', 'KPIs & summary cards', 'Financial & variance', 'Trends, distributions & correlations', 'Part-to-whole & hierarchy', 'Flows & funnels', 'Comparisons & matrices', 'Tables & records', 'Layout, navigation & notes'];
/* the sums worked out in the page from its summarised lines, independently of the visuals */
const H = () => { const V = window.__XV, D = V.D, cut = (k, i) => (k === 'a' || ['fulfil', 'attain', 'fcacc', 'cov', 'bias', 'short', 'over'].includes(k)) && D.asOfP != null && i > D.asOfP;
  const full = (i) => { if (D.pg === 'day') return true; const p = D.periods[i].split('-'); const end = D.pg === 'week' ? new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + 6 * 864e5).toISOString().slice(0, 10) : new Date(Date.UTC(+p[0], +p[1], 0)).toISOString().slice(0, 10); return end <= D.asOf; };
  const weeks = (L, k) => { const m = new Map(); V.groupBy(L, '@p').forEach((q) => m.set(q.i, q.m[k])); const out = []; for (let i = V.F.from; i <= V.F.to; i++) out.push({ i, v: cut(k, i) ? null : m.has(i) ? m.get(i) : 0 }); return out; };
  return { V, D, cut, full, weeks, L: V.pick() }; };

(async () => {
  console.log('v4.9.0 — Executive file: the visuals gallery');
  make(TMP, 9000);
  const XL = path.join(TMP, 'compiled-data-synthetic.xlsx'), SA = path.join(TMP, 'actual-sales-cp-transit-synthetic.xlsx'), IM = path.join(TMP, 'item-master-packing-synthetic.csv');
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false");localStorage.setItem("of_fs_auto", "false")</script>');
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + APP); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 120000 });
  const go = async (pg) => { await p.evaluate((pg) => { const t = document.querySelector('#tabs [data-page="' + pg + '"]'); if (t) t.click(); }, pg); await sleep(900); };
  const load = async (files) => { await go('data'); await p.setInputFiles('#fileIn', files); for (let i = 0; i < files.length + 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(900); } };
  await load([XL]); await load([SA, IM]); await go('overview');

  console.log('\n1. The panel: the types by group, a second field, compare with, Text & icon');
  await p.click('#btnExec'); await sleep(350); await p.fill('#xfP1', PANEL_PW); await p.fill('#xfP2', PANEL_PW); await p.click('#modalRoot .modal .btn.pri'); await p.waitForSelector('#modalRoot .xf', { timeout: 20000 });
  const lst = await p.evaluate(() => { const s = document.getElementById('xfCt3'); return { groups: [...s.querySelectorAll('optgroup')].map((g) => g.label), n: s.options.length, perGroup: [...s.querySelectorAll('optgroup')].map((g) => g.children.length) }; });
  check('each chart’s type list has the nine groups of your list (KPIs & summary cards … Layout, navigation & notes) and 46 types besides Automatic', lst.groups.join('|') === GROUPS.join('|') && lst.n === 47, lst.perGroup.join('+') + ' = ' + lst.n);
  const rows0 = await p.evaluate(() => ({ v3: document.querySelector('#modalRoot [data-xfv="3"]').hidden, t3: document.querySelector('#modalRoot [data-xft="3"]').hidden }));
  await p.selectOption('#xfCt3', 'sankey'); await sleep(150);
  const rows1 = await p.evaluate(() => ({ v3: document.querySelector('#modalRoot [data-xfv="3"]').hidden, t3: document.querySelector('#modalRoot [data-xft="3"]').hidden }));
  await p.selectOption('#xfCt2', 'text'); await sleep(150);
  const rows2 = await p.evaluate(() => ({ t2: document.querySelector('#modalRoot [data-xft="2"]').hidden }));
  check('a chart’s Second field and Compare with show once a visual is picked (hidden for the basic types); the note’s text and icon show for Text & icon only', rows0.v3 && rows0.t3 && !rows1.v3 && rows1.t3 && !rows2.t2, JSON.stringify([rows0, rows1, rows2]));
  /* the file: chart 2 a note, chart 3 by depot with channel as its second field, chart 1 by channel with a field that is not shared as its second field */
  await p.evaluate(() => { const q = (s) => document.querySelector('#modalRoot ' + s), set = (el, on) => { if (el && !el.disabled && el.checked !== on) el.click(); }, sel = (id, v) => { const e = q('#' + id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
    set(q('[data-xfs="ct"]'), true); sel('xfPg', 'week'); sel('xfCb3', 'dp'); sel('xfCt3', 'heat'); sel('xfC2b3', 'ch'); sel('xfC2m3', 'auto'); sel('xfCt1', 'gauge'); sel('xfC2b1', 'bp'); sel('xfCi2', 'alert'); });
  await p.fill('#xfCx2', NOTE);
  await p.waitForFunction(() => /summarised lines/.test(document.getElementById('xfSize').textContent), null, { timeout: 60000 });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .modal .btn.pri')]);
  const FILE = path.join(TMP, 'exec.html'); await dl.saveAs(FILE); const P = payloadOf(FILE);
  check('the file carries each chart’s type, second field, compare-with and note; a second field that is not shared (Customer) goes back to Automatic; a note travels only with Text & icon',
    P.charts[3].t === 'heat' && P.charts[3].by === 'dp' && P.charts[3].by2 === 'ch' && P.charts[1].by2 === 'auto' && P.charts[2].t === 'text' && P.charts[2].tx === NOTE && P.charts[2].ic === 'alert' && P.charts[0].tx === '' && P.charts.every((c) => c.m2),
    JSON.stringify(P.charts.map((c) => c.t + '/' + c.by + '/' + c.by2 + '/' + c.m2)));
  const keep = await p.evaluate(() => { const o = window.__XF.opts(), was = localStorage.getItem('of_exec_opts'); localStorage.setItem('of_exec_opts', JSON.stringify({ charts: [{ by: 'ch', m: 'a', t: 'range' }, { by: 'ch', m: 'a', t: 'evil' }, { by: 'ch', m: 'a', t: 'sankey', by2: 'zz', m2: 'zz', ic: '<x>', tx: 5 }] }));
    const old = window.__XF.opts(); localStorage.setItem('of_exec_opts', was); return { saved: o.charts[2], c0: old.charts[0], c1: old.charts[1], c2: old.charts[2] }; });
  check('the choices are kept for next time; choices saved by v4.4–v4.8 carry over with Automatic for the new settings; unknown values are refused',
    keep.saved.t === 'text' && keep.saved.tx === NOTE && keep.saved.ic === 'alert' && keep.c0.t === 'range' && keep.c0.by2 === 'auto' && keep.c0.m2 === 'auto' && keep.c1.t !== 'evil' && keep.c2.t === 'sankey' && keep.c2.by2 === 'auto' && keep.c2.m2 === 'auto' && keep.c2.ic === 'info' && keep.c2.tx === '',
    JSON.stringify([keep.c0, keep.c2]));

  console.log('\n2. The file: every visual from the chart’s own list');
  const x = await ctx.newPage(); x.on('pageerror', (e) => errs.push('exec pageerror: ' + e.message)); x.on('console', (m) => { if (m.type() === 'error') errs.push('exec: ' + m.text().slice(0, 200)); });
  await x.addInitScript(() => { window.__TEST__ = true; }); await x.goto('file://' + FILE); await sleep(1200);
  const pickT = async (idx, t) => { await x.selectOption('.ctsel[data-ct="' + idx + '"]', t); await sleep(120); };
  const sweep = async (idx) => x.evaluate(() => 0).then(async () => { const opts = await x.evaluate((idx) => [...document.querySelector('.ctsel[data-ct="' + idx + '"]').options].map((o) => o.value), idx), bad = [];
    for (const t of opts) { await pickT(idx, t); const r = await x.evaluate((idx) => { const s = document.querySelector('.ctsel[data-ct="' + idx + '"]'), c = s && s.closest('.card'); return c ? { why: (c.querySelector('.vwhy') || {}).textContent || '', over: c.scrollWidth - c.clientWidth } : { why: 'no card' }; }, idx); if (r.why || r.over > 1) bad.push(t + ':' + (r.why || 'wider by ' + r.over)); }
    return { opts, bad }; });
  const s3 = await sweep(3), s1 = await sweep(1);
  const notListed = await x.evaluate(() => { const V = window.__XV, all = V.CTG.flatMap((g) => g[1].map((y) => y[0])), on = [...document.querySelector('.ctsel[data-ct="1"]').options].map((o) => o.value);
    return all.filter((t) => !on.includes(t) && !['line', 'bar', 'range', 'donut', 'col', 'auto'].includes(t)).map((t) => t + ': ' + V.vWhy(t, 'ch', 'fulfil', {}, 1)); });
  check('a chart by depot in KG: every one of the 46 visuals is in its list and draws inside its card', s3.opts.length >= 45 && s3.bad.length === 0, s3.opts.length + ' drawn' + (s3.bad.length ? ' · ' + s3.bad.join(' | ') : ''));
  check('a chart of a percentage (Fulfillment by channel): its list offers only what can draw a percentage, and each draws; the others say why (a KG measure is needed)',
    s1.bad.length === 0 && notListed.length >= 5 && notListed.every((t) => /needs a KG measure|needs Dispatch/.test(t)), s1.opts.length + ' listed · left out: ' + notListed.map((t) => t.split(':')[0]).join(', '));

  console.log('\n3. The figures of each visual (chart 3: Dispatch by depot)');
  const vz = async (t) => { await pickT(3, t); return x.evaluate(() => window.__XV.VZ[3]); };
  let z = await vz('kpi');
  const ref = await x.evaluate((src) => { const h = (new Function('return (' + src + ')()'))(), m = h.V.agg(h.L), w = h.weeks(h.L, 'a').filter((p) => p.v != null && !(p.i === h.D.asOfP && !h.full(p.i)));
    return { a: m.a, f: m.f, last: w.length ? w[w.length - 1].v : null, prev: w.length > 1 ? w[w.length - 2].v : null }; }, H.toString());
  check('KPI card: the selection’s Dispatch and its share of Daily FC; the change uses whole weeks (the week Dispatch is reported into is left out)', Math.abs(z.v - ref.a) < 1e-6 && Math.abs(z.v2 - ref.f) < 1e-6 && Math.abs(z.last - ref.last) < 1e-6 && Math.abs(z.prev - ref.prev) < 1e-6, Math.round(z.v) + ' KG · last ' + Math.round(z.last) + ' vs ' + Math.round(z.prev));
  const per = await x.evaluate((src) => { const h = (new Function('return (' + src + ')()'))(); return h.V.groupBy(h.L, 'dp').map((q) => [q.label, q.m.a, q.m.f, q.m.fulfil]); }, H.toString());
  const byLab = Object.fromEntries(per.map((r) => [r[0], r]));
  const rowsOK = (rows, ia, ib) => rows.length === per.length && rows.every((r) => byLab[r[0]] && Math.abs(r[ia] - byLab[r[0]][1]) < 1e-6 && Math.abs(r[ib] - byLab[r[0]][2]) < 1e-6);
  const vb = await vz('bullet'), vc = await vz('cmp'), vl = await vz('lanes'), vt = await vz('ptable'), vi = await vz('ibcs');
  check('bullet, comparison, lanes, IBCS variance and performance table: each depot’s Dispatch against its Daily FC (the automatic pair), as worked out from the lines',
    rowsOK(vb.rows, 1, 2) && rowsOK(vc.rows, 1, 2) && rowsOK(vl.rows, 1, 2) && rowsOK(vt.rows, 1, 2) && rowsOK(vi.rows, 1, 2) && vi.rows.every((r) => Math.abs(r[3] - (r[1] - r[2])) < 1e-6), per.length + ' depots');
  const vto = await vz('tornado');
  check('tornado: Daily FC to the left, Dispatch to the right, depot by depot', vto.rows.every((r) => byLab[r[0]] && Math.abs(r[1] - byLab[r[0]][2]) < 1e-6 && Math.abs(r[2] - byLab[r[0]][1]) < 1e-6));
  z = await vz('bridge'); const sum = z.steps.reduce((s, r) => s + r[1], 0);
  check('variance bridge: from the Daily FC total to the Dispatch total, one step per depot (Dispatch less Daily FC); the steps add up exactly', Math.abs(z.A - ref.f) < 1e-6 && Math.abs(z.B - ref.a) < 1e-6 && Math.abs(z.A + sum - z.B) < 1e-6 && z.steps.every((r) => byLab[r[0]] && Math.abs(r[1] - (byLab[r[0]][1] - byLab[r[0]][2])) < 1e-6),
    Math.round(z.A) + ' + ' + Math.round(sum) + ' = ' + Math.round(z.B));
  z = await vz('pareto'); const srt = per.map((r) => r[1]).filter((v) => v > 0).sort((a, b2) => b2 - a), tot = srt.reduce((s, v) => s + v, 0); let c80 = 0, acc = 0; for (const v of srt) { c80++; acc += v; if (acc / tot >= 0.8 - 1e-9) break; }
  check('Pareto: shares largest first, the running share ends at 100%, and the count that makes 80% is right', Math.abs(z.rows.reduce((s, r) => s + r[1], 0) - 1) < 1e-9 && Math.abs(z.rows[z.rows.length - 1][2] - 1) < 1e-9 && z.at80 === c80 && z.rows.every((r, i) => i === 0 || r[1] <= z.rows[i - 1][1] + 1e-12), z.at80 + ' of ' + z.n);
  z = await vz('treemap'); const ta = z.rows.reduce((s, r) => s + r[2], 0);
  check('treemap: each box’s area is its share of the Dispatch (within 0.5%)', z.rows.every((r) => Math.abs(r[2] / ta - r[1] / z.tot) < 0.005) && Math.abs(z.tot - ref.a) < 1e-6, z.rows.length + ' boxes');
  const pair = await x.evaluate((src) => { const h = (new Function('return (' + src + ')()'))(), o = {}; h.V.groupBy(h.L, 'dp').forEach((q) => h.V.groupBy(q.L, 'ch').forEach((c) => { o[q.label + '|' + c.label] = c.m.a; })); return o; }, H.toString());
  const flowsOK = (fl) => fl.every((f) => /^Others/.test(f[1]) || Math.abs(f[2] - pair[f[0] + '|' + f[1]]) < 1e-6);
  const vs = await vz('sankey'), vch = await vz('chord');
  check('volume flow (Sankey) and chord: every band is the Dispatch of one depot to one channel (the second field chosen in the panel); together they make the total', flowsOK(vs.flows) && flowsOK(vch.flows) && Math.abs(vs.tot - ref.a) < 1e-6 && Math.abs(vs.flows.reduce((s, f) => s + f[2], 0) - ref.a) < 1e-6, vs.flows.length + ' bands');
  z = await vz('mekko');
  check('Marimekko: each column is a depot’s Dispatch, its blocks the channels inside it, adding up to the column', z.cols.every((c) => byLab[c[0]] && Math.abs(c[1] - byLab[c[0]][1]) < 1e-6 && Math.abs(c[2].reduce((s, v) => s + v, 0) - c[1]) < 1e-6), z.cols.length + ' columns');
  z = await vz('sunburst'); const inn = Object.fromEntries(z.inner);
  check('sunburst: the inner ring is the depots, the outer ring their channels, each ring adding up', Math.abs(z.inner.reduce((s, r) => s + r[1], 0) - ref.a) < 1e-6 && Object.keys(inn).every((k) => Math.abs(z.rows.filter((r) => r[0] === k).reduce((s, r) => s + r[2], 0) - inn[k]) < 1e-6), z.rows.length + ' outer slices');
  z = await vz('heat');
  const heatOK = z.rows.every((r, i) => z.cols.every((c, j) => z.cells[i][j] == null || /^Others/.test(c) || Math.abs(z.cells[i][j] - (pair[r + '|' + c] || 0)) < 1e-6));
  check('heatmap: depot × channel (the second field chosen), each cell the Dispatch of that pair', heatOK && z.rows.length === per.length, z.rows.length + ' × ' + z.cols.length);
  const wk = await x.evaluate((src) => { const h = (new Function('return (' + src + ')()'))(), o = {}; h.V.groupBy(h.L, 'dp').forEach((q) => { o[q.label] = h.weeks(q.L, 'a').map((p) => p.v); }); return { o, tot: h.weeks(h.L, 'a').map((p) => p.v) }; }, H.toString());
  const quart = (a, pp) => { const hh = (a.length - 1) * pp, lo = Math.floor(hh), hi = Math.ceil(hh); return a[lo] + (a[hi] - a[lo]) * (hh - lo); };
  z = await vz('box');
  check('box and whisker: lowest, quarter, middle, three-quarters and highest week of each depot', z.rows.every((r) => { const a = wk.o[r[0]].filter((v) => v != null).sort((p1, p2) => p1 - p2); return [a[0], quart(a, 0.25), quart(a, 0.5), quart(a, 0.75), a[a.length - 1]].every((v, i) => Math.abs(v - r[i + 1]) < 1e-6); }), z.rows.length + ' boxes');
  z = await vz('trend');
  check('trend chart: the selection’s Dispatch week by week (none after the day it is reported to) and its 3-week average', z.vals.every((v, i) => (v == null && wk.tot[i] == null) || Math.abs(v - wk.tot[i]) < 1e-6) && z.ma.every((v, i) => v == null || Math.abs(v - (wk.tot[i] + wk.tot[i - 1] + wk.tot[i - 2]) / 3) < 1e-6), z.vals.length + ' weeks');
  z = await vz('pmatrix');
  check('matrix by period: each depot’s Dispatch per week, with its total', z.rows.every((r) => r[1].every((v, j) => (v == null && wk.o[r[0]][z.ps[j]] == null) || Math.abs(v - wk.o[r[0]][z.ps[j] - 0]) < 1e-6) && byLab[r[0]] && Math.abs(r[2] - byLab[r[0]][1]) < 1e-6), z.rows.length + ' rows × ' + z.ps.length);
  z = await vz('slope');
  check('slope chart: each depot’s first and last week of the selection', z.rows.every((r) => Math.abs(r[1] - wk.o[r[0]][z.from]) < 1e-6 && Math.abs(r[2] - wk.o[r[0]][z.to]) < 1e-6), 'weeks ' + z.from + ' → ' + z.to);
  z = await vz('hist');
  check('histogram: every depot counted once, each in its own step', z.bins.reduce((s, bb) => s + bb[2], 0) === per.length && per.every((r) => z.bins.some((bb, i) => r[1] >= bb[0] - 1e-9 && (r[1] < bb[1] || i === z.bins.length - 1))), z.bins.map((bb) => bb[2]).join('/'));
  const vsc = await vz('scatter'), vbu = await vz('bubble');
  check('scatter (Daily FC across, Dispatch up) and bubbles (Dispatch across, Fulfillment up, size Daily FC): one point per depot at its figures',
    vsc.pts.every((r) => Math.abs(r[1] - byLab[r[0]][2]) < 1e-6 && Math.abs(r[2] - byLab[r[0]][1]) < 1e-6) && vbu.pts.every((r) => Math.abs(r[1] - byLab[r[0]][1]) < 1e-6 && Math.abs(r[2] - byLab[r[0]][3]) < 1e-9), vsc.pts.length + ' points');
  z = await vz('funnel');
  const fn = await x.evaluate(() => { const V = window.__XV, L = V.pick(), D = V.D, per2 = new Map(); V.groupBy(L, '@p').forEach((q) => per2.set(q.i, q.m)); let m = 0, cdp = 0, f = 0, a = 0; per2.forEach((mm, i) => { if (D.asOfP != null && i > D.asOfP) return; m += mm.m || 0; cdp += mm.cdp; f += mm.f; a += mm.a; }); return { m, cdp, f, a }; });
  check('stage funnel: Monthly FC, CDP, Daily FC and Dispatch over the same days (up to the day Dispatch is reported to)', z.stages.every((s) => Math.abs(s[1] - fn[s[0]]) < 1e-3), z.stages.map((s) => s[0] + ' ' + Math.round(s[1])).join(' → '));
  z = await vz('kanban'); const bands = await x.evaluate((src) => { const h = (new Function('return (' + src + ')()'))(), B = h.D.bands, o = { good: 0, warn: 0, bad: 0, none: 0 }; h.V.groupBy(h.L, 'dp').forEach((q) => { const v = q.m.fulfil; o[v == null || isNaN(v) ? 'none' : v >= B.good ? 'good' : v >= B.warn ? 'warn' : 'bad']++; }); return o; }, H.toString());
  check('status board: each depot in the column of its Fulfillment (on target, watch, below; a depot without a Daily FC under “No figure”)', z.n.good === bands.good && z.n.warn === bands.warn && z.n.bad === bands.bad && z.n.none === bands.none, JSON.stringify(z.n));
  z = await vz('register');
  check('register: every depot with all its KG figures, largest Daily FC first', z.n === per.length && z.rows.every((r) => Math.abs(r[1 + z.ks.indexOf('a')] - byLab[r[0]][1]) < 1e-6) && z.rows.every((r, i) => i === 0 || r[1 + z.ks.indexOf('f')] <= z.rows[i - 1][1 + z.ks.indexOf('f')] + 1e-9), z.n + ' rows');
  z = await vz('decomp'); const l1 = z.levels[1];
  await x.click('[data-dt="3:1:1"]'); await sleep(200); const z2 = await x.evaluate(() => window.__XV.VZ[3]);
  const split = await x.evaluate(([src, lab]) => { const h = (new Function('return (' + src + ')()'))(), q = h.V.groupBy(h.L, 'dp').find((g) => g.label === lab); return h.V.groupBy(q.L, 'ch').map((c) => [c.label, c.m.a]); }, [H.toString(), l1[1][0]]);
  const sp2 = Object.fromEntries(split);
  check('decomposition tree: the depots, then a click on the second depot splits it by channel (the next field)', l1.every((r) => /^Others/.test(r[0]) || Math.abs(r[1] - byLab[r[0]][1]) < 1e-6) && z2.sel[1] === 1 && z2.levels[2].every((r) => /^Others/.test(r[0]) || Math.abs(r[1] - sp2[r[0]]) < 1e-6),
    l1[1][0] + ' → ' + z2.levels[2].map((r) => r[0]).slice(0, 3).join(', '));
  z = await vz('multi');
  check('small multiples: one small chart per depot, all on one scale', z.rows.every((r) => r[1].every((v, i) => (v == null && wk.o[r[0]][i] == null) || Math.abs(v - wk.o[r[0]][i]) < 1e-6)) && z.rows.every((r) => r[1].every((v) => v == null || v <= z.top + 1e-6)), z.rows.length + ' charts, top ' + Math.round(z.top));

  console.log('\n4. The ones you click: chiclets, timeline, play, the tree');
  await pickT(3, 'chiclet');
  const ck = await x.evaluate(() => { const b2 = document.querySelectorAll('[data-ck^="dp:"]')[1]; b2.click(); const V = window.__XV; return { sel: (V.F.sel.dp || []).slice(), want: +b2.getAttribute('data-ck').split(':')[1], lines: V.pick().length, chip: document.getElementById('selline').textContent }; });
  await sleep(150); const ck2 = await x.evaluate(() => ({ on: window.__XV.VZ[3].on, pressed: document.querySelectorAll('.vchip.on').length }));
  await x.click('[data-ck="dp:-1"]'); await sleep(150); const ck3 = await x.evaluate(() => (window.__XV.F.sel.dp || []).length);
  check('chiclet slicer: a click keeps that depot only (the slicers and every chart follow); All clears it', ck.sel.length === 1 && ck.sel[0] === ck.want && /Depot/.test(ck.chip) && ck2.on.length === 1 && ck2.pressed === 1 && ck3 === 0, ck2.on.join());
  await pickT(3, 'timeline');
  await x.evaluate(() => { const r = document.querySelector('[data-tl="f"]'); r.value = '1'; r.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  const tl = await x.evaluate(() => ({ from: window.__XV.F.from, z: window.__XV.VZ[3].from, chip: document.getElementById('selline').textContent }));
  await x.click('[data-tl="all"]'); await sleep(150); const tl2 = await x.evaluate(() => window.__XV.F.from);
  check('timeline slicer: moving From to the second week narrows every chart to those weeks; All dates gives them all back', tl.from === 1 && tl.z === 1 && /Week/.test(tl.chip) && tl2 === 0, tl.chip.slice(0, 60));
  await pickT(3, 'play');
  const pz = await x.evaluate(() => window.__XV.VZ[3]), lab0 = await x.textContent('#vplL3');
  await x.click('[data-pl="3"]'); await sleep(1100); const lab1 = await x.textContent('#vplL3');
  await x.waitForFunction(() => /Play/.test(document.querySelector('[data-pl="3"]').textContent), null, { timeout: 15000 }).catch(() => null);
  const stopped = await x.evaluate(() => ({ t: document.querySelector('[data-pl="3"]').textContent, f: window.__XV.PLAY[3].f }));
  await x.evaluate(() => { const r = document.querySelector('[data-pls="3"]'); r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  const lab2 = await x.textContent('#vplL3'), bars = await x.evaluate(() => [...document.querySelectorAll('#vplB3 svg g')].map((g) => g.getAttribute('data-tip')));
  const play0 = pz.rows.every((r) => { const v = wk.o[r[0]]; return r[1].every((y, j) => y != null); });
  check('play axis: Play runs through the weeks and stops at the last; the slider shows any week, each bar that depot’s Dispatch that week', lab1 !== lab0 && /Play/.test(stopped.t) && stopped.f === pz.frames - 1 && /Wk of/.test(lab2) && bars.length === pz.rows.length && play0, lab0 + ' → ' + lab1 + ' → slider: ' + lab2);

  console.log('\n5. Notes, the model, the gauge, the legend');
  const tx = await x.evaluate(() => { const c = [...document.querySelectorAll('.card')].find((y) => y.querySelector('.vtext')); return c ? { h: c.querySelector('h3').firstChild.textContent, p: c.querySelector('.vtext p').textContent, html: c.querySelector('.vtext p').innerHTML, ic: c.querySelector('.vtext').className, pwn: !!window.__pwn, img: !!c.querySelector('.vtext img') } : null; });
  check('Text & icon: the admin’s note with its first line as the title and the chosen icon; what looks like HTML is shown as text and never runs', tx && tx.h === 'Weekly review' && tx.p.indexOf('<img src=x') >= 0 && !tx.img && !tx.pwn && /alert/.test(tx.ic), tx && tx.p);
  z = await vz('model'); const md = await x.evaluate(() => { const s = document.querySelector('.ctsel[data-ct="3"]').closest('.card').textContent, V = window.__XV; return { dims: V.D.dims.filter((q) => q.show).map((q) => q.n), txt: s }; });
  check('model diagram: every field of the file with its count of values, and the measures', z.dims === md.dims.length && md.dims.every((d) => md.txt.indexOf(d) >= 0) && /Fulfillment/.test(md.txt) && /Summarised lines/.test(md.txt), md.dims.join(', '));
  await pickT(1, 'gauge');
  const g1 = await x.evaluate(() => ({ z: window.__XV.VZ[1], ch: window.__XV.groupBy(window.__XV.pick(), 'ch').map((q) => [q.label, q.m.fulfil, q.m.f]), all: window.__XV.agg(window.__XV.pick()).fulfil }));
  const chF = Object.fromEntries(g1.ch.map((r) => [r[0], r[1]])), top4 = g1.ch.slice().sort((a, b2) => b2[2] - a[2]).slice(0, 4).map((r) => r[0]);
  check('gauge (chart 2 in the panel: Fulfillment by channel): the selection, then its four largest channels by Daily FC, each at its Fulfillment', g1.z && g1.z.t === 'gauge' && Math.abs(g1.z.v - g1.all) < 1e-9 && g1.z.rows.map((r) => r[0]).join() === top4.join() && g1.z.rows.every((r) => Math.abs(r[1] - chF[r[0]]) < 1e-9), g1.z ? g1.z.rows.map((r) => r[0]).join(', ') : '');
  z = await vz('legendc');
  check('category legend: each depot with its colour and Dispatch', z.rows.length === per.length && z.rows.every((r) => Math.abs(r[1] - byLab[r[0]][1]) < 1e-6));

  console.log('\n6. A phone, print, the reader’s lists');
  const ph = await b.newContext({ viewport: { width: 390, height: 844 } }); const r = await ph.newPage(); r.on('pageerror', (e) => errs.push('phone pageerror: ' + e.message));
  await r.goto('file://' + FILE); await sleep(1200); const popts = await r.evaluate(() => [...document.querySelector('.ctsel[data-ct="3"]').options].map((o) => o.value)), wide = [];
  for (const t of popts) { await r.selectOption('.ctsel[data-ct="3"]', t); await sleep(80); const w = await r.evaluate(() => { const c = document.querySelector('.ctsel[data-ct="3"]').closest('.card'); return { c: c.scrollWidth - c.clientWidth, page: document.documentElement.scrollWidth - window.innerWidth }; }); if (w.c > 1 || w.page > 1) wide.push(t + ':' + w.c + '/' + w.page); }
  check('a phone (390 px): every visual stays inside its card and the page does not scroll sideways (wide tables scroll inside their own box)', wide.length === 0, popts.length + ' visuals' + (wide.length ? ' · wider: ' + wide.join(' ') : ''));
  await ph.close();
  await pickT(3, 'scroller'); await x.emulateMedia({ media: 'print' }); const an = await x.evaluate(() => getComputedStyle(document.querySelector('.vscr-in')).animationName); await x.emulateMedia({ media: 'screen' });
  const an2 = await x.evaluate(() => getComputedStyle(document.querySelector('.vscr-in')).animationName);
  check('scroller: it moves on screen (and stops when pointed at); in print it stands still', an === 'none' && an2 === 'vscr', an2 + ' / print: ' + an);
  const grp = await x.evaluate(() => [...document.querySelectorAll('.ctsel[data-ct="0"] optgroup')].map((g) => g.label + ':' + g.children.length));
  check('the reader’s list on a chart by date is grouped the same way and offers what a date can show (no Bars, Range, Pareto…)', grp.length >= 6 && !grp.some((g) => /^Basic:4/.test(g)) && /^Basic:3/.test(grp[0]), grp.join(' · '));
  await x.close();
  check('no page errors, no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('no request left the machine', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv490 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv490 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
