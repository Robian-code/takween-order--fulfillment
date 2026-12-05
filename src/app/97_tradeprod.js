/* v5.1.0 · Trade products — your request of 3 Dec 2026: "Add the option to see the trade products on the dashboard".
   A page of its own for the Meridian Trade direct sales: the supplier-direct Trade/Imports products (Celtra, Varnia…) that never
   pass through TAKWEEN's Dispatch. It reads the same eligible rows and the same slicer rule as the Overall Summary (mtSlice: the
   page's dates and the slicers a Meridian row carries; any other slicer leaves them all out, and the page says so). Never part
   of Dispatch, Daily FC, CDP or any KPI. An option on the page adds a compact Trade card to the Overview (per browser). */
var TP_OV_KEY="of_tp_ov";
function tpOnOv(){return lsGet(TP_OV_KEY,"0")==="1";}
function tpHas(){return !!(S.mt&&S.mt.rows&&S.mt.rows.length);}
/* the eligible lines under the page, and their sums by a field: net (credits netted), gross and credits (as a positive KG) */
function tpData(sl){sl=sl||slice();var L=mtSlice(sl),st=mtStats(L),ok=L.filter(function(r){return r.ok;}),names=Object.create(null),last="";
  ok.forEach(function(r){if(r.bp&&r.cust&&!names[r.bp])names[r.bp]=r.cust;if(r.d&&r.d>last)last=r.d;});
  var by=function(key){var m=Object.create(null);ok.forEach(function(r){var k=r[key]||"(blank)",g=m[k]||(m[k]={k:k,net:0,gross:0,cr:0,n:0,ncr:0,cu:Object.create(null),ps:Object.create(null)});
      g.net+=r.kg;if(r.kg<0){g.cr-=r.kg;g.ncr++;}else g.gross+=r.kg;g.n++;if(r.bp)g.cu[r.bp]=1;g.ps[r.p]=1;});
    return Object.keys(m).map(function(k){var g=m[k];g.nc=Object.keys(g.cu).length;g.np=Object.keys(g.ps).length;delete g.cu;delete g.ps;return g;})
      .sort(function(a,b){return b.net-a.net||(a.k<b.k?-1:1);});};
  var cust=Object.create(null);ok.forEach(function(r){if(r.bp)cust[r.bp]=1;});
  return {sl:sl,L:L,st:st,ok:ok,last:last,nCust:Object.keys(cust).length,names:names,blocked:mtBlocked(),
    byP:by("p"),byM:by("ym").sort(function(a,b){return a.k<b.k?-1:1;}),byCh:by("ch"),byRg:by("rg"),byDp:by("dp"),byC:by("bp")};}
function tpCr(v){return v>0.5?"−"+fmtKg(v):"0";}
function tpTile(l,v,sub,cls){return '<div class="tr-k'+(cls?" "+cls:"")+'"><div class="tr-l">'+esc(l)+'</div><div class="tr-v">'+v+'</div>'+(sub?'<div class="tp-sub">'+esc(sub)+'</div>':'')+'</div>';}
function tpTiles(Z){var st=Z.st,net=st.okKg,gross=st.gross,cr=-st.crKg;
  return '<div class="tr-tiles tp-tiles">'+tpTile("Net sales KG",esc(fmtKg(net)),Z.last?"to "+dLabel(Z.last):"")+tpTile("Gross sales KG",esc(fmtKg(gross)),"")+
    tpTile("Credits KG",esc(tpCr(cr)),st.cr?st.cr+" credit line"+(st.cr===1?"":"s")+(gross>0?" · "+fmtPct(cr/gross,1)+" of gross":""):"none")+
    tpTile("Products",esc(String(st.prods.length)),st.prods.slice(0,3).join(", ")+(st.prods.length>3?"…":""))+tpTile("Customers",esc(String(Z.nCust)),"")+
    tpTile("Months",esc(String(st.months.length)),st.months.length?mtYm(st.months[0])+(st.months.length>1?" – "+mtYm(st.months[st.months.length-1]):""):"")+'</div>';}
/* why some lines are not counted, and the slicers that leave them all out */
function tpExHtml(Z){var st=Z.st,h="";
  if(Z.blocked.length)h+='<p class="mt-note mt-out"><b>No Trade sales are counted under these slicers:</b> the Meridian rows carry no '+esc(Z.blocked.map(function(x){return DIMS[x]||x;}).join(", "))+', so the slicer on '+(Z.blocked.length>1?"them":"it")+' cannot apply to them. Clear '+(Z.blocked.length>1?"those slicers":"that slicer")+' to see them.</p>';
  if(st.exN)h+='<div class="mt-ex"><b>Not counted</b> — '+st.exN+' row'+(st.exN===1?"":"s")+', '+esc(fmtKg(st.exKg))+' KG: '+Object.keys(st.ex).map(function(k){var ps=mtWhyProds(st.ex[k]);return esc(mtWhyTxt(k,st))+" ("+st.ex[k].n+", "+esc(fmtKg(st.ex[k].kg))+" KG"+(ps?": "+esc(ps):"")+")";}).join(" · ")+'. The Data page’s Meridian box lists them by product; a product sold from the Meridian application can be counted there.</div>';
  return h+mtOutsideHtml(Z.sl);}
