/* Synthetic Meridian Trade sales (v2.0): the column layout of the user's Trade sample (read locally for its layout only)
 * with invented values — no real customer, invoice, quantity or amount. Plants one of each problem the import must catch,
 * and writes the expected results beside it, worked out here independently of the dashboard's code. */
function makeMeridian(outDir, XLSX, fs, path) {
  let seed = 20261031; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  const H = ['Order Data Type', 'Year', 'Period', 'Week', 'Week Num', 'Days Num', 'Customer', 'Customer Name', 'Country', 'Invoice Number', 'Invoice Date', 'Order Date', 'Loading Date', 'Planned Delivery Date', 'Price', 'Weight', 'Currency', 'Invoice Amount', 'Payment Terms', 'Sales Order', 'Sales Order Status',
    'Channel Region-2', 'ChMajor-2', 'Channel Major-2', 'ChMinor-2', 'Channel Minor-2', 'Item 2', 'Item Description 2', 'Size 2', 'Quality-2', 'Product-2', 'Product Type 2', 'Yield %-2', 'Prd Mjr 2', 'Amount -SAR 2', 'Diff 2', 'HO Volume-2', 'ASP HO', 'Data Source-2', 'Manager', 'RSM', 'Terrotory', 'Area Des',
    'Customer Group', 'Sub Group 1', 'Sub Group Prd 2', 'Frzn/Frsh', 'Packing Type', 'Customer Name 2', 'HO Size', 'HO Size Range', 'CP/ Types', 'Business Partner type', 'Line of Business Desc.', 'Group For Target', 'Country-2', 'UOM'];
  const ITEMS = [['9301990000100', 'Frs-Celtra-HOG-2-3-1x20-NOR-SYN-NB', '2-3 kg', 'Celtra'], ['9301990000101', 'Frs-Celtra-HOG-4-5-1x20-NOR-SYN-NB', '4-5 kg', 'Celtra'], ['9301990000102', 'Frs-Celtra-HOG-5-6-1x20-NOR-SYN-NB', '5-6 kg', 'Celtra'],
    ['9302990000100', 'Frs-Varnia-WR-600-800-1x10-EGY-NB', '600-800 g', 'Varnia'], ['9302990000101', 'Frs-Varnia-WR-800-1000-1x10-EGY-NB', '800-1000 g', 'Varnia']];
  const CH = [['Venue Dining FS', 'Westport', 'Westport', 'KSA-Western Region'], ['Retail', 'Centralia', 'Centralia', 'KSA -Central Region'], ['Processor FS', 'Eastbay', 'Eastbay', 'KSA- Eastern Region']];
  const serial = (y, m, d, h) => (Date.UTC(y, m - 1, d, h || 9) / 864e5) + 25569;
  const rows = [], expect = { months: {}, excluded: { date: 0, zero: 0, cust: 0, unit: 0, takween: 0 }, identicalInFile: 0, credits: 0 };
  let inv = 22610000, so = 478000;
  const add = (o) => { const it = o.item, ch = o.ch || pick(CH), cu = o.cust === '' ? '' : (o.cust || 'TKWP9' + String(10000 + Math.floor(rnd() * 40)).slice(1)), kg = o.kg, price = 40 + Math.floor(rnd() * 30);
    const r = { 'Order Data Type': 'Invoice Date', 'Year': 2026, 'Period': o.m, 'Week': 36 + o.d % 5, 'Week Num': (36 + o.d % 5) + ' Week #' + (36 + o.d % 5), 'Days Num': 'Day #' + o.d, 'Customer': cu, 'Customer Name': cu ? 'Synthetic Trade Customer ' + cu.slice(-2) : '', 'Country': ' Saudi Arabia',
      'Invoice Number': String(o.inv || ++inv), 'Invoice Date': o.noDate ? null : serial(2026, o.m, o.d, 10), 'Order Date': serial(2026, o.m, Math.max(1, o.d - 1), 8), 'Loading Date': serial(2026, o.m, o.d, 6), 'Planned Delivery Date': serial(2026, 10, 31, 9),
      'Price': price, 'Weight': kg, 'Currency': 'SAR', 'Invoice Amount': Math.round(price * kg * 10) / 10, 'Payment Terms': pick(['Ex-Works', 'FOB']), 'Sales Order': o.so || ('MSO' + (++so)), 'Sales Order Status': pick(['Closed', 'In Process']),
      'Channel Region-2': 'KSA', 'ChMajor-2': 0, 'Channel Major-2': ch[0], 'ChMinor-2': 0, 'Channel Minor-2': ch[1], 'Item 2': it[0], 'Item Description 2': it[1], 'Size 2': it[2], 'Quality-2': 'Grade-A', 'Product-2': o.prod || it[3], 'Product Type 2': it[3] === 'Celtra' ? 'Head on Gutted' : 'Whole Round',
      'Yield %-2': 1, 'Prd Mjr 2': 'Fish', 'Amount -SAR 2': Math.round(price * kg * 10) / 10, 'Diff 2': 0, 'HO Volume-2': kg, 'ASP HO': price, 'Data Source-2': 0, 'Manager': 0, 'RSM': 0, 'Terrotory': ch[2], 'Area Des': ch[3], 'Customer Group': 'Synthetic Group', 'Sub Group 1': 0,
      'Sub Group Prd 2': o.prod || it[3], 'Frzn/Frsh': 'Fresh', 'Packing Type': 'Fresh 1x20 kg', 'Customer Name 2': cu ? 'Synthetic Trade Customer ' + cu.slice(-2) : '', 'HO Size': it[2], 'HO Size Range': it[2], 'CP/ Types': 'Bulk', 'Business Partner type': 'Traditional FS', 'Line of Business Desc.': 'Independent Restaurant', 'Group For Target': 0, 'Country-2': 'Saudi Arabia', 'UOM': o.unit || 'KG' };
    rows.push(r); return r; };
  const ok = (o) => { const r = add(o), k = (o.m === 9 ? '2026-09' : '2026-10') + '|' + (o.prod || o.item[3]), x = expect.months[k] || (expect.months[k] = { kg: 0, credits: 0, rows: 0 }); x.kg += o.kg; x.rows++; if (o.kg < 0) { x.credits += o.kg; expect.credits++; } return r; };
  for (let i = 0; i < 110; i++) ok({ m: i < 55 ? 9 : 10, d: 1 + Math.floor(rnd() * 28), item: pick(ITEMS), kg: Math.round((20 + rnd() * 400) * 10) / 10 });
  [[9, 12, 0], [10, 5, 1], [10, 20, 3]].forEach((c) => ok({ m: c[0], d: c[1], item: ITEMS[c[2]], kg: -Math.round((5 + rnd() * 60) * 10) / 10, inv: String(22660000 + c[1]), so: 'RSO' + (89000 + c[1]) }));
  add({ m: 9, d: 14, item: ITEMS[0], kg: 55.5, noDate: true }); expect.excluded.date++;
  add({ m: 9, d: 15, item: ITEMS[1], kg: 0 }); expect.excluded.zero++;
  add({ m: 10, d: 2, item: ITEMS[3], kg: 80.2, cust: '' }); expect.excluded.cust++;
  add({ m: 10, d: 3, item: ITEMS[2], kg: 12, unit: 'CTN' }); add({ m: 10, d: 4, item: ITEMS[4], kg: 9, unit: 'CTN' }); expect.excluded.unit += 2;
  add({ m: 9, d: 16, item: ['9401990000200', 'Frs-Lumora-WR-500-700-1x10-XQ-BR', '500-700 g', 'Lumora'], kg: 140.4, prod: 'Lumora' }); expect.excluded.takween++;
  const twin = Object.assign({}, rows[9]); rows.push(twin); expect.identicalInFile = 1; /* an identical line inside the file is kept and counted (the layout has no line number) */
  { const k = (twin['Period'] === 9 ? '2026-09' : '2026-10') + '|' + twin['Product-2'], x = expect.months[k]; x.kg += twin['Weight']; x.rows++; }
  Object.keys(expect.months).forEach((k) => { const x = expect.months[k]; x.kg = Math.round(x.kg * 10) / 10; x.credits = Math.round(x.credits * 10) / 10; });
  expect.rows = rows.length; expect.imported = rows.length; expect.eligibleRows = Object.values(expect.months).reduce((a, x) => a + x.rows, 0);
  expect.eligibleKg = Math.round(Object.values(expect.months).reduce((a, x) => a + x.kg, 0) * 10) / 10;
  const ws = XLSX.utils.aoa_to_sheet([H].concat(rows.map((r) => H.map((h) => r[h])))), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  fs.writeFileSync(path.join(outDir, 'meridian-trade-synthetic.xlsx'), XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }));
  const HU = H.filter((h) => h !== 'UOM'), ws2 = XLSX.utils.aoa_to_sheet([HU].concat(rows.map((r) => HU.map((h) => r[h])))), wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, ws2, 'Sheet1'); /* the user's layout has no unit column */
  fs.writeFileSync(path.join(outDir, 'meridian-trade-synthetic-nounit.xlsx'), XLSX.write(wb2, { bookType: 'xlsx', type: 'buffer' }));
  expect.noUnitEligibleRows = expect.eligibleRows + expect.excluded.unit; /* without a unit column the two carton lines count as KG */
  fs.writeFileSync(path.join(outDir, 'meridian-trade-synthetic.expect.json'), JSON.stringify(expect, null, 1));
  return expect;
}
/* v3.0.3: the layout of the user's second sample (read locally for its layout only; nothing from it is here, not even its
 * counts): the same 56 columns without a unit column, two species in "Product-2" (column AE), depot names in
 * "Channel Minor-2" and the size group in "HO Size Range" (written with spaces around some values). Every value and count
 * is invented: one month (November 2026), Celtra in three sizes, Quellon in two size groups, Retail, Venue Dining FS and
 * one Bidhalls line, a few credits, invented customers and invoices. The expected results are worked out here, apart
 * from the dashboard. */
