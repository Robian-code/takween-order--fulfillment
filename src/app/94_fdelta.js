/* ================= Fulfillment and its delta — MECE: every KG of the delta in exactly one place =================
   The Fulfillment KPI is max(0, 1 − DEV_AF ÷ Daily FC), DEV_AF = Σ |Dispatch − Daily FC| at the KPI grain (product × size
   by default). Pick a date and it reads, say, 70 %: the delta of 30 % is split here, mutually exclusive and collectively
   exhaustive, read from the 360° matching of every Daily FC line with what was dispatched:
     level 1, by side — at each grain key the gap is either a shortfall (Daily FC above dispatch) or an oversupply
       (dispatch above Daily FC), never both, so Delta = Shortfall + Oversupply;
     level 2, by cause — shortfall: nothing dispatched · short quantity (the two together are the backlog / not
       dispatched) · dispatched after the dates · sent as another size, category or quality · unexplained; oversupply: floor balance / off-forecast order (no Daily FC) · another item's order
       sent here · an earlier day's order dispatched in the dates · unexplained (returns, lines the matching does not see);
     the root-cause cut — the same KG regrouped: Backlog / Not dispatched (short quantity + nothing dispatched), Dispatch
       timing (late, and the earlier order caught up), Substitution (both legs of a swap: the item ordered short, the item sent over), Floor
       Balance / Off-Forecast Order, Unexplained. Rows and columns of that matrix both add up to the delta.
   At every grain key, dispatch − Daily FC = oversupply items − shortfall items (the matching accounts for every KG); the
   net gap of the key goes to the items on its own side, in proportion — each share is one "atom" carrying its product,
   category, size, channel and depot, so any split (side, cause, angle) adds up to the delta exactly. "Unexplained" closes
   each side, so nothing is left out. Shown numbers are rounded by largest remainder: the rounded parts add up to the
   rounded whole. On the 360° page a bridge links the order view (OTIF gap) to this delta, line by line. Reason codes are
   each order's own code from the stand-up; oversupply has its own codes. Nothing new is matched.
   Premortem (v1.28.1): fdFlags still records the days open for late dispatch and the codes that no longer match their
   order (for the audit and the Committee); the box that showed the flags above the numbers was removed in v2.4.1.                         */
var FD_WHY={none:"Nothing dispatched — whole order",short:"Short quantity — part of the order",later:"Dispatched after the dates",size:"Sent as another size",cat:"Sent as another category",quality:"Sent in another quality",chan:"Booked under another channel",ushort:"Unexplained shortfall",
  floor:"Floor Balance / Off-Forecast Order — no Daily FC",size_in:"Another size's order sent here",cat_in:"Another category's order sent here",quality_in:"Another quality's order sent here",chan_in:"Another channel's order booked here",earlier:"An earlier day's order dispatched in the dates",uover:"Unexplained oversupply"};
var FD_SH=["none","short","later","size","cat","quality","chan","ushort"],FD_OV=["floor","size_in","cat_in","quality_in","chan_in","earlier","uover"];
var FD_ROOT={none:"backlog",short:"backlog",later:"timing",earlier:"timing",size:"subst",cat:"subst",quality:"subst",chan:"subst",size_in:"subst",cat_in:"subst",quality_in:"subst",chan_in:"subst",floor:"floor",ushort:"unexpl",uover:"unexpl"};
var FD_ROOTS=[["backlog","Backlog / Not dispatched","ordered and not dispatched: part of the order (short quantity) or all of it (nothing dispatched)"],["timing","Dispatch timing","late, and an earlier day's order dispatched in the dates"],
  ["subst","Substitution","another size, category or quality sent: the item ordered short, the item sent over"],["floor","Floor Balance / Off-Forecast Order","dispatched with no Daily FC behind it"],["unexpl","Unexplained","lines the matching does not see (returns, data gaps)"]];
var FD_OVER_RC={floor:"Floor Balance / Off-Forecast Order",size_in:"Size change (sent instead)",cat_in:"Category change (sent instead)",quality_in:"Quality change (sent instead)",chan_in:"Channel change (booked instead)",earlier:"Delay in dispatch (an earlier order)",uover:"Unexplained oversupply"};
function fdKeyFn(){var G=S.settings.grain||"p_s";return function(p,s,c,ch){return G==="p_s"?p+"|"+s:G==="p_s_ch"?p+"|"+s+"|"+ch:G==="p_s_c"?p+"|"+s+"|"+c:G==="p"?p:"*";};}
function fdGrainShort(g){return {p_s:"product × HO/WR Size",p_s_ch:"product × size × channel",p_s_c:"product × size × category",p:"product","*":"selection"}[g]||g;}
function fdGrainName(g){return {p_s:"product and HO/WR Size",p_s_ch:"product, HO/WR Size and channel",p_s_c:"product, HO/WR Size and category",p:"product","*":"the whole selection",all:"the whole selection"}[g]||g;}
/* what a grain key fixes about an atom it cannot trace to a line (the unexplained remainder); the rest stays blank */
function fdKeyAt(k){var G=S.settings.grain||"p_s",v=String(k).split("|"),o={p:"",c:"",s:"",ch:"",dp:"",u:1};
  if(G!=="*")o.p=v[0]||"";if(G==="p_s"||G==="p_s_ch"||G==="p_s_c")o.s=v[1]||"";if(G==="p_s_ch")o.ch=v[2]||"";if(G==="p_s_c")o.c=v[2]||"";return o;}
