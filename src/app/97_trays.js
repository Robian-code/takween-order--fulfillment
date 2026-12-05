/* ================= v3.0.7 · trays at SKU level, Consumer Packs first =================
   You asked for the SKU level, especially the Consumer Packs, to read the finished-product weight and divide it by the
   item master's "Packing" to give the number of trays.
   - Trays of a line = its finished-product weight (the workbook's Weight column) ÷ the item master's Packing for its item
     (read as KG per tray: 0.45 for a 450 g tray; a value written "450 g" is read as 0.45). A line with no Weight uses
     Volume × the item's dispatch yield, as the Dispatch Data view does, and is counted in the note.
   - Per SKU: Daily FC trays, Dispatch trays and Dispatch − Daily FC, beside the KG columns of the SKU table; a SKU with no
     usable Packing (not in the item master, the cell blank, 0 or text) shows "—" and is counted.
   - A "Consumer Pack trays" panel at the top of the SKUs page, a choice "All SKUs / Consumer Pack only" for the table
     (remembered in this browser), and a sheet "SKU trays" in the full Excel report.
   Nothing else changes: the KG measures, the KPIs, the Pareto and the lists above the table read as before. */
var TR_CP="Consumer Pack",TR_LAST=null;
/* the item master column holding the weight of ONE tray, in KG.
   v3.0.12 (you found it): your item master has "Packs" (column Z) = one tray, e.g. 0.3 for a 4×300 g item, and "Packing"
   (column T) = the whole pack or carton, e.g. 1.2. Dividing by Packing gave cartons — a quarter of the trays for a 4×300 g
   item. So "Packs" is read first; "Packing" only when a master has no "Packs" column (and the panel says so). Never
   "Packing Type" or "Packing convertion remarks". */
function trFind(re){if(!S.im||!S.im.attrs)return null;for(var i=0;i<S.im.attrs.length;i++){if(re.test(String(S.im.attrs[i].label)))return S.im.attrs[i];}return null;}
function trPackAttr(){return trFind(/^\s*packs\s*(\(\s*kgs?\s*\))?\s*$/i)||trFind(/^\s*packing\s*(\(\s*kgs?\s*\))?\s*$/i);}
function trPackName(){var A=trPackAttr();return A?String(A.label).trim():"Packs";}
function trPackIsCarton(){var A=trPackAttr();return !!A&&/^\s*packing/i.test(A.label);}
/* a Packing cell → KG per tray, or null: 0.45 · "0.45" · "0,45" · "0.45 kg" · "450 g" · "450g" */
function trPackVal(v){if(v==null)return null;var s=String(v).trim().replace(/(\d),(\d)/,"$1.$2");if(!s)return null;
  var m=/^(\d+(?:\.\d+)?)\s*(kgs?|g|gm|gms|gr|grams?)?\.?$/i.exec(s);if(!m)return null;var n=parseFloat(m[1]);if(!(n>0)||!isFinite(n))return null;
  if(m[2]&&/^g/i.test(m[2]))n=n/1000;return n;}
function trCpOnly(){return lsGet("of_sku_cp",false)===true;}
/* v4.5.0 · the weight of ONE tray of a line's item, for every page that shows trays: the grams you set in the cleaning
   tool's "Tray weights" tab (S.mclean.tray: item code → grams) come first; without one, the item master's column as before.
   {kg, g, src: "set" | "im" | null, raw, inIm}. Read through an own-key test: the codes come from the user's files. */
function trSet(code){var t=S.mclean&&S.mclean.tray;if(!t||!code)return null;var k=imCode(code);if(!Object.prototype.hasOwnProperty.call(t,k))return null;var g=+t[k];return g>0&&isFinite(g)?g:null;}
function trAnySet(){var t=S.mclean&&S.mclean.tray;if(!t)return false;for(var k in t){if(Object.prototype.hasOwnProperty.call(t,k)&&+t[k]>0)return true;}return false;}
function trPack(r,A){if(A===undefined)A=trPackAttr();var g=r?trSet(r.sku):null;if(g)return {kg:g/1000,g:g,src:"set",raw:g+" g (your grams)",inIm:null};
  var L=A&&r?imLookup(r):null,raw=L?L.it[2][A.i]:"",kg=L?trPackVal(raw):null;return {kg:kg,g:kg?kg*1000:null,src:kg?"im":null,raw:raw,inIm:!!L};}