function makeMeridianSpecies(outDir, XLSX, fs, path, opt) {
  opt = opt || {}; let seed = 20261110; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  const H = ['Order Data Type', 'Year', 'Period', 'Week', 'Week Num', 'Days Num', 'Customer', 'Customer Name', 'Country', 'Invoice Number', 'Invoice Date', 'Order Date', 'Loading Date', 'Planned Delivery Date', 'Price', 'Weight', 'Currency', 'Invoice Amount', 'Payment Terms', 'Sales Order', 'Sales Order Status',
    'Channel Region-2', 'ChMajor-2', 'Channel Major-2', 'ChMinor-2', 'Channel Minor-2', 'Item 2', 'Item Description 2', 'Size 2', 'Quality-2', opt.productHeader || 'Product-2', 'Product Type 2', 'Yield %-2', 'Prd Mjr 2', 'Amount -SAR 2', 'Diff 2', 'HO Volume-2', 'ASP HO', 'Data Source-2', 'Manager', 'RSM', 'Terrotory', 'Area Des',
    'Customer Group', 'Sub Group 1', 'Sub Group Prd 2', 'Frzn/Frsh', 'Packing Type', 'Customer Name 2', 'HO Size', 'HO Size Range', 'CP/ Types', 'Business Partner type', 'Line of Business Desc.', 'Group For Target', 'Country-2'];
  const SAL = [['9301990000100', 'Frs-Celtra-HOG-2-3-1x20-NOR-SYN-NB', '2-3 kg'], ['9301990000101', 'Frs-Celtra-HOG-4-5-1x20-NOR-SYN-NB', '4-5 kg'], ['9301990000102', 'Frs-Celtra-HOG-5-6-1x20-NOR-SYN-NB', '5-6 kg']];
  const SBS = [['9304990000100', 'Frs-QuellonB-WR-400-600-1x20-SYN-NB', '400/600', ' 400g-600g '], ['9304990000101', 'Frs-QuellonB-WR-600-800-1x20-SYN-NB', '600/800', '600g-800g']];
  const DEP = [['Retail', 'Westport', 'Westport', 'KSA-Western Region'], ['Retail', 'Frontera', 'Frontera', 'KSA-Northern Region'], ['Retail', 'Valleyton', 'Valleyton', 'KSA-Western Region'], ['Retail', 'Eastbay', 'Eastbay', 'KSA- Eastern Region'],
    ['Venue Dining FS', 'Westport', 'Westport', 'KSA-Western Region'], ['Venue Dining FS', 'Frontera', 'Frontera', 'KSA-Northern Region']];
  const serial = (d, h) => (Date.UTC(2026, 10, d, h) / 864e5) + 25569;
  const rows = [], ex = { rows: 0, kg: 0, credits: 0, creditKg: 0, byP: {}, byCh: {}, byDp: {}, bySz: {}, byPSz: {}, byChP: {}, byDpP: {}, nByP: {}, nPSz: {}, lastDay: '' };
  let inv = 33410000, so = 512000, cu = 0;
  const add = (o) => { const ch = o.dep, kg = o.kg, price = 30 + Math.floor(rnd() * 40), code = 'TKMS9' + String(10000 + (++cu)).slice(1), p = o.sp === 'Celtra' ? 'Celtra' : 'Quellon';
    const it = o.sp === 'Celtra' ? o.item : SBS[o.sb || 0], szg = o.sp === 'Celtra' ? it[2] : it[3];
    const r = { 'Order Data Type': 'Invoice Date', 'Year': 2026, 'Period': 11, 'Week': o.d < 9 ? 45 : 46, 'Week Num': (o.d < 9 ? 45 : 46) + ' Week #' + (o.d < 9 ? 45 : 46), 'Days Num': 'Day #' + o.d, 'Customer': code, 'Customer Name': 'Synthetic Retail Group', 'Country': 'Saudi Arabia',
      'Invoice Number': String(++inv), 'Invoice Date': serial(o.d, 8 + Math.floor(rnd() * 12)) + rnd() / 100, 'Order Date': serial(Math.max(1, o.d - 1), 7), 'Loading Date': serial(o.d, 5), 'Planned Delivery Date': serial(10, 9),
      'Price': price, 'Weight': kg, 'Currency': 'SAR', 'Invoice Amount': Math.round(price * kg * 10) / 10, 'Payment Terms': pick(['Credit 30', 'Credit 60']), 'Sales Order': o.so || ('MSO' + (++so)), 'Sales Order Status': pick(['Closed', 'Closed', 'Closed', 'In Process']),
      'Channel Region-2': 'KSA', 'ChMajor-2': 'RT', 'Channel Major-2': ch[0], 'ChMinor-2': 'JED', 'Channel Minor-2': ch[1], 'Item 2': +it[0], 'Item Description 2': it[1], 'Size 2': it[2], 'Quality-2': 'Grade-A', [opt.productHeader || 'Product-2']: p, 'Product Type 2': p === 'Celtra' ? 'Head on Gutted' : 'Whole Round',
      'Yield %-2': 1, 'Prd Mjr 2': p === 'Celtra' ? 'Fish' : 'Sourced Fish Products', 'Amount -SAR 2': Math.round(price * kg * 10) / 10, 'Diff 2': 0, 'HO Volume-2': kg, 'ASP HO': price, 'Data Source-2': 0, 'Manager': 'Synthetic Manager', 'RSM': 'Synthetic RSM', 'Terrotory': ch[2], 'Area Des': ch[3],
      'Customer Group': pick(['Synthetic Key Accounts', 'Synthetic Traditional']), 'Sub Group 1': 'Synthetic', 'Sub Group Prd 2': p === 'Celtra' ? 'Celtra' : 'Other Species', 'Frzn/Frsh': 'Fresh', 'Packing Type': 'Fresh 1x20 kg', 'Customer Name 2': 'Synthetic Retail Group',
      'HO Size': it[2], 'HO Size Range': szg, 'CP/ Types': 'Bulk', 'Business Partner type': pick(['Hypermarket', 'Supermarket', 'Restaurant']), 'Line of Business Desc.': pick(['Retail Chain', 'Independent Restaurant', 'Hotel']), 'Group For Target': 0, 'Country-2': pick(['Saudi Arabia', ' Saudi Arabia']) };
    rows.push(r);
    const sz = szg.trim(), dp = ch[1], k2 = (o2, k, v) => { o2[k] = Math.round(((o2[k] || 0) + v) * 10) / 10; };
    ex.rows++; ex.kg = Math.round((ex.kg + kg) * 10) / 10; if (kg < 0) { ex.credits++; ex.creditKg = Math.round((ex.creditKg + kg) * 10) / 10; }
    ex.nByP[p] = (ex.nByP[p] || 0) + 1; ex.nPSz[p + '|' + sz] = (ex.nPSz[p + '|' + sz] || 0) + 1; k2(ex.byP, p, kg); k2(ex.byCh, ch[0], kg); k2(ex.byDp, dp, kg); k2(ex.bySz, sz, kg); k2(ex.byPSz, p + '|' + sz, kg); k2(ex.byChP, ch[0] + '|' + p, kg); k2(ex.byDpP, dp + '|' + p, kg);
    const day = '2026-11-' + String(o.d).padStart(2, '0'); if (day > ex.lastDay) ex.lastDay = day; return r; };
  [[3, 1, 2], [4, 1, 4], [6, 0, 1], [7, 2, 3], [9, 0, 5], [10, 1, 0]].forEach((c) => add({ sp: 'Celtra', d: c[0], item: SAL[c[1]], dep: DEP[c[2]], kg: Math.round((20 + rnd() * 60) * 10) / 10 }));
  for (let i = 0; i < 108; i++) add({ sp: 'Quellon', sb: i % 4 === 1 ? 1 : 0, d: 3 + (i % 8), dep: DEP[i % 7 === 3 ? 3 : i % 3 === 0 ? 4 : i % 5 === 0 ? 5 : i % 4 === 0 ? 1 : i % 9 === 0 ? 2 : 0], kg: 20 * (1 + Math.floor(rnd() * 6)) });
  add({ sp: 'Quellon', d: 5, dep: ['Bidhalls', 'Westport Bidhalls Market', 'Westport', 'KSA-Western Region'], kg: 140 });
  for (let i = 0; i < 5; i++) add({ sp: 'Quellon', d: 4 + i, dep: DEP[i % 2 ? 0 : 1], kg: -20 * (1 + (i % 2)), so: 'RSO' + (77000 + i) });
  ex.species = Object.keys(ex.byP).sort();
  const ws = XLSX.utils.aoa_to_sheet([H].concat(rows.map((r) => H.map((h) => r[h])))), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'data');
  const name = opt.name || 'meridian-species-synthetic';
  fs.writeFileSync(path.join(outDir, name + '.xlsx'), XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }));
  fs.writeFileSync(path.join(outDir, name + '.expect.json'), JSON.stringify(ex, null, 1));
  return ex;
}
/* v3.0.6 · Synthetic Actual Sales: the column layout of the user's Actual Sales sample (56 columns, header in row 1; read
 * locally for its layout only, the same layout as the Meridian Trade file) with invented values: no real customer, item,
 * invoice, quantity, amount or date. `n` rows over the first 20 days of a month; some credits (negative weight), one row
 * with no invoice date and one with no weight, which the Sales import skips. Returns the sheet as rows (header first) and
 * the expected import results, worked out here independently of the dashboard's code. */
