
/* ================= Analyze page — decomposition tree, period comparison, what-if & targets, Ask data =================
   All tools use slice() / agg() / groupBy-style grouping, so they follow the slicers and the Formulas page.   */
S.an={tab:"tree",dt:null,cmp:null,wi:null,ask:[]};
function anDims(){return [["ch","Channel"],["ps","HO/WR Size"],["dp","Depot"],["c","Category"],["rg","Region"],["g","Product group"],["bp","Customer (BP)"],["sku","SKU"],["wk","Week"]]
  .concat(imUsed().map(function(a){return [a.key,a.label];}));}
function anLabel(d){var x=anDims().filter(function(y){return y[0]===d;})[0];return x?x[1]:(DIMS[d]||d);}
function anKey(d){if(d==="ps")return function(r){return r.p+" "+r.s;};if(d==="wk")return function(r){return isoWeek(r.d);};return function(r){return r[d]||"(blank)";};}
function anGroup(rows,d){var fn=anKey(d),m=Object.create(null),keys=[];for(var i=0;i<rows.length;i++){var k=fn(rows[i]);if(!m[k]){m[k]=[];keys.push(k);}m[k].push(rows[i]);}
  return keys.map(function(k){return {key:k,rows:m[k],m:agg(m[k])};});}
function anRowsNoDate(){return filterRows(Object.assign({},S.f,{from:"",to:""}));}
function anPP(v){return pctSgn(v);} // a contribution that adds up with the others (mix, performance, a value's gain), as % of the base since v1.32; a change of a rate is rateChg / relChg
function anFilterFor(d,key,rows){var f={};if(d==="ps"){var r=rows.filter(function(x){return x.p+" "+x.s===key;})[0];if(r){f.p=[r.p];f.s=[r.s];}}
  else if(d==="wk"){var ds=rows.filter(function(x){return isoWeek(x.d)===key;}).map(function(x){return x.d;}).sort();if(ds.length){f.from=ds[0];f.to=ds[ds.length-1];}}
  else f[d]=[key];return f;}
function anSeg(name,opts,cur){return '<div class="cattog" role="group">'+opts.map(function(o){return '<button type="button" data-anseg="'+name+'" data-v="'+esc(o[0])+'" class="'+(cur===o[0]?"on":"")+'">'+esc(o[1])+'</button>';}).join("")+'</div>';}
function pgAnalyze(el){
  var tab=S.an.tab;
  var head=pageHead("Analyze",slice(),null,{tree:"Find the root cause of the shortfall, level by level",compare:"What moved attainment between two periods",whatif:"What it takes to hit the targets — and what closing a gap would do",ask:"Ask the data a question in plain words"}[tab]);
  el.innerHTML=head+'<div class="frow" data-html2canvas-ignore="true" style="margin:0 0 12px">'+anSeg("tab",[["tree","Decomposition tree"],["compare","Period comparison"],["whatif","What-if & targets"],["ask","Ask data"]],tab)+'</div><div id="anBody"></div>';
  el.querySelectorAll("[data-anseg]").forEach(function(b){b.addEventListener("click",function(){var n=b.getAttribute("data-anseg");if(n==="tab")S.an.tab=b.getAttribute("data-v");renderPage();});});
  var body=document.getElementById("anBody");
  if(tab!=="ask"&&!S.rows.length){body.innerHTML=emptyBox("No data loaded yet.");return;}
  ({tree:anTree,compare:anCompare,whatif:anWhatIf,ask:anAsk}[tab]||anTree)(body);
}
EXTRA_PAGES.analyze=pgAnalyze;

/* ---------- 1. Decomposition tree ---------- */
var DT_M={short:["Shortfall (KG)",1,function(m){return m.short;},function(a,b){return a.m.short-b.m.short;}],gap:["Dispatch − Daily FC (KG)",1,function(m){return m.a-m.f;},function(a,b){return (a.m.a-a.m.f)-(b.m.a-b.m.f);}],
  over:["Oversupply (KG)",1,function(m){return m.over;},function(a,b){return b.m.over-a.m.over;}],fulfil:["Fulfillment (worst first)",0,function(m){return m.fulfil;}],attain:["Attainment (worst first)",0,function(m){return m.attain;}],
  a:["Dispatch (KG)",1,function(m){return m.a;},function(a,b){return b.m.a-a.m.a;}],f:["Daily FC (KG)",1,function(m){return m.f;},function(a,b){return b.m.f-a.m.f;}]};
function dtAuto(rows,used,parent){var best=null;anDims().forEach(function(d){var k=d[0];if(used.indexOf(k)>=0)return;
  var G=anGroup(rows,k).filter(function(g){return !(k==="bp"&&g.key==="(none)");});if(G.length<2)return;
  var sc=parent.short<-0.5&&parent.f>0?G.reduce(function(mx,g){return Math.max(mx,g.m.short/parent.short-g.m.f/parent.f);},0):1/G.length;
  if(!best||sc>best.s)best={d:k,s:sc};});return best;}
