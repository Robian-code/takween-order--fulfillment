/* ================= v3.0.9 · 360 Consumer Pack — fulfilment only: depot dispatch vs gross sales, returns and net sales =================
   v3.0.8 carried the whole CP 360 Dashboard in a frame. You asked for only the fulfilment part, worked from this file's own
   data: what the depots were dispatched (Dispatch, read by depot) against what the uploaded Actual Sales say happened at
   customer level — gross sales, returns and net sales — with a setup for transit time: what is shipped on day one to
   depot X sells from day 1 + its transit days. The embedded app and its sample data are gone from the file.
   - Scope: Consumer Pack lines (Category "Consumer Pack", from the item master when it is loaded) — or every product.
   - Arrived = a dispatch counted on its date + the depot's transit days. Gross = the positive sales lines; Returns = the
     negative ones (as a positive KG); Net = Gross − Returns. Sell-through = Net ÷ Arrived; Return rate = Returns ÷ Gross.
   - Arrived − Net is a NET FLOW over the dates chosen, never stock (opening stock and transfers are not in any file).
   - Setups (saved with the settings): transit days per depot and a default, which sales depot belongs to which
     dispatch depot when the names differ, and the return rate that flags a customer.
   All in KG HO/WR (sales converted with the item's yield where the file has no HO quantity, as on Plan vs Sales).
   v4.2.0: this page keeps its own "Show in" choice whatever the Volume slicer says: it reads the workbook's Volume (r.v)
   and Weight (r.w) itself, never the dispatch measure r.a, which follows the Volume slicer.
   The page's dates and slicers apply. Read-only: nothing here changes any figure elsewhere. Nothing is sent anywhere. */
var CPF_DEF={scope:"cp",def:1,transit:{},pair:{},ret:0.1},CPF_DEP="";
/* v3.0.10 · the unit slicer: Trays, Finished product KG or HO/WR KG (remembered in this browser).
   - HO/WR KG: the workbook's Volume; sales in HO-equivalent KG (converted with the item's yield where the file has none).
   - Finished product KG: the workbook's Weight (Volume × the item's yield where a line has no Weight); sales in product KG.
   - Trays: finished-product KG ÷ the item master's "Packing" (KG per tray, as on the SKUs page, 97_trays.js). A line whose
     item has no usable Packing is left out of the tray figures and counted in the note — never given a guessed value. */
var CPF_UNITS=[["tray","Trays"],["fp","Finished product KG"],["ho","HO/WR KG"]];
function cpfUnit(){var u=lsGet("of_cpf_unit","ho");return CPF_UNITS.some(function(x){return x[0]===u;})?u:"ho";}
function cpfUnitLabel(u){return (CPF_UNITS.filter(function(x){return x[0]===(u||cpfUnit());})[0]||CPF_UNITS[2])[1];}
function cpfCfg(){var c=Object.assign({},CPF_DEF,(S.settings&&S.settings.cpf)||{});c.transit=Object.assign({},c.transit||{});c.pair=Object.assign({},c.pair||{});c.def=Math.max(0,Math.min(30,Math.round(+c.def||0)));c.ret=+c.ret>0?+c.ret:0.1;return c;}
function cpfDays(C,dp){var v=C.transit[dp];return v==null||v===""||isNaN(+v)?C.def:Math.max(0,Math.min(30,Math.round(+v)));}
function cpfIn(C,r){return C.scope==="all"||r.c==="Consumer Pack";}
/* v3.0.16 (independent audit): opt.unit / opt.scope fix the unit and the products for a caller that must not follow this
   page's own choices (the Overview board's "Consumer Pack" tiles), opt.f the filters (the "all loaded rows" Excel); the
   sales side ignores the Sales Executive page's own channel / customer pick and keeps to the dates shown. */
