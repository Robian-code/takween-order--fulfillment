/* ================= v3.0.0 · speed on large data (no number changes) =================
   Measured on 1.28 million rows (three CSV files over 100 MB): pages recomputed the same totals and groupings many times,
   parsed a date for every row to find its week, and the Trend page copied every row. This module removes the repeated
   work; every formula, summation order and result stays exactly as in 01_base.js (tests/trend-fixtures.cjs compares each
   fast path with the original, bit for bit).
   - isoWeek: remembered per date string.
   - aggAdd: at the default deviation level (product × size) the bucket is found through two small lookups instead of
     building a "product|size" string for every row. Buckets are still created in order of first appearance.
   - agg, groupBy, rowsOfP, weekGroups, dimVals, allDates: remembered per rows array (WeakMap), for arrays of FAST_MIN rows
     or more. A remembered result is used only while the array has the same length and the data and settings have not
     changed since (FAST_EP rises with every rebuildIndex and compileFormulas). Callers get fresh result objects each time,
     as before; the row arrays inside are shared, so in a test run (window.__TEST__) they are frozen, and a caller that
     sorted or changed one in place would fail loudly there. */
var FAST_MIN=2000,FAST_EP=1,FAST_ON=true;
var _rebuildIndexFast=rebuildIndex;rebuildIndex=function(){FAST_EP++;return _rebuildIndexFast.apply(this,arguments);};
var _compileFormulasFast=compileFormulas;compileFormulas=function(){FAST_EP++;return _compileFormulasFast.apply(this,arguments);};
/* the Formulas page previews a typed formula by swapping the compiled formulas for a moment (FORM_FN=tmp), without
   compileFormulas: a remembered result also belongs to the formula set it was computed with */
var FAST_FN=null,FAST_FNV=0;function fastFnVer(){if(FORM_FN!==FAST_FN){FAST_FN=FORM_FN;FAST_FNV++;}return FAST_FNV;}
function fastKeep(a){if(window.__TEST__)Object.freeze(a);return a;}
function fastCloneM(m){var c=Object.assign({},m);if(m&&m.V)c.V=Object.assign({},m.V);return c;}
/* ---------- one string object per value ----------
   A CSV gives every cell its own text object, and so does the copy kept in the browser when it is read back: a million rows
   held some fifteen million separate texts (2 GB), and every lookup by product, size or customer had to compare characters.
   After a file is parsed, and after stored rows are read back, each text field of a row is replaced by one shared copy of
   the same text (the engine's own, as used for property names). The values are unchanged. */
var FAST_STR=new Map(),FAST_SF=["d","k","p","c","ch","rg","dp","s","g","bp","sku","desc","ds","od","odp"];
function fastStr(s){var v=FAST_STR.get(s);if(v===undefined){if(FAST_STR.size>300000)FAST_STR.clear();var o={};o[s]=0;v=Object.keys(o)[0];if(v!==s)v=s;FAST_STR.set(v,v);}return v;}
function fastIntern(rows){if(!FAST_ON||!rows)return rows;for(var i=0;i<rows.length;i++){var r=rows[i];for(var j=0;j<FAST_SF.length;j++){var f=FAST_SF[j],x=r[f];if(typeof x==="string")r[f]=fastStr(x);}}return rows;}
var _parseFileFast=parseFile;parseFile=function(name,u8){var r=_parseFileFast(name,u8);if(r&&Array.isArray(r.rows))fastIntern(r.rows);return r;};
var _unpackRowsFast=unpackRows;unpackRows=function(a){return fastIntern(_unpackRowsFast(a));};
/* ---------- isoWeek ---------- */
var _isoWeekFast=isoWeek,ISO_WK=new Map();
isoWeek=function(iso){var v=ISO_WK.get(iso);if(v===undefined){v=_isoWeekFast(iso);if(ISO_WK.size>50000)ISO_WK.clear();ISO_WK.set(iso,v);}return v;};
/* ---------- aggAdd ---------- */
var _aggAddFast=aggAdd;
aggAdd=function(st,rows){if(!FAST_ON||(S.settings.grain||"p_s")!=="p_s")return _aggAddFast(st,rows);
  var o=st.o,by=st.by,L2=st.l2||(st.l2=Object.create(null)),lp,b,r,k;o.n+=rows.length;
  for(var i=0;i<rows.length;i++){r=rows[i];o.m+=r.m;o.cdp+=r.cdp;o.f+=r.f;o.a+=r.a;if(r.k==="a"&&r.w!=null)o.w+=r.w;
    lp=L2[r.p];if(lp===undefined)lp=L2[r.p]=Object.create(null);b=lp[r.s];
    if(b===undefined){k=r.p+"|"+r.s;b=by[k]||(by[k]={cdp:0,f:0,a:0});lp[r.s]=b;}
    b.cdp+=r.cdp;b.f+=r.f;b.a+=r.a;}
  return st;};