function anTree(body){
  var sl=slice();if(!sl.rows.length){body.innerHTML=emptyBox("No rows match the current filters.");return;}
  var dt=S.an.dt||(S.an.dt={metric:"short",path:[{d:"auto",sel:null}]}),M=DT_M[dt.metric],cur=sl.rows,parent=agg(cur),used=[],cols=[],trail=[];
  for(var li=0;li<dt.path.length;li++){var lv=dt.path[li],d=lv.d;
    if(d==="auto"){var a=dtAuto(cur,used,parent);if(!a)break;d=a.d;}lv.res=d;used.push(d);
    var G=anGroup(cur,d).filter(function(g){return !(d==="bp"&&g.key==="(none)");});
    if(M[3])G.sort(M[3]);else{var minF=parent.f*0.005;G.sort(function(x,y){var vx=x.m.f>minF?M[2](x.m):null,vy=y.m.f>minF?M[2](y.m):null;if(vx==null)return vy==null?0:1;if(vy==null)return -1;return vx-vy;});}
    cols.push({li:li,d:d,auto:lv.d==="auto",G:G});
    if(lv.sel==null)break;var s=G.filter(function(g){return g.key===lv.sel;})[0];if(!s){lv.sel=null;break;}
    trail.push({d:d,key:s.key,m:s.m,parent:parent});cur=s.rows;parent=s.m;}
  function node(g,mx,li,on,lab){var v=M[2](g.m),t=theme(),w=M[1]?Math.min(100,Math.abs(v||0)/(mx||1)*100):(v==null?0:Math.max(0,Math.min(1,v))*100);
    var col=M[1]?((dt.metric==="short"||(dt.metric==="gap"&&v<0))?t.bad:(dt.metric==="over"||dt.metric==="gap")?t.good:t.disp):(cfClass(v)==="g"?t.good:cfClass(v)==="a"?t.warn:t.bad);
    return '<button type="button" class="dtn'+(on?' on':'')+'" data-dtl="'+li+'" data-v="'+esc(g.key)+'" title="'+esc(lab+": Dispatch "+fmtKg(g.m.a)+" KG · Daily FC "+fmtKg(g.m.f)+" KG")+'"><span class="dl">'+esc(lab)+'</span><span class="dv">'+(M[1]?fmtKg(v):fmtPct(v,1))+'</span><span class="db"><i style="width:'+w.toFixed(1)+'%;background:'+col+'"></i></span><span class="ds">Att '+fmtPct(g.m.attain)+' · Ful '+fmtPct(g.m.fulfil)+' · Short '+fmtShort(g.m.short)+'</span></button>';}
  var h='<div class="dtwrap"><div class="dtcol"><div class="dth"><b>Total</b></div>'+node({key:"",m:agg(sl.rows)},1,-1,true,"All rows in view")+'</div>';
  cols.forEach(function(c){var mx=c.G.reduce(function(a,g){return Math.max(a,Math.abs(M[2](g.m)||0));},0);
    var opts='<option value="auto"'+(dt.path[c.li].d==="auto"?' selected':'')+'>'+(dt.path[c.li].d==="auto"?"✦ Auto: "+esc(anLabel(c.d)):"✦ Auto")+'</option>'+anDims().filter(function(x){return used.indexOf(x[0])<0||x[0]===c.d;}).map(function(x){return '<option value="'+x[0]+'"'+(dt.path[c.li].d===x[0]?' selected':'')+'>'+esc(x[1])+'</option>';}).join("");
    h+='<div class="dtcol"><div class="dth"><select data-dtd="'+c.li+'">'+opts+'</select></div>'+c.G.slice(0,15).map(function(g){return node(g,mx,c.li,dt.path[c.li].sel===g.key,c.d==="sku"&&S.skuDesc[g.key]?g.key+" – "+S.skuDesc[g.key]:g.key);}).join("")+(c.G.length>15?'<div class="vnote">+ '+(c.G.length-15)+' more — narrow with the slicers.</div>':'')+'</div>';});
  h+='</div>';
  var path=trail.length?'<div class="vnote" style="margin-top:8px"><b>Path:</b> '+trail.map(function(t){return esc(anLabel(t.d))+' = <b>'+esc(t.key)+'</b> (shortfall '+fmtKg(t.m.short)+' KG, attainment '+fmtPct(t.m.attain)+', fulfillment '+fmtPct(t.m.fulfil)+(t.parent.short<-0.5?', '+fmtPct(t.m.short/t.parent.short)+' of the parent’s shortfall':'')+')';}).join(" → ")+'</div>':'';
  var ctl='<div class="frow" data-html2canvas-ignore="true" style="margin-bottom:8px"><div class="fld"><label>Analyse</label><select id="dtM">'+Object.keys(DT_M).map(function(k){return '<option value="'+k+'"'+(k===dt.metric?' selected':'')+'>'+DT_M[k][0]+'</option>';}).join("")+'</select></div>'+
    '<button class="btn" id="dtApply" type="button"'+(trail.length?'':' disabled')+'>Apply path as filters</button><button class="btn" id="dtReset" type="button">Reset</button></div>';
  body.innerHTML='<div class="grid">'+visual(12,"Decomposition tree",metaFor(sl),ctl+h+path,note("Click a box to split it again. “Auto” picks the split whose member carries a much bigger share of the shortfall than of Daily FC — the most over-represented cause. Each box is measured on its own rows with the formulas in use."))+'</div>';
  document.getElementById("dtM").addEventListener("change",function(e){dt.metric=e.target.value;renderPage();});
  document.getElementById("dtReset").addEventListener("click",function(){S.an.dt=null;renderPage();});
  document.getElementById("dtApply").addEventListener("click",function(){var f={};trail.forEach(function(t){Object.assign(f,anFilterFor(t.d,t.key,sl.rows));});S.an.dt=null;applyFilters(f);});
  body.querySelectorAll("[data-dtd]").forEach(function(s){s.addEventListener("change",function(){var i=+s.getAttribute("data-dtd");dt.path=dt.path.slice(0,i);dt.path.push({d:s.value,sel:null});renderPage();});});
  body.querySelectorAll("[data-dtl]").forEach(function(b){b.addEventListener("click",function(){var i=+b.getAttribute("data-dtl");if(i<0)return;var lv=dt.path[i],v=b.getAttribute("data-v");
    if(lv.sel===v){lv.sel=null;dt.path=dt.path.slice(0,i+1);}else{lv.sel=v;dt.path=dt.path.slice(0,i+1);dt.path.push({d:"auto",sel:null});}renderPage();});});
}

/* ---------- 2. Period comparison + exact attainment bridge ---------- */
function anLastActual(){var ad=actualDates();return ad.length?ad[ad.length-1]:(allDates().slice(-1)[0]||null);}
function anPeriods(c){var last=anLastActual();if(!last)return null;var dow=(new Date(last+"T00:00:00Z").getUTCDay()+6)%7;
  if(c.preset==="7d")return {b:[addDays(last,-6),last],a:[addDays(last,-13),addDays(last,-7)],label:"Last 7 days vs the 7 days before"};
  if(c.preset==="mtd"){var ms=last.slice(0,8)+"01",pme=addDays(ms,-1),pms=pme.slice(0,8)+"01",len=+last.slice(8,10)-1,ae=addDays(pms,len);if(ae>pme)ae=pme;return {b:[ms,last],a:[pms,ae],label:"Month to date vs the same days last month"};}
  if(c.preset==="custom"&&c.a&&c.b)return {a:c.a,b:c.b,label:"Custom periods"};
  return {b:[addDays(last,-dow),last],a:[addDays(last,-dow-7),addDays(last,-7)],label:"This week to date vs the same days last week"};}
function anBridge(rA,rB,d){var tA=agg(rA),tB=agg(rB),A={},B={},keys=[];
  anGroup(rA,d).forEach(function(g){A[g.key]=g.m;keys.push(g.key);});anGroup(rB,d).forEach(function(g){B[g.key]=g.m;if(!A[g.key])keys.push(g.key);});
  var FA=tA.f,FB=tB.f,Z=agg([]);
  var segs=keys.map(function(k){var a=A[k]||Z,b=B[k]||Z,tot=(FB?b.a/FB:0)-(FA?a.a/FA:0),mix=tot,perf=0;
    if(a.f>0&&b.f>0&&FA&&FB){var wA=a.f/FA,wB=b.f/FB,aA=a.a/a.f,aB=b.a/b.f;mix=(wB-wA)*aA;perf=wB*(aB-aA);}
    return {key:k,a:a,b:b,mix:mix,perf:perf,total:tot};});
  var ok=FA>0&&FB>0;return {tA:tA,tB:tB,segs:segs,dAtt:ok?(tB.a/FB-tA.a/FA):null,sum:segs.reduce(function(s,x){return s+x.total;},0),ok:ok};}
