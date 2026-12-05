/* ================= Dune boardroom toolkit — consulting-grade analysis on the Overview =================
   A fourth tier on the Dune Overview, built from the same measures as every page and following the slicers:
     · Executive brief — SCQA (situation, complication, question, answer) and a pyramid: one governing thought
       backed by three supporting points with their evidence and a "so what"
     · Pareto 80/20 — which customers / sizes / channels / SKUs / depots make 80 % of the shortage
     · Priority matrix — a 2×2 of volume × fulfillment: fix first, protect, maintain, monitor
     · Plan-to-actual bridge — a waterfall from Daily FC to Dispatch, one step per channel (or size)
     · Levers — what fulfillment and the shortage would be if the largest gaps were served
   Rule-based, in this browser, no network. Copy the brief as text for an email or a slide.
   79_consult.js adds the issue tree, hypotheses, five whys and actions tabs, and an action title on every tab.    */
var TK_DIMS=[["bp","Customer"],["ps","HO/WR Size"],["ch","Channel"],["sku","SKU"],["dp","Depot"]];
function tkTab(){var t=lsGet("of_tk_tab","brief");return t==="actions"&&!pvA()?"brief":t;}
function tkLbl(d,k){if(d==="bp")return typeof custName==="function"&&custName(k)?custName(k):k;return k;}
function tkRgba(h,a){var m=/^#([0-9a-f]{6})$/i.exec(String(h).trim());if(!m)return h;var n=parseInt(m[1],16);return "rgba("+(n>>16)+","+((n>>8)&255)+","+(n&255)+","+a+")";}
/* the facts every tool shares */
function tkFacts(sl){var rows=sl.rows,t=agg(rows),B=bands(),F={t:t,B:B,sl:sl};
  F.short=-t.short;F.shortShare=t.f?F.short/t.f:0;F.target=B.good;F.toTarget=t.fulfil!=null&&t.fulfil<B.good?(B.good-t.fulfil)*t.f:0;
  F.sizes=groupBy(rows,["p","s"]).filter(function(g){return g.m.short<0;}).sort(function(a,b){return a.m.short-b.m.short;});
  var c=0;F.n80=0;for(var i=0;i<F.sizes.length;i++){c+=-F.sizes[i].m.short;F.n80++;if(c>=0.8*F.short)break;}
  F.chans=groupBy(rows,["ch"]).sort(function(a,b){return a.m.short-b.m.short;});F.topCh=F.chans[0]&&F.chans[0].m.short<0?F.chans[0]:null;
  F.cust=groupBy(rows.filter(function(r){return r.bp&&r.bp!=="(none)"&&(r.k==="a"||r.k==="f");}),["bp"]).map(function(g){return {k:g.bp,gap:g.m.f-g.m.a,m:g.m};}).filter(function(x){return x.gap>0;}).sort(function(a,b){return b.gap-a.gap;});
  F.custGap=sum(F.cust,function(x){return x.gap;});
  var nofc=0;groupBy(rows.filter(function(r){return r.k==="a"||r.k==="f";}),["p","s","ch","bp"]).forEach(function(g){if(g.m.a>0&&!(g.m.f>0))nofc+=g.m.a;});F.nofc=nofc;
  F.best=groupBy(rows,["ch"]).filter(function(g){return g.m.fulfil!=null&&g.m.f>t.f*0.05;}).sort(function(a,b){return b.m.fulfil-a.m.fulfil;})[0]||null;
  // what serving the largest customer gaps would do
  // serving a customer's gap only where its size cell is short (never adds to a cell that is already over-dispatched)
  F.lever=function(n,pct){var top=F.cust.slice(0,n),allow={};top.forEach(function(x){allow[x.k]=1;});var r=tkLever(rows,allow,pct==null?1:pct);return {n:top.length,kg:r.added,r:r};};
  return F;}
function tkLever(rows,allow,pct){var G=S.settings.grain||"p_s",key=function(r){return G==="p_s"?r.p+"|"+r.s:G==="p_s_ch"?r.p+"|"+r.s+"|"+r.ch:G==="p_s_c"?r.p+"|"+r.s+"|"+r.c:G==="p"?r.p:"*";},cell={};
  rows.forEach(function(r){var k=key(r),c=cell[k]||(cell[k]={m:0,cdp:0,f:0,a:0,gap:0});c.m+=r.m;c.cdp+=r.cdp;c.f+=r.f;c.a+=r.a;});
  var seg={};rows.forEach(function(r){if(!r.bp||!(allow?allow[r.bp]:true))return;var k=key(r),s=seg[k]||(seg[k]={f:0,a:0});s.f+=r.f;s.a+=r.a;});
  var V={DISP:0,DFC:0,CDP:0,MFC:0,DEV_AF:0,DEV_FC:0,SHORT:0,OVER:0},added=0;
  Object.keys(cell).forEach(function(k){var c=cell[k],s=seg[k],want=s?Math.max(0,s.f-s.a)*pct:0,room=Math.max(0,c.f-c.a),e=Math.min(want,room);added+=e;var a=c.a+e,d=a-c.f;
    V.DISP+=a;V.DFC+=c.f;V.CDP+=c.cdp;V.MFC+=c.m;V.DEV_AF+=Math.abs(d);V.DEV_FC+=Math.abs(c.f-c.cdp);if(d<0)V.SHORT-=d;else V.OVER+=d;});
  return {a:V.DISP,f:V.DFC,attain:evalF("attain",V),fulfil:evalF("fulfil",V),short:-V.SHORT,over:V.OVER,added:added};}
/* ---------- 1 · executive brief ---------- */
function tkBrief(F){var t=F.t,sl=F.sl,per=dLabel(sl.from,true)+" – "+dLabel(sl.to,true),L=F.lever(3),top=F.sizes[0],tc=F.topCh,c0=F.cust[0];
  var S_="Over "+per+(sl.actualTo&&sl.actualTo<sl.to?" (actuals to "+dLabel(sl.actualTo)+")":"")+" we dispatched "+fmtKg(t.a)+" KG against a Daily FC of "+fmtKg(t.f)+" KG ("+fmtPct(t.attain,1)+" attainment) and a CDP of "+fmtKg(t.cdp)+" KG.";
  var C_=t.fulfil==null?"There is no Daily FC to judge fulfillment against.":"Fulfillment is "+fmtPct(t.fulfil,1)+(t.fulfil>=F.B.good?", on the "+fmtPct(F.B.good,0)+" target":", "+relChg(t.fulfil,F.B.good).replace(/^[+−]/,"")+" below the "+fmtPct(F.B.good,0)+" target")+
    (F.short>0?"; the shortfall is "+fmtKg(F.short)+" KG ("+fmtPct(F.shortShare,1)+" of Daily FC), concentrated in "+F.n80+" of "+groupBy(sl.rows,["p","s"]).length+" sizes"+(tc?" and in "+tc.ch:"")+".":".")+(F.nofc>t.a*0.03?" "+fmtKg(F.nofc)+" KG left with no Daily FC.":"");
  if(!pvA()){var finding=top?top.p+" "+top.s+(tc?" in "+tc.ch:"")+" is "+fmtPct(F.short?-top.m.short/F.short:null,0)+" of the shortfall"+(c0?"; the three largest short customers account for "+fmtKg(L.kg)+" KG — without their gaps fulfillment would be "+fmtPct(L.r.fulfil,1):"")+".":"No size is short of its Daily FC; FC accuracy is "+fmtPct(t.fcacc,1)+".";
    return {per:per,S:S_,C:C_,Q:F.toTarget>0||F.short>0?"Where does the gap to the "+fmtPct(F.B.good,0)+" target come from?":"What holds fulfillment at this level?",A:finding,mgmt:true,pillars:tkPillars(F,t,top,tc,c0,false)};}
  var Q_=F.toTarget>0?"What has to change next week to recover "+fmtKg(F.toTarget)+" KG and reach "+fmtPct(F.B.good,0)+" fulfillment?":F.short>0?"How do we hold fulfillment above target while closing the remaining "+fmtKg(F.short)+" KG?":"How do we keep this level while the forecast moves?";
  var A_=top?"Fix "+top.p+" "+top.s+(tc?" in "+tc.ch:"")+" first — it is "+fmtPct(F.short?-top.m.short/F.short:null,0)+" of the shortfall"+(c0?"; serving the three largest short customers in full recovers "+fmtKg(L.kg)+" KG and lifts fulfillment to "+fmtPct(L.r.fulfil,1):"")+".":"Hold the plan: no size is short; the forecast is the lever (FC accuracy "+fmtPct(t.fcacc,1)+").";
  return {per:per,S:S_,C:C_,Q:Q_,A:A_,pillars:tkPillars(F,t,top,tc,c0,true)};}
/* the three supporting points; "so what" says what to do in the action angle, what it means in the management angle */
function tkPillars(F,t,top,tc,c0,act){var sl=F.sl;
  var p1={h:"Where the gap is",pts:[F.sizes.length?F.n80+" of "+groupBy(sl.rows,["p","s"]).length+" sizes make 80 % of the shortfall; the largest is "+top.p+" "+top.s+" at ("+fmtKg(-top.m.short)+") KG, fulfillment "+fmtPct(top.m.fulfil,1)+".":"No size is short of Daily FC.",
      tc?tc.ch+" carries ("+fmtKg(-tc.m.short)+") KG of shortfall"+(F.best?"; "+F.best.ch+" is the strongest channel at "+fmtPct(F.best.m.fulfil,1):"")+".":(F.best?F.best.ch+" is the strongest channel at "+fmtPct(F.best.m.fulfil,1)+".":"")].filter(Boolean),so:act?(top?"So what: one size and one channel decide most of the result — plan stock and harvest for them first.":"So what: protect the plan rather than chase volume."):(top?"What it means: one size and one channel decide most of the result.":"What it means: the plan held; no size is short.")};
  var p2={h:"Who is affected",pts:[F.cust.length?F.cust.length+" customers were short, "+fmtKg(F.custGap)+" KG in all; "+tkLbl("bp",c0.k)+" alone ("+fmtKg(c0.gap)+") KG at "+fmtPct(c0.m.fulfil,1)+" fulfillment.":"No customer was short.",
      F.cust.length>=3?"The top three gaps are "+fmtPct(F.custGap?sum(F.cust.slice(0,3),function(x){return x.gap;})/F.custGap:null,0)+" of all customer gaps.":""].filter(Boolean),so:act?(F.cust.length?"So what: three phone calls cover most of the customer impact — agree volumes before the next dispatch plan.":"So what: keep the service level; watch the forecast."):(F.cust.length?"What it means: three customers carry most of the customer impact.":"What it means: no customer was short.")};
  var p3={h:"Forecast and supply",pts:["FC accuracy "+fmtPct(t.fcacc,1)+" — Daily FC "+fmtKg(t.f)+" KG vs CDP "+fmtKg(t.cdp)+" KG (bias "+fmtSigned(t.bias)+").",
      (t.over>0?"Oversupply "+fmtKg(t.over)+" KG ("+fmtPct(t.f?t.over/t.f:null,1)+" of Daily FC) — dispatch above the forecast elsewhere.":"No oversupply against Daily FC."),(F.nofc>0?fmtKg(F.nofc)+" KG dispatched with no Daily FC.":"")].filter(Boolean),
      so:act?"So what: "+(t.fcacc!=null&&t.fcacc<F.B.warn?"the daily forecast is the weak link — review it against CDP before fixing dispatch.":"the forecast is usable; the gap is execution."):"What it means: "+(t.fcacc!=null&&t.fcacc<F.B.warn?"the daily forecast is the weak link (below the "+fmtPct(F.B.warn,0)+" band).":"the forecast is usable; the gap is in execution.")};
  return [p1,p2,p3];}
function tkBriefHtml(b){return '<div class="tk-scqa"><div><b class="k">Situation</b><p>'+esc(b.S)+'</p></div><div><b class="k">Complication</b><p>'+esc(b.C)+'</p></div><div><b class="k">'+(b.mgmt?"Key question":"Question")+'</b><p>'+esc(b.Q)+'</p></div><div><b class="k">'+(b.mgmt?"Main finding":"Answer")+'</b><p>'+esc(b.A)+'</p></div></div>'+
  '<div class="cc-lbl">Governing thought</div><div class="tk-gov">'+esc(b.A)+'</div><div class="tk-pyr">'+b.pillars.map(function(p){return '<div><h4>'+esc(p.h)+'</h4><ul>'+p.pts.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul><div class="sowhat">'+esc(p.so)+'</div></div>';}).join("")+'</div>'+
  '<div class="tk-note">Pyramid principle: the answer first, then three supporting points, each with its evidence. Built from the loaded rows for '+esc(b.per)+' under the current slicers.</div>';}
function tkBriefText(b){return "EXECUTIVE BRIEF — "+b.per+"\nSituation: "+b.S+"\nComplication: "+b.C+"\n"+(b.mgmt?"Key question":"Question")+": "+b.Q+"\n"+(b.mgmt?"Main finding":"Answer")+": "+b.A+"\n"+b.pillars.map(function(p){return "\n"+p.h+"\n"+p.pts.map(function(x){return "  • "+x;}).join("\n")+"\n  → "+p.so;}).join("\n");}
/* ---------- 2 · pareto ---------- */
function tkReal(d,g){return !(d==="bp"&&(g.key==="(none)"||g.key==="(blank)"));} // rows with no customer code are not a customer
function tkPareto(F,d){var rows=F.sl.rows,G=anGroup(rows,d).filter(function(g){return g.m.short<0&&tkReal(d,g);}).sort(function(a,b){return a.m.short-b.m.short;}),tot=-sum(G,function(g){return g.m.short;}),c=0,n80=0;
  var items=G.map(function(g){c+=-g.m.short;if(c<=0.8*tot+1e-9||n80===0&&c>0)n80=n80||0;return {k:g.key,v:-g.m.short,cum:tot?c/tot:0,g:g};});for(var i=0;i<items.length;i++){if(items[i].cum>=0.8){n80=i+1;break;}}if(!n80)n80=items.length;
  return {items:items,tot:tot,n80:n80,n:items.length,all:anGroup(rows,d).filter(function(g){return tkReal(d,g)&&(g.m.f>0||g.m.a>0);}).length};}
function tkParetoHtml(P,d){var lab=(TK_DIMS.filter(function(x){return x[0]===d;})[0]||["",""])[1];
  return '<div class="tk-stat"><div><span>'+esc(lab+(P.n80===1?"":"s"))+' behind 80 % of the shortfall</span><b>'+P.n80+' of '+P.all+'</b></div><div><span>Share of '+esc(lab.toLowerCase())+'s</span><b>'+fmtPct(P.all?P.n80/P.all:null,0)+'</b></div><div><span>Shortfall in scope</span><b>'+fmtKg(P.tot)+' KG</b></div></div>'+
    '<div class="tk-two"><div class="chartbox tall"><canvas id="tkPareto"></canvas></div><div class="tblwrap" style="max-height:330px"><table class="mx"><thead><tr><th>'+esc(lab)+'</th><th>Shortfall KG</th><th>Share</th><th>Cumulative</th></tr></thead><tbody>'+
    P.items.slice(0,15).map(function(x,i){return '<tr class="click" style="'+(i<P.n80?'font-weight:600':'')+'"><td style="text-align:left">'+esc(tkLbl(d,x.k))+'</td><td style="color:var(--bad)">('+fmtKg(x.v)+')</td><td>'+fmtPct(P.tot?x.v/P.tot:null,1)+'</td><td>'+fmtPct(x.cum,0)+'</td></tr>';}).join("")+'</tbody></table></div></div>'+
    '<div class="tk-note">Bars: shortfall per '+esc(lab.toLowerCase())+' (largest first); line: cumulative share. The bold rows are the 80 %. Click a bar to filter the dashboard.</div>';}
function tkParetoChart(P,d){var t=theme(),top=P.items.slice(0,20);if(!top.length)return;var o=baseOpts({id:"tkPareto",y2:true,legend:true});
  o.plugins.tooltip.callbacks.label=function(ctx){return ctx.dataset.yAxisID==="y2"?" Cumulative "+Math.round(ctx.raw)+"%":" Shortfall ("+fmtKg(ctx.raw)+") KG";};o.scales.y2.max=100;
  o.onClick=function(evt,els){if(!els.length)return;var it=top[els[0].index];applyFilters(anFilterFor(d,it.k,P.items[els[0].index].g.rows));};
  mk("tkPareto",{type:"bar",data:{labels:top.map(function(x){return drShort(tkLbl(d,x.k),22);}),datasets:[{type:"line",label:"Cumulative share",yAxisID:"y2",data:top.map(function(x){return Math.round(x.cum*1000)/10;}),borderColor:t.disp,backgroundColor:t.disp,pointRadius:3,tension:.25,order:0},
    {label:"Shortfall KG",data:top.map(function(x){return Math.round(x.v);}),backgroundColor:top.map(function(x,i){return i<P.n80?t.bad:tkRgba(t.bad,.45);}),borderRadius:4,maxBarThickness:28,order:1}]},options:o});}
/* ---------- 3 · priority matrix ---------- */
function tkMatrix(F,d){var G=anGroup(F.sl.rows.filter(function(r){return r.k==="a"||r.k==="f";}),d).filter(function(g){return g.m.f>0&&tkReal(d,g);}).map(function(g){return {k:g.key,f:g.m.f,a:g.m.a,fulfil:g.m.fulfil,gap:Math.max(0,g.m.f-g.m.a),g:g};});
  var vols=G.map(function(x){return x.f;}).sort(function(a,b){return a-b;}),med=vols.length?vols[Math.floor(vols.length/2)]:0,T=F.B.good;
  G.forEach(function(x){x.q=x.f>=med?(x.fulfil<T?"fix":"protect"):(x.fulfil<T?"monitor":"maintain");});
  return {pts:G,med:med,T:T,fix:G.filter(function(x){return x.q==="fix";}).sort(function(a,b){return b.gap-a.gap;}),counts:{fix:G.filter(function(x){return x.q==="fix";}).length,protect:G.filter(function(x){return x.q==="protect";}).length,monitor:G.filter(function(x){return x.q==="monitor";}).length,maintain:G.filter(function(x){return x.q==="maintain";}).length}};}
var TK_Q={fix:["Fix first","Large, below target"],protect:["Protect","Large, on target"],monitor:["Monitor","Small, below target"],maintain:["Maintain","Small, on target"]};
function tkQ(q){return TK_Q[q][pvA()?0:1];}
function tkMatrixHtml(M,d){var lab=(TK_DIMS.filter(function(x){return x[0]===d;})[0]||["",""])[1],fixKg=sum(M.fix,function(x){return x.gap;});
  return '<div class="tk-stat"><div><span>'+tkQ("fix")+'</span><b>'+M.counts.fix+' '+esc(lab.toLowerCase()+(M.counts.fix===1?"":"s"))+'</b></div><div><span>Their gap</span><b>'+fmtKg(fixKg)+' KG</b></div><div><span>Volume split at</span><b>'+fmtKg(M.med)+' KG</b></div><div><span>Target</span><b>'+fmtPct(M.T,0)+'</b></div></div>'+
    '<div class="tk-two"><div><div class="chartbox tall"><canvas id="tkMatrix"></canvas></div><div class="tk-quad"><span style="border-color:var(--bad)"><b>'+tkQ("fix")+'</b> — high volume, below target ('+M.counts.fix+')</span><span style="border-color:var(--good)"><b>'+tkQ("protect")+'</b> — high volume, on target ('+M.counts.protect+')</span><span style="border-color:var(--warn)"><b>'+tkQ("monitor")+'</b> — low volume, below target ('+M.counts.monitor+')</span><span><b>'+tkQ("maintain")+'</b> — low volume, on target ('+M.counts.maintain+')</span></div></div>'+
    '<div><div class="cc-lbl" style="margin-bottom:6px">'+tkQ("fix")+' — largest gaps</div>'+(M.fix.length?'<div class="tblwrap" style="max-height:300px"><table class="mx"><thead><tr><th>'+esc(lab)+'</th><th>Daily FC</th><th>Gap KG</th><th>Fulfillment</th></tr></thead><tbody>'+M.fix.slice(0,12).map(function(x){return '<tr><td style="text-align:left">'+esc(tkLbl(d,x.k))+'</td><td>'+fmtKg(x.f)+'</td><td style="color:var(--bad)">'+(x.gap>0.5?'('+fmtKg(x.gap)+')':'—')+'</td><td>'+fmtPct(x.fulfil,1)+'</td></tr>';}).join("")+'</tbody></table></div>':emptyBox(pv("Nothing in the fix-first quadrant.","No high-volume value is below target.")))+'</div></div>'+
    '<div class="tk-note">Each dot is a '+esc(lab.toLowerCase())+': x = Daily FC KG, y = fulfillment; dot size = gap. The vertical line is the median volume, the horizontal line the fulfillment target.</div>';}
function tkMatrixChart(M,d){var t=theme(),col={fix:t.bad,protect:t.good,monitor:t.warn,maintain:t.sub},mxG=Math.max.apply(null,M.pts.map(function(x){return x.gap;}).concat([1]));
  var o=baseOpts({id:"tkMatrix",scatter:true,xTitle:"Daily FC (KG)",yTitle:"Fulfillment (%)",legend:true});o.scales.y.max=Math.max(100,Math.ceil(Math.max.apply(null,M.pts.map(function(x){return (x.fulfil||0)*100;}).concat([100]))/10)*10);
  o.plugins.tooltip.callbacks.label=function(ctx){var v=ctx.raw;return " "+v.l+": Daily FC "+fmtKg(v.x)+" KG · fulfillment "+v.y.toFixed(1)+"%"+(v.gap?" · gap ("+fmtKg(v.gap)+") KG":"");};
  o.plugins.quad={x:M.med,y:M.T*100};
  var quad={id:"tkQuad",beforeDatasetsDraw:function(ch){var q=ch.options.plugins.quad,xs=ch.scales.x,ys=ch.scales.y,g=ch.ctx;if(!q||!xs||!ys)return;g.save();g.strokeStyle=tkRgba(t.sub,.6);g.setLineDash([4,4]);g.lineWidth=1;
    var X=xs.getPixelForValue(q.x),Y=ys.getPixelForValue(q.y);g.beginPath();g.moveTo(X,ys.top);g.lineTo(X,ys.bottom);g.moveTo(xs.left,Y);g.lineTo(xs.right,Y);g.stroke();g.setLineDash([]);g.font="700 11px "+(getComputedStyle(document.body).fontFamily||"sans-serif");g.fillStyle=tkRgba(t.sub,.9);
    g.textAlign="right";g.fillText(tkQ("fix").toUpperCase(),xs.right-6,Y+14);g.fillText(tkQ("protect").toUpperCase(),xs.right-6,ys.top+14);g.textAlign="left";g.fillText(tkQ("monitor").toUpperCase(),xs.left+6,Y+14);g.fillText(tkQ("maintain").toUpperCase(),xs.left+6,ys.top+14);g.restore();}};
  var ds=["fix","protect","monitor","maintain"].map(function(q){var P=M.pts.filter(function(x){return x.q===q;});return {label:{fix:tkQ("fix"),protect:tkQ("protect"),monitor:tkQ("monitor"),maintain:tkQ("maintain")}[q],data:P.map(function(x){return {x:Math.round(x.f),y:Math.round((x.fulfil||0)*1000)/10,l:tkLbl(d,x.k),gap:x.gap,r:4+Math.sqrt(x.gap/mxG)*10};}),
    backgroundColor:tkRgba(col[q],.75),borderColor:col[q],borderWidth:1,pointRadius:function(ctx){return ctx.raw?ctx.raw.r:4;},pointHoverRadius:function(ctx){return (ctx.raw?ctx.raw.r:4)+2;}};});
  var ch=mk("tkMatrix",{type:"scatter",data:{datasets:ds},options:o,plugins:[quad]});
  if(ch)ch.options.onClick=function(evt,els){if(!els.length)return;var p=M.pts.filter(function(x){return x.q===["fix","protect","monitor","maintain"][els[0].datasetIndex];})[els[0].index];if(p)applyFilters(anFilterFor(d,p.k,p.g.rows));};}
/* ---------- 4 · plan-to-actual bridge ---------- */
function tkBridge(F,d){var rows=F.sl.rows,t=F.t,G=anGroup(rows,d).filter(function(g){return g.m.f>0||g.m.a>0;}).map(function(g){return {k:g.key,delta:g.m.a-g.m.f,g:g};}).sort(function(a,b){return a.delta-b.delta;});
  var top=G.slice(0,8),rest=G.slice(8),other=sum(rest,function(x){return x.delta;});if(rest.length)top.push({k:"Other ("+rest.length+")",delta:other,g:null});
  var steps=[{l:"Daily FC",lo:0,hi:t.f,kind:"tot"}],run=t.f;top.forEach(function(x){var a=run,b=run+x.delta;steps.push({l:x.k,lo:Math.min(a,b),hi:Math.max(a,b),kind:x.delta<0?"neg":"pos",delta:x.delta,g:x.g});run=b;});steps.push({l:"Dispatch",lo:0,hi:t.a,kind:"tot"});return steps;}
function tkBridgeHtml(F,steps,d){var lab=(TK_DIMS.filter(function(x){return x[0]===d;})[0]||["",""])[1],neg=steps.filter(function(s){return s.kind==="neg";}),pos=steps.filter(function(s){return s.kind==="pos";});
  return '<div class="tk-stat"><div><span>Daily FC</span><b>'+fmtKg(F.t.f)+' KG</b></div><div><span>Below plan</span><b style="color:var(--bad)">('+fmtKg(-sum(neg,function(s){return s.delta;}))+') KG</b></div><div><span>Above plan</span><b style="color:var(--good)">+'+fmtKg(sum(pos,function(s){return s.delta;}))+' KG</b></div><div><span>Dispatch</span><b>'+fmtKg(F.t.a)+' KG</b></div></div>'+
    '<div class="chartbox tall"><canvas id="tkBridge"></canvas></div><div class="tk-note">From Daily FC to Dispatch, one step per '+esc(lab.toLowerCase())+' (dispatch − Daily FC; the nine largest, the rest as Other). Red steps are below plan, green above. Click a step to filter.</div>';}
function tkBridgeChart(steps,d){var t=theme(),o=baseOpts({id:"tkBridge",legend:false});o.plugins.tooltip.callbacks.label=function(ctx){var s=steps[ctx.dataIndex];return " "+(s.kind==="tot"?fmtKg(s.hi)+" KG":(s.delta>=0?"+":"−")+fmtKg(Math.abs(s.delta))+" KG");};
  o.plugins.datalabels.formatter=function(v,ctx){var s=steps[ctx.dataIndex];return s.kind==="tot"?fmtShort(s.hi):(s.delta>=0?"+":"−")+fmtShort(Math.abs(s.delta));};o.plugins.datalabels.display=function(ctx){return labelsOn("tkBridge")?"auto":false;};
  o.onClick=function(evt,els){if(!els.length)return;var s=steps[els[0].index];if(s.g)applyFilters(anFilterFor(d,s.l,s.g.rows));};
  mk("tkBridge",{type:"bar",data:{labels:steps.map(function(s){return drShort(tkLbl(d,s.l),18);}),datasets:[{label:"KG",data:steps.map(function(s){return [Math.round(s.lo),Math.round(s.hi)];}),backgroundColor:steps.map(function(s){return s.kind==="tot"?t.disp:s.kind==="neg"?t.bad:t.good;}),borderRadius:3,maxBarThickness:46,borderSkipped:false}]},options:o});}
/* ---------- 5 · levers ---------- */
function tkLeversHtml(F){var rows=[[1,1],[3,1],[5,1],[3,.5],[10,1]].map(function(x){var L=F.lever(x[0],x[1]);return {l:pv("Serve the ","If the ")+(x[0]===1?"largest customer gap":x[0]+" largest customer gaps")+pv(""," were served")+(x[1]<1?" at "+Math.round(x[1]*100)+" %":" in full"),L:L};});
  var allT=tkLever(F.sl.rows,null,1);
  return '<div class="tblwrap"><table class="mx"><thead><tr><th>'+pv("Lever","Scenario")+'</th><th>Customers</th><th>KG recovered</th><th>Fulfillment</th><th>Attainment</th><th>Shortfall left</th></tr></thead><tbody>'+
    '<tr><td style="text-align:left"><b>Today</b></td><td>—</td><td>—</td><td>'+fmtPct(F.t.fulfil,1)+'</td><td>'+fmtPct(F.t.attain,1)+'</td><td style="color:var(--bad)">('+fmtKg(F.short)+')</td></tr>'+
    rows.map(function(x){return '<tr><td style="text-align:left">'+esc(x.l)+'</td><td>'+x.L.n+'</td><td>'+fmtKg(x.L.kg)+'</td><td>'+cfCell(x.L.r.fulfil)+'</td><td>'+fmtPct(x.L.r.attain,1)+'</td><td style="color:var(--bad)">('+fmtKg(-x.L.r.short)+')</td></tr>';}).join("")+
    '<tr><td style="text-align:left">'+pv("Every customer gap served where its size is short","If every customer gap were served where its size is short")+'</td><td>all</td><td>'+fmtKg(allT.added)+'</td><td>'+cfCell(allT.fulfil)+'</td><td>'+fmtPct(allT.attain,1)+'</td><td>0</td></tr></tbody></table></div>'+
    '<div class="tk-note">Each '+pv("lever","scenario")+' adds the named customers’ missing KG only where their size cell is short (at the Formulas page deviation level), then recalculates every measure with the formulas in use — oversupply elsewhere is left as it is, so fulfillment can only go up. Target fulfillment is '+fmtPct(F.B.good,0)+'.</div>';}
/* ---------- the tier ---------- */
function tkRender(host,sl){var tab=tkTab(),d=lsGet("of_tk_dim",{brief:"bp",pareto:"bp",matrix:"bp",bridge:"ch",levers:"bp"})[tab]||(tab==="bridge"?"ch":"bp"),F=tkFacts(sl),body=host.querySelector(".tk-body"),dims=tab==="bridge"?TK_DIMS.filter(function(x){return x[0]!=="sku"&&x[0]!=="bp";}):TK_DIMS;
  host.querySelector(".tk-dim").innerHTML=tab==="brief"||tab==="levers"?'':'<span class="cc-sub">by</span> '+anSeg("tkdim",dims,d);
  host.querySelectorAll("[data-anseg=tkdim]").forEach(function(b){b.addEventListener("click",function(){var o=lsGet("of_tk_dim",{});o[tab]=b.getAttribute("data-v");lsSet("of_tk_dim",o);tkRender(host,sl);});});
  killTk();
  if(tab==="brief"){var b=tkBrief(F);body.innerHTML=tkBriefHtml(b)+'<div style="margin-top:10px"><button type="button" class="btn" id="tkCopy">Copy the brief as text</button></div>';
    body.querySelector("#tkCopy").addEventListener("click",function(){var txt=tkBriefText(b);(navigator.clipboard&&navigator.clipboard.writeText?navigator.clipboard.writeText(txt):Promise.reject()).then(function(){toast("Brief copied.");},function(){var ta=document.createElement("textarea");ta.value=txt;document.body.appendChild(ta);ta.select();try{document.execCommand("copy");toast("Brief copied.");}catch(e){toast("Couldn't copy.",true);}ta.remove();});});}
  else if(tab==="pareto"){var P=tkPareto(F,d);body.innerHTML=P.n?tkParetoHtml(P,d):emptyBox("No shortfall against Daily FC in this selection.");if(P.n)tkParetoChart(P,d);
    body.querySelectorAll("tr.click").forEach(function(tr,i){tr.addEventListener("click",function(){applyFilters(anFilterFor(d,P.items[i].k,P.items[i].g.rows));});});}
  else if(tab==="matrix"){var M=tkMatrix(F,d);body.innerHTML=M.pts.length?tkMatrixHtml(M,d):emptyBox("Nothing to place: no Daily FC in this selection.");if(M.pts.length)tkMatrixChart(M,d);}
  else if(tab==="bridge"){var st=tkBridge(F,d);body.innerHTML=tkBridgeHtml(F,st,d);tkBridgeChart(st,d);}
  else body.innerHTML=tkLeversHtml(F);}
var TK_IDS=["tkPareto","tkMatrix","tkBridge"];function killTk(){for(var i=CHARTS.length-1;i>=0;i--){var c=CHARTS[i];if(c.canvas&&TK_IDS.indexOf(c.canvas.id)>=0){try{c.destroy();}catch(e){}CHARTS.splice(i,1);}}}
var _pgOverviewTK=pgOverview;pgOverview=function(el){_pgOverviewTK(el);if(!isAbyss())return;var cc=el.querySelector(".cc"),sl=slice();if(!cc||!sl.rows.length)return;
  var tabs=[["brief","Executive brief"],["tree","Issue tree"],["hyp","Hypotheses"],["whys","Five whys"],["pareto","Pareto 80/20"],["matrix",pv("Priority matrix","Volume × fulfillment")],["bridge","Plan-to-actual bridge"],["levers",pv("Levers","Scenarios")]].concat(pvA()?[["actions","Actions"]]:[]),host=document.createElement("div");host.className="cc-card cc-tk";
  host.innerHTML='<div class="cc-head"><h3>Boardroom toolkit</h3><span class="cc-sub">consulting-grade analysis on the current selection</span></div><div class="frow tk-tabs" data-html2canvas-ignore="true" style="gap:14px;align-items:center;flex-wrap:wrap">'+anSeg("tktab",tabs,tkTab())+'<span class="tk-dim" style="display:inline-flex;gap:8px;align-items:center"></span></div><div class="tk-body"></div>';
  cc.appendChild(host);host.querySelectorAll("[data-anseg=tktab]").forEach(function(b){b.addEventListener("click",function(){lsSet("of_tk_tab",b.getAttribute("data-v"));renderPage(true);});});
  tkRender(host,sl);};
