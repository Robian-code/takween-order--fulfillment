/* ================= Fulfillment 360° — the fulfilment deck (day to day and month to date) and motion =================
   The 360° page gets a switch: Analysis (the root-cause page) | Deck. The deck is a slide-by-slide brief on the same
   matching (rcSlice), for the latest day with a Daily FC up to the end of the selected dates and the month to date.
   Slides (Slides… picks which ones and their order; the choice is kept in this browser). The main failures come first:
     standard  Title · Main failures — what to fix first · Orvex fresh — quality changes · Orvex frozen — late and not
               delivered · Lumora — sizes ordered and sent · Month to date · Day to day · The day · Product and
               category · Customers (+ Calendar heat, standard in Dune)
     optional  Week by week · By channel · By depot · Sizes that missed · SKUs that missed · Substitutions (quality and
               size) · Late dispatch — how late · Floor Balance / Off-Forecast Order (dispatch not on the Daily FC)
   Every slide is laid out once at 1600 × 900 inside one scaler (.dk-scaler) that fits the page or the screen; slide
   transitions move only the slide's inner layer (a fade and a 16 px slide), so they never fight the scaling. Below
   720 px the slides reflow instead. Present uses the Fullscreen API, or a full-window overlay where that is blocked
   (iframes, OneDrive / Teams previews); controls and a small translucent presenter dot hide when the mouse is idle.
   Export (69_rcdeckx.js): PDF, PowerPoint (each slide at 1920 × 1080) and Excel (the figures behind each slide).
   Motion (after Emil Kowalski's and LottieFiles' motion guidance): ease-out entrances under 300 ms with a 45 ms stagger
   on the 360° page, numbers that count up, bars that grow, rings that fill. Entrances fade to each element's own
   opacity. Nothing moves with prefers-reduced-motion, and every capture shows the finished state.                */
var MO_OUT="cubic-bezier(0.23, 1, 0.32, 1)",MO_CH={rcBar:1,rcFlow:1,rcFullOrvex:1,rcFullLumora:1};
function moOK(){return !reducedMotion()&&!(typeof DK!=="undefined"&&DK.exporting);}
function moAnim(step){if(!moOK())return false;step=step==null?22:step;return {duration:620,easing:"easeOutQuart",delay:function(c){return c.type==="data"&&c.mode==="default"?Math.min(c.dataIndex*step,380)+(c.datasetIndex||0)*40:0;}};}
var _mkMO=mk;mk=function(id,cfg,target){if(cfg&&cfg.options&&(MO_CH[id]||/^dk/.test(id||""))){cfg.options.animation=moAnim();if(/^dk/.test(id||""))cfg.options.devicePixelRatio=Math.max(2,window.devicePixelRatio||1);}return _mkMO(id,cfg,target);};
/* entrance: fade + 8 px rise, staggered (capped so long lists never wait) */
function moStagger(nodes){if(!moOK())return;Array.prototype.forEach.call(nodes,function(n,i){n.classList.remove("mo-in");void n.offsetWidth;n.style.setProperty("--i",Math.min(i,8));n.classList.add("mo-in");});}
/* numbers count up once, then show the exact original text */
function moCount(root,sel){if(!moOK())return;root.querySelectorAll(sel).forEach(function(el){var w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,null),n,L=[];while((n=w.nextNode()))L.push(n);
  L.forEach(function(t){var orig=t.nodeValue,m=orig.match(/^(\D*?)(-?)([\d,]*\.?\d+)(.*)$/);if(!m)return;var target=parseFloat(m[3].replace(/,/g,""));if(!isFinite(target)||target===0)return;
    var dec=(m[3].split(".")[1]||"").length,comma=m[3].indexOf(",")>=0,t0=performance.now(),D=600;
    (function f(now){var k=Math.min(1,(now-t0)/D),e=1-Math.pow(1-k,3),v=target*e,s=comma?v.toLocaleString("en-US",{minimumFractionDigits:dec,maximumFractionDigits:dec}):v.toFixed(dec);
      t.nodeValue=k<1?m[1]+m[2]+s+m[4]:orig;if(k<1)requestAnimationFrame(f);})(t0);});});}
/* the 360° analysis page: staggered cards, counting KPIs, growing charts, filtered lines fading in */
function rcMotion(el){moStagger(el.querySelectorAll(".kpis .kpi"));moStagger(el.querySelectorAll(".grid > section.v"));moStagger(el.querySelectorAll(".rcb"));moCount(el,".kpis .kpi .val");}
var _rcFocusMO=rcFocus;rcFocus=function(el,cause){_rcFocusMO(el,cause);moStagger([].slice.call(el.querySelectorAll("table.rc-lines tbody tr")).filter(function(r){return r.style.display!=="none";}).slice(0,12));};

/* ---------- deck data ---------- */
var DK_G=[["ok","On time, in full",["exact","pack"]],["chg","Sent, but changed",["quality","size","cat"]],["time","Dispatched late",["late"]],["miss","Backlog / Not dispatched",["short","none"]]];
function dkCol(){var t=theme();return {ok:t.good,chg:"#D9A441",time:"#7A5BB0",miss:t.bad};}
function dkGrp(by){var o={};DK_G.forEach(function(g){o[g[0]]=g[2].reduce(function(a,k){return a+(by[k]||0);},0);});return o;}
// "yesterday" = the last day with dispatch loaded (MTD loaded on the 25th runs to the 24th); a Daily FC uploaded ahead does not move it
function dkAsOf(sl,base){base=base||filterRows(Object.assign({},S.f,{from:"",to:""}));
  var lastLoaded=base.reduce(function(m,r){return r.k==="a"&&r.a>0&&r.d<=sl.to&&r.d>m?r.d:m;},""),fd=uniq(base.filter(function(r){return r.k==="f"&&r.f>0&&r.d<=sl.to&&(!lastLoaded||r.d<=lastLoaded);}).map(function(r){return r.d;})).sort();return fd[fd.length-1]||null;}
function dkData(sl){var base=filterRows(Object.assign({},S.f,{from:"",to:""})),asOf=dkAsOf(sl,base);if(!asOf)return null;
  var ms=asOf.slice(0,8)+"01",R=rcSlice({from:ms,to:asOf}),days={},order=[];
  R.lines.forEach(function(f){var d=days[f.d];if(!d){d=days[f.d]={d:f.d,f:0,by:{},lines:[]};order.push(f.d);}d.f+=f.f;d.lines.push(f);f.al.forEach(function(a){d.by[a.cause]=(d.by[a.cause]||0)+a.kg;});});
  order.sort();var D=order.map(function(k){var d=days[k];d.g=dkGrp(d.by);d.otif=d.f?d.g.ok/d.f:null;var fl=RC_C.filter(function(c){return c[2]!=="ok";}).map(function(c){return c[0];}).filter(function(c){return d.by[c]>0.5;}).sort(function(a,b){return d.by[b]-d.by[a];});d.top=fl[0]||"";return d;});
  var today=days[asOf]||{d:asOf,f:0,by:{},lines:[],g:dkGrp({}),otif:null},prev=D.length>1?D[D.length-2]:null;
  today.over=sum(R.overLines.filter(function(x){return x.d===asOf;}),function(x){return x.left;});
  var lastA=base.reduce(function(m,r){return r.k==="a"&&r.a>0&&r.d>m?r.d:m;},"");today.open=lastA<=asOf;
  var run=[],cf=0,co=0;D.forEach(function(d){cf+=d.f;co+=d.g.ok;run.push(cf?co/cf:null);});
  return {asOf:asOf,ms:ms,R:R,days:D,today:today,prev:prev,run:run,g:dkGrp(R.by),month:new Date(asOf+"T00:00:00").toLocaleDateString("en-GB",{month:"long",year:"numeric"})};}
function dkFails(by){return RC_C.filter(function(c){return c[2]!=="ok";}).map(function(c){return c[0];}).filter(function(k){return (by[k]||0)>0.5;}).sort(function(a,b){return by[b]-by[a];});}
function dkPP(a,b){return a==null||b==null?"":relChg(a,b);} // the relative change of a rate; the text beside it names the earlier rate (v1.32)
function dkCustRows(lines){var c={};lines.forEach(function(f){var x=c[f.bp]||(c[f.bp]={bp:f.bp,f:0,by:{}});x.f+=f.f;f.al.forEach(function(a){x.by[a.cause]=(x.by[a.cause]||0)+a.kg;});});
  return Object.keys(c).map(function(k){var x=c[k];x.g=dkGrp(x.by);x.fail=x.f-x.g.ok;x.top=dkFails(x.by)[0]||"";return x;}).filter(function(x){return x.fail>0.5;}).sort(function(a,b){return b.fail-a.fail;});}
function dkPCRows(lines){var c={};lines.forEach(function(f){var k=f.p+"|"+f.c,x=c[k]||(c[k]={p:f.p,c:f.c,f:0,by:{}});x.f+=f.f;f.al.forEach(function(a){x.by[a.cause]=(x.by[a.cause]||0)+a.kg;});});
  return Object.keys(c).map(function(k){var x=c[k];x.g=dkGrp(x.by);x.otif=x.f?x.g.ok/x.f:null;x.top=dkFails(x.by)[0]||"";return x;}).sort(function(a,b){return a.p<b.p?-1:a.p>b.p?1:a.c<b.c?-1:1;});}
function dkCf(v){var B=bands();return v==null?"—":'<span class="cf '+(v>=B.good?"g":v>=B.warn?"a":"r")+'">'+fmtPct(v,1)+'</span>';}
function dkRing(v,label,sub){var B=bands(),r=52,C=2*Math.PI*r,p=Math.max(0,Math.min(1,v||0)),cls=v==null?"":v>=B.good?"g":v>=B.warn?"a":"r";
  return '<div class="dk-ring dk-anim"><svg viewBox="0 0 128 128" role="img" aria-label="'+esc(label+" "+fmtPct(v,1))+'"><circle class="trk" cx="64" cy="64" r="'+r+'"/><circle class="arc '+cls+'" cx="64" cy="64" r="'+r+'" stroke-dasharray="'+C.toFixed(2)+'" data-off="'+(C*(1-p)).toFixed(2)+'" style="stroke-dashoffset:'+(moOK()?C.toFixed(2):(C*(1-p)).toFixed(2))+'"/></svg>'+
    '<div class="dk-ring-v"><b class="dk-num">'+fmtPct(v,1)+'</b><span>'+esc(label)+'</span></div><div class="dk-ring-s">'+esc(sub||"")+'</div></div>';}
function dkKpi(label,val,sub){return '<div class="dk-kpi dk-anim"><div class="dk-kk">'+esc(label)+'</div><div class="dk-kv dk-num">'+val+'</div><div class="dk-ks">'+(sub||"")+'</div></div>';}

/* ---------- slides ---------- */
function dkGroup(lines,keyFn,meta){var c={},o=[];lines.forEach(function(f){var k=keyFn(f),x=c[k];if(!x){x=c[k]={k:k,f:0,by:{}};if(meta)meta(x,f);o.push(x);}x.f+=f.f;f.al.forEach(function(a){x.by[a.cause]=(x.by[a.cause]||0)+a.kg;});});
  return o.map(function(x){x.g=dkGrp(x.by);x.fail=x.f-x.g.ok;x.otif=x.f?x.g.ok/x.f:null;x.top=dkFails(x.by)[0]||"";return x;});}