/* ---------- agg ---------- */
var _aggFast=agg,AGG_MEMO=new WeakMap();
agg=function(rows){if(!FAST_ON||!rows||rows.length<FAST_MIN)return _aggFast(rows);
  var g=S.settings.grain||"p_s",fv=fastFnVer(),e=AGG_MEMO.get(rows);
  if(!e||e.len!==rows.length||e.ep!==FAST_EP||e.g!==g||e.fv!==fv){e={len:rows.length,ep:FAST_EP,g:g,fv:fv,m:_aggFast(rows)};AGG_MEMO.set(rows,e);}
  return fastCloneM(e.m);};
/* ---------- groupBy ---------- */
/* v4.4.0: the groups of a rows array without building a key text for every row. Each row walks one small lookup per field
   (the values are shared texts, so a lookup compares nothing); the key text is built once per group. The result is the
   one the key texts give: should two different walks ever give the same key text (a value holding the separator, a number
   beside the same digits as text), the pass is done again the old way. */
function fastGroups(rows,dims){var nd=dims.length,root=new Map(),keys=[],lists=[],seen=Object.create(null),i,j,r,node,v,nx,a,k;
  for(i=0;i<rows.length;i++){r=rows[i];node=root;
    for(j=0;j<nd-1;j++){v=r[dims[j]]||"";nx=node.get(v);if(nx===undefined){nx=new Map();node.set(v,nx);}node=nx;}
    v=nd?(r[dims[nd-1]]||""):"";a=node.get(v);
    if(a===undefined){a=[];node.set(v,a);k="";for(j=0;j<nd;j++)k+=(j?"\u0001":"")+(r[dims[j]]||"");if(seen[k])return fastGroupsRef(rows,dims);seen[k]=1;keys.push(k);lists.push(a);}
    a.push(r);}
  return {keys:keys,lists:lists};}
function fastGroupsRef(rows,dims){var map=Object.create(null),keys=[];
  for(var i=0;i<rows.length;i++){var r=rows[i],k="";for(var j=0;j<dims.length;j++)k+=(j?"\u0001":"")+(r[dims[j]]||"");if(!map[k]){map[k]=[];keys.push(k);}map[k].push(r);}
  return {keys:keys,lists:keys.map(function(k){return map[k];})};}
var _groupByFast=groupBy,GB_MEMO=new WeakMap();
function fastSig(){return (S.settings.grain||"p_s")+"|"+FAST_EP+"|"+fastFnVer()+"|"+(typeof useMfc==="function"&&!useMfc()?0:1);}
groupBy=function(rows,dims){if(!FAST_ON||!rows||rows.length<FAST_MIN)return _groupByFast(rows,dims);
  var e=GB_MEMO.get(rows);if(!e||e.len!==rows.length||e.ep!==FAST_EP){e={len:rows.length,ep:FAST_EP,by:Object.create(null)};GB_MEMO.set(rows,e);}
  var dk=dims.join("\u0002"),L=e.by[dk],sig=fastSig();
  if(!L){var G=fastGroups(rows,dims); /* the same pass as groupBy: keys in order of first appearance, rows in their order */
    L=e.by[dk]={keys:G.keys,parts:G.keys.map(function(k){return k.split("\u0001");}),rows:G.lists.map(function(a){return fastKeep(a);}),sig:"",ms:null};}
  if(L.sig!==sig){L.ms=L.rows.map(function(R){return agg(R);});L.sig=sig;}
  return L.keys.map(function(k,x){var g={};dims.forEach(function(d,i){g[d]=L.parts[x][i];});g.rows=L.rows[x];g.m=fastCloneM(L.ms[x]);return g;});};