function cpfData(opt){opt=opt||{};var f0=opt.f||null,C=cpfCfg();if(opt.scope)C=Object.assign({},C,{scope:opt.scope});var sl=f0?slice({f:f0}):slice(),from=sl.from,to=sl.to,maxT=C.def;Object.keys(C.transit).forEach(function(k){maxT=Math.max(maxT,cpfDays(C,k));});
  var wide=slice({f:Object.assign({},f0||S.f,{from:from?addDays(from,-maxT):"",to:to||""})}),V=salesView({ch:[],cu:[]},f0);
  var D={},U={},K={},days={},T={disp:0,arr:0,transit:0,gross:0,ret:0,net:0},ins=function(d){return (!from||d>=from)&&(!to||d<=to);};
  function dep(k){return D[k]||(D[k]={dp:k,days:cpfDays(C,k),disp:0,arr:0,transit:0,gross:0,ret:0,net:0,cust:{}});}
  function sku(r){var k=r.sku||"(none)";return K[k]||(K[k]={sku:k,desc:r.desc||(S.skuDesc&&S.skuDesc[k])||"",p:r.p,disp:0,arr:0,gross:0,ret:0,net:0});}
  function day(d){return days[d]||(days[d]={d:d,disp:0,arr:0,gross:0,ret:0,net:0,by:{}});}
  function dday(d,k){var x=day(d);return x.by[k]||(x.by[k]={disp:0,arr:0,gross:0,ret:0,net:0});}
  var nDisp=0,nSale=0,UN=opt.unit||cpfUnit(),PA=UN==="tray"&&typeof trPackAttr==="function"?trPackAttr():null,PK={},M={fb:0,noPack:0,noPackSale:0,items:{}};
  function pack(r){var k=r.sku||"(none)";if(k in PK)return PK[k];return (PK[k]=UN==="tray"&&typeof trPack==="function"?trPack(r,PA).kg:null);} /* v4.5.0: your grams per tray first, then the item master (trPack) */
  function fpOf(r){var w=(typeof r.w==="number"&&isFinite(r.w))?r.w:null;if(w==null){w=(r.v||0)*yieldFor(r);M.fb++;}return w;}
  function dq(r){if(UN==="ho")return r.v||0;var w=fpOf(r);if(UN==="fp")return w;var pk=pack(r);if(!pk){M.noPack++;M.items[r.sku||"(none)"]=1;return null;}return w/pk;}
  function sq(r){if(UN==="ho")return salesQ(r,"ho")||0;var w=salesQ(r,"product")||0;if(UN==="fp")return w;var pk=pack(r);if(!pk){if(w){M.noPackSale++;M.items[r.sku||"(none)"]=1;}return null;}return w/pk;}
  wide.rows.forEach(function(r){if(r.k!=="a"||!r.v||!cpfIn(C,r))return;var k=r.dp||"(blank)",x=dep(k),arr=addDays(r.d,x.days),q=dq(r);nDisp++;if(q==null)return;
    if(ins(r.d)){x.disp+=q;T.disp+=q;sku(r).disp+=q;day(r.d).disp+=q;dday(r.d,k).disp+=q;}
    if(ins(arr)){x.arr+=q;T.arr+=q;sku(r).arr+=q;day(arr).arr+=q;dday(arr,k).arr+=q;}
    if(to&&r.d<=to&&arr>to){x.transit+=q;T.transit+=q;}});
  pvSales(V.sales,f0).forEach(function(r){if(!cpfIn(C,r)||!ins(r.d))return; /* v3.0.11: Channel, Customer and customer master slicers too */if(!(salesQ(r,"ho")||0))return;nSale++;var q=sq(r);if(!q)return;var k=C.pair[r.dp]||r.dp||"(blank)",x=dep(k),g=q>0?q:0,rt=q<0?-q:0;
    x.gross+=g;x.ret+=rt;x.net+=q;T.gross+=g;T.ret+=rt;T.net+=q;var s=sku(r);s.gross+=g;s.ret+=rt;s.net+=q;var y=day(r.d),z=dday(r.d,k);y.gross+=g;y.ret+=rt;y.net+=q;z.gross+=g;z.ret+=rt;z.net+=q;
    var cu=r.cu||"(unknown)",u=U[cu]||(U[cu]={cu:cu,nm:"",dp:k,ch:r.ach,gross:0,ret:0,net:0,lines:0,retLines:0,last:""});u.gross+=g;u.ret+=rt;u.net+=q;u.lines++;if(rt)u.retLines++;if(r.d>u.last)u.last=r.d;if(!u.nm)u.nm=(typeof custName==="function"&&custName(cu))||r.cun||"";x.cust[cu]=1;});
  var fin=function(x){x.st=x.arr?x.net/x.arr:null;x.rr=x.gross?x.ret/x.gross:null;x.flow=(x.arr||0)-x.net;return x;};
  var deps=Object.keys(D).map(function(k){var x=fin(D[k]);x.nc=Object.keys(x.cust).length;x.noArr=!x.arr&&x.net>0;delete x.cust;return x;});
  var custs=Object.keys(U).map(function(k){var x=U[k];x.rr=x.gross?x.ret/x.gross:null;x.flag=x.rr!=null&&x.rr>=C.ret;return x;});
  var skus=Object.keys(K).map(function(k){return fin(K[k]);});
  var dl=Object.keys(days).filter(ins).sort().map(function(d){return days[d];});
  fin(T);return {C:C,UN:UN,M:M,packCol:!!PA||(typeof trAnySet==="function"&&trAnySet()),sl:sl,from:from,to:to,T:T,deps:deps,custs:custs,skus:skus,days:dl,nDisp:nDisp,nSale:nSale,hasSales:(S.sales||[]).length>0,
    dispDeps:uniq(wide.rows.filter(function(r){return r.k==="a"&&cpfIn(C,r);}).map(function(r){return r.dp||"(blank)";})).sort(),
    saleDeps:uniq(pvSales(V.sales,f0).filter(function(r){return cpfIn(C,r)&&ins(r.d);}).map(function(r){return r.dp||"(blank)";})).sort()};}
