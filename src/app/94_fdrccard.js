/* ================= The reason-code card — a click on a reason code of the delta panel (v1.32) =================
   What the code means; its % of the Daily FC, its share of the delta and of its side; the KG and the order lines behind it;
   how much of it was set by hand in the stand-up order list (confirmed) and how much is suggested from the order's 360°
   group (inferred); where its KG sits — customers, products, categories, HO/WR Sizes, SKUs, channels, depots, regions —
   and its order lines. The corrective action shows in the Admin angle only (94_persp.js); management reads the facts.
   Every figure is fdCalc's own, with the % and KG rounded as in the panel's table (fdRcShown), so the card always agrees
   with the row that opened it. Oversupply has no order behind it: its card says where the KG sits at the grain.          */
var RCC_DESC={transport:"Stock was ready but the load did not go: a transport booking or a truck delay.",notavail:"Not in stock when the order was loaded.",qc:"Held until quality control releases the stock.",notprod:"Not produced in time for the order.",
  qualchg:"Sent in another quality than ordered.",sizechg:"Sent as another size than ordered.",catchg:"Sent as another category than ordered.",notdisp:"Ordered but not dispatched within the dates — the backlog.",
  dispdelay:"Dispatched, but after the order's day (timing).",other:"None of the listed reasons fits; set by hand in the stand-up order list.",ushort:"Shortfall the matching cannot trace to an order line at this grain.",
  floor:"Dispatched with no Daily FC line behind it: floor balance cleared to customers, or an off-forecast order — a spot sale from stock, a backlog order released after production and QC, or a VAP / special B2B order (common for frozen VAP to B2B customers).",size_in:"Sent in place of an ordered size — the other half of a size substitution.",cat_in:"Sent in place of an ordered category.",
  quality_in:"Sent in place of an ordered quality.",chan_in:"Booked under another channel than the order's.",earlier:"Dispatched in the dates for an order of an earlier day.",uover:"Oversupply the matching cannot trace at this grain."};
var RCC_OV_ACT={floor:"over",size_in:"size",cat_in:"cat",quality_in:"quality",earlier:"late"};
function rccDesc(x){return RCC_DESC[x.k]||(x.side==="short"&&suCodeName(x.k)?"A code added by hand: "+suCodeName(x.k)+".":"");}
function rccAct(x){if(x.k==="ushort"||x.k==="uover")return "Check the item master and the customer codes for this part: the matching could not place it, so no action is suggested.";
  if(x.side==="over"){var c=RCC_OV_ACT[x.k];return c&&RC_ACT[c]?RC_ACT[c]:"";}var t=suRcPri(x.k);return t?t.charAt(0).toUpperCase()+t.slice(1)+".":"";}
/* the card's figures: shown % and KG as in the table, then the KG of the code by each angle and its order lines */
function rccData(D,X,i){var x=D.rc[i];if(!x)return null;var RS=fdRcShown(D,X),side=x.side==="short"?X.shKg:X.ovKg,A={};
  var add=function(d,k,kg){if(k==null||k==="")k="(blank)";var o=A[d]||(A[d]={});o[k]=(o[k]||0)+kg;};
  if(x.side==="short"&&x.ol.length)x.ol.forEach(function(l){var o=l.o;add("bp",o.cust||rcCustName(o._bp),l.kg);add("p",o.p,l.kg);add("c",o.c,l.kg);add("s",o.s||o._s,l.kg);add("sku",o.sku||o._sku,l.kg);add("ch",o._ch,l.kg);add("dp",o._dp,l.kg);add("rg",o._rg,l.kg);});
  else{var on=["p","c","s","ch","dp"].filter(function(d){return x.ats.some(function(a){return a[0][d];});});x.ats.forEach(function(a){on.forEach(function(d){add(d,a[0][d],a[1]);});});} // an angle the grain fills: blanks count as "(blank)", so its shares add up to 100 %
  var lines=x.ol.map(function(l){var o=l.o;return {o:o,d:o._d||o.d,cust:o.cust||rcCustName(o._bp),p:o.p,s:o.s||o._s||"",sku:o.sku||o._sku||"",ch:o._ch||"",dp:o._dp||"",ord:o._ord!=null?o._ord:o.ord,kg:l.kg,hand:!o._sug};}).sort(function(a,b){return b.kg-a.kg;});
  return {x:x,name:fdRcName(x),fam:x.fam?suRcFamName(x.fam):"",pt:RS.pt[i],kg:RS.kg[i],share:X.tKg?RS.kg[i]/X.tKg:null,tKg:X.tKg,sideShare:side?x.kg/side:null,n:x.n,hand:x.side==="short"&&x.k!=="ushort"?(x.kg?x.hand/x.kg:0):null,
    by:A,lines:lines,sumLines:sum(lines,function(l){return l.kg;}),desc:rccDesc(x),act:rccAct(x)};}
