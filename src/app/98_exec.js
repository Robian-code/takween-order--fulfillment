/* ================= Overview: order fulfillment at a glance — all products, each main product, by Source (v1.35) =================
   One panel directly under the KPI cards, for an executive reading of the Overview:
   · All products (highlighted): Fulfillment against its target, the delta split into Shortfall and Oversupply, the largest
     reason codes — each in % of the Daily FC and KG.
   · One tile per main product (largest Daily FC first, up to EX_MAX, the rest folded into "Other products"): its Source,
     its Fulfillment against its target, Daily FC → Dispatch, its delta and the reason codes that make it up.
   · By Source: each Source group's Fulfillment and delta (groups are whole products: Orvex, from both sources, is one).
   Every number is the dashboard's own. Fulfillment is agg() on the rows (the KPI card for all products, the Overall
   Summary's figure for a product). The delta and its reason codes come from the delta panel's cached split (fdCalc):
   every piece of it already carries its product — a code's order lines (o._f.p) and the KG with no order behind it
   (ats, at.p) — so nothing is matched again. Each tile is rounded top-down as the delta panel rounds (fdRound), so the
   codes shown add up to the tile's delta. Facts only: the same in both angles. With the deviation level "Whole
   selection" products net against each other, so the split by product is not shown there.                                  */
var EX_MAX=6,EX_TOP=3,EX_FOCUS=null;
function exSetMax(n){EX_MAX=Math.max(2,+n||6);} /* tests: force the "Other products" fold on two products */
/* side KG and each reason code's KG, per product, from the cached split */
function exSplit(D){var P={},get=function(p){p=p||"";return P[p]||(P[p]={sh:0,ov:0,rc:{}});};
  D.atoms.forEach(function(a){get(a.at&&a.at.p)[a.side==="short"?"sh":"ov"]+=a.kg;});
  D.rc.forEach(function(x,i){var add=function(p,kg){var c=get(p).rc;c[i]=(c[i]||0)+kg;};
    (x.ol||[]).forEach(function(q){add(q.o&&q.o._f?q.o._f.p:"",q.kg);});(x.ats||[]).forEach(function(t){add(t[0]&&t[0].p,t[1]);});});
  return P;}
function exMerge(P,list){var o={sh:0,ov:0,rc:{}};list.forEach(function(p){var s=P[p];if(!s)return;o.sh+=s.sh;o.ov+=s.ov;Object.keys(s.rc).forEach(function(i){o.rc[i]=(o.rc[i]||0)+s.rc[i];});});return o;}
/* shown numbers of one tile: the sides rounded to the delta, each code rounded inside its side (as fdShown / fdRcShown) */
function exShow(D,F,s){var sp=fdRound([F?s.sh/F*100:0,F?s.ov/F*100:0],1),sk=fdRound([s.sh,s.ov],0),out=[];
  [["short",0],["over",1]].forEach(function(z){var I=Object.keys(s.rc).map(Number).filter(function(i){return D.rc[i].side===z[0];});
    var p=fdRound(I.map(function(i){return F?s.rc[i]/F*100:0;}),1,sp[z[1]]),g=fdRound(I.map(function(i){return s.rc[i];}),0,sk[z[1]]);
    I.forEach(function(i,j){out.push({i:i,kg:s.rc[i],pt:p[j],kgS:g[j]});});});
  out.sort(function(a,b){return b.kg-a.kg;});
  return {sh:sp[0],ov:sp[1],tot:Math.round((sp[0]+sp[1])*10)/10,shKg:sk[0],ovKg:sk[1],tKg:sk[0]+sk[1],raw:s.sh+s.ov,codes:out};}
function exOnT(f,t){return f!=null&&Math.round(f*1000)>=Math.round(t*1000);} /* on the shown 0.1 %, as the tile shows it */
/* a product's target is its scorecard target; a tile of several products takes theirs, weighted by Daily FC (the
   targets dialog sets products only, so a fixed "all products" target would never follow an edit) */
function exTgt(list,by){if(list.length===1)return scTarget("fulfil",list[0]);var w=0,s=0;
  list.forEach(function(p){var f=0;(by[p]||[]).forEach(function(r){f+=r.f||0;});if(f>0){w+=f;s+=f*scTarget("fulfil",p);}});return w>0?s/w:scTarget("fulfil","");}