/* largest remainder: every value to `dec` decimals so that the rounded values add up to the rounded total (or to `target`) */
function fdRound(vals,dec,target){var f=Math.pow(10,dec||0),fl=vals.map(function(v){return Math.floor((v||0)*f+1e-9);}),want=target==null?vals.reduce(function(a,v){return a+(v||0);},0):target,left=Math.round(want*f)-fl.reduce(function(a,v){return a+v;},0);
  vals.map(function(v,i){return [(v||0)*f-fl[i],i];}).sort(function(a,b){return b[0]-a[0];}).slice(0,Math.max(0,left)).forEach(function(x){fl[x[1]]++;});return fl.map(function(v){return v/f;});}
/* one order object per Daily FC line, so its reason code resolves exactly as on the stand-up (your code, else the default) */
function fdOrder(f){var o=suOrders([f])[0];if(o)return o;var g="";f.al.some(function(a){g=suGroupOf(a.cause);return !!g;});return {key:suKey(f),p:f.p,c:f.c,grp:g,manual:false};}
/* once per slice (v1.29): the 360° page asks for the same dates from the panel and the overview. The key holds everything
   the split reads — dates, slicers, delay window, item master, grain, the rows, edit rights and every hand-set reason code
   (so setting a code recomputes); data, formula and master changes clear _cache as for rcSlice. */
var FD_RUNS=0;
function fdCalc(sl){var nt=(suStore()||{}).notes||{},sig=Object.keys(nt).filter(function(k){return nt[k]&&nt[k].rc;}).sort().map(function(k){return k+"="+nt[k].rc;}).join(";");rcImFresh();
  var bk="fd|"+sl.from+"|"+sl.to+"|"+rcCfg().win+"|"+RC_IMV+"|"+(S.settings.grain||"p_s")+"|"+JSON.stringify(DIM_ORDER.map(function(d){return S.f[d]||[];}))+"|"+(sl.rows?sl.rows.length:0)+"|"+(suCanEdit()?1:0)+"|",ck=bk+sig;
  if(_cache[ck])return _cache[ck];FD_RUNS++;
  Object.keys(_cache).forEach(function(k){if(k.indexOf(bk)===0)delete _cache[k];}); // the same slice before a reason code changed: never asked again
  return (_cache[ck]=fdCalc0(sl));}
/* v2.7.0: the line a KG of the delta reads from, for the node card (94_fdnode.js). A shortfall reads from its Daily FC
   line (the order: its date, customer, SKU); an oversupply from the dispatch line the matching took (rcRun keeps it in
   srcs[i] for al[i]); a floor balance from its own dispatch line; "Unexplained" from no line (src null, its grain key kept). */
