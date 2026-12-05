/* ================= v5.0.0 · Yield check — the yield in Dispatch against the yield in Actual Sales (and the item master) =================
   You asked (2 Dec 2026): "highlight any discrepancies on yield used in dispatch data and the actual Sales".
   Plan vs Sales sets the sales against Dispatch in HO-equivalent KG, so the two must agree on how much finished product a KG
   of HO makes. Per item code, under the page's dates and slicers:
   - Dispatch: Weight ÷ Volume over its Dispatch lines (the workbook's Volume is Weight ÷ the line's YIELD); the lowest and
     highest line are shown under it (the Data page's "Volume ≠ Weight ÷ Yield" already counts the lines that disagree).
   - Actual Sales: Weight ÷ HO Volume over the sales lines that carry both (the file's own conversion). A line with one
     quantity only is converted with the dispatch yield (yieldFor), so it can never disagree: it is counted and said.
   - The item master's "Yield %" for the year of the data ("Yield %-Y 2026"; else its latest year; else "Yield"), when loaded.
   A difference of the tolerance or more (2 points by default, set on the card) is flagged: amber, red from twice the
   tolerance. "KG moved" is what the difference shifts in Plan vs Sales: the sales' own HO KG less the HO KG Dispatch's
   yield would make of the same finished-product KG. Highlighted at the top of Plan vs Sales, in its section 4, in the Data
   page's Data quality (whole file) and in the full Excel report. Read-only: no figure elsewhere changes. Nothing is sent. */
var YC_TOL_DEF=0.02,YC_SHOW="diff";
function ycTol(){var t=+(S.settings&&S.settings.yieldTol);return t>=0.001&&t<=0.2?t:YC_TOL_DEF;}
function ycImCol(){if(!S.im||!S.im.attrs)return null;var A=S.im.attrs.filter(function(a){return /yield/i.test(String(a.label||""));});if(!A.length)return null;
  var d=typeof allDates==="function"?allDates():[],yr=d.length?String(d[d.length-1]).slice(0,4):"",X=A.map(function(a){var m=String(a.label).match(/(20\d\d)/);return {a:a,y:m?m[1]:""};});
  var ex=X.filter(function(x){return x.y&&x.y===yr;})[0];if(ex)return ex.a;var dated=X.filter(function(x){return x.y;}).sort(function(p,q){return q.y.localeCompare(p.y);});return dated.length?dated[0].a:A[0];}