/* everything the panel shows, for the page and the tests */
function exData(sl){var D=fdCalc(sl),m=agg(sl.rows),split=(S.settings.grain||"p_s")!=="all",P=split?exSplit(D):{},by={},src=!!srcAttr();
  sl.rows.forEach(function(r){(by[r.p]||(by[r.p]=[])).push(r);});
  var prods=Object.keys(by).filter(Boolean).map(function(p){return {p:p,m:agg(by[p])};}),fc=prods.filter(function(x){return x.m.f>0;}).sort(function(a,b){return b.m.f-a.m.f||(a.p<b.p?-1:1);}),
    nofc=prods.filter(function(x){return !(x.m.f>0)&&x.m.a>0;}).sort(function(a,b){return b.m.a-a.m.a;});
  var keep=fc.length<=EX_MAX?fc:fc.slice(0,EX_MAX-1),fold=fc.length<=EX_MAX?[]:fc.slice(EX_MAX-1);
  function tile(name,list,mm,sub){var s=split?exMerge(P,list):null,F=mm.f||0,dAF=mm.V?mm.V.DEV_AF:(s?s.sh+s.ov:0),t=exTgt(list,by),
      std=mm.fulfil!=null&&Math.abs((1-mm.fulfil)-Math.min(1,F?dAF/F:0))<0.0005,g=src?uniq(list.map(function(p){return ((by[p]||[])[0]||{}).srcg||"";}).filter(Boolean)):[];
    return {name:name,list:list,sub:sub||"",m:mm,t:t,tw:list.length>1,on:F>0&&exOnT(mm.fulfil,t),src:g.length===1?g[0]:g.length?"Mixed sources":"",srcAll:g.join(", "),X:s?exShow(D,F,s):null,clamp:F?dAF>F:false,std:std};}
  var all=tile("All products",fc.map(function(x){return x.p;}).concat(nofc.map(function(x){return x.p;})),m,fc.length+" product"+(fc.length===1?"":"s")+" with a Daily FC");
  all.src="";all.X=exShow(D,m.f||0,{sh:D.short,ov:D.over,rc:D.rc.reduce(function(o,x,i){o[i]=x.kg;return o;},{})}); /* the delta panel's own figures, at every deviation level */
  var tiles=keep.map(function(x){return tile(x.p,[x.p],x.m);});
  if(fold.length){var L=fold.map(function(x){return x.p;}),R=[];L.forEach(function(p){Array.prototype.push.apply(R,by[p]);});tiles.push(tile("Other products",L,agg(R),L.join(", ")));}
  var groups=src?srcGroups(sl.rows).map(function(G){var L=uniq(G.rows.map(function(r){return r.p;})).filter(Boolean);return tile(G.grp,L,agg(G.rows),prodsIn(G.rows).join(", "));}):[];
  return {D:D,split:split,all:all,tiles:tiles,groups:groups,nofc:nofc.map(function(x){return {p:x.p,a:x.m.a};}),P:P};}
function exTgtTxt(o){return pctOf(o.t,Math.round(o.t*1000)%10?1:0);}
function exTileHtml(o,D,name){var m=o.m,X=o.X,codes=X?X.codes.filter(function(c){return c.kgS>0||c.pt>0;}):[],top=codes.slice(0,EX_TOP),rest=codes.slice(EX_TOP);
  var st=m.f>0?'<span class="exo-st '+(o.on?"ok":"no")+'"'+(o.tw?' title="The products’ targets, weighted by their Daily FC"':'')+'>'+(o.on?"✓ On target":"▼ Below target")+" · "+esc(exTgtTxt(o))+'</span>':'';
  var h='<div class="exo-m"><div class="exo-h">'+(name||'<b>'+esc(o.name)+'</b>')+(o.src?'<span class="exo-src" title="'+esc("Source (item master)"+(o.srcAll&&o.srcAll!==o.src?": "+o.srcAll:""))+'">'+esc(o.src)+'</span>':'')+'</div>'+(o.sub?'<div class="exo-fd">'+esc(o.sub)+'</div>':'')+
    '<div class="exo-big"><span class="exo-v">'+esc(fmtPct(m.fulfil,1))+'</span><span class="exo-k">Fulfillment</span>'+st+'</div>'+
    '<div class="exo-fd">Daily FC '+esc(fmtKg(m.f))+' KG → Dispatch '+esc(fmtKg(m.a))+' KG</div>';
  if(!X)return h+'</div>';
  var sh=function(c){return X.raw>0?Math.round(c/X.raw*100)+"% of this delta":"";};
  h+='<div class="exo-d">Delta <b>'+esc(pctPts(X.tot))+'</b> of the Daily FC · <b>'+esc(fmtKg(X.tKg))+'</b> KG</div>'+
    '<div class="exo-sd">Shortfall '+esc(pctPts(X.sh))+' · '+esc(fmtKg(X.shKg))+' KG &nbsp;·&nbsp; Oversupply '+esc(pctPts(X.ov))+' · '+esc(fmtKg(X.ovKg))+' KG</div></div>';
  if(codes.length){var oPt=Math.round((X.tot-top.reduce(function(a,c){return a+c.pt;},0))*10)/10,oKg=X.tKg-top.reduce(function(a,c){return a+c.kgS;},0),oRaw=rest.reduce(function(a,c){return a+c.kg;},0);
    h+='<div class="exo-rc">'+top.map(function(c){return '<span title="'+esc(sh(c.kg))+'">'+esc(fdRcName(D.rc[c.i]))+(D.rc[c.i].fam?' <i>'+esc(suRcFamName(D.rc[c.i].fam))+'</i>':'')+'</span><em>'+esc(pctPts(c.pt))+'</em><em>'+esc(fmtKg(c.kgS))+' KG</em>';}).join("")+
      (rest.length?'<span class="oth" title="'+esc(sh(oRaw))+'">Other codes ('+rest.length+')</span><em class="oth">'+esc(pctPts(oPt))+'</em><em class="oth">'+esc(fmtKg(oKg))+' KG</em>':'')+'</div>';}
  if(o.warn)h+='<div class="exo-warn">'+esc(o.warn)+'</div>';
  return h;}
