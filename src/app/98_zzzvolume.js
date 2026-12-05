/* ================= v4.2.0 · Volume: HO/WR or FP weight — a slicer for every figure, and the "Show FP weight" tick =================
   You asked for one more slicer that reads the volume as HO/WR (the workbook's Volume) or as finished-product (FP) weight,
   and for the FP weight to be an option on the tables and the KPIs: a tick, as "Use Monthly FC" is.
   - The Volume slicer (slicer bar, beside the dates): HO/WR or FP weight. It decides what every Monthly FC, CDP, Daily FC and
     Dispatch KG is, on every page, chart, KPI, matrix, email and Excel sheet, and so every rate worked from them (Attainment,
     Fulfillment, FC accuracy, Dispatch ÷ CDP, Bias, Shortfall, Oversupply). Remembered in this browser; HO/WR by default.
       · HO/WR: the workbook's Volume (r.v), as before. Nothing changes from v4.1.1 while HO/WR is chosen.
       · FP weight: the workbook's Weight (r.w). A line with no Weight (in the Compiled Data, Monthly FC and CDP usually have
         none) uses Volume × the item's yield — Weight ÷ Volume over the item's lines that have both, by item code, then
         product and size, product, all (yieldFor, as 360 Consumer Pack's "Finished product KG" and the SKU trays do). Those
         lines are counted and named in the chip's note and on the Data page, never dropped and never guessed otherwise.
       · Wherever sales are set against dispatch (Sales Executive's net flow, Plan vs Sales), the sales follow: HO-equivalent
         KG under HO/WR, product KG under FP weight (vbSU in 01_base.js).
       · Pages with their own unit choice keep it: 360 Consumer Pack's "Show in", Dispatch Data's "Quantity", the SKU trays.
         They read Volume and Weight themselves (r.v, r.w).
     How: every row keeps its Volume (v) and Weight (w); the four measure fields (m, cdp, f, a) the whole dashboard sums hold
     the chosen KG — r[r.k] = v, or the FP weight. Stored data is unchanged (packRows keeps v and w only), so a saved file,
     the browser copy and a backup are the same whatever the slicer says.
   - The "Show FP weight" tick (header, beside "Use Monthly FC"): adds the other KG beside the one in use —
       · every matrix (Channel & Region, Category, Size, Depot, Region …): Monthly FC, CDP, Daily FC and Dispatch in FP weight,
         after Dispatch, tinted;
       · the KPI tiles (Dispatched, Daily FC, CDP, Monthly FC): a line "FP 1.23M KG";
       · the Customers and SKUs tables: Daily FC and Dispatch in FP weight (and CDP on SKUs);
       · the full Excel report: the same FP columns on every matrix sheet.
     With FP weight chosen on the slicer, the tick reads "Show HO/WR" and adds the HO/WR KG instead. The rates stay those of
     the slicer's KG: the tick only adds KG columns. Remembered in this browser; off by default.
   Nothing is sent anywhere. */
var VB_ROWS="ho",VB_FB={n:0,kg:0,by:{}},VB_XK=["m","cdp","f","a"],VB_XL={m:"Monthly FC",cdp:"CDP",f:"Daily FC",a:"Dispatch"};
function volBasis(){return lsGet("of_vol_basis","ho")==="fp"?"fp":"ho";}
function fpShow(){return lsGet("of_fp_show",false)===true;}
function vbName(b){return (b||volBasis())==="fp"?"FP weight":"HO/WR";}
function vbAltShort(){return volBasis()==="fp"?"HO/WR":"FP";}           /* the KG the tick adds */
function vbAltLong(){return volBasis()==="fp"?"HO/WR KG (the workbook’s Volume)":"FP weight KG (finished product: the workbook’s Weight)";}
/* the FP weight of one line: the workbook's Weight, else Volume × the item's yield */
function vbFP(r){var w=r.w;return (typeof w==="number"&&isFinite(w)&&w!==0)?w:(r.v||0)*yieldFor(r);}
/* put the chosen KG into the measure fields; keep each line's FP weight while FP weight or the tick needs it */
function vbApply(){var b=volBasis(),need=b==="fp"||fpShow(),R=S.rows||[],i,r,w,fb={n:0,kg:0,by:{}};
  if(b==="ho"&&!need&&VB_ROWS==="ho")return false;  /* the rows already hold Volume: nothing to do (the v4.1.1 path) */
  for(i=0;i<R.length;i++){r=R[i];
    if(need){w=r.w;if(typeof w==="number"&&isFinite(w)&&w!==0)r.fp=w;else{r.fp=(r.v||0)*yieldFor(r);if(r.v){fb.n++;fb.kg+=r.fp;fb.by[r.k]=(fb.by[r.k]||0)+1;}}}
    r[r.k]=b==="fp"?r.fp:r.v;}
  VB_ROWS=b;VB_FB=fb;FAST_EP++;_cache={};return true;}
