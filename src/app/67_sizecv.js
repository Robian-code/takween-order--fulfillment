/* ================= Harvest plan vs actual — size CV (every theme) =================
   How far the actual harvest mix is from the harvest plan, size by size, as one number:
     Var_s = |Actual harvest_s − Harvest plan_s|   (MT, for every size with a plan or an actual)
     CV    = STDEV.P(Var) ÷ AVERAGE(Var)            — the calculation in the planning sheet (CV.xlsx, Wk42 = 1.0598)
   A CV near 0 means every size missed by about the same amount; above 1, a few sizes carry most of the miss.
   Shown on the Harvest Plan page for the selected dates and per harvest week (Saturday → Friday), and in Excel.
   Dune adds the statistics from the CV references (cvcqv, cvequality, Belz et al. 2022): where the CV comes from,
   the small-sample CV*, a 95 % bootstrap interval, a Feltz–Miller test of whether the weekly CVs differ, and the
   CV without the size that missed most. Plain arithmetic in this browser — no network.                            */
function scvCalc(plan,act,sizes){var P=plan||{},A=act||{},keys=uniq((sizes||[]).concat(Object.keys(P),Object.keys(A)));
  var rows=keys.map(function(s){var p=(+P[s]||0)/1000,a=(+A[s]||0)/1000;return {s:s,plan:p,act:a,v:Math.abs(p-a)};}).filter(function(r){return r.plan>0||r.act>0;});
  var n=rows.length,mean=n?sum(rows,function(r){return r.v;})/n:null,sd=n?Math.sqrt(sum(rows,function(r){return (r.v-mean)*(r.v-mean);})/n):null;
  return {rows:rows,n:n,plan:sum(rows,function(r){return r.plan;}),act:sum(rows,function(r){return r.act;}),mean:mean,sd:sd,cv:mean?sd/mean:null};}
function scvRead(cv){return cv==null?"":cv<0.5?"even — every size missed by a similar amount":cv<1?"uneven — some sizes missed more than others":"concentrated — a few sizes carry most of the miss";}
function scvFmt(cv){return cv==null?"—":cv.toFixed(2)+" ("+fmtPct(cv,1)+")";}
function scvMT(v){return v==null||!isFinite(v)?"":(Math.round(v*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});}
/* harvest weeks (Saturday → Friday) that touch the selected dates, each with the HP-table plan and the actual harvest */
function scvWeeks(x,sl){var p=x.p,out=[];if(!sl.from||!sl.to)return out;
  for(var ws=hvSaturday(sl.from);ws<=sl.to;ws=hvAddDays(ws,7)){var we=hvAddDays(ws,6),pk=hvPlanKg(p,ws,we),ac=hvActStats(p,ws,we,x.SZ,x.sizes,x.weight,x.cfg);
    var r={ws:ws,we:we,wk:isoWeek(hvAddDays(ws,2)),plan:pk,act:ac};if(pk&&ac)r.c=scvCalc(pk.bySize,ac.bySize,x.sizes);out.push(r);}
  return out;}
function scvWk(w){var m=/W?(\d+)$/.exec(String(w.wk||""));return "Wk"+(m?m[1]:"?");}
function scvTable(C){return '<div class="tblwrap"><table class="mx scv"><thead><tr><th style="text-align:left">HO/WR Size</th><th>Harvest Plan (MT)</th><th>Actual Harvest (MT)</th><th>Var |Plan − Actual|</th></tr></thead><tbody>'+
  C.rows.map(function(r){return '<tr><td style="text-align:left">'+esc(r.s)+'</td><td>'+scvMT(r.plan)+'</td><td>'+scvMT(r.act)+'</td><td>'+scvMT(r.v)+'</td></tr>';}).join("")+
  '<tr class="tot"><td style="text-align:left">Total (MT)</td><td>'+scvMT(C.plan)+'</td><td>'+scvMT(C.act)+'</td><td>'+scvMT(C.mean)+' <span class="vnote" style="margin:0">avg</span></td></tr></tbody></table></div>'+
  '<div class="scv-sum"><div><span>STD (STDEV.P of Var)</span><b>'+scvMT(C.sd)+'</b></div><div><span>Mean (AVERAGE of Var)</span><b>'+scvMT(C.mean)+'</b></div><div class="cv"><span>CV = STD ÷ Mean</span><b>'+scvFmt(C.cv)+'</b></div></div>';}