/* one SKU's trays from its rows (Daily FC = k "f", Dispatch = k "a") */
function trOf(rows,A){var r0=rows[0],P=r0?trPack(r0,A):{kg:null,src:null,raw:"",inIm:false},pk=P.kg,o={pack:pk,inIm:P.src==="set"?true:!!P.inIm,raw:P.raw,src:P.src,wf:0,wa:0,fb:0};
  for(var i=0;i<rows.length;i++){var r=rows[i];if(r.k!=="f"&&r.k!=="a")continue;var w=(typeof r.w==="number"&&isFinite(r.w))?r.w:null;if(w==null){w=(r.v||0)*yieldFor(r);o.fb++;}
    if(r.k==="f")o.wf+=w;else o.wa+=w;}
  o.tf=pk?o.wf/pk:null;o.ta=pk?o.wa/pk:null;o.td=pk?o.ta-o.tf:null;return o;}
function trF(v){return v==null?'<span class="vnote" style="margin:0">—</span>':fmtKg(v);}
function trDF(v){if(v==null)return '<span class="vnote" style="margin:0">—</span>';var t=fmtKg(v);return v<-0.5?'<span style="color:var(--bad)">'+t+'</span>':t;}
function trPF(v,r){if(v!=null&&r&&r._src==="set")return '<span title="Your grams per tray, set in the Master cleaning tool (Data page): '+esc(String(Math.round(v*10000)/10))+' g">'+String(Math.round(v*1000)/1000)+'</span>';return v==null?'<span class="vnote" style="margin:0" title="'+esc(r&&r._raw?trPackName()+" in the item master: "+r._raw:"No tray weight for this item")+'">—</span>':String(Math.round(v*1000)/1000);}
/* every SKU of the slice with its trays (for the panel, the table and Excel) */
function trRows(g){var A=trPackAttr(),out=[];g.forEach(function(x){var t=trOf(x.rows,A),r0=x.rows[0];
    out.push({sku:x.sku,desc:S.skuDesc[x.sku]||"",p:r0.p,s:r0.s,c:r0.c,pack:t.pack,_raw:t.raw,_src:t.src,_inIm:t.inIm,wf:t.wf,wa:t.wa,tf:t.tf,ta:t.ta,td:t.td,_fb:t.fb});});
  return {A:A,rows:out};}
var _skuListTR=skuList;skuList=function(list,g,sl){list=_skuListTR(list,g,sl);var Z=trRows(g),by={};Z.rows.forEach(function(t){by[t.sku]=t;});TR_LAST=Z;
  list.forEach(function(it){var t=by[it.sku];if(!t)return;it.pack=t.pack;it._raw=t._raw;it._src=t._src;it.tf=t.tf;it.ta=t.ta;it.td=t.td;});
  return trCpOnly()?list.filter(function(x){return x.c===TR_CP;}):list;};
var _skuColsTR=skuCols;skuCols=function(cols){cols=_skuColsTR(cols);
  return cols.concat([{key:"pack",label:"KG per tray",fmt:trPF},{key:"tf",label:"Daily FC trays",fmt:trF},{key:"ta",label:"Dispatch trays",fmt:trF},{key:"td",label:"Trays: Dispatch − Daily FC",fmt:trDF}]);};
/* the Consumer Pack panel, the table choice and the note */
function trSummary(Z){var cp=Z.rows.filter(function(r){return r.c===TR_CP;}),wp=cp.filter(function(r){return r.pack;}),o={n:cp.length,withPack:wp.length,tf:0,ta:0,fb:0,big:0,mine:cp.filter(function(r){return r._src==="set";}).length};
  wp.forEach(function(r){o.tf+=r.tf;o.ta+=r.ta;});cp.forEach(function(r){o.fb+=r._fb;if(r.pack&&r.pack>25&&r._src!=="set")o.big++;});o.td=o.ta-o.tf;return o;}
