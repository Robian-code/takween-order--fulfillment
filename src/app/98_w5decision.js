/* v2.11.0 · Decision Room (the user's Codex v3.1.4 reference, build 3.1.4-nav-choice-preview.1, sha256 1f039f63…), unchanged: evidence, period comparison, reason-code lab, decision journal (this
   browser, per login, sealed with the session key in protected copies), evidence export. Its button goes before Executive 3D. */
/* Decision Room evidence. Keep all operational calculations on the dashboard's existing engine. */
var NQDEvidence = (function () {
  function validRow(row) {
    return rdISOValid(row.d) && [row.m, row.cdp, row.f, row.a].every(Number.isFinite);
  }

  function pairedDays(rows) {
    var dates = new Map();
    rows.forEach(function (row) {
      if ((row.k === "f" || row.k === "a") && validRow(row)) {
        dates.set(row.d, (dates.get(row.d) || 0) | (row.k === "f" ? 1 : 2));
      }
    });
    return Array.from(dates.keys()).filter(function (day) { return dates.get(day) === 3; }).sort();
  }

  function compare(sl, current, coverage, filters) {
    var result = {range:null, pairs:[], currentPaired:0, priorPaired:0, raw:null, matched:null};
    if (!rdISOValid(sl.from) || !rdISOValid(sl.to) || sl.from > sl.to) return result;
    var range = hlPrevRange(sl.from, sl.to);
    if (!rdISOValid(range.from) || !rdISOValid(range.to)) return result;
    result.range = range;
    var previous = filterRows(Object.assign({}, filters, {from:range.from, to:range.to}));
    var prior = pairedDays(previous);
    var currentDispatch = new Set(coverage.dates.a);
    var now = coverage.dates.f.filter(function (d) { return currentDispatch.has(d); });
    result.currentPaired = now.length;
    result.priorPaired = prior.length;
    var priorSet = new Set(prior);
    result.pairs = now.map(function (day) { return [day, addDays(day, -range.n)]; })
      .filter(function (pair) { return priorSet.has(pair[1]); });
    if (coverage.invalid || !previous.length || !previous.every(validRow)) return result;
    if (now.length && prior.length) result.raw = rates(current, agg(previous));
    if (!result.pairs.length) return result;
    var currentDays = new Set(result.pairs.map(function (p) { return p[0]; }));
    var priorDays = new Set(result.pairs.map(function (p) { return p[1]; }));
    var a = agg(sl.rows.filter(function (r) { return currentDays.has(r.d); }));
    var b = agg(previous.filter(function (r) { return priorDays.has(r.d); }));
    result.matched = rates(a, b);
    return result;
  }

  function rates(current, prior) {
    if (current.f <= 0 || prior.f <= 0 || !Number.isFinite(current.fulfil) || !Number.isFinite(prior.fulfil)) return null;
    return {
      current:current.fulfil, prior:prior.fulfil,
      relative:prior.fulfil > 0 ? (current.fulfil - prior.fulfil) / prior.fulfil : null,
      dispatchDifference:current.a - prior.a
    };
  }

  function selection(sl) {
    var filters = Object.create(null), labels = [];
    DIM_ORDER.forEach(function (key) {
      if (!S.f[key] || !S.f[key].length) return;
      var values = S.f[key].slice().sort();
      filters[key] = values;
      labels.push((DIMS[key] || key) + " · " + values.slice(0, 4).join(", ") + (values.length > 4 ? " +" + (values.length - 4) : ""));
    });
    return {from:sl.from, to:sl.to, filters:filters, label:labels.join(" / ") || "All available dimensions"};
  }

  function causes(o) {
    if (!o) return [];
    return o.E.all.X.codes.filter(function (code) { return code.kg > 0; }).map(function (code) {
      var source = o.D.rc[code.i];
      return {
        index:code.i, key:JSON.stringify([source.side,source.k,source.fam || ""]), side:source.side,
        label:fdRcName(source) + (source.fam ? " · " + suRcFamName(source.fam) : ""),
        kg:code.kg, shownKg:code.kgS, percent:code.pt, share:o.raw > 0 ? code.kg / o.raw : null
      };
    });
  }

  function signal(M) {
    if (!M.readable) return {label:"Reporting evidence needed", detail:"Confirm dated Daily FC and dispatch rows for the selection.", target:"reporting", tone:"watch"};
    if (M.partial) return {label:"Review date coverage", detail:"Inspect unpaired dates before drawing a period conclusion.", target:"reporting", tone:"watch"};
    if (M.coverage.duplicates) return {label:"Review repeated rows", detail:"Confirm the repeated row candidates in Report checks.", target:"reporting", tone:"watch"};
    if (!M.brief.recon) return {label:"Review reconciliation", detail:"Compare the active fulfillment formula with the classified KG gap.", target:"committee", tone:"watch"};
    if (M.causes.length) return {label:"Verify the largest exception", detail:M.causes[0].label + " · " + fmtKg(M.causes[0].shownKg) + " KG", target:"causes", tone:"action"};
    return {label:"Monitor fulfillment", detail:"The classified dispatch gap is zero in this selection.", target:"trend", tone:"ready"};
  }

  function model() {
    var sl = slice(), o = sl.rows.length ? xbData(sl) : null, sa = saReport(sl, SA_ASOF);
    var checks = rdChecks(sl, {sales:sa, custom:customFormulas(), trade:!!(S.mt && S.mt.rows.length)});
    var C = checks.C, sel = selection(sl), m = o ? o.m : null;
    var readable = !!(o && C.lastF && C.lastA && !C.invalid && m.f > 0 && Number.isFinite(m.fulfil));
    var partial = !C.lastF || !C.lastA || !!(C.forecastOnly.length || C.dispatchOnly.length || (C.comparableTo && sl.to > C.comparableTo));
    var formula = (S.settings.formulas && S.settings.formulas.fulfil) || FORM_DEFAULT.fulfil;
    var coverageByProduct = new Map(), coverageBySource = new Map();
    sl.rows.forEach(function (row) {
      if ((row.k !== "f" && row.k !== "a") || !validRow(row)) return;
      var bit = row.k === "f" ? 1 : 2;
      coverageByProduct.set(row.p, (coverageByProduct.get(row.p) || 0) | bit);
      if (row.p === "Orvex") coverageBySource.set(row.xs, (coverageBySource.get(row.xs) || 0) | bit);
    });
    var trade = o ? o.trade : null;
    if (!o && S.mt && S.mt.rows.length) {
      var direct = mtStats(mtSlice(sl));
      trade = {cov:direct.okKg > 0 ? 1 : null};
    }
    var M = {
      sl:sl, brief:o, m:m, checks:checks, coverage:C, sales:sa, readable:readable, partial:partial,
      sel:sel, causes:causes(o), formula:formula, grain:S.settings.grain || "p_s", trade:trade,
      coverageByProduct:coverageByProduct, coverageBySource:coverageBySource,
      compare:compare(sl, m || {}, C, sel.filters)
    };
    M.scenarioReady = !!(readable && !partial && !C.negative && !C.duplicates && o.recon && m.V &&
      Number.isFinite(m.V.DEV_AF) && m.V.DEV_AF > 0 && m.V.DFC > 0 && normF(formula) === normF(FORM_DEFAULT.fulfil));
    M.signal = signal(M);
    return M;
  }

  function scenario(M, index, percent) {
    if (!M.scenarioReady || !Number.isInteger(percent) || percent < 0 || percent > 100) return null;
    var code = M.causes.find(function (c) { return c.index === index; });
    if (!code) return null;
    var v = M.m.V, reduction = Math.min(v.DEV_AF, code.kg * percent / 100);
    var projected = evalF("fulfil", Object.assign({}, v, {DEV_AF:Math.max(0, v.DEV_AF - reduction)}));
    if (!Number.isFinite(projected)) return null;
    return {code:code, percent:percent, reduction:reduction, projected:projected, current:M.m.fulfil};
  }

  function selectionKey(M) {
    return crypto.subtle.digest("SHA-256", TE.encode(JSON.stringify([M.sel.from, M.sel.to, M.sel.filters])))
      .then(hexOf);
  }

  function snapshot(M, hash, code) {
    return {
      selection:hash, from:M.sel.from, to:M.sel.to, scope:M.sel.label.slice(0, 800),
      forecastThrough:M.coverage.lastF || "", dispatchThrough:M.coverage.lastA || "",
      formula:M.formula.slice(0, 400), grain:M.grain,
      fulfillment:M.readable ? M.m.fulfil : null,
      code:code ? code.label.slice(0, 200) : "Reporting review", kg:code ? code.shownKg : null
    };
  }

  function cell(value) {
    // Excel and compatible applications can interpret whitespace-prefixed formulas as executable cells.
    if (typeof value === "string" && (/^[\t\r\n]/.test(value) || /^[\s\u200b\ufeff]*[=+\-@＝＋－＠]/u.test(value))) value = "'" + value;
    return csvCell(value);
  }

  function exportRows(M, whatIf) {
    var C = M.coverage, o = M.brief, cmp = M.compare, pct = function (n) { return fmtPct(n, 1); };
    var out = [["TAKWEEN Decision Room", APP_BUILD], ["Selected from", M.sel.from], ["Selected through", M.sel.to],
      ["Slicers", M.sel.label], ["Daily FC reported through", C.lastF || "Unavailable"],
      ["Dispatch reported through", C.lastA || "Unavailable"], ["Actual sales reported through", M.sales.reported || "Unavailable"],
      ["Active fulfillment formula", M.formula], ["Deviation level", M.grain], [], ["Measure", "Value"],
      ["Fulfillment", pct(M.readable ? M.m.fulfil : null)], ["Target", pct(o ? o.t : null)],
      ["Attainment", pct(M.readable ? M.m.attain : null)], ["Fulfillment delta", M.readable ? pctPts(o.delta) : "Unavailable"],
      ["Absolute KG gap", M.readable && o.recon ? o.shKg + o.ovKg : "Unavailable"],
      ["Daily FC KG", C.lastF && !C.invalid ? M.m.f : "Unavailable"], ["Dispatch KG", C.lastA && !C.invalid ? M.m.a : "Unavailable"],
      ["Actual sales volume achievement", pct(M.sales.ach)], ["Decision priority", M.signal.label],
      ["Meridian supplier-direct", "Modeled separately from operational measures"],
      [], ["Comparison", "Current fulfillment", "Prior fulfillment", "Relative change", "Dispatch difference KG"],
      ["Prior window", cmp.range ? cmp.range.from : "Unavailable", cmp.range ? cmp.range.to : ""],
      ["Days with Daily FC and dispatch", cmp.currentPaired, cmp.priorPaired], ["Matched relative day offsets", cmp.pairs.length]];
    [["Whole windows", cmp.raw], ["Matched day offsets", cmp.matched]].forEach(function (entry) {
      var r = entry[1];
      out.push(r ? [entry[0], pct(r.current), pct(r.prior), pct(r.relative), r.dispatchDifference] : [entry[0], "Unavailable"]);
    });
    out.push([], ["Reason code", "Side", "KG", "% of Daily FC", "% of absolute gap", "Evidence"]);
    M.causes.forEach(function (c) { out.push([c.label,c.side,c.shownKg,pctPts(c.percent),pct(c.share),"Trace in Fulfillment 360°"]); });
    if (whatIf) out.push([], ["Hypothetical scenario",whatIf.code.label], ["Gap reduction",whatIf.percent + "%"],
      ["Reduction KG",Math.round(whatIf.reduction)], ["Illustrative fulfillment",pct(whatIf.projected)],
      ["Assumption","Daily FC and all other deviations held constant"]);
    out.push([], ["Reporting check", "Status", "Evidence"]);
    M.checks.checks.forEach(function (c) { out.push([c.label,c.status,c.detail]); });
    out.push([], ["Matched current day", "Matched prior day"]);
    cmp.pairs.forEach(function (p) { out.push(p); });
    return out;
  }

  function exportEvidence(M, whatIf) {
    if (!S.ready || !can("view") || !can("export")) return false;
    var csv = "\ufeff" + exportRows(M, whatIf).map(function (row) { return row.map(cell).join(","); }).join("\r\n");
    saveBlob("TAKWEEN_decision_evidence_" + (M.sel.to || "selection") + ".csv", new Blob([csv], {type:"text/csv;charset=utf-8"}));
    return true;
  }

  return {model:model, compare:compare, scenario:scenario, selectionKey:selectionKey, snapshot:snapshot,
    cell:cell, exportRows:exportRows, exportEvidence:exportEvidence};
})();

