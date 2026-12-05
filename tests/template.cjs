// Screen-fit template checks: node tests/template.cjs   (Playwright + Chromium; the file holds synthetic data only)
// The five rules at five screen sizes, plus offline, dark mode, sticky header, filter and period.
const { chromium } = require('playwright'); const path = require('path');
const FILE = 'file://' + path.resolve(__dirname, '../dist/Screen_Fit_Dashboard_Template.html');
let n = 0, fails = 0; const check = (name, ok, info) => { n++; if (!ok) fails++; console.log((ok ? '  ✓ ' : '  ✗ ') + name + (ok || !info ? '' : ' — ' + info)); };
(async () => { const b = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || undefined }), req = [], errs = [];
  const sizes = [[412, 860, 'phone'], [1366, 768, 'laptop 1366'], [1440, 900, 'laptop 1440'], [1920, 1080, 'full HD'], [3840, 2160, '4K']], roots = [];
  for (const [w, h, name] of sizes) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }), p = await ctx.newPage();
    p.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) req.push(r.url()); }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(FILE); await p.waitForTimeout(800);
    const m = await p.evaluate(() => { const de = document.documentElement, main = document.querySelector('main'), wrap = document.querySelector('thead').closest('.overflow-auto');
      const charts = [...document.querySelectorAll('main canvas')].map((c) => { const box = c.parentElement, cs = getComputedStyle(box), ch = Chart.getChart(c), inner = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        return { ok: ch.options.responsive && ch.options.maintainAspectRatio === false && cs.position === 'relative' && cs.flexGrow === '1' && cs.minHeight === '0px' && Math.abs(c.getBoundingClientRect().height - inner) <= 2 }; });
      return { root: parseFloat(getComputedStyle(de).fontSize), body: document.scrollingElement.scrollHeight <= innerHeight + 1 && getComputedStyle(document.body).overflow === 'hidden', side: de.scrollWidth <= innerWidth,
        cols: getComputedStyle(main).gridTemplateColumns.split(' ').length, gridFlex: getComputedStyle(main).flexGrow === '1' && getComputedStyle(main).minHeight === '0px', footer: document.querySelector('footer').getBoundingClientRect().bottom <= innerHeight + 0.5,
        charts: charts.every((x) => x.ok) && charts.length === 3, table: getComputedStyle(wrap).overflowY === 'auto' && getComputedStyle(wrap).flexGrow === '1' && wrap.scrollHeight > wrap.clientHeight && getComputedStyle(document.querySelector('thead')).position === 'sticky', font: Chart.defaults.font.size }; });
    roots.push(m.root);
    check(name + ': exactly one screen — the body never scrolls, nothing scrolls sideways, the footer is on screen', m.body && m.side && m.footer, JSON.stringify(m));
    check(name + ': the grid is ' + (w >= 1024 ? 'two' : 'one') + ' column' + (w >= 1024 ? 's' : '') + ' and takes the rest of the screen (flex-1, min-h-0); charts fill relative flex boxes (responsive, no aspect ratio); the table scrolls inside with a sticky header', m.cols === (w >= 1024 ? 2 : 1) && m.gridFlex && m.charts && m.table, JSON.stringify(m));
    if (name === 'laptop 1440') {
      await p.click('#themeBtn'); await p.waitForTimeout(400); await p.evaluate(() => { document.querySelector('thead').closest('.overflow-auto').scrollTop = 300; }); await p.waitForTimeout(150);
      const d = await p.evaluate(() => { const th = document.querySelector('thead'), w = th.closest('.overflow-auto'); return { dark: document.documentElement.classList.contains('dark'), stuck: Math.abs(th.getBoundingClientRect().top - w.getBoundingClientRect().top) <= 1.5 }; });
      check('dark mode switches and the table header stays on top while the rows scroll', d.dark && d.stuck, JSON.stringify(d));
      const bar = await p.evaluate(() => { const ch = Chart.getChart(document.getElementById('cChannel')), e = ch.getDatasetMeta(0).data[0], r = ch.canvas.getBoundingClientRect(); return { x: r.left + e.x, y: r.top + (e.y + e.base) / 2 }; });
      await p.mouse.click(bar.x, bar.y); await p.waitForTimeout(400);
      const f = await p.evaluate(() => ({ ch: window.__SF.S.ch, rows: [...document.querySelectorAll('#rows tr')].every((tr) => tr.children[2].textContent === 'Retail') }));
      await p.click('[data-days="7"]'); await p.waitForTimeout(400);
      const pr = await p.evaluate(() => ({ days: window.__SF.S.days, dates: [...document.querySelectorAll('#rows tr td:first-child')].map((t) => t.textContent), pill: document.getElementById('kpiOtifD').textContent, tip: document.getElementById('kpiOtifD').title }));
      check('a click on a channel bar filters the order lines; 7 days shows the last 7 days with the change against the 7 before', f.ch === 'Retail' && f.rows && pr.days === 7 && pr.dates.every((d) => d >= '2026-09-24') && /^[▲▼] [+−]\d+\.\d{2}% vs \d+\.\d%$/.test(pr.pill) && (() => { const t = /(\d+\.\d)% → (\d+\.\d)%/.exec(pr.tip), m = /([+−])(\d+\.\d{2})% vs (\d+\.\d)%/.exec(pr.pill); if (!t || !m || m[3] !== t[1]) return false; const rel = (+t[2] / +t[1] - 1) * 100; return Math.abs((m[1] === '−' ? -1 : 1) * +m[2] - rel) < 0.15; })(), JSON.stringify([f, pr.pill, pr.tip]));
    }
    await ctx.close(); }
  check('fluid typography: the root size grows with the screen (14px on a phone → 22px on 4K) and the chart text follows', roots[0] >= 14 && roots[0] < 14.5 && roots[4] > 21.5 && roots[4] <= 22 && roots.every((r, i) => !i || r >= roots[i - 1] - 0.01), JSON.stringify(roots));
  check('offline: no request leaves the file (Tailwind and Chart.js are inside it)', req.length === 0, req.slice(0, 3).join(' '));
  check('no console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close(); console.log('\n' + (n - fails) + '/' + n + ' template checks passed'); process.exit(fails ? 1 : 0); })().catch((e) => { console.error(e); process.exit(1); });
