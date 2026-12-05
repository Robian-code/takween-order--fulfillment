/* ================= The Command Center — the 360° page's first view, five levels from the KPI to the action (v1.33) =================
   L1 Performance: Fulfillment %, Fulfillment Delta %, Attainment %, Forecast Accuracy %, each against the previous period
      of the same length (both rates and the relative change).
   L2 Delta breakdown: Shortfall % and Oversupply % of the Daily FC with their share of the Delta, and the reconciliation
      status of the match audit (98_audit.js).
   L3 Root causes: the five root-cause families and every reason code; a click selects one and L4 and L5 follow it.
   L4 Business impact: the selection by customer, SKU, HO/WR Size, category, region, channel or depot; a row sets that
      slicer for the whole dashboard.
   L5 Management action: per reason code — problem, evidence, root cause, KG impact, corrective action (Admin angle only),
      owner and status from the stand-up order list; a row opens its reason-code card, whose order lines open their trace.
   Every number is fdCalc / agg / rcSlice on the page's slice, so the Command Center agrees with every other view. It takes
   the 360° page in the outermost wrapper (this file loads after every 360° module); Analysis stays the default view.      */
var CC={sel:null}; // {t:"root",k} or {t:"rc",k:"side|fam|code"}; kept while the code still exists in the dates
var CC_DIMS=[["bp","Customers","Customer"],["sku","SKUs","SKU"],["s","HO/WR Sizes","HO/WR Size"],["c","Categories","Category"],["rg","Regions","Region"],["ch","Channels","Channel"],["dp","Depots","Depot"]];
function ccRcKey(x){return x.side+"|"+(x.fam||"")+"|"+x.k;}
function ccRange(sl,R){if(sl.from&&sl.to)return {from:sl.from,to:sl.to};var ds=R.lines.map(function(f){return f.d;}).sort();return {from:sl.from||ds[0]||"",to:sl.to||ds[ds.length-1]||""};}
function ccPrev(sl,R){var rg=ccRange(sl,R);if(!rg.from||!rg.to)return null;var pr=hlPrevRange(rg.from,rg.to),rows=filterRows(Object.assign({},S.f,{from:pr.from,to:pr.to}));if(!rows.length)return null;
  var m=agg(rows);return m.f>0?{from:pr.from,to:pr.to,m:m}:null;}
/* the atoms of the selection — each KG of the delta once — and the order behind each, for L4 */
function ccAtoms(D,sel){var A=D.atoms||[];if(!sel)return A;if(sel.t==="root")return A.filter(function(a){return a.root===sel.k;});
  var x=(D.rc||[]).filter(function(r){return ccRcKey(r)===sel.k;})[0];if(!x)return A;
  if(x.side==="over")return A.filter(function(a){return a.side==="over"&&a.why===x.k;});if(x.k==="ushort")return A.filter(function(a){return a.side==="short"&&a.why==="ushort";});
  var K={};(x.ol||[]).forEach(function(l){K[l.o.key]=1;});return A.filter(function(a){return a.side==="short"&&a.why!=="ushort"&&K[a.ok];});}
function ccOrders(D){var M={};(D.rc||[]).forEach(function(x){(x.ol||[]).forEach(function(l){M[l.o.key]=l.o;});});return M;}
function ccVal(a,o,d){if(o){var v=d==="bp"?(o.cust||rcCustName(o._bp)):d==="sku"?(o.sku||o._sku):d==="s"?(o.s||o._s):d==="c"?o.c:d==="rg"?o._rg:d==="ch"?o._ch:o._dp;return v||"(blank)";}
  if(d==="bp"||d==="sku"||d==="rg")return a.side==="over"?"(no order — oversupply)":"(no order line)";return a.at&&a.at[d]?a.at[d]:"(not at this grain)";}
