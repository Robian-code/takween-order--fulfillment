/* Smoke check with Microsoft's playwright-cli (the agent-friendly Playwright CLI) on the built file.
 * Run:  node tools/cli-smoke.cjs        (needs @playwright/cli: npm i -D --ignore-scripts @playwright/cli@0.1.22, or set PLAYWRIGHT_CLI)
 *       PW_CHROMIUM=/path/to/chrome node tools/cli-smoke.cjs   to use an installed Chromium
 * playwright-cli refuses file: pages, so the file is served from 127.0.0.1 only (nothing leaves the machine).
 * Checks: the page opens with its title and version, the accessibility snapshot names every button,
 * no console errors, and the page makes no request besides itself. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { execFile } = require('child_process');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'dist', 'Order_Fulfillment_Dashboard.html');
const VER = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'of-cli-')), SESSION = 'ofsmoke';
let n = 0, fails = 0;
const check = (name, ok, info) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || !info ? '' : '  — ' + info)); };
const bin = process.env.PLAYWRIGHT_CLI || 'npx';
const pre = process.env.PLAYWRIGHT_CLI ? [] : ['--no-install', 'playwright-cli'];
if (process.env.PW_CHROMIUM) { fs.mkdirSync(path.join(WORK, '.playwright')); fs.writeFileSync(path.join(WORK, '.playwright', 'cli.config.json'), JSON.stringify({ browser: { browserName: 'chromium', launchOptions: { executablePath: process.env.PW_CHROMIUM, headless: true } } })); }
// async on purpose: the page is served from this same process, so a blocking call would starve the server
const cli = (...a) => new Promise((res) => execFile(bin, pre.concat(['-s=' + SESSION], a), { cwd: WORK, encoding: 'utf8', timeout: 120000, maxBuffer: 32 << 20, shell: process.platform === 'win32' }, (e, out, err) => res({ ok: !e, out: (out || '') + (err || '') })));

const server = http.createServer((req, res) => { if (req.url.split('?')[0] !== '/dashboard.html') { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); fs.createReadStream(APP).pipe(res); });
server.listen(0, '127.0.0.1', async () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/dashboard.html';
  try {
    const o = await cli('open', url);
    if (!o.ok && /not found|could not determine executable|E404|npm ERR/i.test(o.out)) { console.log('  ✗ playwright-cli is not installed — npm i -D --ignore-scripts @playwright/cli@0.1.22 (or set PLAYWRIGHT_CLI)'); fails++; n++; return; }
    check('playwright-cli opens the dashboard', o.ok && /Order Fulfillment Dashboard/.test(o.out), o.out.slice(-300));
    await cli('eval', '() => new Promise((r) => { const t = Date.now(); (function w() { if (document.getElementById("loading").classList.contains("hidden") || Date.now() - t > 20000) r(1); else setTimeout(w, 200); })(); })');
    const snap = (await cli('snapshot')).out, yml = (snap.match(/\(([^)]+\.yml)\)/) || [])[1], tree = yml && fs.existsSync(path.join(WORK, yml)) ? fs.readFileSync(path.join(WORK, yml), 'utf8') : snap;
    check('accessibility snapshot shows the title and version v' + VER, /heading "Order Fulfillment"/.test(tree) && tree.indexOf('v' + VER) >= 0);
    const unnamed = tree.split('\n').filter((l) => /^\s*- button( \[|:|$)/.test(l));
    check('every button in the snapshot has an accessible name', unnamed.length === 0, unnamed.slice(0, 3).join(' | '));
    const con = (await cli('console')).out;
    check('no console errors', /Errors: 0/.test(con), con.slice(-200));
    const req = (await cli('requests')).out, urls = (req.match(/https?:\/\/[^\s)]+/g) || []).filter((u) => u.indexOf(url) !== 0);
    check('no request besides the page itself', urls.length === 0, urls.slice(0, 3).join(' '));
  } finally {
    await cli('close'); server.close();
    try { fs.rmSync(WORK, { recursive: true, force: true }); } catch (e) {}
    console.log('\n' + (n - fails) + '/' + n + ' playwright-cli smoke checks passed');
    process.exitCode = fails ? 1 : 0;
  }
});
