/* v3.0.6 · a synthetic Actual Sales workbook as large as the user's (over 150 MB of cells in its one sheet, the size at which
 * the dashboard switches to its piece-by-piece reader), in the layout of tools/make-meridian.cjs makeActualSales (invented
 * values). Run: node tools/make-big-sales.cjs <out.xlsx> [rows, default 90000]  → writes <out> and <out>.expect.json */
'use strict';
const fs = require('fs'), path = require('path');
const { makeActualSales } = require('./make-meridian.cjs'), { fastXlsx } = require('./fast-xlsx.cjs');
const out = path.resolve(process.argv[2] || 'actual-sales-big-synthetic.xlsx'), n = +(process.argv[3] || 90000), t0 = Date.now();
const AS = makeActualSales({ n, seed: 20261107 }), z = fastXlsx(out, AS.aoa, 'data');
fs.writeFileSync(out.replace(/\.xlsx$/i, '') + '.expect.json', JSON.stringify(AS.expect, null, 1));
console.log(path.basename(out) + ' · ' + n.toLocaleString('en-US') + ' rows · ' + (z.sheetBytes / 1048576).toFixed(1) + ' MB of cells · ' + (fs.statSync(out).size / 1048576).toFixed(1) + ' MB file · ' + Math.round((Date.now() - t0) / 1000) + ' s');