/* ---------- the rows of one product, the weeks of the Trend page, the values of a dimension ---------- */
var ROWSP_MEMO=new WeakMap();
function rowsOfP(rows,p){if(!FAST_ON||!rows||rows.length<FAST_MIN)return rows.filter(function(r){return r.p===p;});
  var e=ROWSP_MEMO.get(rows);if(!e||e.len!==rows.length||e.ep!==FAST_EP){var m=new Map();for(var i=0;i<rows.length;i++){var r=rows[i],a=m.get(r.p);if(!a)m.set(r.p,a=[]);a.push(r);}
    m.forEach(function(a){fastKeep(a);});e={len:rows.length,ep:FAST_EP,m:m};ROWSP_MEMO.set(rows,e);}
  return e.m.get(p)||[];}
function weekGroups(rows){var m=new Map(),keys=[];for(var i=0;i<rows.length;i++){var r=rows[i],k=isoWeek(r.d)||"",a=m.get(k);if(!a){m.set(k,a=[]);keys.push(k);}a.push(r);}
  return keys.map(function(k){var R=m.get(k);return {wk:k,rows:R,m:agg(R)};});}
var DIMV={rows:null,len:-1,ep:-1,by:null,dates:null};
function dimFresh(){if(DIMV.rows!==S.rows||DIMV.len!==S.rows.length||DIMV.ep!==FAST_EP)DIMV={rows:S.rows,len:S.rows.length,ep:FAST_EP,by:Object.create(null),dates:null};return DIMV;}
function dimVals(dim){var D=dimFresh();return (D.by[dim]||(D.by[dim]=uniq(S.rows.map(function(r){return r[dim];})))).slice();} /* every value of the dimension in the loaded rows, in order of first appearance */
var _allDatesFast=allDates;allDates=function(){var D=dimFresh();return (D.dates||(D.dates=_allDatesFast())).slice();};
/* signing out drops what this module remembers (independent review, finding 12): the values of each dimension and the shared texts */
var _lockFast=lock;lock=function(){var r=_lockFast.apply(this,arguments);DIMV={rows:null,len:-1,ep:-1,by:null,dates:null};FAST_STR.clear();ISO_WK.clear();FAST_EP++;return r;};
if(window.__TEST__)window.__FAST={groups:function(rows,dims){return fastGroups(rows,dims);},groupsRef:function(rows,dims){return fastGroupsRef(rows,dims);},on:function(v){if(v!==undefined)FAST_ON=!!v;return FAST_ON;},ep:function(){return FAST_EP;},aggRef:function(rows){return aggFinish(_aggAddFast(aggStart(),rows));},groupByRef:function(rows,dims){var keep=FAST_ON;FAST_ON=false;try{return _groupByFast(rows,dims);}finally{FAST_ON=keep;}},
  agg:function(rows){return agg(rows);},groupBy:function(rows,dims){return groupBy(rows,dims);},rowsOfP:function(rows,p){return rowsOfP(rows,p);},weekGroups:function(rows){return weekGroups(rows);},
  weekRef:function(rows){var keep=FAST_ON;FAST_ON=false;try{return _groupByFast(rows.map(function(r){return Object.assign({wk:_isoWeekFast(r.d)},r);}),["wk"]);}finally{FAST_ON=keep;}},isoWeek:function(d){return [isoWeek(d),_isoWeekFast(d)];},dimVals:function(d){return dimVals(d);},grain:function(g){if(g)S.settings.grain=g;return S.settings.grain||"p_s";},str:function(x){return fastStr(x);},intern:function(rows){return fastIntern(rows);}};