function anCompare(body){
  var c=S.an.cmp||(S.an.cmp={preset:"wk",d:"ch"}),per=anPeriods(c);if(!per){body.innerHTML=emptyBox("No dates loaded.");return;}
  var base=anRowsNoDate(),rA=base.filter(function(r){return r.d>=per.a[0]&&r.d<=per.a[1];}),rB=base.filter(function(r){return r.d>=per.b[0]&&r.d<=per.b[1];}),br=anBridge(rA,rB,c.d);
  window.__anBridge={dAtt:br.dAtt,sum:br.sum};
  var dims=anDims().filter(function(x){return x[0]!=="sku"&&x[0]!=="wk";});
  var ctl='<div class="frow" data-html2canvas-ignore="true">'+anSeg("cmp",[["wk","This week vs last week"],["7d","Last 7 vs previous 7"],["mtd","MTD vs last month"],["custom","Custom"]],c.preset)+
    '<div class="fld"><label>A from</label><input type="date" id="cA1" value="'+per.a[0]+'"></div><div class="fld"><label>A to</label><input type="date" id="cA2" value="'+per.a[1]+'"></div>'+
    '<div class="fld"><label>B from</label><input type="date" id="cB1" value="'+per.b[0]+'"></div><div class="fld"><label>B to</label><input type="date" id="cB2" value="'+per.b[1]+'"></div>'+
    '<div class="fld"><label>Bridge by</label><select id="cDim">'+dims.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===c.d?' selected':'')+'>'+esc(x[1])+'</option>';}).join("")+'</select></div></div>'+
    '<div class="vnote">'+esc(per.label)+': A = '+esc(dLabel(per.a[0])+" – "+dLabel(per.a[1]))+', B = '+esc(dLabel(per.b[0])+" – "+dLabel(per.b[1]))+'. The date slicer is ignored here; every other slicer applies.</div>';
  var K=[["Dispatch","a",0],["Daily FC","f",0],["CDP","cdp",0],["Attainment","attain",1],["Fulfillment","fulfil",1],["FC accuracy","fcacc",1],["Shortfall","short",0],["Oversupply","over",0]];
  var kt='<div class="tblwrap"><table class="mx"><thead><tr><th>Measure</th><th>A</th><th>B</th><th>Change</th></tr></thead><tbody>'+K.map(function(k){var a=br.tA[k[1]],b=br.tB[k[1]],d=a==null||b==null?null:b-a,good=k[1]==="over"?d<0:d>0;
    return '<tr><td>'+k[0]+'</td><td>'+(k[2]?cfCell(a):fmtKg(a))+'</td><td>'+(k[2]?cfCell(b):fmtKg(b))+'</td><td style="font-weight:600;color:'+(d==null||Math.abs(d)<1e-9?"inherit":good?"var(--good)":"var(--bad)")+'">'+(d==null?"—":k[2]?'<span title="'+esc(rateChgTip(b,a))+'">'+relChg(b,a)+'</span>':(d>=0?"+":"")+fmtKg(d))+'</td></tr>';}).join("")+'</tbody></table></div>';
  var segs=br.segs.slice().sort(function(x,y){return Math.abs(y.total)-Math.abs(x.total);});
  body.innerHTML='<div class="grid">'+visual(12,"Period comparison","",ctl,"")+visual(4,"A vs B","",kt,"")+
    visual(8,"Attainment bridge by "+anLabel(c.d).toLowerCase(),"",br.ok?canvas("anWf","tall"):emptyBox("Needs Daily FC in both periods."),note("From "+fmtPct(br.tA.attain,1)+" (A) to "+fmtPct(br.tB.attain,1)+" (B). Each bar is a segment’s contribution to the change, in % of the Daily FC: volume mix (its share of Daily FC changed) + performance (its own attainment changed). The bars add up exactly to B − A."))+
    visual(12,"Contribution detail","",'<div id="anCmpT"></div>',note("Fulfillment per segment is shown for A and B; it is only additive at the deviation level, so the bridge uses attainment."))+'</div>';
  tableComp(document.getElementById("anCmpT"),"anCmpT",[{key:"key",label:anLabel(c.d),search:true,left:true},{key:"fa",label:"Daily FC A",fmt:kgF},{key:"fb",label:"Daily FC B",fmt:kgF},{key:"aa",label:"Attainment A",fmt:pctF},{key:"ab",label:"Attainment B",fmt:pctF},
    {key:"mix",label:"Mix effect",fmt:function(v){return anPP(v);}},{key:"perf",label:"Performance effect",fmt:function(v){return anPP(v);}},{key:"total",label:"Total",fmt:function(v){return '<b style="color:'+(v>=0?"var(--good)":"var(--bad)")+'">'+anPP(v)+'</b>';}},{key:"ua",label:"Fulfillment A",fmt:pctF},{key:"ub",label:"Fulfillment B",fmt:pctF}],
    segs.map(function(s){return {key:s.key,fa:s.a.f,fb:s.b.f,aa:s.a.attain,ab:s.b.attain,mix:s.mix,perf:s.perf,total:s.total,ua:s.a.fulfil,ub:s.b.fulfil};}),{sort:null,per:15,onRow:function(r){applyFilters(anFilterFor(c.d,r.key,base));}});
  body.querySelectorAll("[data-anseg=cmp]").forEach(function(b){b.addEventListener("click",function(){c.preset=b.getAttribute("data-v");renderPage();});});
  ["cA1","cA2","cB1","cB2"].forEach(function(id){document.getElementById(id).addEventListener("change",function(){c.preset="custom";c.a=[document.getElementById("cA1").value,document.getElementById("cA2").value];c.b=[document.getElementById("cB1").value,document.getElementById("cB2").value];
    if(c.a[0]&&c.a[1]&&c.b[0]&&c.b[1])renderPage();});});
  document.getElementById("cDim").addEventListener("change",function(e){c.d=e.target.value;renderPage();});
  if(!br.ok)return;
  var top=segs.slice(0,10),rest=segs.slice(10),items=top.map(function(s){return {l:s.key,v:s.total,s:s};});if(rest.length)items.push({l:"Other ("+rest.length+")",v:rest.reduce(function(a,s){return a+s.total;},0)});
  var t=theme(),run=br.tA.a/br.tA.f*100,data=[[0,run]],col=[t.sub],lab=["A "+fmtPct(br.tA.attain,1)];
  items.forEach(function(it){var nx=run+it.v*100;data.push([Math.min(run,nx),Math.max(run,nx)]);col.push(it.v>=0?t.good:t.bad);lab.push(it.l);run=nx;});
  data.push([0,br.tB.a/br.tB.f*100]);col.push(t.disp);lab.push("B "+fmtPct(br.tB.attain,1));
  var lo=Math.min.apply(null,data.slice(1,-1).map(function(x){return x[0];}).concat([data[0][1],data[data.length-1][1]])),hi=Math.max.apply(null,data.map(function(x){return x[1];}));
  mk("anWf",{type:"bar",data:{labels:lab,datasets:[{label:"Attainment",data:data,backgroundColor:col,borderSkipped:false}]},options:{responsive:true,maintainAspectRatio:false,animation:false,
    plugins:{legend:{display:false},datalabels:{display:function(c){return labelsOn("anWf")?"auto":false;},anchor:"end",align:"top",offset:2,clamp:true,color:t.ink,font:{size:10,weight:"600"},textStrokeColor:css("--card"),textStrokeWidth:3,formatter:function(v,c){var i=c.dataIndex;return i===0||i===data.length-1?v[1].toFixed(1)+"%":anPP(items[i-1].v);}},tooltip:{callbacks:{label:function(ctx){var i=ctx.dataIndex;if(i===0||i===data.length-1)return " Attainment "+ctx.raw[1].toFixed(1)+"%";var it=items[i-1];return [" "+anPP(it.v)].concat(it.s?[" mix "+anPP(it.s.mix)+" · performance "+anPP(it.s.perf)]:[]);}}}},
    scales:{x:{grid:{display:false},ticks:{color:t.sub,autoSkip:false,maxRotation:45}},y:{min:Math.max(0,Math.floor(lo-3)),suggestedMax:Math.ceil(hi+1),grid:{color:t.line},ticks:{color:t.sub,callback:function(v){return v+"%";}}}},
    onClick:function(e,els){if(!els.length)return;var i=els[0].index;if(i===0||i===data.length-1||!items[i-1].s)return;applyFilters(anFilterFor(c.d,items[i-1].l,base));}}});
}

