
/* ================= Item master — VLOOKUP / XLOOKUP of SKU attributes =================
   An item master (ITEM CODE, Item Descriptions, Quality, Product Type, Packing Type, …) is
   looked up for every row by item code, falling back to the description when the code can't
   match (e.g. "1.30E+12" saved by Excel in a CSV). Each attribute becomes a dimension like
   Category: a slicer, the Item attributes page, Overall Summary grouping and Excel sheets.
   Measures are unchanged — attributes only add new ways to slice the same rows.        */
var EXTRA_PAGES={};
var IM_NONE="(not in item master)";
TPL.attrs="content-takwa";TPL.analyze="titleonly";

function imNorm(h){return String(h==null?"":h).toLowerCase().replace(/\s+/g,"");}
function imColKind(h){var n=imNorm(h);
  if(!n)return "skip";
  if(/^(s#|s\.?no\.?|sr\.?no\.?|serial(no)?|#)$/.test(n))return "skip";
  if(/^itemcode\d*$|^item_?code\d*$|^itemno\.?$|^sku$|^material(code|no)?$/.test(n))return "code";
  if(/^itemdescriptions?\d*$|^itemdescription(s)?w\/?o|^description$/.test(n))return "desc";
  return "attr";}
function isItemMaster(g){var H=(g&&g.headers)||[],kinds=H.map(imColKind);
  var hasCode=kinds.indexOf("code")>=0,attrs=kinds.filter(function(k){return k==="attr";}).length,txt=imNorm(H.join("|"));
  return hasCode&&attrs>=2&&!/invoice/.test(txt)&&!mstSalesLike(H,g&&g.rows,kinds.indexOf("code"));} /* v4.6.1: a "Date" column alone no longer bars a master (see mstSalesLike, 42_custmaster.js) */
function imCode(v){if(v==null)return "";if(typeof v==="number"){if(!isFinite(v))return "";return Number.isInteger(v)?v.toFixed(0):String(v);}
  var s=String(v).trim().replace(/^'+/,"");if(!s)return "";if(/^\d+(\.0+)?$/.test(s))return s.replace(/\.0+$/,"");
  if(/^\d+(\.\d+)?e\+?\d+$/i.test(s))return "~"+s.toUpperCase();return s.toUpperCase();}
function imLossy(c){return c.charAt(0)==="~";}
function imDesc(v){return String(v==null?"":v).toLowerCase().replace(/\s+/g,"");}
function imVal(v,h){if(v==null)return "";if(typeof v==="number"){if(/%|yield/i.test(h)&&v>0&&v<=1.5)return (Math.round(v*1000)/10)+"%";return String(Math.round(v*1e6)/1e6);}return String(v).trim();}
function imKeyFor(label,used){var k="x_"+String(label).toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,24);if(k==="x_")k="x_attr";var b=k,i=2;while(used[k])k=b+"_"+(i++);used[k]=1;return k;}

/* build the stored model from a parsed generic table */
function imBuild(g,prevAttrs){
  var H=g.headers,kinds=H.map(imColKind),codeCols=[],descCols=[],attrCols=[];
  kinds.forEach(function(k,i){if(k==="code")codeCols.push(i);else if(k==="desc")descCols.push(i);else if(k==="attr")attrCols.push(i);});
  var items=[],lossy=0;
  g.rows.forEach(function(r){
    var codes=codeCols.map(function(i){return imCode(r[i]);}).filter(Boolean),descs=[],dtext=[];
    descCols.forEach(function(i){var k=imDesc(r[i]);if(k){descs.push(k);dtext.push(String(r[i]).replace(/\s+/g," ").trim());}});
    if(!codes.length&&!descs.length)return;
    if(codes.length&&codes.every(imLossy))lossy++;
    /* v4.1.0: it[3] keeps each description as written (it[1] holds the lookup keys: lower case, no spaces) */
    items.push([codes,descs,attrCols.map(function(i){return imVal(r[i],H[i]);}),dtext]);});
  var used={},prev={};(prevAttrs||[]).forEach(function(a){prev[a.label.toLowerCase()]=a;});
  var attrs=attrCols.map(function(ci,ai){var label=String(H[ci]).trim(),dist=uniq(items.map(function(it){return it[2][ai];}).filter(Boolean)).length,p=prev[label.toLowerCase()];
    return {i:ai,label:label,key:imKeyFor(label,used),distinct:dist,use:p?p.use:(dist>=1&&dist<=60),slicer:p?p.slicer:false};});
  if(!prevAttrs){var pick=attrs.filter(function(a){return a.use&&a.distinct>=2&&a.distinct<=25;});
    var pref=["quality","product type","cp/ types","cp/types","packing type","prd mjr"];
    pick.sort(function(a,b){var x=pref.indexOf(a.label.toLowerCase()),y=pref.indexOf(b.label.toLowerCase());return (x<0?99:x)-(y<0?99:y);});
    pick.slice(0,4).forEach(function(a){a.slicer=true;});}
  return {name:g.name,sheet:g.sheet,loadedAt:new Date().toISOString(),by:S.user||"",headers:H,codeCols:codeCols.map(function(i){return H[i];}),descCols:descCols.map(function(i){return H[i];}),attrs:attrs,items:items,lossy:lossy};
}
function imMerge(cur,nw){ // update matching items, add new ones; attribute columns are matched by name
  var map={},attrs=cur.attrs.slice(),used={};attrs.forEach(function(a){used[a.key]=1;map[a.label.toLowerCase()]=a.i;});
  var idxNew=nw.attrs.map(function(a){var k=a.label.toLowerCase();if(map[k]===undefined){var na={i:attrs.length,label:a.label,key:imKeyFor(a.label,used),distinct:a.distinct,use:a.use,slicer:false};attrs.push(na);map[k]=na.i;}return map[k];});
  var items=cur.items.map(function(it){return [it[0],it[1].slice(),it[2].slice(),(it[3]||[]).slice()];}),byCode={},byDesc={};
  items.forEach(function(it,n){it[0].forEach(function(c){if(!imLossy(c))byCode[c]=n;});it[1].forEach(function(d){byDesc[d]=n;});});
  nw.items.forEach(function(it){var n=it[0].map(function(c){return imLossy(c)?undefined:byCode[c];}).concat(it[1].map(function(d){return byDesc[d];})).filter(function(x){return x!==undefined;})[0];
    var vals=[];attrs.forEach(function(a,j){vals[j]="";});it[2].forEach(function(v,j){vals[idxNew[j]]=v;});
    if(n===undefined)items.push([it[0],it[1],vals,(it[3]||[]).slice()]);else{var t=items[n];vals.forEach(function(v,j){if(v)t[2][j]=v;});it[0].forEach(function(c){if(t[0].indexOf(c)<0)t[0].push(c);});it[1].forEach(function(d,j){var at=t[1].indexOf(d);if(at<0){t[1].push(d);at=t[1].length-1;}if(it[3]&&it[3][j])t[3][at]=it[3][j];});}});
  return Object.assign({},cur,{attrs:attrs,items:items,loadedAt:new Date().toISOString(),name:cur.name+" + "+nw.name,lossy:(cur.lossy||0)+(nw.lossy||0)});
}
/* a description as written in the item master; an item master saved before v4.1.0 has only the lookup key */
function imDT(it,j){return (it[3]&&it[3][j])||it[1][j]||"";}
var IM_IDX=null;
function imIndex(){IM_IDX=null;if(!S.im)return;var c=Object.create(null),d=Object.create(null);
  S.im.items.forEach(function(it,n){it[0].forEach(function(x){if(!imLossy(x)&&c[x]===undefined)c[x]=n;});it[1].forEach(function(x){if(d[x]===undefined)d[x]=n;});});IM_IDX={code:c,desc:d};}
function imUsed(){return S.im?S.im.attrs.filter(function(a){return a.use;}):[];}
function imAttr(key){return imUsed().filter(function(a){return a.key===key;})[0]||null;}
function imLookup(r){if(!IM_IDX)return null;var n=IM_IDX.code[imCode(r.sku)],via="code";
  if(n===undefined){var ds=r.desc||(r.sku&&S.skuDesc[r.sku])||"";n=ds?IM_IDX.desc[imDesc(ds)]:undefined;via="desc";}
  return n===undefined?null:{it:S.im.items[n],via:via};}
/* register attributes as dimensions (slicers, filters, chips, sales filters) */
function imRegister(){
  Object.keys(DIMS).forEach(function(k){if(k.indexOf("x_")===0)delete DIMS[k];});
  for(var i=DIM_ORDER.length-1;i>=0;i--)if(DIM_ORDER[i].indexOf("x_")===0)DIM_ORDER.splice(i,1);
  for(var j=SALES_GLOBAL.length-1;j>=0;j--)if(SALES_GLOBAL[j].indexOf("x_")===0)SALES_GLOBAL.splice(j,1);
  imUsed().forEach(function(a){DIMS[a.key]=a.label;DIM_ORDER.push(a.key);SALES_GLOBAL.push(a.key);});
  Object.keys(S.f).forEach(function(k){if(k.indexOf("x_")===0&&!DIMS[k])delete S.f[k];});
  imUsed().forEach(function(a){if(!S.f[a.key])S.f[a.key]=[];});
  var bar=document.getElementById("slicebar"),chips=document.getElementById("chips");
  if(bar){Array.prototype.forEach.call(bar.querySelectorAll(".sl.imsl"),function(n){n.remove();});
    imUsed().filter(function(a){return a.slicer;}).forEach(function(a){var d=document.createElement("div");d.className="sl imsl";d.title="From the item master";
      d.innerHTML='<label>'+esc(a.label)+'</label><div class="dd" data-dim="'+esc(a.key)+'"></div>';bar.insertBefore(d,chips);});}
  var tab=document.getElementById("tabAttrs");if(tab)tab.classList.remove("hidden");
}
function imTagOne(r,A,SA){var hit=imLookup(r);
  A.forEach(function(a){r[a.key]=hit?(hit.it[2][a.i]||"(blank)"):IM_NONE;});if(SA)r.xs=hit?(srcNorm(hit.it[2][SA.i])||SRC_NOT):IM_NONE; // the item's own Source, in the same lookup (41_source.js)
  return hit;}
function imAnnotate(){
  var A=imUsed(),SA=srcAttr(),stats={rows:0,code:0,desc:0,none:0,kgCode:0,kgDesc:0,kgNone:0,miss:{}};
  function tag(r,count){var hit=imTagOne(r,A,SA);
    if(!count)return;var kg=(r.f||0)+(r.a||0);stats.rows++;
    if(!hit){stats.none++;stats.kgNone+=kg;if(r.sku&&r.sku!=="(none)"){var m=stats.miss[r.sku]||(stats.miss[r.sku]={rows:0,kg:0,desc:r.desc||S.skuDesc[r.sku]||""});m.rows++;m.kg+=kg;}}
    else if(hit.via==="code"){stats.code++;stats.kgCode+=kg;}else{stats.desc++;stats.kgDesc+=kg;}}
  if(!S.im){S.rows.forEach(function(r){Object.keys(r).forEach(function(k){if(k.indexOf("x_")===0)delete r[k];});delete r.xs;});IM_STATS=null;return;}
  S.rows.forEach(function(r){tag(r,true);});S.sales.forEach(function(r){tag(r,false);});
  IM_STATS=stats;_cache={};
}
var IM_STATS=null;
function imPrepare(){imIndex();imRegister();}
/* v3.0.16 (independent audit): a sales file loaded after the item master was never given the master's columns (only a
   rebuild of the index tags sales, and loading sales does not rebuild), so every item master slicer left the sales side
   whole while the page said it applied to both — until the file was reopened. New sales lines are tagged the first time
   the sales are read (after the masters' values go on, 86_masterwins.js), so a load and a reopen give the same figures. */
function imTagSales(){if(!S.im||!S.sales||!S.sales.length)return;var A=imUsed(),SA=srcAttr();if(!A.length&&!SA)return;
  var k=A.length?A[0].key:"xs";if(k in S.sales[S.sales.length-1]&&k in S.sales[0])return;S.sales.forEach(function(r){if(!(k in r))imTagOne(r,A,SA);});_cache={};}
var _salesViewIM=salesView;salesView=function(){imTagSales();return _salesViewIM.apply(this,arguments);};

/* hooks into the base app (function declarations are reassigned, so every caller uses these) */
var _rebuildIndex0=rebuildIndex;rebuildIndex=function(){_rebuildIndex0();imAnnotate();};
var _applyLoaded0=applyLoaded;applyLoaded=function(obj){S.im=(obj&&obj.im)||null;imPrepare();_applyLoaded0(obj);};
var _dataPayload0=dataPayload;dataPayload=function(){var o=_dataPayload0();if(S.im)o.im=S.im;return o;};
var _blankFilters0=blankFilters;blankFilters=function(){var f=_blankFilters0();imUsed().forEach(function(a){f[a.key]=[];});return f;};
var _snap0=snapshotForUndo;snapshotForUndo=function(label){_snap0(label);S.undo.im=S.im;};
var _undo0=undoLast;undoLast=function(){var u=S.undo,ok=_undo0();if(ok&&u&&("im" in u)){S.im=u.im;imPrepare();rebuildIndex();}return ok;};
var _orderFor0=orderFor;orderFor=function(dim){if(dim&&dim.indexOf("x_")===0)return function(x){return /^\(/.test(x)?999:0;};return _orderFor0(dim);};

/* ---------- review dialog for an uploaded item master ---------- */
function imMatchPreview(model){
  var c=Object.create(null),d=Object.create(null),st={code:0,desc:0,none:0,kgNone:0,skus:{}};
  model.items.forEach(function(it,n){it[0].forEach(function(x){if(!imLossy(x))c[x]=n;});it[1].forEach(function(x){d[x]=n;});});
  S.rows.forEach(function(r){if(!r.sku||r.sku==="(none)")return;var key=imCode(r.sku);
    if(c[key]!==undefined)st.code++;else if(d[imDesc(r.desc||S.skuDesc[r.sku]||"")]!==undefined)st.desc++;else{st.none++;st.kgNone+=(r.f||0)+(r.a||0);st.skus[r.sku]=1;}});
  st.nSkus=Object.keys(st.skus).length;return st;}
function imAttrTable(model,editable){
  return '<div class="tblwrap" style="max-height:320px"><table class="mx"><thead><tr><th>Column</th><th>Use</th><th>Slicer</th><th>Distinct values</th><th style="text-align:left">Examples</th></tr></thead><tbody>'+
    model.attrs.map(function(a){var ex=uniq(model.items.map(function(it){return it[2][a.i];}).filter(Boolean)).slice(0,4).join(" · ");
      if(srcIsCol(a.label))return '<tr><td style="text-align:left"><b>'+esc(a.label)+'</b></td><td colspan="2" style="white-space:normal;text-align:left">The product Source (TAKWEEN / Trade/Imports): a slicer of whole products — Orvex, filled from both sources, stays one product</td><td>'+a.distinct+'</td><td style="text-align:left;white-space:normal">'+esc(ex)+'</td></tr>';
      return '<tr><td style="text-align:left"><b>'+esc(a.label)+'</b></td><td><input type="checkbox" data-imuse="'+a.i+'"'+(a.use?' checked':'')+(editable?'':' disabled')+'></td><td><input type="checkbox" data-imsl="'+a.i+'"'+(a.slicer?' checked':'')+(editable?'':' disabled')+'></td><td>'+a.distinct+'</td><td style="text-align:left;white-space:normal">'+esc(ex)+'</td></tr>';}).join("")+'</tbody></table></div>';}
function imReadAttrTable(back,model){model.attrs.forEach(function(a){var u=back.querySelector('[data-imuse="'+a.i+'"]'),s=back.querySelector('[data-imsl="'+a.i+'"]');if(u)a.use=u.checked;if(s)a.slicer=s.checked&&a.use;});}
function reviewItemMaster(x,next){
  var model=imBuild(x.g,null),pv=S.rows.length?imMatchPreview(model):null;
  var body='<div class="filecard"><h4>'+esc(x.file.name)+'</h4><div class="meta">Item master · sheet “'+esc(model.sheet||"")+'” · '+fmtKg(model.items.length)+' items · lookup key: <b>'+esc(model.codeCols.join(", "))+'</b>'+(model.descCols.length?' → fallback <b>'+esc(model.descCols.join(", "))+'</b>':'')+'</div>'+
    (model.lossy?'<div class="warnline">'+fmtKg(model.lossy)+' item code(s) were saved in scientific notation (e.g. 1.30E+12) and can’t match by code — they are matched by description instead. Save the master as .xlsx, or format the code column as Number with 0 decimals, to match by code.</div>':'')+
    (pv?'<div class="vnote">Against the loaded data: '+fmtKg(pv.code)+' rows match by item code, '+fmtKg(pv.desc)+' by description, <b>'+fmtKg(pv.none)+' rows ('+fmtShort(pv.kgNone)+' KG, '+pv.nSkus+' SKUs) not found</b> — shown as “'+IM_NONE+'”.</div>':'<div class="vnote">No dispatch data is loaded yet — attributes will be looked up when you load it.</div>')+
    '<div class="vnote" style="margin-top:8px">Choose which columns to use as attributes (like Fresh / Frozen / Consumer Pack) and which also get a slicer in the top bar. Every used attribute is on the <b>Item attributes</b> page and in the Overall Summary “Group by”.</div>'+imAttrTable(model,true)+
    (S.im?'<div class="opts"><div class="fld"><label>What to do</label><select data-imact><option value="replace">Replace the current item master</option><option value="merge">Merge: update matching items, add new ones</option></select></div></div>':'')+'</div>';
  modal("Item master — VLOOKUP attributes",body,[{label:"Skip"},{label:"Load item master",pri:true,onClick:function(back){
    imReadAttrTable(back,model);var act=back.querySelector("[data-imact]");act=act?act.value:"replace";
    snapshotForUndo("item master");S.im=act==="merge"&&S.im?imMerge(S.im,model):model;imPrepare();rebuildIndex();
    saveData().then(function(){audit("Item master",model.name+" → "+act+" ("+model.items.length+" items)");toast("Item master loaded: "+fmtKg(S.im.items.length)+" items, "+imUsed().length+" attributes. See the Item attributes page.");})
      .catch(function(){toast("Loaded, but saving in this browser failed.",true);});
    afterDataChange();}}],false,next);
}

/* ---------- Data page: item master card ---------- */
var _pgData0=pgData;pgData=function(el){_pgData0(el);
  var grid=el.querySelector(".grid");if(!grid)return;var st=IM_STATS;
  var h;
  if(!S.im)h='<div class="note-box">No item master loaded. Upload a CSV/Excel with <b>ITEM CODE</b>, <b>Item Descriptions</b> and attribute columns (Quality, Product Type, Packing Type, Prd Mjr, CP/ Types…) in the box above. Each attribute is looked up for every row (like VLOOKUP / XLOOKUP) and can then be sliced like Category, with Attainment, Fulfillment and FC accuracy.</div>';
  else{var tot=st?st.code+st.desc+st.none:0,miss=st?Object.keys(st.miss).map(function(k){return {sku:k,desc:st.miss[k].desc,rows:st.miss[k].rows,kg:st.miss[k].kg};}).sort(function(a,b){return b.kg-a.kg;}):[];
    h='<div class="vnote" style="margin-top:0"><b>'+esc(S.im.name)+'</b> · '+fmtKg(S.im.items.length)+' items · loaded '+esc(new Date(S.im.loadedAt).toLocaleString())+(S.im.by?" by "+esc(S.im.by):"")+' · key '+esc(S.im.codeCols.join(", "))+(S.im.descCols.length?' (fallback '+esc(S.im.descCols.join(", "))+')':'')+'</div>'+
      (st&&tot?'<div class="watch">'+
        '<div class="w b"><span class="dot"></span><span><b>Matched by item code</b> — '+fmtKg(st.code)+' rows ('+fmtPct(st.code/tot,1)+')</span></div>'+
        (st.desc?'<div class="w a"><span class="dot"></span><span><b>Matched by description</b> — '+fmtKg(st.desc)+' rows ('+fmtPct(st.desc/tot,1)+'); their codes didn’t match'+(S.im.lossy?' ('+S.im.lossy+' master codes are in scientific notation)':'')+'.</span></div>':'')+
        (st.none?'<div class="w r"><span class="dot"></span><span><b>Not in item master</b> — '+fmtKg(st.none)+' rows, '+fmtShort(st.kgNone)+' KG (Daily FC + Dispatch), '+miss.length+' SKUs; shown as “'+IM_NONE+'”.</span></div>':'<div class="w b"><span class="dot"></span><span>Every row found its item.</span></div>')+'</div>':'')+
      '<div style="margin-top:10px">'+imAttrTable(S.im,can("import"))+'</div>'+
      (can("import")?'<div class="frow" style="margin-top:10px"><button class="btn pri" id="imSave" type="button">Save attribute choices</button>'+(can("remove")?'<button class="btn danger" id="imDel" type="button">Remove item master</button>':'')+(miss.length?'<button class="btn" id="imMiss" type="button">Download unmatched SKUs (CSV)</button>':'')+'</div>':'');
    S._imMiss=miss;}
  var sec=document.createElement("div");sec.innerHTML=visual(12,"Item master (attribute lookup)","",h,"");grid.insertBefore(sec.firstChild,grid.children[2]||null);
  var sv=document.getElementById("imSave");if(sv)sv.addEventListener("click",function(){imReadAttrTable(grid,S.im);imPrepare();rebuildIndex();saveData().then(function(){audit("Item master","attributes changed");toast("Attribute choices saved.");});afterDataChange();});
  var dl=document.getElementById("imDel");if(dl)dl.addEventListener("click",function(){if(!confirm("Remove the item master? Attribute slicers and pages will disappear (undo is available)."))return;snapshotForUndo("remove item master");
    imUsed().forEach(function(a){delete S.f[a.key];});S.im=null;imPrepare();rebuildIndex();persist("Remove item master","");});
  var ms=document.getElementById("imMiss");if(ms)ms.addEventListener("click",function(){var L=["SKU,Description,Rows,KG (Daily FC + Dispatch)"].concat(S._imMiss.map(function(m){return [csvCell(String(m.sku)),csvCell(String(m.desc)),m.rows,Math.round(m.kg)].join(",");}));
    saveBlob("SKUs_not_in_item_master.csv",new Blob(["﻿"+L.join("\r\n")],{type:"text/csv"}));});
};

/* ---------- Item attributes page ---------- */
function imSelKey(){var k=lsGet("of_attr_sel","");if(!imAttr(k)){var u=imUsed(),sl=u.filter(function(a){return a.slicer;});k=sl.length?sl[0].key:u.length?u[0].key:"";}return k;} // default: the first slicer attribute (Quality first), not simply the first column
function imHeadline(sl,key,label){
  var G=groupBy(sl.rows,[key]),tot=agg(sl.rows),mat=G.filter(function(g){return g[key]!==IM_NONE&&g.m.f>=tot.f*0.01&&g.m.fulfil!=null;});
  if(mat.length<2)return esc(label)+": attainment, fulfillment and FC accuracy for each value";
  mat.sort(function(a,b){return a.m.fulfil-b.m.fulfil;});var lo=mat[0],hi=mat[mat.length-1];
  return '<b>'+esc(lo[key])+'</b> has the lowest fulfillment by '+esc(lcLbl(label))+' at '+fmtPct(lo.m.fulfil,1)+(lo.m.short?' ('+fmtKg(-lo.m.short)+' KG short)':'')+'; <b>'+esc(hi[key])+'</b> is best at '+fmtPct(hi.m.fulfil,1);
}
function pgAttrs(el){
  if(!S.im||!imUsed().length){el.innerHTML=pageHead("Item attributes",null," ","Slice every measure by your own item attributes")+emptyBox('Load an <b>item master</b> on the Data page — a CSV or Excel with <b>ITEM CODE</b>, <b>Item Descriptions</b> and columns such as Quality, Product Type, Packing Type or Prd Mjr. Each row of the dispatch data is matched to it (like VLOOKUP / XLOOKUP), and every column becomes a dimension with Attainment, Fulfillment and FC accuracy.'+(can("import")?'<br><br><button class="btn pri" id="goData" type="button">Open the Data page</button>':''));
    var gd=document.getElementById("goData");if(gd)gd.addEventListener("click",function(){goPage("data");});return;}
  var sl=slice();if(!sl.rows.length)return noData(el,"Item attributes");
  var key=imSelKey(),a=imAttr(key),label=a.label,cross=lsGet("of_attr_cross","ch");if(cross===key||!(cross==="ch"||cross==="c"||cross==="s"||imAttr(cross)))cross="ch";
  var opts=imUsed().map(function(x){return '<option value="'+esc(x.key)+'"'+(x.key===key?' selected':'')+'>'+esc(x.label)+'</option>';}).join("");
  var copts=[["ch","Channel"],["c","Category"],["s","HO/WR Size"]].concat(imUsed().filter(function(x){return x.key!==key;}).map(function(x){return [x.key,x.label];})).map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===cross?' selected':'')+'>'+esc(o[1])+'</option>';}).join("");
  var st=IM_STATS,tot=st?st.code+st.desc+st.none:0;
  var none=sl.rows.filter(function(r){return r[key]===IM_NONE;}),noneKg=sum(none,function(r){return r.f+r.a;}),allKg=sum(sl.rows,function(r){return r.f+r.a;});
  var ctl='<div class="frow" data-html2canvas-ignore="true" style="margin:0 0 12px"><div class="fld"><label>Attribute</label><select id="atSel">'+opts+'</select></div><div class="fld"><label>Cross-tab with</label><select id="atCross">'+copts+'</select></div>'+
    '<div class="vnote" style="margin:0 0 6px">From the item master “'+esc(S.im.name)+'”. '+(noneKg?fmtPct(allKg?noneKg/allKg:null,1)+' of Daily FC + Dispatch in this selection has no item-master match and is shown as “'+IM_NONE+'”.':'Every row in this selection matched the item master.')+'</div></div>';
  el.innerHTML=pageHead("Item attributes · "+label,sl,null,imHeadline(sl,key,label))+ctl+'<div class="grid">'+
    visual(12,label+" matrix",metaFor(sl),matrixBy(sl,key,"Product / "+label),note("All measures use the same formulas as every other page. Click a row to filter the whole report."))+
    visual(6,"Fulfillment by "+lcLbl(label),metaFor(sl),canvas("atFul"),"",["atFul"])+
    visual(6,"Attainment by "+lcLbl(label),metaFor(sl),canvas("atAtt"),"",["atAtt"])+
    visual(6,"FC accuracy by "+lcLbl(label),metaFor(sl),canvas("atAcc"),note("max(0, 1 − Σ|Daily FC − CDP| ÷ Σ CDP): 0 % once the Daily FC is off CDP by CDP's whole size or more."),["atAcc"])+
    visual(6,"Dispatch by "+lcLbl(label),metaFor(sl),canvas("atDisp"),"",["atDisp"])+
    visual(12,label+" × "+(DIMS[cross]||cross).toLowerCase()+" — fulfillment",metaFor(sl),imCrossTab(sl,key,cross),note("Cell colour follows the fulfillment bands. Click a cell to filter both."))+
    (none.length?visual(12,"SKUs not in the item master",metaFor(sl),'<div id="atMiss"></div>',note("Add these items to the item master and load it again (Merge) to classify them.")):"")+'</div>';
  barByDim("atFul",sl,key,"fulfil");barByDim("atAtt",sl,key,"attain");barByDim("atAcc",sl,key,"fcacc");barByDim("atDisp",sl,key,"a",{stacked:true});
  if(none.length){var g=groupBy(none,["sku"]).map(function(x){return {sku:x.sku,desc:S.skuDesc[x.sku]||"",p:(S.skuInfo[x.sku]||{}).p||"",f:x.m.f,a:x.m.a,fulfil:x.m.fulfil};});
    tableComp(document.getElementById("atMiss"),"atMiss",[{key:"sku",label:"SKU",search:true,left:true},{key:"desc",label:"Description",search:true,left:true},{key:"p",label:"Product",left:true},{key:"f",label:"Daily FC",fmt:kgF},{key:"a",label:"Dispatch",fmt:kgF},{key:"fulfil",label:"Fulfillment",fmt:pctF}],g,{sort:"f",filterOf:function(r){return "sku|"+r.sku;}});}
  document.getElementById("atSel").addEventListener("change",function(e){lsSet("of_attr_sel",e.target.value);renderPage();});
  document.getElementById("atCross").addEventListener("change",function(e){lsSet("of_attr_cross",e.target.value);renderPage();});
}
EXTRA_PAGES.attrs=pgAttrs;
function imCrossTab(sl,key,cross){
  var rowsV=sortVals(key,uniq(sl.rows.map(function(r){return r[key];}).filter(Boolean))),colsV=sortVals(cross,uniq(sl.rows.map(function(r){return r[cross];}).filter(Boolean)));
  if(colsV.length>14){var vol={};sl.rows.forEach(function(r){vol[r[cross]]=(vol[r[cross]]||0)+r.f+r.a;});colsV=colsV.sort(function(a,b){return vol[b]-vol[a];}).slice(0,14);colsV=sortVals(cross,colsV);}
  var gm={};groupBy(sl.rows,[key,cross]).forEach(function(g){gm[g[key]+"\u0001"+g[cross]]=g.m;});var gr={};groupBy(sl.rows,[key]).forEach(function(g){gr[g[key]]=g.m;});
  function cell(m,f){if(!m||(!m.f&&!m.a))return '<td class="na">·</td>';if(!m.f)return '<td class="nfc cl" data-f="'+esc(f)+'" title="Dispatch '+fmtKg(m.a)+' KG, no Daily FC">no FC</td>';
    return '<td class="'+cfClass(m.fulfil)+' cl" data-f="'+esc(f)+'" title="Daily FC '+fmtKg(m.f)+' · Dispatch '+fmtKg(m.a)+' · attainment '+fmtPct(m.attain)+'">'+fmtPct(m.fulfil)+'</td>';}
  return '<div class="tblwrap"><table class="mx hm"><thead><tr><th>'+esc(DIMS[key])+'</th>'+colsV.map(function(c){return '<th style="text-align:center">'+esc(c)+'</th>';}).join("")+'<th style="text-align:center">All</th></tr></thead><tbody>'+
    rowsV.map(function(v){return '<tr><td>'+esc(v)+'</td>'+colsV.map(function(c){return cell(gm[v+"\u0001"+c],key+"|"+v+"||"+cross+"|"+c);}).join("")+cell(gr[v],key+"|"+v)+'</tr>';}).join("")+'</tbody></table></div>';
}