function scvWeekTable(W){if(!W.length)return emptyBox("No harvest week in the selected dates.");
  return '<div class="tblwrap"><table class="mx"><thead><tr><th style="text-align:left">Week</th><th style="text-align:left">Saturday – Friday</th><th>Plan MT</th><th>Actual MT</th><th>Sizes</th><th>STD</th><th>Mean</th><th>CV</th></tr></thead><tbody>'+
    W.map(function(w){var c=w.c;return '<tr><td style="text-align:left">'+esc(scvWk(w))+'</td><td style="text-align:left">'+esc(dLabel(w.ws)+" – "+dLabel(w.we))+'</td>'+(c?'<td>'+scvMT(c.plan)+'</td><td>'+scvMT(c.act)+'</td><td>'+c.n+'</td><td>'+scvMT(c.sd)+'</td><td>'+scvMT(c.mean)+'</td><td><b>'+scvFmt(c.cv)+'</b></td>':
      '<td colspan="6" style="text-align:left"><span class="vnote" style="margin:0">'+(!w.plan&&!w.act?"no HP table and no actual harvest":!w.plan?"no HP table for this week":"no actual harvest this week")+'</span></td>')+'</tr>';}).join("")+'</tbody></table></div>';}
/* ---------- Dune statistics (formulas from the CV references, written here in plain JavaScript) ---------- */
function scvLnGamma(z){var g=7,c=[0.99999999999980993,676.5203681218851,-1259.1392167224028,771.32342877765313,-176.61502916214059,12.507343278686905,-0.13857109526572012,9.9843695780195716e-6,1.5056327351493116e-7];
  if(z<0.5)return Math.log(Math.PI/Math.sin(Math.PI*z))-scvLnGamma(1-z);z-=1;var a=c[0],t=z+g+0.5;for(var i=1;i<g+2;i++)a+=c[i]/(z+i);return 0.5*Math.log(2*Math.PI)+(z+0.5)*Math.log(t)-t+Math.log(a);}
/* chi-square upper tail P(X > x), k degrees of freedom (regularised incomplete gamma) */
function scvChiSqP(x,k){if(!(x>0))return 1;var a=k/2,y=x/2,gl=scvLnGamma(a);
  if(y<a+1){var s=1/a,t=s;for(var n=1;n<500;n++){t*=y/(a+n);s+=t;if(Math.abs(t)<Math.abs(s)*1e-14)break;}return Math.max(0,1-s*Math.exp(-y+a*Math.log(y)-gl));}
  var b=y+1-a,cc=1/1e-300,d=1/b,h=d;for(var i=1;i<500;i++){var an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-300)d=1e-300;cc=b+an/cc;if(Math.abs(cc)<1e-300)cc=1e-300;d=1/d;var del=d*cc;h*=del;if(Math.abs(del-1)<1e-14)break;}
  return Math.min(1,Math.exp(-y+a*Math.log(y)-gl)*h);}
/* small-sample CV* (Belz, Popović & Mille 2022): sample SD corrected by c4, times (1 + 1/(4n)) */
function scvSmallCV(v){var n=v.length;if(n<2)return null;var m=sum(v,function(x){return x;})/n;if(!(m>0))return null;var s=Math.sqrt(sum(v,function(x){return (x-m)*(x-m);})/(n-1));
  var c4=Math.sqrt(2/(n-1))*Math.exp(scvLnGamma(n/2)-scvLnGamma((n-1)/2));return (1+1/(4*n))*(s/c4)/m;}
/* 95 % percentile bootstrap interval of the CV (same STDEV.P ÷ AVERAGE definition), seeded so it is the same every time */
function scvBoot(v,B){var n=v.length;if(n<3)return null;var seed=0x9e3779b9^n,rnd=function(){seed|=0;seed=seed+0x6D2B79F5|0;var t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;},cvs=[];
  for(var b=0;b<(B||2000);b++){var sm=0,sq=0;for(var i=0;i<n;i++){var x=v[Math.floor(rnd()*n)];sm+=x;sq+=x*x;}var m=sm/n,va=Math.max(0,sq/n-m*m);if(m>0)cvs.push(Math.sqrt(va)/m);}
  cvs.sort(function(a,b){return a-b;});if(cvs.length<50)return null;return {lo:cvs[Math.floor(cvs.length*0.025)],hi:cvs[Math.min(cvs.length-1,Math.floor(cvs.length*0.975))]};}