/* "85%", "85", 0.85, "100.00%" → 0.85 / 1; a value that cannot be a yield → null */
function ycNum(v){if(v==null||v==="")return null;var raw=String(v),n=parseFloat(raw.replace(/[%\s,]/g,""));if(!isFinite(n)||n<=0)return null;if(/%/.test(raw)||n>1.5)n/=100;return n>0&&n<=1.5?n:null;}
function ycData(f0){var sl=f0?slice({f:f0}):slice(),V=salesView({ch:[],cu:[]},f0),inR=function(d){return (!sl.from||d>=sl.from)&&(!sl.to||d<=sl.to);},tol=ycTol(),IMC=ycImCol(),M=Object.create(null),E=1e-12;
  function cell(r){var k=r.sku&&r.sku!=="(none)"?String(r.sku):"";if(!k)return null;return M[k]||(M[k]={sku:k,desc:r.desc||"",p:r.p,s:r.s,dw:0,dv:0,dn:0,lo:null,hi:null,sq:0,sh:0,sn:0,cn:0,ckg:0});}
  sl.rows.forEach(function(r){if(r.k!=="a")return;var x=cell(r);if(!x)return;if(!x.desc&&r.desc)x.desc=r.desc;var w=r.w,v=r.v;
    if(typeof w==="number"&&isFinite(w)&&w>0&&v>0){x.dw+=w;x.dv+=v;x.dn++;if(v>=1){var y=w/v;if(x.lo==null||y<x.lo)x.lo=y;if(x.hi==null||y>x.hi)x.hi=y;}}});
  (typeof pvSales==="function"?pvSales(V.sales,f0):V.sales).forEach(function(r){if(!r.d||!inR(r.d))return;var x=cell(r);if(!x)return;if(!x.desc&&r.desc)x.desc=r.desc;var q=r.q,h=r.qh;
    if(q!=null&&h!=null&&q!==0&&h!==0&&(q>0)===(h>0)){x.sq+=Math.abs(q);x.sh+=Math.abs(h);x.sn++;}
    else if(q||h){x.cn++;x.ckg+=Math.abs(salesQ(r,"ho")||0);}});
  var rows=[];Object.keys(M).forEach(function(k){var x=M[k];if(!x.dn&&!x.sn&&!x.cn)return;var yD=x.dv?x.dw/x.dv:null,yS=x.sh?x.sq/x.sh:null,yM=null;
    if(IMC&&typeof imLookup==="function"){var L=imLookup({sku:x.sku,desc:x.desc});if(L&&L.it)yM=ycNum(L.it[2][IMC.i]);}
    var dS=yD!=null&&yS!=null?yS-yD:null,dM=yD!=null&&yM!=null?yM-yD:null,sp=x.lo!=null&&x.hi!=null?x.hi-x.lo:null,fl=[],sev=0;
    if(dS!=null&&Math.abs(dS)>=tol-E){fl.push("Sales yield differs");sev=Math.max(sev,Math.abs(dS)>=2*tol-E?2:1);}
    if(dM!=null&&Math.abs(dM)>=tol-E){fl.push("Item master differs");sev=Math.max(sev,Math.abs(dM)>=2*tol-E?2:1);}
    if(yS==null&&x.cn)fl.push("Sales converted with the dispatch yield");
    if(yD==null&&(x.sn||x.cn))fl.push("No dispatch Weight");
    rows.push({sku:x.sku,desc:x.desc,p:x.p,s:x.s,yD:yD,lo:x.lo,hi:x.hi,sp:sp,dn:x.dn,yS:yS,sn:x.sn,yM:yM,dS:dS,dM:dM,sh:x.sh,sq:x.sq,moved:yD&&x.sh?x.sh-x.sq/yD:null,mabs:yD&&x.sh?Math.abs(x.sh-x.sq/yD):null,cn:x.cn,ckg:x.ckg,sev:sev,flags:fl,st:fl.length?fl.join(" · "):"Within "+fmtPts(tol)});});
  var diff=rows.filter(function(r){return r.dS!=null&&Math.abs(r.dS)>=tol-E;}),mv=0,mvAbs=0;diff.forEach(function(r){mv+=r.moved||0;mvAbs+=Math.abs(r.moved||0);});
  var worst=diff.slice().sort(function(a,b){return Math.abs(b.moved||0)-Math.abs(a.moved||0);}).slice(0,3);
  return {rows:rows,tol:tol,imCol:IMC?String(IMC.label):"",nSku:rows.length,nCmp:rows.filter(function(r){return r.yS!=null&&r.yD!=null;}).length,nDiff:diff.length,nRed:diff.filter(function(r){return r.sev===2;}).length,
    nM:rows.filter(function(r){return r.dM!=null&&Math.abs(r.dM)>=tol-E;}).length,nSpread:rows.filter(function(r){return r.sp!=null&&r.sp>=2*tol-E;}).length,nConv:rows.reduce(function(s,r){return s+r.cn;},0),
    convKg:rows.reduce(function(s,r){return s+r.ckg;},0),moved:mv,movedAbs:mvAbs,worst:worst,hasSales:V.sales.length>0};}
function fmtPts(d){return (Math.round(d*1000)/10).toFixed(1).replace(/\.0$/,"")+" pts";}
function ycPct(v){return v==null||!isFinite(v)?"—":(v*100).toFixed(1)+"%";}
function ycDelta(d,r,tol){if(d==null||!isFinite(d))return "—";var t=(d>=0?"+":"−")+(Math.abs(d)*100).toFixed(1)+" pts",a=Math.abs(d),c=a>=2*tol-1e-12?"yc-r":a>=tol-1e-12?"yc-a":"";return c?'<span class="'+c+'">'+t+'</span>':t;}
function ycName(r){return '<b>'+esc(r.sku)+'</b>'+(r.desc?'<div class="yc-desc">'+esc(r.desc)+'</div>':'');}
/* the strip at the top of Plan vs Sales (and its text for the Data page) */
function ycAlertText(Z){if(!Z.nDiff&&!Z.nM&&!Z.nSpread)return "";var t=[];
  if(Z.nDiff)t.push(Z.nDiff+" item code"+(Z.nDiff===1?"":"s")+": the Actual Sales yield (Weight ÷ HO Volume) differs from Dispatch’s (Weight ÷ Volume) by "+fmtPts(Z.tol)+" or more"+(Z.movedAbs?" — "+fmtKg(Z.movedAbs)+" KG HO-eq. of sales move":""));
  if(Z.nM)t.push(Z.nM+" where the item master’s yield"+(Z.imCol?" (“"+Z.imCol+"”)":"")+" differs from Dispatch’s");
  return t.join("; ")+".";}