function exSrcHtml(E){if(!E.groups.length)return "";
  return '<div class="exo-srcs"><b>By Source</b>'+E.groups.map(function(g){return '<span class="exo-sg" title="'+esc(g.sub)+'"><i>'+esc(g.name)+'</i> '+(g.m.f>0?'<b>'+esc(fmtPct(g.m.fulfil,1))+'</b> Fulfillment'+(g.X?' · Delta '+esc(pctPts(g.X.tot))+' · '+esc(fmtKg(g.X.tKg))+' KG':'')+
    ' <span class="exo-st '+(g.on?"ok":"no")+'"'+(g.tw?' title="The products’ targets, weighted by their Daily FC"':'')+'>'+(g.on?"✓ on target":"▼ below target")+'</span>':'no Daily FC'+(g.X&&g.X.tKg?' · Oversupply '+esc(fmtKg(g.X.tKg))+' KG':''))+'</span>';}).join("")+'</div>';}
/* Excel and the visual's export: the same figures as two tables (hidden on screen and from screen readers: the tiles carry them) */
function exTables(E){var D=E.D,row=function(o,kind){var X=o.X,F=o.m.f>0;return '<tr><td style="text-align:left">'+esc(o.name)+'</td><td style="text-align:left">'+esc(kind==="src"?"Source group":o.srcAll||"")+'</td><td>'+fmtKg(o.m.f)+'</td><td>'+fmtKg(o.m.a)+'</td><td>'+(F?fmtPct(o.m.fulfil,1):"—")+'</td><td>'+(F?pctOf(o.t,1):"—")+'</td><td>'+(F?(o.on?"On target":"Below target"):"No Daily FC")+'</td>'+
      (X?'<td>'+(F?pctPts(X.tot):"—")+'</td><td>'+fmtKg(X.tKg)+'</td><td>'+(F?pctPts(X.sh):"—")+'</td><td>'+fmtKg(X.shKg)+'</td><td>'+(F?pctPts(X.ov):"—")+'</td><td>'+fmtKg(X.ovKg)+'</td>':'<td>—</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>')+'</tr>';};
  var t1='<table class="exo-tbl"><thead><tr><th>Product or group</th><th>Source</th><th>Daily FC KG</th><th>Dispatch KG</th><th>Fulfillment</th><th>Target</th><th>Status</th><th>Delta % of its Daily FC</th><th>Delta KG</th><th>Shortfall % of its Daily FC</th><th>Shortfall KG</th><th>Oversupply % of its Daily FC</th><th>Oversupply KG</th></tr></thead><tbody>'+
    row(E.all)+E.tiles.map(function(o){return row(o);}).join("")+E.groups.map(function(o){return row(o,"src");}).join("")+'</tbody></table>';
  var t2='<table class="exo-tbl"><thead><tr><th>Product or group</th><th>Reason code</th><th>Family</th><th>Side</th><th>% of its Daily FC</th><th>KG</th></tr></thead><tbody>'+
    [E.all].concat(E.tiles).map(function(o){return (o.X?o.X.codes:[]).filter(function(c){return c.kgS>0||c.pt>0;}).map(function(c){var x=D.rc[c.i];return '<tr><td style="text-align:left">'+esc(o.name)+'</td><td style="text-align:left">'+esc(fdRcName(x))+'</td><td style="text-align:left">'+esc(x.fam?suRcFamName(x.fam):"—")+'</td><td style="text-align:left">'+(x.side==="short"?"Shortfall":"Oversupply")+'</td><td>'+pctPts(c.pt)+'</td><td>'+fmtKg(c.kgS)+'</td></tr>';}).join("");}).join("")+'</tbody></table>';
  return '<div class="sr" aria-hidden="true">'+t1+t2+'</div>';} /* a table never shrinks below its content: the 1 px box is a div, or the hidden tables widen the scroll area */