function fdSrcX(f,j,a){var x=f.srcs&&f.srcs[j];return x||{d:a.d,bp:f.bp,sku:a.sku||"(none)",desc:"",p:f.p,c:a.c||f.c,s:a.s||f.s,ch:a.ch||f.ch,dp:a.dp||f.dp};}
function fdCalc0(sl){var R=rcSlice(sl),m=agg(sl.rows),K=fdKeyFn(),from=sl.from,to=sl.to,act={},U={},O={},notes=(suStore()||{}).notes||{},same=0,uOtif=0,kgOf=function(i){return i.kg;};
  var at=function(p,c,s,ch,dp){return {p:p||"",c:c||"",s:s||"",ch:ch||"",dp:dp||""};};
  sl.rows.forEach(function(r){var k=K(r.p,r.s,r.c,r.ch),x=act[k]||(act[k]={a:0,f:0});x.a+=r.a||0;x.f+=r.f||0;});
  function put(B,k,it){(B[k]=B[k]||[]).push(it);}
  R.lines.forEach(function(f){var kO=K(f.p,f.s,f.c,f.ch),o=null,aO=at(f.p,f.c,f.s,f.ch,f.dp),rc=function(){if(!o){o=fdOrder(f);var q=suRc(o,notes);o._rc=q.k;o._sug=q.sug;o._fam=suRcFam(o);o._ch=f.ch;o._dp=f.dp;o._rg=(f.rows&&f.rows[0]||{}).rg||"";o._sku=f.sku;o._d=f.d;o._bp=f.bp;o._s=f.s;o._ord=f.f;Object.defineProperty(o,"_f",{value:f});}return o;};
    f.al.forEach(function(a,j){if(a.kg<=1e-9)return;var ok=a.cause==="exact"||a.cause==="pack";
      if(a.cause==="short"||a.cause==="none"){put(U,kO,{why:a.cause,kg:a.kg,o:rc(),at:aO,src:f});uOtif+=a.kg;return;}
      var dIn=a.d>=from&&a.d<=to,kD=K(f.p,a.s||f.s,a.c||f.c,a.ch||f.ch),w=ok||a.cause==="late"?"chan":a.cause; // inside the dates a key changes only by size, category, quality — or by channel
      if(dIn&&kD===kO){if(!ok)same+=a.kg;return;} // dispatched at the same grain inside the dates: no gap (an order failure only if changed or late)
      put(U,kO,{why:dIn?w:"later",kg:a.kg,o:rc(),at:aO,ok:ok,src:f});if(!ok)uOtif+=a.kg;
      if(dIn)put(O,kD,{why:w+"_in",kg:a.kg,at:at(f.p,a.c||f.c,a.s||f.s,a.ch||f.ch,a.dp||f.dp),src:fdSrcX(f,j,a)});});});
  (R.pre||[]).forEach(function(f){f.al.forEach(function(a,j){if(a.kg>1e-9&&a.d&&a.d>=from&&a.d<=to)put(O,K(f.p,a.s||f.s,a.c||f.c,a.ch||f.ch),{why:"earlier",kg:a.kg,at:at(f.p,a.c||f.c,a.s||f.s,a.ch||f.ch,a.dp||f.dp),src:fdSrcX(f,j,a)});});});
  R.overLines.forEach(function(x){if(x.left>1e-9)put(O,K(x.p,x.s,x.c,x.ch),{why:"floor",kg:x.left,at:at(x.p,x.c,x.s,x.ch,x.dp),src:x});});
  var why={},rcs={},side={short:0,over:0},dev=0,atoms=[],explOtif=0,unex=0,chanShort=0,hand=0;
  Object.keys(act).forEach(function(k){var net=act[k].a-act[k].f,u=U[k]||[],ov=O[k]||[],mod=sum(ov,kgOf)-sum(u,kgOf),res=net-mod,d=Math.abs(net);if(d<1e-9)return;dev+=d;
    var items=net<0?u.concat(res<-1e-6?[{why:"ushort",kg:-res}]:[]):ov.concat(res>1e-6?[{why:"uover",kg:res}]:[]),tot=sum(items,kgOf),sd=net<0?"short":"over",ka=null;
    if(tot<=1e-9)items=[{why:net<0?"ushort":"uover",kg:d}],tot=d;
    items.forEach(function(i){var kg=i.kg/tot*d;why[i.why]=(why[i.why]||0)+kg;side[sd]+=kg;
      if(sd==="short"){if(i.why==="ushort")unex+=kg;else if(i.ok)chanShort+=kg;else explOtif+=kg;}
      var at=i.at||ka||(ka=fdKeyAt(k));var A0={side:sd,why:i.why,root:FD_ROOT[i.why]||"unexpl",kg:kg,at:at,ok:i.o?i.o.key:"",gk:k};Object.defineProperty(A0,"src",{value:i.src||null});atoms.push(A0); /* src: the line the KG reads from (v2.7.0) — kept off JSON */
      var rk=sd==="short"?(i.o?i.o._fam+"|"+i.o._rc:"|ushort"):"over|"+i.why,x=rcs[rk]||(rcs[rk]={side:sd,fam:sd==="short"&&i.o?i.o._fam:"",k:sd==="short"?(i.o?i.o._rc:"ushort"):i.why,kg:0,hand:0,orders:{},ats:[]});x.kg+=kg;if(sd==="over"||!i.o)x.ats.push([at,kg]); /* where the KG sits, for a code with no order behind it */
      if(i.o){var ol=x.orders[i.o.key]||(x.orders[i.o.key]={o:i.o,kg:0});ol.kg+=kg;if(!i.o._sug){x.hand+=kg;hand+=kg;}}});}); // each code keeps its order lines and where its KG sits, for the reason-code card (v1.32)
  var F=m.f,dAF=m.V?m.V.DEV_AF:dev,std=m.fulfil!=null&&Math.abs((1-m.fulfil)-Math.min(1,F?dAF/F:0))<0.0005;
  var D0={F:F,fulfil:m.fulfil,delta:m.fulfil==null?null:1-m.fulfil,dev:dev,devAF:dAF,devPct:F?dev/F:null,short:side.short,over:side.over,why:why,atoms:atoms,
    rc:Object.keys(rcs).map(function(k){var x=rcs[k];x.ol=Object.keys(x.orders).map(function(q){return x.orders[q];});x.n=x.ol.length;delete x.orders;return x;}).sort(function(a,b){return (a.side===b.side?0:a.side==="short"?-1:1)||b.kg-a.kg;}),
    // the bridge from the order view: OTIF gap = changed or late at the same grain inside the dates + covered by other dispatch at that grain + the shortfall the orders explain
    same:same,otifGap:same+uOtif,covered:Math.max(0,uOtif-explOtif),explOtif:explOtif,unex:unex,chanShort:chanShort,hand:hand,flags:fdFlags(R,notes,from,to),
    std:std,clamp:F?dAF>F:false,grain:S.settings.grain||"p_s",from:from,to:to};Object.defineProperty(D0,"_rows",{value:sl.rows});return D0;} // the slice rows, kept off JSON: the node card reads its Daily FC, Dispatch and CDP from them (v2.7.0)
