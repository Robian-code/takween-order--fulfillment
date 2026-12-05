/* ================= Daily scorecard — the 360° page's third view (v1.30) =================
   The fulfilment sheet as one table: Forecast Accuracy, Order Fulfillment and Sales Attainment for each product, in a block
   per source (Overall, then each category), one column per day of the month and the month to date (MTD).
   · Every cell is the dashboard's own measure (Formulas page: fcacc, fulfil, attain, at its grain) on that day's rows —
     nothing new is computed — and the MTD is the same measure over the month to date, not an average of the days.
   · The month is the 360° page's as-of month (the deck's), the other slicers apply, days still to come are blank and a day
     without Daily FC (or CDP) is "—", not available.
   · Targets start at the sheet's values and are kept in the settings (into the file with Save into file); each cell is
     tinted against its line's target, comparing the whole percentage shown, so the colour never contradicts the number.
   · It takes the 360° page in the outermost wrapper (this file loads after every module that adds a 360° panel), so none
     of those panels runs on this view; they all stay as they were on Analysis.                                          */
var SC_M=[["fcacc","Forecast Accuracy"],["fulfil","Order Fulfillment"],["attain","Sales Attainment"]];
var SC_T0={fcacc:0.6,fulfil:0.9,attain:0.9},SC_T1={"attain|Lumora":0.95}; // the sheet's targets
function scDefT(m,p){return SC_T1[m+"|"+p]!=null?SC_T1[m+"|"+p]:SC_T0[m];}
function scTOk(t){return typeof t==="number"&&isFinite(t)&&t>=0.01&&t<=10;} // 1 – 1000 %, the same range as the dialog
function scTarget(m,p){var T=S.settings.scTargets,t=T&&typeof T==="object"&&Object.prototype.hasOwnProperty.call(T,m+"|"+p)?T[m+"|"+p]:null;return scTOk(t)?t:scDefT(m,p);}
function scCanEdit(){return can("formulas");} // the Admin, or an Editor outside the read-only lock — as for formulas
function scSrcName(c){return c!=="*"?c:(S.f.c||[]).length?"Selected categories":"Overall";} // with a category slicer the first block is only those
function scDayLbl(d){return (+d.slice(8,10))+"-"+ebMon(d);}
function scPct(v){return v==null||!isFinite(v)?null:Math.round(v*100);}
function scData(sl){var asOf=dkAsOf(sl);if(!asOf)return null;var ms=asOf.slice(0,8)+"01",nd=daysInMonth(ms),days=[];
  for(var i=1;i<=nd;i++)days.push(ms.slice(0,8)+(i<10?"0":"")+i);
  // one pass: each row lands in its day's Overall and category groups; the month to date adds up the day groups, so no row is kept twice more
  var rows=filterRows(Object.assign({},S.f,{from:ms,to:asOf})),G={},add=function(k,r){(G[k]||(G[k]=[])).push(r);};
  rows.forEach(function(r){add(r.d+"|"+r.p+"|*",r);if(r.c)add(r.d+"|"+r.p+"|"+r.c,r);});
  var A={},M={};Object.keys(G).forEach(function(k){var i=k.indexOf("|"),mk="M"+k.slice(i);A[k]=agg(G[k]);aggAdd(M[mk]||(M[mk]=aggStart()),G[k]);});Object.keys(M).forEach(function(k){A[k]=aggFinish(M[k]);});
  var op=orderFor("p"),oc=orderFor("c"),P=uniq(rows.map(function(r){return r.p;})).filter(Boolean).sort(function(a,b){return op(a)-op(b)||(a<b?-1:1);}),
    C=uniq(rows.map(function(r){return r.c;})).filter(Boolean).sort(function(a,b){return oc(a)-oc(b)||(a<b?-1:1);});
  var val=function(m,p,c,d){var a=A[(d||"M")+"|"+p+"|"+c];return a?a[m]:null;},lines=[];
  ["*"].concat(C).forEach(function(c){SC_M.forEach(function(m){P.forEach(function(p){var v=val(m[0],p,c),t=scTarget(m[0],p);lines.push({m:m[0],mn:m[1],p:p,c:c,t:t,mtd:v,ok:scPct(v)==null?null:scPct(v)>=scPct(t)});});});});
  return {ms:ms,asOf:asOf,days:days,P:P,C:C,src:["*"].concat(C),lines:lines,val:val,n:rows.length,mon:ebMon(ms),month:new Date(ms+"T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"})};}