/* Per-file, per-login decision memory. Reuse the dashboard's IndexedDB and encryption. */
var NQDJournal = (function () {
  var LIMIT = 200;
  var epoch = 0;
  var statuses = ["open", "working", "closed"];
  var revision = /^[0-9a-f]{24}$/;

  function unavailable() {
    if (!S.ready || !can("view")) return "Open an authorized dashboard session.";
    if (!can("import") || S.scope || S.sso) return "The journal is available to editors and admins with full local access.";
    if (S.protected && (!S.user || !S.dek)) return "Sign in with your dashboard password to open the journal.";
    if (!IDB.db) return "The journal needs persistent browser storage.";
    return "";
  }

  function session() {
    if (unavailable()) return null;
    return {db:IDB.db, file:FILE_ID, dek:S.dek, owner:S.protected ? String(S.user).toLowerCase() : "",
      key:"nq-decision-v1:" + (S.protected ? "login:" + String(S.user).toLowerCase() : "open"), epoch:epoch};
  }

  function current(s) {
    return !!(s && s.epoch === epoch && s.db === IDB.db && s.file === FILE_ID && s.dek === S.dek &&
      s.owner === (S.protected ? String(S.user).toLowerCase() : "") && !unavailable());
  }

  function requireSession(s) {
    if (!current(s)) throw new Error("The dashboard session changed. Reopen the journal.");
  }

  function text(value, max) {
    return typeof value === "string" && value.length <= max;
  }

  function date(value) {
    return value === "" || rdISOValid(value);
  }

  function fields(input) {
    var action = typeof input.action === "string" ? input.action.trim() : "";
    var owner = typeof input.owner === "string" ? input.owner.trim() : "";
    if (!action || !text(action, 700) || !text(owner, 100) || !date(input.due) || !statuses.includes(input.status)) {
      throw new Error("Enter an action of up to 700 characters, an owner of up to 100 characters and a valid due date.");
    }
    return {action:action, owner:owner, due:input.due, status:input.status};
  }

  function checkedEntry(record) {
    if (!record || typeof record !== "object" || !text(record.id, 24) || !revision.test(record.id) ||
        !text(record.rev, 24) || !revision.test(record.rev) || !text(record.created, 30) || !text(record.updated, 30) ||
        !Number.isFinite(Date.parse(record.created)) || !Number.isFinite(Date.parse(record.updated))) {
      throw new Error("The journal contains an invalid entry.");
    }
    var saved = record.snapshot;
    if (!saved || !text(saved.selection, 64) || !/^[0-9a-f]{64}$/.test(saved.selection) ||
        !rdISOValid(saved.from) || !rdISOValid(saved.to) || saved.from > saved.to || !text(saved.scope, 800) ||
        !date(saved.forecastThrough) || !date(saved.dispatchThrough) || !text(saved.formula, 400) || !text(saved.grain, 40) ||
        !text(saved.code, 200) || (saved.fulfillment !== null && !Number.isFinite(saved.fulfillment)) ||
        (saved.kg !== null && (!Number.isFinite(saved.kg) || saved.kg < 0))) {
      throw new Error("The journal contains an invalid evidence snapshot.");
    }
    return Object.assign(fields(record), {id:record.id, rev:record.rev, created:record.created, updated:record.updated, snapshot:{
      selection:saved.selection, from:saved.from, to:saved.to, scope:saved.scope, forecastThrough:saved.forecastThrough,
      dispatchThrough:saved.dispatchThrough, formula:saved.formula, grain:saved.grain, fulfillment:saved.fulfillment,
      code:saved.code, kg:saved.kg
    }});
  }

  async function read(s) {
    requireSession(s);
    var stored = await IDB.get(s.key);
    requireSession(s);
    if (stored === undefined) return {rev:null, entries:[]};
    if (!stored || !text(stored.rev, 24) || !revision.test(stored.rev) || !stored.data || stored.data.enc !== (s.dek ? 1 : 0)) {
      throw new Error("The journal could not be opened for this session.");
    }
    var raw = s.dek ? await unsealWith(s.dek, stored.data) : JSON.parse(stored.data.v);
    requireSession(s);
    if (!raw || raw.version !== 1 || raw.owner !== s.key || raw.file !== s.file || raw.rev !== stored.rev ||
        !Array.isArray(raw.entries) || raw.entries.length > LIMIT) throw new Error("The journal could not be validated.");
    var entries = raw.entries.map(checkedEntry);
    if (new Set(entries.map(function (entry) { return entry.id; })).size !== entries.length) throw new Error("The journal contains duplicate entries.");
    return {rev:stored.rev, entries:entries};
  }

  function commit(s, expected, next) {
    requireSession(s);
    return new Promise(function (resolve, reject) {
      var tx = s.db.transaction("kv", "readwrite"), store = tx.objectStore("kv"), written = false;
      var request = store.get(s.key);
      request.onsuccess = function () {
        if (!current(s)) { tx.abort(); return; }
        var actual = request.result === undefined ? null : request.result && request.result.rev;
        if (actual === expected) { store.put(next, s.key); written = true; }
      };
      tx.oncomplete = function () { resolve(written); };
      tx.onabort = tx.onerror = function () { reject(new Error("The browser could not save the journal.")); };
    });
  }

  async function change(s, edit) {
    for (var attempt = 0; attempt < 4; attempt++) {
      var old = await read(s), entries = edit(old.entries);
      var rev = hexOf(rnd(12));
      var raw = {version:1, owner:s.key, file:s.file, rev:rev, entries:entries};
      var data = s.dek ? await sealWith(s.dek, raw) : {enc:0, v:JSON.stringify(raw)};
      if (await commit(s, old.rev, {rev:rev, data:data})) {
        requireSession(s);
        return entries;
      }
    }
    throw new Error("Another window is saving the journal. Try again shortly.");
  }

  function add(s, input, snapshot) {
    var now = new Date().toISOString(), id = hexOf(rnd(12));
    var entry = checkedEntry(Object.assign(fields(input), {id:id, rev:id, created:now, updated:now, snapshot:snapshot}));
    return change(s, function (entries) {
      if (entries.length >= LIMIT) throw new Error("The journal holds 200 entries. Remove an older entry to save another.");
      return [entry].concat(entries);
    });
  }

  function revise(s, entry, input) {
    var patch = input === null ? null : fields(input);
    return change(s, function (entries) {
      var found = entries.find(function (x) { return x.id === entry.id; });
      if (!found || found.rev !== entry.rev) throw new Error("This entry changed in another window. Reopen it to continue.");
      var keep = entries.filter(function (x) { return x.id !== entry.id; });
      if (!patch) return keep;
      return [Object.assign({}, found, patch, {rev:hexOf(rnd(12)), updated:new Date().toISOString()})].concat(keep);
    });
  }

  /* v2.11 review: entries saved while this browser was open (no sign-in) sit under the ":open" key in plain JSON. Once the
     browser is protected and an Admin with full access is signed in, they move into that Admin's sealed journal and the plain
     record is deleted, so nothing stays readable or orphaned. Invalid entries are dropped; the 200-entry limit holds. */
  var OPEN_KEY = "nq-decision-v1:open", adoptedFor = null;
  async function adopt() {
    if (!S.protected || !S.dek || S.role !== "admin" || adoptedFor === S.dek) return 0;
    var s = session();
    if (!s || !s.dek || s.key === OPEN_KEY) return 0;
    adoptedFor = S.dek;
    var stored = await IDB.get(OPEN_KEY);
    if (stored === undefined) return 0;
    var moved = [];
    try {
      var raw = stored && stored.data && stored.data.enc === 0 ? JSON.parse(stored.data.v) : null;
      (raw && Array.isArray(raw.entries) ? raw.entries : []).forEach(function (e) { try { moved.push(checkedEntry(e)); } catch (err) {} });
    } catch (err) { moved = []; }
    if (moved.length) {
      await change(s, function (entries) {
        var have = new Set(entries.map(function (x) { return x.id; }));
        return entries.concat(moved.filter(function (x) { return !have.has(x.id); })).slice(0, LIMIT);
      });
    }
    requireSession(s);
    await IDB.del(OPEN_KEY);
    return moved.length;
  }

  window.addEventListener("takween-auth:signout", function () { epoch++; });
  return {unavailable:unavailable, session:session, current:current, read:read, add:add, revise:revise, adopt:adopt};
})();