function ccImpact(D,sel,d){var A=ccAtoms(D,sel),M=ccOrders(D),by={},tot=0;A.forEach(function(a){var o=a.ok?M[a.ok]:null,v=ccVal(a,o,d),x=by[v]||(by[v]={v:v,kg:0,sh:0,ov:0,raw:o?(d==="bp"?o._bp||o.bp:d==="sku"?o.sku||o._sku:null):null});x.kg+=a.kg;x[a.side==="short"?"sh":"ov"]+=a.kg;tot+=a.kg;});
  return {rows:Object.keys(by).map(function(k){return by[k];}).sort(function(a,b){return b.kg-a.kg;}),tot:tot};}
function ccSelName(D,sel){if(!sel)return "the whole Fulfillment delta";if(sel.t==="root")return fdRootName(sel.k);var x=(D.rc||[]).filter(function(r){return ccRcKey(r)===sel.k;})[0];return x?fdRcName(x)+(x.fam?" · "+suRcFamName(x.fam):""):"the whole Fulfillment delta";}
function ccSelOk(D){var s=CC.sel;if(!s)return null;if(s.t==="root")return FD_ROOTS.some(function(r){return r[0]===s.k;})?s:null;return (D.rc||[]).some(function(r){return ccRcKey(r)===s.k;})?s:null;}
/* L5: one line per reason code of the selection, with owner and status from the stand-up notes of its orders */
/* each reason code's KG by root cause, in one pass over the atoms (the same atoms as L4, so L5 and L4 always agree) */
function ccCodeRoots(D){var idx={},us=-1,ov={},R=(D.rc||[]).map(function(){return {};});
  (D.rc||[]).forEach(function(x,i){if(x.side==="over")ov[x.k]=i;else if(x.k==="ushort")us=i;else (x.ol||[]).forEach(function(l){idx[l.o.key]=i;});});
  (D.atoms||[]).forEach(function(a){var i=a.side==="over"?ov[a.why]:a.why==="ushort"?us:idx[a.ok];if(i==null||i<0)return;R[i][a.root]=(R[i][a.root]||0)+a.kg;});return R;}
function ccTopRoot(by){var k=Object.keys(by).sort(function(a,b){return by[b]-by[a];})[0];return k?fdRootName(k):"—";}
function ccActRows(D,X,sel){var RS=fdRcShown(D,X),st=typeof suStore==="function"?suStore():{notes:{}},notes=st.notes||{},L=(D.rc||[]).map(function(x,i){return {x:x,i:i};});
  var CR=ccCodeRoots(D),inSel=function(r){return sel&&sel.t==="root"?CR[r.i][sel.k]||0:r.x.kg;}; // with a root cause selected, each code's KG in that root
  if(sel&&sel.t==="rc")L=L.filter(function(r){return ccRcKey(r.x)===sel.k;});else if(sel&&sel.t==="root")L=L.filter(function(r){return inSel(r)>0.5;});
  return L.sort(function(a,b){return inSel(b)-inSel(a);}).slice(0,8).map(function(r){var x=r.x,Z=rccData(D,X,r.i),own={},stc={open:0,doing:0,done:0},nn=0,part=sel&&sel.t==="root";
    (x.ol||[]).forEach(function(l){var n=notes[l.o.key];if(!n)return;if(n.owner)own[n.owner]=(own[n.owner]||0)+l.kg;if(n.status&&(n.action||n.owner||n.status!=="open")){stc[n.status]=(stc[n.status]||0)+1;nn++;}});
    var top=Z.by.bp?Object.keys(Z.by.bp).sort(function(a,b){return Z.by.bp[b]-Z.by.bp[a];})[0]:"",O=Object.keys(own).sort(function(a,b){return own[b]-own[a];});
    return {i:r.i,x:x,problem:fdRcName(x)+(x.fam?" · "+suRcFamName(x.fam):"")+" — "+(x.side==="short"?"short ":"over ")+fdN(RS.pt[r.i])+" of the Daily FC",
      evidence:[x.side==="short"&&x.k!=="ushort"?x.n+" order line"+(x.n===1?"":"s"):"no order behind it",fmtPct(Z.share,0)+" of the delta",top?"most: "+top+" ("+fmtKg(Z.by.bp[top])+" KG)":"",Z.hand!=null?fmtPct(Z.hand,0)+" set by hand":"from the matching rules",part?fmtKg(RS.kg[r.i])+" KG over all root causes":""].filter(Boolean).join(" · "),
      root:part?fdRootName(sel.k):ccTopRoot(CR[r.i]),kg:part?Math.round(inSel(r)):RS.kg[r.i],act:pv(rccAct(x)||"—",rccDesc(x)||"—"),owner:O.length?O.slice(0,2).join(", ")+(O.length>2?" +"+(O.length-2):""):"—",
      status:nn?SU_STATUS.filter(function(s){return stc[s[0]];}).map(function(s){return s[1]+" "+stc[s[0]];}).join(" · "):"no action yet"};});}
