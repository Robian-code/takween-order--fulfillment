/* ================= 360° — the delta, this period against the one before =================
   A headline strip, a fulfillment bridge (walk) and a dumbbell, built on the same outcome split as the outcome hub
   (DK_FULL: every KG of Daily FC + floor balance / off-forecast has exactly one outcome, so the shares add up to 100% in both periods).
   Bridge: on time in full of the previous period of the same length → one step per outcome's change in share → on time
   in full now. A failure that shrank lifts fulfilment (green ▲), one that grew holds it back (red ▼); the steps add up
   exactly to the change, because the shares of both periods add up to 100%. The two ends are drawn as level marks, not
   as bars from zero, so the axis can zoom in on the walk without a truncated bar. Dumbbell: each failure outcome's share
   before (○) and now (●) on one axis. A click on a step or a dot lists the outcome's order lines (as the hub does). */
var DL_TWO={other:["Other","outcomes"],ok:"Fulfilled",qdown:["Quality","downgraded"],qup:["Quality","upgraded"],szup:["Larger","size sent"],szdn:["Smaller","size sent"],cat:["Category","change"],late:["Dispatched","late"],short:["Short","(part)"],none:["Nothing","dispatched"],floor:["Floor balance","/ off-forecast"]};
var DL_ONE={other:"Other outcomes",ok:"Fulfilled",qdown:"Quality downgraded",qup:"Quality upgraded",szup:"Larger size sent",szdn:"Smaller size sent",cat:"Category change",late:"Dispatched late",short:"Short (part not sent)",none:"Nothing dispatched",floor:"Floor balance / off-forecast"};
function dlShares(all,all0){return DK_FULL.map(function(x){var k=x[0],v=all.base?all.b[k]/all.base:0,v0=all0.base?all0.b[k]/all0.base:0;
  return {k:k,name:x[1],v:v,v0:v0,kg:all.b[k]||0,kg0:all0.base?all0.b[k]||0:0,d:(v-v0)*100,c:k==="ok"?(v-v0)*100:-(v-v0)*100};});}
function dlPP(x){if(x==null||!isFinite(x))return "—";if(Math.abs(x)<0.05)return "0.0%";return (x>0?"+":"−")+Math.abs(x).toFixed(1)+"%";} // a step of the bridge: its part of the change, in % of the base (×100) — the steps add up; a change of a share is relChg
function dlPPs(x){return x!=null&&Math.abs(x)<0.05&&Math.abs(x)>=0.005?(x>0?"+":"−")+Math.abs(x).toFixed(2)+"%":dlPP(x);} // a small step keeps its size
function dlSteps(X){var big=X.slice(1).filter(function(s){return Math.abs(s.c)>=0.05;}).sort(function(a,b){return b.c-a.c;}),small=X.slice(1).filter(function(s){return Math.abs(s.c)<0.05;}),c=small.reduce(function(a,s){return a+s.c;},0);
  // the outcomes that moved less than 0.05 pp go into one step, so the walk still adds up exactly to the change
  if(Math.abs(c)>1e-9)big.push({k:"other",name:"Other outcomes ("+small.map(function(s){return DL_ONE[s.k];}).join(", ")+")",v:small.reduce(function(a,s){return a+s.v;},0),v0:small.reduce(function(a,s){return a+s.v0;},0),kg:small.reduce(function(a,s){return a+s.kg;},0),kg0:small.reduce(function(a,s){return a+s.kg0;},0),d:-c,c:c});
  return big;}
