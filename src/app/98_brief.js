/* ================= Executive Brief — order fulfillment in 30 seconds (v2.5.0) =================
   One screen for the CEO, the CCO and senior management, read top to bottom:
   · first 5 seconds — Fulfillment %, Fulfillment Delta % and Attainment %, for the operational period under the title;
   · Actual Sales as reported (43_salesasof.js) — value, volume, the date they are reported through, achievement only
     against a budget; a supporting commercial figure, never one of the supply-chain KPIs;
   · next 5 seconds — Orvex combined with its TAKWEEN items and its Trade/Imports items beneath it (each measured on its
     own rows, never averaged), Lumora, and Trade direct (Meridian) as modeled 1:1 coverage, labelled apart;
   · next 10 seconds — why the delta: Shortfall and Oversupply in points of the Daily FC, the three largest reason codes
     with what each means and how much of it was set by hand, and the line that ties them to the delta;
   · final 10 seconds — one conclusion (facts) and the three largest issues (product × reason code, by KG). The Admin
     angle reads the corrective action and the owner set in the 360° stand-up list ("No owner set yet" otherwise: an
     owner is never invented); the management angle reads what each issue means, with no instruction or owner.
   Every number is the engine's own: agg() on the slice, the delta panel's cached split (fdCalc, through exData of the
   Overview's products-at-a-glance), the reason-code card (rccData), the Meridian proxy (mtSlice / mtStats) and the Sales
   page's own reading (salesView, sagg, budSum). Nothing is recalculated here. No charts, no tables on screen: a hidden
   table carries the figures for Excel ("what is on screen") and the KPI row is a .kpis row, so the existing drill-down
   opens the rows behind Fulfillment and Attainment. Each card links to the page with the detail.                       */
