/* ================= v3.0.10 · major and minor slicers: once a major slicer is on, the minor ones follow it =================
   You asked that when a major slicer is on, the other (minor) slicers that no longer offer a choice are disabled, and
   only the active ones are shown.
   - Major: Region, Product, Category, Channel, Depot, HO/WR Size. Minor: every other slicer — Product group, Customer,
     SKU and the item and customer master attributes (Quality, Product type, CP/ Types, Packing type, RSM, …).
   - While at least one major slicer has a selection, each minor slicer is worked out under all the current filters:
       · one value or none left → disabled ("Only …" / "None here") and taken off the bar;
       · several values left → stays, and says how many: "All · 6 of 40".
     A minor slicer that has a selection of its own always stays, so it can be cleared.
   - A line under the slicers says how many were taken off, with "Show them" (greyed, disabled) and "Hide them" again;
     the choice is remembered in this browser.
   - The dropdowns already listed only the values that match the other filters (unchanged). Nothing about the figures
     changes: this only decides which slicer boxes are offered.
   Worked in one pass over the rows (a row counts for a slicer when it passes every other filter), on each filter change. */
var SL_MAJOR=["rg","p","c","ch","dp","s"];
function slShowAll(){return lsGet("of_sl_showall",false)===true;}
function slActive(){return DIM_ORDER.filter(function(d){return S.f[d]&&S.f[d].length;});}
/* the values each minor slicer still offers under all the filters (for its own dimension, the others' filters only) */
function slPresent(minors){var f=S.f,from=f.from,to=f.to,act=slActive(),sets=act.map(function(d){return inSet(f[d]);}),out={},mfc=typeof useMfc!=="function"||useMfc();
  minors.forEach(function(d){out[d]=Object.create(null);});
  for(var i=0;i<S.rows.length;i++){var r=S.rows[i];if(from&&r.d<from)continue;if(to&&r.d>to)continue;if(!mfc&&r.k==="m")continue;
    var fail=-1,nf=0;for(var j=0;j<act.length;j++){if(!sets[j][r[act[j]]]){nf++;fail=j;if(nf>1)break;}}
    if(nf>1)continue;
    if(nf===0){for(var m=0;m<minors.length;m++){var v=r[minors[m]];if(v)out[minors[m]][v]=1;}}
    else{var d=act[fail];if(out[d]){var w=r[d];if(w)out[d][w]=1;}}}
  return out;}
var SL_LAST={hidden:[],off:[]};
function slApply(){var boxes=Array.prototype.filter.call(document.querySelectorAll(".dd[data-dim]"),function(b){return b.closest(".sl")&&!b.closest("#page");});
  var majorOn=SL_MAJOR.some(function(d){return S.f[d]&&S.f[d].length;}),showAll=slShowAll(),hidden=[],off=[];
  var minors=boxes.map(function(b){return b.getAttribute("data-dim");}).filter(function(d){return SL_MAJOR.indexOf(d)<0;});
  var P=majorOn?slPresent(minors):null;
  boxes.forEach(function(box){var dim=box.getAttribute("data-dim"),sl=box.closest(".sl"),btn=box.querySelector(".ddbtn");if(!btn)return;
    sl.classList.remove("sl-off","sl-hide");if(btn.getAttribute("data-sl")||btn.hasAttribute("data-sln")){btn.removeAttribute("data-sl");btn.removeAttribute("data-sln");btn.disabled=!dimVals(dim).length;btn.title="";btn.querySelector(".dv").textContent=dimVals(dim).length?btnLabel(dim,S.f[dim]||[]):"No data";}
    if(SL_MAJOR.indexOf(dim)>=0||!P)return;
    var sel=S.f[dim]||[],vals=Object.keys(P[dim]||{}),total=dimVals(dim).filter(Boolean).length;
    if(sel.length){return;}
    if(openPop&&openPop.parentNode===box)return;
    if(vals.length<=1){off.push(DIMS[dim]||dim);btn.disabled=true;btn.setAttribute("data-sl","off");btn.querySelector(".dv").textContent=vals.length?"Only "+(dim==="sku"?vals[0]:optLabel(dim,vals[0])):"None here";
      btn.title="Set by the major slicers: "+(vals.length?"only one value":"no value")+" left under the current selection";sl.classList.add("sl-off");if(!showAll){sl.classList.add("sl-hide");hidden.push(DIMS[dim]||dim);}}
    else if(vals.length<total){btn.setAttribute("data-sln","1");btn.querySelector(".dv").textContent="All · "+vals.length+" of "+total;btn.title=vals.length+" of "+total+" values match the current selection";}});
  SL_LAST={hidden:hidden,off:off};slNote(majorOn,off,showAll);}
function slNote(majorOn,off,showAll){var chips=document.getElementById("chips");if(!chips)return;var n=chips.parentNode.querySelector(".sl-note");
  if(!majorOn||!off.length){if(n)n.remove();return;}
  if(!n){n=document.createElement("div");n.className="sl-note";n.setAttribute("data-html2canvas-ignore","true");chips.parentNode.insertBefore(n,chips);}
  n.innerHTML=(showAll?esc(off.length+" slicer"+(off.length>1?"s":"")+" disabled — one value or none under this selection: "+off.join(", ")+".")+' <button type="button" data-sl="hide">Hide them</button>':
    esc(off.length+" slicer"+(off.length>1?"s":"")+" taken off — one value or none under this selection ("+off.join(", ")+").")+' <button type="button" data-sl="show">Show them</button>');
  n.querySelector("button").addEventListener("click",function(e){lsSet("of_sl_showall",e.target.getAttribute("data-sl")==="show");slApply();});}
var _renderChipsSL=renderChips;renderChips=function(){var r=_renderChipsSL.apply(this,arguments);try{slApply();}catch(e){console.error(e);}return r;};
/* when a dropdown closes, its own box may need its state again */
var _closePopSL=closePop;closePop=function(){var r=_closePopSL.apply(this,arguments);try{if(S.ready)slApply();}catch(e){}return r;};
if(window.__TEST__)window.__SL={last:function(){return SL_LAST;},major:SL_MAJOR};