var _rebuildIndexVB=rebuildIndex;rebuildIndex=function(){var x=_rebuildIndexVB.apply(this,arguments);VB_ROWS=VB_ROWS==="fp"?"stale":VB_ROWS;vbApply();return x;};
/* after a rebuild, rows that came back from a file or an import hold Volume again; "stale" makes vbApply set every one */
function vbFbText(){var f=VB_FB,parts=[];if(!f.n)return "Every line has a Weight in the workbook.";
  ["m","cdp","f","a"].forEach(function(k){if(f.by[k])parts.push(fmtKg(f.by[k])+" "+VB_XL[k]);});
  return fmtKg(f.n)+" line(s) have no Weight in the workbook ("+parts.join(", ")+"): their FP weight is Volume × the item’s yield (Weight ÷ Volume over the item’s lines that have both).";}
function setVolBasis(b){b=b==="fp"?"fp":"ho";if(b===volBasis())return;lsSet("of_vol_basis",b);vbApply();audit("Volume slicer",vbName(b));vbUI();renderSlicers();renderPage();}
function setFpShow(on){on=!!on;lsSet("of_fp_show",on);vbApply();FAST_EP++;_cache={};audit("Show FP weight",on?"on":"off");vbUI();renderPage();}
/* ---------- the KG the tick adds: o.x = {m, cdp, f, a} beside the measures (the slicer's KG stays in o.m … o.a) ---------- */
var _aggVB=agg,VB_MEMO=new WeakMap();
agg=function(rows){var o=_aggVB(rows);if(!fpShow()||!rows)return o;
  var e=rows.length>=FAST_MIN?VB_MEMO.get(rows):null,x;
  if(e&&e.len===rows.length&&e.ep===FAST_EP&&e.b===VB_ROWS)x=e.x;
  else{x={m:0,cdp:0,f:0,a:0};var fp=VB_ROWS==="fp";for(var i=0;i<rows.length;i++){var r=rows[i],q=fp?r.v:r.fp;if(q==null)q=fp?0:vbFP(r);x[r.k]+=q||0;}
    if(rows.length>=FAST_MIN)VB_MEMO.set(rows,{len:rows.length,ep:FAST_EP,b:VB_ROWS,x:x});}
  o.x={m:typeof useMfc!=="function"||useMfc()?x.m:null,cdp:x.cdp,f:x.f,a:x.a};return o;};
/* ---------- matrices: the four KG after Dispatch ---------- */
function vbAfter4(h,tag,add){var end="</"+tag+">",at=-1;for(var n=0;n<4;n++){at=h.indexOf(end,at+1);if(at<0)return h+add;}at+=end.length;return h.slice(0,at)+add+h.slice(at);}
var _mthVB=mth;mth=function(){var h=_mthVB();if(!fpShow())return h;var u=vbAltShort();
  return vbAfter4(h,"th",VB_XK.map(function(k){return '<th class="fpcol" title="'+esc(VB_XL[k]+" in "+vbAltLong())+'">'+esc(VB_XL[k])+' '+u+'</th>';}).join(""));};
var _mcellsVB=mcells;mcells=function(m){var h=_mcellsVB(m);if(!fpShow())return h;var x=m&&m.x;
  return vbAfter4(h,"td",VB_XK.map(function(k){return '<td class="fpcol">'+(x?fmtKg(x[k]):"—")+'</td>';}).join(""));};