var XB_PRODS=[["Orvex",/^orvex$/i],["Lumora",/^lumora$/i]];
function xbFind(by,re){return Object.keys(by).filter(function(k){return re.test(String(k).trim());})[0]||null;}
function xbTag(h){var t=h==null?"Rule":h<0.0005?"Inferred":h>=0.9995?"Set by hand":pctOf(h,0)+" by hand";return '<span class="xb-tg'+(h!=null&&h>=0.0005?" hand":"")+'" title="'+esc(xbHand(h))+'">'+esc(t)+'</span>';}
function xbHand(h){return h==null?"Confirmed by rule: from the matching, with no order line behind it":h>=0.9995?"Set by hand in the stand-up":h<0.0005?"Inferred: suggested from the 360° group, not yet set by hand":pctOf(h,0)+" set by hand, the rest inferred (suggested from the 360° group)";}
/* everything the page shows, for the page and the tests */
function xbData(sl){sl=sl||slice();var m=agg(sl.rows),E=exData(sl),D=E.D,A=E.all.X,X=fdShown(D),F=m.f||0,o={sl:sl,m:m,E:E,D:D,F:F};
  o.fulfil=m.fulfil;o.attain=m.attain;o.t=E.all.t;o.on=E.all.on;
  o.delta=D.delta==null?null:Math.round(D.delta*1000)/10;o.split=A?A.tot:null;o.sh=A?A.sh:null;o.ov=A?A.ov:null;o.shKg=A?A.shKg:0;o.ovKg=A?A.ovKg:0;o.raw=A?A.raw:0;
  o.shShare=A&&A.raw>0?D.short/A.raw:null;o.ovShare=A&&A.raw>0?D.over/A.raw:null;
  o.std=!!D.std&&!D.clamp;o.warn=fdWarnText(D)||"";o.ref=m.fulfil==null?null:Math.round((1-m.fulfil)*1000)/10;
  o.recon=o.std&&o.delta!=null&&o.split!=null&&Math.abs(Math.round((o.sh+o.ov)*10)/10-o.delta)<0.05&&Math.abs(o.split-o.delta)<0.05;
  var by={};sl.rows.forEach(function(r){(by[r.p]||(by[r.p]=[])).push(r);});
  o.prods=XB_PRODS.map(function(z){var p=xbFind(by,z[1]);if(!p)return {name:z[0],none:true};var R=by[p],mm=agg(R),t=scTarget("fulfil",p);return {name:z[0],p:p,m:mm,t:t,on:mm.f>0&&exOnT(mm.fulfil,t),R:R};});
  var sh=o.prods[0];if(sh&&!sh.none){sh.src=!!srcAttr();sh.xsOn=!!(S.f.xs&&S.f.xs.length);if(sh.src&&!sh.xsOn){var g={};sh.R.forEach(function(r){var k=r.xs==="TAKWEEN"||r.xs==="Trade/Imports"?r.xs:"other";(g[k]||(g[k]=[])).push(r);});
    sh.xs=["TAKWEEN","Trade/Imports"].map(function(k){return {k:k,m:g[k]?agg(g[k]):null};});var oF=g.other?agg(g.other).f||0:0;sh.otherShare=sh.m.f?oF/sh.m.f:0;}}
  o.prods.forEach(function(p){delete p.R;});
  if(typeof mtSlice==="function"&&S.mt&&S.mt.rows&&S.mt.rows.length){var L=mtSlice(sl),st=mtStats(L);o.trade={n:st.ok,kg:st.okKg,cov:st.okKg>0?1:null,ex:st.exN,exKg:st.exKg,all:mtRows().length,inSl:L.length};}
  /* the three largest reason codes of the whole delta, with what each means and how much was set by hand */
  var allC=(A?A.codes:[]).filter(function(c){return c.kgS>0||c.pt>0;}),restC=allC.slice(3);
  o.rest=restC.length?{n:restC.length,pt:Math.round(((A?A.tot:0)-allC.slice(0,3).reduce(function(a,c){return a+c.pt;},0))*10)/10}:null;
  o.codes=allC.slice(0,3).map(function(c){var x=D.rc[c.i],Z=rccData(D,X,c.i)||{};
    return {i:c.i,name:fdRcName(x)+(x.fam?" · "+suRcFamName(x.fam):""),side:x.side,pt:c.pt,kg:c.kgS,share:A.raw>0?c.kg/A.raw:null,desc:Z.desc||"",hand:Z.hand==null?null:Z.hand,act:Z.act||""};});
  /* the three largest issues: product × reason code by KG (the whole delta when the deviation level nets products) */
  var notes=((typeof suStore==="function"?suStore():null)||{}).notes||{},I=[];
  if(E.split)E.tiles.forEach(function(t){(t.X?t.X.codes:[]).forEach(function(c){if(c.kgS>0)I.push({prod:t.name,list:t.list,i:c.i,kg:c.kg,kgS:c.kgS,pt:c.pt});});});
  else (A?A.codes:[]).forEach(function(c){if(c.kgS>0)I.push({prod:"All products",list:null,i:c.i,kg:c.kg,kgS:c.kgS,pt:c.pt});});
  o.issues=I.sort(function(a,b){return b.kg-a.kg;}).slice(0,3).map(function(s){var x=D.rc[s.i],L=(x.ol||[]).filter(function(l){return !s.list||s.list.indexOf(l.o&&l.o._f?l.o._f.p:"")>=0;}),own={},hk=0,lk=0;
    L.forEach(function(l){var n=notes[l.o.key];if(n&&n.owner)own[n.owner]=(own[n.owner]||0)+l.kg;lk+=l.kg;if(!l.o._sug)hk+=l.kg;});
    var O=Object.keys(own).sort(function(a,b){return own[b]-own[a];});
    return {prod:s.prod,i:s.i,name:fdRcName(x)+(x.fam?" · "+suRcFamName(x.fam):""),side:x.side,kg:s.kgS,pt:s.pt,ptAll:F?Math.round(s.kg/F*1000)/10:null,
      act:rccAct(x)||"",desc:rccDesc(x)||"",owners:O,fn:typeof CM_ROLE!=="undefined"&&CM_ROLE[x.k]||"",hand:x.side==="short"&&x.k!=="ushort"&&lk>0?hk/lk:null};});
  return o;}