function ycAlert(Z){var t=ycAlertText(Z);if(!t)return "";var w=Z.worst.map(function(r){return '<b>'+esc(r.sku)+'</b> '+ycDelta(r.dS,r,Z.tol);}).join(", ");
  return '<div class="yc-alert'+(Z.nRed?" red":"")+'" role="status"><span class="yc-ic" aria-hidden="true">!</span><span><b>Yield check</b> — '+esc(t)+(w?' Largest: '+w+'.':'')+' <a href="#ycCard" class="yc-go">See 4 · Yield check</a></span></div>';}
function ycCardBody(Z){var tile=function(l,v,c){return '<div class="tr-k'+(c?" "+c:"")+'"><div class="tr-l">'+esc(l)+'</div><div class="tr-v">'+v+'</div></div>';};
  return '<div class="tr-tiles yc-tiles">'+tile("Item codes",fmtKg(Z.nSku))+tile("Both yields known",fmtKg(Z.nCmp))+tile("Sales yield differs",fmtKg(Z.nDiff),Z.nDiff?(Z.nRed?"yc-tr":"yc-ta"):"")+
    tile("Item master differs",Z.imCol?fmtKg(Z.nM):"—",Z.nM?"yc-ta":"")+tile("KG HO-eq. moved (either way)",fmtKg(Z.movedAbs),Z.nDiff?"yc-ta":"")+'</div>'+
    '<div class="yc-bar"><label>Tolerance <input type="number" id="ycTol" min="0.1" max="20" step="0.1" value="'+(Math.round(Z.tol*1000)/10)+'"> pts</label>'+
    '<label>Show <select id="ycShow"><option value="diff"'+(YC_SHOW==="diff"?" selected":"")+'>Flagged only</option><option value="all"'+(YC_SHOW==="all"?" selected":"")+'>All item codes</option></select></label>'+
    '<span class="vnote" style="margin:0">Amber from '+fmtPts(Z.tol)+', red from '+fmtPts(2*Z.tol)+'.'+(Z.nConv?' '+fmtKg(Z.nConv)+' sales lines ('+fmtKg(Z.convKg)+' KG HO-eq.) have one quantity only and are converted with the dispatch yield.':'')+'</span></div><div id="ycT"></div>';}
function ycTable(Z){var host=document.getElementById("ycT");if(!host)return;var rows=YC_SHOW==="all"?Z.rows:Z.rows.filter(function(r){return r.sev>0;}),tol=Z.tol;
  if(!rows.length){host.innerHTML='<div class="note-box">'+(Z.rows.length?'No item code is '+fmtPts(tol)+' or more apart. Choose “All item codes” to see every one.':'No item codes in this selection.')+'</div>';return;}
  var kg=function(v){return v==null?"—":fmtKg(v);},pc=function(v){return ycPct(v);};
  tableComp(host,"ycT",[{key:"sku",label:"Item code",search:1,left:1,fmt:function(v,r){return ycName(r);}},{key:"p",label:"Product",search:1},{key:"s",label:"HO/WR Size",search:1},
    {key:"yD",label:"Dispatch yield",fmt:function(v,r){return ycPct(v)+(r.sp!=null&&r.sp>=0.001?'<div class="yc-rng" title="The lowest and the highest of its dispatch lines">'+ycPct(r.lo)+' – '+ycPct(r.hi)+'</div>':'');}},
    {key:"yS",label:"Actual Sales yield",fmt:pc},{key:"dS",label:"Sales − Dispatch",fmt:function(v,r){return ycDelta(v,r,tol);}},
    {key:"yM",label:"Item master yield",fmt:pc},{key:"dM",label:"Master − Dispatch",fmt:function(v,r){return ycDelta(v,r,tol);}},
    {key:"sh",label:"Sales HO KG (file)",fmt:kg},{key:"moved",label:"KG moved",fmt:function(v){return v==null?"—":(v>=0?"+":"−")+fmtKg(Math.abs(v));}},
    {key:"st",label:"Status",search:1,left:1,fmt:function(v,r){return '<span class="yc-st s'+r.sev+'">'+esc(v)+'</span>';}}],rows,{sort:"mabs",per:20,onRow:function(){},rowClass:function(r){return r.sev===2?"yc-row2":r.sev===1?"yc-row1":"";}});}