function trPanelHtml(Z){var A=Z.A,cpOnly=trCpOnly();
  var ctl='<div class="frow tr-ctl" data-html2canvas-ignore="true"><div class="fld"><label>SKU table</label>'+anSeg("skucp",[["all","All SKUs"],["cp","Consumer Pack only"]],cpOnly?"cp":"all")+'</div></div>';
  var mine=trAnySet(),TWH='Set the grams per tray of a Consumer Pack SKU on the Data page: Masters &amp; cleaning → Master cleaning tool → Tray weights.';
  if(!S.im&&!mine)return ctl+'<div class="note-box">Load an <b>item master</b> with a <b>Packs</b> column (KG per tray) on the Data page to see trays: finished-product weight ÷ Packs. Or: '+TWH+'</div>';
  if(!A&&!mine)return ctl+'<div class="note-box">Your item master has no column named <b>Packs</b> (KG per tray) or <b>Packing</b>, so trays can\'t be worked out. (Packing Type is a description, not a weight.) Or: '+TWH+'</div>';
  var o=trSummary(Z);if(!o.n)return ctl+'<div class="note-box">No Consumer Pack SKUs in this selection.</div>';
  var tile=function(l,v,cls){return '<div class="tr-k"><div class="tr-l">'+esc(l)+'</div><div class="tr-v'+(cls?" "+cls:"")+'">'+v+'</div></div>';};
  return ctl+'<div class="tr-tiles">'+tile("Daily FC trays",fmtKg(o.tf))+tile("Dispatch trays",fmtKg(o.ta))+tile("Dispatch − Daily FC",fmtKg(o.td),o.td<-0.5?"bad":"")+
    tile("Consumer Pack SKUs with a tray weight",o.withPack+" of "+o.n)+'</div>'+
    '<div class="vnote">'+(A?'Trays = finished-product weight (KG) ÷ the item master\'s “'+esc(trPackName())+'” (KG per tray, e.g. 0.3 for a 300 g tray, so 12 KG = 40 trays). ':'Trays = finished-product KG × 1,000 ÷ the grams per tray you set (40 KG at 400 g a tray = 100 trays). No item master column gives a tray weight, so a SKU with no grams shows “—”. ')+
    (trPackIsCarton()?'<span class="warnline">This item master has no “Packs” column, so “'+esc(trPackName())+'” is used: if it is the weight of a whole pack of several trays (e.g. 1.2 for 4×300 g), these figures are packs, not trays.</span> ':'')+
    (o.withPack<o.n?'<b>'+(o.n-o.withPack)+' Consumer Pack SKU'+(o.n-o.withPack>1?'s have':' has')+' no usable tray weight</b> (shown “—”, not in these totals). ':'')+
    (o.fb?o.fb.toLocaleString("en-US")+' line'+(o.fb>1?'s':'')+' had no Weight and used Volume × the item\'s yield. ':'')+
    (o.big?'<span class="warnline">'+o.big+' Consumer Pack SKU'+(o.big>1?'s have':' has')+' a tray weight over 25 — check it is KG per tray, not grams.</span>':'')+
    (o.mine?' <b>'+o.mine+' Consumer Pack SKU'+(o.mine>1?'s use':' uses')+' the grams per tray you set</b> (finished-product KG × 1,000 ÷ your grams).':'')+' '+TWH+'</div>';}
var _pgSkusTR=pgSkus;pgSkus=function(el){_pgSkusTR(el);if(!TR_LAST)return;var grid=el.querySelector(".grid");if(!grid)return;
  var d=document.createElement("div");d.innerHTML=visual(12,"Consumer Pack trays",metaFor(slice()),'<div id="trPanel">'+trPanelHtml(TR_LAST)+'</div>',"");
  grid.insertBefore(d.firstChild,grid.firstChild);
  el.querySelectorAll('[data-anseg="skucp"]').forEach(function(b){b.addEventListener("click",function(){lsSet("of_sku_cp",b.getAttribute("data-v")==="cp");pgSkus(el);});});};
/* the full Excel report: one sheet "SKU trays", every SKU of the slice */
function trSheet(sl){var g=groupBy(sl.rows,["sku"]),Z=trRows(g);
  var mine=Z.rows.some(function(r){return r._src==="set";}); /* v4.5.0: with your grams in use, the heading says so and a last column names where each tray weight comes from */
  var aoa=[["SKU","Description","Product","Category","HO/WR Size",mine?"KG per tray (your grams, else item master “"+trPackName()+"”)":"KG per tray (item master “"+trPackName()+"”)","Daily FC weight (KG)","Dispatch weight (KG)","Daily FC trays","Dispatch trays","Trays: Dispatch − Daily FC"].concat(mine?["Tray weight from"]:[])];
  Z.rows.sort(function(a,b){return (a.c===TR_CP?0:1)-(b.c===TR_CP?0:1)||(b.wa-a.wa);}).forEach(function(r){aoa.push([r.sku,r.desc,r.p,r.c,r.s,r.pack,r.wf,r.wa,r.tf,r.ta,r.td].concat(mine?[r._src==="set"?"your grams":r._src==="im"?"item master":""]:[]));});
  return aoa;}
var _extraSheetsTR=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsTR(wb,sl,byDims,add);try{if(sl&&sl.rows&&sl.rows.length)add("SKU trays",trSheet(sl));}catch(e){console.error(e);}};
if(window.__TEST__)window.__TRAY={pack:function(r){return trPack(r);},set:trSet,packVal:trPackVal,attr:function(){var a=trPackAttr();return a?a.label:null;},rows:function(){return trRows(groupBy(slice().rows,["sku"])).rows;},sheet:function(){return trSheet(slice());}};
