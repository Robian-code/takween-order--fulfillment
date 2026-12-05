/* ================= The match audit trail — how each KG was classified, and the checks behind the numbers (v1.33) =================
   The 360° matching itself is unchanged (69_rca.js): it now only keeps, for each order line, its source rows and the
   dispatch line each step used, and marks a step ambiguous when the same rule allowed dispatch of more than one kind
   (size, quality, category, SKU or day) holding more KG than the line needed — the order of the dispatch rows chose which
   one served it, so the step's result stands but which dispatch it took, and what that left for other order lines, could
   have been different.
   · auTrace(f): one Daily FC order line — its source rows, every matching step in plain words with the dispatch line
     used, its confidence, the rest short or nothing dispatched, its reason code and whether that code holds.
   · auSlice(sl): the checks for the page's dates — reconciliation (each must show ✓ or the difference), duplicates,
     ambiguous steps, the confidence mix, reason-code validation and data quality.
   Confidence is a label with a written rule, never a computed probability: High for an exact or SKU / pack match and for
   nothing dispatched; Medium for a quality, size or category change, a late dispatch and a short quantity; one level
   lower when the step was ambiguous (its result stands, but the dispatch it was matched to is one of several).            */
var AU_RULE={exact:["On time, in full","Same day, category, HO/WR Size and quality, and the same SKU (or no SKU on one side).","High"],
  pack:["SKU / pack change","Same day, category, HO/WR Size and quality, but another SKU or pack — counted as fulfilled.","High"],
  quality:["Quality change","Same day, category and HO/WR Size, but another quality — the matching infers a substitution.","Medium"],
  size:["Size variation","Same day and category, another HO/WR Size — the matching infers a substitution.","Medium"],
  cat:["Category change","Same day and HO/WR Size, another category — the matching infers a substitution.","Medium"],
  late:["Dispatch delay","The same product, category, size and quality was dispatched to this customer within the delay window after the order's day.","Medium"],
  short:["Short quantity","Something was dispatched to this customer and product that day, but not this line's KG.","Medium"],
  none:["Nothing dispatched","Nothing was dispatched to this customer and product that day.","High"]};
var AU_LV=["High","Medium","Low"];
function auSrc(f,i){return f.srcs?f.srcs[i]||null:null;} // the dispatch line behind allocation i of a Daily FC line
function auConf(a){var b=(AU_RULE[a.cause]||[0,0,"Medium"])[2];return a.alt>0?AU_LV[Math.min(2,AU_LV.indexOf(b)+1)]:b;}
/* a line's confidence: the lowest label among the steps that carry at least 10 % of its KG */
function auLineConf(f){var lo=0;f.al.forEach(function(a){if(f.f&&a.kg/f.f>=0.1)lo=Math.max(lo,AU_LV.indexOf(auConf(a)));});return AU_LV[lo];}
function auRowKey(r){return [r.d,r.k,r.v,r.w,r.p,r.c,r.ch,r.dp,r.s,r.bp,r.sku,r.desc,r.t].join("\u0001");}
function auDups(rows){var seen={},n=0,kg=0;(rows||[]).forEach(function(r){var k=auRowKey(r);if(seen[k]){n++;kg+=r.v||0;}seen[k]=1;});return {n:n,kg:kg};}
/* a code set by hand that the order's family does not list, or that names a change the matching did not find */
var AU_RC_GRP={qualchg:"quality",sizechg:"size",catchg:"cat",dispdelay:"late"};
function auRcCheck(o){if(!o||o._sug||!o._rc)return "";var k=o._rc,fam=SU_RC_FAM.filter(function(x){return x[0]===o._fam;})[0],own=SU_RC.some(function(r){return r[0]===k;});
  if(k===suRcDef(o))return ""; /* confirming the suggestion by hand is never a contradiction (fresh orvex: size → quality change, by design) */
  if(fam&&own&&fam[2].indexOf(k)<0)return suRcName(k)+" is not a "+suRcFamName(o._fam)+" code";
  var g=AU_RC_GRP[k];if(g&&o.grp&&o.grp!==g)return suRcName(k)+" was set by hand, but the matching found "+((SU_GRP.filter(function(x){return x[0]===o.grp;})[0]||[0,o.grp])[1]).toLowerCase();return "";}