function xbT(t){return pctOf(t,Math.round(t*1000)%10?1:0);}
function xbStatus(f,t,on){return f==null?"":on?"On target · "+xbT(t):pctPts(Math.round((t-f)*1000)/10)+" below its "+xbT(t)+" target";}
function xbConclusion(o,sa){var c=o.codes[0],P=o.prods.filter(function(p){return !p.none&&p.m.f>0;});
  return fmtPct(o.fulfil,1)+" Fulfillment, "+(o.on?"on its "+xbT(o.t)+" target":pctPts(Math.round((o.t-o.fulfil)*1000)/10)+" below its "+xbT(o.t)+" target")+
    (o.recon?": the "+pctPts(o.delta)+" delta is "+pctPts(o.sh)+" shortfall + "+pctPts(o.ov)+" oversupply":": a "+pctPts(o.delta)+" delta; |Dispatch − Daily FC| splits into "+pctPts(o.sh)+" shortfall and "+pctPts(o.ov)+" oversupply")+(c?", led by “"+c.name+"” ("+pctPts(c.pt)+")":"")+
    (P.length?"; "+P.map(function(p){return p.name+" "+fmtPct(p.m.fulfil,1);}).join(", "):"")+".";}
function xbHeadline(o){return "Fulfillment "+fmtPct(o.fulfil,1)+" — "+(o.on?"on target":pctPts(Math.round((o.t-o.fulfil)*1000)/10)+" below target")+"; delta "+pctPts(o.delta);}
function xbGo(page,view,label){return '<button type="button" class="xb-go" data-xbgo="'+page+'"'+(view?' data-xbview="'+view+'"':'')+'>'+esc(label)+' →</button>';}
/* the Actual Sales strip */
function xbSalesHtml(sa){if(!sa.has)return '<div class="xb-sales" role="group" aria-label="Actual Sales"><div class="xb-sh"><b>Actual Sales — Reporting Date Not Available</b>'+xbGo("data","","Data page")+'</div><div class="xb-sn">No sales actual is loaded, so no reporting date can be given. Fulfillment and its delta above do not depend on it.</div></div>';
  var head=sa.reported?"Actual Sales — Reported Through "+dLabel(sa.reported,true):"Actual Sales — no sales reported in the period";
  var fig=sa.reported?(sa.hasV?'<span class="xb-sf"><b>'+esc(fmtShort(sa.v))+'</b> '+esc(sa.cur)+'<i>Sales value</i></span>':'')+'<span class="xb-sf"><b>'+esc(fmtShort(sa.q))+'</b> '+esc(unitLabel(sa.unit))+'<i>Sales volume</i></span>'+
    (sa.ach!=null?'<span class="xb-sf"><b>'+esc(fmtPct(sa.ach,1))+'</b><i>Achievement to date (volume'+(sa.achV!=null?"; value "+esc(fmtPct(sa.achV,1)):"")+')</i></span>':''):'';
  var W=[],N=[];
  if(sa.stale!=null)W.push((sa.asOf?"As of the date chosen, sales":"Sales")+" cover "+dLabel(sa.from)+" – "+dLabel(sa.reported)+", fulfillment "+dLabel(sa.from)+" – "+dLabel(sa.actualTo)+": sales stop "+sa.stale+" day"+(sa.stale===1?"":"s")+" earlier.");
  if(!sa.reported&&!sa.warn.length)W.push(sa.latestAll<sa.from?"Sales are loaded up to "+dLabel(sa.latestAll,true)+", before the period starts ("+dLabel(sa.from,true)+").":"No sales rows are dated "+dLabel(sa.from)+" – "+dLabel(sa.to,true)+".");
  Array.prototype.push.apply(W,sa.warn);
  if(sa.missing.length)N.push(sa.missing.length+" day"+(sa.missing.length===1?"":"s")+" with no sales rows ("+sa.missing.slice(0,3).map(function(d){return dLabel(d);}).join(", ")+(sa.missing.length>3?" …":"")+"): missing, not counted as zero");
  if(sa.hand.length)N.push("Dated by hand at import: "+sa.hand.map(function(h){return h.name+" (as of "+dLabel(h.asOf,true)+")";}).join(", "));
  if(sa.snaps.length)N.push("Cumulative snapshot"+(sa.snaps.length>1?"s":"")+": "+sa.snaps.map(function(x){return "1 – "+dLabel(x.asOf,true);}).join(", ")+" (the latest total, not a sum of snapshots)");
  if(sa.loadedAt)N.push("Last file loaded "+dLabel(sa.loadedAt)+" (a load date, not a sales date)");
  if(sa.hasB&&sa.ach==null&&sa.reported)N.push("No budget for these dates, so no achievement");
  if(sa.meridian)N.push("Meridian Trade direct (modeled) is not added to Actual Sales");
  Array.prototype.push.apply(N,sa.notes);
  return '<div class="xb-sales" role="group" aria-label="Actual Sales"><div class="xb-sh"><b>'+esc(head)+'</b><span class="xb-sp">Supporting figure — not a supply-chain KPI</span><label class="xb-asof">As of <input type="date" id="xbAsOf" min="'+esc(sa.from)+'" max="'+esc(sa.periodTo)+'" value="'+esc(sa.asOf||"")+'" title="Empty: the latest reported date. Pick a date to read the sales reported up to it."></label>'+xbGo("sales","","Sales page")+'</div>'+
    '<div class="xb-sfs">'+fig+(sa.txFrom?'<span class="xb-sp">Sales dated '+esc(dLabel(sa.txFrom))+' – '+esc(dLabel(sa.reported))+(sa.snaps.length?' (a cumulative snapshot, then transactions)':'')+'</span>':'')+'</div>'+
    (W.length?'<div class="xb-sw">'+W.map(function(w){return '<div>⚠ '+esc(w)+'</div>';}).join("")+'</div>':'')+
    (N.length?'<div class="xb-sn">'+N.map(esc).join(" · ")+'</div>':'')+'</div>';}
