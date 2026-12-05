/* ================= v3.0.8 · Plan vs Sales — Monthly FC, CDP, Daily FC, Dispatch and Actual Sales side by side =================
   You asked for the workings compared across Dispatch, Daily FC, Monthly FC, CDP and Actual Sales: the dispatch is read
   by depot, while the sales are the depots selling to their customers. Three tables, one page ("Plan vs Sales"):
   1. Product × HO/WR Size × Channel × Month — every source reaches this level once the masters supply the attributes.
   2. Customer — Daily FC and Dispatch by BP code, Sales by customer code, both through the customer master.
   3. Depot — what each depot received (Dispatch) against what it sold to customers (Sales): a NET FLOW, never stock.
   Everything in KG HO/WR (the workbook's Volume; sales converted with the item's yield where the file has no HO quantity,
   as the Sales Executive page does). The page's dates and slicers apply to both; the masters' values are the ones used
   (86_masterwins.js). Read-only: nothing here changes any figure elsewhere. */
var PV_U="ho"; /* v4.2.0: the sales side follows the Volume slicer (vbSU: HO-equivalent KG, or product KG under FP weight) */
/* v3.0.11 (found by the differential bug hunt): the sales side follows the page's Channel, Customer (BP) and customer
   master slicers too. salesView applies the item slicers and the depot and region, but not these: under Channel =
   Processor FS the dispatch side went to 0 while every channel's sales stayed. Channel is matched on the sales channel
   (the masters' value), the customer on its code, a customer master attribute through the customer master. */
function pvSales(rows,f0){var f=f0||S.f,ch=f.ch&&f.ch.length?inSet(f.ch):null,bp=f.bp&&f.bp.length?inSet(f.bp.map(function(v){return typeof cmCode==="function"?cmCode(v):v;})):null,
    ys=(typeof cmUsed==="function"?cmUsed():[]).filter(function(a){return f[a.key]&&f[a.key].length;}).map(function(a){return {i:a.i,o:inSet(f[a.key])};});
  if(!ch&&!bp&&!ys.length)return rows;
  return rows.filter(function(r){if(ch&&!ch[r.ach])return false;var code=r.cu&&r.cu!=="(unknown)"?(typeof cmCode==="function"?cmCode(r.cu):r.cu):"";if(bp&&!bp[code])return false;
    if(ys.length){var it=code&&typeof cmItem==="function"?cmItem(code):null;for(var j=0;j<ys.length;j++){var v=!code?CM_NOCUST:(it?(it[2][ys[j].i]||"(blank)"):CM_NONE);if(!ys[j].o[v])return false;}}return true;});}
function pvYm(d){return d?String(d).slice(0,7):"";}
/* v3.0.16 (independent audit): the sales side ignores the Sales Executive page's own channel / customer pick (S.fx, a
   filter of that page only: it moved Actual Sales here with no sign of it), keeps to the dates the page shows (with no
   dates chosen, sales outside the workbook's dates were counted), and the "all loaded rows" Excel passes its filters (f0). */