var AU_CACHE=typeof WeakMap==="function"?new WeakMap():null;
function auSlice(sl){var R=rcSlice(sl),D=fdCalc(sl);if(AU_CACHE&&AU_CACHE.has(D))return AU_CACHE.get(D);
  var o={lines:R.lines.length,src:0,dupN:0,dupKg:0,dupLines:[],ambN:0,ambKg:0,ambLines:[],conf:{High:0,Medium:0,Low:0},checks:[],rcBad:[],dq:[]},maxLine=0,usedIn=0,disp=[],seen=new Set();
  var addD=function(x){if(!seen.has(x)){seen.add(x);disp.push(x);}}; /* each dispatch line once, by identity */
  R.lines.concat(R.pre||[]).forEach(function(f){f.al.forEach(function(a,i){var x=auSrc(f,i);if(x&&x.inR){usedIn+=a.kg;addD(x);}});});
  (R.overLines||[]).forEach(addD);
  R.lines.forEach(function(f){var rows=f.rows||[];o.src+=rows.length;var du=auDups(rows);if(du.n){o.dupN+=du.n;o.dupKg+=du.kg;o.dupLines.push(f);}
    var amb=false;f.al.forEach(function(a){o.conf[auConf(a)]+=a.kg;if(a.alt>0){o.ambN++;o.ambKg+=a.kg;amb=true;}});if(amb)o.ambLines.push(f);
    maxLine=Math.max(maxLine,Math.abs(sum(f.al,function(a){return a.kg;})-f.f));});
  disp.forEach(function(x){var du=auDups(x.rows);o.dupN+=du.n;o.dupKg+=du.kg;});
  /* against the dashboard's own totals (agg on the page's slice): rows the matching leaves out — zero or negative KG — show up here */
  var m=agg(sl.rows),neg=sum(sl.rows.filter(function(r){return r.k==="a"&&r.a<0;}),function(r){return r.a;}),X=fdShown(D),byT=0;RC_C.forEach(function(c){byT+=R.by[c[0]]||0;});
  var rcKg=sum(D.rc||[],function(x){return x.kg;}),chk=function(name,ok,detail){o.checks.push({name:name,ok:ok,detail:detail});};
  chk("Every order line: its matching steps add up to its Daily FC",maxLine<0.01,maxLine<0.01?"largest difference "+maxLine.toFixed(3)+" KG over "+fmtKg(R.lines.length)+" lines":"a line is off by "+fmtKg(maxLine)+" KG");
  chk("The order lines carry the page's whole Daily FC",Math.abs(byT-m.f)<1,fmtKg(byT)+" KG classified of "+fmtKg(m.f)+" KG Daily FC on the page"+(Math.abs(byT-m.f)<1?"":" — the difference is Daily FC rows of zero or negative KG, which the matching leaves out"));
  chk("The page's Dispatch = dispatch matched to orders + floor balance / off-forecast order",Math.abs(usedIn+R.over-m.a)<1,fmtKg(usedIn)+" + "+fmtKg(R.over)+" = "+fmtKg(usedIn+R.over)+" KG of "+fmtKg(m.a)+" KG"+(Math.abs(neg)>0.5?" — "+fmtKg(-neg)+" KG of negative dispatch rows (returns) are left out of the matching":""));
  var eqOk=!!D.std&&!D.clamp&&D.F>0&&D.delta!=null&&Math.abs((D.short+D.over)/D.F-D.delta)<5e-4;
  chk("Shortfall + Oversupply = Fulfillment delta",eqOk,eqOk?fdN(X.sh)+" + "+fdN(X.ov)+" = "+fdN(X.tot)+" of the Daily FC; Fulfillment delta "+fmtPct(D.delta,1):(fdWarnText(D)||"Shortfall + Oversupply is "+fmtPct(D.F?(D.short+D.over)/D.F:null,1)+" of the Daily FC, the delta "+fmtPct(D.delta,1)));
  chk("The reason codes add up to the delta KG",Math.abs(rcKg-(D.short+D.over))<1,fmtKg(rcKg)+" KG = "+fmtKg(D.short+D.over)+" KG");
  (D.rc||[]).forEach(function(x){(x.ol||[]).forEach(function(l){var t=auRcCheck(l.o);if(t)o.rcBad.push({o:l.o,kg:l.kg,txt:t});});});
  if(D.flags&&D.flags.orphan)o.rcBad.push({o:null,kg:0,txt:D.flags.orphan+" code"+(D.flags.orphan===1?"":"s")+" set by hand in these dates no longer match an order line"});
  var dq=function(name,test){var L=R.lines.filter(test);if(L.length)o.dq.push({name:name,n:L.length,kg:sum(L,function(f){return f.f;})});};
  dq("Order lines with no customer",function(f){return f.bp==="(none)";});dq("Order lines with no SKU",function(f){return f.sku==="(none)";});
  dq("Order lines with no HO/WR Size",function(f){return !f.s||f.s==="(blank)";});dq("Order lines with no category",function(f){return !f.c||f.c==="(blank)";});
  o.ok=o.checks.every(function(c){return c.ok;});if(AU_CACHE)AU_CACHE.set(D,o);return o;}
