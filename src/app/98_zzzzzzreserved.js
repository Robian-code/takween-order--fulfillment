/* ================= v4.5.1 · a reserved name from a file never becomes a key =================
   Found while testing v4.5.0, present since the first version: a cell that is exactly a name every JavaScript object
   carries (__proto__, constructor, toString, valueOf, hasOwnProperty …) went into the lines as it was. A page that adds
   up by item, customer, category or size then reached the built-in object of that name and wrote its totals onto it
   (Plan vs Sales, Fulfillment 360°, Committee, 360 Consumer Pack, the Overview; with an item master loaded, the index
   too), and a few pages stopped with an error. No code ran and nothing left the browser, but figures could go wrong until
   the file was opened again. The security gate had only tried those names with a code after them.
   One guard instead of 400 maps: such a value is kept as "#name" (as the Compiled Data builder already did for a SKU) —
   shown, filtered and added up like any other value, never the name of a built-in.
   - the workbook reader reads such a cell as "#name" from the start (gs, 01_base.js), and its lookups by lower-cased text
     (kind, channel, depot) have no prototype, so "Constructor" is not a channel;
   - where every data change passes (rebuildIndex): the text fields a file fills on each line, before the masters and the
     cleaning rules see the lines and again after they wrote onto them; the masters' codes, descriptions and values; the
     targets of the cleaning rules and the depot map (a saved file brings those);
   - a sales file's new lines the first time the sales are read (a sales file is added without a rebuild).
   The fields are named (ten of a line's forty-odd), so the guard costs a few milliseconds on a month; the security gate
   reads EVERY text field of every line after loading files full of these names, so a field added later cannot be missed.
   Only the names of Object.prototype are touched: no business value is called "__proto__" or "hasOwnProperty". */
var RSV=(function(){var o=Object.create(null);Object.getOwnPropertyNames(Object.prototype).forEach(function(k){o[k]=1;});return o;})();
var RSV_ROW=["p","c","ch","rg","dp","s","g","bp","sku","desc"] /* rsvMain names these one by one */,RSV_SALE=["p","c","s","g","sku","desc","dp","ach","cu","cun","rg","sp","inv"],RSV_BUD=["p","c","s","dp","ach","rg"];
/* a quick no for nearly every value: the names are 7 to 20 letters long and begin with one of a few letters (worked out
   from the names themselves, whatever the browser's list is) */
var RSV_MIN=99,RSV_MAX=0,RSV_C0=new Uint8Array(128);Object.keys(RSV).forEach(function(k){RSV_MIN=Math.min(RSV_MIN,k.length);RSV_MAX=Math.max(RSV_MAX,k.length);var c=k.charCodeAt(0);if(c<128)RSV_C0[c]=1;else RSV_C0[0]=2;});
function rsvIs(v){if(typeof v!=="string")return false;var n=v.length;if(n<RSV_MIN||n>RSV_MAX)return false;var c=v.charCodeAt(0);return (RSV_C0[0]===2||(c<128&&RSV_C0[c]===1))&&RSV[v]===1;}
/* the named text fields of a list of lines; returns how many values were changed */
function rsvRows(L,F){var n=0;if(!L||!L.length)return 0;for(var i=0,m=L.length,k=F.length;i<m;i++){var r=L[i];if(!r)continue;for(var j=0;j<k;j++){var v=r[F[j]];if(rsvIs(v)){r[F[j]]="#"+v;n++;}}}return n;}
/* the workbook's lines, field by field (the long list; named access is several times faster than a loop over the names) */
function rsvMain(L){var n=0;if(!L||!L.length)return 0;for(var i=0,m=L.length;i<m;i++){var r=L[i];if(!r)continue;
    if(rsvIs(r.p)){r.p="#"+r.p;n++;}if(rsvIs(r.c)){r.c="#"+r.c;n++;}if(rsvIs(r.ch)){r.ch="#"+r.ch;n++;}if(rsvIs(r.rg)){r.rg="#"+r.rg;n++;}if(rsvIs(r.dp)){r.dp="#"+r.dp;n++;}
    if(rsvIs(r.s)){r.s="#"+r.s;n++;}if(rsvIs(r.g)){r.g="#"+r.g;n++;}if(rsvIs(r.bp)){r.bp="#"+r.bp;n++;}if(rsvIs(r.sku)){r.sku="#"+r.sku;n++;}if(rsvIs(r.desc)){r.desc="#"+r.desc;n++;}}
  return n;}
