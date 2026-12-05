/* ================= Source on the pages — TAKWEEN own products, Trade/Imports, and Orvex from both (v1.31) =================
   Shown only when the item master has a Source column (41_source.js). Every figure is the dashboard's own measure on the
   rows of whole products, so Orvex — filled from both sources — is one product with one fulfillment; its TAKWEEN /
   Trade/Imports mix of Daily FC and Dispatch is shown beside it as information, never as a split of the measure.
   · Overview: one card per Source group under the KPI cards — products, Fulfillment, Daily FC, Dispatch, Shortfall.
   · Forecast (orders planning): Monthly FC, CDP, Daily FC, FC accuracy, Bias and Monthly FC ÷ CDP per Source group.
   · v2.0.2: each card states the group's contribution — its share of the Daily FC and of the Dispatch (the groups cover
     every row, so the shares add up to 100 %); and when the data is loaded but no item master Source column is, the
     Overview says so where the cards would be, so the view is never silently absent.
   Descriptive in both angles: these are facts and sizes, with no instruction.                                            */
function srcGrpSub(g){return g==="TAKWEEN"?"TAKWEEN own products":g==="Trade/Imports"?"Trade/Imports products":g===SRC_BOTH?"Both sources — merged into one product":g===SRC_NOT?"No Source for this product's items":g;}
function srcCards(G){if(!G.length)return "";var TF=0,TA=0;G.forEach(function(x){var m=agg(x.rows);TF+=m.f||0;TA+=m.a||0;});
  var X=srcAttr()?filterRows(S.f,"xs"):null; /* v2.4: the group's rows under every slicer but Item source, for "Fulfilled from" */
  return '<div class="src-cards">'+G.map(function(x){var m=agg(x.rows),P=prodsIn(x.rows),both=x.grp.indexOf(" + ")>0,mix=both?srcMixText(x.rows,"a"):"",
      share='<div class="src-share">Contribution: <b>'+(TF>0?esc(fmtPct((m.f||0)/TF,1)):"—")+'</b> of the Daily FC · <b>'+(TA>0?esc(fmtPct((m.a||0)/TA,1)):"—")+'</b> of the Dispatch</div>';
    return '<div class="src-card" data-src="'+esc(x.grp)+'"><div class="src-h"><b>'+esc(x.grp)+'</b><span>'+esc(srcGrpSub(x.grp))+'</span></div>'+
      '<div class="src-p">'+esc(P.join(", "))+'</div><div class="src-k"><span><i>Fulfillment</i><b>'+fmtPct(m.fulfil,1)+'</b></span><span><i>Daily FC</i><b>'+fmtKg(m.f)+'</b></span><span><i>Dispatch</i><b>'+fmtKg(m.a)+'</b></span><span><i>Shortfall</i><b>'+fmtKg(-m.short||0)+'</b></span></div>'+
      share+(mix?'<div class="src-mix">Dispatch by item source: '+esc(mix)+'</div>':'')+(both&&X?srcFromTable(X.filter(function(r){return r.srcg===x.grp;})):'')+'</div>';}).join("")+'</div>';}
/* v2.4: "Fulfilled from" — under a group filled from both sources (Orvex), one row per item Source: the Dispatch of those items and
   its share of the group's Dispatch, their Daily FC and its share, and their Fulfillment. A row sets the Item source slicer. */
function srcItemRows(rows){var by={};rows.forEach(function(r){var k=r.xs||SRC_NOT;(by[k]||(by[k]=[])).push(r);});
  return Object.keys(by).sort(srcCmp).map(function(k){return {k:k,rows:by[k],m:agg(by[k])};}).filter(function(x){return (x.m.f||0)+(x.m.a||0)>0.5;});}
function srcFromTable(rows){var L=srcItemRows(rows),T=agg(rows),tf=T.f||0,ta=T.a||0;if(!L.length)return "";
  return '<div class="src-from-wrap"><table class="src-from"><caption>Fulfilled from — by item source</caption><thead><tr><th>Item source</th><th>Dispatch KG</th><th>Share</th><th>Daily FC KG</th><th>Share</th><th>Fulfillment</th></tr></thead><tbody>'+
    L.map(function(x){var on=(S.f.xs||[]).indexOf(x.k)>=0;return '<tr'+(on?' class="on"':'')+'><td><button type="button" class="src-xs" aria-pressed="'+on+'" data-xs="'+esc(x.k)+'" title="'+(on&&S.f.xs.length===1?'Clears the Item source slicer':'Sets the Item source slicer to '+esc(x.k))+'">'+esc(x.k)+'</button></td><td>'+fmtKg(x.m.a)+'</td><td>'+(ta>0?fmtPct((x.m.a||0)/ta,1):"—")+'</td><td>'+fmtKg(x.m.f)+'</td><td>'+(tf>0?fmtPct((x.m.f||0)/tf,1):"—")+'</td><td>'+fmtPct(x.m.fulfil,1)+'</td></tr>';}).join("")+'</tbody></table></div>';}
/* v2.4: while the Item source slicer is set, every analysis page says what its figures are (descriptive, both angles) */
function srcXsNoteText(){var v=S.f&&S.f.xs;if(!v||!v.length||!srcAttr())return "";
  return "Item source: "+v.join(", ")+". The figures are the Daily FC and the Dispatch of the items with "+(v.length>1?"these Sources":"this Source")+". A forecast on an item of one Source filled with an item of another counts as a shortfall under the first and an oversupply under the second; a product’s own fulfillment, from both sources, is the one without this slicer.";}