function tpCustLabel(Z,k){var n=Z.names[k];return n&&n!==k?k+" · "+n:k;}
function pgTrade(el){var sl=slice();
  if(!tpHas()){el.innerHTML=pageHead("Trade products",sl,null,"Trade direct sales (Meridian) — not loaded")+'<div class="grid">'+visual(12,"Trade products","",
      '<div class="note-box mt-empty"><b>No Meridian Trade sales are loaded.</b> The Trade products are the supplier-direct Trade/Imports sales (Celtra, Varnia and other Trade products) from the Meridian Trade sales file. '+(can("import")?'Load it on the <b>Data</b> page, in the <b>Meridian Trade Sales Master</b> box.':'An admin or editor loads it on the Data page.')+'</div>',note(MT_NOTE))+'</div>';return;}
  var Z=tpData(sl),st=Z.st,on=tpOnOv(),T=st.okKg;
  var head=pageHead("Trade products",sl,null,st.ok?"Trade direct sales: "+fmtKg(T)+" KG net across "+st.prods.length+" product"+(st.prods.length===1?"":"s")+" and "+Z.nCust+" customer"+(Z.nCust===1?"":"s"):"No Trade direct sales in these dates and slicers");
  var opt='<div class="frow tp-opt"><label class="lblchk"><input type="checkbox" id="tpOv"'+(on?" checked":"")+'> Show a Trade products card on the Overview</label><span class="vnote" style="margin:0">Kept in this browser.</span></div>';
  var basis='<p class="mt-note"><b>'+esc(MT_NOTE)+'</b> Supplier-direct Trade/Imports sales from the Meridian file, net of credits. They never pass through TAKWEEN’s Dispatch, so they are not part of Dispatch, Daily FC, CDP or any KPI; the Overall Summary’s Combined management view adds them to the workbook as a 1:1 proxy.</p>';
  var h=head+opt+'<div class="grid">'+visual(12,"Trade direct sales (Meridian) — supplier-direct Trade/Imports",metaFor(sl),'<div class="tp-body">'+tpTiles(Z)+basis+tpExHtml(Z)+'</div>',"");
  var only=function(L){return L.length===1&&/^\((blank|none)\)$/.test(L[0].k);},dims=[["byCh","By channel","tpCh"],["byRg","By region","tpRg"],["byDp","By depot","tpDp"]].filter(function(x){return Z[x[0]].length&&!only(Z[x[0]]);}); /* no chart for a field the Meridian file leaves blank */
  if(st.ok){
    h+=visual(8,"Net sales by month","KG, net of credits",canvas("tpMon","short"),note("Each month’s invoices less its credits."),["tpMon"])+
      visual(4,"Net sales by product","KG",canvas("tpProd","short"),note("Click a bar to filter the dashboard to that product."),["tpProd"]);
    dims.forEach(function(x){h+=visual(dims.length===3?4:12/dims.length,x[1],"KG, net",canvas(x[2],"short"),"",[x[2]]);});
    h+=visual(12,"1 · Products",metaFor(sl),'<div id="tpPT"></div>',note("Source: the item master’s group for the product (Trade/Imports supplier-direct when it is not in the item master). Click a row to filter the dashboard to that product."))+
      visual(12,"2 · Customers",metaFor(sl),'<div id="tpCT"></div>',note("Customer code and name as in the Meridian file."));}
  el.innerHTML=h+'</div>';
  var cb=el.querySelector("#tpOv");if(cb)cb.addEventListener("change",function(){lsSet(TP_OV_KEY,cb.checked?"1":"0");toast(cb.checked?"The Overview now shows a Trade products card.":"The Trade products card is off the Overview.");});
  if(!st.ok)return;var t=theme(),cut=function(L,n){return L.length>n?L.slice(0,n):L;};
  mk("tpMon",{type:"bar",data:{labels:Z.byM.map(function(g){return mtYm(g.k);}),datasets:[{label:"Net sales",data:Z.byM.map(function(g){return Math.round(g.net);}),backgroundColor:t.disp,borderRadius:4,maxBarThickness:48}]},options:baseOpts({id:"tpMon",legend:false})});
  var hb=function(id,L,click){var o=baseOpts({id:id,horizontal:true,legend:false});if(click)o.onClick=function(e,els){if(els&&els.length){var g=L[els[0].index];if(g)toggleFilter("p",g.k);}};
    mk(id,{type:"bar",data:{labels:L.map(function(g){return id==="tpProd"?g.k:g.k;}),datasets:[{label:"Net sales",data:L.map(function(g){return Math.round(g.net);}),backgroundColor:t.disp,borderRadius:4,maxBarThickness:22}]},options:o});};
  hb("tpProd",cut(Z.byP,10),true);dims.forEach(function(x){hb(x[2],cut(Z[x[0]],8));});
  var kg=function(v){return fmtKg(v);};
  tableComp(document.getElementById("tpPT"),"tpPT",[{key:"k",label:"Product",search:1,left:1},{key:"src",label:"Source",search:1,left:1},{key:"gross",label:"Gross KG",fmt:kg},{key:"cr",label:"Credits KG",fmt:tpCr},
      {key:"net",label:"Net KG",fmt:kg},{key:"sh",label:"Share of net",fmt:function(v){return fmtPct(v,1);}},{key:"nc",label:"Customers"},{key:"n",label:"Lines",fmt:kg}],
    Z.byP.map(function(g){return Object.assign({},g,{src:mtProdSrc(g.k),sh:T?g.net/T:null});}),{sort:"net",per:15,onRow:function(r){toggleFilter("p",r.k);}});
  tableComp(document.getElementById("tpCT"),"tpCT",[{key:"lab",label:"Customer",search:1,left:1},{key:"gross",label:"Gross KG",fmt:kg},{key:"cr",label:"Credits KG",fmt:tpCr},{key:"net",label:"Net KG",fmt:kg},
      {key:"sh",label:"Share of net",fmt:function(v){return fmtPct(v,1);}},{key:"np",label:"Products"},{key:"n",label:"Lines",fmt:kg}],
    Z.byC.map(function(g){return Object.assign({},g,{lab:tpCustLabel(Z,g.k),sh:T?g.net/T:null});}),{sort:"net",per:15,onRow:function(){}});}