var RCC_DIMS=[["bp","Customers"],["p","Products"],["c","Categories"],["s","HO/WR Sizes"],["sku","SKUs"],["ch","Channels"],["dp","Depots"],["rg","Regions"]];
function rccTop(o,tot){return Object.keys(o).map(function(k){return [k,o[k]];}).sort(function(a,b){return b[1]-a[1];}).slice(0,5).map(function(e){return '<li><span>'+esc(e[0])+'</span><b>'+fmtKg(e[1])+'</b><i>'+fmtPct(tot?e[1]/tot:null,0)+'</i></li>';}).join("");}
function rccBody(Z){var x=Z.x,tot=x.kg,k=function(l,v,s){return '<span><i>'+esc(l)+'</i><b>'+v+'</b>'+(s?'<small>'+esc(s)+'</small>':'')+'</span>';};
  var conf=Z.hand==null?k("Confirmed","rule",x.side==="short"?"unexplained by the matching":"from the matching rules"):k("Confirmed / inferred",fmtPct(Z.hand,0)+" / "+fmtPct(1-Z.hand,0),"set by hand / suggested from the 360° group");
  var head='<div class="rcc-k">'+k("% of the Daily FC",fdN(Z.pt),"its KG ÷ the Daily FC")+k("Share of the delta",fmtPct(Z.share,0),"of the "+fmtKg(Z.tKg)+" KG delta")+k("Share of the "+(x.side==="short"?"shortfall":"oversupply"),fmtPct(Z.sideShare,0),"")+k("KG",fmtKg(Z.kg),"")+k("Order lines",x.side==="short"&&x.k!=="ushort"?String(Z.n):"—",x.side==="short"?"the source records":"no order behind it")+conf+'</div>';
  var desc='<p class="rcc-d">'+esc((x.side==="short"?"Shortfall":"Oversupply")+(Z.fam?" · "+Z.fam:"")+" — ")+esc(Z.desc||"")+'</p>'+(Z.act?pv('<p class="rcc-act"><b>Corrective action:</b> '+esc(Z.act)+'</p>',''):'');
  var dims=RCC_DIMS.filter(function(d){var o=Z.by[d[0]],K=o?Object.keys(o):[];return K.length&&!(K.length===1&&K[0]==="(blank)");}),grid=dims.length?'<div class="rcc-g">'+dims.map(function(d){return '<div><h5>'+esc(d[1])+'</h5><ol>'+rccTop(Z.by[d[0]],tot)+'</ol></div>';}).join("")+'</div>':'';
  var L=Z.lines,shown=L.slice(0,100),tbl=L.length?'<h5 class="rcc-lh">Order lines — '+L.length+(L.length>100?", the 100 largest shown":"")+'</h5><div class="tblwrap rcc-lines"><table class="mx"><thead><tr><th>Date</th><th style="text-align:left">Customer</th><th style="text-align:left">Product</th><th>HO/WR Size</th><th style="text-align:left">SKU</th><th style="text-align:left">Channel · depot</th><th>Ordered KG</th><th>KG of the code</th><th>Code</th></tr></thead><tbody>'+
    shown.map(function(l,i){return '<tr class="click" data-rcl="'+i+'" tabindex="0" title="Open its match trace: source rows, matching steps, confidence"><td>'+esc(dLabel(l.d))+'</td><td style="text-align:left">'+esc(l.cust)+'</td><td style="text-align:left">'+esc(l.p)+'</td><td>'+esc(l.s)+'</td><td style="text-align:left">'+esc(l.sku)+'</td><td style="text-align:left">'+esc([l.ch,l.dp].filter(Boolean).join(" · "))+'</td><td>'+fmtKg(l.ord)+'</td><td><b>'+fmtKg(l.kg)+'</b></td><td>'+(l.hand?"set by hand":'<span class="dk-small">suggested</span>')+'</td></tr>';}).join("")+
    '</tbody></table></div><p class="vnote">The order lines add up to '+fmtKg(Z.sumLines)+' KG of the code’s '+fmtKg(Z.kg)+' KG; a line short at the grain shares its gap with the other causes there, in proportion.</p>':'';
  return '<div class="rcc">'+head+desc+grid+tbl+'</div>';}
function rccOpen(i){var sl=slice();if(!sl.rows.length)return;var D=fdCalc(sl),X=fdShown(D),Z=rccData(D,X,i);if(!Z)return;
  modal("Reason code — "+Z.name,rccBody(Z),[{label:"Close",pri:true}]);var m=document.querySelector("#modalRoot .modal");if(!m)return;m.classList.add("rcc-m");var body=m.querySelector(".mbody"),card=body.innerHTML;
  // an order line opens its match trace in the same dialog (98_audit.js); Back returns to the card
  var go=function(e){var b=e.target.closest("[data-rcc-back]");if(b){body.innerHTML=card;return;}var tr=e.target.closest("[data-rcl]"),l=tr?Z.lines[+tr.getAttribute("data-rcl")]:null;if(!l||!l.o||!l.o._f)return;
    body.innerHTML='<button type="button" class="btn ghost" data-rcc-back>← Back to the card</button>'+auTrace(l.o._f,l.o);var bk=body.querySelector("[data-rcc-back]");if(bk)bk.focus();};
  body.addEventListener("click",go);body.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target.closest("[data-rcl]")){e.preventDefault();go(e);}});}
function rccWire(el){var t=el.querySelector(".fd table.fd-tbl");if(!t||t._rcc)return;t._rcc=1;
  t.addEventListener("click",function(e){var r=e.target.closest("[data-fdrc]");if(r)rccOpen(+r.getAttribute("data-fdrc"));});
  t.addEventListener("keydown",function(e){if(e.key!=="Enter"&&e.key!==" ")return;var r=e.target.closest("[data-fdrc]");if(r){e.preventDefault();rccOpen(+r.getAttribute("data-fdrc"));}});}
var _fdMountRCC=fdMount;fdMount=function(el,where){_fdMountRCC(el,where);try{rccWire(el);}catch(e){console.error(e);}};