function xbProdHtml(o){var cells=o.prods.map(function(p){if(p.none)return '<div class="xb-p"><span class="xb-pl">'+esc(p.name)+'</span><b class="xb-pv">—</b><span class="xb-ps">Not in the selected data</span></div>';
    if(!(p.m.f>0))return '<div class="xb-p"><span class="xb-pl">'+esc(p.name)+'</span><b class="xb-pv">—</b><span class="xb-ps">No Daily FC in the dates</span></div>';
    var sub=p.xs?'<span class="xb-px">'+p.xs.map(function(x){return '<span>'+esc(x.k==="TAKWEEN"?"TAKWEEN items":"Trade/Imports items")+' <b>'+esc(x.m&&x.m.f>0?fmtPct(x.m.fulfil,1):"—")+'</b></span>';}).join("")+'</span>'+(p.otherShare>0.0005?'<span class="xb-ps">'+esc(pctOf(p.otherShare,1))+' of its Daily FC is on items with no Source</span>':''):
      (p.name==="Orvex"&&p.src===false?'<span class="xb-ps">The TAKWEEN / Trade/Imports split needs the item master’s Source column</span>':'');
    return '<div class="xb-p" data-drillp="'+esc(p.p)+'"><div class="kpi xb-pk"><div class="k">Fulfillment</div><div class="val">'+esc(fmtPct(p.m.fulfil,1))+'</div><div class="d">'+esc(p.name+(p.xsOn?" — Item source: "+S.f.xs.join(", "):p.name==="Orvex"&&p.xs?" — combined":""))+'</div></div>'+
      '<span class="xb-st '+(p.on?"ok":"no")+'">'+esc(xbStatus(p.m.fulfil,p.t,p.on))+'</span>'+sub+'</div>';}).join("");
  var T=o.trade,tr='<div class="xb-p xb-mod"><span class="xb-pl">Trade direct (Meridian)</span>'+(T&&T.cov?'<b class="xb-pv">'+esc(fmtPct(T.cov,0))+'</b><span class="xb-tag">Modeled — not measured</span><span class="xb-ps">Coverage of '+esc(fmtKg(T.n))+' eligible 1:1 records · '+esc(fmtKg(T.kg))+' KG (CDP = Daily FC = Dispatch)</span>':
    '<b class="xb-pv">—</b><span class="xb-ps">'+(!T?"No Meridian Trade file loaded":!T.inSl?"No Meridian record under the current dates and slicers":"No eligible Meridian record in the dates")+'</span>')+(T&&T.ex?'<span class="xb-ps">'+esc(fmtKg(T.ex))+' excluded ('+esc(fmtKg(T.exKg))+' KG): see the Meridian panel on the Data page</span>':'')+'</div>';
  return '<section class="xb-card" aria-label="Product fulfillment"><div class="xb-ch"><h3>Product fulfillment</h3>'+xbGo("summary","","Overall Summary")+'</div><div class="xb-ps3">'+cells+tr+'</div>'+
    '<div class="xb-foot">Measured: Orvex, Lumora. Modeled: Trade direct, kept out of the TAKWEEN figures.</div></section>';}
