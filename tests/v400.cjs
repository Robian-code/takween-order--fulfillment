/* v4.0.0 · compressed backups and dashboard files, every row kept. Synthetic data only.
 * A backup (open and sealed) and a dashboard downloaded with its data are written gzip-compressed; restoring or opening
 * them gives back exactly the same data (the same text, character for character, as dataPayload() before); an older,
 * uncompressed backup still restores; a damaged compressed backup is refused and nothing is replaced.
 * Run:  node build.mjs && node tests/v400.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v400 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib'), crypto = require('crypto');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v400-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ADMIN = 'Zq7#synthetic-admin', VIEW = 'Vw9#synthetic-view';
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const MB = (b) => (b / 1048576).toFixed(2) + ' MB';

(async () => {
  console.log('v4.0.0 — compressed backups and dashboard files, every row kept');
  make(TMP, 9000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  async function open(file) { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
    { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.goto('file://' + (file || APP));
    await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('lgU'), null, { timeout: 120000 }); return { ctx, p }; }
  const go = async (p, pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1200); };
  const modalLoad = async (p) => { for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const load = async (p, f) => { await go(p, 'data'); await p.setInputFiles('#fileIn', path.join(TMP, f)); await modalLoad(p); };
  /* the data as it is saved: its text, its length and a SHA-256 of it, and the counts */
  const fp = (p) => p.evaluate(async () => { const j = JSON.stringify(window.__T2.dataPayload()), S = window.__T.S, h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(j));
    return { len: j.length, h: [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join(''), rows: S.rows.length, sales: S.sales.length, im: S.im ? S.im.items.length : 0, cm: S.cm ? S.cm.items.length : 0 }; });
  const toastText = (p) => p.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  const signIn = async (p, u, pw) => { await p.fill('#lgU', u); await p.fill('#lgP', pw); await p.click('#lgBtn'); await p.waitForFunction(() => window.__T && window.__T.S.ready && (window.__T.S.rows.length > 0), null, { timeout: 120000 }); await sleep(1500); };
  const restore = async (p, file) => { await go(p, 'data'); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#bkRestore')]); await Promise.all([p.waitForNavigation({ timeout: 120000 }), fc.setFiles(file)]);
    await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('lgU'), null, { timeout: 120000 }); await sleep(2500); };

  console.log('\n1. A backup is compressed (sign-in off)');
  const A = await open();
  for (const f of ['compiled-data-synthetic.xlsx', 'actual-sales-synthetic.xlsx', 'item-master-packs-synthetic.csv', 'customer-master-synthetic.csv']) await load(A.p, f);
  const fA = await fp(A.p);
  await go(A.p, 'data'); const note = await A.p.evaluate(() => [...document.querySelectorAll('.note-box')].map((x) => x.textContent).find((t) => /backup is taken/.test(t)) || '');
  check('the Data page says backups and saved files are compressed, every row kept', /compressed: a fraction of the size, with every row kept/.test(note), note.slice(-110));
  const [d1] = await Promise.all([A.p.waitForEvent('download'), A.p.click('#bkNow')]); const BK = path.join(TMP, 'backup.json'); await d1.saveAs(BK); await sleep(600);
  const pl = JSON.parse(fs.readFileSync(BK, 'utf8')), size = fs.statSync(BK).size, before = JSON.stringify(JSON.stringify('x'.repeat(0))) && JSON.stringify({ enc: 0, v: '' }).length;
  const plainLen = Buffer.byteLength(JSON.stringify(JSON.stringify(JSON.parse(zlib.gunzipSync(Buffer.from(pl.data.ct, 'base64')).toString('utf8')))), 'utf8'); /* the same data as an uncompressed backup holds it */
  check('the backup file holds the data gzip-compressed, open (sign-in is off), with its length before compression', pl.data.z === 'gzip' && pl.data.enc === 0 && !('v' in pl.data) && pl.data.n === fA.len, JSON.stringify({ z: pl.data.z, enc: pl.data.enc, n: pl.data.n, len: fA.len }));
  const back = zlib.gunzipSync(Buffer.from(pl.data.ct, 'base64')).toString('utf8');
  check('it is standard gzip: Node\'s own gunzip gives back the dashboard\'s data, character for character', back.length === fA.len && crypto.createHash('sha256').update(back).digest('hex') === fA.h, MB(Buffer.byteLength(back)));
  check('the file is a fraction of the size the uncompressed backup would be (at least 5 times smaller)', plainLen / size >= 5, MB(plainLen) + ' → ' + MB(size) + ' (' + (plainLen / size).toFixed(1) + '×)');
  const tt = await toastText(A.p);
  check('the message gives the size and says the data is compressed, every row kept', /^Backup taken and downloaded \([\d.]+ MB — the data \([\d.]+ MB\) compressed, every row kept\)\.$/.test(tt), tt);
  const kept = await A.p.evaluate(async () => (await window.__T2.bkList()).map((x) => x.data && x.data.z));
  check('the backups kept in this browser are compressed too', kept.length >= 1 && kept[0] === 'gzip', JSON.stringify(kept));

  console.log('\n2. Restoring it gives back every row');
  const R = await open(); await restore(R.p, BK); const fR = await fp(R.p);
  check('restored into a fresh dashboard: the same data, character for character (Daily FC, Dispatch, CDP, Monthly FC, sales, masters)', fR.h === fA.h && fR.len === fA.len, JSON.stringify({ rows: fR.rows, sales: fR.sales, im: fR.im, cm: fR.cm }));
  await go(R.p, 'overview'); await go(R.p, 'rca');
  const ov = await R.p.evaluate(() => document.querySelectorAll('canvas').length);
  check('its pages draw as before', ov > 0, ov + ' charts on the 360° page');
  /* an older, uncompressed backup (the shape v3.0.19 wrote) still restores */
  const old = Object.assign({}, pl, { data: { enc: 0, v: back } }); const OLD = path.join(TMP, 'backup-old.json'); fs.writeFileSync(OLD, JSON.stringify(old));
  const O = await open(); await restore(O.p, OLD); const fO = await fp(O.p);
  check('an older, uncompressed backup still restores, with the same data', fO.h === fA.h, MB(fs.statSync(OLD).size) + ' uncompressed');
  /* a damaged compressed backup is refused before anything is replaced */
  const bad = JSON.parse(JSON.stringify(pl)); const mid = Math.floor(bad.data.ct.length / 2); bad.data.ct = bad.data.ct.slice(0, mid) + (bad.data.ct[mid] === 'A' ? 'B' : 'A') + bad.data.ct.slice(mid + 1);
  const BAD = path.join(TMP, 'backup-damaged.json'); fs.writeFileSync(BAD, JSON.stringify(bad));
  await go(O.p, 'data'); const [fc2] = await Promise.all([O.p.waitForEvent('filechooser'), O.p.click('#bkRestore')]); await fc2.setFiles(BAD); await sleep(3000);
  const tb = await toastText(O.p), fO2 = await fp(O.p);
  check('a damaged compressed backup is refused, and the data in the dashboard stays as it was', /damaged or incomplete, so nothing was restored/.test(tb) && fO2.h === fA.h, tb.slice(0, 80));

  console.log('\n3. A dashboard downloaded with its data, sign-in on');
  await go(A.p, 'data');
  await A.p.click('#btnApp'); await A.p.check('input[name="dlMode"][value="data"]'); await sleep(300);
  await A.p.fill('#dlAu', 'owner'); await A.p.fill('#dlAp', ADMIN); await A.p.fill('#dlAp2', ADMIN); await A.p.fill('.rcp [data-r="u"]', 'viewer1'); await A.p.fill('.rcp [data-r="p"]', VIEW);
  await A.p.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  const t0 = Date.now(); const [d2] = await Promise.all([A.p.waitForEvent('download', { timeout: 120000 }), A.p.click('#modalRoot .btn.pri')]); const ms = Date.now() - t0;
  const HT = path.join(TMP, 'with-data.html'); await d2.saveAs(HT); await sleep(1500);
  const html = fs.readFileSync(HT, 'utf8'), emb = html.match(/<script type="application\/json" id="embedded-data"[^>]*>([\s\S]*?)<\/script>/)[1], epl = JSON.parse(emb);
  const slices = Object.values(epl.scoped || {});
  check('the file holds the data compressed and encrypted (no row in clear), and each limited user\'s slice compressed too', epl.data.z === 'gzip' && epl.data.enc === 1 && epl.data.n === fA.len && slices.length === 1 && slices.every((s) => s.z === 'gzip' && s.enc === 1) && !/Grade-A|compiled-data|Al Noor|Retail/.test(emb), JSON.stringify({ z: epl.data.z, enc: epl.data.enc, n: epl.data.n, len: fA.len, slices: slices.map((s) => [s.z, s.enc, s.n]) }));
  const app = fs.statSync(APP).size, dataPart = fs.statSync(HT).size - app, wasPart = Math.ceil(fA.len / 3) * 4;
  check('the data inside the file is a fraction of what it took before (base64 of the uncompressed ciphertext)', wasPart / dataPart >= 5, MB(wasPart) + ' → ' + MB(dataPart) + ' (' + (wasPart / dataPart).toFixed(1) + '×) · whole file ' + MB(fs.statSync(HT).size) + ' · written in ' + (ms / 1000).toFixed(1) + ' s');
  const F = await open(HT); await signIn(F.p, 'owner', ADMIN); const fF = await fp(F.p);
  check('opened on another computer and signed in: the same data, character for character', fF.h === fA.h, JSON.stringify({ rows: fF.rows, sales: fF.sales }));
  const orvexA = await A.p.evaluate(() => window.__T.S.rows.filter((r) => r.p === 'Orvex').length);
  const V = await open(HT); await signIn(V.p, 'viewer1', VIEW); const vv = await V.p.evaluate(() => { const S = window.__T.S; return { n: S.rows.length, other: S.rows.filter((r) => r.p !== 'Orvex').length }; });
  check('the user limited to Orvex opens only their slice: every Orvex row, nothing else', vv.n === orvexA && vv.other === 0, JSON.stringify(vv) + ' · Orvex rows in the full data ' + orvexA);

  console.log('\n4. A backup with sign-in on');
  await go(F.p, 'data'); const [d3] = await Promise.all([F.p.waitForEvent('download'), F.p.click('#bkNow')]); const BK2 = path.join(TMP, 'backup-sealed.json'); await d3.saveAs(BK2); await sleep(600);
  const pl2 = JSON.parse(fs.readFileSync(BK2, 'utf8'));
  check('the backup is compressed and encrypted (no row in clear)', pl2.data.z === 'gzip' && pl2.data.enc === 1 && !/Grade-A|compiled-data|Al Noor|Retail/.test(JSON.stringify(pl2)) && pl2.users.length === 2, MB(fs.statSync(BK2).size));
  const R2 = await open(); await restore(R2.p, BK2); await signIn(R2.p, 'owner', ADMIN); const fR2 = await fp(R2.p);
  check('restored into a fresh dashboard and signed in: the same data, character for character', fR2.h === fA.h, JSON.stringify({ rows: fR2.rows, sales: fR2.sales }));

  console.log('\n5. Small records keep their earlier shape');
  const small = await A.p.evaluate(async () => { const r = await window.__Z.seal({ a: 1 }, null), big = await window.__Z.seal({ s: 'x'.repeat(70000) }, null); return { small: r, bigZ: big.z, bigOpen: (await window.__Z.open(big, null)).s.length }; });
  check('a short record stays as before (no compression); a long one is compressed and opens to the same text', small.small.enc === 0 && small.small.v === '{"a":1}' && !small.small.z && small.bigZ === 'gzip' && small.bigOpen === 70000, JSON.stringify(small.small));

  check('no console errors, nothing sent anywhere', errs.length === 0 && reqs.length === 0, errs.slice(0, 3).join(' | ') + reqs.slice(0, 2).join(' | '));
  await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' checks passed');
  if (!fails) console.log('v400 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