function dkOtifF(v,oc,kc){oc=oc||"B";kc=kc||"C";return {f:'IF('+oc+'{r}=0,"",'+kc+'{r}/'+oc+'{r})',v:v==null?"":v};}
function dkGrpRow(x,oc,kc){return [x.f,x.g.ok,x.g.chg,x.g.time,x.g.miss,dkOtifF(x.otif,oc,kc),x.top?RC_LBL[x.top]:""];}
var DK_GRP_HEAD=["Ordered KG","On time in full KG","Sent, but changed KG","Dispatched late KG","Backlog / Not dispatched KG","On time in full %","Largest failure"];
function dkTbl(head,rows,cls){return '<div class="tblwrap dk-anim"><table class="mx '+(cls||"")+'"><thead><tr>'+head.map(function(h,i){return '<th'+(i===0||/customer|product|category|size|sku|cause|kind|failure|ordered →|sent|channel|depot|week|day/i.test(h)&&!/KG|%/.test(h)?' style="text-align:left"':'')+'>'+esc(h)+'</th>';}).join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';}
function dkStack100(id,labels,G,onClick){var col=dkCol(),o=baseOpts({id:id,stacked:true,pct:true,legend:true});o.scales.y.max=100;
  o.plugins.tooltip.callbacks.label=function(c){var d=G[c.dataIndex],g=DK_G[c.datasetIndex];return " "+g[1]+": "+fmtPct(d.f?d.g[g[0]]/d.f:null,1)+" · "+fmtKg(d.g[g[0]])+" KG";};
  o.plugins.tooltip.callbacks.footer=function(items){var d=G[items[0].dataIndex];return "Ordered "+fmtKg(d.f)+" KG"+(d.top?" · largest failure: "+RC_LBL[d.top]:"");};
  o.plugins.datalabels.anchor="end";o.plugins.datalabels.align="start";o.plugins.datalabels.formatter=function(v){return Math.round(v)+"%";};
  if(onClick)o.onClick=function(evt,els){if(els.length)onClick(G[els[0].index]);};
  mk(id,{type:"bar",data:{labels:labels,datasets:DK_G.map(function(g){return {label:g[1],data:G.map(function(d){return d.f?Math.round(d.g[g[0]]/d.f*1000)/10:0;}),backgroundColor:col[g[0]],borderColor:css("--card")||"#fff",borderWidth:{top:1,bottom:0,left:0,right:0},maxBarThickness:34};})},options:o});}
function dkStackFail(id,labels,G,onClick){var col=dkCol(),o=baseOpts({id:id,horizontal:true,stacked:true,legend:true});o.indexAxis="y";
  o.plugins.tooltip.callbacks.label=function(c){var x=G[c.dataIndex],g=DK_G[c.datasetIndex+1];return " "+g[1]+": "+fmtKg(x.g[g[0]])+" KG";};
  o.plugins.tooltip.callbacks.footer=function(items){var x=G[items[0].dataIndex];return "Ordered "+fmtKg(x.f)+" KG · on time in full "+fmtPct(x.otif,1);};
  
  if(onClick)o.onClick=function(evt,els){if(els.length)onClick(G[els[0].index]);};
  mk(id,{type:"bar",data:{labels:labels,datasets:DK_G.slice(1).map(function(g){return {label:g[1],data:G.map(function(x){return Math.round(x.g[g[0]]);}),backgroundColor:col[g[0]],maxBarThickness:24};})},options:o});}
function dkCut(s,n){s=String(s);return s.length>n?s.slice(0,n-1)+"…":s;}
/* one slide per dimension (channel, depot): the day against month to date */
function dkDimSlide(X,key,label,field,noun){var R=X.R,T=X.today,t=theme(),dl=dLabel(X.asOf),kf=function(f){return f[field]||"(none)";},M=dkGroup(R.lines,kf).sort(function(a,b){return b.f-a.f;}),dd={};
  dkGroup(T.lines,kf).forEach(function(x){dd[x.k]=x;});var w=M.filter(function(x){return x.f>0.02*R.f;}).slice().sort(function(a,b){return a.otif-b.otif;})[0],id="dk"+key,top=M.slice(0,10);
  return {key:key,label:label,def:false,title:"By "+noun+(w?": "+w.k+" is weakest this month at "+fmtPct(w.otif,1):""),
    html:function(){return dkTbl([noun.charAt(0).toUpperCase()+noun.slice(1),dl+" ordered",dl+" on time, in full","MTD ordered","MTD on time, in full","Changed","Late","Backlog / Not dispatched","Largest MTD failure"],top.map(function(x){var d=dd[x.k];
        return '<tr><td style="text-align:left">'+esc(x.k)+'</td><td>'+(d?fmtKg(d.f):"—")+'</td><td>'+(d?dkCf(d.otif):"—")+'</td><td>'+fmtKg(x.f)+'</td><td>'+dkCf(x.otif)+'</td><td>'+fmtPct(x.g.chg/x.f,1)+'</td><td>'+fmtPct(x.g.time/x.f,1)+'</td><td>'+fmtPct(x.g.miss/x.f,1)+'</td><td style="text-align:left">'+(x.top?'<span class="rc-dot '+rcCls(x.top)+'"></span>'+esc(RC_LBL[x.top]):"—")+'</td></tr>';}))+
      '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%"><div class="dk-h">On time in full — '+esc(dl)+' against month to date</div>'+canvas(id)+'</div></div>';},
    draw:function(){var o=baseOpts({id:id,pct:true,legend:true});o.scales.y.max=100;o.plugins.datalabels.formatter=function(v){return Math.round(v)+"%";};o.plugins.tooltip.callbacks.label=function(c){return " "+c.dataset.label+": "+c.raw+"%";};
      mk(id,{type:"bar",data:{labels:top.map(function(x){return dkCut(x.k,24);}),datasets:[{label:dl,data:top.map(function(x){return dd[x.k]?pctv(dd[x.k].otif):null;}),backgroundColor:t.dfc||t.sub,borderRadius:3,maxBarThickness:34},{label:"Month to date",data:top.map(function(x){return pctv(x.otif);}),backgroundColor:t.good,borderRadius:3,maxBarThickness:34}]},options:o});},
    data:function(){return [{name:"By "+noun+" — month to date",head:[noun.charAt(0).toUpperCase()+noun.slice(1)].concat(DK_GRP_HEAD),rows:M.map(function(x){return [x.k].concat(dkGrpRow(x));})},
      {name:"By "+noun+" — "+dl,head:[noun.charAt(0).toUpperCase()+noun.slice(1)].concat(DK_GRP_HEAD),rows:M.filter(function(x){return dd[x.k];}).map(function(x){return [x.k].concat(dkGrpRow(dd[x.k]));})}];}};}
/* the ten groups (sizes, SKUs) that missed most KG this month */
function dkTopSlide(X,o){var R=X.R,G=dkGroup(R.lines,o.keyFn,o.meta).filter(function(x){return x.fail>0.5;}).sort(function(a,b){return b.fail-a.fail;}),top=G.slice(0,10),id="dk"+o.key,failT=R.f-X.g.ok,sh=failT?sum(top,function(x){return x.fail;})/failT:0;
  return {key:o.key,label:o.label,def:false,title:top.length?o.title(top,sh):"Nothing missed this month",
    html:function(){return top.length?'<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 58%">'+canvas(id,"tall")+'</div><div class="dk-side dk-anim" style="flex:1 1 38%">'+
      dkTbl([o.head,"Ordered","Missed","On time, in full","Main cause"],top.map(function(x){return '<tr><td style="text-align:left">'+esc(o.lbl(x))+'</td><td>'+fmtKg(x.f)+'</td><td>'+fmtKg(x.fail)+'</td><td>'+dkCf(x.otif)+'</td><td style="text-align:left"><span class="rc-dot '+rcCls(x.top)+'"></span>'+esc(RC_LBL[x.top]||"")+'</td></tr>';}))+'</div></div>':emptyBox("Nothing missed.");},
    draw:function(){if(top.length)dkStackFail(id,top.map(function(x){return dkCut(o.lbl(x),30);}),top,o.click);},
    data:function(){return [{name:o.label+" — month to date",head:o.cols.concat(DK_GRP_HEAD.slice(0,5)).concat(["Missed KG","On time in full %","Largest failure"]),rows:G.slice(0,200).map(function(x){return o.vals(x).concat([x.f,x.g.ok,x.g.chg,x.g.time,x.g.miss,x.fail,x.otif==null?"":x.otif,x.top?RC_LBL[x.top]:""]);})}];}};}

/* ---------- focus slides: fresh orvex quality, frozen orvex timing, Lumora sizes ---------- */
function dkMx(o){/* o: rows, cols, kg(r,c), nd(r), tot(r), diag(r,c), rl, cl */
  return '<div class="tblwrap dk-anim"><table class="mx dk-mx"><thead><tr><th style="text-align:left">'+esc(o.corner)+'</th>'+o.cols.map(function(c){return '<th>'+esc(o.cl?o.cl(c):c)+'</th>';}).join("")+'<th>Backlog / Not dispatched</th><th>Ordered</th></tr></thead><tbody>'+
    o.rows.map(function(r){var T=o.tot(r);return '<tr><th style="text-align:left">'+esc(o.rl?o.rl(r):r)+'</th>'+o.cols.map(function(c){var v=o.kg(r,c)||0,cls=v<0.5?"":o.diag(r,c)?"dk-diag":"dk-off";return '<td class="'+cls+'">'+(v<0.5?'<span class="dk-z">—</span>':fmtKg(v)+'<small>'+fmtPct(T?v/T:null,1)+'</small>')+'</td>';}).join("")+
      '<td class="'+((o.nd(r)||0)>=0.5?"dk-nd":"")+'">'+((o.nd(r)||0)<0.5?'<span class="dk-z">—</span>':fmtKg(o.nd(r))+'<small>'+fmtPct(T?o.nd(r)/T:null,1)+'</small>')+'</td><td><b>'+fmtKg(T)+'</b></td></tr>';}).join("")+'</tbody></table></div>';}
function dkMxData(name,o){return [{name:name+" — KG",head:[o.corner].concat(o.cols.map(function(c){return (o.cl?o.cl(c):c)+" KG";})).concat(["Backlog / Not dispatched KG","Ordered KG"]),rows:o.rows.map(function(r){return [o.rl?o.rl(r):r].concat(o.cols.map(function(c){return o.kg(r,c)||0;})).concat([o.nd(r)||0,o.tot(r)]);})},
  {name:name+" — % of what was ordered",head:[o.corner].concat(o.cols.map(function(c){return (o.cl?o.cl(c):c)+" %";})).concat(["Backlog / Not dispatched %"]),rows:o.rows.map(function(r){var T=o.tot(r)||0;return [o.rl?o.rl(r):r].concat(o.cols.map(function(c){return T?(o.kg(r,c)||0)/T:"";})).concat([T?(o.nd(r)||0)/T:""]);})}];}
/* ordered quality × quality sent, from the 360° matching (quality = item master or the grade in the description) */
function dkQual(lines){var o={F:0,qs:[],sq:[],m:{},nd:{},tot:{},chg:0,down:0,up:0,pairs:{},size:{},days:{}};
  lines.forEach(function(f){var oq=f.q||"—",z=o.size[f.s]||(o.size[f.s]={s:f.s,f:0,chg:0,pairs:{}});o.F+=f.f;z.f+=f.f;o.tot[oq]=(o.tot[oq]||0)+f.f;if(o.qs.indexOf(oq)<0)o.qs.push(oq);
    f.al.forEach(function(a){if(a.cause==="short"||a.cause==="none"){o.nd[oq]=(o.nd[oq]||0)+a.kg;return;}var sq=a.q||f.q||"—";if(o.sq.indexOf(sq)<0)o.sq.push(sq);(o.m[oq]=o.m[oq]||{})[sq]=(o.m[oq][sq]||0)+a.kg;
      if(a.cause==="quality"){var pk=oq+" → "+sq;o.chg+=a.kg;if(sq>oq)o.down+=a.kg;else o.up+=a.kg;o.pairs[pk]=(o.pairs[pk]||0)+a.kg;z.chg+=a.kg;z.pairs[pk]=(z.pairs[pk]||0)+a.kg;var d=o.days[f.d]||(o.days[f.d]={});d[pk]=(d[pk]||0)+a.kg;}});});
  o.qs.sort();o.sq.sort();o.pk=Object.keys(o.pairs).sort(function(a,b){return o.pairs[b]-o.pairs[a];});return o;}
function dkTopPair(pairs){var k=Object.keys(pairs).sort(function(a,b){return pairs[b]-pairs[a];})[0];return k?k+" ("+fmtKg(pairs[k])+")":"—";}
function dkSlideShQ(X){var R=X.R,T=X.today,dl=dLabel(X.asOf),D=X.days,isF=function(f){return f.p==="Orvex"&&f.c==="Fresh";},Q=dkQual(R.lines.filter(isF)),QT=dkQual(T.lines.filter(isF)),pal=["#B7791F","#D9A441","#8C7F68","#7A5BB0","#6FA35A","#A63A2B","#0089A8","#B05A22"];
  var sizes=sortVals("s",Object.keys(Q.size)).map(function(s){return Q.size[s];}),chgS=sizes.filter(function(z){return z.chg>0.5;}).sort(function(a,b){return b.chg-a.chg;});
  var mo={corner:"Ordered ↓ · sent →",rows:Q.qs,cols:Q.sq,rl:function(q){return q+" quality";},cl:function(q){return q;},kg:function(r,c){return (Q.m[r]||{})[c];},nd:function(r){return Q.nd[r];},tot:function(r){return Q.tot[r];},diag:function(r,c){return r===c;}};
  return {key:"shq",label:"Orvex fresh — quality changes",def:true,
    title:!Q.F?"No fresh orvex on the Daily FC this month":Q.chg>0.5?"Orvex fresh: "+fmtKg(Q.chg)+" KG ("+fmtPct(Q.chg/Q.F,1)+") went out in another quality this month — "+fmtKg(Q.down)+" KG downgraded, "+fmtKg(Q.up)+" KG upgraded":"Orvex fresh: every KG sent went out in the quality ordered this month",
    html:function(){if(!Q.F)return emptyBox("No fresh orvex on the Daily FC this month.");
      return '<div class="dk-kpis">'+dkKpi("Fresh orvex ordered",fmtKg(Q.F)+" KG","month to date")+dkKpi("Quality changed",fmtPct(Q.chg/Q.F,1),fmtKg(Q.chg)+" KG, same size, same day")+dkKpi("Downgraded",fmtPct(Q.down/Q.F,1),fmtKg(Q.down)+" KG (e.g. A → B or C)")+dkKpi("Upgraded",fmtPct(Q.up/Q.F,1),fmtKg(Q.up)+" KG (e.g. B or C → A)")+
        dkKpi(dl+" changed",fmtPct(QT.F?QT.chg/QT.F:null,1),fmtKg(QT.chg)+" KG of "+fmtKg(QT.F)+" KG")+'</div>'+
        '<div class="dk-row"><div class="dk-side dk-anim" style="flex:1 1 46%"><div class="dk-h">Ordered quality → quality sent, month to date (KG and % of what was ordered)</div>'+dkMx(mo)+
          '<div class="dk-h" style="margin-top:12px">Sizes with quality changes</div>'+(chgS.length?dkTbl(["HO/WR Size","Ordered","Changed","% of the size","Main change"],chgS.slice(0,6).map(function(z){return '<tr><td style="text-align:left">'+esc(z.s)+'</td><td>'+fmtKg(z.f)+'</td><td>'+fmtKg(z.chg)+'</td><td>'+fmtPct(z.chg/z.f,1)+'</td><td style="text-align:left">'+esc(dkTopPair(z.pairs))+'</td></tr>';})):'<div class="vnote">No size had a quality change.</div>')+'</div>'+
        '<div class="dk-chart dk-anim" style="flex:1 1 50%"><div class="dk-h">KG sent in another quality, day by day</div>'+(Q.chg>0.5?canvas("dkShQ","tall"):emptyBox("No quality changes this month."+(Q.qs.length===1&&Q.qs[0]==="—"?" No quality is known for these items: load an item master with a Quality column, or keep the grade letter in the description.":"")))+'</div></div>';},
    draw:function(){if(Q.chg<0.5)return;var o=baseOpts({id:"dkShQ",stacked:true,legend:true});o.plugins.tooltip.callbacks.footer=function(items){var d=D[items[0].dataIndex],fo=sum(d.lines.filter(isF),function(f){return f.f;}),c=0;Q.pk.forEach(function(k){c+=(Q.days[d.d]||{})[k]||0;});return "Changed "+fmtKg(c)+" KG of "+fmtKg(fo)+" KG fresh orvex ordered ("+fmtPct(fo?c/fo:null,1)+")";};
      mk("dkShQ",{type:"bar",data:{labels:D.map(function(d){return dLabel(d.d);}),datasets:Q.pk.slice(0,8).map(function(k,i){return {label:k,data:D.map(function(d){return Math.round((Q.days[d.d]||{})[k]||0);}),backgroundColor:pal[i%pal.length],maxBarThickness:30};})},options:o});},
    data:function(){return dkMxData("Orvex fresh — ordered quality × quality sent (MTD)",mo).concat([
      {name:"Quality changes by pair",head:["Ordered → sent","MTD KG","% of fresh orvex ordered","% of the KG changed",dl+" KG",dl+" % of fresh orvex ordered"],rows:Q.pk.map(function(k){return [k,Q.pairs[k],Q.pairs[k]/Q.F,Q.chg?Q.pairs[k]/Q.chg:"",QT.pairs[k]||0,QT.F?(QT.pairs[k]||0)/QT.F:""];})},
      {name:"By size",head:["HO/WR Size","Ordered KG","Changed KG","% of the size","Main change"],rows:sizes.map(function(z){return [z.s,z.f,z.chg,z.f?z.chg/z.f:"",dkTopPair(z.pairs)];})},
      {name:"By day",head:["Day","Fresh orvex ordered KG","Changed KG","Changed %"].concat(Q.pk.map(function(k){return k+" KG";})),rows:D.map(function(d){var fo=sum(d.lines.filter(isF),function(f){return f.f;}),c=0,pp=Q.days[d.d]||{};Q.pk.forEach(function(k){c+=pp[k]||0;});return [d.d,fo,c,fo?c/fo:""].concat(Q.pk.map(function(k){return pp[k]||0;}));})}]);}};}
/* frozen orvex: where each ordered KG went — on time, changed, late by days, short, not dispatched */
var DK_FZ=[["ok","On time, in full"],["chg","Sent, but changed"],["l1","1 day late"],["l2","2 days late"],["l3","3+ days late"],["short","Short (part not sent)"],["none","Nothing dispatched"]];
function dkFz(lines){var o={F:0,b:{},days:{},late:{},lines:0};DK_FZ.forEach(function(x){o.b[x[0]]=0;});
  lines.forEach(function(f){o.F+=f.f;o.lines++;var d=o.days[f.d]||(o.days[f.d]={d:f.d,F:0,b:{}});d.F+=f.f;
    f.al.forEach(function(a){var k=a.cause==="exact"||a.cause==="pack"?"ok":a.cause==="late"?(a.days>=3?"l3":"l"+a.days):a.cause==="short"?"short":a.cause==="none"?"none":"chg";o.b[k]+=a.kg;d.b[k]=(d.b[k]||0)+a.kg;
      if(a.cause==="late"){var L=o.late[a.days]||(o.late[a.days]={d:a.days,kg:0,lines:0});L.kg+=a.kg;L.lines++;}});});
  o.lateKg=o.b.l1+o.b.l2+o.b.l3;o.avg=o.lateKg?Object.keys(o.late).reduce(function(s,k){return s+o.late[k].d*o.late[k].kg;},0)/o.lateKg:0;return o;}
function dkSlideShFz(X){var R=X.R,T=X.today,dl=dLabel(X.asOf),D=X.days,t=theme(),isZ=function(f){return f.p==="Orvex"&&f.c==="Frozen";},Z=dkFz(R.lines.filter(isZ)),ZT=dkFz(T.lines.filter(isZ)),col={ok:t.good,chg:"#D9A441",l1:"#A48FD1",l2:"#7A5BB0",l3:"#4B3480",short:"#D9776A",none:t.bad};
  var nd=Z.b.short+Z.b.none,lateD=Object.keys(Z.late).map(function(k){return Z.late[k];}).sort(function(a,b){return a.d-b.d;});
  return {key:"shfz",label:"Orvex frozen — late and backlog",def:true,
    title:!Z.F?"No frozen orvex on the Daily FC this month":"Orvex frozen: "+fmtKg(Z.b.none)+" KG ("+fmtPct(Z.b.none/Z.F,1)+") never went out, "+fmtKg(Z.b.short)+" KG short, and "+fmtKg(Z.lateKg)+" KG ("+fmtPct(Z.lateKg/Z.F,1)+") went out late"+(Z.lateKg?", "+Z.avg.toFixed(1)+" days on average":""),
    html:function(){if(!Z.F)return emptyBox("No frozen orvex on the Daily FC this month.");
      return '<div class="dk-kpis">'+dkKpi("Frozen orvex ordered",fmtKg(Z.F)+" KG",Z.lines+" order lines · MTD")+dkKpi("On time, in full",fmtPct(Z.b.ok/Z.F,1),fmtKg(Z.b.ok)+" KG")+dkKpi("Dispatched late",fmtPct(Z.lateKg/Z.F,1),fmtKg(Z.lateKg)+" KG · "+Z.avg.toFixed(1)+" days on average")+
        dkKpi("Nothing dispatched",fmtPct(Z.b.none/Z.F,1),fmtKg(Z.b.none)+" KG")+dkKpi("Short (part not sent)",fmtPct(Z.b.short/Z.F,1),fmtKg(Z.b.short)+" KG")+dkKpi(dl+" on time, in full",fmtPct(ZT.F?ZT.b.ok/ZT.F:null,1),fmtKg(ZT.b.short+ZT.b.none)+" KG backlog / not dispatched · "+fmtKg(ZT.lateKg)+" KG late")+'</div>'+
        (T.open?'<div class="dk-note">No dispatch is loaded after '+esc(dl)+' yet: the last days cannot show late dispatch, so what is still to go out counts as backlog until the next days are loaded.</div>':'')+
        '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 60%"><div class="dk-h">Each Daily FC day: where the ordered KG went</div>'+canvas("dkShFz","tall")+'</div>'+
        '<div class="dk-side dk-anim" style="flex:1 1 36%"><div class="dk-h">Where the frozen orvex KG went</div>'+dkTbl(["Outcome","MTD KG","MTD %",dl+" KG",dl+" %"],DK_FZ.map(function(x){return '<tr><td style="text-align:left"><span class="dk-sw2" style="background:'+col[x[0]]+'"></span>'+esc(x[1])+'</td><td>'+fmtKg(Z.b[x[0]])+'</td><td>'+fmtPct(Z.b[x[0]]/Z.F,1)+'</td><td>'+fmtKg(ZT.b[x[0]])+'</td><td>'+fmtPct(ZT.F?ZT.b[x[0]]/ZT.F:null,1)+'</td></tr>';}).concat(['<tr class="tot"><td style="text-align:left">Ordered</td><td>'+fmtKg(Z.F)+'</td><td>100.0%</td><td>'+fmtKg(ZT.F)+'</td><td>'+(ZT.F?"100.0%":"—")+'</td></tr>']))+
        (lateD.length?'<div class="dk-h" style="margin-top:12px">Late, by days after the Daily FC day</div>'+dkTbl(["Days late","KG","% of ordered","Lines"],lateD.map(function(L){return '<tr><td style="text-align:left">'+L.d+' day'+(L.d===1?"":"s")+'</td><td>'+fmtKg(L.kg)+'</td><td>'+fmtPct(L.kg/Z.F,1)+'</td><td>'+L.lines+'</td></tr>';})):'')+'</div></div>';},
    draw:function(){if(!Z.F)return;var days=D.filter(function(d){return Z.days[d.d];}),o=baseOpts({id:"dkShFz",stacked:true,legend:true});
      o.plugins.tooltip.callbacks.label=function(c){var z=Z.days[days[c.dataIndex].d],k=DK_FZ[c.datasetIndex];return " "+k[1]+": "+fmtKg(z.b[k[0]]||0)+" KG · "+fmtPct(z.F?(z.b[k[0]]||0)/z.F:null,1);};
      o.plugins.tooltip.callbacks.footer=function(items){var z=Z.days[days[items[0].dataIndex].d];return "Ordered "+fmtKg(z.F)+" KG";};
      mk("dkShFz",{type:"bar",data:{labels:days.map(function(d){return dLabel(d.d);}),datasets:DK_FZ.map(function(x){return {label:x[1],data:days.map(function(d){return Math.round(Z.days[d.d].b[x[0]]||0);}),backgroundColor:col[x[0]],maxBarThickness:30};})},options:o});},
    data:function(){return [{name:"Orvex frozen — where the ordered KG went",head:["Outcome","MTD KG","MTD %",dl+" KG",dl+" %"],rows:DK_FZ.map(function(x){return [x[1],Z.b[x[0]],Z.F?Z.b[x[0]]/Z.F:"",ZT.b[x[0]],ZT.F?ZT.b[x[0]]/ZT.F:""];}).concat([["Ordered",Z.F,1,ZT.F,ZT.F?1:""]])},
      {name:"Late, by days after the Daily FC day",head:["Days late","KG","% of frozen orvex ordered","% of late KG","Lines"],rows:lateD.map(function(L){return [L.d,L.kg,L.kg/Z.F,Z.lateKg?L.kg/Z.lateKg:"",L.lines];})},
      {name:"By Daily FC day",head:["Day","Ordered KG"].concat(DK_FZ.map(function(x){return x[1]+" KG";})).concat(["On time in full %","Late %","Backlog / Not dispatched %"]),rows:D.filter(function(d){return Z.days[d.d];}).map(function(d){var z=Z.days[d.d],b=function(k){return z.b[k]||0;};return [d.d,z.F].concat(DK_FZ.map(function(x){return b(x[0]);})).concat([z.F?b("ok")/z.F:"",z.F?(b("l1")+b("l2")+b("l3"))/z.F:"",z.F?(b("short")+b("none"))/z.F:""]);})}];}};}
/* Lumora: ordered size × size sent, what replaced it, what was short */
function dkSizes(lines){var o={F:0,os:[],ss:[],m:{},tot:{},short:{},none:{},late:{},rep:{},repBy:{},inS:{},cat:{}};
  lines.forEach(function(f){var k=f.c+"|"+f.s;o.F+=f.f;if(o.os.indexOf(k)<0){o.os.push(k);o.cat[k]={c:f.c,s:f.s};}o.tot[k]=(o.tot[k]||0)+f.f;
    f.al.forEach(function(a){if(a.cause==="short"){o.short[k]=(o.short[k]||0)+a.kg;return;}if(a.cause==="none"){o.none[k]=(o.none[k]||0)+a.kg;return;}var ss=a.s||f.s;if(o.ss.indexOf(ss)<0)o.ss.push(ss);(o.m[k]=o.m[k]||{})[ss]=(o.m[k][ss]||0)+a.kg;
      if(a.cause==="late")o.late[k]=(o.late[k]||0)+a.kg;if(ss!==f.s){o.rep[k]=(o.rep[k]||0)+a.kg;(o.repBy[k]=o.repBy[k]||{})[ss]=(o.repBy[k][ss]||0)+a.kg;}else o.inS[k]=(o.inS[k]||0)+a.kg;});});
  var ci=function(c){var i=CATEGORIES.indexOf(c);return i<0?9:i;},so=sortVals("s",uniq(o.os.map(function(k){return o.cat[k].s;})));o.os.sort(function(a,b){return ci(o.cat[a].c)-ci(o.cat[b].c)||so.indexOf(o.cat[a].s)-so.indexOf(o.cat[b].s);});o.ss=sortVals("s",o.ss);
  var g=function(m){return Object.keys(m).reduce(function(s,k){return s+m[k];},0);};o.repT=g(o.rep);o.shortT=g(o.short);o.noneT=g(o.none);o.lateT=g(o.late);o.inT=g(o.inS);return o;}
function dkSlideBSize(X){var R=X.R,T=X.today,dl=dLabel(X.asOf),t=theme(),isB=function(f){return f.p==="Lumora";},Z=dkSizes(R.lines.filter(isB)),ZT=dkSizes(T.lines.filter(isB)),fresh=Z.os.filter(function(k){return Z.cat[k].c==="Fresh";}),ssF=sortVals("s",uniq([].concat.apply([],fresh.map(function(k){return Object.keys(Z.m[k]||{});}))));
  var mo={corner:"Fresh — ordered ↓ · sent →",rows:fresh,cols:ssF,rl:function(k){return Z.cat[k].s;},kg:function(r,c){return (Z.m[r]||{})[c];},nd:function(r){return (Z.short[r]||0)+(Z.none[r]||0);},tot:function(r){return Z.tot[r];},diag:function(r,c){return Z.cat[r].s===c;}};
  var by=function(m){return Object.keys(m||{}).sort(function(a,b){return m[b]-m[a];}).map(function(s){return s+" "+fmtKg(m[s]);}).join(" · ");};
  var probs=Z.os.slice().sort(function(a,b){return ((Z.rep[b]||0)+(Z.short[b]||0)+(Z.none[b]||0))-((Z.rep[a]||0)+(Z.short[a]||0)+(Z.none[a]||0));}).slice(0,5);
  return {key:"bsize",label:"Lumora — sizes ordered and sent",def:true,
    title:!Z.F?"No Lumora on the Daily FC this month":"Lumora: "+fmtPct(Z.inT/Z.F,1)+" went out in the size ordered; "+fmtKg(Z.repT)+" KG ("+fmtPct(Z.repT/Z.F,1)+") replaced by another size and "+fmtKg(Z.shortT+Z.noneT)+" KG ("+fmtPct((Z.shortT+Z.noneT)/Z.F,1)+") short",
    html:function(){if(!Z.F)return emptyBox("No Lumora on the Daily FC this month.");
      return '<div class="dk-kpis">'+dkKpi("Lumora ordered",fmtKg(Z.F)+" KG","month to date")+dkKpi("In the size ordered",fmtPct(Z.inT/Z.F,1),fmtKg(Z.inT)+" KG")+dkKpi("Replaced by another size",fmtPct(Z.repT/Z.F,1),fmtKg(Z.repT)+" KG")+dkKpi("Backlog / Not dispatched",fmtPct((Z.shortT+Z.noneT)/Z.F,1),fmtKg(Z.shortT)+" short · "+fmtKg(Z.noneT)+" none")+
        dkKpi("Of which late",fmtPct(Z.lateT/Z.F,1),fmtKg(Z.lateT)+" KG")+dkKpi(dl+" replaced",fmtPct(ZT.F?ZT.repT/ZT.F:null,1),fmtKg(ZT.shortT+ZT.noneT)+" KG short of "+fmtKg(ZT.F)+" KG")+'</div>'+
        '<div class="dk-anim" style="flex:0 1 auto;min-height:0;overflow:auto"><div class="dk-h">Fresh: ordered size → size sent, month to date (KG and % of what was ordered)</div>'+(fresh.length?dkMx(mo):'<div class="vnote">No fresh Lumora ordered.</div>')+'</div>'+
        '<div class="dk-anim" style="flex:1 1 0;min-height:0;overflow:auto"><div class="dk-h">Sizes with the most replaced or short KG</div>'+dkTbl(["Category","HO/WR Size ordered","Ordered","In size","Replaced by","Short / none"],probs.map(function(k){var T=Z.tot[k],nd=(Z.short[k]||0)+(Z.none[k]||0);return '<tr><td style="text-align:left">'+esc(Z.cat[k].c)+'</td><td style="text-align:left">'+esc(Z.cat[k].s)+'</td><td>'+fmtKg(T)+'</td><td>'+fmtPct((Z.inS[k]||0)/T,1)+'</td><td style="text-align:left" class="dk-small">'+((Z.rep[k]||0)>=0.5?esc(fmtPct(Z.rep[k]/T,1)+": "+by(Z.repBy[k])):"—")+'</td><td>'+(nd>=0.5?fmtKg(nd)+' <small class="dk-subtle">'+fmtPct(nd/T,1)+'</small>':"—")+'</td></tr>';}))+'</div>';},
    data:function(){return dkMxData("Lumora fresh — ordered size × size sent (MTD)",mo).concat([{name:"Lumora by ordered size — month to date",head:["Category","HO/WR Size ordered","Ordered KG","In the size ordered KG","In the size ordered %","Replaced KG","Replaced %","Replaced by","Short KG","Nothing dispatched KG","Backlog / Not dispatched %","Late KG","Late %"],
      rows:Z.os.map(function(k){var T=Z.tot[k],nd=(Z.short[k]||0)+(Z.none[k]||0);return [Z.cat[k].c,Z.cat[k].s,T,Z.inS[k]||0,T?(Z.inS[k]||0)/T:"",Z.rep[k]||0,T?(Z.rep[k]||0)/T:"",by(Z.repBy[k]),Z.short[k]||0,Z.none[k]||0,T?nd/T:"",Z.late[k]||0,T?(Z.late[k]||0)/T:""];})},
      {name:"Lumora by ordered size — "+dl,head:["Category","HO/WR Size ordered","Ordered KG","In the size ordered %","Replaced KG","Replaced by","Short or none KG"],rows:ZT.os.map(function(k){var T=ZT.tot[k];return [ZT.cat[k].c,ZT.cat[k].s,T,T?(ZT.inS[k]||0)/T:"",ZT.rep[k]||0,by(ZT.repBy[k]),(ZT.short[k]||0)+(ZT.none[k]||0)];})}]);}};}

/* ---------- the full picture: every KG ordered or dispatched, per product, adding up to 100 % ----------
   Base = Daily FC KG + floor balance / off-forecast order KG (dispatch not on the Daily FC), so each KG appears exactly once.     */
var DK_FULL=[["ok","Fulfilled (on time, in full)"],["qdown","Quality change — downgraded"],["qup","Quality change — upgraded"],["szup","Size change — larger size sent"],["szdn","Size change — smaller size sent"],["cat","Category change"],["late","Dispatched late"],["short","Short (part not sent)"],["none","Nothing dispatched"],["floor","Floor Balance / Off-Forecast Order"]];
function dkFullCol(){var t=theme();return {ok:t.good,qdown:"#B7791F",qup:"#6FA35A",szup:"#D9A441",szdn:"#E7C27A",cat:"#8C7F68",late:"#7A5BB0",short:"#D9776A",none:t.bad,floor:"#5B8DB8"};}
function dkFull(lines,over){var o={b:{},F:0,floor:0,base:0};DK_FULL.forEach(function(x){o.b[x[0]]=0;});
  lines.forEach(function(f){o.F+=f.f;f.al.forEach(function(a){var c=a.cause,k;
    if(c==="exact"||c==="pack")k="ok";else if(c==="quality")k=(a.q||"")>(f.q||"")?"qdown":"qup";
    else if(c==="size"){var so=sortVals("s",[f.s,a.s]);k=so[0]===f.s&&a.s!==f.s?"szup":"szdn";}
    else if(c==="cat")k="cat";else if(c==="late")k="late";else if(c==="short")k="short";else k="none";o.b[k]+=a.kg;});});
  (over||[]).forEach(function(x){o.b.floor+=x.left;});o.floor=o.b.floor;o.base=o.F+o.floor;return o;}
var DK_LEVELS=[["Overall",null],["Fresh","Fresh"],["Frozen","Frozen"],["Consumer Pack","Consumer Pack"]];
function dkFullLevels(R,p,day){var sets=[];DK_LEVELS.forEach(function(l){var L=R.lines.filter(function(f){return f.p===p&&(!l[1]||f.c===l[1])&&(!day||f.d===day);}),O=R.overLines.filter(function(x){return x.p===p&&(!l[1]||x.c===l[1])&&(!day||x.d===day);});if(L.length||O.length)sets.push({p:l[0],Z:dkFull(L,O)});});return sets;}
function dkFullTbl(sets,dayZ,dl){var col=dkFullCol(),z=function(){return '<span class="dk-z">—</span>';};
  return '<div class="tblwrap dk-anim"><table class="mx dk-full"><thead><tr><th style="text-align:left">Outcome</th>'+sets.map(function(s){return '<th>'+esc(s.p)+' KG</th><th>'+esc(s.p)+' %</th>';}).join("")+(dayZ?'<th>'+esc(dl)+' overall %</th>':'')+'</tr></thead><tbody>'+
    DK_FULL.map(function(x){return '<tr><td style="text-align:left"><span class="dk-sw2" style="background:'+col[x[0]]+'"></span>'+esc(x[1])+'</td>'+sets.map(function(s){var v=s.Z.b[x[0]];return '<td>'+(v>=0.5?fmtKg(v):z())+'</td><td>'+(v>=0.5?fmtPct(v/s.Z.base,1):z())+'</td>';}).join("")+
      (dayZ?'<td>'+(dayZ.base&&dayZ.b[x[0]]>=0.5?fmtPct(dayZ.b[x[0]]/dayZ.base,1):z())+'</td>':'')+'</tr>';}).join("")+
    '<tr class="tot"><td style="text-align:left">Total — Daily FC + floor balance / off-forecast</td>'+sets.map(function(s){return '<td>'+fmtKg(s.Z.base)+'</td><td>100.0%</td>';}).join("")+(dayZ?'<td>'+(dayZ.base?"100.0%":"—")+'</td>':'')+'</tr></tbody></table></div>';}
function dkFullChart(id,sets){var col=dkFullCol(),o=baseOpts({id:id,horizontal:true,stacked:true,pct:true,legend:true});o.indexAxis="y";o.scales.x.max=100;
  o.plugins.tooltip.callbacks.label=function(c){var s=sets[c.dataIndex],x=DK_FULL[c.datasetIndex];return " "+x[1]+": "+fmtKg(s.Z.b[x[0]])+" KG · "+fmtPct(s.Z.base?s.Z.b[x[0]]/s.Z.base:null,1);};
  o.plugins.tooltip.callbacks.footer=function(items){var s=sets[items[0].dataIndex];return "Daily FC "+fmtKg(s.Z.F)+" KG + floor balance / off-forecast "+fmtKg(s.Z.floor)+" KG = "+fmtKg(s.Z.base)+" KG (100%)";};
  o.plugins.datalabels.formatter=function(v){return Math.round(v)+"%";};
  mk(id,{type:"bar",data:{labels:sets.map(function(s){return s.p;}),datasets:DK_FULL.map(function(x){return {label:x[1],data:sets.map(function(s){return s.Z.base?Math.round(s.Z.b[x[0]]/s.Z.base*1000)/10:0;}),backgroundColor:col[x[0]],maxBarThickness:40};})},options:o});}
function dkFullData(sets,name){return [{name:name,head:["Outcome"].concat([].concat.apply([],sets.map(function(s){return [s.p+" KG",s.p+" %"];}))),rows:DK_FULL.map(function(x){return [x[1]].concat([].concat.apply([],sets.map(function(s){return [s.Z.b[x[0]],s.Z.base?s.Z.b[x[0]]/s.Z.base:""];})));}).concat([["Total — Daily FC + floor balance / off-forecast"].concat([].concat.apply([],sets.map(function(s){return [s.Z.base,s.Z.base?1:""];})))])}];}
function dkFullTitle(p,sets){var pc=function(s){return fmtPct(s.Z.base?s.Z.b.ok/s.Z.base:null,0);},ov=sets[0];if(!ov)return p+" — the full picture: nothing ordered or dispatched this month";
  return p+" — the full picture: "+pc(ov)+" on time in full overall"+(sets.length>1?" ("+sets.slice(1).map(function(s){return s.p.toLowerCase()+" "+pc(s);}).join(", ")+")":"")+"; 100% = Daily FC + floor balance / off-forecast";}
function dkSlideFull(X,p){var R=X.R,dl=dLabel(X.asOf),sets=dkFullLevels(R,p),dsets=dkFullLevels(R,p,X.asOf),dayZ=dsets[0]&&dsets[0].p==="Overall"?dsets[0].Z:null,key="full"+(p==="Orvex"?"sh":"ba"),id="dkFull"+(p==="Orvex"?"sh":"ba");
  return {key:key,label:p+" — the full picture (overall, fresh, frozen, consumer pack)",def:true,title:dkFullTitle(p,sets),
    html:function(){return sets.length?'<div class="dk-row" style="flex:0 0 auto"><div class="dk-chart dk-anim" style="flex:1 1 100%"><div class="dk-h">Month to date — each level adds up to 100%</div><div class="chartbox" style="height:'+(70+sets.length*48)+'px;flex:none"><canvas id="'+id+'"></canvas></div></div></div>'+dkFullTbl(sets,dayZ,dl):emptyBox("No "+p+" ordered or dispatched this month.");},
    draw:function(){if(sets.length)dkFullChart(id,sets);},
    data:function(){return dkFullData(sets,p+" — the full picture, month to date").concat(dsets.length?dkFullData(dsets,p+" — the full picture, "+dl):[]);}};}
/* the same 100 % picture on the 360° Analysis page, for the selected dates: one panel per product, four levels each */
function rcFullVisual(el){var grid=el.querySelector(".grid");if(!grid||!S.rows.length)return;var sl=slice(),R=rcSlice(sl);if(!R.f&&!R.over)return;
  var made=[];prodsAll().reverse().forEach(function(p){var sets=dkFullLevels(R,p);if(!sets.length)return;var id="rcFull"+p.replace(/[^A-Za-z0-9]/g,"_");
    var w=document.createElement("div");w.innerHTML=visual(12,dkFullTitle(p,sets),metaFor(sl),'<div class="chartbox" style="height:'+(70+sets.length*46)+'px"><canvas id="'+id+'"></canvas></div>'+dkFullTbl(sets),note("Each level — overall, fresh, frozen, consumer pack — adds up to 100% = its Daily FC plus floor balance / off-forecast order (dispatch not on the Daily FC), so each KG is counted once. Quality is downgraded when a lower grade went out (A → B or C) and upgraded the other way; size changes are split into a larger or a smaller size sent."),[id]);
    grid.insertBefore(w.firstChild,grid.firstChild);made.push([id,sets]);});
  el.querySelectorAll(".exnum").forEach(function(x,i){x.textContent="Exhibit "+(i+1);});made.forEach(function(m){dkFullChart(m[0],m[1]);});}
/* ---------- slides (the catalog: standard ones first, optional ones off until picked) ---------- */
function dkSlides(X){var T=X.today,R=X.R,col=dkCol(),t=theme(),slides=[],ab=isAbyss();
  var tf=dkFails(T.by),mf=dkFails(R.by),dayName=dLong(X.asOf),dl=dLabel(X.asOf),D=X.days;
  // title
  slides.push({key:"title",label:"Title and summary",def:true,title:"Order fulfilment — "+X.month,html:function(){var gt="Month to date "+fmtPct(R.otif,1)+" of "+fmtKg(R.f)+" KG ordered went out on time and in full"+(mf[0]?"; "+RC_LBL[mf[0]].toLowerCase()+" is the largest gap ("+fmtPct(R.by[mf[0]]/R.f,1)+")":"")+".";
    return '<div class="dk-title"><div class="dk-tl"><div class="dk-kick">Day to day and month to date · as of '+esc(dayName)+'</div><h1>Order fulfilment<br>'+esc(X.month)+'</h1><p class="dk-gt">'+esc(gt)+'</p><div class="dk-rule"></div></div>'+
      '<div class="dk-rings">'+dkRing(T.otif,dl,"the day · "+fmtKg(T.f)+" KG ordered")+dkRing(R.otif,"MTD","1–"+(+X.asOf.slice(8))+" "+X.month.split(" ")[0].slice(0,3)+" · "+fmtKg(R.f)+" KG")+'</div></div>'+
      '<div class="dk-pillars">'+[["The day",dl+": "+fmtPct(T.otif,1)+" on time in full"+(X.prev?" (against "+fmtPct(X.prev.otif,1)+" on "+dLabel(X.prev.d)+", "+dkPP(T.otif,X.prev.otif)+")":"")+(tf[0]?"; "+RC_LBL[tf[0]].toLowerCase()+" "+fmtKg(T.by[tf[0]])+" KG":"")+"."],
        ["Month to date",fmtPct(R.otif,1)+" on time in full; "+fmtPct(R.changed,1)+" sent but changed, "+fmtPct(R.timing,1)+" late, "+fmtPct(R.missed,1)+" backlog / not dispatched."],
        [pv("What to fix","Main failures"),mf.length?mf.slice(0,2).map(function(k){return RC_LBL[k];}).join(" and ")+" make up "+fmtPct(mf.slice(0,2).reduce(function(a,k){return a+R.by[k];},0)/R.f,1)+" of the Daily FC.":"Nothing failed this month."]].map(function(p){return '<div class="dk-pillar"><b>'+esc(p[0])+'</b><span>'+esc(p[1])+'</span></div>';}).join("")+'</div>';},
    data:function(){return [{name:"Summary",head:["Measure","The day ("+dl+")","Month to date"],rows:[["Ordered (Daily FC) KG",T.f,R.f],["On time in full KG",T.g.ok,X.g.ok],["On time in full %",T.otif==null?"":T.otif,R.otif],["Sent, but changed %",T.f?T.g.chg/T.f:"",R.changed],["Dispatched late %",T.f?T.g.time/T.f:"",R.timing],["Backlog / Not dispatched %",T.f?T.g.miss/T.f:"",R.missed],["Floor Balance / Off-Forecast Order KG",T.over,R.over]]}];}});
  // day to day
  var best=D.filter(function(d){return d.otif!=null;}).slice().sort(function(a,b){return b.otif-a.otif;}),hi=best[0],lo=best[best.length-1];
  slides.push({key:"daily",label:"Day to day",def:true,title:"Day to day: on time in full ran "+(lo?fmtPct(lo.otif,0):"—")+"–"+(hi?fmtPct(hi.otif,0):"—")+" this month"+(lo&&hi&&lo!==hi?"; best "+dLabel(hi.d)+", weakest "+dLabel(lo.d):""),
    html:function(){var L=D.slice(-7);return '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%">'+canvas("dkDaily","tall")+'</div></div>'+
      '<div class="tblwrap dk-anim"><table class="mx dk-strip"><thead><tr><th style="text-align:left">Day</th>'+L.map(function(d){return '<th>'+esc(dLabel(d.d))+'</th>';}).join("")+'</tr></thead><tbody>'+
      '<tr><td style="text-align:left">Ordered KG</td>'+L.map(function(d){return '<td>'+fmtKg(d.f)+'</td>';}).join("")+'</tr>'+
      '<tr><td style="text-align:left">On time, in full</td>'+L.map(function(d){return '<td>'+dkCf(d.otif)+'</td>';}).join("")+'</tr>'+
      '<tr><td style="text-align:left">vs the day before</td>'+L.map(function(d,i){var p=i?L[i-1]:D[D.indexOf(d)-1];return '<td>'+(p?esc(dkPP(d.otif,p.otif)):"")+'</td>';}).join("")+'</tr>'+
      '<tr><td style="text-align:left">Largest failure</td>'+L.map(function(d){return '<td class="dk-small">'+esc(d.top?RC_LBL[d.top]:"—")+'</td>';}).join("")+'</tr></tbody></table></div>';},
    draw:function(){dkStack100("dkDaily",D.map(function(d){return dLabel(d.d);}),D,function(d){dkGoDay(d.d);});},
    data:function(){return [{name:"Day to day",head:["Day"].concat(DK_GRP_HEAD),rows:D.map(function(d){return [d.d].concat(dkGrpRow(d));})}];}});
  // calendar heat (standard in Dune, optional elsewhere)
  var pcM=dkPCRows(R.lines),pcT=dkPCRows(T.lines);
  var heatCell=function(r,d){var L=d.lines.filter(function(f){return f.p===r.p&&f.c===r.c;}),fo=sum(L,function(f){return f.f;}),ok=0;L.forEach(function(f){f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")ok+=a.kg;});});return {fo:fo,v:fo?ok/fo:null};};
  slides.push({key:"heat",label:"Calendar (product and category × day)",def:ab,title:"Calendar: on time in full by product and category, day by day",html:function(){var B=bands();
    var h='<div class="tblwrap dk-anim"><table class="ahm dk-heat"><thead><tr><th>Product · category</th>'+D.map(function(d){return '<th>'+esc(String(+d.d.slice(8)))+'</th>';}).join("")+'<th>MTD</th></tr></thead><tbody>'+
      pcM.map(function(r){return '<tr><th>'+esc(r.p+" · "+r.c)+'</th>'+D.map(function(d){var c=heatCell(r,d),v=c.v,cls=v==null?"na":v>=B.good?"g":v>=B.warn?"a":"r",tip=r.p+" "+r.c+" · "+dLabel(d.d)+(c.fo?" — "+fmtPct(v,1)+" of "+fmtKg(c.fo)+" KG on time in full":" — no Daily FC");
        return '<td class="hc '+cls+'" tabindex="'+(c.fo?0:-1)+'" data-dkd="'+d.d+'" data-tip="'+esc(tip)+'" aria-label="'+esc(tip)+'">'+(v==null?"":Math.round(v*100))+'</td>';}).join("")+'<td>'+dkCf(r.otif)+'</td></tr>';}).join("")+'<tr class="dk-heat-tot"><th>All</th>'+D.map(function(d){var v=d.otif,cls=v==null?"na":v>=B.good?"g":v>=B.warn?"a":"r";return '<td class="hc '+cls+'" data-dkd="'+d.d+'" tabindex="0" data-tip="'+esc("All · "+dLabel(d.d)+" — "+fmtPct(v,1)+" of "+fmtKg(d.f)+" KG on time in full")+'">'+(v==null?"":Math.round(v*100))+'</td>';}).join("")+'<td>'+dkCf(R.otif)+'</td></tr></tbody></table></div><div class="ahm-tip dk-tip" role="status" aria-live="polite"></div>';
    return h+note("Each cell is the share of that day’s Daily FC sent on time and in full. Hover or tab to a cell for the numbers; click it to open that day.");},
    wire:function(sl){var tip=sl.querySelector(".dk-tip");sl.querySelectorAll(".dk-heat td.hc").forEach(function(td){var show=function(){tip.textContent=td.getAttribute("data-tip");tip.classList.add("show");};
      td.addEventListener("mouseenter",show);td.addEventListener("focus",show);td.addEventListener("mouseleave",function(){tip.classList.remove("show");});
      var go=function(){if(td.classList.contains("na"))return;dkGoDay(td.getAttribute("data-dkd"));};td.addEventListener("click",go);td.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();go();}});});},
    data:function(){return [{name:"On time in full % by product and category and day",head:["Product","Category"].concat(D.map(function(d){return d.d+" %";})).concat(["MTD %"]),rows:pcM.map(function(r){return [r.p,r.c].concat(D.map(function(d){var v=heatCell(r,d).v;return v==null?"":v;})).concat([r.otif==null?"":r.otif]);}).concat([["All",""].concat(D.map(function(d){return d.otif==null?"":d.otif;})).concat([R.otif])])}];}});
  // the day
  var tc=dkCustRows(T.lines).slice(0,6);
  slides.push({key:"day",label:"The day",def:true,title:dl+": "+fmtPct(T.otif,1)+" on time and in full — "+(R.otif!=null&&T.otif!=null?"against "+fmtPct(R.otif,1)+" for the month ("+dkPP(T.otif,R.otif)+")":""),
    html:function(){return '<div class="dk-kpis">'+dkKpi("Ordered (Daily FC)",fmtKg(T.f)+" KG",T.lines.length+" order lines")+dkKpi("On time, in full",fmtPct(T.otif,1),"MTD "+fmtPct(R.otif,1))+
      dkKpi("Sent, but changed",fmtPct(T.f?T.g.chg/T.f:null,1),fmtKg(T.g.chg)+" KG · MTD "+fmtPct(R.changed,1))+dkKpi("Dispatched late",fmtPct(T.f?T.g.time/T.f:null,1),fmtKg(T.g.time)+" KG · MTD "+fmtPct(R.timing,1))+
      dkKpi("Backlog / Not dispatched",fmtPct(T.f?T.g.miss/T.f:null,1),fmtKg(T.g.miss)+" KG · MTD "+fmtPct(R.missed,1))+dkKpi("Floor Balance / Off-Forecast Order",fmtKg(T.over)+" KG","not on the Daily FC")+'</div>'+
      (T.open?'<div class="dk-note">No dispatch is loaded after '+esc(dl)+' yet, so this day cannot show late dispatch: anything still to go out counts as backlog until the next days are loaded.</div>':'')+
      '<div class="dk-row"><div class="dk-chart dk-anim">'+(tf.length?canvas("dkDayCause"):emptyBox("Every ordered KG went out on time and in full."))+'</div>'+
      '<div class="dk-side dk-anim"><div class="dk-h">Customers who missed most</div>'+(tc.length?'<table class="mx"><thead><tr><th style="text-align:left">Customer</th><th>Ordered</th><th>Missed</th><th style="text-align:left">Main cause</th></tr></thead><tbody>'+
        tc.map(function(c){return '<tr class="click" data-dkbp="'+esc(c.bp)+'"><td style="text-align:left">'+esc(rcCustName(c.bp))+'</td><td>'+fmtKg(c.f)+'</td><td>'+fmtKg(c.fail)+'</td><td style="text-align:left"><span class="rc-dot '+rcCls(c.top)+'"></span>'+esc(RC_LBL[c.top]||"")+'</td></tr>';}).join("")+'</tbody></table>':emptyBox("No customer missed."))+'</div></div>';},
    draw:function(){if(!tf.length)return;var o=baseOpts({id:"dkDayCause",horizontal:true,legend:false});o.indexAxis="y";o.plugins.tooltip.callbacks.label=function(c){var k=tf[c.dataIndex];return " "+fmtKg(T.by[k])+" KG · "+fmtPct(T.by[k]/T.f,1)+" of the day’s Daily FC";};
      mk("dkDayCause",{type:"bar",data:{labels:tf.map(function(k){return RC_LBL[k];}),datasets:[{label:"KG",data:tf.map(function(k){return Math.round(T.by[k]);}),backgroundColor:tf.map(function(k){var c=rcCls(k);return c==="bad"?t.bad:t.warn;}),borderRadius:4,maxBarThickness:30}]},options:o});},
    wire:function(sl){sl.querySelectorAll("[data-dkbp]").forEach(function(tr){tr.addEventListener("click",function(){var bp=tr.getAttribute("data-dkbp");applyFilters({bp:bp==="(none)"?[]:[bp],from:X.asOf,to:X.asOf});dkView("lines");});});},
    data:function(){return [{name:"Root causes — "+dl,head:["Root cause","KG","% of the day's Daily FC"],rows:tf.map(function(k){return [RC_LBL[k],T.by[k],T.f?T.by[k]/T.f:""];})},
      {name:"Customers who missed — "+dl,head:["Customer"].concat(DK_GRP_HEAD),rows:dkCustRows(T.lines).map(function(c){return [rcCustName(c.bp)].concat(dkGrpRow(c));})}];}});
  // month to date
  slides.push({key:"mtd",label:"Month to date bridge",def:true,title:"Month to date: "+fmtPct(R.otif,1)+" of "+fmtKg(R.f)+" KG on time and in full"+(mf[0]?"; "+RC_LBL[mf[0]].toLowerCase()+" costs "+fmtPct(R.by[mf[0]]/R.f,1)+" of the Daily FC":""),
    html:function(){return '<div class="dk-row"><div class="dk-chart dk-anim"><div class="dk-h">From ordered to on time in full (KG)</div>'+canvas("dkBridge","tall")+'</div><div class="dk-chart dk-anim"><div class="dk-h">Running MTD on time in full</div>'+canvas("dkRun","tall")+'</div></div>';},
    draw:function(){var st=[["Ordered",[0,R.f],t.dfc||t.sub]],lvl=R.f;mf.forEach(function(k){st.push([RC_LBL[k],[lvl-R.by[k],lvl],rcCls(k)==="bad"?t.bad:t.warn]);lvl-=R.by[k];});st.push(["On time, in full",[0,lvl],t.good]);
      var o=baseOpts({id:"dkBridge",legend:false});o.plugins.tooltip.callbacks.label=function(c){var v=st[c.dataIndex][1];return " "+fmtKg(v[1]-v[0])+" KG · "+fmtPct((v[1]-v[0])/R.f,1)+" of the Daily FC";};
      o.plugins.datalabels.formatter=function(v){return fmtShort(v[1]-v[0]);};o.scales.x.ticks.autoSkip=false;o.scales.x.ticks.maxRotation=40;
      mk("dkBridge",{type:"bar",data:{labels:st.map(function(s){return s[0];}),datasets:[{label:"KG",data:st.map(function(s){return s[1];}),backgroundColor:st.map(function(s){return s[2];}),borderRadius:3,borderSkipped:false,maxBarThickness:52}]},options:o});
      var r=baseOpts({id:"dkRun",pct:true,legend:false});var rv=X.run.filter(function(v){return v!=null;});r.scales.y.beginAtZero=false;r.scales.y.suggestedMax=Math.min(100,Math.ceil(Math.max(bands().good,Math.max.apply(null,rv.concat([0])))*100)+2);r.scales.y.suggestedMin=Math.max(0,Math.floor(Math.min.apply(null,rv.concat([1]))*100)-2);
      r.plugins.tooltip.callbacks.label=function(c){return " MTD to "+dLabel(D[c.dataIndex].d)+": "+c.raw+"% · that day "+fmtPct(D[c.dataIndex].otif,1);};
      mk("dkRun",{type:"line",data:{labels:D.map(function(d){return dLabel(d.d);}),datasets:[{label:"MTD on time in full",data:X.run.map(pctv),borderColor:t.good,backgroundColor:t.good,borderWidth:2,pointRadius:3,tension:0.25},
        {label:"Target",data:D.map(function(){return Math.round(bands().good*1000)/10;}),borderColor:t.sub,borderDash:[4,4],borderWidth:1,pointRadius:0}]},options:r});},
    data:function(){var lv=R.f,rows=[["Ordered (Daily FC)",R.f,1]];mf.forEach(function(k){rows.push(["− "+RC_LBL[k],-R.by[k],-R.by[k]/R.f]);lv-=R.by[k];});rows.push(["= On time, in full",lv,R.otif]);
      return [{name:"Bridge — month to date",head:["Step","KG","% of the Daily FC"],rows:rows},{name:"Running month-to-date rate",head:["Day","MTD on time in full %","That day on time in full %"],rows:D.map(function(d,i){return [d.d,X.run[i]==null?"":X.run[i],d.otif==null?"":d.otif];})}];}});
  // focus: fresh orvex quality, frozen orvex timing, Lumora sizes
  slides.push(dkSlideFull(X,"Orvex"));slides.push(dkSlideFull(X,"Lumora"));slides.push(dkSlideShQ(X));slides.push(dkSlideShFz(X));slides.push(dkSlideBSize(X));
  // week by week (optional)
  var wk={},wks=[];D.forEach(function(d){var w=isoWeek(d.d),x=wk[w];if(!x){x=wk[w]={w:w,f:0,by:{},from:d.d,to:d.d};wks.push(x);}x.f+=d.f;x.to=d.d;Object.keys(d.by).forEach(function(k){x.by[k]=(x.by[k]||0)+d.by[k];});});
  wks.forEach(function(x){x.g=dkGrp(x.by);x.otif=x.f?x.g.ok/x.f:null;x.top=dkFails(x.by)[0]||"";});var wl=function(x){var m=/(\d+)$/.exec(x.w);return "Wk "+(m?+m[1]:x.w)+" ("+dLabel(x.from)+"–"+dLabel(x.to)+")";};
  slides.push({key:"week",label:"Week by week",def:false,title:wks.length>1?"Week by week: on time in full "+fmtPct(wks[0].otif,1)+" in the first week, "+fmtPct(wks[wks.length-1].otif,1)+" in the latest":"Week by week",
    html:function(){return '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%">'+canvas("dkWeek","tall")+'</div></div>'+dkTbl(["Week","Ordered","On time, in full","Changed","Late","Backlog / Not dispatched","Largest failure"],wks.map(function(x){return '<tr><td style="text-align:left">'+esc(wl(x))+'</td><td>'+fmtKg(x.f)+'</td><td>'+dkCf(x.otif)+'</td><td>'+fmtPct(x.g.chg/x.f,1)+'</td><td>'+fmtPct(x.g.time/x.f,1)+'</td><td>'+fmtPct(x.g.miss/x.f,1)+'</td><td style="text-align:left">'+esc(x.top?RC_LBL[x.top]:"—")+'</td></tr>';}));},
    draw:function(){dkStack100("dkWeek",wks.map(wl),wks,function(x){applyFilters({from:x.from,to:x.to});});},
    data:function(){return [{name:"Week by week",head:["Week"].concat(DK_GRP_HEAD),rows:wks.map(function(x){return [wl(x)].concat(dkGrpRow(x));})}];}});
  // product and category
  var worst=pcM.filter(function(r){return r.f>0.02*R.f;}).slice().sort(function(a,b){return a.otif-b.otif;})[0];
  slides.push({key:"pc",label:"Product and category",def:true,title:"By product and category"+(worst?": "+worst.p+" "+worst.c.toLowerCase()+" is weakest this month at "+fmtPct(worst.otif,1):""),
    html:function(){return '<div class="tblwrap dk-anim"><table class="mx dk-pc"><thead><tr><th style="text-align:left">Product</th><th style="text-align:left">Category</th><th>'+esc(dl)+' ordered</th><th>'+esc(dl)+' on time, in full</th><th>MTD ordered</th><th>MTD on time, in full</th><th>Changed</th><th>Late</th><th>Backlog / Not dispatched</th><th style="text-align:left">Largest MTD failure</th></tr></thead><tbody>'+
      pcM.map(function(r){var d=pcT.filter(function(x){return x.p===r.p&&x.c===r.c;})[0];return '<tr><td style="text-align:left">'+esc(r.p)+'</td><td style="text-align:left">'+esc(r.c)+'</td><td>'+(d?fmtKg(d.f):"—")+'</td><td>'+(d?dkCf(d.otif):"—")+'</td><td>'+fmtKg(r.f)+'</td><td>'+dkCf(r.otif)+'</td><td>'+fmtPct(r.g.chg/r.f,1)+'</td><td>'+fmtPct(r.g.time/r.f,1)+'</td><td>'+fmtPct(r.g.miss/r.f,1)+'</td><td style="text-align:left">'+(r.top?'<span class="rc-dot '+rcCls(r.top)+'"></span>'+esc(RC_LBL[r.top]):"—")+'</td></tr>';}).join("")+
      '<tr class="tot"><td style="text-align:left" colspan="2">Total</td><td>'+fmtKg(T.f)+'</td><td>'+dkCf(T.otif)+'</td><td>'+fmtKg(R.f)+'</td><td>'+dkCf(R.otif)+'</td><td>'+fmtPct(R.changed,1)+'</td><td>'+fmtPct(R.timing,1)+'</td><td>'+fmtPct(R.missed,1)+'</td><td></td></tr></tbody></table></div>'+
      '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%"><div class="dk-h">On time in full — '+esc(dl)+' against month to date</div>'+canvas("dkPC")+'</div></div>';},
    draw:function(){var o=baseOpts({id:"dkPC",pct:true,legend:true});o.scales.y.max=100;o.plugins.datalabels.formatter=function(v){return Math.round(v)+"%";};
      o.plugins.tooltip.callbacks.label=function(c){return " "+c.dataset.label+": "+c.raw+"%";};
      mk("dkPC",{type:"bar",data:{labels:pcM.map(function(r){return r.p+" · "+r.c;}),datasets:[{label:dl,data:pcM.map(function(r){var d=pcT.filter(function(x){return x.p===r.p&&x.c===r.c;})[0];return d?pctv(d.otif):null;}),backgroundColor:t.dfc||t.sub,borderRadius:3,maxBarThickness:38},
        {label:"Month to date",data:pcM.map(function(r){return pctv(r.otif);}),backgroundColor:t.good,borderRadius:3,maxBarThickness:38}]},options:o});},
    data:function(){var g=function(L){return {f:L.f,g:L.g,otif:L.otif,top:L.top};};
      return [{name:"Product and category — month to date",head:["Product","Category"].concat(DK_GRP_HEAD),rows:pcM.map(function(r){return [r.p,r.c].concat(dkGrpRow(g(r),"C","D"));})},
        {name:"Product and category — "+dl,head:["Product","Category"].concat(DK_GRP_HEAD),rows:pcT.map(function(r){return [r.p,r.c].concat(dkGrpRow(g(r),"C","D"));})}];}});
  // optional: channel, depot, sizes, SKUs
  slides.push(dkDimSlide(X,"channel","By channel","ch","channel"));
  slides.push(dkDimSlide(X,"depot","By depot","dp","depot"));
  slides.push(dkTopSlide(X,{key:"size",label:"Sizes that missed most",head:"Product · HO/WR Size",keyFn:function(f){return f.p+"|"+f.s;},meta:function(x,f){x.p=f.p;x.s=f.s;},lbl:function(x){return x.p+" "+x.s;},
    title:function(top,sh){return "Sizes: "+top[0].p+" "+top[0].s+" missed most; the top "+top.length+" sizes carry "+fmtPct(sh,0)+" of the missed KG";},cols:["Product","HO/WR Size"],vals:function(x){return [x.p,x.s];},click:function(x){applyFilters({p:[x.p],s:[x.s]});}}));
  slides.push(dkTopSlide(X,{key:"sku",label:"SKUs that missed most",head:"SKU",keyFn:function(f){return f.sku;},meta:function(x,f){x.sku=f.sku;x.desc=f.desc;x.p=f.p;},lbl:function(x){return x.sku+(x.desc?" · "+x.desc:"");},
    title:function(top,sh){return "SKUs: the top "+top.length+" SKUs carry "+fmtPct(sh,0)+" of the missed KG";},cols:["SKU","Description","Product"],vals:function(x){return [x.sku,x.desc||"",x.p];},click:function(x){if(x.sku&&x.sku!=="(none)")applyFilters({sku:[x.sku]});}}));
  // optional: substitutions (quality and size changes)
  var SP={},sps=[];R.lines.forEach(function(f){f.al.forEach(function(a){if(a.cause!=="quality"&&a.cause!=="size")return;var q=a.cause==="quality",k=a.cause+"|"+f.p+"|"+f.c+"|"+f.s+"|"+(q?(f.q||"?")+"|"+(a.q||"?"):a.s),x=SP[k];
    if(!x){x=SP[k]={cause:a.cause,p:f.p,c:f.c,s:f.s,from:q?(f.q||"?")+" quality":f.s,to:q?(a.q||"?")+" quality":a.s,kg:0,lines:0,cust:{}};sps.push(x);}x.kg+=a.kg;x.lines++;x.cust[f.bp]=1;});});
  sps.sort(function(a,b){return b.kg-a.kg;});var spQ=sum(sps.filter(function(x){return x.cause==="quality";}),function(x){return x.kg;}),spS=sum(sps.filter(function(x){return x.cause==="size";}),function(x){return x.kg;}),spl=function(x){return x.p+" "+x.c.toLowerCase()+" "+(x.cause==="quality"?x.s+": ":"")+x.from+" → "+x.to;};
  slides.push({key:"subst",label:"Substitutions (quality and size)",def:false,title:sps.length?"Substitutions: "+[spQ>0.5?fmtKg(spQ)+" KG went out in another quality":"",spS>0.5?fmtKg(spS)+" KG in another size":""].filter(Boolean).join(", ")+(spQ>0.5?"":" (none in another quality)"):"No quality or size substitutions this month",
    html:function(){var top=sps.slice(0,12);return sps.length?'<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 44%">'+canvas("dkSubst","tall")+'</div><div class="dk-side dk-anim" style="flex:1 1 52%">'+
      dkTbl(["Kind","Product · category","Ordered → sent","KG","Lines","Customers"],top.map(function(x){return '<tr><td style="text-align:left"><span class="rc-dot warn"></span>'+esc(RC_LBL[x.cause])+'</td><td style="text-align:left">'+esc(x.p+" · "+x.c)+'</td><td style="text-align:left">'+esc((x.cause==="quality"?x.s+": ":"")+x.from+" → "+x.to)+'</td><td>'+fmtKg(x.kg)+'</td><td>'+x.lines+'</td><td>'+Object.keys(x.cust).length+'</td></tr>';}))+'</div></div>':emptyBox("Every line went out in the size and quality ordered.");},
    draw:function(){if(!sps.length)return;var top=sps.slice(0,10),o=baseOpts({id:"dkSubst",horizontal:true,legend:false});o.indexAxis="y";o.plugins.tooltip.callbacks.label=function(c){var x=top[c.dataIndex];return " "+fmtKg(x.kg)+" KG · "+x.lines+" lines · "+Object.keys(x.cust).length+" customers";};
      mk("dkSubst",{type:"bar",data:{labels:top.map(function(x){return dkCut(spl(x),34);}),datasets:[{label:"KG",data:top.map(function(x){return Math.round(x.kg);}),backgroundColor:top.map(function(x){return x.cause==="quality"?"#B7791F":"#D9A441";}),borderRadius:3,maxBarThickness:24}]},options:o});},
    data:function(){return [{name:"Substitutions — month to date",head:["Kind","Product","Category","HO/WR Size ordered","Ordered","Sent","KG","Lines","Customers"],rows:sps.map(function(x){return [RC_LBL[x.cause],x.p,x.c,x.s,x.from,x.to,x.kg,x.lines,Object.keys(x.cust).length];})}];}});
  // optional: late dispatch — how late
  var LT={},cats=[],ltKg=0,ltL=0;R.lines.forEach(function(f){f.al.forEach(function(a){if(a.cause!=="late")return;var d=a.days,x=LT[d]||(LT[d]={d:d,kg:0,lines:0,by:{}});x.kg+=a.kg;x.lines++;x.by[f.c]=(x.by[f.c]||0)+a.kg;ltKg+=a.kg;ltL++;if(cats.indexOf(f.c)<0)cats.push(f.c);});});
  var ltD=Object.keys(LT).map(function(k){return LT[k];}).sort(function(a,b){return a.d-b.d;}),ltTop=ltD.slice().sort(function(a,b){return b.kg-a.kg;})[0],ltAvg=ltKg?sum(ltD,function(x){return x.d*x.kg;})/ltKg:0;
  slides.push({key:"late",label:"Late dispatch — how late",def:false,title:ltKg?"Late dispatch: "+fmtKg(ltKg)+" KG went out late, on average "+ltAvg.toFixed(1)+" days after the Daily FC day":"No late dispatch this month",
    html:function(){return ltKg?'<div class="dk-kpis">'+dkKpi("Late KG",fmtKg(ltKg),fmtPct(ltKg/R.f,1)+" of the Daily FC")+dkKpi("Late lines",fmtKg(ltL),"order lines sent after their day")+dkKpi("Average delay",ltAvg.toFixed(1)+" days","weighted by KG")+dkKpi("Most common",ltTop.d+" day"+(ltTop.d===1?"":"s")+" late",fmtKg(ltTop.kg)+" KG")+'</div>'+
      '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%"><div class="dk-h">KG by days late and category</div>'+canvas("dkLate","tall")+'</div></div>':emptyBox("Nothing went out late.");},
    draw:function(){if(!ltKg)return;var o=baseOpts({id:"dkLate",stacked:true,legend:true}),pal=[t.orvex||"#B05A22",t.lumo||"#0089A8",t.dfc||"#7A5BB0",t.sub];o.plugins.tooltip.callbacks.footer=function(items){var x=ltD[items[0].dataIndex];return x.lines+" lines · "+fmtPct(x.kg/ltKg,1)+" of late KG";};
      mk("dkLate",{type:"bar",data:{labels:ltD.map(function(x){return x.d+" day"+(x.d===1?"":"s")+" late";}),datasets:cats.map(function(c,i){return {label:c,data:ltD.map(function(x){return Math.round(x.by[c]||0);}),backgroundColor:pal[i%pal.length],maxBarThickness:60};})},options:o});},
    data:function(){return [{name:"Late dispatch by days late",head:["Days late","KG","Lines","% of late KG"].concat(cats.map(function(c){return c+" KG";})),rows:ltD.map(function(x){return [x.d,x.kg,x.lines,x.kg/ltKg].concat(cats.map(function(c){return x.by[c]||0;}));})}];}});
  // optional: floor balance / off-forecast order (dispatch not on the Daily FC; late orders stay a dispatch delay)
  var ov=R.overLines,ovF=sum(ov.filter(function(x){return x.next;}),function(x){return x.left;});
  slides.push({key:"notfc",label:"Floor Balance / Off-Forecast Order",def:false,title:R.over>0.5?"Floor Balance / Off-Forecast Order: "+fmtKg(R.over)+" KG dispatched but not on the Daily FC"+(ovF?"; "+fmtPct(ovF/R.over,0)+" had a Daily FC a few days later":""):"No floor balance / off-forecast order this month: all dispatch was on the Daily FC",
    html:function(){return R.over>0.5?'<div class="dk-kpis">'+dkKpi("Floor Balance / Off-Forecast Order",fmtKg(R.over)+" KG",ov.length+" dispatch lines")+dkKpi("Daily FC followed",fmtKg(ovF)+" KG","sent before its Daily FC day")+dkKpi("No Daily FC at all",fmtKg(R.over-ovF)+" KG","none within "+R.win+" days")+dkKpi("Share of dispatch",fmtPct(R.over/(R.f-R.by.short-R.by.none+R.over),1),"of all KG sent")+'</div>'+
      dkTbl(["Dispatch date","Customer","Product","Category","HO/WR Size","FP size","KG","Note"],ov.slice(0,12).map(function(x){return '<tr><td style="text-align:left">'+esc(dLabel(x.d))+'</td><td style="text-align:left">'+esc(dkCut(rcCustName(x.bp),40))+'</td><td style="text-align:left">'+esc(x.p)+'</td><td style="text-align:left">'+esc(x.c)+'</td><td style="text-align:left">'+esc(x.s)+'</td><td>'+esc(x.fp||"—")+'</td><td>'+fmtKg(x.left)+'</td><td style="text-align:left">'+esc(rcOverWhat(x))+'</td></tr>';})):emptyBox("Nothing went out as floor balance / off-forecast order.");},
    data:function(){return [{name:"Floor Balance / Off-Forecast Order — month to date",head:["Dispatch date","Customer","Product","Category","HO/WR Size","FP size","Quality","SKU","KG","Note"],rows:ov.map(function(x){return [x.d,rcCustName(x.bp),x.p,x.c,x.s,x.fp||"",x.q||"",x.sku,x.left,rcOverWhat(x)];})}];}});
  // customers
  var cm=dkCustRows(R.lines),failT=R.f-X.g.ok,top8=cm.slice(0,8),share8=failT?sum(top8,function(c){return c.fail;})/failT:0;
  slides.push({key:"cust",label:"Customers",def:true,title:top8.length?top8.length+" customers carry "+fmtPct(share8,0)+" of the KG that missed this month":"No customer missed this month",
    html:function(){return '<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%">'+(top8.length?canvas("dkCust","tall"):emptyBox("Nothing missed."))+'</div></div>';},
    draw:function(){if(!top8.length)return;top8.forEach(function(c){c.otif=c.f?c.g.ok/c.f:null;});dkStackFail("dkCust",top8.map(function(c){return dkCut(rcCustName(c.bp),34);}),top8,function(c){applyFilters({bp:c.bp==="(none)"?[]:[c.bp]});});},
    data:function(){return [{name:"Customers who missed — month to date",head:["Customer"].concat(DK_GRP_HEAD),rows:cm.map(function(c){c.otif=c.f?c.g.ok/c.f:null;return [rcCustName(c.bp)].concat(dkGrpRow(c));})}];}});
  // what to fix first
  slides.push({key:"act",label:pv("Main failures — what to fix first","Main failures"),def:true,title:mf.length?pv("Main failures — what to fix first: ","Main failures: ")+mf.slice(0,3).map(function(k){return RC_LBL[k].toLowerCase();}).join(", "):pv("Nothing to fix this month","No failures this month"),
    html:function(){var cards=mf.slice(0,3).map(function(k,i){var cs=dkCustRows(R.lines.filter(function(f){return f.al.some(function(a){return a.cause===k;});})).sort(function(a,b){return (b.by[k]||0)-(a.by[k]||0);})[0];
        return '<div class="dk-act dk-anim '+rcCls(k)+'"><div class="dk-act-n">'+(i+1)+'</div><b>'+esc(RC_LBL[k])+'</b><div class="dk-act-v"><span class="dk-num">'+fmtKg(R.by[k])+'</span> KG · '+fmtPct(R.by[k]/R.f,1)+' of the Daily FC · '+fmtKg(R.nlines[k])+' lines</div>'+'<div class="dk-act-i">'+pv("Fixed","Without it")+', MTD on time in full would be <b>'+fmtPct(R.otif+R.by[k]/R.f,1)+'</b></div>'+
          (cs?'<div class="dk-act-c">Most: '+esc(rcCustName(cs.bp))+'</div>':'')+'<p>'+esc(pv(RC_ACT[k],RC_MEAN[k])||"")+'</p></div>';}).join("");
      if(R.over>0.5)cards+='<div class="dk-act dk-anim warn"><div class="dk-act-n">+</div><b>'+esc(RC_LBL.over)+'</b><div class="dk-act-v"><span class="dk-num">'+fmtKg(R.over)+'</span> KG · '+R.overLines.length+' dispatch lines</div><p>'+esc(pv(RC_ACT.over,RC_MEAN.over))+'</p></div>';
      return '<div class="dk-acts">'+(cards||emptyBox("Every ordered KG went out on time and in full."))+'</div>'+(mf.length?'<div class="dk-row"><div class="dk-chart dk-anim" style="flex:1 1 100%"><div class="dk-h">Month to date on time in full — now, and '+pv("as each cause is fixed in turn","without each cause in turn")+'</div>'+canvas("dkPot")+'</div></div>':'');},
    draw:function(){if(!mf.length)return;var top=mf.slice(0,5),st=[["Now",[0,R.otif*100],t.good]],lv=R.otif*100;top.forEach(function(k){st.push(["+ "+RC_LBL[k],[lv,lv+R.by[k]/R.f*100],rcCls(k)==="bad"?t.bad:t.warn]);lv+=R.by[k]/R.f*100;});st.push(["Potential",[0,lv],t.dfc||t.sub]);
      var o=baseOpts({id:"dkPot",horizontal:true,pct:true,legend:false});o.indexAxis="y";o.layout.padding={right:64};o.scales.x.max=100;o.scales.x.min=Math.max(0,Math.floor(R.otif*10)*10-10);
      o.plugins.datalabels.formatter=function(v,c){return c.dataIndex===0||c.dataIndex===st.length-1?Math.round(v[1]*10)/10+"%":"+"+(Math.round((v[1]-v[0])*10)/10).toFixed(1)+"%";};o.plugins.datalabels.anchor="end";o.plugins.datalabels.align="right";
      o.plugins.tooltip.callbacks.label=function(c){var v=st[c.dataIndex][1];return c.dataIndex===0||c.dataIndex===st.length-1?" "+(Math.round(v[1]*10)/10)+"%":" +"+(Math.round((v[1]-v[0])*10)/10).toFixed(1)+"% → "+(Math.round(v[1]*10)/10)+"%";};
      mk("dkPot",{type:"bar",data:{labels:st.map(function(x){return x[0];}),datasets:[{label:"On time in full",data:st.map(function(x){return x[1];}),backgroundColor:st.map(function(x){return x[2];}),borderRadius:3,borderSkipped:false,maxBarThickness:26}]},options:o});},
    data:function(){var rows=mf.map(function(k){var cs=dkCustRows(R.lines.filter(function(f){return f.al.some(function(a){return a.cause===k;});})).sort(function(a,b){return (b.by[k]||0)-(a.by[k]||0);})[0];return [RC_LBL[k],R.by[k],R.by[k]/R.f,R.nlines[k],R.otif+R.by[k]/R.f,cs?rcCustName(cs.bp):"",pv(RC_ACT[k],RC_MEAN[k])||""];});
      if(R.over>0.5)rows.push([RC_LBL.over,R.over,"",R.overLines.length,"","",pv(RC_ACT.over,RC_MEAN.over)]);
      return [{name:pv("What to fix first","Main failures"),head:["Root cause","KG","% of the Daily FC","Lines",pv("MTD on time in full if fixed %","MTD on time in full without it %"),"Customer most affected",pv("Action","What it means")],rows:rows}];}});
  // the main failures come first, right after the title; day-to-day and detail slides follow
  var ord=DK_ORDER;slides.sort(function(a,b){return ord.indexOf(a.key)-ord.indexOf(b.key);});
  return slides;}
var DK_ORDER=["title","fullsh","fullba","act","shq","shfz","bsize","mtd","daily","heat","day","week","pc","channel","depot","size","sku","subst","late","notfc","cust"];
function dkGoDay(d){applyFilters({from:d,to:d});}
function dkView(v){lsSet("of_rc_view",v);renderPage(true);}

/* ---------- which slides, in which order (Slides…) ---------- */
function dkCfgState(all){var c=lsGet("of_dk_cfg",null),keys=all.map(function(s){return s.key;});
  if(!c||!Array.isArray(c.order)||!Array.isArray(c.on))return {order:keys,on:all.filter(function(s){return s.def;}).map(function(s){return s.key;})};
  var order=c.order.filter(function(k){return keys.indexOf(k)>=0;}),on=c.on.filter(function(k){return keys.indexOf(k)>=0;});
  all.forEach(function(s,i){if(order.indexOf(s.key)<0){var prev=i?all[i-1].key:null,at=prev?order.indexOf(prev)+1:0;order.splice(at,0,s.key);if(s.def)on.push(s.key);}});
  return {order:order,on:on};}
function dkActive(all){var st=dkCfgState(all),by={};all.forEach(function(s){by[s.key]=s;});var L=st.order.filter(function(k){return st.on.indexOf(k)>=0;}).map(function(k){return by[k];});return L.length?L:[all[0]];}
function dkPicker(el){var st=dkCfgState(DK.all),by={};DK.all.forEach(function(s){by[s.key]=s;});
  var body='<p class="vnote" style="margin-top:0">Tick the slides to show and move them up or down. Your choice is kept in this browser and applies to Present and every export.</p><ol class="dk-pick">'+
    st.order.map(function(k){var s=by[k];return '<li data-k="'+esc(k)+'"><label><input type="checkbox"'+(st.on.indexOf(k)>=0?' checked':'')+'> <span>'+esc(s.label)+'</span>'+(s.def?'':' <em class="dk-opt">optional</em>')+'</label><span class="dk-pmv"><button type="button" class="btn ghost" data-mv="-1" aria-label="Move '+esc(s.label)+' up">↑</button><button type="button" class="btn ghost" data-mv="1" aria-label="Move '+esc(s.label)+' down">↓</button></span></li>';}).join("")+'</ol>';
  var m=modal("Slides in the deck",body,[{label:"Reset to default",onClick:function(){lsSet("of_dk_cfg",null);lsSet("of_dk_i",0);renderPage(true);toast("Deck reset to the standard slides.");}},{label:"Cancel"},
    {label:"Apply",pri:true,onClick:function(back){var order=[],on=[];back.querySelectorAll(".dk-pick li").forEach(function(li){var k=li.getAttribute("data-k");order.push(k);if(li.querySelector("input").checked)on.push(k);});
      if(!on.length){toast("Keep at least one slide.",true);return false;}lsSet("of_dk_cfg",{order:order,on:on});lsSet("of_dk_i",0);renderPage(true);toast(on.length+" slides in the deck.");}}],true);
  m.el.querySelectorAll("[data-mv]").forEach(function(b){b.addEventListener("click",function(){var li=b.closest("li"),d=+b.getAttribute("data-mv"),sib=d<0?li.previousElementSibling:li.nextElementSibling;if(!sib)return;if(d<0)li.parentNode.insertBefore(li,sib);else li.parentNode.insertBefore(sib,li);b.focus();});});}

/* ---------- the deck on the page: one scaler for all slides ---------- */
var DK={i:0,all:[],slides:[],X:null,drawn:{},k:1,fixed:false,exporting:false,fs:null};
var DK_W=1600,DK_H=900;
function pgRcDeck(el,sl){var X=dkData(sl),sw=rcViewSwitch("deck");
  if(!X){el.innerHTML=pageHead("Fulfillment 360°",sl,null,"No Daily FC up to the end of the selected dates — nothing to brief")+sw+emptyBox("No Daily FC lines.");rcWireSwitch(el);return;}
  DK.X=X;DK.all=dkSlides(X);DK.slides=dkActive(DK.all);DK.drawn={};DK.i=Math.max(0,Math.min(DK.slides.length-1,+lsGet("of_dk_i",0)||0));
  var n=DK.slides.length,ex=can("export");
  var menu=ex?'<div class="dk-mwrap"><button type="button" class="btn" data-dk="export" aria-haspopup="menu" aria-expanded="false">Export ▾</button><div class="dk-menu" role="menu" hidden>'+
    [["pdf","PDF","every slide in the deck"],["pptx","PowerPoint (.pptx)","every slide at 1920 × 1080"],["xlsx","Excel (.xlsx)","the figures behind each slide"],["png","This slide (PNG)","a picture of the slide shown"]].map(function(x){return '<button type="button" role="menuitem" data-dkx="'+x[0]+'"><b>'+esc(x[1])+'</b><span>'+esc(x[2])+'</span></button>';}).join("")+'</div></div>':'';
  el.innerHTML=pageHead("Fulfillment 360°",sl,"Deck · "+X.month+" · as of "+dLabel(X.asOf),"Fulfilment deck — day to day and month to date, as of "+esc(dLong(X.asOf)))+sw+
    '<div class="dk" tabindex="0" aria-roledescription="slide deck" aria-label="Fulfilment deck"><div class="dk-ctl" data-html2canvas-ignore="true"><button type="button" class="btn ghost" data-dk="prev" aria-label="Previous slide">‹ Previous</button><span class="dk-pos" aria-live="polite"></span><button type="button" class="btn ghost" data-dk="next" aria-label="Next slide">Next ›</button>'+
      '<div class="dk-dots" role="tablist">'+DK.slides.map(function(s,i){return '<button type="button" role="tab" data-dkgo="'+i+'" aria-label="Slide '+(i+1)+': '+esc(s.label)+'"></button>';}).join("")+'</div>'+
      '<span style="flex:1"></span><button type="button" class="btn ghost" data-dk="slides" title="Choose and order the slides">Slides ('+n+' of '+DK.all.length+')</button><button type="button" class="btn ghost dk-pres" data-dk="present" title="Full screen; arrow keys or space move, Esc leaves">Present</button>'+menu+
      '<button type="button" class="btn dk-exit" data-dk="exit">Exit full screen</button></div>'+
      '<div class="dk-prog" data-html2canvas-ignore="true"><i></i></div><div class="dk-stage"><div class="dk-scaler">'+DK.slides.map(function(s,i){return '<section class="dk-slide'+(s.key==="title"?" dk-cover":"")+'" data-dks="'+i+'" data-dkkey="'+s.key+'" data-shotid="dk'+i+'" aria-label="Slide '+(i+1)+' of '+n+': '+esc(s.label)+'"'+(i===DK.i?'':' hidden')+'><div class="dk-inner"><span class="dk-orn" aria-hidden="true"></span>'+
        '<div class="dk-head"><div class="dk-kick">Fulfilment deck · '+(i+1)+' / '+n+'</div><h2 class="dk-h2">'+esc(s.title)+'</h2></div><div class="dk-body">'+s.html()+'</div>'+
        '<div class="dk-foot"><span>Daily FC matched to dispatch · as of '+esc(dLong(X.asOf))+' · late = sent 1–'+X.R.win+' days after the Daily FC day</span><img src="'+LOGO_FULL+'" alt="" class="dk-logo"></div></div></section>';}).join("")+'</div></div><div class="dk-ptr" aria-hidden="true"></div></div>';
  rcWireSwitch(el);var dk=el.querySelector(".dk");
  el.querySelectorAll("[data-dk]").forEach(function(b){b.addEventListener("click",function(e){var a=b.getAttribute("data-dk");if(a==="prev")dkGo(el,DK.i-1);else if(a==="next")dkGo(el,DK.i+1);else if(a==="present")dkPresent(el);else if(a==="exit")dkExitFs(el);else if(a==="slides")dkPicker(el);else if(a==="export"){e.stopPropagation();dkMenu(el);}});});
  el.querySelectorAll("[data-dkx]").forEach(function(b){b.addEventListener("click",function(){dkMenu(el,false);dkExport(el,b.getAttribute("data-dkx"));});});
  el.querySelectorAll("[data-dkgo]").forEach(function(b){b.addEventListener("click",function(){dkGo(el,+b.getAttribute("data-dkgo"));});});
  dk.addEventListener("keydown",function(e){if(e.target.closest("input,select,textarea"))return;var onBtn=e.target.closest("button");
    if(e.key==="ArrowRight"||e.key==="PageDown"||(e.key===" "&&!onBtn)){e.preventDefault();dkGo(el,DK.i+1);}else if(e.key==="ArrowLeft"||e.key==="PageUp"){e.preventDefault();dkGo(el,DK.i-1);}
    else if(e.key==="Home"){e.preventDefault();dkGo(el,0);}else if(e.key==="End"){e.preventDefault();dkGo(el,DK.slides.length-1);}else if(e.key==="Escape"){if(!dk.querySelector(".dk-menu[hidden]")&&dk.querySelector(".dk-menu")){dkMenu(el,false);e.preventDefault();}else if(DK.fs){e.preventDefault();dkExitFs(el);}}});
  var st=el.querySelector(".dk-stage");if(window.ResizeObserver){var last="",ro=new ResizeObserver(function(){var key=st.clientWidth+"x"+(DK.fs?st.clientHeight:0);if(key===last)return;last=key;requestAnimationFrame(function(){dkFit(el);});});if(DK.ro)DK.ro.disconnect();ro.observe(st);DK.ro=ro;}
  dkPointer(el);
  DK.slides.forEach(function(s,i){if(s.wire)s.wire(el.querySelector('[data-dks="'+i+'"]'));});
  dkFit(el);dkShow(el,DK.i,0);}
function dkFit(el){var dk=el.querySelector(".dk"),st=el.querySelector(".dk-stage"),sc=el.querySelector(".dk-scaler");if(!dk||!st||!sc)return;
  var fs=dk.classList.contains("dk-fs"),W=st.clientWidth,flow=!fs&&!DK.fixed&&W<720;st.classList.toggle("flow",flow);
  if(flow){sc.style.transform="";st.style.height="";DK.k=1;return;}
  if(!W)return;var H=fs?st.clientHeight:0,k=fs?Math.min(W/DK_W,H/DK_H):W/DK_W,ox=fs?Math.max(0,(W-DK_W*k)/2):0,oy=fs?Math.max(0,(H-DK_H*k)/2):0;
  st.style.height=fs?"":Math.round(DK_H*k)+"px";sc.style.transform="translate("+ox.toFixed(1)+"px,"+oy.toFixed(1)+"px) scale("+k.toFixed(5)+")";DK.k=k;}
function dkShow(el,i,dir){var n=DK.slides.length,cur=el.querySelector('.dk-slide:not([hidden])'),nx=el.querySelector('[data-dks="'+i+'"]');if(!nx)return;
  if(cur&&cur!==nx)cur.hidden=true;nx.hidden=false;DK.i=i;if(!DK.exporting)lsSet("of_dk_i",i);
  var s=DK.slides[i];if(s.draw&&!DK.drawn[i]){DK.drawn[i]=1;s.draw();}
  el.querySelector(".dk-pos").textContent=(i+1)+" / "+n;el.querySelector(".dk-prog i").style.width=((i+1)/n*100)+"%";
  el.querySelectorAll("[data-dkgo]").forEach(function(b,k){b.setAttribute("aria-selected",k===i?"true":"false");b.classList.toggle("on",k===i);});
  el.querySelector('[data-dk="prev"]').disabled=i===0;el.querySelector('[data-dk="next"]').disabled=i===n-1;
  var inner=nx.querySelector(".dk-inner");
  if(moOK()){if(dir&&inner&&inner.animate)inner.animate([{opacity:0,transform:"translateX("+(dir*16)+"px)"},{opacity:1,transform:"translateX(0)"}],{duration:240,easing:MO_OUT});moCount(nx,".dk-num");}
  nx.querySelectorAll(".dk-ring .arc").forEach(function(a){var off=a.getAttribute("data-off");if(!moOK()){a.style.transition="none";a.style.strokeDashoffset=off;return;}a.style.transition="none";a.style.strokeDashoffset=a.getAttribute("stroke-dasharray");void a.getBoundingClientRect();a.style.transition="stroke-dashoffset 900ms "+MO_OUT+" 120ms";a.style.strokeDashoffset=off;});}
function dkGo(el,i){var n=DK.slides.length;i=Math.max(0,Math.min(n-1,i));if(i===DK.i)return;dkShow(el,i,i>DK.i?1:-1);}
/* Present: the Fullscreen API where allowed, otherwise a full-window overlay; Esc or Exit leaves either */
function dkPresent(el){var dk=el.querySelector(".dk");if(DK.fs){dkExitFs(el);return;}
  dk.classList.add("dk-fs");document.documentElement.classList.add("dk-fs-on");DK.fs="overlay";
  var req=dk.requestFullscreen||dk.webkitRequestFullscreen;
  if(req){try{var p=req.call(dk);if(p&&p.then)p.then(function(){if(DK.fs)DK.fs="api";dkFit(el);}).catch(function(){});else DK.fs="api";}catch(e){}}
  dk.focus({preventScroll:true});dkFit(el);dkIdle(el);}
function dkExitFs(el){var dk=el.querySelector(".dk");DK.fs=null;if(dk)dk.classList.remove("dk-fs","dk-idle");document.documentElement.classList.remove("dk-fs-on");
  var fe=document.fullscreenElement||document.webkitFullscreenElement;if(fe){try{(document.exitFullscreen||document.webkitExitFullscreen).call(document);}catch(e){}}
  if(dk)dkFit(el);}
function dkOnFsChange(){if(!(document.fullscreenElement||document.webkitFullscreenElement)&&DK.fs==="api"){var el=document.getElementById("page");dkExitFs(el);}
  CHARTS.forEach(function(c){try{c.resize();}catch(e){}});}
document.addEventListener("fullscreenchange",dkOnFsChange);document.addEventListener("webkitfullscreenchange",dkOnFsChange);
/* controls and the presenter dot hide after 2 s without the mouse moving */
function dkIdle(el){var dk=el.querySelector(".dk");if(!dk)return;dk.classList.remove("dk-idle");clearTimeout(DK.idleT);DK.idleT=setTimeout(function(){if(DK.fs)dk.classList.add("dk-idle");},2000);}
function dkPointer(el){var dk=el.querySelector(".dk"),ptr=el.querySelector(".dk-ptr");if(!dk||!ptr)return;
  dk.addEventListener("pointermove",function(e){if(!DK.fs)return;dkIdle(el);var onStage=!!e.target.closest(".dk-stage"),z=onStage?dkZone(e):"";ptr.classList.toggle("on",onStage&&e.pointerType!=="touch");
    ptr.classList.toggle("zl",z==="l"&&DK.i>0);ptr.classList.toggle("zr",z==="r"&&DK.i<DK.slides.length-1);ptr.style.transform="translate("+e.clientX+"px,"+e.clientY+"px)";});
  dk.addEventListener("pointerleave",function(){ptr.classList.remove("on","zl","zr");});
  // presenting: the left fifth of the screen goes back, the right fifth goes forward (the dot turns into ‹ / ›); the middle is left to the charts
  var st=el.querySelector(".dk-stage");if(st)st.addEventListener("click",function(e){if(!DK.fs||e.target.closest("button,a,input,select,textarea,.dk-ctl"))return;var z=dkZone(e);if(!z)return;
    e.preventDefault();e.stopPropagation();dkGo(el,DK.i+(z==="r"?1:-1));ptr.classList.toggle("zl",z==="l"&&DK.i>0);ptr.classList.toggle("zr",z==="r"&&DK.i<DK.slides.length-1);},true);}
function dkZone(e){var w=window.innerWidth||1,x=e.clientX/w;return x<0.2?"l":x>0.8?"r":"";}
function dkMenu(el,open){var b=el.querySelector('[data-dk="export"]'),m=el.querySelector(".dk-menu");if(!b||!m)return;open=open==null?m.hidden:open;m.hidden=!open;b.setAttribute("aria-expanded",open?"true":"false");
  if(open){var f=m.querySelector("button");if(f)f.focus();setTimeout(function(){document.addEventListener("click",function off(ev){if(!m.contains(ev.target)){dkMenu(el,false);}document.removeEventListener("click",off);});},0);}}

/* ---------- the Analysis | Deck switch on the 360° page ---------- */
function rcViewSwitch(v){return '<div class="frow dk-sw" data-html2canvas-ignore="true">'+anSeg("rcview",[["cc","Command Center"],["lines","Analysis"],["deck","Deck — day to day & MTD"],["score","Scorecard — day by day"],["dd","Dispatch Data"],["sxc","Size × Channel"]],v)+'</div>';}
function rcWireSwitch(el){el.querySelectorAll("[data-anseg=rcview]").forEach(function(b){b.addEventListener("click",function(){dkView(b.getAttribute("data-v"));});});}
var _pgRcaDK=pgRca;pgRca=function(el){if(DK.fs)dkExitFs(el);var v=lsGet("of_rc_view","lines");if(v==="deck"&&S.rows.length){pgRcDeck(el,slice());return;}
  _pgRcaDK(el);try{rcFullVisual(el);}catch(e){console.error(e);}var ph=el.querySelector(".pagehead");if(ph&&S.rows.length){ph.insertAdjacentHTML("afterend",rcViewSwitch("lines"));rcWireSwitch(el);}rcMotion(el);};
EXTRA_PAGES.rca=pgRca;