/* ---------- KPI tiles: a line with the other KG; "KG FP" on the tiles while FP weight is chosen ---------- */
var _renderKpisVB=renderKpis;renderKpis=function(sl){var fp=volBasis()==="fp",show=fpShow();if(!fp&&!show)return _renderKpisVB(sl);
  var x=show?(agg(sl.rows).x||{}):{},map={"Dispatched":x.a,"Daily FC":x.f,"CDP":x.cdp,"Monthly FC":x.m},k0=kpiCard;
  kpiCard=function(label,val,sub,tip){if(fp&&map.hasOwnProperty(label))val=String(val).replace("<small>KG</small>","<small>KG FP</small>");
    if(show&&map.hasOwnProperty(label)&&map[label]!=null)sub=(sub?sub+'<br>':'')+'<span class="fpk" title="'+esc(label+" in "+vbAltLong())+'">'+vbAltShort()+' '+fmtShort(map[label])+' KG</span>';
    return k0(label,val,sub,tip);};
  try{return _renderKpisVB(sl);}finally{kpiCard=k0;}};
/* ---------- Customers and SKUs tables ---------- */
function vbSums(rows,key){var o=Object.create(null),fp=VB_ROWS==="fp";(rows||[]).forEach(function(r){var k=r[key],x=o[k]||(o[k]={m:0,cdp:0,f:0,a:0}),q=fp?r.v:(r.fp!=null?r.fp:vbFP(r));x[r.k]+=q||0;});return o;}
function vbCol(k){return {key:"x_"+k,label:VB_XL[k]+" "+vbAltShort(),fmt:function(v){return '<span class="fpcol-v">'+fmtKg(v)+'</span>';}};}
function vbInsertCols(cols,afterKey,keys){var i=-1;cols.forEach(function(c,j){if(c.key===afterKey)i=j;});var add=keys.map(vbCol);if(i<0)return cols.concat(add);return cols.slice(0,i+1).concat(add,cols.slice(i+1));}
var _tableCompVB=tableComp;tableComp=function(host,id,cols,rows,opts){
  if(fpShow()&&id==="cust"&&Array.isArray(rows)&&Array.isArray(cols)){var by=vbSums(slice().rows.filter(function(r){return r.k==="a"||r.k==="f";}),"bp");
    rows.forEach(function(r){var x=by[r.bp];r.x_f=x?x.f:0;r.x_a=x?x.a:0;});cols=vbInsertCols(cols,"f",["f","a"]);}
  return _tableCompVB.call(this,host,id,cols,rows,opts);};
var _skuListVB=skuList;skuList=function(list,g,sl){list=_skuListVB(list,g,sl);if(!fpShow())return list;var by=vbSums(sl?sl.rows:slice().rows,"sku");
  (list||[]).forEach(function(r){var x=by[r.sku];r.x_cdp=x?x.cdp:0;r.x_f=x?x.f:0;r.x_a=x?x.a:0;});return list;};
var _skuColsVB=skuCols;skuCols=function(cols){cols=_skuColsVB(cols);return fpShow()?vbInsertCols(cols,"a",["cdp","f","a"]):cols;};
/* ---------- what the page says it is in ---------- */
var _pageHeadVB=pageHead;pageHead=function(title,sl,extra,headline){var h=_pageHeadVB(title,sl,extra,headline);if(volBasis()!=="fp")return h;
  return h.replace('</div><h2','<span class="vbk" title="'+esc("Every KG on this page is FP weight (finished product): the workbook’s Weight. "+vbFbText())+'">FP weight KG</span></div><h2');};
var _renderChipsVB=renderChips;renderChips=function(){_renderChipsVB();if(volBasis()!=="fp")return;var box=document.getElementById("chips");if(!box)return;
  var c='<span class="chip vbchip" title="'+esc("Volume is FP weight: every KG is the workbook’s Weight. "+vbFbText())+'">Volume: FP weight<button type="button" data-vbho aria-label="Back to HO/WR volume">×</button></span>';
  var clr=box.querySelector(".clear");if(clr)clr.insertAdjacentHTML("beforebegin",c);else box.insertAdjacentHTML("beforeend",c);};