function cpfMeta(Z){var m=metaFor(Z.sl);return (m?m+" · ":"")+cpfUnitLabel(Z.UN);}
function cpfUnitBar(u){return '<div class="cpf-unit" role="radiogroup" aria-label="Show the quantities in"><span class="cpf-unit-l">Show in</span>'+CPF_UNITS.map(function(x){return '<button type="button" role="radio" data-cpfu="'+x[0]+'" aria-checked="'+(x[0]===u)+'"'+(x[0]===u?' class="on"':'')+'>'+esc(x[1])+'</button>';}).join("")+'</div>';}
function cpfPct(v){return v==null||!isFinite(v)?"—":fmtPct(v,1);}
function cpfFlow(v){var t=fmtKg(v);return v<-0.5?'<span style="color:var(--bad)">'+t+'</span>':t;}
function cpfCanEdit(){return can("import")||!S.protected;}
function cpfSetupHtml(Z){var C=Z.C,ed=cpfCanEdit(),deps=Z.dispDeps,other=Z.saleDeps.filter(function(d){return deps.indexOf(d)<0;});
  var dis=ed?'':' disabled';
  var tr='<div class="tblwrap"><table class="mx cpf-set"><thead><tr><th>Depot (dispatch)</th><th>Transit days</th><th>Shipped on day 1 sells from</th></tr></thead><tbody>'+
    (deps.length?deps.map(function(d){var v=C.transit[d];return '<tr><td style="text-align:left">'+esc(d)+'</td><td><input type="number" min="0" max="30" step="1" data-cpft="'+esc(d)+'" value="'+(v==null?"":esc(v))+'" placeholder="'+C.def+'" aria-label="Transit days to '+esc(d)+'"'+dis+'></td><td style="text-align:left">day '+(1+cpfDays(C,d))+'</td></tr>';}).join(""):'<tr><td colspan="3">No dispatch in scope.</td></tr>')+'</tbody></table></div>';
  var pr=other.length?'<div class="vt cpf-sub"><h4>Sales depots that are not dispatch depots — which depot receives their stock?</h4></div><div class="tblwrap"><table class="mx cpf-set"><thead><tr><th>Depot in the sales file</th><th>Counts with dispatch depot</th></tr></thead><tbody>'+
      other.map(function(d){return '<tr><td style="text-align:left">'+esc(d)+'</td><td><select data-cpfp="'+esc(d)+'" aria-label="Dispatch depot for '+esc(d)+'"'+dis+'><option value="">(as it is)</option>'+deps.map(function(x){return '<option'+(C.pair[d]===x?' selected':'')+'>'+esc(x)+'</option>';}).join("")+'</select></td></tr>';}).join("")+'</tbody></table></div>':
    '<div class="vnote">Every depot in the sales file is also a dispatch depot.</div>';
  return '<details class="cpf-setups"'+(S.settings&&S.settings.cpf?'':' open')+'><summary><b>Setups</b> — transit time, depot pairing, return alert ('+(C.scope==="all"?"all products":"Consumer Pack only")+', default transit '+C.def+' day'+(C.def===1?'':'s')+')</summary>'+
    '<div class="frow"><div class="fld"><label>Products</label><select id="cpfScope"'+dis+'><option value="cp"'+(C.scope!=="all"?' selected':'')+'>Consumer Pack only</option><option value="all"'+(C.scope==="all"?' selected':'')+'>All products</option></select></div>'+
    '<div class="fld"><label>Default transit days</label><input type="number" id="cpfDef" min="0" max="30" step="1" value="'+C.def+'"'+dis+'></div>'+
    '<div class="fld"><label>Flag a customer when returns reach</label><select id="cpfRet"'+dis+'>'+[0.02,0.05,0.1,0.15,0.2,0.3].map(function(v){return '<option value="'+v+'"'+(Math.abs(v-C.ret)<1e-9?' selected':'')+'>'+fmtPct(v)+' of gross</option>';}).join("")+'</select></div></div>'+
    '<div class="vnote">A depot without its own number uses the default. Example: transit 1 day to depot X and 2 days to depot Y — what is dispatched on the 1st counts as arrived in X on the 2nd and in Y on the 3rd, and is compared with the sales from then on.</div>'+
    tr+pr+(ed?'<div class="frow"><button class="btn pri" type="button" id="cpfSave">Save setups</button><button class="btn" type="button" id="cpfReset">Back to the defaults</button></div>':'<div class="vnote">Your role can see the setups but not change them.</div>')+'</details>';}