var _pgPlanVsYC=pgPlanVs;pgPlanVs=function(el){_pgPlanVsYC(el);try{if(!S.sales.length)return;var grid=el.querySelector(".grid");if(!grid)return;var Z=ycData(),sl=slice();
  var a=ycAlert(Z);if(a){var d0=document.createElement("div");d0.innerHTML=a;grid.insertBefore(d0.firstChild,grid.firstChild);}
  var d=document.createElement("div");d.innerHTML=visual(12,"4 · Yield check — Dispatch against Actual Sales",metaFor(sl),ycCardBody(Z),note("Per item code: Dispatch’s Weight ÷ Volume, Actual Sales’ Weight ÷ HO Volume (lines with both) and the item master’s yield"+(Z.imCol?" (“"+Z.imCol+"”)":"")+". KG moved = the sales’ own HO KG less what Dispatch’s yield makes of the same finished-product KG: what the difference shifts in this page’s Actual Sales."));
  var card=d.firstChild;card.id="ycCard";grid.appendChild(card);ycTable(Z);
  var t=document.getElementById("ycTol");if(t)t.addEventListener("change",function(){var v=parseFloat(t.value);if(!(v>=0.1&&v<=20))return;S.settings.yieldTol=Math.round(v*10)/1000;if(typeof saveSettings==="function")saveSettings();renderPage();});
  var s=document.getElementById("ycShow");if(s)s.addEventListener("change",function(){YC_SHOW=s.value==="all"?"all":"diff";ycTable(ycData());});
  el.querySelectorAll(".yc-go").forEach(function(g){g.addEventListener("click",function(e){e.preventDefault();var c=document.getElementById("ycCard");if(c)c.scrollIntoView({behavior:"smooth",block:"start"});});});}catch(e){console.error(e);}};
if(typeof EXTRA_PAGES==='object'&&EXTRA_PAGES)EXTRA_PAGES.planvs=pgPlanVs; /* the page list holds the function itself */
/* the Data page's Data quality: the whole file, no slicer */
var _salesDQYC=salesDQ;salesDQ=function(){var q=_salesDQYC.apply(this,arguments);try{if(S.sales.length&&S.rows.length){var Z=ycData(typeof blankFilters==="function"?blankFilters():null),t=ycAlertText(Z);
  if(t)q.push([Z.nRed?"r":"a","<b>Yield: Dispatch against Actual Sales</b> — "+esc(t)+" See Plan vs Sales › 4 · Yield check."]);}}catch(e){console.error(e);}return q;};
/* the full Excel report */
function ycSheet(f0){var Z=ycData(f0),A=[["Item code","Description","Product","HO/WR Size","Dispatch yield","Dispatch lines low","Dispatch lines high","Dispatch lines","Actual Sales yield","Sales lines (both quantities)","Sales − Dispatch (pts)","Item master yield"+(Z.imCol?" ("+Z.imCol+")":""),"Master − Dispatch (pts)","Sales HO KG (file)","Sales FP KG (file)","KG moved (HO-eq.)","Sales lines converted","Status"]];
  var p=function(v){return v==null?"":Math.round(v*10000)/10000;},d=function(v){return v==null?"":Math.round(v*1000)/10;};
  Z.rows.slice().sort(function(a,b){return b.sev-a.sev||Math.abs(b.moved||0)-Math.abs(a.moved||0);}).forEach(function(r){A.push([r.sku,r.desc,r.p,r.s,p(r.yD),p(r.lo),p(r.hi),r.dn,p(r.yS),r.sn,d(r.dS),p(r.yM),d(r.dM),r.sh||"",r.sq||"",r.moved==null?"":Math.round(r.moved),r.cn,r.st]);});return A;}
var _extraSheetsYC=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsYC(wb,sl,byDims,add);try{if(S.sales.length&&sl&&sl.rows&&sl.rows.length)add("Plan vs Sales — yield check",ycSheet(sl._f||null));}catch(e){console.error(e);}};
if(window.__TEST__)window.__YC={data:function(f){return ycData(f);},tol:ycTol,imCol:function(){var a=ycImCol();return a?String(a.label):"";},alert:function(){return ycAlertText(ycData());},sheet:function(){return ycSheet(null);}};
