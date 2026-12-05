/* ================= v3.0.0 Trend Explorer — the engine (pure: no DOM, no page state written) =================
   docs/v3/trend-data-contract.md is the contract. Every cell (a group × a time bucket) is the dashboard's own measure on that
   cell's rows: aggStart / aggAdd / aggFinish with the active formulas (evalF) and deviation grain, so a cell equals what the
   dashboard shows for the same filters and dates. Rates are recomputed from the cell's summed inputs, never averaged.
   Volumes (KG) add up from day to week to month and from child to parent; shortfall, oversupply and the rates do not (the
   dashboard nets them within the deviation grain), so they are flagged "not additive" and never summed.
   Calendar: the rows' dates are calendar strings (toISO); buckets are taken on the strings with UTC-safe helpers (addDays,
   daysInMonth), so no browser timezone moves a row. Weeks run Saturday to Friday (decision at checkpoint 1), labelled by
   their Saturday. A bucket the range cuts is "partial", with its day count; a bucket with no rows is "no data", never 0.
   States carried to the UI: a cell with no rows → noData; a rate with a zero denominator → null (shown "—"); a valid zero
   stays 0. Sales (S.sales) and Meridian (S.mt) cells go through their own measures (sagg, the Meridian eligibility); the
   Meridian 1:1 proxy is modeled and monthly only, never mixed into the actual measures. The rows passed in are already the
   user's: a limited copy carries only its scope (scopedPayload), and the caller applies the slicers (filterRows).        */
var TR_WEEKDAY=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],TR_MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
/* the dimensions a cell can be grouped by (operational rows); the label shown for an unknown value */
var TR_DIMS={p:"Product",c:"Category",xs:"Item source",sku:"SKU",s:"HO/WR Size",g:"Product group",bp:"Customer (BP)",ch:"Channel",rg:"Region",dp:"Depot"};
var TR_PLAN_METRICS={cdp:1,m:1,fcacc:1,bias:1,cov:1,udp:1}; /* need CDP / Monthly FC rows, which carry no customer (contract C, note 3) */
function trDow(iso){return new Date(iso+"T00:00:00Z").getUTCDay();}
function trWeekStart(iso){return addDays(iso,-((trDow(iso)+1)%7));} /* the Saturday on or before the date (Sat → 0 days back) */
function trBucketKey(iso,grain){return grain==="day"?iso:grain==="week"?trWeekStart(iso):iso.slice(0,7);}
function trBucketBounds(key,grain){if(grain==="day")return {start:key,end:key,days:1};if(grain==="week")return {start:key,end:addDays(key,6),days:7};
  var dim=daysInMonth(key+"-01");return {start:key+"-01",end:key+"-"+String(dim).padStart(2,"0"),days:dim};}
function trDayLabel(iso){return TR_WEEKDAY[trDow(iso)]+" "+(+iso.slice(8,10))+" "+TR_MON[+iso.slice(5,7)-1];}
function trBucketLabel(b,grain){if(grain==="day")return trDayLabel(b.start)+" "+b.start.slice(0,4);if(grain==="week")return trDayLabel(b.start)+(b.start.slice(0,4)!==b.end.slice(0,4)?" "+b.start.slice(0,4):"")+" – "+trDayLabel(b.end)+" "+b.end.slice(0,4);
  return ["January","February","March","April","May","June","July","August","September","October","November","December"][+b.start.slice(5,7)-1]+" "+b.start.slice(0,4);}
/* every bucket that overlaps [from, to], in order, with its full bounds, the part inside the range and whether it is partial */
/* a real calendar date as "YYYY-MM-DD" (30 Feb, month 13 and "2026-9-1" are refused; Date would roll them over) */
function trIsDate(x){if(!/^\d{4}-\d{2}-\d{2}$/.test(x||""))return false;var d=new Date(x+"T00:00:00Z");return !isNaN(d)&&d.toISOString().slice(0,10)===x;}
function trBuckets(from,to,grain){var out=[],seen=Object.create(null);if(!trIsDate(from)||!trIsDate(to)||from>to)return out;
  for(var d=from;d<=to;d=addDays(d,1)){var k=trBucketKey(d,grain);if(!seen[k]){var b=trBucketBounds(k,grain);seen[k]=b;b.key=k;b.from=d;b.inDays=0;out.push(b);}seen[k].to=d;seen[k].inDays++;}
  out.forEach(function(b){b.partial=b.inDays<b.days;b.label=trBucketLabel(b,grain);b.partialText=b.partial?"partial: "+b.inDays+" of "+b.days+" days":"";});return out;}
/* a row's value for a dimension, with the unknown label the dashboard uses */
function trDimVal(r,dim){if(!dim)return "Total";if(dim==="xs")return r.xs||SRC_NOT;
  if(dim==="sku"){if(!r.sku)return "(blank)";var ds=(S.skuDesc&&S.skuDesc[r.sku])||r.desc;return r.sku+(ds?" · "+ds:"");} /* one group per code: the description is the code's first one (rebuildIndex) */
  var v=r[dim];return v==null||v===""?"(blank)":String(v);}