/* premortem flags that do not need the split: codes that no longer match an order, codes kept in this browser only, and
   the days whose late dispatch may still come (the dispatch data ends before the delay window closes) */
var FD_LASTA={n:-1,d:""};
function fdLastDispatch(){if(FD_LASTA.n!==S.rows.length){var d="";S.rows.forEach(function(r){if(r.k==="a"&&r.a>0&&r.d>d)d=r.d;});FD_LASTA={n:S.rows.length,d:d};}return FD_LASTA.d;}
function fdFlags(R,notes,from,to){var keys={},orphan=0,mine=0,W=rcCfg().win,last=fdLastDispatch(),days={};R.lines.forEach(function(f){keys[suKey(f)]=1;days[f.d]=1;});
  Object.keys(notes||{}).forEach(function(k){var n=notes[k];if(!n||!n.rc||/^m\|/.test(k))return;mine++;var d=k.split("|")[0];if(d>=from&&d<=to&&!keys[k])orphan++;});
  var open=Object.keys(days).filter(function(d){return last&&addDays(d,W)>last;}).sort();
  return {orphan:orphan,local:!suCanEdit()&&mine>0,open:open,last:last,win:W};}
function fdRcName(x){if(x.side==="over")return FD_OVER_RC[x.k]||x.k;if(x.k==="ushort")return "Unexplained shortfall";return suRcName(x.k)||x.k;}
function fdRootName(r){return (FD_ROOTS.filter(function(x){return x[0]===r;})[0]||["",r])[1];}
/* the shown numbers, rounded top-down (the delta, then each side, then the causes inside it) so every shown part adds up to
   its shown whole and each side keeps its own rounding wherever arithmetic allows */
function fdShown(D){var F=D.F,P={},G={},sp=fdRound([F?D.short/F*100:0,F?D.over/F*100:0],1),sk=fdRound([D.short,D.over],0);
  [[FD_SH,0],[FD_OV,1]].forEach(function(x){var L=x[0],p=fdRound(L.map(function(k){return F?(D.why[k]||0)/F*100:0;}),1,sp[x[1]]),g=fdRound(L.map(function(k){return D.why[k]||0;}),0,sk[x[1]]);L.forEach(function(k,i){P[k]=p[i];G[k]=g[i];});});
  var W=FD_SH.concat(FD_OV),add=function(L,M){return Math.round(L.reduce(function(a,k){return a+M[k];},0)*10)/10;},cell={};
  FD_ROOTS.forEach(function(r){var s=FD_SH.filter(function(k){return FD_ROOT[k]===r[0];}),o=FD_OV.filter(function(k){return FD_ROOT[k]===r[0];});
    cell[r[0]]={sh:s.length?add(s,P):null,ov:o.length?add(o,P):null,kg:add(s.concat(o),G),pts:add(s.concat(o),P)};});
  var tKg=add(W,G),share=fdRound(FD_ROOTS.map(function(r){return tKg?cell[r[0]].kg/tKg*100:0;}),0);FD_ROOTS.forEach(function(r,i){cell[r[0]].share=share[i];});
  return {P:P,G:G,cell:cell,sh:sp[0],ov:sp[1],shKg:sk[0],ovKg:sk[1],tot:add(W,P),tKg:tKg};}
/* reason codes rounded the same way, inside their side */
function fdRcShown(D,X){var F=D.F,pt=[],kg=[];[["short",X.sh,X.shKg],["over",X.ov,X.ovKg]].forEach(function(s){var I=[];D.rc.forEach(function(x,i){if(x.side===s[0])I.push(i);});
    var p=fdRound(I.map(function(i){return F?D.rc[i].kg/F*100:0;}),1,s[1]),g=fdRound(I.map(function(i){return D.rc[i].kg;}),0,s[2]);I.forEach(function(i,j){pt[i]=p[j];kg[i]=g[j];});});return {pt:pt,kg:kg};}