/* ---------- one order line, from its source rows to its reason code ---------- */
function auDispTxt(x){return [dLabel(x.d),x.s,x.q,x.c,x.sku!=="(none)"?"SKU "+x.sku:"",x.ch,x.dp].filter(Boolean).join(" · ");}
function auTrace(f,o){var rows=f.rows||[],du=auDups(rows),seen={},tot=sum(f.al,function(a){return a.kg;}),code=o?fdRcName({side:"short",k:o._rc}):"",chkTxt=o?auRcCheck(o):"";
  var head='<div class="au-h"><b>'+esc(dLabel(f.d))+' · '+esc(rcCustName(f.bp))+'</b><span>'+esc([f.p,f.c,f.s,f.q,f.sku!=="(none)"?"SKU "+f.sku:""].filter(Boolean).join(" · "))+'</span><span>'+esc(fmtKg(f.f)+" KG ordered · "+[f.ch,f.dp].filter(Boolean).join(" · "))+'</span></div>';
  var src='<h5 class="rcc-lh">Source rows — '+rows.length+' Daily FC row'+(rows.length===1?"":"s")+(du.n?' · <span class="au-warn">'+du.n+' identical row'+(du.n===1?"":"s")+' (possible duplicate, '+esc(fmtKg(du.kg))+' KG)</span>':'')+'</h5><div class="tblwrap"><table class="mx au-src"><thead><tr><th>Date</th><th style="text-align:left">Channel · depot</th><th style="text-align:left">Description</th><th>KG</th><th></th></tr></thead><tbody>'+
    rows.map(function(r){var k=auRowKey(r),d=seen[k];seen[k]=1;return '<tr><td>'+esc(dLabel(r.d))+'</td><td style="text-align:left">'+esc([r.ch,r.dp].filter(Boolean).join(" · "))+'</td><td style="text-align:left">'+esc(r.desc||"")+'</td><td>'+fmtKg(r.v)+'</td><td>'+(d?'<span class="au-warn">identical to a row above</span>':'')+'</td></tr>';}).join("")+'</tbody></table></div>';
  var steps='<h5 class="rcc-lh">Matching steps — in the order the rules run</h5><div class="tblwrap"><table class="mx au-steps"><thead><tr><th>#</th><th style="text-align:left">Result</th><th style="text-align:left">The rule</th><th style="text-align:left">Dispatch line used</th><th>KG</th><th>Confidence</th></tr></thead><tbody>'+
    f.al.map(function(a,i){var R=AU_RULE[a.cause]||[a.cause,"",""],x=auSrc(f,i),cf=auConf(a);return '<tr><td>'+(i+1)+'</td><td style="text-align:left"><b>'+esc(R[0])+'</b></td><td style="text-align:left;white-space:normal">'+esc(R[1])+(a.alt>0?' <span class="au-warn">Ambiguous: '+a.alt+' other kind'+(a.alt===1?"":"s")+' of dispatch matched the same rule with more KG than needed — the order of the dispatch rows chose this one. The result stands; what was left for other order lines could have been different.</span>':'')+'</td>'+
      '<td style="text-align:left;white-space:normal">'+(x?esc(auDispTxt(x))+'<div class="dk-small">'+esc(fmtKg(x.a)+" KG dispatched on this line, from "+x.rows.length+" row"+(x.rows.length===1?"":"s"))+'</div>':'<span class="dk-small">no dispatch line</span>')+'</td><td><b>'+fmtKg(a.kg)+'</b></td><td><span class="au-c au-'+cf.toLowerCase()+'">'+cf+'</span></td></tr>';}).join("")+
    '<tr class="tot"><td></td><td style="text-align:left" colspan="3">The steps add up to the Daily FC of the line</td><td>'+fmtKg(tot)+'</td><td>'+(Math.abs(tot-f.f)<0.01?"✓":"✗ "+fmtKg(tot-f.f))+'</td></tr></tbody></table></div>';
  var rc=o?'<p class="au-rc"><b>Reason code:</b> '+esc(code)+' — '+(o._sug?"suggested from the line's 360° group (inferred)":"set by hand in the stand-up order list (confirmed)")+(chkTxt?' <span class="au-warn">Check: '+esc(chkTxt)+'</span>':'')+'</p>':'<p class="au-rc"><b>Reason code:</b> '+(f.al.some(function(a){return a.cause!=="exact"&&a.cause!=="pack";})?"none in the delta — what this line missed is covered by other dispatch at the same "+fdGrainName(S.settings.grain||"p_s")+" (the KPI nets it).":"none — the line was on time and in full.")+'</p>';
  return '<div class="au">'+head+'<p class="au-conf">Confidence of the line: <span class="au-c au-'+auLineConf(f).toLowerCase()+'">'+auLineConf(f)+'</span> <span class="dk-small">— the lowest label among the steps that carry at least 10 % of its KG.</span></p>'+rc+steps+src+'</div>';}