/* the grouping key: the value itself, so a SKU is one group by its code whatever description a row carries */
function trDimKey(r,dim){return dim==="sku"?(r.sku||"(blank)"):trDimVal(r,dim);}
function trGroupKey(r,g1,g2){return g1?trDimKey(r,g1)+(g2?"\u0001"+trDimKey(r,g2):""):"Total";}
/* is a metric available for a grouping? (contract C) — CDP / Monthly FC based measures have no customer */
function trAvail(metric,dims){if(TR_PLAN_METRICS[metric]&&dims.indexOf("bp")>=0)return {ok:false,why:"CDP and Monthly FC rows carry no customer, so this measure is not available by customer."};return {ok:true};}
function trMeasures(m){var V=m.V||{};return {a:m.a,f:m.f,cdp:m.cdp,m:m.m,n:m.n,attain:m.attain,fulfil:m.fulfil,fcacc:m.fcacc,cov:m.cov,udp:m.udp,bias:m.bias,short:V.SHORT||0,over:V.OVER||0,dev:V.DEV_AF||0,V:V};}
/* the cells: rows (already scoped and filtered) × buckets × up to two groupings.
   opt: {from, to, grain: "day"|"week"|"month", g1, g2}. Returns buckets, groups (sorted by Daily FC, then dispatch; each with its
   key values and display labels), the cells keyed "group|bucket", the totals per bucket and per group and the grand total — each recomputed from its own rows. */
function trCells(rows,opt){var grain=opt.grain||"day",B=trBuckets(opt.from,opt.to,grain),inB=Object.create(null),g1=opt.g1||"",g2=opt.g2||"";
  B.forEach(function(b){inB[b.key]=b;});
  var acc=Object.create(null),byG=Object.create(null),byB=Object.create(null),all=[],gl=Object.create(null);
  var BK=Object.create(null); /* the bucket of a date, worked out once per date (a week start costs two Date objects) */
  for(var i=0;i<rows.length;i++){var r=rows[i];if(!r.d||r.d<opt.from||r.d>opt.to)continue;var bk=BK[r.d];if(bk===undefined)bk=BK[r.d]=trBucketKey(r.d,grain);if(!inB[bk])continue;
    var gk=trGroupKey(r,g1,g2);if(!gl[gk])gl[gk]=g1?[[trDimKey(r,g1)].concat(g2?[trDimKey(r,g2)]:[]),[trDimVal(r,g1)].concat(g2?[trDimVal(r,g2)]:[])]:[["Total"],["Total"]];
    var ck=gk+"|"+bk;(acc[ck]||(acc[ck]=[])).push(r);(byG[gk]||(byG[gk]=[])).push(r);(byB[bk]||(byB[bk]=[])).push(r);all.push(r);}
  var fin=function(L){return L&&L.length?trMeasures(agg(L)):null;},cells=Object.create(null),gTot=Object.create(null),bTot=Object.create(null);
  /* opt.lite: only the group totals and the grand total (a comparison window); with no grouping a cell is its period's
     total and the group is the selection, so each is computed once — the same rows give the same agg */
  if(!opt.lite)B.forEach(function(b){bTot[b.key]=fin(byB[b.key]);}); /* null → "no data" for that bucket */
  if(!opt.lite)Object.keys(acc).forEach(function(k){cells[k]=g1?fin(acc[k]):bTot[k.slice(k.lastIndexOf("|")+1)];});
  var total=fin(all);Object.keys(byG).forEach(function(k){gTot[k]=g1?fin(byG[k]):total;});
  var groups=Object.keys(byG).map(function(k){return {key:k,vals:gl[k][0],label:gl[k][1],tot:gTot[k]};}).sort(function(a,b){return (b.tot.f-a.tot.f)||(b.tot.a-a.tot.a)||(a.key<b.key?-1:1);});
  return {grain:grain,from:opt.from,to:opt.to,g1:g1,g2:g2,buckets:B,groups:groups,cells:cells,bucketTot:bTot,groupTot:gTot,total:total,rows:all.length};}
/* a sales row's value for a dimension: the actual customer (cu), the major channel (ach) and the file's own Source (srcg) */
var TR_SALES_F={bp:"cu",ch:"ach",xs:"srcg"};
function trSalesKey(r,dim){if(!dim)return "Total";if(dim==="xs")return r.srcg||SRC_NOT;if(dim==="bp"||dim==="ch"){var v=r[TR_SALES_F[dim]];return v==null||v===""?"(blank)":String(v);}return trDimKey(r,dim);}
/* a Meridian row's value for a dimension: every eligible row is Trade/Imports */
function trMtKey(r,dim){return !dim?"Total":dim==="xs"?"Trade/Imports":trDimVal(r,dim);}
/* Actual sales cells (S.sales rows, their own dimensions): quantity in the sales unit, per bucket and group */
function trSalesCells(rows,opt,dim,unit){var grain=opt.grain||"day",B=trBuckets(opt.from,opt.to,grain),out=Object.create(null),tot=Object.create(null),inB=Object.create(null);B.forEach(function(b){inB[b.key]=1;});
  var key=function(r){return trSalesKey(r,dim);};
  var BK=Object.create(null);rows.forEach(function(r){if(!r.d||r.d<opt.from||r.d>opt.to)return;var bk=BK[r.d];if(bk===undefined)bk=BK[r.d]=trBucketKey(r.d,grain);if(!inB[bk])return;var k=key(r)+"|"+bk;(out[k]||(out[k]=[])).push(r);(tot[bk]||(tot[bk]=[])).push(r);});
  var cells=Object.create(null);Object.keys(out).forEach(function(k){cells[k]=sagg(out[k],unit).q;});var bt=Object.create(null);B.forEach(function(b){bt[b.key]=tot[b.key]?sagg(tot[b.key],unit).q:null;});
  return {buckets:B,cells:cells,bucketTot:bt};}