/* ---------- 3. What-if & targets ---------- */
function anGkey(r){var G=S.settings.grain||"p_s";return G==="p_s"?r.p+"|"+r.s:G==="p_s_ch"?r.p+"|"+r.s+"|"+r.ch:G==="p_s_c"?r.p+"|"+r.s+"|"+r.c:G==="p"?r.p:"*";}
function wiPrep(rows,d){var fn=anKey(d),base={},seg={};rows.forEach(function(r){var g=anGkey(r),b=base[g]||(base[g]={m:0,cdp:0,f:0,a:0});b.m+=r.m;b.cdp+=r.cdp;b.f+=r.f;b.a+=r.a;
  var sk=fn(r)+"\u0001"+g,s=seg[sk]||(seg[sk]={f:0,a:0,v:fn(r),g:g});s.f+=r.f;s.a+=r.a;});return {base:base,seg:seg};}
function wiEval(P,allow,pct,trim){var extra={};Object.keys(P.seg).forEach(function(k){var s=P.seg[k];if(allow&&!allow[s.v])return;var e=pct*Math.max(s.f-s.a,0)-(trim?pct*Math.max(s.a-s.f,0):0);if(e)extra[s.g]=(extra[s.g]||0)+e;});
  var V={DISP:0,DFC:0,CDP:0,MFC:0,DEV_AF:0,DEV_FC:0,SHORT:0,OVER:0};
  Object.keys(P.base).forEach(function(g){var b=P.base[g],a=b.a+(extra[g]||0),d=a-b.f;V.DISP+=a;V.DFC+=b.f;V.CDP+=b.cdp;V.MFC+=b.m;V.DEV_AF+=Math.abs(d);V.DEV_FC+=Math.abs(b.f-b.cdp);if(d<0)V.SHORT-=d;else V.OVER+=d;});
  return {a:V.DISP,f:V.DFC,attain:evalF("attain",V),fulfil:evalF("fulfil",V),short:-V.SHORT,over:V.OVER};}
function anOutlook(){var last=anLastActual();if(!last)return null;var mo=last.slice(0,7),rows=anRowsNoDate().filter(function(r){return r.d.slice(0,7)===mo;});if(!rows.length)return null;
  var lastIn=rows.filter(function(r){return r.k==="a"||r.k==="f";}).map(function(r){return r.d;}).sort().pop();if(!lastIn)return null;
  var toDate=rows.filter(function(r){return r.d<=lastIn;}),fut=rows.filter(function(r){return r.d>lastIn;}),t=agg(toDate),all=agg(rows),dim=daysInMonth(mo+"-01"),el=+lastIn.slice(8,10);
  return {mo:mo,lastIn:lastIn,rows:toDate,t:t,futCdp:sum(fut,function(r){return r.cdp;}),mfc:all.m,cdp:all.cdp,elapsed:el,remaining:dim-el,plan:t.f+sum(fut,function(r){return r.cdp;}),rate:t.a/el};}