function fdSideShare(X){return X&&X.tKg?fdRound([X.shKg/X.tKg*100,X.ovKg/X.tKg*100],0,100):null;} // the sides' shares of the delta, from KG, in whole % that add up to 100 (v1.32)
function fdPP(kg,F){return F?(kg/F*100).toFixed(1):"—";}
function fdN(v){return pctPts(v);} // a share of the Daily FC (×100), shown as % since v1.32 — the value itself never changed
/* the issue tree: Delta → Shortfall | Oversupply → the causes on each side */
function fdWhyName(k,one){return one&&k==="later"?"Dispatched after the day":one&&k==="earlier"?"An earlier day's order dispatched on the day":FD_WHY[k];}
function fdTree(D,X,one){var lbl=function(k){return fdWhyName(k,one);},mx=Math.max.apply(null,FD_SH.concat(FD_OV).map(function(k){return X.P[k];}).concat([0.1]));
  var bt=function(t){return '<button type="button" class="fdn-btn" aria-haspopup="dialog" aria-controls="fdnPanel" aria-expanded="false">'+esc(t)+'</button>';}; // v2.7.0: a real button in every node opens its card (94_fdnode.js); a click anywhere on the box does too
  var leaf=function(k){return '<div class="mc-n mc-l2" data-fdn="why:'+k+'" title="'+esc(fdRootName(FD_ROOT[k])+" — "+lbl(k)+" · open its card: by customer, SKU and date")+'"><i class="mc-sw" style="background:var(--mc-'+FD_ROOT[k]+')"></i><span><span class="mc-nm">'+bt(lbl(k))+'</span><em class="mc-bar" style="width:'+Math.max(2,Math.round(X.P[k]/mx*100))+'%;background:var(--mc-'+FD_ROOT[k]+')"></em></span><b>'+fdN(X.P[k])+'</b><i class="mc-kg">'+fmtKg(X.G[k])+' KG</i></div>';};
  var br=function(cls,name,sub,pts,kg,L){var on=L.filter(function(k){return (D.why[k]||0)>0.5;});
    return '<div class="mc-br '+cls+'"><div class="mc-n mc-l1" data-fdn="side:'+(cls==="mc-sh"?"short":"over")+'" title="'+esc(name+" · open its card: by customer, SKU and date")+'"><span>'+bt(name)+'</span><b>'+fdN(pts)+'</b><i class="mc-kg">'+fmtKg(kg)+' KG</i><small>'+esc(sub)+'</small></div><div class="mc-leaves">'+(on.length?on.map(leaf).join(""):'<div class="mc-n mc-l2 mc-none"><span>None</span></div>')+'</div></div>';};
  return '<div class="mc-tree" role="group" aria-label="'+esc("Fulfillment delta "+fdN(X.tot)+": shortfall "+fdN(X.sh)+", oversupply "+fdN(X.ov)+". "+FD_SH.concat(FD_OV).filter(function(k){return (D.why[k]||0)>0.5;}).map(function(k){return lbl(k)+" "+fdN(X.P[k]);}).join(", "))+'">'+
    '<div class="mc-n mc-l0" data-fdn="all" title="Fulfillment delta · open its card: by customer, SKU and date"><span>'+bt("Fulfillment delta")+'</span><b>'+fdN(X.tot)+'</b><i class="mc-kg">'+fmtKg(X.tKg)+' KG</i><small>of the Daily FC</small></div>'+
    '<div class="mc-brs">'+br("mc-sh","Shortfall","Daily FC above dispatch",X.sh,X.shKg,FD_SH)+br("mc-ov","Oversupply","dispatch above Daily FC",X.ov,X.ovKg,FD_OV)+'</div></div>';}
/* the same tree as a table, visually hidden: Excel of the visual exports it and screen readers read it. It sits last in the
   panel, so the sheets the panel's Excel already had keep their names and order (the tree is the last "Table N") */
function fdTreeTable(D,X,one){var lbl=function(k){return fdWhyName(k,one);},row=function(lv,sd,c,r,p,k){return '<tr><td>'+lv+'</td><td>'+esc(sd)+'</td><td>'+esc(c)+'</td><td>'+esc(r)+'</td><td>'+fdN(p)+'</td><td>'+fmtKg(k)+'</td></tr>';},
    side=function(nm,L,pts,kg){return row(1,nm,nm,"",pts,kg)+L.filter(function(k){return (D.why[k]||0)>0.5;}).map(function(k){return row(2,nm,lbl(k),fdRootName(FD_ROOT[k]),X.P[k],X.G[k]);}).join("");};
  return '<div class="mc-sr"><table class="mc-tree-tbl"><caption>The MECE tree of the Fulfillment delta</caption><thead><tr><th>Level</th><th>Side</th><th>Cause</th><th>Root cause</th><th>% of the Daily FC</th><th>KG</th></tr></thead><tbody>'+
    row(0,"","Fulfillment delta","",X.tot,X.tKg)+side("Shortfall",FD_SH,X.sh,X.shKg)+side("Oversupply",FD_OV,X.ov,X.ovKg)+'</tbody></table></div>';}
