// Screen-fit template → one offline HTML file: node template/build.mjs  ->  dist/Screen_Fit_Dashboard_Template.html
// The Tailwind CSS is compiled ahead (template/tailwind.out.css, see template/README.md) and inlined with Chart.js,
// so the file needs no network at all (its Content-Security-Policy allows none).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const r = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const css = r('./tailwind.out.css'), chart = r('../vendor/chart.umd.4.4.1.min.js');
if (/<\/script/i.test(chart)) throw new Error('Chart.js contains a literal </script>');
if (/<\/style/i.test(css)) throw new Error('the CSS contains a literal </style>');
const src = r('./src/index.html');
if (!src.includes('/*TAILWIND*/') || !src.includes('/*CHARTJS*/')) throw new Error('placeholders missing');
const html = src.replace('/*TAILWIND*/', () => css).replace('/*CHARTJS*/', () => chart);
mkdirSync(new URL('../dist/', import.meta.url), { recursive: true });
writeFileSync(new URL('../dist/Screen_Fit_Dashboard_Template.html', import.meta.url), html);
console.log('dist/Screen_Fit_Dashboard_Template.html ' + (Buffer.byteLength(html) / 1024).toFixed(0) + ' KB · sha256 ' + createHash('sha256').update(html).digest('hex').slice(0, 12));