function pgCp360(el){var Z=cpfData(),C=Z.C,T=Z.T;
  if(!Z.nDisp&&!Z.nSale){el.innerHTML=pageHead("360 Consumer Pack",Z.sl.rows.length?Z.sl:null," ","")+cpfSetupHtml(Z)+cpfUnitBar(Z.UN)+emptyBox(S.rows.length?"No "+(C.scope==="all"?"":"Consumer Pack ")+"dispatch or sales in the dates and slicers chosen. "+(C.scope!=="all"?"Load an item master (its “CP/ Types” marks the Consumer Packs) or choose “All products” in Setups.":""):"No data loaded yet. Load the workbook and the Actual Sales file on the Data page.");cpfWire(el,Z);return;}
  var tile=function(l,v,t){return '<div class="tr-k"'+(t?' title="'+esc(t)+'"':'')+'><div class="tr-l">'+esc(l)+'</div><div class="tr-v">'+v+'</div></div>';},sa=function(v){return Z.hasSales?fmtKg(v):"—";};
  var tiles='<div class="tr-tiles cpf-tiles">'+tile("Dispatched to depots",fmtKg(T.disp),"Dispatch dated in the range")+tile("Arrived at depots",fmtKg(T.arr),"Dispatch date + the depot's transit days, inside the range")+tile("In transit at the end",fmtKg(T.transit),"Dispatched by the last day, arriving after it")+
    tile("Gross sales",sa(T.gross))+tile("Returns",sa(T.ret))+tile("Net sales",sa(T.net))+tile("Sell-through (Net ÷ Arrived)",Z.hasSales?cpfPct(T.st):"—")+tile("Return rate (Returns ÷ Gross)",Z.hasSales?cpfPct(T.rr):"—")+'</div>';
  var noArr=Z.deps.filter(function(x){return x.noArr;}),flag=Z.custs.filter(function(x){return x.flag;});
  var UL=cpfUnitLabel(Z.UN),unitNote=Z.UN==="tray"?(!Z.packCol?' <b>No “Packs” (KG per tray) or “Packing” column in the item master</b> — load an item master with one to count trays, or set the grams per tray on the Data page: Masters &amp; cleaning → Master cleaning tool → Tray weights.':(Z.M.noPack||Z.M.noPackSale?' '+fmtKg(Z.M.noPack)+' dispatch and '+fmtKg(Z.M.noPackSale)+' sales lines ('+fmtKg(Object.keys(Z.M.items).length)+' items) have no tray weight in the item master and are left out of the trays. Set their grams per tray on the Data page: Masters &amp; cleaning → Master cleaning tool → Tray weights.':'')):'';
  if(Z.UN!=="ho"&&Z.M.fb)unitNote+=' '+fmtKg(Z.M.fb)+' dispatch lines without a Weight use Volume × the item\'s yield.';
  var read='<div class="vnote">'+(C.scope==="all"?"All products":"Consumer Pack lines")+' · '+esc(UL)+(Z.UN==="tray"?' (finished-product KG ÷ the item master\'s “'+esc(trPackName())+'”, KG per tray)'+(trPackIsCarton()?' — no “Packs” column, so these may be packs of several trays':''):'')+' · transit '+C.def+' day'+(C.def===1?'':'s')+' by default'+(Object.keys(C.transit).length?', '+Object.keys(C.transit).length+' depot(s) set':'')+'. Arrived − Net is a net flow over the dates chosen, not stock.'+
    (Z.hasSales?'':' <b>No Actual Sales loaded</b> — load your sales file on the Data page to fill the sales columns.')+
    (noArr.length?' <b>Sold with nothing arriving:</b> '+noArr.map(function(x){return esc(x.dp);}).join(", ")+' — check the depot pairing in Setups.':'')+
    (flag.length?' <b>'+fmtKg(flag.length)+' customer(s)</b> returned '+fmtPct(C.ret)+' or more of their gross.':'')+unitNote+'</div>';
  var dsel='<select id="cpfDep" aria-label="Depot for the day by day view"><option value="">All depots</option>'+Z.deps.map(function(x){return '<option'+(CPF_DEP===x.dp?' selected':'')+'>'+esc(x.dp)+'</option>';}).join("")+'</select>';
  el.innerHTML=pageHead("360 Consumer Pack",Z.sl)+cpfSetupHtml(Z)+cpfUnitBar(Z.UN)+'<div class="grid">'+
    visual(12,"Fulfilment — dispatched, arrived, sold and returned",cpfMeta(Z),tiles+read,"")+
    visual(12,"Day by day — arriving at the depots vs net sales",cpfMeta(Z),'<div class="frow cpf-dsel"><div class="fld"><label>Depot</label>'+dsel+'</div></div>'+canvas("cpfDaily","short"),note("Bars: what arrives each day (dispatch moved by the transit days) and the net sales that day. Line: arrived − net, added up from the first day."),["cpfDaily"])+
    visual(12,"1 · By depot — dispatch vs gross sales vs returns vs net sales",cpfMeta(Z),'<div id="cpfD"></div>',note("Sales are counted at the depot in the sales file (paired in Setups where the names differ). NET FLOW = Arrived − Net sales."))+
    visual(12,"2 · By customer — where the sales and the returns are",cpfMeta(Z),'<div id="cpfU"></div>',note("Customer name from the customer master. Flagged when returns reach "+fmtPct(C.ret)+" of gross (Setups)."))+
    visual(12,"3 · By item",cpfMeta(Z),'<div id="cpfK"></div>',note("Dispatched and arrived from the workbook; gross, returns and net from the sales file."))+
    visual(12,"4 · Day by day table",cpfMeta(Z),'<div id="cpfT"></div>',note("Running balance = arrived − net sales, added up from the first day of the range (a flow, not stock)."))+'</div>';
  var kg=function(v){return fmtKg(v);};
  tableComp(document.getElementById("cpfD"),"cpfD",[{key:"dp",label:"Depot",search:1,left:1},{key:"days",label:"Transit days",fmt:function(v){return String(v);}},{key:"disp",label:"Dispatched",fmt:kg},{key:"arr",label:"Arrived",fmt:kg},{key:"transit",label:"In transit at end",fmt:kg},
    {key:"gross",label:"Gross sales",fmt:sa},{key:"ret",label:"Returns",fmt:sa},{key:"net",label:"Net sales",fmt:sa},{key:"st",label:"Sell-through",fmt:cpfPct},{key:"rr",label:"Return rate",fmt:cpfPct},{key:"flow",label:"NET FLOW (arrived − net)",fmt:cpfFlow},{key:"nc",label:"Customers",fmt:kg}],Z.deps,{sort:"disp",filterOf:function(r){return "dp|"+r.dp;}});
  tableComp(document.getElementById("cpfU"),"cpfU",[{key:"cu",label:"Customer",search:1,left:1},{key:"nm",label:"Name",search:1,left:1},{key:"dp",label:"Depot",search:1,left:1},{key:"gross",label:"Gross",fmt:kg},{key:"ret",label:"Returns",fmt:kg},{key:"net",label:"Net",fmt:kg},
    {key:"rr",label:"Return rate",fmt:function(v,r){return r.flag?'<span style="color:var(--bad)">'+cpfPct(v)+' ⚑</span>':cpfPct(v);}},{key:"last",label:"Last sale",fmt:function(v){return v?esc(dLabel(v)):"—";}}],Z.custs,{sort:"net",filterOf:function(r){return "bp|"+r.cu;}});
  tableComp(document.getElementById("cpfK"),"cpfK",[{key:"sku",label:"Item",search:1,left:1},{key:"desc",label:"Description",search:1,left:1},{key:"arr",label:"Arrived",fmt:kg},{key:"gross",label:"Gross",fmt:sa},{key:"ret",label:"Returns",fmt:sa},{key:"net",label:"Net",fmt:sa},{key:"st",label:"Sell-through",fmt:cpfPct}],Z.skus,{sort:"arr",filterOf:function(r){return "sku|"+r.sku;}});
  cpfDayViews(Z);cpfWire(el,Z);}