function ccTile(lbl,val,sub,pill,id,cls){return '<div class="cmd-t'+(cls?" "+cls:"")+'"'+(id?' data-cc-go="'+id+'" role="button" tabindex="0"':'')+'><span class="cmd-l">'+esc(lbl)+'</span><b class="cmd-v">'+val+'</b>'+(pill||"")+(sub?'<span class="cmd-s">'+esc(sub)+'</span>':'')+'</div>';}
function pgCommand(el,sl){var sw=rcViewSwitch("cc"),R=rcSlice(sl),D=R.f?fdCalc(sl):null;
  if(!R.f||!D||!D.F){el.innerHTML=pageHead("Fulfillment 360°",sl,null,"No Daily FC in the selected dates — nothing to command")+sw+emptyBox("No Daily FC lines in these dates.");rcWireSwitch(el);return;}
  var X=fdShown(D),m=agg(sl.rows),P=ccPrev(sl,R),pm=P?P.m:null,q=fdSideShare(X)||[0,0],A=auSlice(sl),sel=CC.sel=ccSelOk(D),RS=fdRcShown(D,X),dim=lsGet("of_cc_dim","bp");if(!CC_DIMS.some(function(d){return d[0]===dim;}))dim="bp";
  var top=FD_ROOTS.slice().sort(function(a,b){return X.cell[b[0]].pts-X.cell[a[0]].pts;})[0],pl=P?dLabel(P.from)+" – "+dLabel(P.to):"";
  var title="Fulfillment "+fmtPct(D.fulfil,1)+", Delta "+fmtPct(D.delta,1)+": Shortfall "+fdN(X.sh)+" and Oversupply "+fdN(X.ov)+" of the Daily FC"+(X.tot>0&&top?"; the largest root cause is "+top[1].toLowerCase()+" ("+fdN(X.cell[top[0]].pts)+")":"");
  var vs=function(now,was,good){return P?'<span class="cmd-p">'+chgPill(now,was,good)+'<span class="cmd-s">vs '+esc(pl)+'</span></span>':'<span class="cmd-p cmd-s">no previous period of the same length</span>';};
  var L1='<div class="cmd-row">'+ccTile("Fulfillment %",fmtPct(D.fulfil,1),fmtKg(D.F)+" KG Daily FC",vs(D.fulfil,pm&&pm.fulfil,"up"),"ccL2")+ccTile("Fulfillment Delta %",fmtPct(D.delta,1),"100 % − Fulfillment %",vs(D.delta,pm&&pm.fulfil!=null?1-pm.fulfil:null,"down"),"ccL2")+
    ccTile("Attainment %",fmtPct(m.attain,1),fText("attain"),vs(m.attain,pm&&pm.attain,"up"))+ccTile("Forecast Accuracy %",fmtPct(m.fcacc,1),fText("fcacc"),vs(m.fcacc,pm&&pm.fcacc,"up"))+'</div>';
  var nBad=A.checks.filter(function(c){return !c.ok;}).length,cf=A.conf,ct=cf.High+cf.Medium+cf.Low;
  var L2='<div class="cmd-row" id="ccL2">'+ccTile("Shortfall %",fdN(X.sh),q[0]+"% of the delta · "+fmtKg(X.shKg)+" KG","","ccL3","cmd-sh")+ccTile("Oversupply %",fdN(X.ov),q[1]+"% of the delta · "+fmtKg(X.ovKg)+" KG","","ccL3","cmd-ov")+
    ccTile("Reconciliation",A.ok?"✓ Reconciled":"✗ "+nBad+" of "+A.checks.length+" checks",A.checks.length+" checks · High confidence "+fmtPct(ct?cf.High/ct:null,0)+" of the KG"+(A.ambN?" · "+A.ambN+" ambiguous steps":""),"","ccAudit",A.ok?"cmd-ok":"cmd-no")+'</div>'+(fdWarnText(D)?'<p class="fd-note">'+esc(fdWarnText(D))+'</p>':'');
  var selCls=function(t,k){return sel&&sel.t===t&&sel.k===k?" on":"";};
  var rootT='<table class="mx cmd-t3"><thead><tr><th style="text-align:left">Root cause</th><th>% of Daily FC</th><th>KG</th><th>Share</th></tr></thead><tbody>'+FD_ROOTS.map(function(r){var c=X.cell[r[0]];return '<tr class="click'+selCls("root",r[0])+'" data-ccsel="root|'+r[0]+'" tabindex="0"><td style="text-align:left"><i class="mc-sw" style="background:var(--mc-'+r[0]+')"></i>'+esc(r[1])+'</td><td>'+fdN(c.pts)+'</td><td>'+fmtKg(c.kg)+'</td><td>'+(X.tKg?fmtPct(c.kg/X.tKg,0):"—")+'</td></tr>';}).join("")+'</tbody></table>';
  var rcT='<table class="mx cmd-t3 cmd-rc"><thead><tr><th style="text-align:left">Reason code</th><th style="text-align:left">Side · family</th><th>% of Daily FC</th><th>KG</th><th>Share</th><th></th></tr></thead><tbody>'+(D.rc||[]).map(function(x,i){var k=ccRcKey(x);return '<tr class="click'+selCls("rc",k)+'" data-ccsel="rc|'+esc(k)+'" tabindex="0"><td style="text-align:left">'+esc(fdRcName(x))+'</td><td style="text-align:left">'+esc((x.side==="short"?"Shortfall":"Oversupply")+(x.fam?" · "+suRcFamName(x.fam):""))+'</td><td>'+fdN(RS.pt[i])+'</td><td>'+fmtKg(RS.kg[i])+'</td><td>'+(X.tKg?fmtPct(RS.kg[i]/X.tKg,0):"—")+'</td><td><button type="button" class="btn ghost cmd-card" data-cccard="'+i+'">Card</button></td></tr>';}).join("")+'</tbody></table>';
  var L3='<div class="cmd-two" id="ccL3"><div><h4 class="mc-h">Root-cause families</h4><div class="tblwrap">'+rootT+'</div></div><div><h4 class="mc-h">Reason codes</h4><div class="tblwrap">'+rcT+'</div></div></div>'+
    '<p class="cmd-selbar">Showing <b>'+esc(ccSelName(D,sel))+'</b> in L4 and L5'+(sel?' <button type="button" class="btn ghost" data-ccsel="">Back to the whole delta</button>':' — click a root cause or a reason code to follow it')+'</p>';
  var I=ccImpact(D,sel,dim),dd=CC_DIMS.filter(function(d){return d[0]===dim;})[0],dn=dd[1];
  var L4='<div class="frow" data-html2canvas-ignore="true" style="margin:0 0 8px">'+anSeg("ccdim",CC_DIMS,dim)+'</div><div class="tblwrap"><table class="mx cmd-t4"><thead><tr><th style="text-align:left">'+esc(dd[2])+'</th><th>Delta KG</th><th>% of Daily FC</th><th>Share of the selection</th><th>Shortfall KG</th><th>Oversupply KG</th></tr></thead><tbody>'+
    I.rows.slice(0,12).map(function(x){var f=/^\(/.test(x.v)?"":dim==="bp"?(x.raw?"bp|"+x.raw:""):dim==="sku"?(x.raw?"sku|"+x.raw:""):dim+"|"+x.v;return '<tr'+(f?' class="click" data-f="'+esc(f)+'" tabindex="0"':'')+'><td style="text-align:left">'+esc(x.v)+'</td><td>'+fmtKg(x.kg)+'</td><td>'+fmtPct(D.F?x.kg/D.F:null,1)+'</td><td>'+fmtPct(I.tot?x.kg/I.tot:null,0)+'</td><td>'+fmtKg(x.sh)+'</td><td>'+fmtKg(x.ov)+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">Total — '+esc(ccSelName(D,sel))+(I.rows.length>12?" ("+I.rows.length+" values, the 12 largest shown)":"")+'</td><td>'+fmtKg(I.tot)+'</td><td>'+fmtPct(D.F?I.tot/D.F:null,1)+'</td><td>100%</td><td>'+fmtKg(sum(I.rows,function(x){return x.sh;}))+'</td><td>'+fmtKg(sum(I.rows,function(x){return x.ov;}))+'</td></tr></tbody></table></div>';
  var AR=ccActRows(D,X,sel),L5='<div class="tblwrap"><table class="mx cmd-t5"><thead><tr><th style="text-align:left">Problem</th><th style="text-align:left">Evidence</th><th style="text-align:left">Root cause</th><th>KG impact</th><th style="text-align:left">'+pv("Corrective action","What it means")+'</th>'+(pvA()?'<th style="text-align:left">Owner</th><th style="text-align:left">Status</th>':'')+'</tr></thead><tbody>'+
    (AR.length?AR.map(function(r){return '<tr class="click" data-cc5="'+r.i+'" tabindex="0" title="Open its reason-code card and its order lines"><td style="text-align:left;white-space:normal"><b>'+esc(r.problem)+'</b></td><td style="text-align:left;white-space:normal">'+esc(r.evidence)+'</td><td style="text-align:left">'+esc(r.root)+'</td><td>'+fmtKg(r.kg)+'</td><td style="text-align:left;white-space:normal">'+esc(r.act)+'</td>'+(pvA()?'<td style="text-align:left">'+esc(r.owner)+'</td><td style="text-align:left">'+esc(r.status)+'</td>':'')+'</tr>';}).join(""):'<tr><td colspan="'+(pvA()?7:5)+'">No reason code in this selection.</td></tr>')+'</tbody></table></div>';
  var g=fdGrainName(D.grain);
  el.innerHTML=pageHead("Fulfillment 360°",sl,"Command Center · "+metaFor(sl),esc(title))+sw+'<div class="grid cmd">'+
    visual(12,"L1 — Performance",P?"against "+pl:"",L1,note("Fulfillment and its delta by "+g+"; Attainment = "+fText("attain")+"; Forecast Accuracy = "+fText("fcacc")+" (Formulas page). The pill compares with the previous period of the same length: both rates and the relative change, the difference in percentage points on hover."))+
    visual(12,"L2 — Delta breakdown","",L2,note("Shortfall and Oversupply as % of the Daily FC (they add up to the delta with the workbook formula) and their share of the delta. Reconciliation runs the match audit checks below."))+
    visual(12,"L3 — Root causes and reason codes","",L3,note("The same delta by root-cause family (the matrix of the Analysis view) and by reason code (the stand-up's codes; oversupply has its own). Card opens a code's card; its order lines open their match trace."))+
    visual(12,"L4 — Business impact: "+ccSelName(D,sel),"",L4,note("Each KG of the selection once, by the "+dn.toLowerCase()+" of the order line behind it (customer, SKU and region need an order line: oversupply has none). Values the "+g+" cannot place show as “not at this grain”. A row sets that slicer for the whole dashboard."))+
    visual(12,pv("L5 — Management action","L5 — What each reason code means"),"",L5,note(pv("Corrective actions from the reason code; owner and status come from the actions set in the stand-up order list (Analysis view).","What each reason code means, with the evidence and the KG behind it.")+(sel&&sel.t==="root"?" With a root cause selected, KG impact is each code's KG in that root cause.":"")+" A row opens the reason-code card."))+
    '<section class="cmd-audit-s" id="ccAudit"></section></div>';
  var au=el.querySelector("#ccAudit"),w=document.createElement("div");w.innerHTML=visual(12,"Match audit trail — reconciliation, confidence and checks","",auPanel(sl),note("The matching is unchanged; this box shows how it decided. Confidence is a label with a written rule (High: exact or SKU / pack match, nothing dispatched; Medium: a quality, size or category change, a late dispatch, a short quantity; one level lower when the step was ambiguous)."));
  w.firstChild.id="ccAudit";au.parentNode.replaceChild(w.firstChild,au); // the section keeps the id the Reconciliation tile scrolls to
  ccWire(el,sl);}
function ccWire(el,sl){rcWireSwitch(el);auWire(el,sl);
  if(CC.focus!=null){var fv=CC.focus;CC.focus=null;var t0=[].filter.call(el.querySelectorAll("[data-ccsel]"),function(t){return t.getAttribute("data-ccsel")===fv;})[0]||el.querySelector(".cmd-t3 tr.on");if(t0)t0.focus({preventScroll:true});} // keyboard focus stays where the selection was made
  el.querySelectorAll(".cmd-t4 tr[data-f]").forEach(function(tr){tr.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();tr.click();}});}); // the click itself is wireClicks'
  var go=function(id){var t=el.querySelector("#"+id)||document.getElementById(id);if(t){var s=t.closest("section")||t;s.scrollIntoView({behavior:"smooth",block:"start"});}};
  el.querySelectorAll("[data-cc-go]").forEach(function(t){var f=function(){go(t.getAttribute("data-cc-go"));};t.addEventListener("click",f);t.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();f();}});});
  el.querySelectorAll("[data-ccsel]").forEach(function(t){var f=function(e){if(e&&e.target.closest("[data-cccard]"))return;var v=t.getAttribute("data-ccsel"),i=v.indexOf("|");CC.sel=v?{t:v.slice(0,i),k:v.slice(i+1)}:null;CC.focus=v;renderPage(true);};
    t.addEventListener("click",f);t.addEventListener("keydown",function(e){if((e.key==="Enter"||e.key===" ")&&e.target===t){e.preventDefault();f(e);}});});
  el.querySelectorAll("[data-cccard]").forEach(function(b){b.addEventListener("click",function(e){e.stopPropagation();rccOpen(+b.getAttribute("data-cccard"));});});
  el.querySelectorAll("[data-cc5]").forEach(function(t){var f=function(){rccOpen(+t.getAttribute("data-cc5"));};t.addEventListener("click",f);t.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();f();}});});
  el.querySelectorAll("[data-anseg=ccdim]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_cc_dim",b.getAttribute("data-v"));renderPage(true);});});
}  // L4 rows carry data-f: renderPage's wireClicks sets the slicer, as on every other table
var _pgRcaCC=pgRca;pgRca=function(el){if(lsGet("of_rc_view","lines")==="cc"&&S.rows.length){if(DK.fs)dkExitFs(el);pgCommand(el,slice());return;}_pgRcaCC(el);};EXTRA_PAGES.rca=pgRca;