EXTRA_PAGES.trade=pgTrade;TPL.trade="titleonly";
(function(){var tabs=document.getElementById("tabs"),after=tabs&&tabs.querySelector('[data-page="planvs"]');if(!tabs||tabs.querySelector('[data-page="trade"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","trade");b.textContent="Trade products";
  if(after&&after.nextSibling)tabs.insertBefore(b,after.nextSibling);else tabs.appendChild(b);})();
/* the Overview card: the six figures and the five largest products, with a link to the page */
function tpOvHtml(sl){var Z=tpData(sl),st=Z.st,T=st.okKg,top=Z.byP.slice(0,5),max=0;top.forEach(function(g){if(g.net>max)max=g.net;});
  var bars=top.length?'<div class="tp-mini">'+top.map(function(g){var w=max>0&&g.net>0?Math.max(2,Math.round(g.net/max*100)):0;return '<div class="tp-mrow"><span class="tp-mn" title="'+esc(g.k)+'">'+esc(g.k)+'</span><span class="tp-mb"><i style="width:'+w+'%"></i></span><span class="tp-mv">'+esc(fmtKg(g.net))+' KG</span></div>';}).join("")+(Z.byP.length>5?'<div class="vnote" style="margin:2px 0 0">and '+(Z.byP.length-5)+' more</div>':'')+'</div>':
    '<p class="mt-note">No Trade direct sales in these dates and slicers.</p>';
  return visual(12,"Trade products (Meridian direct) — not part of the KPIs above",metaFor(sl),'<div class="tp-body">'+tpTiles(Z)+bars+(Z.blocked.length?tpExHtml(Z):"")+'</div><div class="frow"><button type="button" class="btn" id="tpGo">Open Trade products</button></div>',note(MT_NOTE+" Turn this card off on the Trade products page."));}
var _pgOverviewTP=pgOverview;pgOverview=function(el){_pgOverviewTP(el);try{if(!tpHas()||!tpOnOv())return;var sl=slice(),w=document.createElement("div");w.innerHTML='<div class="grid tp-ovgrid">'+tpOvHtml(sl)+'</div>';
  var k=el.querySelector(".kpis")||el.querySelector(":scope > .cc")||el.querySelector(".hero")||el.querySelector(".pagehead");if(k&&k.parentNode)k.parentNode.insertBefore(w.firstChild,k.nextSibling);else el.appendChild(w.firstChild);
  var go=el.querySelector("#tpGo");if(go)go.addEventListener("click",function(){goPage("trade");});}catch(e){console.error(e);}};
if(window.__TEST__)window.__TP={data:function(){var Z=tpData();return {st:Z.st,byP:Z.byP,byM:Z.byM,byCh:Z.byCh,byRg:Z.byRg,byDp:Z.byDp,byC:Z.byC,nCust:Z.nCust,blocked:Z.blocked,last:Z.last};}};