/* Feltz & Miller (1996) asymptotic test that several CVs are equal (as in cvequality::asymptotic_test) */
function scvFeltzMiller(groups){var G=groups.filter(function(v){return v.length>=2;}).map(function(v){var n=v.length,m=sum(v,function(x){return x;})/n,s=Math.sqrt(sum(v,function(x){return (x-m)*(x-m);})/(n-1));return {m:n-1,k:m>0?s/m:null};}).filter(function(g){return g.k!=null;});
  if(G.length<2)return null;var M=sum(G,function(g){return g.m;}),D=sum(G,function(g){return g.m*g.k;})/M;if(!(D>0))return null;
  var DAD=sum(G,function(g){return g.m*(g.k-D)*(g.k-D);})/(D*D*(0.5+D*D));return {stat:DAD,df:G.length-1,p:scvChiSqP(DAD,G.length-1),k:G.length};}
function scvDune(C,W){var v=C.rows.map(function(r){return r.v;}),tot=sum(v,function(x){return x;}),ss=sum(v,function(x){return (x-C.mean)*(x-C.mean);});
  var rows=C.rows.slice().sort(function(a,b){return b.v-a.v;}),top=rows[0],rest=top?C.rows.filter(function(r){return r!==top;}):[],cvx=rest.length>=2?scvCalc(scvKg(rest,"plan"),scvKg(rest,"act"),[]).cv:null;
  var star=scvSmallCV(v),bt=scvBoot(v),fm=scvFeltzMiller(W.filter(function(w){return w.c;}).map(function(w){return w.c.rows.map(function(r){return r.v;});}));
  var bars=rows.map(function(r){var share=tot?r.v/tot:0,vs=ss?(r.v-C.mean)*(r.v-C.mean)/ss:0;return '<div class="scv-bar"><span class="l">'+esc(r.s)+'</span><i><b style="width:'+Math.round(share*100)+'%"></b></i><span class="n">'+fmtPct(share,0)+' of the miss · '+fmtPct(vs,0)+' of the spread</span></div>';}).join("");
  return '<div class="scv-am"><div class="scv-read"><span class="cc-lbl">Reading</span><p>CV '+scvFmt(C.cv)+' — '+esc(scvRead(C.cv))+'.'+(top?' '+esc(top.s)+' missed most: '+scvMT(top.v)+' MT of the '+scvMT(tot)+' MT total miss ('+fmtPct(tot?top.v/tot:null,0)+').':'')+'</p></div>'+
    '<div class="scv-stats"><div><span>Small-sample CV*</span><b>'+(star==null?"—":star.toFixed(2))+'</b><em>c4-corrected SD × (1 + 1/4n), n = '+C.n+'</em></div>'+
    '<div><span>95 % bootstrap interval</span><b>'+(bt?bt.lo.toFixed(2)+" – "+bt.hi.toFixed(2):"—")+'</b><em>2,000 resamples of the sizes</em></div>'+
    '<div><span>CV without '+esc(top?top.s:"the largest miss")+'</span><b>'+(cvx==null?"—":cvx.toFixed(2))+'</b><em>'+(cvx==null?"needs 3+ sizes":cvx<C.cv?"the CV falls — that size drives it":"the CV holds — the miss is spread")+'</em></div>'+
    '<div><span>Do the weekly CVs differ?</span><b>'+(fm?(fm.p<0.05?"Yes":"No")+" · p = "+(fm.p<0.001?"<0.001":fm.p.toFixed(3)):"—")+'</b><em>'+(fm?"Feltz–Miller test, "+fm.k+" weeks, χ² = "+fm.stat.toFixed(2):"needs 2+ weeks with a CV")+'</em></div></div>'+
    '<div class="cc-lbl" style="margin:10px 0 6px">Where the CV comes from — each size’s share of the total miss and of the spread</div>'+bars+'</div>';}
