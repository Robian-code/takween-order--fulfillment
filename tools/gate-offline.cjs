/* Offline + privacy gate for the shipped single file (no browser needed).
 * Run:  node tools/gate-offline.cjs [path/to/Order_Fulfillment_Dashboard.html]
 * Fails (exit 1) if the build would need the network to work, or could send row data anywhere. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const file = process.argv[2] || path.join(__dirname, '..', 'dist', 'Order_Fulfillment_Dashboard.html');
const html = fs.readFileSync(file, 'utf8'), app = html.slice(html.lastIndexOf('<script>'));
let n = 0, fails = 0;
const check = (name, ok, info) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || !info ? '' : '  — ' + info)); };
const count = (re, s) => (s.match(re) || []).length;

console.log('Offline (libraries inlined)');
check('no external <script src>', count(/<script[^>]+\bsrc=/gi, html) === 0);
check('no external stylesheet or font link', count(/<link[^>]+href=["']?(https?:)?\/\//gi, html) === 0 && count(/@import\s+(url\()?["']?(https?:)?\/\//gi, html) === 0);
check('no remote url() in the styles (fonts and art are inlined)', count(/url\(["']?(https?:)?\/\//gi, html) === 0);
check('Chart.js, SheetJS, html2canvas and Three.js r170 are inside the file', /Chart\.js v4\.4\.1/.test(html) && /SheetJS|XLSX\.version/.test(html) && /html2canvas 1\.4\.1/.test(html) && /const REVISION = '170'/.test(html) && /var TAKWEEN_THREE=\(function\(\)\{var exports=\{\};/.test(html));

// supply chain: vendor/SHA256SUMS holds the official npm builds (Chart.js minus its source-map comment line); the file must carry them byte for byte
const VDIR = path.join(__dirname, '..', 'vendor'), sums = fs.readFileSync(path.join(VDIR, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => l.trim().split(/\s+/));
const badLib = sums.filter(([h, f]) => { const b = fs.readFileSync(path.join(VDIR, f)); return crypto.createHash('sha256').update(b).digest('hex') !== h || html.indexOf(b.toString('utf8')) < 0; }).map(([, f]) => f);
check('the 5 bundled libraries match vendor/SHA256SUMS (official npm builds, Three.js r170 since v2.11) and sit in the file unchanged', sums.length === 5 && badLib.length === 0, badLib.join(' '));

console.log('Privacy (no row data leaves the browser)');
const urls = (app.match(/https?:\/\/[^\s"'<>)\\]+/g) || []).map((u) => u.split('/').slice(0, 3).join('/'));
const allowed = ['http://www.w3.org', 'http://schemas.openxmlformats.org', 'http://purl.org']; // XML/SVG namespaces in the Excel writer and icons — names, never fetched
const other = [...new Set(urls.filter((u) => allowed.indexOf(u) < 0))];
check('the app code names no web host (only XML/SVG namespaces)', other.length === 0, other.join(' '));
check('one fetch() in the app, and it is the same-origin SSO identity lookup', count(/fetch\(/g, app) === 1 && /fetch\("\/\.auth\/me"/.test(app));
check('no XMLHttpRequest, sendBeacon, WebSocket or EventSource in the app', !/XMLHttpRequest\(|sendBeacon|new WebSocket\(|EventSource\(/.test(app));
const ai = /api\.openai\.com|api\.anthropic\.com|generativelanguage\.googleapis|openrouter\.ai|api\.mistral\.ai|api\.cohere|huggingface\.co|bedrock-runtime/i;
check('no AI API host anywhere in the file', !ai.test(html), (html.match(ai) || [''])[0]);
const tel = /google-analytics|googletagmanager|gtag\(|mixpanel|segment\.(io|com)|sentry\.io|hotjar|clarity\.ms|amplitude\.com|datadoghq/i;
check('no analytics or telemetry', !tel.test(html), (html.match(tel) || [''])[0]);
check('the shipped file carries no data (empty embedded-data block)', /<script type="application\/json" id="embedded-data"><\/script>/.test(html));

console.log('Hardening (Content-Security-Policy — a backstop if hostile text ever became markup)');
const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/i) || [, ''])[1];
const dir = (nm) => (csp.split(';').map((s) => s.trim()).find((s) => s === nm || s.startsWith(nm + ' ')) || '').slice(nm.length).trim();
check('a Content-Security-Policy is set in the file, before the styles and scripts', csp.length > 0 && html.indexOf('Content-Security-Policy') < html.indexOf('<style'));
check('CSP: injected markup cannot phone home — connect-src is self only, img-src names no web host, no wildcard or http(s) source anywhere', dir('connect-src') === "'self'" && /^('self'|data:|blob:|\s)+$/.test(dir('img-src')) && !/\*/.test(csp) && !/https?:/.test(csp));
check("CSP: base-uri 'none', form-action 'none', object-src 'none', workers off, no unsafe-eval", dir('base-uri') === "'none'" && dir('form-action') === "'none'" && dir('object-src') === "'none'" && dir('worker-src') === "'none'" && !/unsafe-eval/.test(csp));
console.log('\n' + (n - fails) + '/' + n + ' offline and privacy checks passed');
process.exit(fails ? 1 : 0);
