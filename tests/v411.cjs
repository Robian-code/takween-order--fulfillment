/* v4.1.1 · Save into file never fails, or waits, without a word.
 * You clicked Save and nothing happened. Two causes, reproduced here on synthetic data:
 *   1. a write the browser stopped (an AbortError: "Aborted due to security policy", "blocked by Safe Browsing") was taken
 *      for Cancel in the file dialog and dropped without a message;
 *   2. a click while a save was still running (auto-save included) was ignored.
 * The file "on disk" is a stand-in handle whose write can be made to fail, to hang, or to be slow, the way a OneDrive folder
 * or a company security check can make it. Run:  node build.mjs && node tests/v411.cjs [dist/Order_Fulfillment_Dashboard.html]
 * Prints "v411 ALL <n> CHECKS PASSED" only when every check passed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { chromium } = require('playwright');
const ROOT = process.env.OF_ROOT || path.join(__dirname, '..');
const { make } = require(path.join(ROOT, 'tools', 'make-test-data.cjs'));
const APP = path.resolve(process.argv[2] || path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'of-v411-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ADMIN = 'Zq7#synthetic-admin';
let n = 0, fails = 0; const check = (name, ok, detail) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (detail !== undefined ? ' — ' + detail : '')); };

/* the stand-in file: window.__fail = {at:'create'|'close', name, msg}; window.__hang = true (the write never ends until window.__release());
   window.__slow = ms (the write takes that long); window.__pickFail = an error for the file dialog itself */
const stub = () => {
  const mk = (name) => ({ name, kind: 'file', queryPermission: async () => 'granted', requestPermission: async () => 'granted',
    getFile: async () => new Blob([window.__savedHtml || ''], { type: 'text/html' }),
    createWritable: async () => { const f = window.__fail; if (f && f.at === 'create') throw new DOMException(f.msg, f.name); let mine = '';
      return { write: async (bl) => { mine = await bl.text(); },
        close: async () => { window.__writing = (window.__writing || 0) + 1;
          try { if (window.__hang) await new Promise((r) => { window.__release = r; }); if (window.__slow) await new Promise((r) => setTimeout(r, window.__slow));
            if (f && f.at === 'close') throw new DOMException(f.msg, f.name); window.__savedHtml = mine; window.__saves = (window.__saves || 0) + 1; } finally { window.__writing--; } } }; } });
  window.showSaveFilePicker = async (o) => { window.__picked = (window.__picked || 0) + 1; const e = window.__pickFail; if (e) throw new DOMException(e.msg, e.name); return mk((o && o.suggestedName) || 'saved.html'); };
};

