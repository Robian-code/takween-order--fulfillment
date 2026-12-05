/* ================= v3.0.0 · the Report checks' coverage on large data (same results, less work) =================
   rdCoverage (98_w1rd.js) reads every selected row for the Report checks, the Decision Room and Executive 3D. On a
   million rows it took most of a second on each of those pages: it tested the date with a pattern twice for every row
   and built a JSON text for every row to find duplicate lines. Here the date test is remembered per date, the duplicate
   key is built by joining the same thirteen fields (each tagged with its type, so no two different rows share a key
   that JSON would have kept apart), and the result is remembered for the rows array it was computed on (until the data
   or the settings change, as in 03_fast.js). The original stays as the reference: tests/trend-fixtures.cjs compares the
   two on the synthetic set and on rows made to trip every check. */
var _rdISOValidFast=rdISOValid,RD_ISO=new Map();
rdISOValid=function(s){if(typeof s!=="string")return _rdISOValidFast(s);var v=RD_ISO.get(s);if(v===undefined){v=_rdISOValidFast(s);if(RD_ISO.size>50000)RD_ISO.clear();RD_ISO.set(s,v);}return v;};
function rdKeyPart(v){var t=typeof v;if(t==="string")return v.indexOf("\u0001")<0?"s"+v:"q"+JSON.stringify(v);if(t==="number")return isFinite(v)?"n"+v:"z";if(v==null)return "z";if(t==="boolean")return "b"+v;var j=JSON.stringify(v);return j===undefined?"z":"j"+j;}
var _rdCoverageRef=rdCoverage,RD_MEMO=new WeakMap();
function rdCoverageFast(rows){var kinds={m:Object.create(null),cdp:Object.create(null),f:Object.create(null),a:Object.create(null)},invalid=0,missingDepot=[],missingSource=[],negative=0,duplicates=0,seen=Object.create(null),S1="\u0001";
  for(var i=0;i<rows.length;i++){var r=rows[i],ok=rdISOValid(r.d);
    if(!ok||typeof r.m!=="number"||!isFinite(r.m)||typeof r.cdp!=="number"||!isFinite(r.cdp)||typeof r.f!=="number"||!isFinite(r.f)||typeof r.a!=="number"||!isFinite(r.a))invalid++;
    if(kinds[r.k]&&ok)kinds[r.k][r.d]=1;
    if(r.k==="a"&&(!r.dp||r.dp==="(blank)"))missingDepot.push(r);
    if(r.p==="Orvex"&&r.xs!=="TAKWEEN"&&r.xs!=="Trade/Imports")missingSource.push(r);
    if((r.k==="a"&&r.a<0)||(r.k==="f"&&r.f<0))negative++;
    var key=rdKeyPart(r.d)+S1+rdKeyPart(r.k)+S1+rdKeyPart(r.p)+S1+rdKeyPart(r.c)+S1+rdKeyPart(r.ch)+S1+rdKeyPart(r.dp)+S1+rdKeyPart(r.s)+S1+rdKeyPart(r.bp)+S1+rdKeyPart(r.sku)+S1+rdKeyPart(r.v)+S1+rdKeyPart(r.w)+S1+rdKeyPart(r.t)+S1+rdKeyPart(r.desc);
    if(seen[key])duplicates++;seen[key]=1;}
  var dates={};Object.keys(kinds).forEach(function(k){dates[k]=Object.keys(kinds[k]).sort();});
  var lastF=dates.f[dates.f.length-1]||null,lastA=dates.a[dates.a.length-1]||null;
  return {dates:dates,invalid:invalid,missingDepot:missingDepot,missingSource:missingSource,negative:negative,duplicates:duplicates,lastF:lastF,lastA:lastA,
    comparableTo:lastF&&lastA?(lastF<lastA?lastF:lastA):null,
    forecastOnly:dates.f.filter(function(d){return !kinds.a[d];}),dispatchOnly:dates.a.filter(function(d){return !kinds.f[d];})};}
rdCoverage=function(rows){if(!FAST_ON||!rows)return _rdCoverageRef(rows);if(rows.length<FAST_MIN)return rdCoverageFast(rows);
  var e=RD_MEMO.get(rows);if(!e||e.len!==rows.length||e.ep!==FAST_EP){var C=rdCoverageFast(rows);if(window.__TEST__){["missingDepot","missingSource","forecastOnly","dispatchOnly"].forEach(function(k){Object.freeze(C[k]);});Object.keys(C.dates).forEach(function(k){Object.freeze(C.dates[k]);});}
    e={len:rows.length,ep:FAST_EP,C:C};RD_MEMO.set(rows,e);}
  return e.C;};
if(window.__TEST__)Object.assign(window.__FAST,{rdCov:function(rows){return rdCoverage(rows);},rdCovRef:function(rows){return _rdCoverageRef(rows);},rdISO:function(s){return [rdISOValid(s),_rdISOValidFast(s)];}});
