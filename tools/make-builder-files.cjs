// Synthetic inputs for the Compiled Data builder (v2.8.0), in the layouts of the user's files — values from the
// synthetic Compiled Data only, never from a real file.
//   weekly forecast: sheet "MENA & KSA ORDERS", header on row 3, boxes O–U, "Forecasted KGS" Y–AE (Saturday to Friday,
//                    dates in row 3), confirmed AG–AM; one line per customer × SKU of the week.
//   Dispatch Summary: sheet "Sheet", header on row 1, A Pallet Number · B Dispatch On · C Shipment Dispatched on (date and
//                    time) · … · J Customer Code · … · N ERP Weight(kg); a line above 400 KG is split into two pallets.
// The KG written are product weight = Volume × Yield, so the builder's Volume = Weight ÷ Yield gives the Volume back.
// Usage as a module: const B = require('./make-builder-files.cjs'); B.read(xlsxPath) → model; B.forecastWeek(model, satISO)
//   → workbook bytes; B.dispatchMTD(model, monthStartISO, toISO, opts) → workbook bytes.
// CLI: node tools/make-builder-files.cjs <compiled.xlsx> <outdir>   (writes the September weeks and two dispatch files)
'use strict';
const fs = require('fs'), path = require('path');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.full.0.18.5.min.js'));
const DAY = ['SAT', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI'];
const iso2serial = (iso) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000);
const serial2iso = (n) => { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000); return d.toISOString().slice(0, 10); };
const addDays = (iso, k) => serial2iso(iso2serial(iso) + k);

function read(file) {
  const wb = XLSX.read(fs.readFileSync(file), { cellDates: false });
  const name = wb.SheetNames.find((n) => n.trim().toLowerCase() === 'compiled data') || wb.SheetNames[0];
  const A = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null });
  const hi = A.findIndex((r) => r && r.map((x) => String(x == null ? '' : x).trim().toLowerCase()).includes('date') && r.map((x) => String(x == null ? '' : x).trim().toLowerCase()).includes('data'));
  const H = A[hi].map((x) => String(x == null ? '' : x).trim().toLowerCase()), c = (n) => H.indexOf(n);
  const I = { d: c('date'), k: c('data'), p: c('product'), bp: c('bp'), chln: c('channel ln'), ch: c('channel'), dp: c('depot'), cd: c('channel / depot'), sku: c('itemcode'), desc: c('description'), cat: c('frs/frz'), size: c('fp size'), y: c('yield'), v: c('volume') };
  const rows = [];
  for (let i = hi + 1; i < A.length; i++) {
    const r = A[i]; if (!r) continue; const k = String(r[I.k] || '').trim(); if (k !== 'Daily FC' && k !== 'Dispatch') continue;
    const d = typeof r[I.d] === 'number' ? serial2iso(r[I.d]) : String(r[I.d]).slice(0, 10), y = +r[I.y] > 1.5 ? +r[I.y] / 100 : +r[I.y], v = +r[I.v] || 0;
    if (!(v > 0) || !(y > 0)) continue;
    rows.push({ k, d, p: r[I.p], bp: String(r[I.bp] || ''), chln: r[I.chln], ch: r[I.ch], dp: r[I.dp], cd: I.cd >= 0 ? r[I.cd] : '', sku: r[I.sku], desc: r[I.desc], cat: r[I.cat], size: r[I.size], y, v, kg: v * y });
  }
  return { rows };
}