function dlBody(all,all0,pr,sl){var pl=dLabel(pr.from)+" – "+dLabel(pr.to),nl=dLabel(sl.from)+" – "+dLabel(sl.to);
  var tbl='<details class="dl-tbl"'+(lsGet("of_dl_tbl",false)===true||!all0.base?" open":"")+'><summary>The figures — now, before and the delta for every outcome</summary>'+hlDeltaTbl(all,all0,pr)+'</details>';
  if(!all0.base)return emptyBox("No Daily FC in the previous period ("+esc(pl)+") to compare with — the bridge needs both periods.")+tbl;
  var X=dlShares(all,all0),ok=X[0],fail=X.slice(1),gain=fail.slice().sort(function(a,b){return b.c-a.c;})[0],drag=fail.slice().sort(function(a,b){return a.c-b.c;})[0],dv=all.base/all0.base-1;
  var cls=function(d){return Math.abs(d)<0.05?"n":d>0?"g":"r";},arw=function(d){return Math.abs(d)<0.05?"":d>0?"▲ ":"▼ ";};
  var tile=function(c,k,val,sub){return '<div class="dl-t '+c+'"><div class="dl-k">'+esc(k)+'</div><div class="dl-v">'+val+'</div><div class="dl-s">'+sub+'</div></div>';};
  var head='<div class="dl-head">'+
    tile(cls(ok.d),"On time, in full",fmtPct(ok.v0,1)+' <span class="dl-arr">→</span> <b>'+fmtPct(ok.v,1)+'</b>','<span class="cf '+cls(ok.d)+'">'+arw(ok.d)+relChg(ok.v,ok.v0)+'</span> · '+fmtKg(ok.kg0)+' → '+fmtKg(ok.kg)+' KG')+
    tile("n","Daily FC + floor balance / off-forecast",fmtKg(all0.base)+' <span class="dl-arr">→</span> <b>'+fmtKg(all.base)+'</b> <small>KG</small>',(dv>=0?"+":"−")+fmtPct(Math.abs(dv),1)+' volume · both periods '+pr.n+' day'+(pr.n===1?"":"s"))+
    (gain&&gain.c>=0.05?tile("g","Biggest help",esc(DL_ONE[gain.k]),fmtPct(gain.v0,1)+' → '+fmtPct(gain.v,1)+' of the base · <b>'+dlPP(gain.c)+'</b> on time in full'):tile("n","Biggest help","—","no outcome improved"))+
    (drag&&drag.c<=-0.05?tile("r","Biggest drag",esc(DL_ONE[drag.k]),fmtPct(drag.v0,1)+' → '+fmtPct(drag.v,1)+' of the base · <b>'+dlPP(drag.c)+'</b> on time in full'):tile("n","Biggest drag","—","no outcome got worse"))+'</div>';
  return head+'<div class="dl-row"><div class="dl-cell"><div class="dl-cap">OTIF bridge — on time in full, '+esc(pl)+' → '+esc(nl)+'</div>'+canvas("hlBridge","tall dl-box")+'</div>'+
    '<div class="dl-cell"><div class="dl-cap">Every outcome — share of Daily FC + floor balance / off-forecast, before ○ and now ●</div>'+canvas("hlDumb","tall dl-box")+'</div></div>'+tbl;}
