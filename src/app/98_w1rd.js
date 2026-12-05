/* v2.11.0 · Reporting-integrity helpers for the Decision Room and Executive 3D pages, from the user's Codex v3.1.4 reference
   (Takween_Dashboard_v3.1_Decision_Room.html, build 3.1.4-nav-choice-preview.1, sha256 1f039f63…). Only the four pure helpers
   the two pages call are taken: rdISOValid, rdCoverage + rdChecks, rdDateCoverage, rdComparison. They read the selected rows
   and return values; nothing existing changes. Left in the reference: its Reporting page, its stricter quantity check on
   loading files, and its rewording of the Executive Brief's status sentences (xbStatus, xbHeadline, xbConclusion). */
function rdISOValid(s){if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  var y=+s.slice(0,4),m=+s.slice(5,7),d=+s.slice(8,10),days=[31,y%4===0&&(y%100!==0||y%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
  return y>=1&&m>=1&&m<=12&&d>=1&&d<=days[m-1];}
function rdCoverage(rows){var kinds={m:Object.create(null),cdp:Object.create(null),f:Object.create(null),a:Object.create(null)},invalid=0,missingDepot=[],missingSource=[],negative=0,duplicates=0,seen=Object.create(null);
  rows.forEach(function(r){var bad=!rdISOValid(r.d)||["m","cdp","f","a"].some(function(k){return typeof r[k]!=="number"||!isFinite(r[k]);});if(bad)invalid++;
    if(kinds[r.k]&&rdISOValid(r.d))kinds[r.k][r.d]=1;
    if(r.k==="a"&&(!r.dp||r.dp==="(blank)"))missingDepot.push(r);
    if(r.p==="Orvex"&&r.xs!=="TAKWEEN"&&r.xs!=="Trade/Imports")missingSource.push(r);
    if((r.k==="a"&&r.a<0)||(r.k==="f"&&r.f<0))negative++;
    var key=JSON.stringify([r.d,r.k,r.p,r.c,r.ch,r.dp,r.s,r.bp,r.sku,r.v,r.w,r.t,r.desc]);if(seen[key])duplicates++;seen[key]=1;});
  var dates={};Object.keys(kinds).forEach(function(k){dates[k]=Object.keys(kinds[k]).sort();});
  var lastF=dates.f[dates.f.length-1]||null,lastA=dates.a[dates.a.length-1]||null;
  return {dates:dates,invalid:invalid,missingDepot:missingDepot,missingSource:missingSource,negative:negative,duplicates:duplicates,lastF:lastF,lastA:lastA,
    comparableTo:lastF&&lastA?(lastF<lastA?lastF:lastA):null,
    forecastOnly:dates.f.filter(function(d){return !kinds.a[d];}),dispatchOnly:dates.a.filter(function(d){return !kinds.f[d];})};}
function rdChecks(sl,ctx){ctx=ctx||{};var R=sl.rows||[],C=rdCoverage(R),checks=[],push=function(id,status,label,detail,page){checks.push({id:id,status:status,label:label,detail:detail,page:page||"data"});};
  push("loaded",R.length?"pass":"attention","Operational data",R.length?fmtKg(R.length)+" rows in the current selection.":"No operational rows in this selection. Supplier-direct Meridian records do not replace the operational workbook.");
  if(!R.length)return {sl:sl,C:C,checks:checks,flags:1};
  push("integrity",C.invalid?"attention":"pass","Stored dates and numbers",C.invalid?fmtKg(C.invalid)+" rows contain an invalid date or non-finite/missing measure. They remain untouched; the affected source needs correction and re-import.":"Dates and stored measures pass the format and finite-number checks.");
  push("dailyfc",C.lastF?"pass":"attention","Daily FC reported through",C.lastF?dLabel(C.lastF,true)+" · "+C.dates.f.length+" dates have Daily FC rows.":"No Daily FC rows. Fulfillment and attainment have no defensible forecast denominator.");
  push("dispatch",C.lastA?"pass":"attention","Dispatch reported through",C.lastA?dLabel(C.lastA,true)+" · "+C.dates.a.length+" dates have dispatch rows.":"No dispatch rows. Missing rows do not establish that dispatch was zero.");
  if(C.comparableTo&&sl.to>C.comparableTo)push("cutoff","attention","Selected period extends beyond comparable actuals","Daily FC and dispatch both reach "+dLabel(C.comparableTo,true)+"; the selected period ends "+dLabel(sl.to,true)+". Later plan rows may affect CDP-based comparisons.");
  if(C.forecastOnly.length)push("missingdispatch","attention","Daily FC dates without dispatch rows",C.forecastOnly.length+" dates: "+C.forecastOnly.slice(0,6).map(function(d){return dLabel(d);}).join(", ")+(C.forecastOnly.length>6?" …":"")+". This can mean no activity or incomplete reporting; the file alone cannot decide.");
  if(C.dispatchOnly.length)push("missingforecast","attention","Dispatch dates without Daily FC rows",C.dispatchOnly.length+" dates have dispatch and no Daily FC rows. Their dispatch is retained in the existing formulas.");
  push("cdp",C.dates.cdp.length?"pass":"info","CDP coverage",C.dates.cdp.length?C.dates.cdp.length+" dates have CDP rows.":"No CDP rows; CDP-based ratios may be unavailable. Daily fulfillment can still be assessed.");
  push("depot",C.missingDepot.length?"attention":"pass","Dispatch depot mapping",C.missingDepot.length?C.missingDepot.length+" dispatch rows have no depot. Depot comparisons can understate service; the overall figures retain these rows.":"Every dispatch row in this selection has a depot label.","depot");
  var shr=R.some(function(r){return r.p==="Orvex";});if(shr)push("source",C.missingSource.length?"attention":"pass","Orvex item-source mapping",C.missingSource.length?C.missingSource.length+" Orvex rows have no unambiguous TAKWEEN or Trade/Imports item source. Orvex remains one product; source views do not form an additive fulfillment split.":"Orvex rows have recognized item-source labels. Cross-source fulfillment can still net at product × size.","attrs");
  if(C.negative)push("returns","info","Negative operational quantities",C.negative+" Daily FC or dispatch rows are negative. They remain in the formulas; matching-based causes may not trace every returned KG.","rca");
  if(C.duplicates)push("repeats","attention","Repeated row candidates",C.duplicates+" additional rows repeat the same date, measure, dimensions, quantities, time and description. Genuine repeats are possible; nothing is removed automatically.");
  if(ctx.custom)push("formulas","info","Custom definitions or thresholds","The formulas, deviation level or colour thresholds differ from workbook defaults. The current definitions apply everywhere.","formulas");
  var sa=ctx.sales;push("sales",sa&&sa.reported?(sa.stale?"attention":"pass"):"info","Actual Sales reporting date",sa&&sa.reported?"Reported through "+dLabel(sa.reported,true)+(sa.stale?"; sales end earlier than operational actuals.":"."):"Reporting Date Not Available in this selection. Actual Sales is a supporting commercial figure.","sales");
  if(ctx.trade)push("trade","info","Supplier-direct Trade coverage","Meridian coverage is a sales-based 1:1 reporting proxy, modeled rather than measured. It is excluded from operational KPIs.","summary");
  push("causes","info","Meaning of the reason codes","Matching rules suggest causes. Manually recorded codes are distinguished from inferred codes in the detail cards; this screen does not independently prove causation.","rca");
  return {sl:sl,C:C,checks:checks,flags:checks.filter(function(c){return c.status==="attention";}).length};}
function rdDateCoverage(rows){var f=Object.create(null),a=Object.create(null);rows.forEach(function(r){if(rdISOValid(r.d)){if(r.k==="f")f[r.d]=1;if(r.k==="a")a[r.d]=1;}});var F=Object.keys(f).sort(),A=Object.keys(a).sort();return {lastF:F[F.length-1]||null,lastA:A[A.length-1]||null,paired:F.filter(function(d){return a[d];}).length};}
function rdComparison(sl){if(!rdISOValid(sl.from)||!rdISOValid(sl.to)||sl.from>sl.to)return null;var range=hlPrevRange(sl.from,sl.to),f=Object.assign({},S.f,{from:range.from,to:range.to}),rows=filterRows(f);
  if(!rows.length)return {range:range,available:false};var m=agg(rows),C=rdDateCoverage(rows),now=rdDateCoverage(sl.rows);
  return {range:range,available:m.f>0&&m.fulfil!=null&&C.paired>0&&now.paired>0/* v2.11 review: both windows need dated Daily FC and dispatch, as in the Decision Room */,m:m,covered:C.paired,currentCovered:now.paired,partial:C.paired<range.n||now.paired<range.n};}

/* v2.11.0 · Report checks: the reporting-integrity page the Decision Room and Executive 3D link to ("Report checks ↗", the
   coverage step), from the same reference. Added with them, beyond the handoff's two pages, so none of their 17 links is
   dead. It lists rdChecks for the selection and downloads them (export permission). Its tweak to the Brief tab is left out. */
function rdCurrentChecks(sl){return rdChecks(sl,{custom:customFormulas(),sales:saReport(sl,SA_ASOF),trade:!!(S.mt&&S.mt.rows&&S.mt.rows.length)});}
function rdRowHtml(c){return '<article class="rd-check rd-'+c.status+'"><div><span class="rd-status">'+esc(c.status==="attention"?"Attention":c.status==="pass"?"Checked":"Context")+'</span><h3>'+esc(c.label)+'</h3><p>'+esc(c.detail)+'</p></div><button class="btn ghost" type="button" data-rd-page="'+esc(c.page)+'">'+esc(c.page==="data"?"Data":c.page==="attrs"?"Item attributes":c.page==="rca"?"Fulfillment 360°":c.page==="summary"?"Overall Summary":c.page==="sales"?"Sales Executive":c.page==="formulas"?"Formulas":"Depot")+' →</button></article>';}
function rdCsv(Z){var rows=[["Report checks",APP_BUILD],["Selected from",Z.sl.from||""],["Selected to",Z.sl.to||""],["Daily FC reported through",Z.C.lastF||"Not available"],["Dispatch reported through",Z.C.lastA||"Not available"],["Check","Status","Detail"]];
  Z.checks.forEach(function(c){rows.push([c.label,c.status,c.detail]);});return "\ufeff"+rows.map(function(row){return row.map(csvCell).join(",");}).join("\r\n");}
function rdExportChecks(){if(!can("export"))return false;var Z=rdCurrentChecks(slice());saveBlob("Report_checks_"+(Z.sl.to||"all")+".csv",new Blob([rdCsv(Z)],{type:"text/csv;charset=utf-8"}));return true;}
function pgReporting(el){var sl=slice(),Z=rdCurrentChecks(sl),C=Z.C;
  el.innerHTML=pageHead("Report checks",sl,null,esc(Z.flags?Z.flags+" reporting limitations in this selection":"No flags in these reporting checks"))+
    '<section class="rd-report rd-reveal"><div class="rd-report-head"><p>Confidence before conclusions. These checks assess the loaded rows; they cannot establish that a source file is complete.</p><div class="rd-actions">'+(can("export")?'<button type="button" class="btn" data-rd-export>Download checks</button>':'')+
    (C.comparableTo&&sl.to>C.comparableTo?'<button type="button" class="btn pri" data-rd-cap>Through comparable actuals</button>':'')+'</div></div><div class="rd-checks">'+Z.checks.map(rdRowHtml).join("")+'</div></section>';
  el.querySelectorAll("[data-rd-page]").forEach(function(b){b.addEventListener("click",function(){goPage(b.getAttribute("data-rd-page"));});});
  var ex=el.querySelector("[data-rd-export]");if(ex)ex.addEventListener("click",rdExportChecks);
  var cap=el.querySelector("[data-rd-cap]");if(cap)cap.addEventListener("click",function(){applyFilters({from:sl.from,to:C.comparableTo});var b=document.querySelector('#tabs [data-page="reporting"]');if(b)b.focus({preventScroll:true});});}
EXTRA_PAGES.reporting=pgReporting;TPL.reporting="agenda";
(function(){var tabs=document.getElementById("tabs");if(!tabs||tabs.querySelector('[data-page="reporting"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","reporting");b.textContent="Report checks";tabs.insertBefore(b,tabs.querySelector('[data-page="data"]'))})();