/* the root-cause × side matrix: every cell exclusive, rows and columns both add up to the delta */
/* the one note for when the delta is not exactly Shortfall + Oversupply — a customised formula, or Fulfillment stopped at 0 %;
   the panel, the deck slide and the stand-up summary all say it, so no view states a sum that does not hold */
function fdWarnText(D,w){return !D.std?"Your Fulfillment formula is customised (Formulas page), so its delta ("+fmtPct(D.delta,1)+") is not exactly |Dispatch − Daily FC| ÷ Daily FC ("+fmtPct(D.devPct,1)+"); the split"+(w||"")+" is of the latter.":D.clamp?"Dispatch differs from the Daily FC by more than the Daily FC itself, so Fulfillment stops at 0 %; the split"+(w||"")+" adds up to "+fmtPct(D.devPct,1)+".":"";}
function fdMatrix(D,X){var na='<td class="mc-na" title="Not possible on this side">·</td>',ok=D.std&&Math.abs(sum(D.atoms,function(a){return a.kg;})-D.dev)<0.5;
  return '<table class="mx mc-mx"><thead><tr><th style="text-align:left">Root cause</th><th>Shortfall</th><th>Oversupply</th><th>Delta</th><th>KG</th><th>Share of the delta</th></tr></thead><tbody>'+
    FD_ROOTS.map(function(r){var c=X.cell[r[0]];return '<tr'+(c.kg>0?' class="click" data-fdn="root:'+r[0]+'"':'')+'><td style="text-align:left" title="'+esc(r[2])+'"><i class="mc-sw" style="background:var(--mc-'+r[0]+')"></i>'+(c.kg>0?fdnBtn(r[1]):esc(r[1]))+'</td>'+(c.sh==null?na:'<td>'+fdN(c.sh)+'</td>')+(c.ov==null?na:'<td>'+fdN(c.ov)+'</td>')+'<td><b>'+fdN(c.pts)+'</b></td><td>'+fmtKg(c.kg)+'</td><td>'+c.share+'%</td></tr>';}).join("")+
    '<tr class="tot click" data-fdn="all"><td style="text-align:left">'+fdnBtn("Fulfillment delta")+'</td><td>'+fdN(X.sh)+'</td><td>'+fdN(X.ov)+'</td><td>'+fdN(X.tot)+'</td><td>'+fmtKg(X.tKg)+'</td><td>100%</td></tr></tbody></table>'+
    '<p class="mc-check '+(ok?"mc-ok":"mc-warn")+'">'+(ok?'✓ MECE: each KG of the delta is in one cell only, and nothing is left out — the rows and the columns both add up to <b>'+fdN(X.tot)+'</b> ('+fmtKg(X.tKg)+' KG) = 100 % − Fulfillment '+fmtPct(D.fulfil,1)+'.'
      :'The cells add up to |Dispatch − Daily FC| ÷ Daily FC = '+fdN(X.tot)+' ('+fmtKg(X.tKg)+' KG); the Fulfillment shown uses a customised formula or stops at 0 %, see the note above.')+'</p>';}
/* the bridge from the order view (OTIF gap, every ordered KG not on time in full) to the delta — exact, line by line */
/* the bridge's shown lines; "covered" is the balancing line, so the shown column adds up */
function fdBridgeShown(D,X){var F=D.F,r1=function(v){return Math.round(v*10)/10;},og=r1(F?D.otifGap/F*100:0),sm=r1(F?D.same/F*100:0),ogK=Math.round(D.otifGap),smK=Math.round(D.same);
  return {og:og,sm:sm,cv:r1(og-sm-(X.sh-X.P.ushort-X.P.chan)),ogK:ogK,smK:smK,cvK:ogK-smK-(X.shKg-X.G.ushort-X.G.chan)};}
function fdBridge(D,X){var B=fdBridgeShown(D,X),og=B.og,sm=B.sm,un=X.P.ushort,ch=X.P.chan,cv=B.cv,ogK=B.ogK,smK=B.smK,cvK=B.cvK,gn=fdGrainShort(D.grain);
  var row=function(sign,txt,p,k,cls){return '<tr'+(cls?' class="'+cls+'"':'')+'><td class="mc-sg">'+sign+'</td><td style="text-align:left">'+txt+'</td><td>'+fdN(p)+'</td><td>'+fmtKg(k)+'</td></tr>';};
  return '<table class="mx mc-bridge"><thead><tr><th></th><th style="text-align:left">From the order view to the Fulfillment delta</th><th>% of Daily FC</th><th>KG</th></tr></thead><tbody>'+
    row("","<b>OTIF gap</b> — Daily FC not on time in full",og,ogK,"mc-b0")+
    row("−","Changed or late, but inside the dates at the same "+esc(gn)+" — the KPI does not see it",sm,smK)+
    row("−","Covered by other dispatch of the same "+esc(gn)+" — the KPI nets it",cv,cvK)+
    (ch>0||X.G.chan>0?row("+","Booked under another channel — on time, but a gap at this grain",ch,X.G.chan):"")+
    (un>0||X.G.ushort>0?row("+","Unexplained shortfall — not traced to an order",un,X.G.ushort):"")+
    row("=","<b>Shortfall</b>",X.sh,X.shKg,"mc-b1")+row("+","Oversupply — not in the order view",X.ov,X.ovKg)+row("=","<b>Fulfillment delta</b> = 100 % − Fulfillment",X.tot,X.tKg,"mc-b1")+'</tbody></table>';}