function pvData(f0){var sl=f0?slice({f:f0}):slice(),V=salesView({ch:[],cu:[]},f0),inR=function(d){return (!sl.from||d>=sl.from)&&(!sl.to||d<=sl.to);},P={},C={},D={},T={m:0,cdp:0,f:0,a:0,sa:0},noSaleCust=0;
  function cell(o,k,init){return o[k]||(o[k]=init());}
  sl.rows.forEach(function(r){var m=r.m||0,cdp=r.cdp||0,f=r.f||0,a=r.a||0;if(!m&&!cdp&&!f&&!a)return;T.m+=m;T.cdp+=cdp;T.f+=f;T.a+=a;
    var x=cell(P,r.p+"|"+r.s+"|"+r.ch+"|"+pvYm(r.d),function(){return {p:r.p,s:r.s,ch:r.ch,ym:pvYm(r.d),m:0,cdp:0,f:0,a:0,sa:0};});x.m+=m;x.cdp+=cdp;x.f+=f;x.a+=a;
    if((r.k==="f"||r.k==="a")&&r.bp&&r.bp!=="(none)"){var c=cell(C,cmCode(r.bp),function(){return {code:cmCode(r.bp),f:0,a:0,sa:0,ch:r.ch,dp:r.dp};});c.f+=f;c.a+=a;}
    if(r.k==="a"||r.k==="f"){var dd=cell(D,r.dp||"(blank)",function(){return {dp:r.dp||"(blank)",f:0,a:0,sa:0};});dd.f+=f;dd.a+=a;}});
  pvSales(V.sales,f0).forEach(function(r){if(!inR(r.d))return;var q=salesQ(r,typeof vbSU==="function"?vbSU():PV_U)||0;if(!q)return;T.sa+=q;
    var x=cell(P,r.p+"|"+r.s+"|"+r.ach+"|"+pvYm(r.d),function(){return {p:r.p,s:r.s,ch:r.ach,ym:pvYm(r.d),m:0,cdp:0,f:0,a:0,sa:0};});x.sa+=q;
    if(r.cu&&r.cu!=="(unknown)"){var k=cmCode(r.cu),c=cell(C,k,function(){return {code:k,f:0,a:0,sa:0,ch:r.ach,dp:r.dp};});c.sa+=q;if(!c.nm&&r.cun)c.nm=r.cun;}else noSaleCust++;
    var dd=cell(D,r.dp||"(blank)",function(){return {dp:r.dp||"(blank)",f:0,a:0,sa:0};});dd.sa+=q;});
  var nm=function(code){var it=typeof cmItem==="function"?cmItem(code):null;return it&&it[1]?it[1]:"";};
  var prod=Object.keys(P).map(function(k){var x=P[k];x.key=x.p+" · "+x.s+" · "+x.ch+" · "+x.ym;x.da=x.f?x.a/x.f:null;x.sd=x.a?x.sa/x.a:null;return x;});
  var cust=Object.keys(C).map(function(k){var x=C[k];x.nm=nm(k)||x.nm||"";x.sd=x.a?x.sa/x.a:null;x.gap=x.a-x.sa;return x;});
  var dep=Object.keys(D).map(function(k){var x=D[k];x.flow=x.a-x.sa;x.sd=x.a?x.sa/x.a:null;return x;});
  return {sl:sl,V:V,T:T,prod:prod,cust:cust,dep:dep,noSaleCust:noSaleCust,hasSales:V.sales.length>0};}
function pvPct(v){return v==null||!isFinite(v)?"—":fmtPct(v,1);}
function pvFlow(v){var t=fmtKg(v);return v<-0.5?'<span style="color:var(--bad)">'+t+'</span>':t;}
function pgPlanVs(el){var sl=slice();if(!sl.rows.length&&!S.sales.length)return noData(el,"Plan vs Sales");
  var Z=pvData(),T=Z.T,tile=function(l,v){return '<div class="tr-k"><div class="tr-l">'+esc(l)+'</div><div class="tr-v">'+v+'</div></div>';};
  var head='<div class="tr-tiles pv-tiles">'+tile("Monthly FC",fmtKg(T.m))+tile("CDP",fmtKg(T.cdp))+tile("Daily FC",fmtKg(T.f))+tile("Dispatch",fmtKg(T.a))+tile("Actual Sales",Z.hasSales?fmtKg(T.sa):"—")+tile("Sales ÷ Dispatch",Z.hasSales?pvPct(T.a?T.sa/T.a:null):"—")+'</div>'+
    '<div class="vnote">'+(typeof vbSU==="function"&&vbSU()==="product"?"All in FP weight KG (the Volume slicer): the workbook’s Weight, or Volume × the item’s yield where a line has none. Sales in product KG; sales without one are converted with the item’s yield, as on the Sales Executive page.":"All in KG HO/WR. Sales without an HO quantity are converted with the item\'s yield, as on the Sales Executive page.")+' The masters\' Product, Size, Channel and Depot are used for both sides, and every slicer applies to both (Channel and Customer by the sales channel and customer code).'+
    (Z.hasSales?'':' <b>No Actual Sales loaded</b> — load your sales file on the Data page to fill the Sales columns.')+(Z.noSaleCust?' '+fmtKg(Z.noSaleCust)+' sales lines have no customer and appear only in the product and depot tables.':'')+'</div>';
  el.innerHTML=pageHead("Plan vs Sales",sl)+'<div class="grid">'+
    visual(12,"Plan, dispatch and sales — totals",metaFor(sl),head,"")+
    visual(12,"1 · Product × HO/WR Size × Channel × Month",metaFor(sl),'<div id="pvP"></div>',note("Monthly FC, CDP, Daily FC and Dispatch from the workbook; Actual Sales from the sales file. Click a column to sort."))+
    visual(12,"2 · Customer",metaFor(sl),'<div id="pvC"></div>',note("Daily FC and Dispatch by BP code, Sales by customer code — the same code in the customer master. Name, channel and depot from the customer master."))+
    visual(12,"3 · Depot — dispatched vs sold",metaFor(sl),'<div id="pvD"></div>',note("NET FLOW = what the depot received (Dispatch) minus what it sold to its customers (Sales). It is a flow over the dates chosen, not stock."))+'</div>';
  var kg=function(v){return fmtKg(v);},sa=function(v){return Z.hasSales?fmtKg(v):"—";};
  tableComp(document.getElementById("pvP"),"pvP",[{key:"p",label:"Product",search:1},{key:"s",label:"HO/WR Size",search:1},{key:"ch",label:"Channel",search:1},{key:"ym",label:"Month",search:1},
    {key:"m",label:"Monthly FC",fmt:kg},{key:"cdp",label:"CDP",fmt:kg},{key:"f",label:"Daily FC",fmt:kg},{key:"a",label:"Dispatch",fmt:kg},{key:"sa",label:"Actual Sales",fmt:sa},{key:"da",label:"Dispatch ÷ Daily FC",fmt:pvPct},{key:"sd",label:"Sales ÷ Dispatch",fmt:pvPct}],Z.prod,{sort:"a",filterOf:function(r){return "p|"+r.p;}});
  tableComp(document.getElementById("pvC"),"pvC",[{key:"code",label:"Customer",search:1},{key:"nm",label:"Name",search:1,left:1},{key:"ch",label:"Channel",search:1},{key:"dp",label:"Depot",search:1},
    {key:"f",label:"Daily FC",fmt:kg},{key:"a",label:"Dispatch",fmt:kg},{key:"sa",label:"Actual Sales",fmt:sa},{key:"sd",label:"Sales ÷ Dispatch",fmt:pvPct},{key:"gap",label:"Dispatch − Sales",fmt:pvFlow}],Z.cust,{sort:"a",filterOf:function(r){return "bp|"+r.code;}});
  tableComp(document.getElementById("pvD"),"pvD",[{key:"dp",label:"Depot",search:1},{key:"f",label:"Daily FC",fmt:kg},{key:"a",label:"Dispatched (received)",fmt:kg},{key:"sa",label:"Sold to customers",fmt:sa},{key:"sd",label:"Sold ÷ received",fmt:pvPct},{key:"flow",label:"NET FLOW (received − sold)",fmt:pvFlow}],Z.dep,{sort:"a",filterOf:function(r){return "dp|"+r.dp;}});}