/* the action title, the same in both angles: how many lines are on target month to date, and the one furthest below */
function scTitle(Z){var L=Z.lines.filter(function(l){return l.ok!=null;}),on=L.filter(function(l){return l.ok;}),lo=L.filter(function(l){return !l.ok;}).sort(function(a,b){return (scPct(a.mtd)-scPct(a.t))-(scPct(b.mtd)-scPct(b.t));})[0];
  if(!L.length)return "Daily scorecard — no Daily FC in "+Z.mon;
  return "Month to date: "+on.length+" of "+L.length+" lines on target"+(lo?"; the furthest below is "+lo.mn+" - "+lo.p+", "+scSrcName(lo.c)+": "+fmtPct(lo.mtd,0)+" against "+fmtPct(lo.t,0):"");}
function scTable(Z){var cell=function(v,t,cls,tip){var p=scPct(v);if(p==null)return '<td class="sc-na'+cls+'"'+(tip?' title="'+esc(tip+": not available")+'"':'')+'>—</td>';
    return '<td class="'+(p>=scPct(t)?"sc-ok":"sc-no")+cls+'"'+(tip?' title="'+esc(tip+": "+p+"% (target "+scPct(t)+"%)")+'"':'')+'>'+p+'%</td>';};
  var per=SC_M.length*Z.P.length,mid=per%2?(per-1)/2:per/2-1,h='<thead><tr><th class="sc-m" scope="col">Metrics</th><th class="sc-s" scope="col">Category</th><th class="sc-t" scope="col">Target</th>'+
    Z.days.map(function(d,i){return '<th class="sc-d'+(i?"":" sc-g")+'" scope="col">'+scDayLbl(d)+'</th>';}).join("")+'<th class="sc-mtd sc-g" scope="col">MTD-'+Z.mon.toUpperCase()+'</th></tr></thead><tbody>';
  Z.lines.forEach(function(l,i){var k=i%per,nm=l.mn+" - "+l.p,src=scSrcName(l.c),tip=nm+", "+src;
    h+='<tr class="'+(k?"":"sc-b0")+'"><th class="sc-m" scope="row">'+esc(nm)+'</th><td class="sc-s'+(k===mid?(per%2?" sc-mid":" sc-low"):" sc-rep")+'"><span>'+esc(src)+'</span></td><td class="sc-t">'+fmtPct(l.t,0)+'</td>'+
      Z.days.map(function(d,j){var g=j?"":" sc-g";return d>Z.asOf?'<td class="sc-fut'+g+'"></td>':cell(Z.val(l.m,l.p,l.c,d),l.t,g,tip+" · "+dLabel(d));}).join("")+cell(l.mtd,l.t," sc-mtdv sc-g",tip+" · month to date")+'</tr>';});
  return '<div class="tblwrap sc-wrap"><table class="mx sc-tbl">'+h+'</tbody></table></div>';}