/* v2.12: the Trade direct (Meridian) products under Exhibit 1, whenever Trade data is loaded or updated — the Overall Summary's
   combined-view rows for the supplier-direct population (mtCombined: same slice, same 1:1 proxy, same Source labels), so the
   two pages always agree. Modeled, never part of the tiles above or of any KPI. Excluded Trade rows are counted, not shown. */
function exTradeHtml(sl){if(!S.mt||!S.mt.rows||!S.mt.rows.length||typeof mtCombined!=="function")return "";
  var C=mtCombined(sl),P=C.prods.filter(function(x){return !!x.tr;}),st=mtStats(mtSlice(sl));if(!P.length&&!st.exN&&!(typeof mtOutsideProds==="function"&&mtOutsideProds(sl).list.length))return "";
  var kg=function(v){return v==null?"—":fmtKg(v);},pc=function(v){return v==null?"—":fmtPct(v,1)+" (modeled)";},
    row=function(nm,src,x,basis,cls){return '<tr'+(cls?' class="'+cls+'"':'')+'><td style="text-align:left">'+esc(nm)+'</td><td style="text-align:left">'+esc(src)+'</td><td>'+kg(x.f)+'</td><td>'+kg(x.a)+'</td><td>'+kg(x.cdp)+'</td><td>'+pc(x.fulfil)+'</td><td>'+pc(x.cov)+'</td><td style="text-align:left">'+esc(basis)+'</td></tr>';};
  var body=P.length?'<div class="tblwrap"><table class="mx exo-mt"><thead><tr><th style="text-align:left">Population</th><th style="text-align:left">Source</th><th>Daily FC KG</th><th>Dispatch KG</th><th>CDP KG</th><th>Daily Fulfillment</th><th>Monthly Fulfillment</th><th style="text-align:left">Basis</th></tr></thead><tbody>'+
    P.map(function(x){return row(x.p,x.src,x.tr,"1:1 proxy — modeled");}).join("")+(P.length>1?row("Trade direct (Meridian) — all products",C.mix.tr,C.tr,"1:1 reporting proxy — modeled, not transaction-verified","tot"):"")+'</tbody></table></div>':
    '<p class="exo-mtnote">No eligible Trade sales in these dates and slicers.</p>';
  var ex=st.exN?' '+st.exN+' Trade row'+(st.exN===1?" is":"s are")+' excluded ('+esc(fmtKg(st.exKg))+' KG) until resolved'+(typeof mtWhyProds==="function"?': '+Object.keys(st.ex).map(function(k){var ps=mtWhyProds(st.ex[k]);return esc(MT_WHY[k])+(ps?" ("+esc(ps)+")":"");}).join(" · "):'')+' — Overall Summary → Trade direct sales; a product sold from the Meridian application can be counted on the Data page (Meridian box).':''; /* v3.0.4: the products and reasons by name */
  return '<div class="exo-trade" role="group" aria-label="Trade direct (Meridian), modeled"><div class="exo-mthead"><b>Trade direct (Meridian) — modeled</b><span>Supplier-direct Trade/Imports sales as a 1:1 reporting proxy (CDP = Daily FC = Dispatch = the net sales KG). Not part of the tiles above or any KPI; the Overall Summary’s Combined management view adds them to the workbook.</span></div>'+body+(ex?'<p class="exo-mtnote">'+ex+'</p>':'')+(typeof mtOutsideHtml==="function"?mtOutsideHtml(sl):'')+'</div>';} /* v3.0.4: products not shown here, by name */