function xbWhyHtml(o){var codes=o.codes.map(function(c,k){return '<li><span class="xb-rn">'+(k+1)+'</span><div><b>'+esc(c.name)+'</b> <em>'+esc(pctPts(c.pt))+' of the Daily FC</em><span class="xb-side">'+(c.side==="short"?"Shortfall":"Oversupply")+'</span>'+xbTag(c.hand)+
    (c.desc?'<div class="xb-rd">'+esc(c.desc)+'</div>':'')+'</div></li>';}).join("");
  var rec=o.recon?pctPts(o.sh)+" + "+pctPts(o.ov)+" = Delta "+pctPts(o.delta)+" = 100% − Fulfillment "+fmtPct(o.fulfil,1)+" ✓":o.warn;
  return '<section class="xb-card" aria-label="Why the delta"><div class="xb-ch"><h3>Why the delta</h3>'+xbGo("rca","cc","Fulfillment 360°")+'</div>'+
    '<div class="xb-sides"><div><span>Shortfall</span><b>'+esc(pctPts(o.sh))+'</b><i>of the Daily FC · '+esc(o.shShare==null?"—":pctOf(o.shShare,0))+' of the delta</i></div><div><span>Oversupply</span><b>'+esc(pctPts(o.ov))+'</b><i>of the Daily FC · '+esc(o.ovShare==null?"—":pctOf(o.ovShare,0))+' of the delta</i></div></div>'+
    (codes?'<ol class="xb-rc">'+codes+'</ol>'+(o.rest?'<div class="xb-ps xb-oth">Other codes ('+o.rest.n+'): '+esc(pctPts(o.rest.pt))+' of the Daily FC — the codes add up to the split</div>':''):'<div class="xb-ps">No reason code in the dates.</div>')+'<div class="xb-foot'+(o.recon?"":" xb-warn")+'">'+esc(rec)+'</div></section>';}