/* ---------- Overall Summary: group by Category or any attribute ---------- */
function sumKey(){var k=lsGet("of_sum_by","c");if(k!=="c"&&!imAttr(k)&&!(k==="srcg"&&srcAttr()))k="c";return k;}
function sumLabel(k){return k==="c"?"Category":(DIMS[k]||k);} // "srcg" is the product Source (41_source.js)
function sumVals(k){if(k==="c")return SUM_CATS;var v=sortVals(k,uniq(S.rows.map(function(r){return r[k];}).filter(Boolean)));return v.filter(function(x){return x!==IM_NONE;}).concat(v.indexOf(IM_NONE)>=0?[IM_NONE]:[]);}
function sumBySelect(k){var u=imUsed().concat(srcAttr()?[{key:"srcg",label:"Source"}]:[]);if(!u.length)return "";
  return '<label class="hctl sumby" data-html2canvas-ignore="true" style="display:flex;gap:6px;align-items:center;font-size:12px">Group by <select id="sumBy">'+[["c","Category"]].concat(u.map(function(a){return [a.key,a.label];})).map(function(o){return '<option value="'+esc(o[0])+'"'+(o[0]===k?' selected':'')+'>'+esc(o[1])+'</option>';}).join("")+'</select></label>';}
var _wireSum0=wireSum;wireSum=function(el){_wireSum0(el);var s=el.querySelector("#sumBy");if(s)s.addEventListener("change",function(){lsSet("of_sum_by",s.value);renderPage();});};