function anWhatIf(body){
  var w=S.an.wi||(S.an.wi={tAtt:95,tFul:90,d:"ch",val:"__all",pct:50,trim:false}),sl=slice();
  var o=anOutlook(),tA=w.tAtt/100,tF=w.tFul/100,h='<div class="frow" data-html2canvas-ignore="true"><div class="fld"><label>Target attainment %</label><input type="number" id="wTA" min="1" max="150" value="'+w.tAtt+'" style="width:90px"></div><div class="fld"><label>Target fulfillment %</label><input type="number" id="wTF" min="1" max="100" value="'+w.tFul+'" style="width:90px"></div></div>';
  if(o){var need=function(n){if(o.remaining<=0)return n<=0?'<b style="color:var(--good)">reached</b>':'<b style="color:var(--bad)">missed by '+fmtKg(n)+' KG</b>';
      return n<=0?'<b style="color:var(--good)">already reached</b>':'<b>'+fmtKg(n)+' KG</b> more → <b>'+fmtKg(n/o.remaining)+' KG/day</b> for '+o.remaining+' day(s) ('+fmtPct(o.rate?n/o.remaining/o.rate:null,0)+' of the current run-rate '+fmtKg(o.rate)+' KG/day)';};
    var ps=anGroup(o.rows,"ps").filter(function(g){return g.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;}),needDev=o.t.V.DEV_AF-(1-tF)*o.t.f,acc=0,list=[];
    if(needDev>0)for(var i=0;i<ps.length&&acc<needDev;i++){list.push(ps[i]);acc-=ps[i].m.short;}
    h+='<div class="vnote">'+esc(dLabel(o.mo+"-01").replace(/^\d+\s*/,""))+' · actuals to '+esc(dLabel(o.lastIn))+' ('+o.elapsed+' days, '+o.remaining+' left) · dispatch to date <b>'+fmtKg(o.t.a)+' KG</b> · attainment <b>'+fmtPct(o.t.attain,1)+'</b> · fulfillment <b>'+fmtPct(o.t.fulfil,1)+'</b></div><ul class="wil">'+
      '<li><b>'+w.tAtt+'% attainment for the month</b> (plan = Daily FC to date '+fmtKg(o.t.f)+' + CDP for the remaining days '+fmtKg(o.futCdp)+' KG): '+need(tA*o.plan-o.t.a)+'</li>'+
      '<li><b>100% of the month’s CDP</b> ('+fmtKg(o.cdp)+' KG): '+need(o.cdp-o.t.a)+'</li>'+(o.mfc!=null?'<li><b>'+w.tAtt+'% of Monthly FC</b> ('+fmtKg(o.mfc)+' KG): '+need(tA*o.mfc-o.t.a)+'</li>':'')+
      '<li><b>'+w.tFul+'% fulfillment on the days so far</b>: '+(needDev<=0?'<b style="color:var(--good)">already reached</b>':'Σ|Dispatch − Daily FC| must fall by <b>'+fmtKg(needDev)+' KG</b>. '+(acc>=needDev?'Closing the shortfall on these '+list.length+' size(s) gets there':'Closing every size shortfall isn’t enough on its own (over-dispatch also counts)')+': '+list.slice(0,8).map(function(g){return '<b>'+esc(g.key)+'</b> '+fmtKg(g.m.short);}).join(", ")+(list.length>8?", …":""))+'</li></ul>'+
      '<div class="vnote">Future days use CDP as the plan because Daily FC only exists up to the latest actual day. The date slicer is ignored for this outlook; other slicers apply.'+(customFormulas()?' The fulfillment target assumes the workbook formula.':'')+'</div>';}
  else h+=emptyBox("Needs Daily FC / Dispatch in the latest month.");
  var dims=anDims().filter(function(x){return x[0]!=="wk";}),P=wiPrep(sl.rows,w.d);
  var vals=anGroup(sl.rows,w.d).filter(function(g){return g.m.short<-0.5;}).sort(function(a,b){return a.m.short-b.m.short;});
  if(w.val!=="__all"&&!vals.some(function(g){return g.key===w.val;}))w.val="__all";
  var allow=w.val==="__all"?null:(function(){var o2={};o2[w.val]=1;return o2;})(),b0=wiEval(P,null,0,false),sc=wiEval(P,allow,w.pct/100,w.trim);
  window.__anWhatIf={base:b0,sc:sc};
  function kc(l,a,b,p){var d=a==null||b==null?null:b-a;return kpiCard(l,p?fmtPct(b,1):fmtShort(b)+'<small>KG</small>',"now "+(p?fmtPct(a,1):fmtShort(a))+(d==null?"":" · "+(p?relChg(b,a):(d>=0?"+":"")+fmtShort(d))));}
  var sim='<div class="frow" data-html2canvas-ignore="true"><div class="fld"><label>Segment</label><select id="wD">'+dims.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===w.d?' selected':'')+'>'+esc(x[1])+'</option>';}).join("")+'</select></div>'+
    '<div class="fld"><label>Value</label><select id="wV" style="max-width:260px"><option value="__all">All with a shortfall</option>'+vals.slice(0,200).map(function(g){return '<option value="'+esc(g.key)+'"'+(g.key===w.val?' selected':'')+'>'+esc(g.key)+' ('+fmtKg(g.m.short)+')</option>';}).join("")+'</select></div>'+
    '<div class="fld"><label>Close <b id="wPv">'+w.pct+'%</b> of the shortfall</label><input type="range" id="wP" min="0" max="100" step="5" value="'+w.pct+'"></div><label class="chk"><input type="checkbox" id="wT"'+(w.trim?' checked':'')+'> also trim the same % of oversupply</label></div>'+
    '<div class="kpis">'+kc("Fulfillment",b0.fulfil,sc.fulfil,1)+kc("Attainment",b0.attain,sc.attain,1)+kc("Dispatch",b0.a,sc.a,0)+kc("Shortfall",b0.short,sc.short,0)+kc("Oversupply",b0.over,sc.over,0)+'</div>'+canvas("anSens","short");
  var rank=[],byV={};Object.keys(P.seg).forEach(function(k){var s=P.seg[k],e=Math.max(s.f-s.a,0);if(!e)return;var b=P.base[s.g],u=byV[s.v]||(byV[s.v]={dev:0,kg:0});u.dev+=Math.abs(b.a-b.f)-Math.abs(b.a+e-b.f);u.kg+=e;});
  Object.keys(byV).forEach(function(v){rank.push({v:v,kg:byV[v].kg,dF:b0.f?byV[v].dev/b0.f:null,dA:b0.f?byV[v].kg/b0.f:null});});rank.sort(function(a,b){return (b.dF||0)-(a.dF||0);});
  body.innerHTML='<div class="grid">'+visual(12,"Targets: what it takes","",h,"")+visual(7,"Scenario simulator",metaFor(sl),sim,note("Adds the chosen share of each segment’s shortfall to dispatch at the deviation level, then recomputes with the formulas in use. Uses every slicer, including dates."))+
    visual(5,"Where closing the gap helps most",metaFor(sl),'<div id="anRank"></div>',note("Gain if each value closed 100% of its shortfall on its own. A small fulfillment gain for many KG means the same sizes are over-dispatched elsewhere — deviations net at the deviation level. Click a row to simulate it."))+'</div>';
  tableComp(document.getElementById("anRank"),"anRank",[{key:"v",label:anLabel(w.d),search:true,left:true},{key:"kg",label:"KG to close",fmt:kgF},{key:"dF",label:"Fulfillment gain",fmt:function(v){return anPP(v);}},{key:"dA",label:"Attainment gain",fmt:function(v){return anPP(v);}}],rank,{sort:"dF",per:12,onRow:function(r){w.val=r.v;renderPage();}});
  var num=function(id,k){document.getElementById(id).addEventListener("change",function(e){var v=+e.target.value;if(v>0){w[k]=v;renderPage();}});};num("wTA","tAtt");num("wTF","tFul");
  document.getElementById("wD").addEventListener("change",function(e){w.d=e.target.value;w.val="__all";renderPage();});
  document.getElementById("wV").addEventListener("change",function(e){w.val=e.target.value;renderPage();});
  document.getElementById("wP").addEventListener("input",function(e){document.getElementById("wPv").textContent=e.target.value+"%";});
  document.getElementById("wP").addEventListener("change",function(e){w.pct=+e.target.value;renderPage();});
  document.getElementById("wT").addEventListener("change",function(e){w.trim=e.target.checked;renderPage();});
  var xs=[0,10,20,30,40,50,60,70,80,90,100],sens=xs.map(function(x){return wiEval(P,allow,x/100,w.trim);}),t=theme();
  mk("anSens",{type:"line",data:{labels:xs.map(function(x){return x+"%";}),datasets:[{label:"Fulfillment",data:sens.map(function(r){return pctv(r.fulfil);}),borderColor:t.disp,backgroundColor:t.disp},{label:"Attainment",data:sens.map(function(r){return pctv(r.attain);}),borderColor:t.cdp,backgroundColor:t.cdp,borderDash:[5,4]}]},options:baseOpts({id:"anSens",pct:true})});
}