function makeActualSales(opt) {
  opt = opt || {}; const n = opt.n || 800, Y = opt.year || 2026, M = opt.month || 10;
  let seed = opt.seed || 20261106; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, pick = (a) => a[Math.floor(rnd() * a.length)];
  const H = ['Order Data Type', 'Year', 'Period', 'Week', 'Week Num', 'Days Num', 'Customer', 'Customer Name', 'Country', 'Invoice Number', 'Invoice Date', 'Order Date', 'Loading Date', 'Planned Delivery Date', 'Price', 'Weight', 'Currency', 'Invoice Amount', 'Payment Terms', 'Sales Order', 'Sales Order Status',
    'Channel Region-2', 'ChMajor-2', 'Channel Major-2', 'ChMinor-2', 'Channel Minor-2', 'Item 2', 'Item Description 2', 'Size 2', 'Quality-2', 'Product-2', 'Product Type 2', 'Yield %-2', 'Prd Mjr 2', 'Amount -SAR 2', 'Diff 2', 'HO Volume-2', 'ASP HO', 'Data Source-2', 'Manager', 'RSM', 'Terrotory', 'Area Des',
    'Customer Group', 'Sub Group 1', 'Sub Group Prd 2', 'Frzn/Frsh', 'Packing Type', 'Customer Name 2', 'HO Size', 'HO Size Range', 'CP/ Types', 'Business Partner type', 'Line of Business Desc.', 'Group For Target', 'Country-2'];
  const ITEMS = [['9402990000101', 'Frs-Orvex-HO-20-30-1x10-XQ-SYN', '20-30', 'Orvex', 'Fresh', 0.62], ['9402990000102', 'Frz-Orvex-HL-31-40-1x10-XQ-SYN', '31-40', 'Orvex', 'Frozen', 0.55],
    ['9401990000101', 'Frs-Lumora-WR-500-700-1x10-XQ-SYN', '500g-700g', 'Lumora', 'Fresh', 1], ['9401990000102', 'Frz-Lumora-FIL-1x5-XQ-SYN', '700g-1kg', 'Lumora', 'Frozen', 0.45],
    ['9301990000201', 'Frs-Celtra-HOG-4-5-1x20-SYN', '4-5 kg', 'Celtra', 'Fresh', 1], ['9303990000201', 'Frs-Quellon-WR-400-600-1x10-SYN', '400g-600g', 'Quellon', 'Fresh', 1],
    ['9302990000201', 'Frz-Varnia-WR-600-800-1x10-SYN', '600-800 g', 'Varnia', 'Frozen', 1]];
  const CH = [['Retail', 'Centralia', 'KSA -Central Region'], ['Retail', 'Westport', 'KSA-Western Region'], ['Retail', 'Eastbay', 'KSA- Eastern Region'], ['Venue Dining FS', 'Centralia', 'KSA -Central Region'],
    ['Processor FS', 'Westport', 'KSA-Western Region'], ['Trade Accounts', 'Eastbay', 'KSA- Eastern Region'], ['eCommerce', 'Centralia', 'KSA -Central Region'], ['Exports-MENA', 'Export', 'Export']];
  const serial = (d, h) => (Date.UTC(Y, M - 1, d, h || 9) / 864e5) + 25569, iso = (d) => Y + '-' + String(M).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const ex = { read: 0, kept: 0, badDate: 0, zeroQty: 0, returns: 0, qty: 0, qtyHo: 0, value: 0, customers: 0, from: null, to: null, byChannel: {}, byProduct: {} }, cust = new Set(), aoa = [H];
  let inv = 31500000, so = 610000;
  for (let i = 0; i < n; i++) {
    const it = pick(ITEMS), ch = pick(CH), d = 1 + Math.floor(rnd() * 20), code = 'SYN' + String(1000 + Math.floor(rnd() * 120)), price = 25 + Math.floor(rnd() * 40);
    let kg = Math.round((5 + rnd() * 600) * 10) / 10; if (i % 97 === 5) kg = -Math.round((2 + rnd() * 40) * 10) / 10;
    const noDate = i === 11, noKg = i === 12; if (noKg) kg = 0;
    const ho = Math.round(kg / it[5] * 100) / 100, amt = Math.round(price * kg * 100) / 100, wk = 40 + Math.floor((d - 1) / 7);
    const r = { 'Order Data Type': 'Invoice Date', 'Year': Y, 'Period': M, 'Week': wk, 'Week Num': wk + ' Week #' + wk, 'Days Num': 'Day #' + d, 'Customer': code, 'Customer Name': 'Synthetic Customer ' + code.slice(-3), 'Country': ch[0] === 'Exports-MENA' ? 'Synthetic Export Country' : 'Saudi Arabia',
      'Invoice Number': String(kg < 0 ? 'CR' + (++inv) : ++inv), 'Invoice Date': noDate ? null : serial(d, 10), 'Order Date': serial(Math.max(1, d - 1), 8), 'Loading Date': serial(d, 6), 'Planned Delivery Date': serial(Math.min(28, d + 1), 9), 'Price': price, 'Weight': kg, 'Currency': 'SAR', 'Invoice Amount': amt,
      'Payment Terms': pick(['Cash', 'Credit 30 days']), 'Sales Order': 'SSO' + (++so), 'Sales Order Status': pick(['Closed', 'In Process']), 'Channel Region-2': ch[0] === 'Exports-MENA' ? 'Export' : 'KSA', 'ChMajor-2': 1 + CH.indexOf(ch) % 6, 'Channel Major-2': ch[0], 'ChMinor-2': 10 + CH.indexOf(ch), 'Channel Minor-2': ch[1],
      'Item 2': +it[0], 'Item Description 2': it[1], 'Size 2': it[2], 'Quality-2': 'Grade-A', 'Product-2': it[3], 'Product Type 2': it[3] === 'Orvex' || it[3] === 'Lumora' ? 'Farmed' : 'Imported', 'Yield %-2': it[5], 'Prd Mjr 2': it[3] === 'Orvex' ? 'Shellfish' : 'Fish', 'Amount -SAR 2': amt, 'Diff 2': 0, 'HO Volume-2': ho, 'ASP HO': price,
      'Data Source-2': 1, 'Manager': 100 + CH.indexOf(ch), 'RSM': 200 + CH.indexOf(ch), 'Terrotory': ch[1], 'Area Des': ch[2], 'Customer Group': 'Synthetic Group ' + (1 + Math.floor(rnd() * 5)), 'Sub Group 1': 1, 'Sub Group Prd 2': it[3], 'Frzn/Frsh': it[4], 'Packing Type': it[4] + ' 1x10 kg', 'Customer Name 2': 'Synthetic Customer ' + code.slice(-3),
      'HO Size': it[2], 'HO Size Range': it[2], 'CP/ Types': 'Bulk', 'Business Partner type': 'Trade', 'Line of Business Desc.': 'Synthetic line', 'Group For Target': 0, 'Country-2': ch[0] === 'Exports-MENA' ? 'Synthetic Export Country' : 'Saudi Arabia' };
    aoa.push(H.map((h) => r[h] === undefined ? null : r[h])); ex.read++;
    if (noDate) { ex.badDate++; continue; } if (!kg) { ex.zeroQty++; continue; }
    ex.kept++; if (kg < 0) ex.returns++; ex.qty += kg; ex.qtyHo += ho; ex.value += amt; cust.add(code);
    ex.byChannel[ch[0]] = (ex.byChannel[ch[0]] || 0) + kg; ex.byProduct[it[3]] = (ex.byProduct[it[3]] || 0) + kg;
    if (!ex.from || iso(d) < ex.from) ex.from = iso(d); if (!ex.to || iso(d) > ex.to) ex.to = iso(d);
  }
  ex.customers = cust.size; return { aoa, expect: ex };
}
module.exports = { makeMeridian, makeMeridianSpecies, makeActualSales };
