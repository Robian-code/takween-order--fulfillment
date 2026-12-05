# Screen-fit dashboard template (Tailwind CSS + Chart.js, English, LTR)

One offline HTML file: `dist/Screen_Fit_Dashboard_Template.html` (synthetic order-fulfillment data generated in the page;
nothing is sent anywhere; its Content-Security-Policy allows no network at all).

| Rule | How |
|---|---|
| 1. One screen, no body scroll | `body.h-screen.h-dvh.overflow-hidden`; a `flex flex-col h-full` column: header, KPI strip and footer are `flex-none` |
| 2. Fluid typography and spacing | `html { font-size: clamp(14px, 0.2299vw + 13.17px, 22px) }` (360 px → 14px, 3840 px → 22px) so every rem — text, padding, gaps — follows; `fluid-xs … fluid-3xl` utilities are clamp() locks of a 1.2 → 1.333 type scale (Riethmuller / Utopia method, written in `tailwind.config.cjs`) |
| 3. Auto-scaling charts | canvas inside `relative flex-1 min-h-0 w-full`; Chart.js `responsive: true, maintainAspectRatio: false`; chart font size = 0.78 × the root size, re-set on resize |
| 4. Scrollable tables | wrapper `relative flex-1 overflow-auto min-h-0`; `thead.sticky.top-0`; sortable headers (`aria-sort`), find box, a channel bar click filters |
| 5. Grid | `grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0` (+ `lg:grid-rows-2`); on phones the grid scrolls inside itself, the body still does not |

Build (the compiled CSS is committed, so step 2 needs no network):

```
npx tailwindcss@3.4.17 -c template/tailwind.config.cjs -i template/src/input.css -o template/tailwind.out.css --minify
node template/build.mjs          # inlines template/tailwind.out.css and vendor/chart.umd.4.4.1.min.js
node tests/template.cjs          # 15 checks at 412 / 1366 / 1440 / 1920 / 3840 px: the five rules, offline, dark mode, filter, period
```

Ideas taken (no code copied, nothing loaded): cruip/tailwind-dashboard-template (h-screen shell, card anatomy,
`maintainAspectRatio: false`), CoreUI (KPI widgets with a sparkline), craigrileyuk/tailwind-fluid-typography and
theunwindfront/tailwindcss-fluid-scale (clamp() locks between two viewport widths).
