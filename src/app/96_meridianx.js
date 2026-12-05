/* ================= v3.0.3 · Trade direct (Meridian) on the Channel, Depot and Size pages =================
   The same three populations as the Overall Summary's combined view — Ledgra (observed), Meridian direct (the 1:1 proxy) and
   the combined management figures — one row per channel, depot or product × size group, so the Meridian direct sales show
   in the channel and depot metrics without ever entering the Ledgra matrices, charts or KPIs above them. The figures are
   mtCombined's, worked out per group: the proxy adds its KG to Daily FC, Dispatch and CDP alike and adds no deviation;
   numerators and denominators are added, percentages are never averaged; with a customised or clamped Fulfillment formula
   the combined percentages are not calculated. Under each channel or depot, the Meridian KG by product and size group. */
var MT_NOGRP="(not in the Meridian file)"; /* a row imported before v3.0.3 has no depot or size group */
function mtStd(m){if(!m)return false;var dAF=m.V?m.V.DEV_AF:null,F=m.f||0;return m.fulfil!=null&&dAF!=null&&Math.abs((1-m.fulfil)-Math.min(1,F?dAF/F:0))<0.0005&&!(dAF>F)&&(!(m.cdp>0)||Math.abs(m.cov-m.a/m.cdp)<1e-9);}
function mtStdAny(sl){var m=agg(sl.rows);return sl.rows.length?mtStd(m):!customFormulas();} /* as mtCombined: the workbook formulas, unclamped */
function mtKeyOf(dim){return dim==="ps"?function(r){return r.p+" · "+r.s;}:function(r){return r[dim];};}
function mtMtKeyOf(dim){return dim==="ps"?function(r){var s=mtDim(r,"s");return r.p+" · "+(s==null?MT_NOGRP:s);}:function(r){var v=mtDim(r,dim);return v==null?MT_NOGRP:v;};}
function mtByDim(sl,dim){sl=sl||slice();var L=mtSlice(sl).filter(function(r){return r.ok;}),std=mtStdAny(sl),kI=mtKeyOf(dim),kM=mtMtKeyOf(dim),byV=Object.create(null),px=Object.create(null),sub=Object.create(null);
  var mp=Object.create(null);L.forEach(function(r){mp[r.p]=1;});var IR=dim==="ps"?sl.rows.filter(function(r){return mp[r.p];}):sl.rows; /* by size group: the products with Meridian sales only */
  IR.forEach(function(r){var k=kI(r);(byV[k]||(byV[k]=[])).push(r);});
  L.forEach(function(r){var k=kM(r);px[k]=(px[k]||0)+r.kg;if(dim==="ps")return;var s=mtDim(r,"s"),sk=r.p+" · "+(s==null?MT_NOGRP:s),D=sub[k]||(sub[k]=Object.create(null));D[sk]=(D[sk]||0)+r.kg;});
  var one=function(m,k){var nq=m?{f:m.f||0,a:m.a||0,cdp:m.cdp||0,fulfil:m.fulfil,cov:m.cov}:{f:0,a:0,cdp:0,fulfil:null,cov:null},d=m&&m.V?m.V.DEV_AF||0:0,cb={f:nq.f+k,a:nq.a+k,cdp:nq.cdp+k};
    cb.fulfil=std&&cb.f>0?Math.max(0,1-d/cb.f):null;cb.cov=std&&cb.cdp>0?cb.a/cb.cdp:null;return {nq:nq,px:k,cb:cb};};
  var keys=uniq(Object.keys(byV).concat(Object.keys(px))),G=keys.map(function(k){var R=byV[k],x=one(R?agg(R):null,px[k]||0);x.k=k;
      x.sub=sub[k]?Object.keys(sub[k]).map(function(s){return {k:s,kg:sub[k][s]};}).sort(function(a,b){return b.kg-a.kg||(a.k<b.k?-1:1);}):[];return x;})
    .filter(function(x){return x.nq.f||x.nq.a||x.nq.cdp||x.px;}).sort(function(a,b){return (b.px?1:0)-(a.px?1:0)||b.cb.f-a.cb.f||(a.k<b.k?-1:1);});
  var tot=one(IR.length?agg(IR):null,L.reduce(function(a,r){return a+r.kg;},0));
  return {groups:G,tot:tot,std:std,rows:L.length,st:mtStats(mtSlice(sl)),old:L.filter(function(r){return !r.x3;}).length};}