/* v2.4.1: the "before you act" / "Reading these numbers" box under the delta is removed at the user's request; the flags it read
   (D.flags) stay for the audit and the Committee. */
function fdPanel(sl,opt){opt=opt||{};var D=fdCalc(sl);if(!D.F||D.fulfil==null)return "";var F=D.F,X=fdShown(D),one=D.from===D.to,dl=one?dLabel(D.from,true):dLabel(D.from)+" – "+dLabel(D.to);
  var RS=fdRcShown(D,X);
  var rcT='<table class="mx fd-tbl"><thead><tr><th style="text-align:left">Reason code</th><th style="text-align:left">Family</th><th>% of the Daily FC</th><th>KG</th><th>Orders</th><th title="KG whose code was set by hand in the stand-up order list (the rest is suggested from the order’s 360° group)">Set by hand</th></tr></thead><tbody>'+
    D.rc.map(function(x,i){var head=(i===0||D.rc[i-1].side!==x.side)?'<tr class="fd-sub"><td colspan="6" style="text-align:left">'+(x.side==="short"?"Shortfall":"Oversupply")+'</td></tr>':'';
      return head+'<tr class="click" data-fdrc="'+i+'" tabindex="0" title="Open the reason-code card: where its KG sits, its order lines'+pv(" and the corrective action","")+'"><td style="text-align:left">'+esc(fdRcName(x))+'</td><td style="text-align:left">'+esc(x.fam?suRcFamName(x.fam):"—")+'</td><td>'+fdN(RS.pt[i])+'</td><td>'+fmtKg(RS.kg[i])+'</td><td>'+(x.n||"—")+'</td><td>'+(x.side==="short"&&x.k!=="ushort"?fmtPct(x.kg?x.hand/x.kg:0,0):'<span class="dk-small">rule</span>')+'</td></tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left" colspan="2">Fulfillment delta</td><td>'+fdN(X.tot)+'</td><td>'+fmtKg(X.tKg)+'</td><td></td><td>'+(D.short>0.5?fmtPct(D.hand/D.short,0):"—")+'</td></tr></tbody></table>';
  var topR=FD_ROOTS.slice().sort(function(a,b){return X.cell[b[0]].pts-X.cell[a[0]].pts;})[0],ful=Math.max(0,1-(D.devPct||0));
  var head='<div class="fd-head"><div class="fd-big"><span>Fulfillment</span><b>'+fmtPct(D.fulfil,1)+'</b></div><div class="fd-big fd-d"><span>Fulfillment delta</span><b>'+fmtPct(D.delta,1)+'</b></div>'+
    '<div class="fd-eq">= Shortfall <b>'+fdN(X.sh)+'</b> + Oversupply <b>'+fdN(X.ov)+'</b> of the '+fmtKg(F)+' KG Daily FC'+(X.tot>0&&fdSideShare(X)?' ('+fdSideShare(X)[0]+'% and '+fdSideShare(X)[1]+'% of the delta)':'')+(X.tot>0&&topR?' · largest root cause: <b>'+esc(topR[1])+'</b> ('+fdN(X.cell[topR[0]].pts)+')':'')+'</div></div>'+
    '<div class="fd-bar" role="img" aria-label="'+esc("Fulfillment "+fmtPct(D.fulfil,1)+", shortfall "+fdN(X.sh)+", oversupply "+fdN(X.ov)+"")+'"><span class="fd-ok" style="flex:'+ful.toFixed(4)+'" title="'+esc("Fulfillment "+fmtPct(D.fulfil,1))+'"></span>'+
      (D.short>0.5?'<span class="fd-sh" style="flex:'+(D.short/F).toFixed(4)+'" title="'+esc("Shortfall "+fdN(X.sh)+" · "+fmtKg(X.shKg)+" KG")+'"></span>':'')+
      (D.over>0.5?'<span class="fd-ov" style="flex:'+(D.over/F).toFixed(4)+'" title="'+esc("Oversupply "+fdN(X.ov)+" · "+fmtKg(X.ovKg)+" KG")+'"></span>':'')+'</div>'+
    '<div class="fd-leg"><span><i class="fd-ok"></i>Fulfilled '+fmtPct(D.fulfil,1)+'</span><span><i class="fd-sh"></i>Shortfall '+fdN(X.sh)+'</span><span><i class="fd-ov"></i>Oversupply '+fdN(X.ov)+'</span></div>';
  var wt=fdWarnText(D," below"),warn=wt?'<p class="fd-note">'+esc(wt)+'</p>':'';
  var two='<div class="fd-two"><div class="mc-col"><h4 class="mc-h">The MECE tree — by side, then by cause</h4>'+fdTree(D,X,one)+'</div><div class="mc-col"><h4 class="mc-h">The same delta by root cause and side</h4><div class="tblwrap">'+fdMatrix(D,X)+'</div></div></div>';
  var low=opt.bridge?'<div class="fd-two"><div class="mc-col"><h4 class="mc-h">The bridge from on time in full</h4><div class="tblwrap">'+fdBridge(D,X)+'</div></div><div class="mc-col"><h4 class="mc-h">By reason code</h4><div class="tblwrap">'+rcT+'</div></div></div>'
    :'<div class="mc-col"><h4 class="mc-h">By reason code</h4><div class="tblwrap">'+rcT+'</div></div>';
  return visual(12,"Fulfillment and its delta, MECE — "+dl,"",'<div class="fd">'+head+warn+two+low+fdnReadBlock(D,X)+fdTreeTable(D,X,one)+'</div>',
    note("Fulfillment = 1 − |Dispatch − Daily FC| ÷ Daily FC, by "+fdGrainName(D.grain)+" (Formulas page). At each "+fdGrainName(D.grain)+" the gap is either a shortfall or an oversupply, so Delta = Shortfall + Oversupply; each side is split by what the 360° matching found for the same KG, with “Unexplained” for what it cannot trace — each KG in one place, nothing left out. The matrix regroups the same KG by root cause: a size swap is one substitution (the size ordered short, the size sent over). Reason codes are each order's own code from the stand-up"+pv(" (change it in the order list on the Fulfillment 360° page)","")+"; oversupply has its own codes."+(opt.bridge?" The bridge starts from the OTIF gap of the order view (every ordered KG not sent as ordered on the day) and arrives at the same delta.":"")));}
/* v3.0.17 · you asked for a Orvex / Lumora slicer on this exhibit, with the main filter working and reflecting it:
   the buttons set the main Product slicer (applyFilters), so the exhibit, the rest of the page, the slicer bar and its
   chip all show the same product, and a product picked in the slicer bar lights the matching button. One filter, never
   a second one hidden on this exhibit. Only the products in the data (a limited user sees their own). */
var FD_PRODS=["Orvex","Lumora"];
function fdProdCtl(){var have=prodsIn(),L=FD_PRODS.filter(function(p){return have.indexOf(p)>=0;});if(L.length<2)return "";
  var sel=S.f.p||[],cur=!sel.length?"":sel.length===1?sel[0]:"\u0001";
  return '<div class="fd-prod" role="group" aria-label="Product (the Product slicer)">'+[["","All"]].concat(L.map(function(p){return [p,p];})).map(function(x){var on=x[0]===cur;
    return '<button type="button" data-fdp="'+esc(x[0])+'" aria-pressed="'+on+'"'+(on?' class="on"':'')+'>'+esc(x[1])+'</button>';}).join("")+'</div>';}
function fdProdWire(box){box.querySelectorAll("[data-fdp]").forEach(function(b){b.addEventListener("click",function(){var v=b.getAttribute("data-fdp");if(b.getAttribute("aria-pressed")==="true")return;applyFilters({p:v?[v]:[]});});});}
function fdMount(el,where){try{var sl=slice();if(!sl.rows.length)return;var html=fdPanel(sl,{bridge:where!=="kpis"});if(!html)return;var w=document.createElement("div");w.innerHTML='<div class="grid fd-grid">'+html+'</div>';var box=w.firstChild,ex=box.querySelector(".exnum");if(ex)ex.remove(); // drawn last but shown first: no exhibit number out of order
  var h3=box.querySelector(".vt > h3"),pc=h3?fdProdCtl():"";if(pc){h3.insertAdjacentHTML("afterend",pc);fdProdWire(box);}
  if(where==="kpis"){var k=el.querySelector(".kpis");if(k&&k.parentNode){k.parentNode.insertBefore(box,k.nextSibling);return;}}
  var g=el.querySelector(".grid");if(g)g.insertBefore(box.firstChild,g.firstChild);}catch(e){console.error(e);}}
var _pgOverviewFD=pgOverview;pgOverview=function(el){_pgOverviewFD(el);fdMount(el,"kpis");};
var _pgRcaFD=pgRca;pgRca=function(el){_pgRcaFD(el);if(lsGet("of_rc_view","lines")!=="deck"&&S.rows.length)fdMount(el,"grid");};EXTRA_PAGES.rca=pgRca;
