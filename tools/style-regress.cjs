// Style regression between two builds: the computed styles of the main elements, page by page and theme by theme, must be
// identical. Use it when a release adds a theme or touches CSS that other themes must not feel (v2.9.0: the Glass theme).
// Synthetic data only. Reduced motion is on in both runs so animated themes compare at rest.
//   node tools/style-regress.cjs <old.html> <new.html> <synthetic compiled-data.xlsx> [theme,theme,…]
// Themes: light, glass, dark, abyss, system-light, system-dark (the System setting with the OS in light or dark mode).
// NAV=bottom (or sidebar) sets the page navigation in the builds that have it (v2.10+) before comparing; older builds
// ignore it. v2.10.0: NAV=bottom compares the bottom tab bar with v2.9.0.
// MOTION=on compares with motion allowed (v2.11.0: the merged pages' motion rules reached every page only then, because reduced
// motion switched them off). Animated themes may then differ by timing: use it on Light and Glass. Page buttons are matched by their page, and a
// page that only one build has is listed apart (v2.11.0 adds three).
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const [OLD, NEW, XL, TH] = process.argv.slice(2);
if (!OLD || !NEW || !XL) { console.error('Usage: node tools/style-regress.cjs <old.html> <new.html> <synthetic compiled-data.xlsx> [themes]'); process.exit(2); }
const THEMES = (TH || 'light,glass,dark,abyss,system-light,system-dark').split(','), PAGES = ['overview', 'brief', 'summary', 'rca', 'data'];
const SEL = ['body', '.appbar', '.hbtn', '.hctl select', '.slicebar', '.ddbtn', '.tabs', '.tabs button', '.tabs button.on', '#page .v', '#page .kpi', '#page .vt',
  '#page .btn', '#page .btn.pri', '#page .chip', '#page .mx thead th', '#page .mx tbody td', '#page .mx tbody td:first-child', '#page h1', '#page h2', '#page h3', '#page .warnline', '#page .vnote'];
const PROPS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-top-width', 'border-top-left-radius', 'box-shadow', 'backdrop-filter',
  'transform', 'transition-duration', 'font-family', 'font-size', 'font-weight', 'opacity', 'outline-color'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wrong = []; // runs that did not show the theme they claim to compare
async function snap(file) {
  const b = await chromium.launch(), out = {};
  for (const th of THEMES) {
    const scheme = th === 'system-dark' ? 'dark' : 'light', ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme, reducedMotion: process.env.MOTION === 'on' ? 'no-preference' : 'reduce' }), p = await ctx.newPage();
    await p.addInitScript((t) => { window.__TEST__ = true; try { localStorage.setItem('of_bk_auto', 'false'); localStorage.setItem('of_theme', t); } catch (e) {} }, th.startsWith('system') ? 'system' : th);
    await p.goto('file://' + path.resolve(file)); await p.waitForFunction(() => window.__T && document.getElementById('loading').classList.contains('hidden'), null, { timeout: 60000 });
    await p.click('#tabs [data-page="data"]'); await sleep(500); await p.setInputFiles('#fileIn', [XL]);
    for (let i = 0; i < 4; i++) { const m = await p.waitForSelector('#modalRoot .modal', { timeout: 20000 }).catch(() => null); if (!m) break; await p.click('#modalRoot .modal .btn.pri'); await sleep(500); }
    if (process.env.NAV) await p.evaluate((v) => { if (window.__T2 && window.__T2.navSet) window.__T2.navSet(v); }, process.env.NAV);
    for (const pg of PAGES) {
      await p.click('#tabs [data-page="' + pg + '"]'); await sleep(1800);
      // park the pointer where nothing reacts to hover: with the bottom tab bar the old corner (2, 890) sat on a tab, and which
      // tab depends on how far the bar is scrolled, so a build with more pages hovered a different one (v2.11.0)
      const spot = await p.evaluate(() => [[2, 890], [1438, 890], [2, 450], [720, 2], [1438, 450]].find(([x, y]) => { const e = document.elementFromPoint(x, y); return !e || !e.closest('#tabs,button,a,select,input,.v,.kpi,.btn,.chip,[data-page]'); }) || [2, 890]);
      await p.mouse.move(spot[0], spot[1]); await sleep(200);
      const shown = await p.evaluate(() => document.documentElement.getAttribute('data-theme'));
      if (th.startsWith('system') ? shown !== null && shown !== 'system' : shown !== th) wrong.push(path.basename(file) + ' ' + th + '/' + pg + ' showed ' + shown);
      out[th + '/' + pg] = await p.evaluate(([SEL, PROPS]) => { const o = {}; SEL.forEach((s) => { const els = [...document.querySelectorAll(s)], byPage = els.some((e) => e.hasAttribute('data-page')); // page buttons by their page (v2.11: a new page shifts every position after it)
        (byPage ? els : els.slice(0, 6)).forEach((e, i) => { const cs = getComputedStyle(e); o[byPage ? s + '[' + e.getAttribute('data-page') + ']' : s + '#' + i] = PROPS.map((k) => k + '=' + cs.getPropertyValue(k)).join(';'); }); }); return o; }, [SEL, PROPS]);
    }
    await ctx.close();
  }
  await b.close(); return out;
}
(async () => {
  const a = await snap(OLD), b = await snap(NEW), onlyOne = new Set(); let bad = 0, n = 0;
  for (const k of Object.keys(a)) {
    // a page button that only one build has (a page added or removed) is listed apart, not compared
    const one = (e) => /\[[^\]]+\]$/.test(e) && (!(e in a[k]) || !(e in (b[k] || {})));
    const all = new Set(Object.keys(a[k]).concat(Object.keys(b[k] || {}))), keys = new Set([...all].filter((e) => !one(e))), diff = [...keys].filter((e) => (a[k][e] || '') !== ((b[k] || {})[e] || ''));
    [...all].filter(one).forEach((e) => onlyOne.add(e + (e in a[k] ? ' (old only)' : ' (new only)')));
    n += keys.size; bad += diff.length;
    console.log((diff.length ? '  ✗ ' : '  ✓ ') + k + ': ' + keys.size + ' elements' + (diff.length ? ', ' + diff.length + ' differ — e.g. ' + diff[0] + '\n      old ' + (a[k][diff[0]] || '(none)').slice(0, 300) + '\n      new ' + ((b[k] || {})[diff[0]] || '(none)').slice(0, 300) : ', identical'));
  }
  console.log('\n' + (n - bad) + '/' + n + ' element styles identical');
  if (onlyOne.size) console.log('Page buttons in one build only (not compared): ' + [...onlyOne].join(', '));
  if (wrong.length) console.log('NOT COMPARABLE, the theme was not on screen: ' + wrong.slice(0, 5).join('; '));
  process.exit(bad || wrong.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