var _renderPageXS=renderPage;renderPage=function(k){_renderPageXS(k);if(!S.ready)return;try{var t=srcXsNoteText(),el=document.getElementById("page");if(!t||!el||["data","admin","guide","formulas","sales"].indexOf(S.page)>=0)return;
  var n=document.createElement("div");n.className="note-box xs-note";n.textContent=t;var h=el.querySelector(".pagehead")||el.querySelector(".sumhead")||el.querySelector(".hero"); /* under the page's headline: clear of the corner logo */
  if(h&&h.parentNode)h.parentNode.insertBefore(n,h.nextSibling);else{var lg=el.querySelector(":scope > .corplogo");el.insertBefore(n,lg?lg.nextSibling:el.firstChild);}}catch(e){console.error(e);}};
document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest(".src-xs");if(!b)return;e.preventDefault();var k=b.getAttribute("data-xs");toggleFilter("xs",k);
  var b2=[].filter.call(document.querySelectorAll(".src-xs"),function(y){return y.getAttribute("data-xs")===k;})[0];if(b2)b2.focus({preventScroll:true});}); /* keeps keyboard focus on the row after the re-render */
function srcTitle(sl,G){var T=agg(sl.rows).f||0;if(!G.length||!T)return "Products by source";
  return "Products by source — "+G.map(function(x){return x.grp+" "+fmtPct(agg(x.rows).f/T,0);}).join(", ")+" of the Daily FC";}
/* v2.0.2: the hint when data is loaded but no item master Source column is — compact (no exhibit), in the two angles:
   the Admin reads what to load, management reads what is missing and what the spot shows with it (no instruction) */
function srcHintText(){var what="this spot shows each Source’s products, Fulfillment, Daily FC, Dispatch, Shortfall and contribution (share of the Daily FC and of the Dispatch); Orvex, filled from both sources, stays one product with its mix.";
  return pvA()?"Not available yet — no Source column loaded. Load the item master with its “Source” column (TAKWEEN or Trade/Imports per item) on the Data page; then "+what
    :"Not available yet — the item master’s “Source” column (TAKWEEN or Trade/Imports per item) is not loaded. With it, "+what;}
function srcOverview(el){var sl=slice();if(!sl.rows.length)return;var k=el.querySelector(".kpis")||el.querySelector(".hero")||el.querySelector(".pagehead");if(!k||!k.parentNode)return; // the Dune overview has no KPI row: after its hero
  if(!srcAttr()){var w0=document.createElement("div");w0.className="note-box src-hint";w0.innerHTML='<b>Products by source.</b> '+esc(srcHintText());k.parentNode.insertBefore(w0,k.nextSibling);return;} /* never silently absent */
  var G=srcGroups(sl.rows);
  var w=document.createElement("div");w.innerHTML='<div class="grid src-grid">'+visual(12,srcTitle(sl,G),metaFor(sl),srcCards(G),note("Source comes from the item master. A product's group is the Source of its items: Orvex is filled from TAKWEEN and Trade/Imports, so it is one product with one fulfillment, and its mix is shown beside it. Items with no Source, or not in the item master, do not decide a product's group; they stay in its figures and show as their own share of the mix."))+'</div>';
  k.parentNode.insertBefore(w.firstChild,k.nextSibling);srcExNums(el);}
function srcExNums(el){el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});} // inserted above visuals drawn earlier
function srcPlanTable(sl){var G=srcGroups(sl.rows);if(!G.length)return "";var row=function(a,R,cls){var m=agg(R);return '<tr'+(cls?' class="'+cls+'"':'')+'><td style="text-align:left">'+esc(a)+'</td><td>'+fmtKg(m.m)+'</td><td>'+fmtKg(m.cdp)+'</td><td>'+fmtKg(m.f)+'</td><td>'+fmtPct(m.fcacc,1)+'</td><td>'+fmtSigned(m.bias)+'</td><td>'+(m.udp==null?"—":m.udp.toFixed(2)+"×")+'</td><td>'+fmtPct(m.cov,1)+'</td></tr>';};
  return '<div class="tblwrap"><table class="mx src-plan"><thead><tr><th style="text-align:left">Source</th><th>Monthly FC</th><th>CDP</th><th>Daily FC</th><th>FC accuracy</th><th>Bias</th><th>Monthly FC ÷ CDP</th><th>Dispatch ÷ CDP</th></tr></thead><tbody>'+
    G.map(function(x){return row(x.grp+" — "+prodsIn(x.rows).join(", "),x.rows);}).join("")+row("Total",sl.rows,"tot")+'</tbody></table></div>';}
function srcForecast(el){if(!srcAttr())return;var sl=slice();if(!sl.rows.length)return;var g=el.querySelector(".grid");if(!g)return;
  var w=document.createElement("div");w.innerHTML=visual(12,"Orders planning by source",metaFor(sl),srcPlanTable(sl),note("Monthly FC, CDP and Daily FC of whole products per Source group (Orvex, from both sources, is one product). FC accuracy, Bias and the ratios use the Formulas page."));
  g.insertBefore(w.firstChild,g.firstChild);srcExNums(el);}
var _pgOverviewSRC=pgOverview;pgOverview=function(el){_pgOverviewSRC(el);try{srcOverview(el);}catch(e){console.error(e);}};
var _pgForecastSRC=pgForecast;pgForecast=function(el){_pgForecastSRC(el);try{srcForecast(el);}catch(e){console.error(e);}};