/* Decision Room UI. Native controls route into the existing dashboard and source traces. */
function nqdExecutiveLink(el) {
  var actions = el.querySelector(".exv-toolbar .tx-actions");
  if (!actions || !can("view")) return;
  var button = document.createElement("button");
  button.type = "button";
  button.className = "btn nqd-link";
  button.textContent = "Decision Room ↗";
  button.addEventListener("click", function () { if (can("view")) goPage("decision"); });
  actions.insertBefore(button, actions.firstChild);
}

var pgNQDecision = (function () {
  var arrow = '<span aria-hidden="true" class="nqd-arrow">↗</span>';
  var pages = ["exec3d", "reporting", "committee", "sales", "summary", "data", "trend", "formulas"];
  var statusLabels = {open:"Open", working:"In progress", closed:"Closed"};

  function button(label, route, cls) {
    return '<button type="button" class="' + (cls || "btn") + '" data-nqd-route="' + route + '">' + esc(label) + '</button>';
  }

  function metric(label, value, detail, route) {
    return '<button type="button" class="nqd-stat" data-nqd-route="' + route + '"><span>' + esc(label) + '</span><strong>' +
      esc(value) + '</strong><small>' + esc(detail) + '</small>' + arrow + '</button>';
  }

  function pct(value) { return fmtPct(value, 1); }
  function day(value) { return value ? dLabel(value, true) : "Unavailable"; }
  function kg(value) { return value == null ? "—" : fmtKg(value) + " KG"; }
  function signed(value, percent) {
    if (!Number.isFinite(value)) return "Unavailable";
    var n = percent ? pct(Math.abs(value)) : kg(Math.abs(value));
    return (value > 0 ? "+" : value < 0 ? "−" : "") + n;
  }

  function hero(M) {
    var C = M.coverage, m = M.m, o = M.brief, hint = M.readable ? xbStatus(m.fulfil, o.t, o.on) : "Dated Daily FC and dispatch required";
    var attain = S.settings.formulas && S.settings.formulas.attain;
    var attainLabel = attain && normF(attain) !== normF(FORM_DEFAULT.attain) ? "Active custom formula" : "Dispatch ÷ Daily FC";
    return '<header class="nqd-hero"><div class="nqd-ocean" aria-hidden="true"></div><div class="nqd-eyebrow">TAKWEEN <i></i> Commercial operations</div>' +
      '<div class="nqd-hero-grid"><div><div class="nqd-hero-kicker">EXECUTIVE BRIEF</div><h2>Decision Room</h2>' +
      '<p>' + esc(M.sel.from ? day(M.sel.from) + " – " + day(M.sel.to) : "Reporting window pending") + '</p>' +
      '<div class="nqd-scope" title="' + esc(M.sel.label) + '">' + esc(M.sel.label) + '</div></div>' +
      '<button type="button" class="nqd-signal nqd-' + M.signal.tone + '" data-nqd-route="' + M.signal.target + '">' +
      '<span class="nqd-eyebrow">Decision priority</span><b>' + esc(M.signal.label) + '</b><small>' + esc(M.signal.detail) + '</small>' + arrow + '</button></div></header>' +
      '<div class="nqd-tools" data-html2canvas-ignore="true">' + button("Executive 3D ↗", "exec3d") + button("Report checks ↗", "reporting") +
      button("Committee ↗", "committee") + '<button type="button" class="btn" data-nqd-motion>Pause motion</button>' +
      (can("export") ? '<button type="button" class="btn pri nqd-evidence" data-nqd-export>Download evidence CSV</button>' : '') + '</div>' +
      '<div class="nqd-kpis" role="group" aria-label="Overall order fulfillment KPIs">' +
      metric("Fulfillment", pct(M.readable ? m.fulfil : null), hint, "fulfil") +
      metric("Attainment", pct(M.readable ? m.attain : null), attainLabel, "attain") +
      metric("Fulfillment delta", M.readable ? pctPts(o.delta) : "—", M.readable && o.recon ? kg(o.shKg + o.ovKg) + " absolute gap" : "Open reason-code reconciliation", "causes") +
      metric("Shipments", C.lastA && !C.invalid ? fmtKg(m.a) : "—", C.lastA ? "Dispatched KG" : "Dated dispatch rows pending", "a") + '</div>' +
      '<div class="nqd-dates" role="group" aria-label="Reporting dates">' +
      metric("Daily FC reported through", day(C.lastF), C.dates.f.length + " dated readings", "reporting") +
      metric("Dispatch reported through", day(C.lastA), C.dates.a.length + " dated readings", "reporting") +
      metric("Actual sales reported through", day(M.sales.reported), "Open Sales Executive", "sales") + '</div>';
  }

  function flow(M) {
    var detail = M.compare.pairs.length ? M.compare.pairs.length + " matched day offsets" : "Check dated coverage";
    var cause = M.causes.length ? M.causes[0].label : "Review reconciliation";
    return '<section class="nqd-flow" aria-label="Evidence to action workflow"><svg class="nqd-flow-line" aria-hidden="true" viewBox="0 0 900 100" preserveAspectRatio="none">' +
      '<path d="M120 53 C220 53 250 34 340 53 S530 72 590 53 S730 53 780 53" fill="none" vector-effect="non-scaling-stroke"/></svg>' +
      [["01","Check coverage",detail,"comparison"],["02","Trace the reason",cause,"causes"],["03","Record the decision","Owner, due date and status","journal"]].map(function (item) {
        return '<button type="button" class="nqd-node" data-nqd-route="' + item[3] + '"><span>' + item[0] + '</span><b>' + item[1] +
          '</b><small>' + esc(item[2]) + '</small>' + arrow + '</button>';
      }).join("") + '</section>';
  }

  function compareCard(title, r) {
    return '<div class="nqd-compare-card"><h4>' + title + '</h4>' + (r ?
      '<div class="nqd-rates"><span><small>Prior</small><b>' + esc(pct(r.prior)) + '</b></span><i aria-hidden="true">→</i><span><small>Current</small><b>' +
      esc(pct(r.current)) + '</b></span></div><p>Relative change <strong>' + esc(signed(r.relative, true)) +
      '</strong><br>Dispatch difference <strong>' + esc(signed(r.dispatchDifference, false)) + '</strong></p>' : '<p class="nqd-muted">Comparison unavailable for these dates.</p>') + '</div>';
  }

  function comparison(M) {
    var cmp = M.compare;
    return '<section class="nqd-panel nqd-comparison" id="nqdComparison" tabindex="-1" aria-labelledby="nqdCompareTitle">' +
      '<div class="nqd-panel-head"><div><span class="nqd-overline">01 · Coverage</span><h3 id="nqdCompareTitle">Compare periods</h3></div>' +
      (cmp.pairs.length ? '<button type="button" class="btn" data-nqd-pairs>Matched dates ↗</button>' : button("Report checks ↗", "reporting")) + '</div>' +
      '<p class="nqd-muted">' + esc(cmp.range ? "Prior window " + day(cmp.range.from) + " – " + day(cmp.range.to) + " · " + cmp.range.n + " days in each window" : "Choose a dated operational window.") + '</p>' +
      '<div class="nqd-compare-grid">' + compareCard("Whole windows", cmp.raw) + compareCard("Matched day offsets", cmp.matched) + '</div>' +
      '<p class="nqd-muted">' + esc(cmp.currentPaired + " current and " + cmp.priorPaired + " prior dates have both measures. " + cmp.pairs.length +
        " share the same position within their windows. Product mix and activity can differ across paired dates.") + '</p></section>';
  }

  function reasonRows(codes) {
    return codes.map(function (c) {
      var share = Math.max(0, Math.min(100, (c.share || 0) * 100));
      return '<button type="button" class="nqd-reason" data-nqd-reason="' + c.index + '"><div><small>' + (c.side === "short" ? "Shortfall" : "Oversupply") +
        '</small><b>' + esc(c.label) + '</b><span class="nqd-reason-bar" style="--nqd-bar:' + share.toFixed(2) + '%" aria-hidden="true"></span></div>' +
        '<div><strong>' + esc(kg(c.shownKg)) + '</strong><small>' + esc(pctPts(c.percent)) + ' of Daily FC</small></div>' + arrow + '</button>';
    }).join("");
  }

  function reasonLab(M) {
    var codes = M.causes;
    var rest = codes.length > 4 ? '<details class="nqd-more"><summary>Show ' + (codes.length - 4) + ' more reason codes</summary>' + reasonRows(codes.slice(4)) + '</details>' : '';
    var scenario = M.scenarioReady && codes.length ? '<label for="nqdScenarioCode">Reason code</label><select id="nqdScenarioCode">' + codes.map(function (c) {
      return '<option value="' + c.index + '">' + esc(c.label) + '</option>';
    }).join("") + '</select><label for="nqdScenarioRange">Reduce this classified gap by <output id="nqdShare">25%</output></label>' +
      '<input id="nqdScenarioRange" type="range" min="0" max="100" value="25" step="5">' +
      '<div class="nqd-projection" aria-live="polite"><b id="nqdProjected">—</b><span id="nqdRecovered">—</span></div>' +
      '<p class="nqd-muted">Hypothetical fulfillment at the current deviation level. Daily FC and other gaps are held constant.</p>' :
      '<p class="nqd-muted">What-if requires a positive reconciled gap, paired reporting dates, the standard formula and clean operational rows.</p>';
    return '<section class="nqd-panel nqd-causes" id="nqdCauses" tabindex="-1" aria-labelledby="nqdCauseTitle"><div class="nqd-panel-head"><div>' +
      '<span class="nqd-overline">02 · Evidence</span><h3 id="nqdCauseTitle">Reason-code lab</h3></div>' + button("Fulfillment 360° ↗", "rca") + '</div>' +
      '<div class="nqd-lab"><div class="nqd-reasons"><p class="nqd-muted">Ranked by classified KG. Open a reason for recorded and inferred evidence.</p>' +
      (codes.length ? reasonRows(codes.slice(0, 4)) + rest : '<p class="nqd-empty">Reason-code evidence is unavailable or the classified gap is zero.</p>') + '</div>' +
      '<div class="nqd-scenario"><span class="nqd-overline">What-if</span><h4>Reduce one driver</h4>' + scenario + '</div></div></section>';
  }

  function portfolio(M) {
    var p = M.brief ? M.brief.prods : [], orvex = p[0], fish = p[1], trade = M.trade;
    var source = orvex && orvex.xs ? '<div class="nqd-source">' + orvex.xs.map(function (x, i) {
      return '<button type="button" data-nqd-source="' + i + '"><span>' + (x.k === "TAKWEEN" ? "TAKWEEN own" : "Trade / imports") +
        '</span><b>' + esc(pct(x.m && x.m.f > 0 && M.coverageBySource.get(x.k) === 3 ? x.m.fulfil : null)) + '</b></button>';
    }).join("") + '</div>' + (orvex.otherShare > 0 ? '<small class="nqd-muted">' + esc(pct(orvex.otherShare)) + ' of Orvex Daily FC has other source tags.</small>' : '') : '';
    var display = function (x) { return pct(x && !x.none && M.coverageByProduct.get(x.p) === 3 ? x.m.fulfil : null); };
    return '<section class="nqd-panel" aria-labelledby="nqdProductTitle"><div class="nqd-panel-head"><div><span class="nqd-overline">Commercial context</span>' +
      '<h3 id="nqdProductTitle">Products and actual sales</h3></div>' + button("Overall Summary ↗", "summary") + '</div>' +
      '<div class="nqd-products"><article>' + metric("Orvex · combined", display(orvex), "Product fulfillment", "orvex") + source + '</article>' +
      '<article>' + metric("Lumora", display(fish), "Product fulfillment", "fish") + '</article><article>' +
      metric("Meridian Trade direct", fmtPct(trade ? trade.cov : null, 0), "Modeled 1:1 · supplier-direct", "summary") + '</article></div>' + xbSalesHtml(M.sales) + '</section>';
  }

  function journalPanel() {
    return '<section class="nqd-panel nqd-journal" id="nqdJournal" tabindex="-1" aria-labelledby="nqdJournalTitle" data-html2canvas-ignore="true"><div class="nqd-panel-head"><div>' +
      '<span class="nqd-overline">03 · Follow-up</span><h3 id="nqdJournalTitle">Decision journal</h3></div>' +
      '<button type="button" class="btn pri" data-nqd-new hidden>Record follow-up</button></div>' +
      '<p class="nqd-muted">Saved in this browser for this dashboard file and login. Password sessions encrypt their entries.</p>' +
      '<p class="nqd-message" data-nqd-journal-status role="status">Opening journal…</p><div data-nqd-journal-body hidden>' +
      '<div class="nqd-journal-controls"><label>Find a decision <input type="search" data-nqd-search placeholder="Owner, action or reason"></label>' +
      '<label>Scope <select data-nqd-history><option value="all">All saved</option><option value="selection">This selection</option></select></label></div>' +
      '<div class="nqd-journal-list" data-nqd-entries></div></div></section>';
  }

  function methodPanel(M) {
    var checks = M.checks.checks.filter(function (c) { return c.status === "attention"; });
    return '<details class="nqd-panel nqd-methods"><summary>Methods and reporting limitations <span>' + checks.length + ' flagged</span></summary>' +
      '<div class="nqd-method-body"><dl><dt>Active fulfillment formula</dt><dd>' + esc(M.formula) + '</dd><dt>Deviation level</dt><dd>' + esc(M.grain) +
      '</dd><dt>Comparison basis</dt><dd>Same-length calendar windows, current slicers and the existing aggregation engine.</dd><dt>Trade assumption</dt>' +
      '<dd>Meridian Trade uses an eligible supplier-direct sales proxy. Operational KPIs use the operational workbook.</dd></dl>' +
      (checks.length ? '<ul>' + checks.map(function (c) { return '<li><b>' + esc(c.label) + '</b> · ' + esc(c.detail) + '</li>'; }).join("") + '</ul>' : '<p>Report checks found zero flags in the current selection.</p>') +
      button("Open report checks ↗", "reporting") + '</div></details>';
  }

  function jump(host, id) {
    var target = host.querySelector("#" + id);
    if (target) {
      target.focus({preventScroll:true});
      target.scrollIntoView({behavior:txPauseState() ? "auto" : "smooth", block:"start"});
    }
  }

  function sourceFilter(M, button) {
    var sh = M.brief && M.brief.prods[0], src = sh && sh.xs && sh.xs[+button.getAttribute("data-nqd-source")];
    if (src) applyFilters({p:[sh.p], xs:[src.k]}, "summary");
  }

  function route(M, host, key) {
    if (!can("view")) return;
    if (pages.includes(key)) { goPage(key); return; }
    if (key === "rca") { txAct({type:"delta"}); return; }
    if (key === "comparison" || key === "causes" || key === "journal") {
      jump(host, {comparison:"nqdComparison",causes:"nqdCauses",journal:"nqdJournal"}[key]); return;
    }
    if (["fulfil","attain","a"].includes(key)) {
      if (M.sl.rows.length) txAct({type:"metric", metric:key}); else goPage("data");
      return;
    }
    if (key === "orvex" || key === "fish") {
      var p = M.brief && M.brief.prods[key === "orvex" ? 0 : 1];
      if (p && !p.none) applyFilters({p:[p.p]}, "summary"); else goPage("summary");
    }
  }

  function matchedDates(M) {
    var pairs = M.compare.pairs;
    modal("Matched reporting dates", '<p class="nqd-muted">Both windows have dated Daily FC and dispatch rows for these day offsets. The evidence CSV includes all pairs.</p>' +
      '<div class="tblwrap nqd-pairs"><table class="mx"><thead><tr><th>Current window</th><th>Prior window</th></tr></thead><tbody>' +
      pairs.map(function (p) { return '<tr><td>' + esc(day(p[0])) + '</td><td>' + esc(day(p[1])) + '</td></tr>'; }).join("") + '</tbody></table></div>', [{label:"Close"}]);
  }

  function wire(host, M) {
    var range = host.querySelector("#nqdScenarioRange"), pick = host.querySelector("#nqdScenarioCode"), whatIf = null;
    function recalc() {
      if (!range) return;
      whatIf = NQDEvidence.scenario(M, +pick.value, +range.value);
      host.querySelector("#nqdShare").textContent = range.value + "%";
      host.querySelector("#nqdProjected").textContent = whatIf ? pct(whatIf.projected) : "—";
      host.querySelector("#nqdRecovered").textContent = whatIf ? "Current " + pct(whatIf.current) + " · " + kg(whatIf.reduction) + " illustrative gap reduction" : "Unavailable";
    }
    if (range) { range.addEventListener("input", recalc); pick.addEventListener("change", recalc); recalc(); }
    var motion = host.querySelector("[data-nqd-motion]");
    function motionLabel() {
      var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      motion.disabled = !!reduced;
      motion.setAttribute("aria-pressed", String(!!txPauseState()));
      motion.textContent = reduced ? "Reduced motion" : TX.paused ? "Resume motion" : "Pause motion";
    }
    motion.addEventListener("click", function () {
      TX.paused = !TX.paused; lsSet("of_3d_motion", TX.paused ? "off" : "on"); txMotionSync(); motionLabel();
    });
    motionLabel();
    host.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b || !host.contains(b) || !S.ready || !can("view")) return;
      var r = b.getAttribute("data-nqd-route"), reason = b.getAttribute("data-nqd-reason");
      if (r) route(M, host, r);
      else if (reason !== null) txAct({type:"reason", index:+reason});
      else if (b.hasAttribute("data-nqd-source")) sourceFilter(M, b);
      else if (b.hasAttribute("data-nqd-pairs")) matchedDates(M);
      else if (b.hasAttribute("data-nqd-export")) NQDEvidence.exportEvidence(M, whatIf);
      else if (b.hasAttribute("data-xbgo")) route(M, host, b.getAttribute("data-xbgo"));
    });
    var asof = host.querySelector("#xbAsOf");
    if (asof) asof.addEventListener("change", function () {
      SA_ASOF = asof.value || null; renderPage(true);
      var next = document.getElementById("xbAsOf"); if (next) next.focus({preventScroll:true});
    });
    openJournal(host, M, function () { return whatIf ? whatIf.code : M.causes[0]; });
  }

  function journalForm(entry, snapshot) {
    var f = entry || {action:"",owner:"",due:"",status:"open"};
    return '<div class="nqd-entry-context"><b>' + esc(snapshot.code) + '</b><p>' + esc(day(snapshot.from) + " – " + day(snapshot.to) + " · " + snapshot.scope) +
      '</p><p>Saved fulfillment ' + esc(pct(snapshot.fulfillment)) + ' · Gap ' + esc(kg(snapshot.kg)) + '</p><p>Daily FC through ' + esc(day(snapshot.forecastThrough)) +
      ' · Dispatch through ' + esc(day(snapshot.dispatchThrough)) + '</p><p>Formula ' + esc(snapshot.formula) + ' · ' + esc(snapshot.grain) + '</p></div>' +
      '<div class="nqd-form"><label>Action<textarea data-nqd-action rows="3" maxlength="700" required>' + esc(f.action) + '</textarea></label>' +
      '<label>Owner<input data-nqd-owner type="text" maxlength="100" value="' + esc(f.owner) + '"></label>' +
      '<label>Due date<input data-nqd-due type="date" value="' + esc(f.due) + '"></label><label>Status<select data-nqd-status>' +
      Object.keys(statusLabels).map(function (k) { return '<option value="' + k + '"' + (k === f.status ? ' selected' : '') + '>' + statusLabels[k] + '</option>'; }).join("") +
      '</select></label></div><p class="errline" data-nqd-save-error role="status"></p>';
  }

  function editJournal(s, entry, snapshot, opener, refreshed) {
    if (!NQDJournal.current(s)) return;
    var busy = false, dlg;
    function write(back, close, remove) {
      if (busy) return false;
      var status = back.querySelector("[data-nqd-save-error]");
      var input = remove ? null : {action:back.querySelector("[data-nqd-action]").value, owner:back.querySelector("[data-nqd-owner]").value,
        due:back.querySelector("[data-nqd-due]").value, status:back.querySelector("[data-nqd-status]").value};
      busy = true; status.textContent = "Saving…";
      Promise.resolve().then(function () { return entry ? NQDJournal.revise(s, entry, input) : NQDJournal.add(s, input, snapshot); })
        .then(function (entries) { if (NQDJournal.current(s)) { close(); refreshed(entries); } })
        .catch(function (error) { if (back.isConnected) status.textContent = error instanceof Error ? error.message : "The journal could not save this change."; })
        .finally(function () { busy = false; });
      return false;
    }
    var buttons = [{label:"Cancel"}];
    if (entry) buttons.push({label:"Remove entry", danger:true, onClick:function (back, close) {
      return confirm("Remove this saved decision from this browser?") ? write(back, close, true) : false;
    }});
    buttons.push({label:"Save follow-up", pri:true, onClick:function (back, close) { return write(back, close, false); }});
    function signout() { if (dlg) dlg.close(); }
    dlg = modal(entry ? "Review saved follow-up" : "Record a follow-up", journalForm(entry, snapshot), buttons, true, function () {
      window.removeEventListener("takween-auth:signout", signout);
      if (opener.isConnected) opener.focus({preventScroll:true});
    });
    window.addEventListener("takween-auth:signout", signout, {once:true});
    dlg.el.querySelector("[data-nqd-action]").focus();
  }

  function openJournal(host, M, currentCode) {
    var panel = host.querySelector("#nqdJournal"), s = NQDJournal.session();
    var note = panel.querySelector("[data-nqd-journal-status]");
    if (!s) { note.textContent = NQDJournal.unavailable(); return; }
    var add = panel.querySelector("[data-nqd-new]"), body = panel.querySelector("[data-nqd-journal-body]");
    var list = panel.querySelector("[data-nqd-entries]"), search = panel.querySelector("[data-nqd-search]"), scope = panel.querySelector("[data-nqd-history]");
    var hash, entries = [];
    function live() { return host.isConnected && NQDJournal.current(s); }
    function renderEntries() {
      if (!live()) return;
      var q = search.value.trim().toLowerCase();
      var visible = entries.filter(function (x) {
        return (scope.value === "all" || x.snapshot.selection === hash) && [x.action, x.owner, x.snapshot.code].join(" ").toLowerCase().includes(q);
      });
      note.textContent = visible.length + " of " + entries.length + " saved decisions";
      list.innerHTML = visible.length ? visible.map(function (entry) {
        var d = entry.snapshot;
        return '<button type="button" class="nqd-entry" data-nqd-entry="' + entry.id + '"><div><span class="nqd-entry-state nqd-state-' + entry.status + '">' + statusLabels[entry.status] +
          '</span><b>' + esc(entry.action) + '</b><small>' + esc(d.code + " · " + day(d.from) + " – " + day(d.to)) + '</small></div><div><strong>' +
          esc(entry.owner || "Unassigned") + '</strong><small>' + esc(entry.due ? "Due " + day(entry.due) : "Due date pending") + '</small><small>' +
          (d.selection === hash ? "This selection" : "Earlier context") + '</small></div>' + arrow + '</button>';
      }).join("") : '<p class="nqd-empty">Saved decisions matching this view will appear here.</p>';
    }
    function refreshed(next) { entries = next; renderEntries(); }
    Promise.all([NQDJournal.read(s), NQDEvidence.selectionKey(M)]).then(function (result) {
      if (!live()) return;
      hash = result[1]; body.hidden = false;
      add.hidden = !(rdISOValid(M.sel.from) && rdISOValid(M.sel.to) && M.sel.from <= M.sel.to);
      refreshed(result[0].entries);
    }).catch(function () { if (live()) note.textContent = "The browser could not open the saved journal."; });
    search.addEventListener("input", renderEntries);
    scope.addEventListener("change", renderEntries);
    add.addEventListener("click", function () {
      if (live() && hash && !add.hidden) editJournal(s, null, NQDEvidence.snapshot(M, hash, currentCode()), add, refreshed);
    });
    list.addEventListener("click", function (e) {
      var b = e.target.closest("[data-nqd-entry]");
      if (!b || !live()) return;
      var entry = entries.find(function (x) { return x.id === b.getAttribute("data-nqd-entry"); });
      if (entry) editJournal(s, entry, entry.snapshot, b, refreshed);
    });
  }

  return function (el) {
    if (!can("view")) { el.innerHTML = emptyBox("Sign in to open the Decision Room."); return; }
    var M = NQDEvidence.model();
    el.innerHTML = '<div class="nqd-room">' + hero(M) + flow(M) + '<div class="nqd-grid">' + comparison(M) + reasonLab(M) +
      '</div>' + portfolio(M) + journalPanel() + methodPanel(M) +
      '<p class="nqd-footer">Evidence uses the active workbook, slicers and formulas. Review inferred reasons in Fulfillment 360°.</p></div>';
    wire(el.querySelector(".nqd-room"), M);
  };
})();

var _renderPageNQD = renderPage;
renderPage = function () {
  var result = _renderPageNQD.apply(this, arguments);
  NQDJournal.adopt().then(function (n) {
    if (n) toast(n + (n === 1 ? " decision" : " decisions") + " saved before sign-in was set up moved into your journal, encrypted.");
  }).catch(function () {});
  return result;
};

EXTRA_PAGES.decision = pgNQDecision;
TPL.decision = "titleonly";
(function () {
  var tabs = document.getElementById("tabs"), exec = tabs && tabs.querySelector('[data-page="exec3d"]');
  if (!tabs || tabs.querySelector('[data-page="decision"]')) return;
  var b = document.createElement("button");
  b.type = "button";
  b.className = "nqd-tab";
  b.setAttribute("data-page", "decision");
  b.setAttribute("data-perm", "view");
  b.textContent = "Decision Room";
  tabs.insertBefore(b, exec || tabs.firstChild);
})();
window.addEventListener("takween-auth:signout", function () {
  var room = document.querySelector("#page .nqd-room");
  if (room) room.remove();
});