function forecastWeek(model, sat, opts) {
  opts = opts || {};
  const days = DAY.map((_, j) => addDays(sat, j)), L = new Map();
  model.rows.filter((r) => r.k === 'Daily FC' && days.includes(r.d)).forEach((r) => {
    const key = r.bp + '|' + r.sku; let l = L.get(key);
    if (!l) { l = { r, kg: [0, 0, 0, 0, 0, 0, 0] }; L.set(key, l); }
    l.kg[days.indexOf(r.d)] += r.kg;
  });
  (opts.extra || []).forEach((x) => L.set('x' + L.size, { r: x.r, kg: x.kg }));
  const ser = days.map(iso2serial), A = [];
  const r1 = []; r1[2] = 'WEEK ' + (opts.week || 'nn'); r1[14] = 'BOX'; r1[24] = 'Forecasted KGS'; r1[32] = 'Confirmed KGS'; A.push(r1);
  const r2 = []; DAY.forEach((d, j) => { r2[14 + j] = d; r2[24 + j] = d; r2[32 + j] = d; }); A.push(r2);
  const r3 = [null, 'Source.Name', 'Sheet Name', 'CATEGORY', 'PRODUCT', 'SD ROUTE', 'CHANNEL', 'BP CODE', 'CUSTOMER', 'PO', 'SKU', 'DESCRIPTION', 'PACKING', 'PRICE'];
  ser.forEach((s, j) => { r3[14 + j] = s; r3[24 + j] = s; r3[32 + j] = s; }); r3[21] = 'Total KGs'; r3[22] = 'CDP vs Dispatch'; r3[23] = 'Remarks'; r3[31] = 'Total KGs'; r3[39] = 'Confirmed'; A.push(r3);
  let i = 0;
  for (const l of L.values()) {
    const r = l.r, row = [null, '0' + (1 + (i % 9)) + '. Synthetic Region - SYN.xlsx', 'SYN', r.cat, r.p, r.dp || 'ROUTE', r.chln || r.ch, r.bp, (opts.names || {})[r.bp] || ('Synthetic customer ' + r.bp), 1, typeof r.sku === 'string' && /^\d+$/.test(r.sku) ? +r.sku : r.sku, r.desc, 10, 0];
    l.kg.forEach((q, j) => { row[14 + j] = Math.round(q / 10); row[24 + j] = Math.round(q * 1e6) / 1e6; row[32 + j] = 0; });
    row[21] = l.kg.reduce((a, b) => a + b, 0); row[31] = row[21]; A.push(row); i++;
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[null, 'Synthetic summary']]), 'Summary - Fish');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(A), 'MENA & KSA ORDERS');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[], [null, '01. Synthetic Region - SYN.xlsx', 'Synthetic area']]), 'Legend');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
}

// a month-to-date Dispatch Summary: every dispatch from monthStart to upTo, at a fixed time of day (10:15 by default, so the
// midnight rule moves nothing), unless opts.times maps "bp|sku|date" to minutes after midnight
function dispatchMTD(model, monthStart, upTo, opts) {
  opts = opts || {};
  const A = [['Pallet Number', 'Dispatch On', 'Shipment Dispatched on', 'Planned Delivery Date', 'Order Code', 'Material Type', 'Customer Name', 'Product code', 'Product name', 'Customer Code', 'Grade/Size', 'Order Series', 'MC', 'ERP Weight(kg)']];
  let pal = 700000, ord = 1;
  const rows = model.rows.filter((r) => r.k === 'Dispatch' && r.d >= monthStart && r.d <= upTo).concat(opts.extra || []);
  rows.forEach((r) => {
    const tm = (opts.times || {})[r.bp + '|' + r.sku + '|' + r.d], t = tm == null ? 615 : tm, dt = iso2serial(r.d) + t / 1440, o = 'SSO' + String(ord++).padStart(6, '0');
    const parts = r.kg > 400 ? [r.kg / 2, r.kg / 2] : [r.kg];
    parts.forEach((kg) => A.push([pal++, dt, dt, null, o, r.p === 'Orvex' ? 'TAKWEEN ORVEXS' : 'TAKWEEN FISH', (opts.names || {})[r.bp] || ('Synthetic customer ' + r.bp), /^\d+$/.test(String(r.sku)) ? +r.sku : r.sku, r.desc, r.bp, String(r.size || ''), 'SSO', Math.max(1, Math.round(kg / 10)), Math.round(kg * 1e6) / 1e6]));
  });
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(A);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet');
  return XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
}

module.exports = { read, forecastWeek, dispatchMTD, iso2serial, serial2iso, addDays };

if (require.main === module) {
  const [src, out] = process.argv.slice(2);
  if (!src || !out) { console.error('Usage: node tools/make-builder-files.cjs <compiled.xlsx> <outdir>'); process.exit(2); }
  fs.mkdirSync(out, { recursive: true }); const m = read(src);
  ['2026-08-29', '2026-09-05', '2026-09-12', '2026-09-19'].forEach((s) => fs.writeFileSync(path.join(out, 'forecast-week-' + s + '-synthetic.xlsx'), forecastWeek(m, s)));
  fs.writeFileSync(path.join(out, 'dispatch-mtd-2026-09-10-synthetic.xlsx'), dispatchMTD(m, '2026-09-01', '2026-09-10'));
  fs.writeFileSync(path.join(out, 'dispatch-mtd-2026-09-24-synthetic.xlsx'), dispatchMTD(m, '2026-09-01', '2026-09-24'));
  console.log('written to', out, '·', m.rows.length, 'Daily FC / Dispatch rows read');
}