function pgScore(el,sl){var Z=scData(sl),sw=rcViewSwitch("score");
  if(!Z){el.innerHTML=pageHead("Fulfillment 360°",sl,null,"No Daily FC up to the end of the selected dates — nothing to score")+sw+emptyBox("No Daily FC lines.");rcWireSwitch(el);return;}
  var g=fdGrainName(S.settings.grain||"p_s"),ed=scCanEdit(),
    leg='<div class="sc-leg"><span><i class="sc-sw sc-ok"></i>On or above target</span><span><i class="sc-sw sc-no"></i>Below target</span><span>— no Daily FC (or CDP) that day</span>'+(ed?'<button type="button" class="btn ghost" id="scTargets" data-html2canvas-ignore="true">Targets…</button>':'')+'</div>',
    nt=note("Forecast Accuracy = "+fText("fcacc")+" · Order Fulfillment = "+fText("fulfil")+" · Sales Attainment = "+fText("attain")+", by "+g+" (Formulas page). Each day is that day's rows; MTD is the same measure over "+dLabel(Z.ms)+" – "+dLabel(Z.asOf)+", not an average of the days. The slicers apply; days after "+dLabel(Z.asOf)+" are blank. A cell's colour compares the whole percentage shown with its line's target"+(ed?" (Targets… changes them; Save into file shares them)":"")+".");
  el.innerHTML=pageHead("Fulfillment 360°",sl,"Scorecard · "+Z.month+" · as of "+dLabel(Z.asOf),esc(scTitle(Z)))+sw+
    '<div class="grid">'+visual(12,"Daily scorecard — "+Z.month,dLabel(Z.ms)+" – "+dLabel(Z.asOf),leg+scTable(Z),nt)+'</div>';
  rcWireSwitch(el);var b=el.querySelector("#scTargets");if(b)b.addEventListener("click",function(){scTargetsDlg(Z);});}
function scTargetsDlg(Z){var P=uniq(PRODUCTS.concat(Z.P));
  var body='<p class="sub">Each line\'s target, in % (rounded to a whole %). Your sheet\'s values are the defaults.</p><table class="mx sc-tt"><thead><tr><th>Metric</th>'+P.map(function(p){return '<th>'+esc(p)+'</th>';}).join("")+'</tr></thead><tbody>'+
    SC_M.map(function(m){return '<tr><th scope="row">'+esc(m[1])+'</th>'+P.map(function(p){return '<td><input type="number" min="1" max="1000" step="1" inputmode="numeric" data-sct="'+esc(m[0]+"|"+p)+'" value="'+scPct(scTarget(m[0],p))+'" aria-label="'+esc(m[1]+" - "+p+" target, %")+'"></td>';}).join("")+'</tr>';}).join("")+'</tbody></table>';
  modal("Scorecard targets",body,[{label:"Back to the sheet's targets",onClick:function(){delete S.settings.scTargets;scSaveT("Targets back to the sheet's values.");}},{label:"Cancel"},
    {label:"Save",pri:true,onClick:function(back){var o={},bad=false;back.querySelectorAll("[data-sct]").forEach(function(i){var v=+i.value,k=i.getAttribute("data-sct"),q=k.indexOf("|");if(i.value===""||!isFinite(v)||v<1||v>1000){bad=true;i.setAttribute("aria-invalid","true");return;}
        v=Math.round(v)/100;if(v!==scDefT(k.slice(0,q),k.slice(q+1)))o[k]=v;}); // only what differs from the sheet is kept, so a default stays a default
      if(bad){toast("Each target is a number from 1 to 1000 % (rounded to a whole %).",true);return false;}if(Object.keys(o).length)S.settings.scTargets=o;else delete S.settings.scTargets;scSaveT("Targets saved — Save into file shares them.");}}],true);}
function scSaveT(msg){saveSettings().then(function(){audit("Scorecard targets",JSON.stringify(S.settings.scTargets||"sheet defaults"));toast(msg);renderPage(true);}).catch(function(){toast("Saved for this session, but storing them failed.",true);renderPage(true);});}
var _pgRcaSC=pgRca;pgRca=function(el){if(lsGet("of_rc_view","lines")==="score"&&S.rows.length){if(DK.fs)dkExitFs(el);pgScore(el,slice());return;}_pgRcaSC(el);};EXTRA_PAGES.rca=pgRca;
