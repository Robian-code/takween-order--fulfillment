/* Synthetic test files (no real data): Compiled Data CSV/XLSX + an item master with the same columns as the
 * user's Item_Master sample. Usage: node tools/make-test-data.cjs [outDir] [rows] */
'use strict';
const fs = require('fs'), path = require('path');
global.self = global;
const XLSX = require('../vendor/xlsx.full.0.18.5.min.js');
require('./synth.js');
// v1.31: invented Trade/Imports and TAKWEEN items beyond Orvex and Lumora (rows for them are injected by a test)
const SRC_EXTRA = [
  { code: '9301990000100', d: 'Frs-Celtra-HOG-2-3-1x20-NOR-SYN-NB', p: 'Celtra', size: '2-3', src: 'Trade/Imports', type: 'Head On Gutted', pack: 'Chilled 1x20' },
  { code: '9301990000101', d: 'Frs-Celtra-HOG-4-5-1x20-NOR-SYN-NB', p: 'Celtra', size: '4-5', src: 'Trade/Imports', type: 'Head On Gutted', pack: 'Chilled 1x20' },
  { code: '9401990000100', d: 'Frs-FishCommon-Mixed-1x16XQSYNBR', p: 'Ferra Mix', size: 'Mixed', src: 'TAKWEEN', type: 'Ferra Basic', pack: 'Chilled 1x16 kg' },
  { code: '9401990000101', d: 'FISH-Milk-1x16-XQ-SYN-NB', p: 'Ferra Mix', size: 'Mixed', src: 'TAKWEEN', type: 'Fish Milk', pack: 'Chilled 1x16 kg' }];
