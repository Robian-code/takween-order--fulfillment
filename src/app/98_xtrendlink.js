/* ================= v3.0.0 phase 5 · links into the Trend Explorer =================
   Trend, the six dimension pages, the Executive 3D page and the Decision Room end with one button that opens the Trend
   Explorer on the same filters (the dashboard's own S.f, so nothing is copied), grouped the way that page reads. The
   button sits at the end of the page (above the source line), so nothing on the page moves; it is ordinary HTML, so it
   works where the 3D scene cannot run, and screenshots leave it out. This module loads after the Decision Room and
   Executive 3D modules have registered their pages. */
function trxOpenHtml(label,o,cls){return '<div class="tre-open" data-html2canvas-ignore="true"><button type="button" class="'+(cls||"qbtn tre-openbtn")+'" data-trx-open="'+esc(JSON.stringify(o||{}))+'">'+esc(label)+' ↗</button></div>';}
function trxAddOpen(el,label,o,before,cls){if(!el||!can("view")||!S.rows.length||!slice().rows.length)return;var w=document.createElement("div");w.innerHTML=trxOpenHtml(label,o,cls);var n=w.firstChild;
  var at=before&&el.querySelector(before);if(at&&at.parentNode)at.parentNode.insertBefore(n,at);else el.appendChild(n);}
document.addEventListener("click",function(e){var b=e.target&&e.target.closest&&e.target.closest("[data-trx-open]");if(!b||!can("view"))return;var o={};try{o=JSON.parse(b.getAttribute("data-trx-open"))||{};}catch(x){o={};}
  ["grain","g1","g2","met"].forEach(function(k){if(typeof o[k]==="string")TRX[k]=o[k];});if(typeof o.n==="number")TRX.n=o.n;TRX.q="";TRX.pg=0;TRX.hl="";TRX.sk="f";TRX.sd=-1;trxSave();goPage("trendx");});
var _pgTrendTXL=pgTrend;pgTrend=function(el){_pgTrendTXL(el);trxAddOpen(el,"Any grouping by day, week (Sat–Fri) or month: open the Trend Explorer",{g1:"p",g2:"",met:"fulfil"});};
var _pgChannelTXL=pgChannel;pgChannel=function(el){_pgChannelTXL(el);trxAddOpen(el,"Channels over time: open the Trend Explorer",{g1:"ch",g2:"",met:"fulfil"});};
var _pgCategoryTXL=pgCategory;pgCategory=function(el){_pgCategoryTXL(el);trxAddOpen(el,"Categories over time: open the Trend Explorer",{g1:"c",g2:"",met:"fulfil"});};
var _pgSizeTXL=pgSize;pgSize=function(el){_pgSizeTXL(el);trxAddOpen(el,"Sizes over time: open the Trend Explorer",{g1:"s",g2:"",met:"fulfil"});};
var _pgDepotTXL=pgDepot;pgDepot=function(el){_pgDepotTXL(el);trxAddOpen(el,"Depots over time: open the Trend Explorer",{g1:"dp",g2:"",met:"fulfil"});};
var _pgCustomersTXL=pgCustomers;pgCustomers=function(el){_pgCustomersTXL(el);trxAddOpen(el,"Customers over time: open the Trend Explorer",{g1:"bp",g2:"",met:"fulfil"});};
var _pgSkusTXL=pgSkus;pgSkus=function(el){_pgSkusTXL(el);trxAddOpen(el,"SKUs by customer over time: open the Trend Explorer",{g1:"sku",g2:"bp",met:"fulfil"});};
if(EXTRA_PAGES.exec3d){var _pgExec3DTXL=EXTRA_PAGES.exec3d;EXTRA_PAGES.exec3d=function(el){_pgExec3DTXL(el);trxAddOpen(el,"Fulfillment by product, week by week: open the Trend Explorer",{g1:"p",g2:"",met:"fulfil",grain:"week"},".tx-foot","tx-text-button tre-openbtn");};}
if(EXTRA_PAGES.decision){var _pgDecisionTXL=EXTRA_PAGES.decision;EXTRA_PAGES.decision=function(el){_pgDecisionTXL(el);trxAddOpen(el,"Fulfillment by product, week by week: open the Trend Explorer",{g1:"p",g2:"",met:"fulfil",grain:"week"},".nqd-footer");};}