function xbDecHtml(o,sa){var A=pvA(),is=o.issues.map(function(s,k){var own=s.owners.length?s.owners.slice(0,2).join(", ")+(s.owners.length>2?" +"+(s.owners.length-2):""):"not set yet";
    return '<li><span class="xb-rn">'+(k+1)+'</span><div><b>'+esc(s.prod)+': '+esc(s.name)+'</b> <em title="'+esc(pctPts(s.pt)+" of "+(s.prod==="All products"?"the":s.prod+"’s")+" Daily FC")+'">'+esc(fmtKg(s.kg))+' KG · '+esc(pctPts(s.pt))+'</em>'+xbTag(s.hand)+
      (A?'<div class="xb-ra"><span>Action</span> '+esc(s.act||"—")+'</div><div class="xb-ro"><span>Owner</span> '+esc(own)+(s.fn?' · <span>Function</span> '+esc(s.fn)+' (suggested)':'')+'</div>':'<div class="xb-rd">'+esc(s.desc||"—")+'</div>')+
      '</div></li>';}).join("");
  return '<section class="xb-card" aria-label="'+esc(pv("Executive decisions","What needs attention"))+'"><div class="xb-ch"><h3>'+esc(pv("Executive decisions","What needs attention"))+'</h3>'+xbGo("rca","cc","Command Center")+'</div>'+
    '<p class="xb-conc">'+esc(xbConclusion(o,sa))+'</p>'+(is?'<ol class="xb-rc">'+is+'</ol>':'<div class="xb-ps">No shortfall or oversupply to act on in the dates.</div>')+
    '<div class="xb-foot">'+esc(pv("Largest issues by KG (product × reason code), % of that product’s Daily FC. Owners only from the stand-up order list; functions suggested by the Committee’s mapping.","Largest issues by KG (product × reason code), % of that product’s Daily FC, and what each one means."))+'</div></section>';}
/* Excel ("what is on screen") and screen readers: the same figures as one table */
function xbTable(o,sa){var r=function(a,b,c){return '<tr><td style="text-align:left">'+esc(a)+'</td><td>'+esc(b)+'</td><td style="text-align:left">'+esc(c||"")+'</td></tr>';},h=[];
  h.push(r("Fulfillment",fmtPct(o.fulfil,1),xbStatus(o.fulfil,o.t,o.on)),r("Fulfillment Delta",pctPts(o.delta),"100% − Fulfillment"),r("Shortfall",pctPts(o.sh),fmtKg(o.shKg)+" KG"),r("Oversupply",pctPts(o.ov),fmtKg(o.ovKg)+" KG"),r("Attainment",fmtPct(o.attain,1),"Dispatch ÷ Daily FC"),
    r("Daily FC KG",fmtKg(o.m.f),""),r("Dispatch KG",fmtKg(o.m.a),""));
  o.prods.forEach(function(p){if(p.none||!(p.m.f>0))return;h.push(r(p.name+(p.xs?" (combined)":"")+" Fulfillment",fmtPct(p.m.fulfil,1),xbStatus(p.m.fulfil,p.t,p.on)));(p.xs||[]).forEach(function(x){h.push(r(p.name+" — "+x.k+" items Fulfillment",x.m&&x.m.f>0?fmtPct(x.m.fulfil,1):"—",""));});});
  if(o.trade&&o.trade.cov)h.push(r("Trade direct (Meridian) coverage",fmtPct(o.trade.cov,0),"Modeled 1:1 — not measured; "+fmtKg(o.trade.n)+" records, "+fmtKg(o.trade.kg)+" KG"));
  if(!o.recon)h.push(r("Split of |Dispatch − Daily FC|",pctPts(o.split),o.warn));
  o.codes.forEach(function(c,k){h.push(r("Reason code "+(k+1)+": "+c.name,pctPts(c.pt),(c.side==="short"?"Shortfall":"Oversupply")+" · "+xbHand(c.hand)));});if(o.rest)h.push(r("Other codes ("+o.rest.n+")",pctPts(o.rest.pt),""));
  if(sa.has&&sa.reported){h.push(r("Actual Sales reported through",dLabel(sa.reported,true),sa.asOf?"as of the date chosen":""));if(sa.hasV)h.push(r("Actual Sales value",fmtKg(sa.v),sa.cur));h.push(r("Actual Sales volume",fmtKg(sa.q),unitLabel(sa.unit)));if(sa.ach!=null)h.push(r("Sales achievement to date",fmtPct(sa.ach,1),"against the budget up to the reported date"));}
  else h.push(r("Actual Sales","Reporting Date Not Available",""));
  o.issues.forEach(function(s,k){h.push(r("Issue "+(k+1)+": "+s.prod+" — "+s.name,fmtKg(s.kg)+" KG",pv("Action: "+(s.act||"—")+" · Owner: "+(s.owners.join(", ")||"not set")+(s.fn?" · Function (suggested): "+s.fn:""),s.desc||"")));});
  return '<section class="v sr" aria-hidden="true"><div class="vt"><h3>Executive Brief</h3></div><table class="xb-tbl"><thead><tr><th>Measure</th><th>Value</th><th>Note</th></tr></thead><tbody>'+h.join("")+'</tbody></table></section>';}