/* ---------- 4. Ask data (keyword parser, local only) ---------- */
var ASK_M=[[/fulfil+ment|fulfil+ed/,"fulfil"],[/attainment/,"attain"],[/accuracy/,"fcacc"],[/\bbias\b/,"bias"],[/monthly\s*fulfil/,"cov"],[/monthly\s*(fc|forecast)|\budp\b/,"m"],[/daily\s*(fc|forecast)/,"f"],[/\bcdp\b/,"cdp"],[/dispatch(ed)?/,"a"],[/shortage|shortfall|\bshort\b/,"short"],[/oversupply|over-?dispatch/,"over"]];
var ASK_ML={fulfil:"Fulfillment",attain:"Attainment",fcacc:"FC accuracy",bias:"Bias",cov:"Dispatch ÷ CDP",m:"Monthly FC",f:"Daily FC",cdp:"CDP",a:"Dispatch",short:"Shortfall",over:"Oversupply"};
var ASK_PCT={fulfil:1,attain:1,fcacc:1,bias:1,cov:1};
var ASK_ALIAS={ch:{"b2b":"B2B","trade accounts":"B2B","dng":"Dining FS","venue dining":"Dining FS","processor":"Processor FS","ecommerce":"Ecommerce","e-commerce":"Ecommerce","export":"Export","exports":"Export","bidhall":"Bidhalls","bidhalls":"Bidhalls","retail":"Retail"},
  c:{"fresh":"Fresh","frozen":"Frozen","consumer pack":"Consumer Pack","consumer packs":"Consumer Pack"},rg:{"ksa":"KSA Sales","international":"International Sales"},p:{"orvex":"Orvex","lumora":"Lumora"}};
function askByWord(w){w=w.replace(/s$/,"");var m={channel:"ch",category:"c",categorie:"c",region:"rg",depot:"dp",size:"ps",product:"p",customer:"bp",bp:"bp",sku:"sku",item:"sku",group:"g",week:"wk",day:"d",date:"d"}[w];if(m)return m;
  var a=imUsed().filter(function(x){var l=x.label.toLowerCase();return l===w||l.replace(/s$/,"")===w||l.replace(/\s+/g,"")===w;})[0];return a?a.key:null;}
function reEsc2(s){return s.replace(/[.*+?^${}()|[\]\\\/]/g,"\\$&");}
function askParse(text){
  var q=" "+text.toLowerCase().replace(/\s+/g," ")+" ",r={ms:[],by:null,f:{},from:undefined,to:undefined,intent:null,n:5,dir:"top",notes:[]};
  ASK_M.forEach(function(m){if(m[0].test(q)&&r.ms.indexOf(m[1])<0)r.ms.push(m[1]);});if(r.ms.indexOf("cov")>=0)r.ms=r.ms.filter(function(x){return x!=="fulfil";});
  var mb=/\b(?:by|per|for each|split by|across)\s+([a-z][a-z\/ ]{1,20}?)(?=\s(?:for|in|last|this|on|during|with|and)\b|\s*$)/.exec(q.trim()+" ");
  if(mb){var bw=askByWord(mb[1].trim().split(" ").slice(0,2).join(" "))||askByWord(mb[1].trim().split(" ")[0]);if(bw)r.by=bw;}
  var mt=/\b(top|bottom|worst|best|largest|biggest|lowest|highest)\s+(\d+)?\s*([a-z][a-z\/]*)/.exec(q);if(mt){var bd=askByWord(mt[3]);if(bd){r.intent="top";r.n=Math.min(50,+(mt[2]||5));r.dir=mt[1];r.by=bd;}}
  if(/\bwhy\b|what (drove|caused)|\bdrop|declin|\bfell\b|\bfall|worse|decreas|went down/.test(q))r.intent="why";
  else if(!r.intent&&/\btrend|over time/.test(q)){r.intent="trend";r.by=/daily|by day|per day/.test(q)?"d":"wk";}
  var last=anLastActual()||"",dow=last?(new Date(last+"T00:00:00Z").getUTCDay()+6)%7:0,q2=q;
  if(last){if(/last week|previous week/.test(q2)){r.from=addDays(last,-dow-7);r.to=addDays(last,-dow-1);}
    else if(/this week|week to date|wtd/.test(q2)){r.from=addDays(last,-dow);r.to=last;}
    else if(/last (\d+) days/.test(q2)){var n=+/last (\d+) days/.exec(q2)[1];r.from=addDays(last,-n+1);r.to=last;}
    else if(/yesterday/.test(q2)){r.from=r.to=addDays(last,-1);}
    else if(/\btoday\b|latest day|last day/.test(q2)){r.from=r.to=last;}
    else if(/\bmtd\b|month to date|this month/.test(q2)){r.from=last.slice(0,8)+"01";r.to=last;}
    else if(/all time|all dates|whole period/.test(q2)){r.from="";r.to="";}}
  function found(d,v){(r.f[d]=r.f[d]||[]);if(r.f[d].indexOf(v)<0)r.f[d].push(v);}
  var present={};S.rows.forEach(function(x){DIM_ORDER.forEach(function(d){if(d==="bp"||d==="sku"||d==="xs")return;var v=x[d];if(v)(present[d]=present[d]||{})[v]=1;});});
  Object.keys(ASK_ALIAS).forEach(function(d){Object.keys(ASK_ALIAS[d]).sort(function(a,b){return b.length-a.length;}).forEach(function(a){var re=new RegExp("(^|[^a-z0-9])"+reEsc2(a)+"(?=$|[^a-z0-9])");if(re.test(q2)&&present[d]&&present[d][ASK_ALIAS[d][a]]){found(d,ASK_ALIAS[d][a]);q2=q2.replace(re,"$1 ");}});});
  Object.keys(present).forEach(function(d){Object.keys(present[d]).forEach(function(v){if(v.length<2||v.charAt(0)==="(")return;var lv=v.toLowerCase(),re=new RegExp("(^|[^a-z0-9/>-])"+reEsc2(lv)+"(?=$|[^a-z0-9/])");if(re.test(q2))found(d,v);});});
  q2.split(/[^a-z0-9]+/).forEach(function(tok){if(tok.length<5)return;var up=tok.toUpperCase();if(S.rows.some(function(x){return x.bp===up;}))found("bp",up);if(S.skuDesc[tok]||S.rows.some(function(x){return x.sku===tok;}))found("sku",tok);});
  if(/\bcompare\b|\bvs\.?(?=\s)|\bversus\b/.test(q)){Object.keys(r.f).forEach(function(d){if(r.f[d].length>=2&&!r.by)r.by=d;});if(!r.intent)r.intent="compare";}
  return r;}
