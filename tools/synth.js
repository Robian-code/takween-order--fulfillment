/* Synthetic "Compiled Data" generator. Produces rows shaped exactly like the
 * real export (same columns, stray header spaces, formatted numbers and the
 * known data-quality quirks) from a fixed seed. No real data is used. */
(function (root) {
  'use strict';

  var HEADER = ['S. No', 'Date', 'Data', 'Product', 'BP', 'Channel LN', 'Channel', 'Depot', 'ItemCode', 'Description',
    'Frs/Frz', 'FP Size', 'HO Size', 'YIELD', ' Weight ', ' Volume  ', 'Sub. Tot Vol', 'Day', 'Ho Size Group',
    ' Monthly FC ', ' Daily FC ', ' Dispatch ', 'Week #', 'Product Type', 'Sub Group Prd', 'Channel / Depot', 'Channel Region'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function fmtNum(v) {
    if (!v) return ' -   ';
    return ' ' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ';
  }
  function serial(y, m, d) { return Math.round(Date.UTC(y, m, d) / 86400000) + 25569; }

  var DEPOTS = ['Centralia', 'Westport', 'Eastbay', 'Northfield', 'Valleyton', 'Southridge'];
  var DEPOT_MAP = [['Centralia', 'Central'], ['Northfield', 'Central'], ['Westport', 'Western'], ['Valleyton', 'Western'],
    ['Westport Bidhalls Market', 'Western'], ['Centralia Bidhalls Market', 'Central'], ['Eastbay', 'Eastern']];
  var CHANNELS = [
    { ch: 'Retail', w: 1.0, cust: 10 }, { ch: 'Bidhalls', w: 0.8, cust: 4 }, { ch: 'Trade Accounts', w: 0.7, cust: 8 },
    { ch: 'Processor FS', w: 0.6, cust: 6 }, { ch: 'Venue Dining FS', w: 0.6, cust: 10 }, { ch: 'Ecommerce', w: 0.25, cust: 3 },
    { ch: 'Exports-Mena', w: 1.2, cust: 0, exp: true }
  ];
  var ORVEX_SIZES = ['10/20', '20/30', '30/40', '35/45', '40/50', '50/60', '60/70', '70/80', '80/100', '>100', 'Mixed'];
  var ORVEX_W = [0.02, 0.2, 0.6, 0.3, 1.2, 1.6, 0.8, 0.7, 0.5, 0.4, 0.2];
  var BM_SIZES = ['Below 600', '600-800g', '800g-1000g', '1000g-1400g', '1400g-1800g', '1800g-2300g', '2300g-3000g', '3000g+', 'Mixed'];
  var BM_W = [0.1, 0.4, 0.8, 1.6, 1.0, 0.6, 0.2, 0.05, 0.03];

  function catalog(r) {
    var skus = [], code = 9101000000000;
    var overSizes = { '50/60': 1.12, 'Mixed': 1.5, '1400g-1800g': 1.15 };
    ORVEX_SIZES.forEach(function (s, i) {
      var kinds = [
        { ca: 'Fresh', y: 1, gp: 'Head On product', d: 'Frs-A-VN-HO' + s + '-1x16-XQ-BR' },
        { ca: 'Frozen', y: 1, gp: 'Head On product', d: 'A-VN-HOSO-' + s + '-BSIQF-6x2-SANB' },
        { ca: 'Frozen', y: 0.55, gp: 'Peeled Products', d: 'A-VN-PD-' + s + ' IQF-1x10-XQ-BR' },
        { ca: 'Consumer Pack', y: 0.57, gp: 'Peeled Products', d: 'Frs-A-VN-PDTO-' + s + '-4x450 XQNG' },
        { ca: 'Frozen', y: 0.65, gp: 'Head Less Product', d: 'A-VN-HL-' + s + '-IQF-1x10-XQ-BR' }
      ];
      kinds.forEach(function (k, j) {
        if (s === '10/20' && j > 0) return;
        if (s === 'Mixed' && j > 2) return;
        code += 1370 + Math.floor(r() * 90);
        skus.push({ over: overSizes[s], p: 'Orvex', size: s, ca: k.ca, y: k.y, gp: k.gp, ic: String(code), desc: k.d, w: ORVEX_W[i] * (j === 0 ? 1.4 : j === 3 ? 0.5 : 0.8) });
      });
    });
    code = 9201000000000;
    BM_SIZES.forEach(function (s, i) {
      var kinds = [
        { ca: 'Fresh', y: 1, d: 'Frs-BRMQ-WR-' + s + '-1x16-XQ-BR' },
        { ca: 'Frozen', y: 1, d: 'BRMQ-WR-' + s + '-IQF-1x10-XQ-BR' },
        { ca: 'Consumer Pack', y: 0.41 + Math.round(r() * 40) / 100, d: 'NSB-SONF-' + s + '-CH-6X400g-XQ-NG' }
      ];
      kinds.forEach(function (k, j) {
        if (s === 'Mixed' && j > 0) return;
        code += 9170 + Math.floor(r() * 90);
        skus.push({ over: overSizes[s], p: 'Lumora', size: 'BM_' + s, ca: k.ca, y: k.y, gp: 'Lumora', ic: String(code), desc: k.d, w: BM_W[i] * (j === 0 ? 1.3 : 0.6) });
      });
    });
    return skus;
  }

  /* opts: {rows: target row count, seed, format: 'csv'|'xlsx', year, month (0-based), lastDay} */
  function generate(opts) {
    opts = opts || {};
    var r = rng(opts.seed || 42);
    var year = opts.year || 2026, month = opts.month != null ? opts.month : 8;
    var dim = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    var lastDay = Math.min(opts.lastDay || 24, dim);
    var xlsx = opts.format === 'xlsx';
    var target = opts.rows || 12000;
    var skus = catalog(r);
    var out = [], sno = 0;

    // customers
    var custs = {}, bpn = 1;
    CHANNELS.forEach(function (c) {
      custs[c.ch] = [];
      for (var k = 0; k < c.cust; k++) {
        var pre = ['TK81', 'TKWJ', 'TKWP', 'TKOO', 'TKER'][Math.floor(r() * 5)];
        var dep = c.ch === 'Bidhalls' ? (k % 2 ? 'Westport Bidhalls Market' : 'Centralia Bidhalls Market') : DEPOTS[Math.floor(r() * DEPOTS.length)];
        custs[c.ch].push({ bp: pre + String(bpn++).padStart(6, '0'), depot: dep });
      }
    });

    // combos (sku x channel) with a daily base volume in HO kg
    var combos = [];
    skus.forEach(function (s) {
      CHANNELS.forEach(function (c) {
        var pr = c.exp ? (s.ca === 'Consumer Pack' ? 0 : 0.5) : (c.ch === 'Bidhalls' && s.ca !== 'Fresh' ? 0.1 : 0.7);
        if (s.size === '10/20') pr = c.exp ? 1 : 0;
        if (r() < pr) combos.push({ s: s, c: c, base: (40 + r() * 900) * s.w * c.w });
      });
    });
    // scale the number of customer lines per day to reach the target size
    var planRows = combos.length * dim * 2;
    var actualPerLine = lastDay * 2 * 0.55;
    var lines = Math.max(combos.length, Math.round((target - planRows) / actualPerLine));

    function size(s, variant) {
      if (s.p === 'Lumora') return variant ? s.size : s.size + ' ';
      if (s.size === '10/20') return xlsx ? serial(year, 9, 20) : '20-Oct';
      if (s.size === '>100' && variant) return xlsx ? 100 : '100';
      return s.size;
    }
    function dateVal(d) { return xlsx ? serial(year, month, d) : d + '-' + MON[month] + '-' + String(year).slice(2); }
    function numVal(v) { return xlsx ? Math.round(v * 100) / 100 : fmtNum(Math.round(v * 100) / 100); }
    function pctVal(y) { return xlsx ? y : Math.round(y * 100) + '%'; }
    function week(d, plan) {
      var dt = new Date(Date.UTC(year, month, d)), dow = (dt.getUTCDay() + 6) % 7;
      var th = new Date(dt.getTime() + (3 - dow) * 864e5), j4 = new Date(Date.UTC(th.getUTCFullYear(), 0, 4));
      var w = 1 + Math.round(((th - j4) / 864e5 - 3 + ((j4.getUTCDay() + 6) % 7)) / 7);
      return plan || r() < 0.4 ? ' WK#' + w + ' ' : numVal(serial(year, month, d));
    }
    function push(o) {
      var s = o.s, c = o.c, variant = r() < 0.3;
      var chanTxt = o.chanOverride || c.ch;
      var cd = o.cd != null ? o.cd : (c.ch === 'Retail' && o.depot ? o.depot : (c.exp ? 'Exports-Mena' : c.ch));
      if (s.p === 'Lumora' && s.ca === 'Consumer Pack' && c.ch === 'Retail') cd = 'CHECK';
      var prod = r() < 0.02 ? s.p.toUpperCase() : s.p;
      var gp = r() < 0.002 ? '#REF!' : s.gp;
      var vol = o.vol;
      out.push([
        o.plan ? ++sno : '', dateVal(o.d), o.type, prod, o.bp || '', c.ch, chanTxt, o.depot || '', xlsx ? +s.ic : s.ic, s.desc,
        s.ca, s.size.replace('BM_', ''), s.size, pctVal(s.y), o.w ? numVal(o.w) : '', numVal(vol), 1, o.d, size(s, variant),
        numVal(o.type === 'Monthly FC' ? vol : 0), numVal(o.type === 'Daily FC' ? vol : 0), numVal(o.type === 'Dispatch' ? vol : 0),
        week(o.d, o.plan), '', ' ' + gp + ' ', ' ' + cd + ' ', c.exp ? ' Export ' : ' KSA '
      ]);
    }

    combos.forEach(function (cb) {
      var monthly = cb.base * dim * (cb.c.exp ? 3.2 : 2.1);
      var cdpScale = cb.c.exp ? 0.12 : (0.75 + r() * 0.5);
      for (var d = 1; d <= dim; d++) {
        var dep = cb.c.exp ? '' : (r() < 0.5 ? DEPOTS[Math.floor(r() * 3)] : '');
        push({ plan: true, type: 'Monthly FC', s: cb.s, c: cb.c, d: d, depot: dep, vol: monthly / dim * (0.9 + r() * 0.2) });
        push({ plan: true, type: 'CDP', s: cb.s, c: cb.c, d: d, depot: dep, vol: cb.base * cdpScale * (0.85 + r() * 0.3) });
      }
    });

    // actual lines: customer x sku
    var ksaCombos = combos.filter(function (cb) { return !cb.c.exp; });
    for (var li = 0; li < lines && ksaCombos.length; li++) {
      var cb = ksaCombos[li % ksaCombos.length];
      var cl = custs[cb.c.ch]; if (!cl.length) continue;
      var cu = cl[Math.floor(r() * cl.length)];
      var share = 1 / Math.max(1, lines / ksaCombos.length);
      var persona = r(); // some lines chronically short, some over
      var bias = (persona < 0.15 ? 0.55 : persona > 0.9 ? 1.25 : 0.97) * (cb.s.over || 1);
      for (var d2 = 1; d2 <= lastDay; d2++) {
        if (r() > 0.55) continue;
        var fc = cb.base * share * (0.5 + r() * 1.3) * 1.6;
        var depot = cu.depot;
        if (depot === 'Westport' && r() < 0.3) depot = 'WESTPORT';
        var wF = fc * cb.s.y;
        var noFc = r() < 0.03;
        if (!noFc) push({ type: 'Daily FC', s: cb.s, c: cb.c, d: d2, bp: cu.bp, depot: depot, w: wF, vol: fc });
        var f = r() < 0.07 ? 0 : bias * (0.75 + r() * 0.45);
        if (d2 === 11) f *= 1.9; // an unusual dispatch day
        var dv = fc * f;
        if (dv > 0) {
          var dd = r() < 0.07 ? '' : depot;
          var ov = r() < 0.004 ? 'Centralia' : null;
          var wD = dv * cb.s.y;
          var vol = r() < 0.003 ? dv * 1.08 : dv;
          push({ type: 'Dispatch', s: cb.s, c: cb.c, d: d2, bp: cu.bp, depot: dd, w: wD, vol: vol, chanOverride: ov });
        }
      }
    }
    // other products (excluded at load) and exact duplicates
    for (var k2 = 0; k2 < 12; k2++) {
      out.push(['', dateVal(1 + k2), 'Dispatch', 'Quellonia', 'TK81000999', 'Retail', 'Retail', 'Centralia', xlsx ? 9500000000100 : '9500000000100',
        'Frs-SB-WR-400/600-1x5', 'Fresh', '400/600', '400/600', pctVal(1), numVal(50), numVal(50), 1, 1 + k2, '400/600',
        numVal(0), numVal(0), numVal(50), ' WK#36 ', '', ' Quellonia ', ' Retail ', ' KSA ']);
    }
    for (var k3 = 0; k3 < 8 && out.length > 100; k3++) out.push(out[Math.floor(r() * (out.length - 20))].slice());

    return { header: HEADER, rows: out, depotMap: DEPOT_MAP, year: year, month: month, lastDay: lastDay };
  }

  /* Array-of-arrays for a whole sheet: 2 title rows, header, data, plus the DG-Plan map beside the data. */
  function toSheetAoa(g) {
    var aoa = [['Compiled Data (synthetic test data)'], []];
    var hdr = g.header.concat(['', 'Depot ', ' Depot Group as per DG-Plan']);
    aoa.push(hdr);
    g.rows.forEach(function (row, i) {
      var m = g.depotMap[i];
      aoa.push(m ? row.concat(['', m[0], m[1]]) : row);
    });
    return aoa;
  }

  function toCsv(g, withMap) {
    var esc = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var aoa = withMap ? toSheetAoa(g) : [g.header].concat(g.rows);
    return aoa.map(function (r) { return r.map(esc).join(','); }).join('\r\n');
  }

  root.OFSynth = { generate: generate, toSheetAoa: toSheetAoa, toCsv: toCsv, HEADER: HEADER };
})(typeof self !== 'undefined' ? self : this);
