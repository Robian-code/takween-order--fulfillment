/* v3.0.2 · "Remember my password on this computer" on the sign-in screen (synthetic data only).
 * Run:  node build.mjs && node tests/remember-v302.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Everything through the real screens: the dashboard is protected through the download dialog (an Admin and a user limited
 * to Orvex), then people sign in, sign out, reopen the page, change a password and forget the saved one.
 * It checks what is kept (encrypted, under a key that cannot be read out), where (this browser only: not in the file, a
 * shared copy or a backup) and that a saved password that stops working is forgotten. Nothing leaves the machine. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const { make } = require('../tools/make-test-data.cjs');
const APP = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-rem-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), OPT = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };
const ready = (p) => p.waitForFunction(() => (window.__T && document.getElementById('loading').classList.contains('hidden')) || document.querySelector('#loginRoot .login'), null, { timeout: 60000 });
const ADMIN = 'Admin#2026x', VIEW = 'Viewer#2026';
(async () => {
  make(TMP, 15000); const XL = path.join(TMP, 'compiled-data-synthetic.xlsx');
  const ctx = await chromium.launchPersistentContext(path.join(TMP, 'profile'), Object.assign({ viewport: { width: 1280, height: 860 }, acceptDownloads: true }, OPT)), p = ctx.pages()[0] || await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('dialog', (d) => d.accept());
  await p.addInitScript(() => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); } catch (e) {} });
  await p.goto('file://' + APP); await ready(p);
  console.log('v3.0.2 — remember my password on this computer');
  await p.click('#tabs [data-page="data"]'); await sleep(500); await p.setInputFiles('#fileIn', [XL]);
  for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); if (!(await p.$('#modalRoot .modal'))) break; }
  await sleep(1500);
  await p.click('#btnApp'); await p.check('input[name="dlMode"][value="data"]'); await sleep(300);
  await p.fill('#dlAu', 'ayoub'); await p.fill('#dlAp', ADMIN); await p.fill('#dlAp2', ADMIN); await p.fill('.rcp [data-r="u"]', 'viewer1'); await p.fill('.rcp [data-r="p"]', VIEW);
  await p.selectOption('[data-scope="rc0"] select[data-sc="p"]', ['Orvex']);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#modalRoot .btn.pri')]); const SHARED = path.join(TMP, 'shared.html'); fs.copyFileSync(await dl.path(), SHARED); await sleep(2500);
  const st = () => p.evaluate(() => { const b = document.getElementById('lgRem'); return { login: !!document.getElementById('lgU'), box: !!b, checked: b ? b.checked : null, u: (document.getElementById('lgU') || {}).value || '', p: (document.getElementById('lgP') || {}).value || '', note: (document.getElementById('lgRemN') || {}).textContent || '', forget: b ? !document.getElementById('lgForget').hidden : null, msg: (document.getElementById('lgMsg') || {}).textContent || '', user: window.__T.S.user, rows: window.__T.S.rows.length }; });
  const signIn = async (u, pw, rem) => { if (u !== null) { await p.fill('#lgU', u); await p.fill('#lgP', pw); } if (rem !== undefined && await p.$('#lgRem')) { if (rem) await p.check('#lgRem'); else await p.uncheck('#lgRem'); } await p.click('#lgBtn'); await p.waitForFunction(() => (window.__T && window.__T.S.ready && !document.getElementById('lgU')) || /Wrong|paused/.test((document.getElementById('lgMsg') || {}).textContent || ''), null, { timeout: 60000 }); await sleep(1200); };
  /* v3.0.16: what is kept is the key the password makes (r.kek), not the password; an older record kept the password encrypted under remKey (x[1]) */
  const raw = () => p.evaluate(async () => { const x = await window.__REM.raw(), r = x[0], k = r && r.kek ? r.kek : x[1]; let exp = 'not tried'; if (k) { try { await crypto.subtle.exportKey('raw', k); exp = 'EXPORTED'; } catch (e) { exp = 'refused'; } }
    const txt = r && r.ct ? Array.from(r.ct).map((c) => String.fromCharCode(c)).join('') : ''; return { has: !!r, v: r ? r.v : null, oldKey: !!x[1], u: r ? r.u : null, ctLen: r && r.ct ? r.ct.length : 0, plainInCt: /Admin#2026x|Viewer#2026/.test(txt) || /Admin#2026x|Viewer#2026/.test(JSON.stringify(r || {})), key: k ? { type: k.type, extractable: k.extractable, alg: k.algorithm && k.algorithm.name, usages: k.usages } : null, exp }; });
  const ls = () => p.evaluate(() => { let s = ''; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); s += k + '=' + localStorage.getItem(k) + '\n'; } return s; });
  await p.reload(); await ready(p); await sleep(800); const s0 = await st();
  check('the protected dashboard opens on the sign-in screen with the box “Remember my password on this computer”, not ticked, and nothing filled in', s0.login && s0.box && s0.checked === false && !s0.u && !s0.p && s0.forget === false, JSON.stringify({ box: s0.box, checked: s0.checked }));
  await signIn('ayoub', ADMIN, true); const s1 = await st(), r1 = await raw();
  check('signed in with the box ticked: the dashboard opens, and what is kept for this user is the key the password makes — no password, not even encrypted (v3.0.16)', !s1.login && s1.user === 'ayoub' && s1.rows === 27168 && r1.has && r1.v === 2 && r1.u === 'ayoub' && r1.ctLen === 0 && !r1.oldKey && !r1.plainInCt, JSON.stringify({ user: s1.user, rows: s1.rows, u: r1.u, v: r1.v }));
  check('that key cannot be read out of the browser (non-extractable; exporting it is refused), and no password is in localStorage', r1.key && r1.key.type === 'secret' && r1.key.extractable === false && r1.key.alg === 'AES-GCM' && r1.exp === 'refused' && !/Admin#2026x/.test(await ls()), JSON.stringify(r1.key) + ' · export ' + r1.exp);
  await p.click('#btnLock'); await sleep(1500); const s2 = await st();
  check('after Sign out the screen fills in the username and shows the password box filled (dots), ticks the box and says to press Sign in — the dots are a stand-in, not the password (v3.0.17)', s2.login && s2.u === 'ayoub' && s2.p.length >= 8 && s2.p !== ADMIN && s2.checked === true && s2.forget === true && /Press Sign in/.test(s2.note) && await p.evaluate(() => document.getElementById('lgP').type === 'password'), s2.note);
  await signIn(null); const s3 = await st();
  check('pressing Sign in opens the dashboard', !s3.login && s3.user === 'ayoub' && s3.rows === 27168, s3.user + ' · ' + s3.rows + ' rows');
  await p.reload(); await ready(p); await sleep(1500); const s4 = await st();
  check('after closing and reopening the page the saved sign-in is still offered', s4.login && s4.u === 'ayoub' && s4.p.length >= 8 && s4.p !== ADMIN && s4.p !== s2.p && s4.checked === true && /Press Sign in/.test(s4.note), JSON.stringify({ u: s4.u, checked: s4.checked }));
  await signIn(null); await sleep(500);
  /* what leaves this browser: the saved copy, a shared copy, a backup */
  const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.evaluate(() => window.__T2.writeApp('open', true, null, null))]); const COPY = path.join(TMP, 'copy-after.html'); fs.copyFileSync(await dl2.path(), COPY);
  const emb = (f) => { const t = fs.readFileSync(f, 'utf8'), m = /<script[^>]*id="embedded-data"[^>]*>([\s\S]*?)<\/script>/.exec(t); return m ? m[1] : ''; };
  const fileTxt = emb(COPY), whole = fs.readFileSync(COPY, 'utf8');
  const bk = await p.evaluate(async () => { const T2 = window.__T2; let r = null; try { r = await T2.bkRun('manual', { download: false, quiet: true }); } catch (e) {} const L = await new Promise((res) => { const rq = indexedDB.open(window.__T2.idbName ? window.__T2.idbName() : 'of_dashboard_v1'); rq.onsuccess = () => { try { const g = rq.result.transaction('kv', 'readonly').objectStore('kv').get('backups'); g.onsuccess = () => res(JSON.stringify(g.result || [])); g.onerror = () => res(''); } catch (e) { res(''); } }; rq.onerror = () => res(''); }); return L; });
  let keys = []; try { const pl = JSON.parse(fileTxt); keys = Object.keys(pl); } catch (e) {}
  check('a copy of the dashboard saved after that, and the backups, hold neither the saved password nor its key (the copy’s data block has no such entry; no password text anywhere in the file)', fileTxt.length > 1000 && keys.length > 0 && !keys.some((k) => /remember|remKey/.test(k)) && !/remKey|"remember"/.test(fileTxt) && !/Admin#2026x|Viewer#2026/.test(whole) && !/Admin#2026x|remKey/.test(bk), 'data block keys: ' + keys.join(', '));
  /* a password that changes: the saved one stops working, is forgotten, and the screen says so */
  await p.evaluate(() => { const b = document.getElementById('acctBtn'); if (b) b.click(); }); await sleep(300); await p.evaluate(() => { const b = document.querySelector('[data-acct="pw"]'); if (b) b.click(); }); await p.waitForSelector('#cpOld', { timeout: 10000 });
  await p.fill('#cpOld', ADMIN); await p.fill('#cpNew', 'Admin#2027y'); await p.fill('#cpNew2', 'Admin#2027y'); await p.click('#modalRoot .btn.pri'); await sleep(2500);
  await p.click('#btnLock'); await sleep(1500); const s5 = await st();
  await signIn(null); const s6 = await st(), r6 = await raw();
  check('after a password change the old saved password is refused, forgotten, and the screen says so; nothing is filled in any more', s5.login && /no longer works/.test(s5.note) && !s5.p && s5.checked === false && s6.login && /Wrong username or password/.test(s6.msg) && /no longer works/.test(s6.note) && !s6.p && s6.checked === false && !r6.has && !r6.key, s6.note);
  await signIn('ayoub', 'Admin#2027y', false); const s7 = await st(), r7 = await raw();
  check('signing in with the new password and the box not ticked keeps nothing', !s7.login && s7.user === 'ayoub' && !r7.has, s7.user);
  /* untick at the next sign-in, and the Forget button */
  await p.click('#btnLock'); await sleep(1200); await signIn('ayoub', 'Admin#2027y', true); await p.click('#btnLock'); await sleep(1500); const s8 = await st();
  await p.click('#lgForget'); await sleep(600); const s9 = await st(), r9 = await raw();
  check('“Forget the saved password” removes it at once and clears the box', s8.p.length >= 8 && s8.p !== 'Admin#2027y' && s8.checked === true && s9.checked === false && !r9.has && !r9.key && /forgotten/.test(s9.note) && !s9.p, s9.note);
  await signIn('ayoub', 'Admin#2027y', true); await p.click('#btnLock'); await sleep(1500); await signIn(null, null, false); const r10 = await raw();
  check('unticking the box at a sign-in forgets the saved password', !r10.has && !r10.key, JSON.stringify(r10.has));
  /* a limited user */
  await p.click('#btnLock'); await sleep(1200); await signIn('viewer1', VIEW, true); const v1 = await st(); await p.click('#btnLock'); await sleep(1500); const v2 = await st(); await signIn(null); const v3 = await p.evaluate(() => ({ user: window.__T.S.user, rows: window.__T.S.rows.length, prods: [...new Set(window.__T.S.rows.map((r) => r.p))].join() }));
  check('a user limited to Orvex can save their password too, and signs in again to Orvex only', v1.user === 'viewer1' && v2.u === 'viewer1' && v2.p.length >= 8 && v2.p !== VIEW && v2.checked === true && v3.user === 'viewer1' && v3.prods === 'Orvex' && v3.rows > 0 && v3.rows < 27168, v3.rows + ' rows · ' + v3.prods);
  /* v3.0.16: a password kept by an older version (encrypted under remKey) is turned into the key the first time the sign-in screen opens */
  await p.click('#btnLock'); await sleep(1200);
  await p.evaluate(async (pw) => { const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify({ u: 'ayoub', p: pw }))));
    const name = window.__T2.idbName ? window.__T2.idbName() : 'of_dashboard_v1';
    await new Promise((res, rej) => { const rq = indexedDB.open(name); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'), st = tx.objectStore('kv'); st.put({ v: 1, u: 'ayoub', iv, ct, at: new Date().toISOString() }, 'remember'); st.put(k, 'remKey'); tx.oncomplete = () => { rq.result.close(); res(); }; tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); }); }, 'Admin#2027y');
  await p.reload(); await ready(p); await sleep(2500); const m1 = await st(), rm = await raw();
  check('a password kept by an older version is turned into the key at once: no password and no old key left, the sign-in is offered as before', m1.login && m1.u === 'ayoub' && m1.p.length >= 8 && m1.p !== 'Admin#2027y' && m1.checked === true && rm.has && rm.v === 2 && rm.ctLen === 0 && !rm.oldKey && rm.key && rm.key.extractable === false, JSON.stringify({ v: rm.v, oldKey: rm.oldKey, u: m1.u }));
  await signIn(null); const m2 = await st();
  check('and pressing Sign in opens the dashboard with it', !m2.login && m2.user === 'ayoub' && m2.rows === 27168, m2.user + ' · ' + m2.rows);
  check('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await ctx.close();
  /* the shared copy in another browser: its own storage, nothing filled in */
  const b2 = await chromium.launch(OPT), c2 = await b2.newContext(), q = await c2.newPage(); await q.addInitScript(() => { window.__TEST__ = true; }); await q.goto('file://' + SHARED); await ready(q); await sleep(800);
  const o = await q.evaluate(() => ({ login: !!document.getElementById('lgU'), box: !!document.getElementById('lgRem'), u: document.getElementById('lgU').value, p: document.getElementById('lgP').value }));
  check('the shared copy opened in another browser offers the box but fills in nothing', o.login && o.box && !o.u && !o.p, JSON.stringify(o));
  /* no storage for the page: the box is not offered (nothing could be kept) */
  const c3 = await b2.newContext(), r = await c3.newPage(); await r.addInitScript(() => { window.__TEST__ = true; try { Object.defineProperty(window, 'indexedDB', { get() { return undefined; } }); } catch (e) {} }); await r.goto('file://' + SHARED); await ready(r); await sleep(800);
  const o2 = await r.evaluate(() => ({ login: !!document.getElementById('lgU'), box: !!document.getElementById('lgRem') }));
  check('a browser that cannot keep data for the page does not offer the box', o2.login && !o2.box, JSON.stringify(o2));
  await b2.close(); fs.rmSync(TMP, { recursive: true, force: true });
  console.log('\n' + (fails ? 'FAILED ' : '') + (n - fails) + '/' + n + ' remember checks passed'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (x) {} process.exit(1); });