/* the audit box: every check with ✓ or its difference, then what needs a look */
function auPanel(sl){var A=auSlice(sl),tot=A.conf.High+A.conf.Medium+A.conf.Low;
  var ck='<ul class="au-checks">'+A.checks.map(function(c){return '<li class="'+(c.ok?"au-ok":"au-no")+'"><b>'+(c.ok?"✓":"✗")+'</b> '+esc(c.name)+' <span class="dk-small">'+esc(c.detail)+'</span></li>';}).join("")+'</ul>';
  var mix='<div class="au-mix">'+AU_LV.map(function(l){return '<span><span class="au-c au-'+l.toLowerCase()+'">'+l+'</span> '+fmtPct(tot?A.conf[l]/tot:null,1)+' <span class="dk-small">('+fmtKg(A.conf[l])+' KG)</span></span>';}).join("")+'</div>';
  var look=[];if(A.ambN)look.push(A.ambN+" ambiguous matching step"+(A.ambN===1?"":"s")+" on "+A.ambLines.length+" order line"+(A.ambLines.length===1?"":"s")+" ("+fmtKg(A.ambKg)+" KG)");
  if(A.dupN)look.push(A.dupN+" identical source row"+(A.dupN===1?"":"s")+" — possible duplicates ("+fmtKg(A.dupKg)+" KG)");
  A.rcBad.slice(0,1).forEach(function(){look.push(A.rcBad.length+" reason code"+(A.rcBad.length===1?"":"s")+" to check");});
  A.dq.forEach(function(d){look.push(d.name+": "+d.n+" ("+fmtKg(d.kg)+" KG)");});
  return '<div class="au-panel">'+ck+'<p class="dk-small" style="margin:6px 0 2px">Confidence of the classified KG (Daily FC lines in the dates, '+fmtKg(A.lines)+' lines from '+fmtKg(A.src)+' source rows):</p>'+mix+
    (look.length?'<h5 class="rcc-lh">Needs a look</h5><ul class="au-look">'+look.map(function(t){return '<li>'+esc(t)+'</li>';}).join("")+'</ul>':'<p class="au-ok">Nothing needs a look: no ambiguous step, no duplicate row, every hand-set code fits its order.</p>')+
    (A.rcBad.length?'<details class="au-det"><summary>Reason codes to check ('+A.rcBad.length+')</summary><ul>'+A.rcBad.slice(0,50).map(function(b){return '<li>'+(b.o?esc(dLabel(b.o._d||b.o.d)+" · "+(b.o.cust||rcCustName(b.o._bp))+" · "+b.o.p+" "+(b.o.s||b.o._s||"")+": "):'')+esc(b.txt)+'</li>';}).join("")+'</ul></details>':'')+
    (A.ambLines.length?'<details class="au-det"><summary>Ambiguous order lines ('+A.ambLines.length+') — open one to see its trace</summary><ul>'+A.ambLines.slice(0,50).map(function(f,i){return '<li><button type="button" class="linkbtn" data-au-amb="'+i+'">'+esc(dLabel(f.d)+" · "+rcCustName(f.bp)+" · "+f.p+" "+f.s+" · "+fmtKg(f.f)+" KG")+'</button></li>';}).join("")+'</ul></details>':'')+
    (A.dupLines.length?'<details class="au-det"><summary>Order lines with identical source rows ('+A.dupLines.length+') — open one to see its rows</summary><ul>'+A.dupLines.slice(0,50).map(function(f,i){return '<li><button type="button" class="linkbtn" data-au-dup="'+i+'">'+esc(dLabel(f.d)+" · "+rcCustName(f.bp)+" · "+f.p+" "+f.s+" · "+fmtKg(f.f)+" KG")+'</button></li>';}).join("")+'</ul></details>':'')+'</div>';}
function auOpenLine(f){var D=fdCalc(slice()),o=null;(D.rc||[]).some(function(x){return (x.ol||[]).some(function(l){if(l.o._f===f){o=l.o;return true;}return false;});});
  modal("Match trace — "+dLabel(f.d)+" · "+rcCustName(f.bp),auTrace(f,o),[{label:"Close",pri:true}]);var m=document.querySelector("#modalRoot .modal");if(m)m.classList.add("rcc-m");}
function auWire(el,sl){[["data-au-amb","ambLines"],["data-au-dup","dupLines"]].forEach(function(w){el.querySelectorAll("["+w[0]+"]").forEach(function(b){b.addEventListener("click",function(){var f=auSlice(sl)[w[1]][+b.getAttribute(w[0])];if(f)auOpenLine(f);});});});}