function cpfDayRows(Z,dep){if(dep===undefined)dep=CPF_DEP;var run=0;return Z.days.map(function(x){var v=dep?(x.by[dep]||{disp:0,arr:0,gross:0,ret:0,net:0}):x;run+=(v.arr||0)-(v.net||0);return {d:x.d,disp:v.disp,arr:v.arr,gross:v.gross,ret:v.ret,net:v.net,run:run};});}
function cpfDayViews(Z){var R=cpfDayRows(Z),t=theme();
  mk("cpfDaily",{type:"bar",data:{labels:R.map(function(x){return dLabel(x.d);}),datasets:[
    {type:"line",label:"Arrived − net, running",data:R.map(function(x){return Math.round(x.run);}),borderColor:t.warn,backgroundColor:t.warn,pointRadius:2,tension:.25,order:0},
    {label:"Arriving",data:R.map(function(x){return Math.round(x.arr);}),backgroundColor:t.disp,order:1},
    {label:"Net sales",data:R.map(function(x){return Math.round(x.net);}),backgroundColor:t.good,order:1}]},options:baseOpts({id:"cpfDaily"})});
  var host=document.getElementById("cpfT");if(host){var kg=function(v){return fmtKg(v);};tableComp(host,"cpfT",[{key:"d",label:"Date",fmt:function(v){return esc(dLabel(v,true));}},{key:"disp",label:"Dispatched",fmt:kg},{key:"arr",label:"Arriving",fmt:kg},{key:"gross",label:"Gross",fmt:kg},{key:"ret",label:"Returns",fmt:kg},{key:"net",label:"Net",fmt:kg},{key:"run",label:"Running balance",fmt:cpfFlow}],R,{sort:null,per:31,onRow:function(){}});}}