function scvKg(rows,k){var o={};rows.forEach(function(r){o[r.s]=r[k]*1000;});return o;}
/* ---------- on the Harvest Plan page (KPIs tab), after each product's KPIs ---------- */
var _hvSectionCV=hvSection;hvSection=function(x,i,sl){var h=_hvSectionCV(x,i,sl);if(!x.act||!x.hv||!x.hv.kg)return h+visual(12,"Harvest plan vs actual by size — CV",metaFor(sl),emptyBox(!x.act?"Load the actual harvest (grading report) to compare it with the harvest plan size by size.":"Enter a harvest volume or an HP table to compare."),"");
  var C=scvCalc(x.hv.bySize,x.act.bySize,x.sizes),W=scvWeeks(x,sl),ab=isAbyss();
  return h+visual(ab?12:6,"Harvest plan vs actual by size — CV",metaFor(sl),scvTable(C),note("Var = |Actual harvest − Harvest plan| for each size with a plan or an actual (MT). CV = STDEV.P(Var) ÷ AVERAGE(Var), as in the planning sheet. "+(C.cv==null?"":"Reading: "+scvRead(C.cv)+".")))+
    visual(ab?12:6,"Size CV by harvest week (Saturday – Friday)",metaFor(sl),(W.some(function(w){return w.c;})?canvas("scvW"+i):"")+scvWeekTable(W),note("Each week compares the weekly HP table with the actual harvest graded that week, size by size."),W.some(function(w){return w.c;})?["scvW"+i]:null)+
    (ab?visual(12,"Size CV — statistics",metaFor(sl),scvDune(C,W),note("Small-sample CV* after Belz, Popović & Mille (2022); bootstrap interval as in cvcqv; equality of CVs by the Feltz & Miller (1996) test used in cvequality. A CV describes how uneven the miss is — it does not say why.")):"");};
var _hvChartsCV=hvCharts;hvCharts=function(x,i,sl){_hvChartsCV(x,i,sl);if(!document.getElementById("scvW"+i))return;var W=scvWeeks(x,sl).filter(function(w){return w.c;}),t=theme(),col=isAbyss()?"#7A5BB0":t.disp;
  var o=baseOpts({id:"scvW"+i,legend:false});o.scales.y.title={display:true,text:"CV",color:t.sub};o.scales.y.ticks.callback=function(v){return (+v).toFixed(2);};o.scales.y.suggestedMax=Math.max.apply(null,W.map(function(w){return w.c.cv;}).concat([0]))*1.2;o.layout=Object.assign({},o.layout,{padding:{top:14,right:16}});o.plugins.tooltip.callbacks.label=function(ctx){var w=W[ctx.dataIndex];return " CV "+scvFmt(w.c.cv)+" · "+w.c.n+" sizes · plan "+scvMT(w.c.plan)+" / actual "+scvMT(w.c.act)+" MT";};
  o.plugins.datalabels.formatter=function(v){return v==null?"":v.toFixed(2);};
  mk("scvW"+i,{type:"line",data:{labels:W.map(scvWk),datasets:[{label:"Size CV",data:W.map(function(w){return Math.round(w.c.cv*1000)/1000;}),borderColor:col,backgroundColor:col,pointRadius:4,borderWidth:2,tension:.25}]},options:o});};
/* ---------- Excel: the same table per product, and the weekly CVs ---------- */
var _extraSheetsCV=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheetsCV(wb,sl,byDims,add);var act=hvActive(sl),out=[];
  act.forEach(function(p){var x=hvCompute(p,sl.rows.filter(function(r){return r.p===p;}));if(!x.act||!x.hv||!x.hv.kg)return;var C=scvCalc(x.hv.bySize,x.act.bySize,x.sizes),r=function(v){return v==null||!isFinite(v)?"":Math.round(v*10000)/10000;};
    out.push([p+" — harvest plan vs actual by size, "+sl.from+" to "+sl.to]);out.push(["HO/WR Size","Harvest Plan (MT)","Actual Harvest (MT)","Var |Plan − Actual|"]);
    C.rows.forEach(function(z){out.push([z.s,r(z.plan),r(z.act),r(z.v)]);});out.push(["Total (MT)",r(C.plan),r(C.act),r(C.mean)]);out.push(["STD (STDEV.P)","","",r(C.sd)]);out.push(["Mean (AVERAGE)","","",r(C.mean)]);out.push(["CV = STD ÷ Mean","","",r(C.cv)]);out.push([]);
    out.push(["Week","Saturday","Friday","Plan MT","Actual MT","Sizes","STD","Mean","CV"]);scvWeeks(x,sl).forEach(function(w){var c=w.c;out.push([scvWk(w),w.ws,w.we].concat(c?[r(c.plan),r(c.act),c.n,r(c.sd),r(c.mean),r(c.cv)]:["","","","","",""]));});out.push([]);});
  if(out.length)add("Harvest size CV",out,[]);};