(async () => {
  console.log('v4.1.1 — Save into file never fails, or waits, without a word');
  make(TMP, 3000);
  const b = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), errs = [], reqs = [];
  const SETUP = path.join(TMP, 'setup.html'); fs.writeFileSync(SETUP, '<!doctype html><title>setup</title><script>localStorage.setItem("of_bk_auto", "false")</script>');
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); ctx.on('request', (r) => { if (!/^(file|blob|data|about):/.test(r.url())) reqs.push(r.url()); });
  { const sp = await ctx.newPage(); await sp.goto('file://' + SETUP); await sp.close(); }
  const EXPECTED = /AbortError|NoModificationAllowedError|InvalidStateError|NotFoundError|blocked|security policy|The file is in use/; /* the failures this test makes: logged on purpose */
  async function open(file) { const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' && !EXPECTED.test(m.text())) errs.push(m.text().slice(0, 200)); }); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => { window.__TEST__ = true; }); await p.addInitScript(stub); await p.goto('file://' + (file || APP));
    await p.waitForFunction(() => document.getElementById('loading').classList.contains('hidden') || document.getElementById('lgU'), null, { timeout: 120000 }); return p; }
  const go = async (p, pg) => { await p.evaluate((pg) => { const b = document.querySelector('#tabs [data-page="' + pg + '"]'); if (b) b.click(); else { window.__T.S.page = pg; window.__T2.renderPage(); } }, pg); await sleep(1000); };
  const modalLoad = async (p) => { for (let i = 0; i < 6; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 30000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(800); if (!(await p.$('#modalRoot .modal'))) break; } await sleep(1500); };
  const st = (p) => p.evaluate(() => { const fb = document.getElementById('filebar'), t = document.getElementById('toast'), F = window.__FS.file(), A = window.__T2.fsAutoState();
    return { bar: fb.classList.contains('hidden') ? '' : fb.textContent.replace(/\s+/g, ' ').trim(), btns: fb.classList.contains('hidden') ? [] : [...fb.querySelectorAll('button')].map((x) => x.textContent + (x.disabled ? ' (disabled)' : '')),
      toast: t.classList.contains('show') ? t.textContent : '', err: t.classList.contains('err'), saves: window.__saves || 0, picked: window.__picked || 0, auto: A.state, busy: F.busy, dirty: !!F.changedAt && F.changedAt > (F.savedAt || '') }; });
  const change = (p, v) => p.evaluate(async (v) => { window.__T.S.settings.v411 = v; await window.__T2.saveSettings(); }, v);
  const reset = (p) => p.evaluate(() => { window.__fail = null; window.__hang = false; window.__slow = 0; window.__pickFail = null; const t = document.getElementById('toast'); t.className = 'toast'; t.textContent = ''; });
  const waitFor = async (p, fn, ms) => { const t0 = Date.now(); while (Date.now() - t0 < (ms || 20000)) { if (await p.evaluate(fn)) return true; await sleep(200); } return false; };

  /* a dashboard with data, saved once into "the file" (sign-in on) */
  const p = await open();
  await go(p, 'data'); await p.setInputFiles('#fileIn', path.join(TMP, 'compiled-data-synthetic.xlsx')); await modalLoad(p);
  await p.click('#btnSaveFile'); await sleep(300); await p.fill('#ptU', 'owner'); await p.fill('#ptP', ADMIN); await p.fill('#ptP2', ADMIN); await p.click('#modalRoot .btn.pri');
  await p.waitForFunction(() => !!window.__savedHtml, null, { timeout: 60000 }); await sleep(800);
  await p.evaluate(() => { localStorage.setItem('of_fs_auto', 'false'); });   /* the manual path first, on its own */
  const s0 = await st(p);
  check('set-up: the data was saved into the file once; no bar', s0.saves === 1 && !s0.bar && s0.auto === 'ok', JSON.stringify(s0).slice(0, 200));

  console.log('\n1. Cancel in the file dialog is the only silent case');
  await go(p, 'data'); await change(p, 'c'); await reset(p); await p.evaluate(() => { window.__pickFail = { name: 'AbortError', msg: 'The user aborted a request.' }; });
  await p.click('#dsPick'); await sleep(1500); const s1 = await st(p);
  check('Cancel in the file dialog: no message, no error, nothing written (as before)', s1.picked === s0.picked + 1 && !s1.toast && s1.auto !== 'error' && s1.saves === 1 && !s1.busy, JSON.stringify(s1).slice(0, 220));

  console.log('\n2. A write the browser stops is said, with what to do');
  await reset(p); await p.evaluate(() => { window.__fail = { at: 'close', name: 'AbortError', msg: 'Aborted due to security policy.' }; });
  await p.click('#btnSaveFile'); await waitFor(p, () => window.__T2.fsAutoState().state === 'error'); await sleep(300); const s2 = await st(p);
  check('the bar says it was not saved and why, in plain words with the browser\'s own message', /^Couldn’t save into the file: the browser or a company security check stopped the file from being written \(the browser said: “Aborted due to security policy”\)\. The changes are kept in this browser\./.test(s2.bar), s2.bar);
  check('the bar offers Try again, Choose the file… and Download instead', s2.btns.join('|') === 'Try again|Choose the file…|Download instead', s2.btns.join('|'));
  check('a red message says the same', s2.err && /^Couldn't save into the file: the browser or a company security check stopped/.test(s2.toast), s2.toast.slice(0, 120));
  check('the file is not marked as saved: the change is still waiting, and the buttons are free again', s2.dirty && !s2.busy && s2.saves === 1);
  await p.evaluate(() => { window.__fail = { at: 'create', name: 'NoModificationAllowedError', msg: 'The file is in use.' }; }); await p.click('#fbSave'); await sleep(1500); const s2b = await st(p);
  check('the file in use (OneDrive syncing it): the reason names OneDrive', /Couldn’t save into the file: the file is in use — OneDrive may be syncing it, or it is open in another program \(the browser said: “The file is in use”\)/.test(s2b.bar), s2b.bar.slice(0, 160));
  await p.evaluate(() => { window.__fail = { at: 'create', name: 'NotFoundError', msg: 'A requested file or directory could not be found.' }; }); await p.click('#fbSave'); await sleep(1500); const s2c = await st(p);
  check('the file moved or deleted: “choose it again”', /the file was moved, renamed or deleted — choose it again/.test(s2c.bar), s2c.bar.slice(0, 120));
  await reset(p); await p.click('#fbSave'); await waitFor(p, () => (window.__saves || 0) >= 2); await sleep(600); const s2d = await st(p);
  check('Try again, once the file can be written: saved, the bar goes away', s2d.saves === 2 && !s2d.bar && s2d.auto === 'ok' && !s2d.dirty && /^Saved into “/.test(s2d.toast), JSON.stringify(s2d).slice(0, 200));

  console.log('\n3. Download instead');
  await change(p, 'd'); await p.evaluate(() => { window.__fail = { at: 'close', name: 'AbortError', msg: 'Write operation blocked by Safe Browsing.' }; }); await p.click('#btnSaveFile'); await waitFor(p, () => window.__T2.fsAutoState().state === 'error');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#fbDl')]); const DL = path.join(TMP, 'downloaded.html'); await dl.saveAs(DL); await sleep(800);
  const html = fs.readFileSync(DL, 'utf8'), fid = await p.evaluate(() => document.getElementById('embedded-data').getAttribute('data-file')), em = html.match(/<script type="application\/json" id="embedded-data" data-file="(f[0-9a-f]+)">([\s\S]*?)<\/script>/);
  const epl = em ? JSON.parse(em[2]) : {};
  check('it downloads the dashboard with the changes, as the same file (same id), compressed and encrypted', !!em && em[1] === fid && epl.data && epl.data.enc === 1 && epl.data.z === 'gzip' && /"v411":"d"/.test(JSON.stringify(await p.evaluate(() => window.__T.S.settings))), dl.suggestedFilename() + ' · ' + (fs.statSync(DL).size / 1048576).toFixed(1) + ' MB');
  const mt = await p.evaluate(() => (document.querySelector('#modalRoot .modal') || {}).textContent || ''), s3 = await st(p);
  check('it says to replace the file in the OneDrive folder with it', /Replace the file in your OneDrive folder/.test(mt) && /downloaded as “Order_Fulfillment_Dashboard\.html”, instead of being written into the file/.test(mt) && /replace the old file/.test(mt), mt.slice(0, 160));
  await p.click('#modalRoot .btn.pri'); await sleep(300);
  check('after the download the bar goes away and nothing is left waiting', !s3.bar && !s3.dirty && s3.auto === '' && !s3.busy, JSON.stringify(s3).slice(0, 160));

  console.log('\n4. A click while a save is running is answered');
  await reset(p); await change(p, 'e'); await p.evaluate(() => { window.__slow = 4000; });
  await p.click('#btnSaveFile'); await waitFor(p, () => (window.__writing || 0) > 0); await sleep(1200); const s4a = await st(p);
  check('while it saves, the bar shows it: “Saving into “…”… Writing the file.” with the button disabled', /^Saving into “Order_Fulfillment_Dashboard\.html”… Writing the file\./.test(s4a.bar) && s4a.btns.join() === 'Saving… (disabled)' && s4a.busy, s4a.bar + ' · ' + s4a.btns.join());
  await p.click('#btnSaveFile'); await sleep(200); const s4b = await st(p);
  check('a second click says what it is waiting for, instead of nothing', /^Already saving into “Order_Fulfillment_Dashboard\.html” — writing the file, \d+ s so far\.$/.test(s4b.toast) && !s4b.err, s4b.toast);
  await p.keyboard.press('Control+s'); await sleep(200); const s4c = await st(p);
  check('Ctrl+S during the save says the same', /^Already saving into/.test(s4c.toast));
  await waitFor(p, () => !window.__FS.file().busy, 15000); await sleep(500); const s4d = await st(p);
  check('then it is saved once (the clicks did not start a second write), and the bar goes away', s4d.saves === s2d.saves + 1 && !s4d.bar && !s4d.dirty, JSON.stringify({ before: s2d.saves, after: s4d.saves }));

  console.log('\n5. A write the browser does not finish');
  await reset(p); await p.evaluate(() => { window.__FS.watch(4000); localStorage.setItem('of_fs_auto', 'true'); window.__hang = true; }); await change(p, 'f');
  await p.click('#btnSaveFile'); await waitFor(p, () => (window.__writing || 0) > 0); await sleep(1500);
  await p.click('#btnSaveFile'); await sleep(200); const s5a = await st(p);
  check('during it, a click says it is writing the file', /^Already saving into “Order_Fulfillment_Dashboard\.html” — writing the file, \d+ s so far\./.test(s5a.toast), s5a.toast);
  await waitFor(p, () => window.__T2.fsAutoState().state === 'stuck', 10000); await sleep(300); const s5b = await st(p);
  check('after the time limit (60 s; 4 s here) the bar says the browser has not finished writing the file, and why it may be', /^The browser has not finished writing “Order_Fulfillment_Dashboard\.html”\. OneDrive may be syncing the file, or a security check may be holding it\. The changes are kept in this browser\./.test(s5b.bar) && s5b.btns.join('|') === 'Try again|Choose the file…|Download instead' && s5b.err && /has not finished writing/.test(s5b.toast), s5b.bar.slice(0, 120));
  check('the buttons are free again (the save is no longer “busy”), and nothing is marked saved', !s5b.busy && s5b.dirty && s5b.saves === s4d.saves);
  await p.evaluate(() => { window.__hang = false; }); const rel = await p.evaluate(() => window.__release);
  await p.click('#fbSave'); await waitFor(p, () => (window.__saves || 0) > 0 && window.__T2.fsAutoState().state === 'ok', 20000); await sleep(500); const s5c = await st(p);
  check('Try again writes the file; the bar goes away', s5c.saves === s4d.saves + 1 && !s5c.bar && s5c.auto === 'ok', JSON.stringify(s5c).slice(0, 160));
  /* now the first, stuck write ends late: it holds older data, so it must not count as the save — the newest is written again */
  const sv = await p.evaluate(() => { const m = (window.__savedHtml || '').match(/"exportedAt":"([^"]+)"/); return m ? m[1] : ''; });
  await p.evaluate(() => { if (window.__release) window.__release(); });
  await waitFor(p, () => (window.__saves || 0) >= 0 && !window.__FS.file().busy && (window.__writing || 0) === 0, 10000); await sleep(4500);
  const s5d = await st(p), last = await p.evaluate(() => { const m = (window.__savedHtml || '').match(/"exportedAt":"([^"]+)"/); return m ? m[1] : ''; });
  check('the late write is not taken as the save: the newest data is written again afterwards (auto-save), and the file ends with it', s5d.saves >= s5c.saves + 2 && last > sv && !s5d.dirty && s5d.auto === 'ok', JSON.stringify({ saves: [s5c.saves, s5d.saves], newer: last > sv }));

  console.log('\n6. Auto-save failures are said in the same plain words');
  await reset(p); await p.evaluate(() => { window.__fail = { at: 'close', name: 'AbortError', msg: 'Aborted due to security policy.' }; }); await change(p, 'g');
  await waitFor(p, () => window.__T2.fsAutoState().state === 'error', 15000); await sleep(300); const s6 = await st(p);
  check('“Auto-save could not write the file: the browser or a company security check stopped…”, with the three buttons', /^Auto-save could not write the file: the browser or a company security check stopped the file from being written \(the browser said: “Aborted due to security policy”\)\. The changes are kept in this browser\./.test(s6.bar) && s6.btns.join('|') === 'Try again|Choose the file…|Download instead', s6.bar.slice(0, 140));
  await go(p, 'data'); const dst = await p.evaluate(() => (document.getElementById('dsAutoTxt') || {}).textContent || '');
  check('the Data page\'s auto-save line gives the same reason', /^Last attempt failed: the browser or a company security check stopped the file from being written/.test(dst), dst.slice(0, 120));
  await reset(p); await p.click('#fbSave'); await waitFor(p, () => window.__T2.fsAutoState().state === 'ok', 20000); await sleep(400);
  await p.evaluate(() => { localStorage.setItem('of_fs_auto', 'false'); });

  console.log('\n7. Your case: the saved file reopened, with newer changes in this browser');
  await change(p, 'h'); await sleep(300); /* auto-save off: this change stays in the browser only */
  const SAVED = path.join(TMP, 'Order_Fulfillment_Dashboard.html'); fs.writeFileSync(SAVED, await p.evaluate(() => window.__savedHtml)); await p.close();
  const q = await open(SAVED); await q.fill('#lgU', 'owner'); await q.fill('#lgP', ADMIN); await q.click('#lgBtn');
  await q.waitForFunction(() => window.__T && window.__T.S.ready && window.__T.S.rows.length > 0, null, { timeout: 120000 }); await sleep(3500);
  const s7a = await st(q);
  check('the bar says “This browser has newer changes than the file.” (as in your screenshot)', /^This browser has newer changes than the file\./.test(s7a.bar) && s7a.btns.join() === 'Save into file', s7a.bar.slice(0, 90));
  await q.evaluate(() => { window.__fail = { at: 'close', name: 'AbortError', msg: 'Aborted due to security policy.' }; }); await q.click('#fbSave');
  await waitFor(q, () => window.__T2.fsAutoState().state === 'error', 20000); await sleep(300); const s7b = await st(q);
  check('if the write is blocked, Save into file now says so (before v4.1.1: nothing happened)', /^Couldn’t save into the file: the browser or a company security check stopped/.test(s7b.bar) && s7b.err, s7b.bar.slice(0, 100));
  await q.evaluate(() => { window.__fail = null; }); await q.click('#fbSave'); await waitFor(q, () => (window.__saves || 0) > 0, 30000); await sleep(800); const s7c = await st(q);
  const kept = await q.evaluate(() => window.__T.S.settings.v411);
  check('when it can be written: saved, the newer changes are in the file, the bar goes away', s7c.saves === 1 && !s7c.bar && !s7c.dirty && kept === 'h' && /"exportedAt"/.test(await q.evaluate(() => window.__savedHtml || '')), JSON.stringify({ saves: s7c.saves, bar: s7c.bar, kept }));

  check('no page errors or unexpected console errors', errs.length === 0, errs.slice(0, 4).join(' | '));
  check('nothing sent anywhere (no network request)', reqs.length === 0, reqs.slice(0, 3).join(' '));
  await b.close();
  console.log(fails ? '\nv411 ' + fails + ' OF ' + n + ' CHECKS FAILED' : '\nv411 ALL ' + n + ' CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