var _filtersTextVB=filtersText;filtersText=function(){var t=_filtersTextVB();if(volBasis()!=="fp")return t;var v="Volume: FP weight (finished product KG)";return /^No filters/.test(t)?v+" · all loaded data":v+" · "+t;};
/* the Filters sheet says which KG the workbook is in: from extraSheets (the one-click export, Shift+click) or after xlBuild (the
   Excel dialog, whichever sheets were picked) — once */
function vbFilterRows(wb){if(!wb||!wb.Sheets||!wb.Sheets.Filters||wb._vbF)return;wb._vbF=1;var rows=[];
  if(volBasis()==="fp")rows.push(["Volume","FP weight — the workbook’s Weight; "+vbFbText()]);
  if(fpShow())rows.push(["Show FP weight","On — "+VB_XK.map(function(k){return VB_XL[k]+" "+vbAltShort();}).join(", ")+" after Dispatch on every matrix sheet"]);
  if(rows.length)XLSX.utils.sheet_add_aoa(wb.Sheets.Filters,rows,{origin:-1});}
var _extraSheetsVB=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsVB(wb,sl,byDims,add);vbFilterRows(wb);};
if(typeof xlBuild==="function"){var _xlBuildVB=xlBuild;xlBuild=function(o){var wb=_xlBuildVB(o);vbFilterRows(wb);return wb;};}
/* the Excel dialog's measure columns (87_excelopts.js): the tick's four KG after Dispatch (or after the last forecast KG chosen) */
if(typeof xlMeasCols==="function"){var _xlMeasColsVB=xlMeasCols;xlMeasCols=function(o){var M=_xlMeasColsVB(o);if(!fpShow())return M;
  var add=VB_XK.map(function(k){return ["x_"+k,VB_XL[k]+" "+vbAltShort(),"kg",function(m){return m&&m.x?m.x[k]:null;}];}),i=-1;
  M.forEach(function(x,j){if(x[0]==="a")i=j;});if(i<0)M.forEach(function(x,j){if(["m","cdp","f"].indexOf(x[0])>=0)i=j;});
  return i<0?M.concat(add):M.slice(0,i+1).concat(add,M.slice(i+1));};}
/* the Excel matrix sheets (exportExcel in 01_base.js) ask for the extra columns here */
function vbXHeads(){return fpShow()?VB_XK.map(function(k){return VB_XL[k]+" "+vbAltShort();}):[];}
function vbXVals(m){if(!fpShow())return [];var x=m&&m.x;return VB_XK.map(function(k){return x&&x[k]!=null?Math.round(x[k]):"";});}
/* ---------- the controls ---------- */
function vbUI(){var b=volBasis();Array.prototype.forEach.call(document.querySelectorAll("#volSeg [data-vb]"),function(x){var on=x.getAttribute("data-vb")===b;x.classList.toggle("on",on);x.setAttribute("aria-checked",on?"true":"false");});
  var cb=document.getElementById("optFp"),lb=document.getElementById("optFpLbl"),w=document.getElementById("optFpWrap");if(cb)cb.checked=fpShow();
  if(lb)lb.textContent=b==="fp"?"Show HO/WR":"Show FP weight";if(w)w.title=b==="fp"?"Add the HO/WR KG (the workbook’s Volume) beside the FP weight on every matrix, KPI tile and table, and in Excel":"Add the FP weight KG (finished product: the workbook’s Weight) beside the HO/WR KG on every matrix, KPI tile and table, and in Excel";}
(function(){var seg=document.getElementById("volSeg");if(seg)seg.addEventListener("click",function(e){var t=e.target.closest("[data-vb]");if(t)setVolBasis(t.getAttribute("data-vb"));});
  var cb=document.getElementById("optFp");if(cb)cb.addEventListener("change",function(){setFpShow(cb.checked);});
  var ch=document.getElementById("chips");if(ch)ch.addEventListener("click",function(e){if(e.target.closest("[data-vbho]")){e.stopPropagation();setVolBasis("ho");}},true);
  vbUI();vbApply();})();
if(window.__TEST__)window.__VB={basis:volBasis,show:fpShow,set:setVolBasis,tick:setFpShow,fp:vbFP,fb:function(){return VB_FB;},rows:function(){return VB_ROWS;},fbText:vbFbText,su:vbSU,filtersText:function(){return filtersText();},renderKpis:function(){return renderKpis(slice());}};
