/* ================= Fulfillment 360° — every angle, every delta =================
   The same Daily FC matching turned around eight angles — Customer, Channel, Depot / route, Product, Family, Category,
   Size, SKU — with every delta of the page in one place, highlighted:
     · the OTIF gap (ordered − on time in full), in KG and % of the Daily FC;
     · the change against the previous period of the same length, as both rates with the relative change, and in KG;
     · what never went out — the backlog / not dispatched (short + nothing dispatched) against what went out off the Daily FC (floor balance / off-forecast), and the net
       and absolute error they make — the supply-chain reading of the "Business Insights 360" decks (forecast accuracy,
       net error, abs error, risk), rebuilt here on the order lines, nothing of those decks loaded;
     · a risk flag — short (stock-out), excess (floor balance / off-forecast), both — and the largest failure group of the angle.
   A ledger lists every delta of the page; the movers strip names the values that fell or improved most against the
   previous period across all angles. A row click filters the whole dashboard to that value.                       */
var RA_DIMS=[["bp","Customer"],["ch","Channel"],["dp","Depot / route"],["p","Product"],["fam","Family"],["c","Category"],["s","HO/WR Size"],["sku","SKU"]];
var RA_CAUSE={quality:"quality change",size:"size change",cat:"category change",late:"dispatch delay",short:"short quantity",none:"nothing dispatched"};
var RA_RISK={short:["Short — stock-out","bad"],excess:["Excess — floor balance / off-forecast","warn"],mixed:["Both ways","mix"]};
function raFam(x){return x.c==="Fresh"?(x.p==="Orvex"?"Fresh orvex":"Fresh lumora"):x.c==="Consumer Pack"?"Consumer Pack":"Frozen";}
function raKey(x,d){var v=d==="fam"?raFam(x):x[d];return v==null||v===""?"(blank)":String(v);}
/* one row per value of the angle: ordered, on time in full, never dispatched, floor balance / off-forecast, the failure groups */
function raRows(R,d){var by={};
  R.lines.forEach(function(f){var k=raKey(f,d),x=by[k]||(by[k]={k:k,f:0,ok:0,under:0,over:0,n:0,by:{}});x.f+=f.f;x.n++;
    f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")x.ok+=a.kg;else x.by[a.cause]=(x.by[a.cause]||0)+a.kg;if(a.cause==="short"||a.cause==="none")x.under+=a.kg;});});
  R.overLines.forEach(function(o){var k=raKey(o,d),x=by[k]||(by[k]={k:k,f:0,ok:0,under:0,over:0,n:0,by:{}});x.over+=o.left;});
  Object.keys(by).forEach(function(k){var x=by[k];x.miss=Math.max(0,x.f-x.ok);x.otif=x.f?x.ok/x.f:null;x.net=x.over-x.under;x.abs=x.over+x.under;
    x.risk=x.abs<0.5?"":x.under>2*x.over?"short":x.over>2*x.under?"excess":"mixed";x.top=Object.keys(x.by).sort(function(a,b){return x.by[b]-x.by[a];})[0]||"";});
  return by;}
/* a highlighted KG delta (up is bad); a change of on time in full is chgPill(now, previous, "up") — both rates and the relative change */
function raD(v){if(v==null)return '<span class="ra-d ra-na">—</span>';return '<span class="ra-d '+(v>0.5?"ra-neg":v<-0.5?"ra-pos":"ra-zero")+'">'+(v>=0?"+":"−")+fmtKg(Math.abs(v))+" KG</span>";}
function raRange(sl,R){var ds=R.lines.map(function(f){return f.d;}).sort();return {from:sl.from||ds[0]||"",to:sl.to||ds[ds.length-1]||""};}
function raPrev(sl,R){var rg=raRange(sl,R);if(!rg.from||!rg.to||typeof hlPrevRange!=="function")return null;var pr=hlPrevRange(rg.from,rg.to),P=rcSlice({from:pr.from,to:pr.to});return P&&P.f?{R:P,from:pr.from,to:pr.to}:null;}
/* values that moved against the previous period, across every angle — only values that weigh in both periods */
function raMovers(R,P,minShare){var out=[];if(!P)return out;RA_DIMS.forEach(function(D){var a=raRows(R,D[0]),b=raRows(P.R,D[0]);Object.keys(a).forEach(function(k){var x=a[k],y=b[k];
    if(!y||x.otif==null||y.otif==null||x.f<minShare*R.f||y.f<minShare*P.R.f)return;out.push({d:D[0],dim:D[1],k:k,now:x.otif,was:y.otif,dpp:x.otif-y.otif,f:x.f});});});return out;}
/* every delta of the page, in one place */
function raLedger(sl,R,P){var ok=R.by.exact+R.by.pack,miss=Math.max(0,R.f-ok),under=R.by.short+R.by.none,L=[];
  L.push({t:"OTIF gap",v:fmtKg(miss)+" KG",d:'<span class="ra-d ra-neg">'+fmtPct(R.f?miss/R.f:null,1)+' of the Daily FC</span>',s:"not fulfilled on time and in full"});
  var pOk=P?P.R.by.exact+P.R.by.pack:0,pO=P&&P.R.f?pOk/P.R.f:null;
  L.push({t:"Against the previous period",v:fmtPct(R.otif,1),d:chgPill(R.otif,pO,"up",true),s:P?dLabel(P.from)+" – "+dLabel(P.to)+" was "+fmtPct(pO,1):"no previous period of the same length in the data"});
  L.push({t:"Never dispatched",v:fmtKg(under)+" KG",d:'<span class="ra-d ra-neg">'+fmtPct(R.f?under/R.f:null,1)+' of the Daily FC</span>',s:"short "+fmtKg(R.by.short)+" · nothing dispatched "+fmtKg(R.by.none)+" KG"});
  L.push({t:"Floor Balance / Off-Forecast Order",v:fmtKg(R.over)+" KG",d:'<span class="ra-d ra-warn">net error '+(R.over-under>=0?"+":"−")+fmtKg(Math.abs(R.over-under))+' KG</span>',s:"dispatched with no order behind it; net error = floor balance / off-forecast − never dispatched"});
  if(typeof ntOutcome==="function"&&typeof nightCfg==="function"&&nightCfg().on){var o=ntOutcome(R),all=o.ok+o.changed+o.late+o.floor;if(all>0.5)L.push({t:"Delay loaded after midnight",v:fmtKg(all)+" KG",d:'<span class="ra-d ra-info">'+fmtKg(o.ok)+' KG counted as fulfilled</span>',s:"loaded "+nightLabel()+", counted for the day before"});}
  if(typeof suRcSum==="function"&&typeof suOrders==="function"){try{var st=typeof suStore==="function"?suStore():{notes:{},manual:[]},rows=suOrders(R.lines),rg=raRange(sl,R);if(typeof suManualRows==="function")rows=rows.concat(suManualRows(st,rg.from,rg.to));
    var rc=suRcSum(rows,st.notes||{},R.f)[0];if(rc)L.push({t:"Top reason code",v:suRcName(rc.k),d:'<span class="ra-d ra-neg">'+fmtKg(rc.kg)+' KG · '+fmtPct(rc.pct,1)+'</span>',s:suRcFamName(rc.fam)+" · "+rc.n+" order"+(rc.n===1?"":"s")});}catch(e){}}
  var days={};R.lines.forEach(function(f){var d=days[f.d]||(days[f.d]={f:0,ok:0});d.f+=f.f;f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")d.ok+=a.kg;});});
  var dl=Object.keys(days).map(function(k){return {d:k,o:days[k].f?days[k].ok/days[k].f:null};}).filter(function(x){return x.o!=null;}).sort(function(a,b){return a.o-b.o;});
  if(dl.length>1)L.push({t:"Day to day",v:dLabel(dl[0].d)+" "+fmtPct(dl[0].o,1),d:chgPill(dl[0].o,dl[dl.length-1].o,"up",true),s:"the worst day against the best, "+dLabel(dl[dl.length-1].d)+" "+fmtPct(dl[dl.length-1].o,1)});
  return L;}
function raPanel(el){var grid=el.querySelector(".grid");if(!grid||!S.rows.length)return;var sl=slice(),R=rcSlice(sl);if(!R.f)return;
  var dim=lsGet("of_ra_dim","bp"),sort=lsGet("of_ra_sort","miss"),all=!!lsGet("of_ra_all",false);if(!RA_DIMS.some(function(d){return d[0]===dim;}))dim="bp";
  var P=raPrev(sl,R),by=raRows(R,dim),pb=P?raRows(P.R,dim):{},dimName=RA_DIMS.filter(function(d){return d[0]===dim;})[0][1],B=bands();
  var rows=Object.keys(by).map(function(k){var x=by[k],y=pb[k];x.dpp=y&&x.otif!=null&&y.otif!=null?x.otif-y.otif:null;x.potif=y?y.otif:null;x.dkg=y?x.miss-y.miss:null;x.label=dim==="bp"?rcCustName(k):k;return x;});
  var rel=function(x){return x.dpp==null||!x.potif?null:x.dpp/x.potif;}; // the column shows the relative change, so it sorts by it (v1.32)
  rows.sort(sort==="dpp"?function(a,b){var ra=rel(a),rb=rel(b),an=ra==null,bn=rb==null;if(an||bn)return an-bn;return ra-rb;}:sort==="f"?function(a,b){return b.f-a.f;}:function(a,b){return b.miss-a.miss;});
  var N=rows.length,shown=all?rows:rows.slice(0,12),maxMiss=rows.reduce(function(m,x){return Math.max(m,x.miss);},0),ok=R.by.exact+R.by.pack,miss=Math.max(0,R.f-ok),under=R.by.short+R.by.none,pOk=P?P.R.by.exact+P.R.by.pack:0,pO=P&&P.R.f?pOk/P.R.f:null;
  var fOf=function(x){if(x.k==="(blank)"||x.k==="(none)")return "";if(dim==="fam")return x.k==="Fresh orvex"?"p|Orvex||c|Fresh":x.k==="Fresh lumora"?"p|Lumora||c|Fresh":"c|"+(x.k==="Consumer Pack"?"Consumer Pack":"Frozen");return dim+"|"+x.k;};
  var ledger=raLedger(sl,R,P),mv=raMovers(R,P,0.02),down=mv.filter(function(m){return m.dpp<=-0.01;}).sort(function(a,b){return a.dpp-b.dpp;}).slice(0,3),up=mv.filter(function(m){return m.dpp>=0.01;}).sort(function(a,b){return b.dpp-a.dpp;}).slice(0,3);
  var mvLine=function(m){return '<li>'+esc(m.dim)+' · <b>'+esc(m.d==="bp"?rcCustName(m.k):m.k)+'</b>: '+fmtPct(m.was,1)+' → '+fmtPct(m.now,1)+' '+chgPill(m.now,m.was,"up",true)+'</li>';};
  var html='<div class="ra-ledger">'+ledger.map(function(l){return '<div class="ra-li"><span>'+esc(l.t)+'</span><b>'+esc(l.v)+'</b>'+l.d+'<i>'+esc(l.s)+'</i></div>';}).join("")+'</div>'+
    '<div class="ra-mv">'+(P?'<div><h4>Fell the most against '+esc(dLabel(P.from))+' – '+esc(dLabel(P.to))+'</h4>'+(down.length?'<ul>'+down.map(mvLine).join("")+'</ul>':'<p class="dk-small" title="Listed: values whose on time in full moved by 1 percentage point or more">Nothing fell noticeably.</p>')+'</div><div><h4>Improved the most</h4>'+(up.length?'<ul>'+up.map(mvLine).join("")+'</ul>':'<p class="dk-small" title="Listed: values whose on time in full moved by 1 percentage point or more">Nothing improved noticeably.</p>')+'</div>'
      :'<p class="dk-small">No previous period of the same length in the data — the deltas against last period need the days before '+esc(dLabel(raRange(sl,R).from))+'.</p>')+'</div>'+
    '<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin:10px 0 8px"><span class="dk-small">Angle</span>'+anSeg("radim",RA_DIMS,dim)+'</div>'+
    '<div class="frow" data-html2canvas-ignore="true" style="gap:10px;align-items:center;margin-bottom:8px"><span class="dk-small">Sort</span>'+anSeg("rasort",[["miss","OTIF gap KG"],["dpp","Fell the most"],["f","Ordered KG"]],sort)+(N>12?'<button type="button" class="btn ghost" id="raAll">'+(all?"Top 12 only":"Show all "+N)+'</button>':'')+'</div>'+
    '<div class="tblwrap"><table class="mx ra-tbl"><thead><tr><th style="text-align:left">'+esc(dimName)+'</th><th>Ordered KG</th><th>On time in full</th><th>Δ vs previous</th><th>Not fulfilled KG</th><th>% of its FC</th><th>Δ KG vs previous</th><th>Never dispatched KG</th><th>Floor balance / off-forecast KG</th><th>Net error KG</th><th>Abs error KG</th><th style="text-align:left">Risk</th><th style="text-align:left">Largest failure</th></tr></thead><tbody>'+
    shown.map(function(x){var f=fOf(x),rk=RA_RISK[x.risk],pct=x.f?x.miss/x.f:null;return '<tr'+(f?' class="click" data-f="'+esc(f)+'"':'')+' data-rak="'+esc(x.k)+'"><td style="text-align:left">'+esc(x.label)+'</td><td>'+fmtKg(x.f)+'</td><td>'+dkCf(x.otif)+'</td><td>'+chgPill(x.otif,x.potif,"up")+'</td>'+
      '<td class="ra-miss"><b>'+fmtKg(x.miss)+'</b><i class="ra-bar" style="width:'+(maxMiss?Math.round(x.miss/maxMiss*100):0)+'%"></i></td><td><span class="ra-d '+(pct!=null&&pct>=1-B.warn?"ra-neg":pct!=null&&pct>=1-B.good?"ra-warn":"ra-zero")+'">'+fmtPct(pct,1)+'</span></td><td>'+raD(x.dkg)+'</td>'+
      '<td>'+(x.under>0.5?'<span class="ra-neg">'+fmtKg(x.under)+'</span>':'—')+'</td><td>'+(x.over>0.5?'<span class="ra-warn">'+fmtKg(x.over)+'</span>':'—')+'</td><td>'+(x.abs<0.5?'—':'<span class="'+(x.net<0?"ra-neg":"ra-warn")+'">'+(x.net>=0?"+":"−")+fmtKg(Math.abs(x.net))+'</span>')+'</td><td>'+(x.abs<0.5?'—':fmtKg(x.abs))+'</td>'+
      '<td style="text-align:left">'+(rk?'<span class="ra-risk '+rk[1]+'">'+rk[0]+'</span>':'<span class="dk-small">—</span>')+'</td><td style="text-align:left" class="dk-small">'+(x.top?esc(RA_CAUSE[x.top]||x.top)+" "+fmtKg(x.by[x.top])+" KG":"—")+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">All '+N+'</td><td>'+fmtKg(R.f)+'</td><td>'+dkCf(R.otif)+'</td><td>'+chgPill(R.otif,pO,"up")+'</td><td><b>'+fmtKg(miss)+'</b></td><td>'+fmtPct(R.f?miss/R.f:null,1)+'</td><td>'+raD(P?miss-Math.max(0,P.R.f-pOk):null)+'</td><td>'+fmtKg(under)+'</td><td>'+fmtKg(R.over)+'</td><td>'+(R.over-under>=0?"+":"−")+fmtKg(Math.abs(R.over-under))+'</td><td>'+fmtKg(R.over+under)+'</td><td colspan="2"></td></tr></tbody></table></div>';
  var w=document.createElement("div");
  w.innerHTML=visual(12,"360° — every angle, every delta: "+dimName+(sort==="dpp"?", the values that fell the most":", by OTIF gap"),metaFor(sl),html,
    note("The same Daily FC matching read by "+RA_DIMS.map(function(d){return d[1].toLowerCase();}).join(", ")+". OTIF gap = ordered − on time in full (the order view; the Fulfillment delta is split in the panel at the top). Δ = against the previous period of the same length. Never dispatched = the backlog: short + nothing dispatched; floor balance / off-forecast = dispatched with no Daily FC behind it; net error = floor balance / off-forecast − never dispatched; abs error = the two added. Risk: short when never dispatched is more than twice the floor balance / off-forecast, excess the other way round. Click a row to filter the dashboard to it."));
  grid.insertBefore(w.firstChild,grid.firstChild);var sec=grid.firstChild;
  sec.querySelectorAll("[data-anseg=radim]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_ra_dim",b.getAttribute("data-v"));renderPage(true);});});
  sec.querySelectorAll("[data-anseg=rasort]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_ra_sort",b.getAttribute("data-v"));renderPage(true);});});
  var ab=sec.querySelector("#raAll");if(ab)ab.addEventListener("click",function(){lsSet("of_ra_all",!all);renderPage(true);});
  wireClicks(sec);}
var _pgRcaRA=pgRca;pgRca=function(el){_pgRcaRA(el);if(lsGet("of_rc_view","lines")!=="deck"&&S.rows.length){try{raPanel(el);}catch(e){console.error(e);}}};EXTRA_PAGES.rca=pgRca;