function rsvList(a){var n=0;for(var i=0;i<a.length;i++){if(rsvIs(a[i])){a[i]="#"+a[i];n++;}}return n;}
/* the text values of a plain record (one level, or records of records): a rule's target, a chosen description */
function rsvRec(o,deep){var n=0;if(!o||typeof o!=="object")return 0;Object.keys(o).forEach(function(k){var v=o[k];if(rsvIs(v)){o[k]="#"+v;n++;}else if(deep&&v&&typeof v==="object")n+=rsvRec(v,false);});return n;}
/* a master: the codes, the descriptions or names, and every attribute value of every item */
function rsvMaster(M){var n=0;if(!M||!Array.isArray(M.items))return 0;M.items.forEach(function(it){if(!Array.isArray(it))return;for(var j=0;j<it.length;j++){if(Array.isArray(it[j]))n+=rsvList(it[j]);else if(rsvIs(it[j])){it[j]="#"+it[j];n++;}}});return n;}
/* what a saved file or a person's typing brings beside the lines: the cleaning rules' targets and chosen texts, the depot map */
function rsvRules(){var n=0,m=S.mclean;if(m){(m.codes||[]).forEach(function(x){if(x&&rsvIs(x.to)){x.to="#"+x.to;n++;}});(m.cmap||[]).forEach(function(x){if(x&&rsvIs(x.to)){x.to="#"+x.to;n++;}});n+=rsvRec(m.cust,true)+rsvRec(m.dsel,false)+rsvRec(m.nsel,false);}
  return n+rsvRec(S.depotMap,false);}
var RSV_SEEN={sales:null,n:-1},RSV_N=0;
function rsvSales(){if(S.sales===RSV_SEEN.sales&&(S.sales||[]).length===RSV_SEEN.n)return;RSV_N+=rsvRows(S.sales,RSV_SALE);RSV_SEEN.sales=S.sales;RSV_SEEN.n=(S.sales||[]).length;}
function rsvLines(){RSV_N+=rsvMain(S.rows)+rsvRows(S.budget,RSV_BUD);RSV_SEEN.sales=null;rsvSales();}
function rsvData(){RSV_N+=rsvMaster(S.im)+rsvMaster(S.cm)+rsvRules();rsvLines();}
var _rebuildIndexRSV=rebuildIndex;rebuildIndex=function(){rsvData();var x=_rebuildIndexRSV.apply(this,arguments);var n=RSV_N;rsvLines();if(RSV_N!==n){S.rows.forEach(function(r){if(r.sku&&r.desc&&!S.skuDesc[r.sku])S.skuDesc[r.sku]=r.desc;});_cache={};}return x;};
var _imPrepareRSV=imPrepare;imPrepare=function(){RSV_N+=rsvMaster(S.im);return _imPrepareRSV.apply(this,arguments);};
var _cmPrepareRSV=cmPrepare;cmPrepare=function(){RSV_N+=rsvMaster(S.cm);return _cmPrepareRSV.apply(this,arguments);};
var _salesViewRSV=salesView;salesView=function(){rsvSales();return _salesViewRSV.apply(this,arguments);};
var _afterDataChangeRSV=afterDataChange;afterDataChange=function(){rsvSales();return _afterDataChangeRSV.apply(this,arguments);};
if(window.__TEST__)window.__RSV={names:function(){return Object.keys(RSV);},changed:function(){return RSV_N;},is:rsvIs,time:function(){var t=performance.now();rsvData();rsvLines();return performance.now()-t;}};