/* ---------- Excel ---------- */
function imRawHeads(){return imUsed().map(function(a){return a.label;});}
function imRawVals(r){return imUsed().map(function(a){return r[a.key]||"";});}
function extraSheets(wb,sl,byDims,add){
  var names={};wb.SheetNames.forEach(function(n){names[n]=1;});
  imUsed().forEach(function(a){var n=("By "+a.label).replace(/[\\\/\?\*\[\]:]/g," ").slice(0,31),b=n,i=2;while(names[n])n=b.slice(0,28)+" "+(i++);names[n]=1;byDims(n,["p",a.key],["Product",a.label]);});
  if(S.im){var st=IM_STATS||{},miss=Object.keys(st.miss||{}).map(function(k){return [k,st.miss[k].desc,st.miss[k].rows,Math.round(st.miss[k].kg)];}).sort(function(x,y){return y[3]-x[3];});
    add("Item master match",[["Check","Value"],["Item master",S.im.name],["Items",S.im.items.length],["Rows matched by item code",st.code||0],["Rows matched by description",st.desc||0],["Rows not in item master",st.none||0],["KG not in item master (Daily FC + Dispatch)",Math.round(st.kgNone||0)],["",""],["SKU not in item master","Description","Rows","KG"]].concat(miss),[]);}
}