var MT_DIMLBL={ch:"Channel",dp:"Depot",ps:"Product · size group",rg:"Region"};
function mtByDimHtml(sl,dim){var X=mtByDim(sl,dim),lb=MT_DIMLBL[dim]||dim,kg=function(v){return v==null?"—":fmtKg(v);},pc=function(v,t){return v==null?"—":fmtPct(v,1)+(t||"");};
  if(!X.groups.some(function(x){return x.px;})){return '<div class="note-box mt-empty">No eligible Meridian direct sales in these dates and slicers.'+(X.st.exN?' '+X.st.exN+' Meridian row'+(X.st.exN===1?" is":"s are")+' excluded here ('+esc(fmtKg(X.st.exKg))+' KG) — see the Overall Summary → Trade direct sales.':'')+'</div>'+mtOutsideHtml(sl);}
  var fk=dim==="ps"?null:dim,row=function(x,cls,lab,flt){return '<tr'+(cls?' class="'+cls+'"':'')+(flt?' data-f="'+esc(flt)+'"':'')+'><td style="text-align:left">'+esc(lab)+'</td><td>'+kg(x.nq.f)+'</td><td>'+kg(x.nq.a)+'</td><td>'+pc(x.nq.fulfil)+'</td><td>'+pc(x.nq.cov)+'</td>'+
      '<td><b>'+kg(x.px)+'</b></td><td>'+kg(x.cb.f)+'</td><td>'+kg(x.cb.a)+'</td><td>'+pc(x.cb.fulfil,x.px?" (incl. proxy)":"")+'</td><td>'+pc(x.cb.cov,x.px?" (incl. proxy)":"")+'</td></tr>';},
    subRow=function(s){return '<tr class="mt-sub"><td style="text-align:left">'+esc(s.k)+'</td><td></td><td></td><td></td><td></td><td>'+kg(s.kg)+'</td><td></td><td></td><td></td><td></td></tr>';};
  var body=X.groups.map(function(x){var canF=fk&&x.k!==MT_NOGRP&&x.nq.f+x.nq.a+x.nq.cdp>0;return row(x,canF?"click":"",x.k,canF?fk+"|"+x.k:"")+x.sub.map(subRow).join("");}).join("");
  return '<div class="tblwrap"><table class="mx mt-dim" data-mt-dim="'+esc(dim)+'"><thead><tr><th></th><th colspan="4" style="text-align:center">Ledgra (observed)</th><th style="text-align:center">Meridian direct</th><th colspan="4" style="text-align:center">Combined management (incl. Trade proxy)</th></tr>'+
    '<tr><th style="text-align:left">'+esc(lb)+'</th><th>Daily FC KG</th><th>Dispatch KG</th><th>Daily Fulfillment</th><th>Monthly Fulfillment</th><th>Sales KG (1:1 proxy)</th><th>Daily FC KG</th><th>Dispatch KG</th><th>Daily Fulfillment</th><th>Monthly Fulfillment</th></tr></thead><tbody>'+
    body+row(X.tot,"tot",dim==="ps"?"All products with Meridian sales":"All "+lb.toLowerCase()+"s")+'</tbody></table></div>'+
    '<p class="mt-note">Meridian direct = the eligible Meridian sales KG, a 1:1 reporting proxy (CDP = Daily FC = Dispatch = the sales KG) — modeled, not transaction-verified; it is not in the Ledgra figures, matrices or charts above. Combined Daily Fulfillment = 1 − Ledgra’s deviation ÷ (Ledgra Daily FC + proxy); Combined Monthly Fulfillment = (Dispatch + proxy) ÷ (CDP + proxy).'+
    (X.std?'':' With a customised or clamped Fulfillment formula the combined percentages are not calculated.')+(dim!=="ps"?' Under each '+lb.toLowerCase()+', its Meridian sales KG by product and size group (the file’s HO Size Range).':' Only the products with Meridian sales are listed; the size group is the file’s HO Size Range, read as the workbook’s HO/WR Size.')+
    (X.old?' '+X.old+' Meridian row'+(X.old===1?" was":"s were")+' imported before v3.0.3 and carr'+(X.old===1?"ies":"y")+' no depot or size group (“'+MT_NOGRP+'”): load the same Meridian file again to add them.':'')+'</p>'+mtOutsideHtml(sl);}