function askRun(text){
  var r=askParse(text),ans={id:Date.now()+Math.random(),q:text,applied:[],notes:[]};
  Object.keys(r.f).forEach(function(d){S.f[d]=r.f[d].slice();ans.applied.push((DIMS[d]||d)+" = "+r.f[d].join(", "));});
  if(r.intent==="why"){var last=anLastActual(),dow=(new Date(last+"T00:00:00Z").getUTCDay()+6)%7,b=r.from?[r.from,r.to]:[addDays(last,-dow),last],len=Math.round((Date.parse(b[1])-Date.parse(b[0]))/864e5),
      a=/week/.test(text.toLowerCase())||!r.from?[addDays(b[0],-7),addDays(b[1],-7)]:[addDays(b[0],-len-1),addDays(b[0],-1)];
    var base=anRowsNoDate(),rA=base.filter(function(x){return x.d>=a[0]&&x.d<=a[1];}),rB=base.filter(function(x){return x.d>=b[0]&&x.d<=b[1];}),d=r.by&&r.by!=="d"&&r.by!=="wk"?r.by:"ch",br=anBridge(rA,rB,d),bs=anBridge(rA,rB,"ps");
    var drags=br.segs.slice().sort(function(x,y){return x.total-y.total;}).filter(function(s){return s.total<0;}).slice(0,3),lifts=br.segs.slice().sort(function(x,y){return y.total-x.total;}).filter(function(s){return s.total>0;}).slice(0,2);
    var dF=br.tA.fulfil!=null&&br.tB.fulfil!=null?br.tB.fulfil-br.tA.fulfil:null,drops=bs.segs.map(function(s){return {s:s,d:s.b.fulfil!=null&&s.a.fulfil!=null?s.b.fulfil-s.a.fulfil:null};}).filter(function(x){return x.d!=null&&x.d<-0.05&&x.s.b.f>br.tB.f*0.03;}).sort(function(x,y){return x.d*x.s.b.f-y.d*y.s.b.f;}).slice(0,3);
    ans.summary=br.ok?'Comparing <b>'+esc(dLabel(b[0])+" – "+dLabel(b[1]))+'</b> with <b>'+esc(dLabel(a[0])+" – "+dLabel(a[1]))+'</b>: fulfillment '+fmtPct(br.tA.fulfil,1)+' → <b>'+fmtPct(br.tB.fulfil,1)+'</b>'+(dF!=null?' ('+relChg(br.tB.fulfil,br.tA.fulfil)+')':'')+', attainment '+fmtPct(br.tA.attain,1)+' → <b>'+fmtPct(br.tB.attain,1)+'</b> ('+relChg(br.tB.attain,br.tA.attain)+'). '+
      (drags.length?'Biggest drags by '+esc(anLabel(d).toLowerCase())+': '+drags.map(function(s){return '<b>'+esc(s.key)+'</b> '+anPP(s.total)+' ('+(Math.abs(s.perf)>=Math.abs(s.mix)?'own attainment '+rateChg(s.b.attain,s.a.attain,0):'volume mix')+')';}).join("; ")+'. ':'Nothing pulled attainment down. ')+
      (lifts.length?'Offsetting: '+lifts.map(function(s){return esc(s.key)+' '+anPP(s.total);}).join(", ")+'. ':'')+(drops.length?'Sizes whose fulfillment fell most: '+drops.map(function(x){return '<b>'+esc(x.s.key)+'</b> '+rateChg(x.s.b.fulfil,x.s.a.fulfil,0);}).join("; ")+'.':''):"Not enough Daily FC in both periods to compare.";
    ans.by=anLabel(d)+" (period B)";ans.ms=["attain","fulfil","f","a","short"];ans.rows=br.segs.slice().sort(function(x,y){return x.total-y.total;}).map(function(s){return {l:s.key,m:s.b,x:s.total};});ans.xl="Attainment contribution";
    ans.chart=br.ok?{type:"bar",labels:ans.rows.slice(0,10).map(function(x){return x.l;}),vals:ans.rows.slice(0,10).map(function(x){return Math.round(x.x*1000)/10;}),unit:"%",signed:true}:null;
    ans.link=true;S.an.cmp={preset:"custom",a:a,b:b,d:d==="bp"||d==="sku"?"ch":d};ans.notes.push("periods compared: A "+dLabel(a[0])+" – "+dLabel(a[1])+", B "+dLabel(b[0])+" – "+dLabel(b[1])+" (date slicer unchanged)");
    return ans;}
  if(r.from!==undefined){S.f.from=r.from;S.f.to=r.to;ans.applied.push(r.from?"dates "+dLabel(r.from)+" – "+dLabel(r.to):"all dates");}
  var sl=slice(),tot=agg(sl.rows),ms=r.ms.length?r.ms:["fulfil","attain","fcacc","a","f"],m0=ms[0],rows;
  if(r.by==="d")rows=groupBy(sl.rows,["d"]).sort(function(a,b){return a.d<b.d?-1:1;}).map(function(g){return {l:dLabel(g.d),m:g.m};});
  else if(r.by)rows=anGroup(sl.rows,r.by).filter(function(g){return !(r.by==="bp"&&g.key==="(none)");}).map(function(g){return {l:g.key,m:g.m};});
  else rows=[{l:"Total",m:tot}];
  if(r.by&&r.by!=="d"&&r.by!=="wk")rows.sort(function(a,b){var o=orderFor(r.by==="ps"?"s":r.by);return o(a.l)-o(b.l)||String(a.l).localeCompare(String(b.l));});
  if(r.by==="wk")rows.sort(function(a,b){return a.l<b.l?-1:1;});
  if(r.intent==="top"){var worst=/bottom|worst|lowest/.test(r.dir),minF=tot.f*0.002;rows=rows.filter(function(x){return x.m[m0]!=null&&(!ASK_PCT[m0]||x.m.f>minF||m0==="fcacc");});
    rows.sort(function(a,b){var va=a.m[m0],vb=b.m[m0];if(m0==="short")return va-vb;return worst?va-vb:vb-va;});rows=rows.slice(0,r.n);}
  else if((r.by==="bp"||r.by==="sku")&&rows.length>25){rows=rows.sort(function(a,b){return (b.m.a+b.m.f)-(a.m.a+a.m.f);}).slice(0,25);ans.notes.push("the 25 largest by volume");}
  ans.ms=ms;ans.rows=rows;ans.by=r.by?anLabel(r.by==="d"?"d":r.by):"";if(r.by==="d")ans.by="Date";
  var fv=function(m,k){return ASK_PCT[k]?fmtPct(m[k],1):fmtKg(m[k])+" KG";},scope=ans.applied.length?" for "+esc(ans.applied.join(", ")):"";
  if(!r.by)ans.summary=ms.map(function(k){return ASK_ML[k]+" <b>"+fv(tot,k)+"</b>";}).join(", ")+scope+".";
  else if(rows.length){var v=rows.filter(function(x){return x.m[m0]!=null;}).slice().sort(function(a,b){return a.m[m0]-b.m[m0];}),lo=v[0],hi=v[v.length-1],hb=m0!=="short"&&m0!=="over"&&m0!=="bias";
    ans.summary=(r.intent==="top"?r.dir.charAt(0).toUpperCase()+r.dir.slice(1)+" "+rows.length+" "+esc(ans.by.toLowerCase())+" by "+ASK_ML[m0].toLowerCase():ASK_ML[m0]+" by "+esc(ans.by.toLowerCase()))+scope+". "+
      (v.length>1&&r.by!=="d"&&r.by!=="wk"?(hb?"Highest":"Largest")+": <b>"+esc(hb?hi.l:lo.l)+"</b> "+fv(hb?hi.m:lo.m,m0)+"; "+(hb?"lowest":"smallest")+": <b>"+esc(hb?lo.l:hi.l)+"</b> "+fv(hb?lo.m:hi.m,m0)+". ":"")+"Overall "+ASK_ML[m0].toLowerCase()+" "+fv(tot,m0)+".";}
  else ans.summary="No data for this selection.";
  if(rows.length>1){var cr=rows.slice(0,20);ans.chart={type:r.by==="d"||r.by==="wk"?"line":"bar",labels:cr.map(function(x){return x.l;}),vals:cr.map(function(x){var v=x.m[m0];return v==null?null:ASK_PCT[m0]?Math.round(v*1000)/10:Math.round(v);}),unit:ASK_PCT[m0]?"%":"KG",signed:m0==="short"||m0==="bias",label:ASK_ML[m0]};}
  return ans;}