function cpfWire(el,Z){el.querySelectorAll("[data-cpfu]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_cpf_unit",b.getAttribute("data-cpfu"));renderPage();});});
  var ds=el.querySelector("#cpfDep");if(ds)ds.addEventListener("change",function(){CPF_DEP=ds.value;CHARTS.filter(function(c){return c.canvas&&c.canvas.id==="cpfDaily";}).forEach(function(c){c.destroy();CHARTS.splice(CHARTS.indexOf(c),1);});cpfDayViews(Z);});
  var sv=el.querySelector("#cpfSave");if(sv)sv.addEventListener("click",function(){var C=cpfCfg(),n={scope:el.querySelector("#cpfScope").value==="all"?"all":"cp",def:Math.max(0,Math.min(30,Math.round(+el.querySelector("#cpfDef").value||0))),ret:+el.querySelector("#cpfRet").value||0.1,transit:{},pair:{}},shownT={},shownP={};
    el.querySelectorAll("[data-cpft]").forEach(function(i){var k=i.getAttribute("data-cpft");shownT[k]=1;if(i.value!==""&&!isNaN(+i.value))n.transit[k]=Math.max(0,Math.min(30,Math.round(+i.value)));});
    el.querySelectorAll("[data-cpfp]").forEach(function(s){var k=s.getAttribute("data-cpfp");shownP[k]=1;if(s.value)n.pair[k]=s.value;});
    Object.keys(C.transit).forEach(function(k){if(!shownT[k])n.transit[k]=C.transit[k];});Object.keys(C.pair).forEach(function(k){if(!shownP[k])n.pair[k]=C.pair[k];}); /* depots not in today's range keep theirs */
    S.settings.cpf=n;saveSettings().then(function(){audit("360 Consumer Pack setups",n.scope+", default "+n.def+" day(s), "+Object.keys(n.transit).length+" depot(s)");toast("Setups saved.");}).catch(function(){toast("Saving the setups failed.",true);});renderPage();});
  var rs=el.querySelector("#cpfReset");if(rs)rs.addEventListener("click",function(){if(!confirm("Set every transit time, pairing and the return alert back to the defaults?"))return;delete S.settings.cpf;saveSettings().then(function(){audit("360 Consumer Pack setups","back to the defaults");});renderPage();});}