function mtDimAppend(el,dim,title){if(!S.mt||!S.mt.rows||!S.mt.rows.length)return;try{var grid=el.querySelector(".grid");if(!grid)return;var sl=slice();
  grid.insertAdjacentHTML("beforeend",visual(12,title,metaFor(sl),mtByDimHtml(sl,dim),note(MT_NOTE)));}catch(e){console.error(e);}}
var _pgChannelMX=pgChannel;pgChannel=function(el){_pgChannelMX(el);mtDimAppend(el,"ch","Trade direct (Meridian) by channel — with Ledgra and combined");};
var _pgDepotMX=pgDepot;pgDepot=function(el){_pgDepotMX(el);mtDimAppend(el,"dp","Trade direct (Meridian) by depot — with Ledgra and combined");};
var _pgSizeMX=pgSize;pgSize=function(el){_pgSizeMX(el);mtDimAppend(el,"ps","Trade direct (Meridian) by product and size group — with Ledgra and combined");};
/* the same tables as sheets of the full Excel report */
function mtByDimSheet(sl,dim){var X=mtByDim(sl,dim),lb=MT_DIMLBL[dim]||dim,n=function(v){return Math.round(v||0)||0;},p=function(v){return v==null||!isFinite(v)?"":v;};
  var out=[["Note: "+MT_NOTE,"","","","","","","","","",""],[lb,"Meridian product · size group","Ledgra Daily FC KG","Ledgra Dispatch KG","Ledgra Daily Fulfillment","Ledgra Monthly Fulfillment","Meridian direct sales KG (1:1 proxy)","Combined Daily FC KG","Combined Dispatch KG","Combined Daily Fulfillment","Combined Monthly Fulfillment"]];
  var line=function(lab,x){out.push([lab,"",n(x.nq.f),n(x.nq.a),p(x.nq.fulfil),p(x.nq.cov),n(x.px),n(x.cb.f),n(x.cb.a),p(x.cb.fulfil),p(x.cb.cov)]);};
  X.groups.forEach(function(x){line(x.k,x);x.sub.forEach(function(s){out.push([x.k,s.k,"","","","",n(s.kg),"","","",""]);});});line("All",X.tot);return out;}
var _extraSheetsMX=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsMX(wb,sl,byDims,add);if(!S.mt||!S.mt.rows||!S.mt.rows.length)return;
  try{add("Meridian by channel",mtByDimSheet(sl,"ch"),[4,5,9,10]);add("Meridian by depot",mtByDimSheet(sl,"dp"),[4,5,9,10]);add("Meridian by size group",mtByDimSheet(sl,"ps"),[4,5,9,10]);}catch(e){console.error(e);}};
if(window.__TEST__&&window.__T2)Object.assign(window.__T2,{mtByDim:function(sl,d){return mtByDim(sl,d);},mtByDimSheet:function(sl,d){return mtByDimSheet(sl,d);},mtDim:function(r,k){return mtDim(r,k);},mtOvMode:function(){return mtOvMode();},
  mtClean:function(o){return mtClean(o);},mtSlice:function(sl){return mtSlice(sl);},trxSrcAvail:function(s,d){return trxSrcAvail(s,d,null);},trMtKey:function(r,d){return trMtKey(r,d);}});