function make(outDir, rows) {
  fs.mkdirSync(outDir, { recursive: true });
  const g = self.OFSynth.generate({ rows: rows || 15000, seed: 20260924, format: 'csv' });
  fs.writeFileSync(path.join(outDir, 'compiled-data-synthetic.csv'), self.OFSynth.toCsv(g, false));
  const gx = self.OFSynth.generate({ rows: rows || 15000, seed: 20260924, format: 'xlsx' });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(self.OFSynth.toSheetAoa(gx)), 'Compiled Data');
  fs.writeFileSync(path.join(outDir, 'compiled-data-synthetic.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }));
  // item master from the SKUs in the synthetic data
  const sku = new Map();
  g.rows.forEach((r) => { const c = String(r[8]).trim(), d = String(r[9]).trim(); if (c && !sku.has(c) && /^(orvex|lumora)$/i.test(String(r[3]).trim())) sku.set(c, { d, p: String(r[3]).trim(), cat: String(r[10]).trim(), size: String(r[18]).trim(), fp: String(r[11]).trim() }); });
  const H = ['S#', 'ITEM CODE', 'Item Descriptions', 'FP Size', 'Quality', 'Product', 'Product Type', 'Yield %-Y 2025', 'Prd Mjr', 'CP/ Types', 'Frzn/Frsh', 'HO Size', 'Sub Group Prd 2', 'Packing Type', 'HO Size Range', 'Yield %-Y 2026', 'Item DescriptionW/O Sapace', 'Item Code 2', 'Packing'];
  const aoa = [H]; let n = 0;
  [...sku.entries()].forEach(([code, s], i) => {
    if (i % 9 === 4) return; // ~11% of SKUs missing from the master
    const orvex = /orvex/i.test(s.p), peeled = /-PD|PDTO|PD-/.test(s.d), hl = /-HL-/.test(s.d);
    const q = ['Grade-A', 'Grade-A', 'Grade-B', 'Grade-C'][i % 4];
    const type = orvex ? (peeled ? 'Peeled' : hl ? 'Raw Head Less' : 'Raw Head On') : (/NSB|SONF/.test(s.d) ? 'Fillet' : 'Whole Round');
    const cp = s.cat === 'Consumer Pack' ? 'CP Retail' : 'Bulk';
    const pack = /1x16/.test(s.d) ? 'Chilled 1x16 kg' : /1x10/.test(s.d) ? 'IQF 1x10 kg' : /6x2/.test(s.d) ? 'Frozen 6x2 kg' : /4x450/.test(s.d) ? 'Tray 4x450 g' : 'Other';
    const sci = i % 7 === 0; // like Excel's "1.30E+12" in a CSV: can't match by code, falls back to the description
    const codeOut = sci ? Number(code).toExponential(2).toUpperCase().replace('E+', 'E+') : code;
    aoa.push([++n, codeOut, s.d, s.fp, q, s.p, type, '100.00%', orvex ? 'Orvex' : 'Fish', cp, s.cat === 'Frozen' ? 'Frozen' : 'Fresh', s.size, orvex ? (peeled ? 'Peeled Products' : 'Head On product') : 'Lumora', pack, s.size, '100%', s.d.replace(/\s+/g, ''), codeOut, 10]);
  });
  const esc = (v) => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  fs.writeFileSync(path.join(outDir, 'item-master-synthetic.csv'), aoa.map((r) => r.map(esc).join(',')).join('\r\n'));
  // v3.0.7: the same item master with invented "Packing" values (KG per tray or carton), for trays at SKU level: read from
  // the item's description — a 450 g tray 0.45, a 400 g pack written "400 g", cartons 16 / 10 / 2 — plus one Consumer Pack
  // left blank, one bulk item at 0 (not usable) and one Consumer Pack at 450 (grams written as KG: the page warns).
  // Writes beside it what each item (by description) should read as, worked out here.
  { const want = {}; let cpBlank = 0, zero = 0, grams = 0;
    const aop = aoa.map((r, i) => { if (!i) return r; const d = String(r[2]), x = r.slice(); let v, kg;
      if (/4x450/i.test(d)) { if (!grams) { grams = 1; v = 450; kg = 450; } else if (!cpBlank) { cpBlank = 1; v = ''; kg = null; } else { v = 0.45; kg = 0.45; } }
      else if (/6x400g/i.test(d)) { v = '400 g'; kg = 0.4; }
      else if (/1x16/.test(d)) { v = 16; kg = 16; } else if (/6x2/.test(d)) { if (!zero) { zero = 1; v = 0; kg = null; } else { v = 2; kg = 2; } } else if (/1x10/.test(d)) { v = 10; kg = 10; } else { v = ''; kg = null; }
      x[18] = v; want[d] = { code: String(r[1]), kg }; return x; });
    fs.writeFileSync(path.join(outDir, 'item-master-packing-synthetic.csv'), aop.map((r) => r.map(esc).join(',')).join('\r\n'));
    const nop = aoa.map((r) => r.slice(0, 18));   /* and one without the Packing column */
    fs.writeFileSync(path.join(outDir, 'item-master-nopacking-synthetic.csv'), nop.map((r) => r.map(esc).join(',')).join('\r\n'));
    fs.writeFileSync(path.join(outDir, 'item-master-packing-synthetic.expect.json'), JSON.stringify(want, null, 1));
    // v3.0.12: the layout of your item master — "Packing" (column T) is the whole pack and "Packs" (column Z) is ONE tray.
    // Consumer Packs come 4 trays to a pack (4x450 g → Packing 1.8, Packs 0.45; 6x400g → Packing 2.4, Packs 0.4); bulk
    // cartons keep the same number in both. Trays must be weight ÷ Packs, never ÷ Packing.
    const H2 = aop[0].concat(['Packs']), want2 = {};
    const aopz = [H2].concat(aop.slice(1).map((r) => { const d = String(r[2]), w = want[d] || {}, x = r.slice(); let tray = w.kg, pack = w.kg;
      if (w.kg != null && w.kg < 25 && /4x450|6x400g/i.test(d)) pack = Math.round(w.kg * (/6x400g/i.test(d) ? 6 : 4) * 1000) / 1000;
      x[18] = pack == null ? '' : pack; x.push(tray == null ? '' : tray); want2[d] = { code: String(r[1]), packs: tray == null ? null : tray, packing: pack == null ? null : pack }; return x; }));
    fs.writeFileSync(path.join(outDir, 'item-master-packs-synthetic.csv'), aopz.map((r) => r.map(esc).join(',')).join('\r\n'));
    fs.writeFileSync(path.join(outDir, 'item-master-packs-synthetic.expect.json'), JSON.stringify(want2, null, 1)); }
  // v1.31: the same items with the columns of the user's newer sample, including "Source" (TAKWEEN own farms or Trade/Imports):
  // Orvex comes from both sources (merged into one product), Lumora from TAKWEEN, a few older items have no Source, and
  // two products the orders do not carry by default — Celtra (Trade/Imports) and Ferra Mix (TAKWEEN) — are added for the
  // rows a test injects (SRC_EXTRA). All codes and names are invented.
  const HS = ['S#', 'ITEM CODE', 'Item Descriptions', 'FP Size', 'Quality', 'Source', 'Product', 'Product Type', 'Yield %-Y 2025', 'Prd Mjr', 'CP/ Types', 'Frzn/Frsh', 'HO Size', 'Sub Group Prd 2', 'Packing Type', 'HO Size Range', 'Yield %-Y 2026', 'Item DescriptionW/O Sapace', 'Item Code 2', 'Packing', 'Corrected Yeild', 'Packing convertion remarks', 'Unique Identification', 'Revised HO Size as per Sudheer', 'CHECK'];
  const aos = [HS];
  aoa.slice(1).forEach((r, i) => { const orvex = /orvex/i.test(r[5]), src = i % 13 === 5 ? '' : orvex && i % 3 === 1 ? 'Trade/Imports' : 'TAKWEEN';
    // v2.1: written as a hand-filled column really is — some lower case, some with spaces around the slash; the same meaning
    const raw = src === 'TAKWEEN' && i % 7 === 3 ? 'takween' : src === 'Trade/Imports' && i % 2 === 0 ? 'Trade / Imports' : src;
    aos.push([r[0], r[1], r[2], r[3], r[4], raw, r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16], r[17], r[18], '100%', '', String(r[2]).toLowerCase().replace(/[^a-z0-9]/g, ''), r[11], src ? 'TRUE' : '#N/A']); });
  SRC_EXTRA.forEach((x, i) => aos.push([9000 + i, x.code, x.d, x.size, 'Grade-A', x.src, x.p, x.type, '', x.p === 'Celtra' ? 'Celtra' : 'Ferra Mix', 'Bulk', 'Fresh', x.size, x.p, x.pack, x.size, '100%', x.d, x.code, x.pack === 'Chilled 1x20' ? 20 : 16, '100%', '', x.d.toLowerCase().replace(/[^a-z0-9]/g, ''), x.size, '']));
  fs.writeFileSync(path.join(outDir, 'item-master-source-synthetic.csv'), aos.map((r) => r.map(esc).join(',')).join('\r\n'));
  // customer master for the customer codes (BP) in the synthetic data — same columns as the user's sample, invented names
  const bps = [...new Set(g.rows.map((r) => String(r[4] || '').trim()).filter((c) => c && c !== '(none)'))].sort();
  const CH = ['Sl', 'Meridian Code', 'LN Customer', 'Customer Name', 'Country', 'ChRegion', 'Channel Region', 'Channel Major', 'Channel Manager (RSM)', 'RSM', 'ASM', 'Sales Rep.', 'City1', 'Area', 'Customer Group', 'Line of Business ', 'Status', 'Item Code', 'Channel - Final', 'Depot', 'Remarks'];
  const words = ['Al Noor', 'Gulf Star', 'Red Sea', 'Oasis', 'Desert Rose', 'Palm', 'Crescent', 'Falcon', 'Coral', 'Pearl', 'Horizon', 'Najd'];
  const kinds = ['Trading', 'Restaurants', 'Hypermarket', 'Foods', 'Catering', 'Seafood Co.'];
  const rsm = ['RSM Alpha', 'RSM Beta', 'RSM Gamma'], area = ['KSA-Western Region', 'KSA-Central Region', 'KSA-Eastern Region', 'KSA-Southern Region'], grp = ['Traditional Trade', 'Modern Trade', 'HORECA', 'Key Accounts'];
  const cm = [CH]; let nc = 0;
  bps.forEach((bp, i) => {
    if (i % 10 === 3) return; // ~10% of customers missing from the master
    cm.push([++nc, 10001000 + i, bp, words[i % words.length] + ' ' + kinds[(i * 7) % kinds.length] + ' ' + (i + 1), 'Saudi Arabia', 'MES', 'MENA-Saudi Arabia', i % 3 ? 'Retail' : 'Venue Dining FS', rsm[i % 3], rsm[i % 3], 'ASM ' + (1 + (i % 5)), 'Rep ' + (1 + (i % 9)),
      ['Westport', 'Centralia', 'Eastbay', 'Makkah'][i % 4], area[i % 4], grp[i % 4], i % 6 === 0 ? '#N/A' : 'Restaurant', 'Active', bp, i % 3 ? 'Retail' : 'Venue Dining FS', ['Westport', 'Centralia', 'Eastbay'][i % 3], '']);
  });
  fs.writeFileSync(path.join(outDir, 'customer-master-synthetic.csv'), cm.map((r) => r.map(esc).join(',')).join('\r\n'));
  // v3.0.8: masters that disagree with the workbook on purpose, and Actual Sales built from the workbook's own dispatch, for
  // "the masters win" and Plan vs Sales. Every changed value and every expected sum is written beside them, worked out here.
  { const firstOf = {}; g.rows.forEach((r) => { const bp = String(r[4] || '').trim(); if (bp && bp !== '(none)' && !firstOf[bp]) firstOf[bp] = r; });
    const im = aoa.map((r, i) => { if (!i) return r; const x = r.slice(); if (i % 4 === 1 && x[9] !== 'CP Retail') x[10] = x[10] === 'Frozen' ? 'Fresh' : 'Frozen'; if (i % 6 === 2) x[12] = 'Synthetic Group ' + (1 + i % 3); return x; });
    const wantI = {}; im.slice(1).forEach((r) => { wantI[String(r[2])] = { c: r[9] === 'CP Retail' ? 'Consumer Pack' : r[10], g: r[12] }; });
    fs.writeFileSync(path.join(outDir, 'item-master-override-synthetic.csv'), im.map((r) => r.map(esc).join(',')).join('\r\n'));
    const wantC = {}; const cmo = cm.map((r, i) => { if (!i) return r; const x = r.slice(), bp = String(x[2]), d = firstOf[bp]; const chRaw = String(d[6]).trim();
      x[18] = i % 4 === 2 ? 'Synthetic Channel' : chRaw; x[7] = x[18]; x[19] = i % 3 === 1 ? 'Synthetic Depot ' + (1 + i % 2) : ''; x[6] = String(d[26]).trim();
      wantC[bp] = { ch: x[18], changedCh: i % 4 === 2, dp: x[19] || null }; return x; });
    fs.writeFileSync(path.join(outDir, 'customer-master-override-synthetic.csv'), cmo.map((r) => r.map(esc).join(',')).join('\r\n'));
    fs.writeFileSync(path.join(outDir, 'masters-override-synthetic.expect.json'), JSON.stringify({ items: wantI, customers: wantC }, null, 1));
    // Actual Sales: about 60 % of the dispatch lines become a sale to the same customer, 60–100 % of the quantity
    const SH = require('./make-meridian.cjs').makeActualSales({ n: 1 }).aoa[0], col = (h) => SH.indexOf(h); let seed = 20261115; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const sa = [SH], ex = { total: 0, lines: 0, byCust: {} }; let inv = 51000000;
    g.rows.forEach((r) => { if (r[2] !== 'Dispatch') return; const bp = String(r[4] || '').trim(); if (!bp || bp === '(none)' || rnd() > 0.6) return; const f = 0.6 + Math.round(rnd() * 40) / 100, ho = Math.round(r[15] * f * 100) / 100; if (!ho) return;
      const L = new Array(SH.length).fill(null); L[col('Order Data Type')] = 'Invoice Date'; L[col('Customer')] = bp; L[col('Customer Name')] = 'Synthetic customer ' + bp.slice(-3); L[col('Invoice Number')] = String(++inv); L[col('Invoice Date')] = r[1];
      L[col('Weight')] = Math.round(r[14] * f * 100) / 100; L[col('HO Volume-2')] = ho; L[col('Channel Major-2')] = String(r[6]).trim(); L[col('Channel Region-2')] = String(r[26]).trim(); L[col('Terrotory')] = String(r[7] || '').trim() || null;
      L[col('Item 2')] = r[8]; L[col('Item Description 2')] = r[9]; L[col('Product-2')] = r[3]; L[col('Frzn/Frsh')] = r[10]; L[col('HO Size Range')] = r[18]; L[col('Amount -SAR 2')] = Math.round(ho * 30 * 100) / 100; L[col('Currency')] = 'SAR';
      sa.push(L); ex.lines++; ex.total += ho; ex.byCust[bp] = (ex.byCust[bp] || 0) + ho; });
    const wbs = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbs, XLSX.utils.aoa_to_sheet(sa), 'data');
    fs.writeFileSync(path.join(outDir, 'actual-sales-from-dispatch-synthetic.xlsx'), XLSX.write(wbs, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }));
    fs.writeFileSync(path.join(outDir, 'actual-sales-from-dispatch-synthetic.expect.json'), JSON.stringify(ex, null, 1));
    // v3.0.9: Consumer Pack sales that happen after a transit time per depot, with returns, for the 360 Consumer Pack page.
    // Every CP dispatch line is sold at its depot on dispatch date + the depot's transit days (70–100 % of it); every 4th
    // sale is followed the next day by a return of 10–30 % (every sale, for two customers). The transit time is set per
    // depot as the dashboard reads it (the DG-Plan map merges e.g. Westport and Valleyton into Western). One depot's sales carry a
    // sales-only depot name, to be paired with its dispatch depot.
    const DMAP = {}; (g.depotMap || []).forEach(([a, b]) => { DMAP[String(a).toLowerCase()] = b; }); const ndep = (raw) => DMAP[raw.toLowerCase()] || (raw === raw.toUpperCase() && raw.length > 3 ? raw.charAt(0) + raw.slice(1).toLowerCase() : raw);
    const TRANSIT = { Western: 2, 'Southridge': 3 }, DEF_T = 1, SALES_ONLY = { northfield: 'Synthetic Sales Point' };
    const cpBps = [...new Set(g.rows.filter((r) => r[2] === 'Dispatch' && String(r[10]).trim() === 'Consumer Pack').map((r) => String(r[4] || '').trim()).filter((c) => c && c !== '(none)'))].sort(), HIGH = new Set(cpBps.slice(0, 2));
    const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }, MN = Object.keys(MON).map((m) => m[0].toUpperCase() + m.slice(1));
    const shift = (s, n) => { const m = String(s).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/); const d = new Date(Date.UTC(2000 + +m[3], MON[m[2].toLowerCase()], +m[1] + n)); return d.getUTCDate() + '-' + MN[d.getUTCMonth()] + '-' + String(d.getUTCFullYear()).slice(2); };
    const iso = (s) => { const m = String(s).match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2})$/); return '20' + m[3] + '-' + String(MON[m[2].toLowerCase()] + 1).padStart(2, '0') + '-' + String(+m[1]).padStart(2, '0'); };
    const cs = [SH], cx = { transit: TRANSIT, def: DEF_T, salesOnly: SALES_ONLY, highReturns: [...HIGH], gross: 0, ret: 0, lines: 0, retLines: 0, byDepot: {}, byCust: {}, sales: [] };
    g.rows.forEach((r) => { if (r[2] !== 'Dispatch' || String(r[10]).trim() !== 'Consumer Pack') return; const bp = String(r[4] || '').trim(), raw = String(r[7] || '').trim(); if (!bp || bp === '(none)' || !raw) return;
      const ho0 = Number(String(r[15]).replace(/[^0-9.\-]/g, '')) || 0; if (!ho0) return; const wr = (Number(String(r[14]).replace(/[^0-9.\-]/g, '')) || 0) / ho0; /* finished-product KG per HO KG of the line */ const nd = ndep(raw), t = TRANSIT[nd] ?? DEF_T, f = 0.7 + Math.round(rnd() * 30) / 100, ho = Math.round(ho0 * f * 100) / 100, dSale = shift(r[1], t);
      const line = (date, q, isRet) => { const L = new Array(SH.length).fill(null); L[col('Order Data Type')] = 'Invoice Date'; L[col('Customer')] = bp; L[col('Customer Name')] = 'Synthetic customer ' + bp.slice(-3); L[col('Invoice Number')] = String(++inv);
        L[col('Invoice Date')] = date; L[col('HO Volume-2')] = q; L[col('Weight')] = Math.round(q * wr * 100) / 100; L[col('Channel Major-2')] = 'Retail'; L[col('Channel Region-2')] = String(r[26]).trim(); L[col('Terrotory')] = SALES_ONLY[raw.toLowerCase()] || raw;
        L[col('Item 2')] = r[8]; L[col('Item Description 2')] = r[9]; L[col('Product-2')] = r[3]; L[col('Frzn/Frsh')] = 'Fresh'; L[col('CP/ Types')] = 'CP Retail'; L[col('HO Size Range')] = r[18]; L[col('Amount -SAR 2')] = Math.round(q * 40 * 100) / 100; L[col('Currency')] = 'SAR';
        cs.push(L); cx.lines++; const k = nd, o = cx.byDepot[k] || (cx.byDepot[k] = { gross: 0, ret: 0 }), c = cx.byCust[bp] || (cx.byCust[bp] = { gross: 0, ret: 0 });
        if (isRet) { cx.ret -= q; o.ret -= q; c.ret -= q; cx.retLines++; } else { cx.gross += q; o.gross += q; c.gross += q; } cx.sales.push([iso(date), raw, bp, q]); };
      line(dSale, ho, false); if (cx.lines % 4 === 0 || HIGH.has(bp)) line(shift(dSale, 1), -Math.round(ho * (0.1 + Math.round(rnd() * 20) / 100) * 100) / 100, true); });
    if (cs.length > 1) { const wbc = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbc, XLSX.utils.aoa_to_sheet(cs), 'data');
      fs.writeFileSync(path.join(outDir, 'actual-sales-cp-transit-synthetic.xlsx'), XLSX.write(wbc, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }));
      fs.writeFileSync(path.join(outDir, 'actual-sales-cp-transit-synthetic.expect.json'), JSON.stringify(cx, null, 1)); }
    // v3.0.9: for the cleaning tool — an item master without two of the workbook's codes, and a customer master with
    // grouping issues (blank, "Unassigned", "CHECK") and missing customers. The expectations are written beside them.
    { const drop = new Set(), keepRows = [aoa[0]]; aoa.slice(1).forEach((r, i) => { if ((i === 2 || i === 5) && !/E\+/.test(String(r[1]))) drop.add(String(r[1])); else keepRows.push(r); });
      fs.writeFileSync(path.join(outDir, 'item-master-clean-synthetic.csv'), keepRows.map((r) => r.map(esc).join(',')).join('\r\n'));
      const kept = aoa.slice(1).filter((r) => !drop.has(String(r[1])) && !/E\+/.test(String(r[1]))).map((r) => String(r[1]));
      const iss = {}; const cmc = cm.map((r, i) => { if (!i) return r; const x = r.slice(); if (i % 7 === 1) { x[18] = 'Unassigned'; iss[x[2]] = 'Channel - Final'; } else if (i % 7 === 4) { x[19] = ''; x[18] = 'CHECK'; iss[x[2]] = 'Channel - Final'; } else if (i % 11 === 5) { x[14] = ''; iss[x[2]] = 'Customer Group'; } return x; });
      fs.writeFileSync(path.join(outDir, 'customer-master-clean-synthetic.csv'), cmc.map((r) => r.map(esc).join(',')).join('\r\n'));
      const inCm = new Set(cm.slice(1).map((r) => String(r[2])));
      fs.writeFileSync(path.join(outDir, 'masters-clean-synthetic.expect.json'), JSON.stringify({ dropped: [...drop], replaceWith: kept.slice(0, 2), issues: iss, notInCm: bps.filter((b) => !inCm.has(b)) }, null, 1)); } }
  // v2.0: a synthetic Meridian Trade sales file in the layout of the user's sample (invented values), with its expected results
  const meridian = require('./make-meridian.cjs').makeMeridian(outDir, XLSX, fs, path);
  // v3.0.3: the two-species November layout ("Product-2", and the same file with a plain "Product" header) and a November workbook
  const MM = require('./make-meridian.cjs');
  MM.makeMeridianSpecies(outDir, XLSX, fs, path); MM.makeMeridianSpecies(outDir, XLSX, fs, path, { productHeader: 'Product', name: 'meridian-species-product-synthetic' });
  { const AS = MM.makeActualSales({ n: 800 }), wbA = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbA, XLSX.utils.aoa_to_sheet(AS.aoa), 'data');   /* v3.0.6: the Actual Sales layout */
    fs.writeFileSync(path.join(outDir, 'actual-sales-synthetic.xlsx'), XLSX.write(wbA, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }));
    fs.writeFileSync(path.join(outDir, 'actual-sales-synthetic.expect.json'), JSON.stringify(AS.expect, null, 1)); }
  const gn = self.OFSynth.generate({ rows: 9000, seed: 20261109, format: 'xlsx', year: 2026, month: 10, lastDay: 9 }), wbn = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wbn, XLSX.utils.aoa_to_sheet(self.OFSynth.toSheetAoa(gn)), 'Compiled Data');
  fs.writeFileSync(path.join(outDir, 'compiled-data-nov-synthetic.xlsx'), XLSX.write(wbn, { type: 'buffer', bookType: 'xlsx', compression: true, bookSST: true }));
  return { skus: sku.size, items: n, customers: bps.length, inMaster: nc, meridian: meridian.rows };
}
if (require.main === module) console.log(make(process.argv[2] || path.join(__dirname, '..', 'samples'), +process.argv[3] || 15000));
module.exports = { make, SRC_EXTRA };