function dlPick(el,k){var cz=HL_CAUSE[k];if(cz){rcFocus(el,cz);return;}var t=el.querySelector(k==="floor"?"table.rc-over":"table.rc-lines");if(t)t.scrollIntoView({behavior:"smooth",block:"center"});}
function dlCharts(el,all,all0,pr,sl){var det=el.querySelector(".dl-tbl");if(det)det.addEventListener("toggle",function(){lsSet("of_dl_tbl",det.open);});
  if(!all0.base||!window.Chart||!el.querySelector("#hlBridge"))return;
  var t=theme(),card=css("--card"),X=dlShares(all,all0),ok=X[0],steps=dlSteps(X),pl=dLabel(pr.from)+" – "+dLabel(pr.to),nl=dLabel(sl.from)+" – "+dLabel(sl.to);
  /* ---- the bridge ---- */
  var L0=ok.v0*100,L1=ok.v*100,run=L0,lev=[L0];steps.forEach(function(s){run+=s.c;lev.push(run);});lev.push(L1);
  var lo=Math.min.apply(null,lev),hi=Math.max.apply(null,lev),pad=Math.max(0.8,(hi-lo)*0.22),mn=Math.max(0,Math.floor(lo-pad)),mx=Math.min(100,Math.ceil(hi+pad)),e=Math.max(0.04,(mx-mn)*0.007);
  var data=[[L0-e,L0+e]],ends=[L0];run=L0;steps.forEach(function(s){data.push([Math.min(run,run+s.c),Math.max(run,run+s.c)]);run+=s.c;ends.push(run);});data.push([L1-e,L1+e]);ends.push(L1);
  var n=data.length,isEnd=function(i){return i===0||i===n-1;},col=data.map(function(d,i){return isEnd(i)?t.ink:steps[i-1].c>0?t.good:t.bad;});
  // Dune, on arrival: the walk builds step by step (each step after the one before), each connector draws after its step
  var mo=typeof flAnimOk==="function"&&flAnimOk()&&typeof amFresh==="function"&&amFresh(),STEP=130,DUR=520,t0=performance.now();
  var conn={id:"dlConn",afterDatasetsDraw:function(ch){var m=ch.getDatasetMeta(0),y=ch.scales.y,c=ch.ctx,now=performance.now();c.save();c.strokeStyle=t.sub;c.setLineDash([3,3]);c.lineWidth=1;
    for(var i=0;i<n-1;i++){var a=m.data[i],b=m.data[i+1];if(!a||!b)continue;var k=mo?Math.max(0,Math.min(1,(now-t0-(i*STEP+DUR*0.7))/(STEP*1.6))):1;if(k<=0)continue;var py=Math.round(y.getPixelForValue(ends[i]))+0.5,xa=a.x+a.width/2,xb=b.x-b.width/2;c.globalAlpha=0.6*k;c.beginPath();c.moveTo(xa,py);c.lineTo(xa+(xb-xa)*k,py);c.stroke();}c.restore();}};
  var o=baseOpts({id:"hlBridge",legend:false,pct:true});o.scales.y.min=mn;o.scales.y.max=mx;o.scales.y.beginAtZero=false;o.scales.x.ticks.autoSkip=false;o.scales.x.ticks.maxRotation=0;o.layout={padding:{top:20,bottom:2}};
  o.plugins.datalabels={display:function(){return labelsOn("hlBridge")?"auto":false;},anchor:function(c){var i=c.dataIndex;return isEnd(i)||steps[i-1].c>0?"end":"start";},align:function(c){var i=c.dataIndex;return isEnd(i)||steps[i-1].c>0?"top":"bottom";},offset:3,clamp:true,color:t.ink,font:{size:11,weight:"700"},
    formatter:function(v,c){var i=c.dataIndex;return i===0?fmtPct(ok.v0,1):i===n-1?fmtPct(ok.v,1):(steps[i-1].c>0?"▲ ":"▼ ")+dlPPs(steps[i-1].c);}};
  o.plugins.tooltip={callbacks:{title:function(it){var i=it[0].dataIndex;return i===0?"Before — "+pl:i===n-1?"Now — "+nl:steps[i-1].name;},
    label:function(c){var i=c.dataIndex;if(i===0)return " On time in full "+fmtPct(ok.v0,1)+" · "+fmtKg(ok.kg0)+" of "+fmtKg(all0.base)+" KG";if(i===n-1)return " On time in full "+fmtPct(ok.v,1)+" · "+fmtKg(ok.kg)+" of "+fmtKg(all.base)+" KG";
      var s=steps[i-1];return [" Share of the base: "+fmtPct(s.v0,1)+" → "+fmtPct(s.v,1)+" ("+relChg(s.v,s.v0)+")"," KG: "+fmtKg(s.kg0)+" → "+fmtKg(s.kg)," On time in full: "+dlPPs(s.c)+(s.c>0?" — it helped":" — it held fulfilment back")];}}};
  o.onClick=function(evt,els){if(els.length&&!isEnd(els[0].index)&&steps[els[0].index-1].k!=="other")dlPick(el,steps[els[0].index-1].k);};
  o.onHover=function(evt,els){evt.native.target.style.cursor=els.length&&!isEnd(els[0].index)?"pointer":"default";};
  var labels=[["Before",pl]].concat(steps.map(function(s){return DL_TWO[s.k];})).concat([["Now",nl]]);
  var bc=el.querySelector("#hlBridge");bc.setAttribute("role","img");bc.setAttribute("aria-label","OTIF bridge: on time in full "+fmtPct(ok.v0,1)+" in "+pl+" to "+fmtPct(ok.v,1)+" in "+nl+"; "+steps.map(function(s){return DL_ONE[s.k]+" "+dlPP(s.c);}).join(", "));
  var bch=mk("hlBridge",{type:"bar",data:{labels:labels,datasets:[{label:"On time in full (pp)",data:data,backgroundColor:col,borderColor:col,borderSkipped:false,borderRadius:3,maxBarThickness:58,categoryPercentage:0.82,barPercentage:0.9,animation:mo?{duration:DUR,easing:"easeOutCubic",delay:function(c){return c.type==="data"&&c.mode==="default"?c.dataIndex*STEP:0;}}:undefined}]},options:o,plugins:[conn]});if(bch)bch.$dl={ok0:ok.v0,ok:ok.v,steps:steps.map(function(s){return s.c;}),keys:steps.map(function(s){return s.k;})};
  /* ---- the dumbbell ---- */
  var R=X.slice(1).filter(function(s){return s.v>0||s.v0>0;}).sort(function(a,b){return b.v-a.v||b.v0-a.v0;}),rc=R.map(function(s){return Math.abs(s.d)<0.05?t.sub:s.d<0?t.good:t.bad;});
  var od=baseOpts({id:"hlDumb",horizontal:true,pct:true,legend:true});od.indexAxis="y";od.scales.x.min=0;od.scales.x.grace="12%";od.scales.y.ticks.autoSkip=false;
  od.plugins.legend.labels.usePointStyle=true;od.plugins.legend.labels.generateLabels=function(){return [{text:"Before — "+pl,fillStyle:card,strokeStyle:t.sub,lineWidth:2,pointStyle:"circle",datasetIndex:1,fontColor:t.sub},{text:"Now — "+nl+" (green: smaller share, red: larger)",fillStyle:t.ink,strokeStyle:t.ink,lineWidth:1,pointStyle:"circle",datasetIndex:2,fontColor:t.sub}];};
  od.plugins.datalabels={display:function(c){var d=R[c.dataIndex].d;return labelsOn("hlDumb")&&Math.abs(d)>=0.05&&c.datasetIndex===(d>0?2:1)?"auto":false;},anchor:"center",align:"right",offset:9,clamp:true,color:t.ink,font:{size:10.5,weight:"700"},formatter:function(v,c){return relChg(R[c.dataIndex].v,R[c.dataIndex].v0);}};
  od.plugins.tooltip={filter:function(it){return it.datasetIndex>0;},callbacks:{title:function(it){return R[it[0].dataIndex].name;},
    label:function(c){var s=R[c.dataIndex];return c.datasetIndex===1?" Before: "+fmtPct(s.v0,1)+" · "+fmtKg(s.kg0)+" KG":" Now: "+fmtPct(s.v,1)+" · "+fmtKg(s.kg)+" KG ("+relChg(s.v,s.v0)+")";}}};
  od.onClick=function(evt,els){if(els.length)dlPick(el,R[els[0].index].k);};od.onHover=function(evt,els){evt.native.target.style.cursor=els.length?"pointer":"default";};
  var dc=el.querySelector("#hlDumb");dc.setAttribute("role","img");dc.setAttribute("aria-label","Share of each outcome before and now: "+R.map(function(s){return DL_ONE[s.k]+" "+fmtPct(s.v0,1)+" to "+fmtPct(s.v,1);}).join(", "));
  mk("hlDumb",{type:"bar",data:{labels:R.map(function(s){return DL_ONE[s.k];}),datasets:[
    // Dune, on arrival: each "now" dot travels from where it was (before) to where it is; its bar grows behind it
    {type:"bar",label:"Change",data:R.map(function(s){return [s.v0*100,s.v*100];}),backgroundColor:rc,borderColor:rc,barThickness:4,borderSkipped:false,order:3,animations:mo?{x:{type:"number",duration:900,easing:"easeOutCubic",delay:function(c){return c.dataIndex*70;},from:function(c){return c.type==="data"?c.chart.scales.x.getPixelForValue(R[c.dataIndex].v0*100):undefined;}},base:{type:"number",duration:900,easing:"easeOutCubic",delay:function(c){return c.dataIndex*70;},from:function(c){return c.type==="data"?c.chart.scales.x.getPixelForValue(R[c.dataIndex].v0*100):undefined;}}}:undefined},
    {type:"line",label:"Before — "+pl,data:R.map(function(s){return s.v0*100;}),showLine:false,pointRadius:6,pointHoverRadius:8,pointBackgroundColor:card,pointBorderColor:t.sub,pointBorderWidth:2,borderColor:t.sub,backgroundColor:card,order:2},
    {type:"line",label:"Now — "+nl,data:R.map(function(s){return s.v*100;}),showLine:false,pointRadius:7,pointHoverRadius:9,pointBackgroundColor:rc,pointBorderColor:card,pointBorderWidth:2,borderColor:t.ink,backgroundColor:t.ink,order:1,animations:mo?{x:{type:"number",duration:900,easing:"easeOutCubic",delay:function(c){return c.dataIndex*70;},from:function(c){return c.type==="data"?c.chart.scales.x.getPixelForValue(R[c.dataIndex].v0*100):undefined;}}}:undefined}]},options:od});}