function askCard(a,i){var head='<tr><th>'+esc(a.by||"")+'</th>'+a.ms.map(function(k){return '<th>'+ASK_ML[k]+'</th>';}).join("")+(a.xl?'<th>'+esc(a.xl)+'</th>':'')+'</tr>';
  var rows=a.rows.map(function(x){return '<tr><td style="text-align:left">'+esc(x.l)+'</td>'+a.ms.map(function(k){var v=x.m[k];return '<td>'+(ASK_PCT[k]?cfCell(v):k==="short"&&v?'<span style="color:var(--bad)">'+fmtKg(v)+'</span>':fmtKg(v))+'</td>';}).join("")+(a.xl?'<td>'+anPP(x.x)+'</td>':'')+'</tr>';}).join("");
  return visual(12,"“"+a.q+"”","",'<div class="vnote" style="margin-top:0">'+(a.applied.length?"Slicers set: "+esc(a.applied.join(" · ")):"No new filters recognised — current slicers kept")+(a.notes.length?" · "+esc(a.notes.join("; ")):"")+(a.link?' · <a href="#" data-asklink>Open in Period comparison</a>':'')+'</div><p class="asksum">'+a.summary+'</p>'+
    (a.chart?canvas("askc"+i,"short"):"")+'<div class="tblwrap" style="max-height:320px"><table class="mx"><thead>'+head+'</thead><tbody>'+rows+'</tbody></table></div>',"",a.chart?["askc"+i]:null);}
function anAsk(body){
  var hist=lsGet("of_ask_hist",[]),chs=uniq(S.rows.map(function(r){return r.ch;})).filter(function(c){return KSA_CHANNELS.indexOf(c)>=0;});
  var sug=["fulfillment by channel last week","top 5 sizes by shortfall","why did fulfillment drop this week","attainment trend by week","worst 5 customers by fulfillment mtd","fc accuracy by category"];
  if(chs.length>=2)sug.splice(2,0,"compare "+chs[0]+" vs "+chs[chs.length>2?2:1]);if(S.rows.some(function(r){return r.c==="Frozen"&&r.p==="Orvex";}))sug.splice(1,0,"fulfillment by size for frozen orvex");
  imUsed().slice(0,2).forEach(function(a){sug.push("fulfillment by "+a.label.toLowerCase());});
  body.innerHTML='<div class="grid">'+visual(12,"Ask data","",'<div class="askbar"><input id="askQ" type="search" placeholder="Ask about fulfillment, attainment, FC accuracy… e.g. top 5 sizes by shortfall" aria-label="Ask a question"><button class="btn pri" id="askGo" type="button">Ask</button>'+(S.an.ask.length?'<button class="btn" id="askClr" type="button">Clear answers</button>':'')+'</div>'+
    '<div class="asksug"><span class="vnote" style="margin:0">Try:</span>'+sug.map(function(s){return '<button type="button" class="pill askchip" data-ask="'+esc(s)+'">'+esc(s)+'</button>';}).join("")+'</div>'+
    (hist.length?'<div class="asksug"><span class="vnote" style="margin:0">Recent:</span>'+hist.slice(0,8).map(function(s){return '<button type="button" class="pill askchip" data-ask="'+esc(s)+'">'+esc(s)+'</button>';}).join("")+'</div>':''),
    note("Matched on this computer against measures, slicer values (including item-master attributes) and time phrases — no AI and no network. Each answer sets the slicers it recognised, so every page follows."))+
    (S.an.ask.length?S.an.ask.map(askCard).join(""):visual(12,"Answers","",emptyBox(S.rows.length?"Answers appear here, newest first.":"Load data first."),""))+'</div>';
  S.an.ask.forEach(function(a,i){if(!a.chart)return;var c=a.chart,t=theme();mk("askc"+i,{type:c.type,data:{labels:c.labels,datasets:[{label:c.label||"Value",data:c.vals,borderColor:t.disp,
    backgroundColor:c.type==="bar"?c.vals.map(function(v){return c.signed?(v<0?t.bad:t.good):c.unit==="%"?(cfClass(v==null?null:v/100)==="g"?t.good:cfClass(v==null?null:v/100)==="a"?t.warn:t.bad):t.disp;}):t.disp}]},
    options:baseOpts({id:"askc"+i,pct:c.unit!=="KG",legend:false,horizontal:c.type==="bar"&&c.labels.some(function(l){return String(l).length>12;})})});});
  function go(q){q=(q||"").trim();if(!q||!S.rows.length)return;var h=lsGet("of_ask_hist",[]).filter(function(x){return x!==q;});h.unshift(q);lsSet("of_ask_hist",h.slice(0,15));
    S.an.ask=[askRun(q)].concat(S.an.ask).slice(0,8);audit("Ask data",q);renderSlicers();renderPage();window.scrollTo(0,0);var s=scrEl();if(!scrIsWin(s))s.scrollTo(0,0);}
  document.getElementById("askQ").addEventListener("keydown",function(e){if(e.key==="Enter")go(e.target.value);});
  document.getElementById("askGo").addEventListener("click",function(){go(document.getElementById("askQ").value);});
  var cl=document.getElementById("askClr");if(cl)cl.addEventListener("click",function(){S.an.ask=[];renderPage();});
  body.querySelectorAll("[data-ask]").forEach(function(b){b.addEventListener("click",function(){go(b.getAttribute("data-ask"));});});
  body.querySelectorAll("[data-asklink]").forEach(function(b){b.addEventListener("click",function(e){e.preventDefault();S.an.tab="compare";renderPage();});});
}