/* Meridian sales cells (eligible rows, net of credits, by invoice date) and the modeled 1:1 proxy, monthly only.
   A row with a month but no day (a month-only source) counts only at the month grain and only in a whole month inside the
   range; anywhere else it is left out and counted (monthOnlyOut), never spread over days. */
var TR_MT_DIMS={"":1,p:1,c:1,xs:1,bp:1,ch:1}; /* the fields a Meridian row carries (contract C); no SKU — v3.0.3 adds depot, size group, product group and channel region (96_meridian.js) */
function trMeridianCells(mtRowsOk,opt,dim){var grain=opt.grain||"day",B=trBuckets(opt.from,opt.to,grain),inB=Object.create(null),cells=Object.create(null),bt=Object.create(null),mo=0;B.forEach(function(b){inB[b.key]=b;bt[b.key]=null;});
  dim=dim||"";if(!TR_MT_DIMS[dim])return {buckets:B,cells:cells,bucketTot:bt,monthOnlyOut:0,modeled:null,unavailable:"Meridian sales rows carry no "+(TR_DIMS[dim]||dim)+", so they are not shown by it."};
  var add=function(r,bk){var k=trMtKey(r,dim)+"|"+bk;cells[k]=(cells[k]||0)+r.kg;bt[bk]=(bt[bk]||0)+r.kg;};
  mtRowsOk.forEach(function(r){if(!r.ok)return;if(!r.d){if(r.ym){if(grain==="month"&&inB[r.ym]&&!inB[r.ym].partial)add(r,r.ym);else mo++;}return;}
    if(r.d<opt.from||r.d>opt.to)return;var bk=trBucketKey(r.d,grain);if(inB[bk])add(r,bk);});
  return {buckets:B,cells:cells,bucketTot:bt,monthOnlyOut:mo,modeled:grain==="month"?"1:1 proxy: CDP = Daily FC = Dispatch = the month’s net KG (modeled)":null};}
/* Budget cells (S.budget, monthly by major channel): each bucket gets the month's budget prorated by its days inside the
   range, through the dashboard's own budSum / monthFactor; by major channel, or by a field the budget rows carry */
function trBudgetCells(rows,opt,dim,unit){var grain=opt.grain||"day",B=trBuckets(opt.from,opt.to,grain),cells=Object.create(null),bt=Object.create(null);dim=dim||"";
  var fld=dim==="ch"?"ach":dim;if(dim&&dim!=="ch"&&!dimUsed(rows,dim))return {buckets:B,cells:cells,bucketTot:bt,unavailable:"The budget file carries no "+(TR_DIMS[dim]||dim)+", so budget is not shown by it."};
  var G=Object.create(null);rows.forEach(function(r){var k=dim?(r[fld]==null||r[fld]===""?"(blank)":String(r[fld])):"Total";(G[k]||(G[k]=[])).push(r);});
  B.forEach(function(b){var t=budSum(rows,b.from,b.to,unit);bt[b.key]=rows.length?t.q:null;Object.keys(G).forEach(function(k){var q=budSum(G[k],b.from,b.to,unit).q;if(q)cells[k+"|"+b.key]=q;});});
  return {buckets:B,cells:cells,bucketTot:bt,prorated:grain!=="month"||B.some(function(b){return b.partial;})};}
/* test hook for the fixtures (tests/trend-fixtures.cjs); only when a test harness sets window.__TEST__ before load */
if(window.__TEST__)window.__TR={weekStart:trWeekStart,bucketKey:trBucketKey,buckets:trBuckets,cells:trCells,salesCells:trSalesCells,meridianCells:trMeridianCells,budgetCells:trBudgetCells,dimVal:trDimVal,dimKey:trDimKey,groupKey:trGroupKey,salesKey:trSalesKey,mtKey:trMtKey,avail:trAvail,
  agg:function(L){return trMeasures(agg(L));},rows:function(){return S.rows;},sales:function(){return S.sales;},mtRows:function(){return mtRows();},setRows:function(L){S.rows=L;},
  grain:function(g){if(g)S.settings.grain=g;return S.settings.grain||"p_s";},scopedRows:function(sc){return unpackRows(scopedPayload(sc).rows);}};