function pgBrief(el){var sl=slice();if(!S.rows.length||!sl.rows.length){noData(el,"Executive Brief");return;}
  var o=xbData(sl);if(!(o.m.f>0)){el.innerHTML=pageHead("Executive Brief",sl,null,"No Daily FC in the selected dates")+emptyBox("Fulfillment is measured against the Daily FC, and these dates have none. The brief needs dates with a Daily FC.");return;}
  var sa=saReport(sl,SA_ASOF);if(SA_ASOF&&!sa.asOf)SA_ASOF=null;
  var k='<div class="kpis xb-kpis">'+kpiCard("Fulfillment",esc(fmtPct(o.fulfil,1)),'<span class="xb-st '+(o.on?"ok":"no")+'">'+esc(xbStatus(o.fulfil,o.t,o.on))+'</span>',"Fulfillment = "+fText("fulfil")+" (Formulas page). Click for the rows behind it.")+
    kpiCard("Fulfillment Delta",esc(pctPts(o.delta)),esc(o.recon?"Shortfall "+pctPts(o.sh)+" + Oversupply "+pctPts(o.ov)+" of the Daily FC":"100% − Fulfillment; the split below is of |Dispatch − Daily FC|"),"100% − Fulfillment, Fulfillment = "+fText("fulfil")+". Click for the 360° Command Center.")+
    kpiCard("Attainment",esc(fmtPct(o.attain,1)),esc("Dispatch "+fmtShort(o.m.a)+" ÷ Daily FC "+fmtShort(o.m.f)+" KG"),"Attainment = "+fText("attain")+" (Formulas page). Click for the rows behind it.")+'</div>';
  el.innerHTML=pageHead("Executive Brief",sl,null,esc(xbHeadline(o)))+'<div class="xb">'+k+xbSalesHtml(sa)+'<div class="xb-grid">'+xbProdHtml(o)+xbWhyHtml(o)+xbDecHtml(o,sa)+'</div>'+xbTable(o,sa)+
    '<div class="vnote xb-src">Source: Ledgra — Order Fulfillment workbook, Compiled Data sheet; sales actual and budget as loaded; Meridian Trade Sales file. Click Fulfillment or Attainment for the rows behind it.</div></div>';
  var dk=el.querySelectorAll(".xb-kpis .kpi")[1];if(dk){dk.classList.add("xb-click");dk.setAttribute("role","button");dk.setAttribute("tabindex","0");var go=function(){lsSet("of_rc_view","cc");goPage("rca");};dk.addEventListener("click",go);dk.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});}
  el.querySelectorAll("[data-xbgo]").forEach(function(b){b.addEventListener("click",function(){var v=b.getAttribute("data-xbview");if(v)lsSet("of_rc_view",v);goPage(b.getAttribute("data-xbgo"));});});
  var a=el.querySelector("#xbAsOf");if(a)a.addEventListener("change",function(){SA_ASOF=a.value||null;renderPage(true);var b=document.getElementById("xbAsOf");if(b)b.focus({preventScroll:true});});}
EXTRA_PAGES.brief=pgBrief;TPL.brief="titleonly";
(function(){var tabs=document.getElementById("tabs"),ov=tabs&&tabs.querySelector('[data-page="overview"]');if(!tabs||tabs.querySelector('[data-page="brief"]'))return;var b=document.createElement("button");b.type="button";b.setAttribute("data-page","brief");b.textContent="Executive Brief";
  tabs.insertBefore(b,ov?ov.nextSibling:null);})();