EXTRA_PAGES.cp360=pgCp360;TPL.cp360="titleonly";
(function(){var tabs=document.getElementById("tabs"),after=tabs&&tabs.querySelector('[data-page="skus"]');if(!tabs||tabs.querySelector('[data-page="cp360"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","cp360");b.textContent="360 Consumer Pack";
  if(after&&after.nextSibling)tabs.insertBefore(b,after.nextSibling);else tabs.appendChild(b);})();
/* the full Excel report: four sheets */
var _extraSheetsCPF=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsCPF(wb,sl,byDims,add);try{var Z=cpfData({f:sl&&sl._f||null});if(!Z.nDisp&&!Z.nSale)return;
  var u=" ("+cpfUnitLabel(Z.UN)+")";add("CP fulfilment — depot",[["Depot","Transit days","Dispatched"+u,"Arrived"+u,"In transit at end"+u,"Gross sales"+u,"Returns"+u,"Net sales"+u,"Sell-through","Return rate","NET FLOW (arrived − net)"+u,"Customers"]].concat(Z.deps.sort(function(a,b){return b.disp-a.disp;}).map(function(x){return [x.dp,x.days,x.disp,x.arr,x.transit,x.gross,x.ret,x.net,x.st,x.rr,x.flow,x.nc];})));
  add("CP fulfilment — customer",[["Customer","Name","Depot","Channel","Gross"+u,"Returns"+u,"Net"+u,"Return rate","Flagged","Last sale"]].concat(Z.custs.sort(function(a,b){return b.net-a.net;}).map(function(x){return [x.cu,x.nm,x.dp,x.ch,x.gross,x.ret,x.net,x.rr,x.flag?"yes":"",x.last];})));
  add("CP fulfilment — item",[["Item","Description","Dispatched"+u,"Arrived"+u,"Gross"+u,"Returns"+u,"Net"+u,"Sell-through","Return rate"]].concat(Z.skus.sort(function(a,b){return b.arr-a.arr;}).map(function(x){return [x.sku,x.desc,x.disp,x.arr,x.gross,x.ret,x.net,x.st,x.rr];})));
  var R=cpfDayRows(Z,null);add("CP fulfilment — days",[["Date","Dispatched"+u,"Arriving"+u,"Gross"+u,"Returns"+u,"Net"+u,"Running balance"+u]].concat(R.map(function(x){return [x.d,x.disp,x.arr,x.gross,x.ret,x.net,x.run];})));}catch(e){console.error(e);}};
if(window.__TEST__)window.__CPF={data:function(){var Z=cpfData();return {C:Z.C,UN:Z.UN,M:Z.M,T:Z.T,deps:Z.deps,custs:Z.custs,skus:Z.skus,days:cpfDayRows(Z),nDisp:Z.nDisp,nSale:Z.nSale,dispDeps:Z.dispDeps,saleDeps:Z.saleDeps};},cfg:cpfCfg,norm:normDep,unit:cpfUnit};