EXTRA_PAGES.planvs=pgPlanVs;TPL.planvs="titleonly";
(function(){var tabs=document.getElementById("tabs"),after=tabs&&tabs.querySelector('[data-page="sales"]');if(!tabs||tabs.querySelector('[data-page="planvs"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","planvs");b.textContent="Plan vs Sales";
  if(after&&after.nextSibling)tabs.insertBefore(b,after.nextSibling);else tabs.appendChild(b);})();
/* the full Excel report: the three tables */
function pvSheets(f0){var Z=pvData(f0),P=[["Product","HO/WR Size","Channel","Month","Monthly FC","CDP","Daily FC","Dispatch","Actual Sales","Dispatch ÷ Daily FC","Sales ÷ Dispatch"]],C=[["Customer","Name","Channel","Depot","Daily FC","Dispatch","Actual Sales","Sales ÷ Dispatch","Dispatch − Sales"]],D=[["Depot","Daily FC","Dispatched (received)","Sold to customers","Sold ÷ received","NET FLOW (received − sold)"]];
  Z.prod.sort(function(a,b){return b.a-a.a;}).forEach(function(x){P.push([x.p,x.s,x.ch,x.ym,x.m,x.cdp,x.f,x.a,x.sa,x.da,x.sd]);});
  Z.cust.sort(function(a,b){return b.a-a.a;}).forEach(function(x){C.push([x.code,x.nm,x.ch,x.dp,x.f,x.a,x.sa,x.sd,x.gap]);});
  Z.dep.sort(function(a,b){return b.a-a.a;}).forEach(function(x){D.push([x.dp,x.f,x.a,x.sa,x.sd,x.flow]);});return {P:P,C:C,D:D};}
var _extraSheetsPV=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsPV(wb,sl,byDims,add);try{if(sl&&sl.rows&&sl.rows.length){var X=pvSheets(sl._f||null);add("Plan vs Sales — product",X.P);add("Plan vs Sales — customer",X.C);add("Plan vs Sales — depot",X.D);}}catch(e){console.error(e);}};
if(window.__TEST__)window.__PV={data:function(){var Z=pvData();return {T:Z.T,prod:Z.prod,cust:Z.cust,dep:Z.dep,noSaleCust:Z.noSaleCust};}};
