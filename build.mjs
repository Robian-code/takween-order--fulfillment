// Assemble the single offline HTML: node build.mjs  ->  dist/Order_Fulfillment_Dashboard.html
// The shipped file always has an EMPTY embedded-data block (no data inside).
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const r = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const VENDOR = ['chart.umd.4.4.1.min.js', 'chartjs-plugin-datalabels.2.2.0.min.js', 'xlsx.full.0.18.5.min.js', 'html2canvas.1.4.1.min.js'];
// app modules run inside one IIFE: 01_base opens it, 99_boot closes it; modules in between are added features
const appFiles = readdirSync(new URL('./src/app/', import.meta.url)).filter((f) => f.endsWith('.js')).sort();
// release number shown in the header, sign-in and Guide: package.json version + build date
const PKG = JSON.parse(r('./package.json')), BUILD_DATE = new Date().toISOString().slice(0, 10);
const stamp = (s) => s.replace(/__APP_BUILD__/g, PKG.version).replace(/__APP_DATE__/g, BUILD_DATE);
const app = stamp(appFiles.map((f) => r('./src/app/' + f)).join(''));
// refuse to write a file whose app script does not parse (a stray "//" in a one-line declaration once killed the whole IIFE); parsed only, never run
try { new Function(app); } catch (e) { console.error('The app script does not parse: ' + e.message + ' — run node --check on the concatenated src/app/*.js to find the line.'); process.exit(1); }
// Three.js r170 (v2.11, the Executive 3D page): the official npm build vendor/three.0.170.0.cjs, unchanged, inside a wrapper that
// carries its MIT notice and exposes only the classes the scene uses (window.TAKWEEN_THREE); the hash gate checks the file itself
const THREE_JS = r('./vendor/three.0.170.0.wrap-head.js') + r('./vendor/three.0.170.0.cjs') + r('./vendor/three.0.170.0.wrap-tail.js');
for (const [name, js] of [['app', app], ['three', THREE_JS], ...VENDOR.map((v) => [v, r('./vendor/' + v)])]) {
  if (/<\/script/i.test(js)) throw new Error(name + ' contains a literal </script> — write <\\/script>');
}
// Inter (SIL OFL 1.1, src/fonts) is inlined for the Dune theme so the file stays fully offline
const inter = readFileSync(new URL('./src/fonts/inter-latin-wght-normal.woff2', import.meta.url)).toString('base64');
// palm vignette (src/art, cropped from the reference note) for the Dune theme's hero card
const palm = readFileSync(new URL('./src/art/palm.jpg', import.meta.url)).toString('base64');
// fluid sizes (v1.20): every size written in px in styles.css is emitted as calc(var(--u)*N). --u is 1px up to 1440 px
// wide and rises linearly to 1.5px at 3840 px (styles.css), so text, padding, gaps and controls scale together from a
// laptop to a 4K screen. Borders, shadows, radii, media queries, values under 4px, SVG-internal text (selectors that
// reach inside an svg) and url(…) / strings / comments are left as written.
const FLUID_PROPS = /^(font-size|font|line-height|height|min-height|max-height|width|min-width|max-width|padding(-top|-right|-bottom|-left)?|margin(-top|-right|-bottom|-left)?|gap|row-gap|column-gap|top|right|bottom|left|flex|flex-basis|grid-template-columns|grid-template-rows|grid-auto-rows)$/;
let FLUID_N = 0;
function fluid(css) {
  const keep = [], hold = (m) => { keep.push(m); return '\u0000' + (keep.length - 1) + '\u0000'; };
  css = css.replace(/\/\*[\s\S]*?\*\//g, hold).replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, hold).replace(/"[^"\n]*"|'[^'\n]*'/g, hold);
  css = css.replace(/([^{}]*)\{([^{}]*)\}/g, (m, sel, body) => {
    if (/\bsvg[^\s,{]*\s+[^,\s{]/.test(sel)) return m;
    return sel + '{' + body.replace(/(^|;)(\s*)([a-z-]+)(\s*:)([^;]*)/g, (d, a, ws, prop, colon, val) => !FLUID_PROPS.test(prop) ? d :
      a + ws + prop + colon + val.replace(/(-?\d*\.?\d+)px\b/g, (pm, n) => { const v = Math.abs(parseFloat(n)); if (v < 4 || v >= 2000) return pm; FLUID_N++; return 'calc(var(--u)*' + n + ')'; })) + '}';
  });
  return css.replace(/\u0000(\d+)\u0000/g, (m, i) => keep[+i]);
}
// v3.0.0: third-party notices (src/notices/SOURCES.md), embedded unchanged as a JSON data block that the Guide shows in
// chapter 9. It is data, never run, and sits outside the app script, so the offline gate's "no web host in the app code" holds.
const NOTICES = [
  ['Chart.js', '4.4.1', 'MIT', 'The charts', './src/notices/Chart.js-4.4.1-MIT.txt'],
  ['@kurkle/color', '0.3.2', 'MIT', 'Colour handling inside Chart.js', './src/notices/kurkle-color-0.3.2-MIT.txt'],
  ['chartjs-plugin-datalabels', '2.2.0', 'MIT', 'The values on the charts', './src/notices/chartjs-plugin-datalabels-2.2.0-MIT.txt'],
  ['html2canvas', '1.4.1', 'MIT', 'Screenshots and the pictures in emails and decks', './src/notices/html2canvas-1.4.1-MIT.txt'],
  ['SheetJS (xlsx)', '0.18.5', 'Apache-2.0', 'Reading and writing Excel files', './src/notices/SheetJS-0.18.5-Apache-2.0.txt'],
  ['Three.js', 'r170', 'MIT', 'The Executive 3D scene', './vendor/three.0.170.0.LICENSE'],
  ['Inter', '4.001', 'OFL-1.1', 'The Dune theme’s text font', './src/fonts/Inter-OFL-LICENSE.txt'],
  ['TeX Gyre Adventor ("Takween Gothic")', '2.501', 'GUST Font License 1.0', 'The headings font (renamed Takween Gothic in this file)', './src/notices/GUST-Font-License-1.0.txt'],
  ['The LaTeX Project Public License', '1.3c', 'LPPL-1.3c', 'The licence the GUST Font License applies', './src/notices/LPPL-1.3c.txt'],
  ['VengeanceUI border beam', 'commit 298075b', 'MIT', 'The moving border on the executive cards', './src/notices/VengeanceUI-border-beam-MIT.txt']
].map(([name, version, licence, use, file]) => ({ name, version, licence, use, text: r(file) }));
const NOTICES_JSON = JSON.stringify(NOTICES).replace(/</g, '\\u003c');
// v4.4.0: the Executive file's page (src/exec/executive_template.html) travels as a JSON data block, never run here: the
// export panel (98_zzzzzexecfile.js) puts the summarised data at its marker and saves the result as a file of its own.
// It must stay pure ASCII (the user's Executive HTML skill), hold exactly one data marker, and its script must parse.
const EXEC_TPL = r('./src/exec/executive_template.html');
if (/[^\x00-\x7F]/.test(EXEC_TPL)) throw new Error('src/exec/executive_template.html must be ASCII only');
if (EXEC_TPL.split('/*__EXEC_DATA__*/null').length !== 2) throw new Error('src/exec/executive_template.html needs exactly one /*__EXEC_DATA__*/null marker');
try { new Function(EXEC_TPL.slice(EXEC_TPL.lastIndexOf('<script>') + 8, EXEC_TPL.lastIndexOf('</script>'))); } catch (e) { console.error('The Executive page script does not parse: ' + e.message); process.exit(1); }
const EXEC_JSON = JSON.stringify({ v: PKG.version, html: EXEC_TPL }).replace(/</g, '\\u003c');
let html = r('./src/page_head.html') + '<style>' + fluid(r('./src/styles.css')).replace('__INTER_WOFF2__', inter).replace(/__PALM_JPG__/g, palm) + '</style>' + stamp(r('./src/body.html')) +
  '<script type="application/json" id="embedded-data"></script>\n' +
  '<script type="application/json" id="third-party-notices">' + NOTICES_JSON + '</script>\n' +
  '<script type="application/json" id="exec-template">' + EXEC_JSON + '</script>\n' +
  VENDOR.map((v) => '<script>' + r('./vendor/' + v) + '</script>\n').join('') +
  '<script id="takween-three-vendor">' + THREE_JS + '</script>\n' +
  '<script>' + app + '</script>\n</body>\n</html>\n';
mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('./dist/Order_Fulfillment_Dashboard.html', import.meta.url), html);
console.log('fluid sizes: ' + FLUID_N + ' px values follow --u');
console.log('v' + PKG.version + ' · dist/Order_Fulfillment_Dashboard.html ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MB · ' + appFiles.length + ' app modules · sha256 ' + createHash('sha256').update(html).digest('hex').slice(0, 12));