/* v2.12: Exhibit 1 with the Trade rows only — the workbook has no rows, or no Daily FC, for these slicers (a Trade-only product, a month not loaded yet) */
function exTradeOnly(sl){var tr=exTradeHtml(sl);if(!tr)return "";
  return visual(12,"Order fulfillment — products at a glance",metaFor(sl),'<div class="exo"><div class="exo-nofc">'+(sl.rows.length?"No Daily FC in these dates":"No workbook rows for these slicers")+', so the workbook products have no fulfillment to read here.</div>'+tr+'</div>',note("The Trade direct rows are the Overall Summary’s: a 1:1 reporting proxy, modeled, never part of any KPI."));}
function exPanel(sl){var E=exData(sl),D=E.D,cur=S.f.p||[];
  if(!(E.all.m.f>0))return exTradeOnly(sl); /* no Daily FC in the dates: nothing to read in the tiles, as the delta panel; v2.12: the Trade rows still show */
  var warn=fdWarnText(D," in each tile");
  if(!warn)E.tiles.forEach(function(o){if(o.X&&(!o.std||o.clamp))o.warn=fdWarnText({std:o.std,clamp:o.clamp,delta:o.m.fulfil==null?null:1-o.m.fulfil,devPct:o.m.f?o.X.raw/o.m.f:null});});
  var tiles=E.tiles.map(function(o){var one=o.list.length===1,on=one&&cur.length===1&&cur[0]===o.list[0],key=JSON.stringify(o.list);
    var btn='<button type="button" class="exo-btn" aria-pressed="'+(on?"true":"false")+'" title="'+esc(on?"Clear the product filter":"Filter the dashboard to "+(one?o.name:"these products: "+o.list.join(", ")))+'"><b>'+esc(o.name)+'</b></button>';
    return '<div class="exo-t'+(on?" on":"")+'" data-exo-p="'+esc(key)+'" style="border-top:3px solid '+esc(one?prodColor(o.list[0]):"var(--faint)")+'">'+exTileHtml(o,D,btn)+'</div>';}).join("");
  var noSplit=E.split?"":'<div class="exo-warn">The deviation level is “Whole selection” (Formulas page): products net against each other, so the delta is not split by product. Choose a level that includes the product to see each product’s delta and reason codes.</div>';
  var nofc=E.nofc.length?'<div class="exo-nofc">Dispatched with no Daily FC in the dates: '+E.nofc.map(function(x){return esc(x.p)+" ("+fmtKg(x.a)+" KG)";}).join(", ")+' — counted in the Oversupply of All products.</div>':"";
  var body='<div class="exo"><div class="exo-all" role="group" aria-label="All products">'+exTileHtml(E.all,D)+'</div>'+(warn?'<div class="exo-warn">'+esc(warn)+'</div>':'')+noSplit+'<div class="exo-tiles">'+tiles+'</div>'+nofc+exSrcHtml(E)+exTradeHtml(sl)+exTables(E)+'</div>';
  return visual(12,"Order fulfillment — products at a glance",metaFor(sl),body,note("Fulfillment and the delta are the dashboard’s own measures (Formulas page). Each tile’s reason codes come from the delta panel’s split and add up to its delta, in % of that tile’s Daily FC and KG. Target: the scorecard’s Order Fulfillment target (for several products, theirs weighted by Daily FC). Click a product to filter the dashboard."));}
function exOverview(el){var sl=slice();var k=el.querySelector(".kpis")||el.querySelector(":scope > .cc")||el.querySelector(".hero")||el.querySelector(".pagehead");if(!k||!k.parentNode)return; /* under the KPI cards; on the Dune overview under its cards (.cc) */
  var html=sl.rows.length?exPanel(sl):exTradeOnly(sl);if(!html)return;var w=document.createElement("div");w.innerHTML='<div class="grid exo-grid">'+html+'</div>';var box=w.firstChild;k.parentNode.insertBefore(box,k.nextSibling);
  box.querySelectorAll("[data-exo-p]").forEach(function(n){n.addEventListener("click",function(){var key=n.getAttribute("data-exo-p")||"[]",L=JSON.parse(key);EX_FOCUS=key;if(L.length===1)toggleFilter("p",L[0]);else if(L.length)applyFilters({p:L});});});
  if(EX_FOCUS){var back=Array.prototype.filter.call(box.querySelectorAll("[data-exo-p]"),function(n){return n.getAttribute("data-exo-p")===EX_FOCUS;})[0],b=back&&back.querySelector(".exo-btn");EX_FOCUS=null;if(b)b.focus({preventScroll:true});} /* the page redraws on a filter: keep the keyboard where it was */
  srcExNums(el);}
var _pgOverviewEX=pgOverview;pgOverview=function(el){_pgOverviewEX(el);try{exOverview(el);}catch(e){console.error(e);}};
