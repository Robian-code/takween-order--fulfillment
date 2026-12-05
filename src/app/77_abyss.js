/* ================= Dune — 3-tier Overview, motion and live pulse (internal theme id "abyss") =================
   In the Dune theme the Overview opens with a command-center layout built from the same measures:
     1 hero metric — dispatched volume, a change badge and a smooth sparkline
     2 a spline/area trend (Dispatch, Daily FC, CDP per day, with a hover read-out) and radial progress rings
       (Attainment, Fulfillment, FC accuracy) that respond to hover
     3 four metric cards and a dense recent-activity table with status pills
   The rest of the Overview (regions, charts, insights) follows below. When a page opens, cards slide up 20 px with a
   0.08 s stagger (ease-out-cubic) and SVG lines and rings draw in over 1.2 s; Chart.js charts ease in over 1.2 s too.
   Reduced-motion settings switch all of it off. A pulsing green dot in the header marks live data.
   Colours come from the theme variables (--m-disp, --m-dfc, --m-cdp), validated for colour-blind readers on parchment.              */
var AB_LAST=null,AB_THEME=null,AB_MOUNT=false,AB_FIRST=true,AB_SL=null,AB_EASE="cubic-bezier(.33,1,.68,1)";
function abSvg(tag,attrs){var e=document.createElementNS("http://www.w3.org/2000/svg",tag);for(var k in attrs)e.setAttribute(k,attrs[k]);return e;}
/* Catmull-Rom spline through the points, as cubic Béziers */
function abSmooth(p){if(!p.length)return "";if(p.length===1)return "M"+p[0][0]+","+p[0][1];var d="M"+p[0][0].toFixed(1)+","+p[0][1].toFixed(1);
  for(var i=0;i<p.length-1;i++){var p0=p[i-1]||p[i],p1=p[i],p2=p[i+1],p3=p[i+2]||p2,c1x=p1[0]+(p2[0]-p0[0])/6,c1y=p1[1]+(p2[1]-p0[1])/6,c2x=p2[0]-(p3[0]-p1[0])/6,c2y=p2[1]-(p3[1]-p1[1])/6;
    d+="C"+c1x.toFixed(1)+","+c1y.toFixed(1)+" "+c2x.toFixed(1)+","+c2y.toFixed(1)+" "+p2[0].toFixed(1)+","+p2[1].toFixed(1);}return d;}
function abNice(max){if(!(max>0))return {top:1,step:1};var raw=max/4,mag=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/mag,st=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*mag;return {top:Math.ceil(max/st)*st,step:st};}
/* draw-in on mount: strokes from their full length to 0, fills fade in; instant otherwise */
function abDraw(root,animate){Array.prototype.forEach.call(root.querySelectorAll("[data-draw]"),function(p){var L=0;try{L=p.getTotalLength();}catch(e){}if(!L)return;
    p.style.strokeDasharray=L+" "+L;if(!animate){p.style.strokeDashoffset=0;return;}p.style.strokeDashoffset=L;p.getBoundingClientRect();
    requestAnimationFrame(function(){p.style.transition="stroke-dashoffset 1.2s "+AB_EASE;p.style.strokeDashoffset=0;});});
  Array.prototype.forEach.call(root.querySelectorAll("[data-fade]"),function(e){if(!animate){e.style.opacity=1;return;}e.style.opacity=0;requestAnimationFrame(function(){e.style.transition="opacity 1.2s "+AB_EASE;e.style.opacity=1;});});
  Array.prototype.forEach.call(root.querySelectorAll("[data-ring]"),function(c){var C=+c.getAttribute("data-c"),to=+c.getAttribute("data-ring");if(!animate){c.style.strokeDashoffset=to;return;}c.style.strokeDashoffset=C;c.getBoundingClientRect();
    requestAnimationFrame(function(){c.style.transition="stroke-dashoffset 1.2s "+AB_EASE+", opacity .2s, stroke-width .2s";c.style.strokeDashoffset=to;});});
  Array.prototype.forEach.call(root.querySelectorAll("[data-w]"),function(e){var w=e.getAttribute("data-w");if(!animate){e.style.transition="none";e.style.width=w;return;}requestAnimationFrame(function(){e.style.width=w;});});
  Array.prototype.forEach.call(root.querySelectorAll("[data-count]"),function(e){var v=+e.getAttribute("data-count");if(!animate||!isFinite(v)){e.firstChild.nodeValue=fmtKg(v);return;}var t0=performance.now();
    (function step(t){var k=Math.min(1,(t-t0)/1200),ez=1-Math.pow(1-k,3);e.firstChild.nodeValue=fmtKg(v*ez);if(k<1)requestAnimationFrame(step);})(t0);});}
function abLegend(AC){return '<span><i style="background:'+AC.a+'"></i>Dispatch</span><span><i style="background:'+AC.f+'"></i>Daily FC</span><span><i style="background:'+AC.cdp+'"></i>CDP</span>'+(abAttOn()?'<span><i class="ln" style="background:'+AC.good+'"></i>Cumulative attainment (right axis, %)</span>':'');}
/* the theme's chart colours (Dune: validated on parchment #F7F1E1) */
function abCol(){var t=theme();return {a:t.disp||"#1A63A8",f:t.dfc||"#7A5BB0",cdp:t.cdp||"#4F8A2B",good:t.good||"#1F7A4D",ink:t.ink||"#2B2620",sub:t.sub||"#6B5E4A",card:css("--card")||"#F7F1E1",grid:"rgba(91,74,46,.14)",guide:"rgba(91,74,46,.45)"};}
function abDays(sl){var by={};groupBy(sl.rows,["d"]).forEach(function(g){by[g.d]=g.m;});var all=Object.keys(by).sort(),act=all.filter(function(d){return by[d].a>0||by[d].f>0;});return {by:by,all:all,act:act};}

/* ---------- tier 1: hero ---------- */
function abHero(sl,D){var C=abCol(),t=agg(sl.rows),ad=D.act.filter(function(d){return D.by[d].a>0;}),ch=null,lab="";
  if(ad.length>=14){var a=0,b=0;ad.slice(-7).forEach(function(d){a+=D.by[d].a;});ad.slice(-14,-7).forEach(function(d){b+=D.by[d].a;});if(b>0){ch=(a-b)/b;lab="last 7 days vs the 7 before";}}
  if(ch==null&&t.attain!=null){ch=t.attain-1;lab="vs Daily FC";}
  var pts=ad.slice(-31).map(function(d){return D.by[d].a;}),W=420,H=120,mx=Math.max.apply(null,pts.concat([1])),P=pts.map(function(v,i){return [pts.length>1?i/(pts.length-1)*W:W/2,H-8-(v/mx)*(H-24)];});
  var line=abSmooth(P),area=P.length?line+"L"+W+","+H+"L0,"+H+"Z":"";
  return '<div class="cc-card cc-hero lift"><span class="cc-oval" aria-hidden="true"></span><span class="cc-palm" aria-hidden="true"></span><div><div class="cc-lbl">Total dispatched volume · '+esc(periodLabel(sl)||"selected dates")+'</div>'+
    '<div class="cc-big" data-count="'+Math.round(t.a)+'">'+fmtKg(t.a)+'<small>KG</small></div>'+
    '<div class="cc-row">'+(ch!=null?'<span class="cc-badge '+(ch>=0?"up":"down")+'">'+(ch>=0?"▲ +":"▼ −")+Math.abs(ch*100).toFixed(1)+'%</span><span class="cc-sub">'+esc(lab)+'</span>':'')+'</div>'+
    '<div class="cc-meta">Daily FC <b>'+fmtKg(t.f)+' KG</b> · CDP <b>'+fmtKg(t.cdp)+' KG</b>'+(sl.actualTo?' · actuals to <b>'+esc(dLabel(sl.actualTo))+'</b>':'')+'</div></div>'+
    '<div class="cc-spark"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" aria-label="Daily dispatch sparkline"><defs><linearGradient id="ccSpk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+C.a+'" stop-opacity=".30"/><stop offset="1" stop-color="'+C.a+'" stop-opacity="0"/></linearGradient>'+
    '<linearGradient id="ccSpkL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="'+C.a+'"/><stop offset="1" stop-color="'+C.f+'"/></linearGradient></defs>'+
    (area?'<path d="'+area+'" fill="url(#ccSpk)" data-fade/>':'')+(line?'<path d="'+line+'" fill="none" stroke="url(#ccSpkL)" stroke-width="2.5" stroke-linecap="round" data-draw/>':'')+
    (P.length?'<circle cx="'+P[P.length-1][0]+'" cy="'+P[P.length-1][1]+'" r="4" fill="'+C.f+'" stroke="'+C.card+'" stroke-width="2" data-fade/>':'')+'</svg></div></div>';}

/* ---------- tier 2: spline/area trend + radial rings ---------- */
/* Attainment line (cumulative Dispatch ÷ Daily FC on a right-hand % axis, as on the other themes' daily chart) and value
   labels (largest, smallest and latest point, the same thinning as the Chart.js charts) — both switchable on the card */
function abAttOn(){return lsGet("of_ov_att_ccTrend",true)!==false;}
function abTrend(host,sl,D,animate){var att=abAttOn(),lbl=labelsOn("ccTrend"),W=Math.max(320,host.clientWidth||720),H=260,pl=56,pr=att?50:14,pt=16,pb=30,iw=W-pl-pr,ih=H-pt-pb,dates=D.all;host.innerHTML="";if(!dates.length)return;
  var C=abCol(),S3=[["a","Dispatch",C.a],["f","Daily FC",C.f],["cdp","CDP",C.cdp]],mx=0;dates.forEach(function(d){var m=D.by[d];mx=Math.max(mx,m.a,m.f,m.cdp);});var nt=abNice(mx*1.06),X=function(i){return pl+(dates.length>1?i/(dates.length-1)*iw:iw/2);},Y=function(v){return pt+ih-(v/nt.top)*ih;};
  var cum={},cf=0,ca=0,cmx=100;D.act.forEach(function(d){cf+=D.by[d].f;ca+=D.by[d].a;cum[d]=cf?ca/cf*100:null;if(cum[d]!=null)cmx=Math.max(cmx,cum[d]);});var top2=Math.ceil(cmx/25)*25,Y2=function(v){return pt+ih-(v/top2)*ih;};
  var svg=abSvg("svg",{viewBox:"0 0 "+W+" "+H,width:W,height:H,role:"img","aria-label":"Daily Dispatch, Daily FC and CDP"+(att?", with cumulative attainment":"")});
  svg.innerHTML='<defs><linearGradient id="ccArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+C.a+'" stop-opacity=".22"/><stop offset="1" stop-color="'+C.a+'" stop-opacity="0"/></linearGradient></defs>';
  for(var v=0;v<=nt.top+1e-9;v+=nt.step){var y=Y(v);svg.appendChild(abSvg("line",{x1:pl,x2:W-pr,y1:y,y2:y,stroke:C.grid}));var tx=abSvg("text",{x:pl-8,y:y+4,"text-anchor":"end",fill:C.sub,"font-size":"11"});tx.textContent=fmtShort(v);svg.appendChild(tx);}
  var every=Math.max(1,Math.ceil(dates.length/9));var last=dates.length-1;dates.forEach(function(d,i){if(i!==last&&(i%every||last-i<every*0.7))return;var tx=abSvg("text",{x:X(i),y:H-8,"text-anchor":"middle",fill:C.sub,"font-size":"11"});tx.textContent=dLabel(d);svg.appendChild(tx);});
  var act=dates.map(function(d,i){return D.by[d].a>0||D.by[d].f>0?i:-1;}).filter(function(i){return i>=0;});
  var ptsA=act.map(function(i){return [X(i),Y(D.by[dates[i]].a)];});
  if(ptsA.length){var la=abSmooth(ptsA);svg.appendChild(abSvg("path",{d:la+"L"+ptsA[ptsA.length-1][0]+","+(pt+ih)+"L"+ptsA[0][0]+","+(pt+ih)+"Z",fill:"url(#ccArea)","data-fade":""}));}
  S3.slice().reverse().forEach(function(s){var pts=(s[0]==="cdp"?dates.map(function(d,i){return i;}):act).filter(function(i){return s[0]!=="cdp"||D.by[dates[i]].cdp>0;}).map(function(i){return [X(i),Y(D.by[dates[i]][s[0]])];});if(!pts.length)return;
    svg.appendChild(abSvg("path",{d:abSmooth(pts),fill:"none",stroke:s[2],"stroke-width":s[0]==="a"?2.6:s[0]==="f"?2:1.6,"stroke-linecap":"round","stroke-dasharray":s[0]==="cdp"?"5 5":"","data-draw":s[0]==="cdp"?null:""}));});
  Array.prototype.forEach.call(svg.querySelectorAll('[data-draw="null"]'),function(p){p.removeAttribute("data-draw");});
  var cumPts=act.filter(function(i){return cum[dates[i]]!=null;}).map(function(i){return [X(i),Y2(cum[dates[i]]),i];});
  if(att&&cumPts.length){for(var v2=0;v2<=top2+1e-9;v2+=25){var t2=abSvg("text",{x:W-pr+8,y:Y2(v2)+4,"text-anchor":"start",fill:C.sub,"font-size":"11"});t2.textContent=v2+"%";svg.appendChild(t2);}
    svg.appendChild(abSvg("path",{d:abSmooth(cumPts),fill:"none",stroke:C.good,"stroke-width":2,"stroke-linecap":"round",class:"cc-att","data-draw":""}));
    cumPts.forEach(function(q){svg.appendChild(abSvg("circle",{cx:q[0],cy:q[1],r:2.4,fill:C.good,"data-fade":""}));});}
  if(lbl){var g=abSvg("g",{class:"cc-lbls","data-fade":""}),boxes=[]; // every day gets a label where it fits; a label never covers another (v1.25)
    var LC={a:css("--lbl-disp")||C.ink,f:css("--lbl-dfc")||C.f,att:css("--lbl-attain")||C.good};
    function lab(x,y,txt,col,below){var w=txt.length*6+4,h=12,yy=below?y+15:y-7;if(yy-h<pt-2)yy=y+15;if(yy>pt+ih+2)yy=y-7;
      var anc=x>W-pr-24?"end":x<pl+24?"start":"middle",x0=anc==="end"?x-w:anc==="start"?x:x-w/2,b={x:x0,y:yy-h+2,w:w,h:h};
      if(boxes.some(function(o){return b.x<o.x+o.w&&o.x<b.x+b.w&&b.y<o.y+o.h&&o.y<b.y+b.h;}))return;boxes.push(b);
      var t=abSvg("text",{x:x,y:yy,"text-anchor":anc,fill:col,"font-size":"10","font-weight":"700",stroke:C.card,"stroke-width":"3","paint-order":"stroke"});t.textContent=txt;g.appendChild(t);}
    function order(key){var ix=act.filter(function(i){return D.by[dates[i]][key]>0;});if(!ix.length)return [];var val=function(i){return D.by[dates[i]][key];},mxI=ix.reduce(function(a,b){return val(b)>val(a)?b:a;}),mnI=ix.reduce(function(a,b){return val(b)<val(a)?b:a;});
      return [mxI,mnI,ix[ix.length-1]].concat(ix).filter(function(v,j,a){return a.indexOf(v)===j;});} // the highest, lowest and last first, then every other day
    var oa=order("a"),of=order("f"),n=Math.max(oa.length,of.length);
    for(var q=0;q<n;q++){if(q<oa.length){var ia=oa[q],ba=D.by[dates[ia]];lab(X(ia),Y(ba.a),fmtShort(ba.a),LC.a,ba.f>ba.a);}
      if(q<of.length){var jf=of[q],bf=D.by[dates[jf]];lab(X(jf),Y(bf.f),fmtShort(bf.f),LC.f,!(bf.f>bf.a));}}
    if(att&&cumPts.length){for(var r=cumPts.length-1;r>=0;r--){var cq=cumPts[r];lab(cq[0],cq[1],(Math.round(cum[dates[cq[2]]]*10)/10)+"%",LC.att,false);}}
    svg.appendChild(g);}
  var guide=abSvg("line",{y1:pt,y2:pt+ih,stroke:C.guide,"stroke-dasharray":"3 3",opacity:0});svg.appendChild(guide);
  var dots=S3.map(function(s){var c=abSvg("circle",{r:4.5,fill:C.card,stroke:s[2],"stroke-width":2,opacity:0});svg.appendChild(c);return c;});
  var hit=abSvg("rect",{x:pl,y:pt,width:iw,height:ih,fill:"transparent",style:"cursor:crosshair"});svg.appendChild(hit);host.appendChild(svg);
  var tip=document.createElement("div");tip.className="cc-tip";host.appendChild(tip);
  hit.addEventListener("mousemove",function(e){var r=svg.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,i=Math.max(0,Math.min(dates.length-1,Math.round((x-pl)/iw*(dates.length-1)))),m=D.by[dates[i]],gx=X(i);
    guide.setAttribute("x1",gx);guide.setAttribute("x2",gx);guide.setAttribute("opacity",1);S3.forEach(function(s,k){var val=m[s[0]];dots[k].setAttribute("cx",gx);dots[k].setAttribute("cy",Y(val));dots[k].setAttribute("opacity",(s[0]!=="a"||m.a>0||m.f>0)&&(s[0]!=="cdp"||val>0)?1:0);});
    tip.innerHTML='<b>'+esc(dLabel(dates[i],true))+'</b><br><span class="k">Dispatch</span> '+fmtKg(m.a)+' KG<br><span class="k">Daily FC</span> '+fmtKg(m.f)+' KG<br><span class="k">CDP</span> '+fmtKg(m.cdp)+' KG'+(m.fulfil!=null?'<br><span class="k">Fulfillment</span> <b>'+fmtPct(m.fulfil,1)+'</b>':'')+(att&&cum[dates[i]]!=null?'<br><span class="k">Cumulative attainment</span> <b>'+cum[dates[i]].toFixed(1)+'%</b>':'');
    var px=gx*r.width/W,left=px+14;if(left+170>r.width)left=px-180;tip.style.left=left+"px";tip.style.top="18px";tip.style.opacity=1;});
  hit.addEventListener("mouseleave",function(){guide.setAttribute("opacity",0);dots.forEach(function(d){d.setAttribute("opacity",0);});tip.style.opacity=0;});
  abDraw(host,animate);}
function abRings(sl){var C=abCol(),t=agg(sl.rows),R=[["fulfil","Fulfillment",C.good,84,t.fulfil],["attain","Attainment",C.a,64,t.attain],["fcacc","FC accuracy",C.f,44,t.fcacc]],sw=12;
  var svg='<svg viewBox="0 0 200 200" aria-label="Progress rings">'+R.map(function(r){var C=2*Math.PI*r[3],v=r[4]==null?0:Math.max(0,Math.min(1,r[4]));
      return '<circle cx="100" cy="100" r="'+r[3]+'" fill="none" stroke="'+C.grid+'" stroke-width="'+sw+'"/><circle class="cc-ring" data-k="'+r[0]+'" cx="100" cy="100" r="'+r[3]+'" fill="none" stroke="'+r[2]+'" stroke-width="'+sw+'" stroke-linecap="round" transform="rotate(-90 100 100)" stroke-dasharray="'+C.toFixed(2)+'" style="stroke-dashoffset:'+C.toFixed(2)+'" data-c="'+C.toFixed(2)+'" data-ring="'+(C*(1-v)).toFixed(2)+'"/>';}).join("")+
    '<text x="100" y="98" text-anchor="middle" fill="'+C.ink+'" font-size="26" font-weight="700" letter-spacing="-1" id="ccRv">'+esc(fmtPct(t.fulfil,1))+'</text><text x="100" y="118" text-anchor="middle" fill="'+C.sub+'" font-size="11" id="ccRk">Fulfillment</text></svg>';
  return '<div class="cc-card"><div class="cc-head"><h3>Performance</h3><span class="cc-sub">hover a ring</span></div><div class="cc-rings">'+svg+'<div class="cc-rl">'+
    R.map(function(r){return '<div class="cc-ri" data-k="'+r[0]+'"><i style="background:'+r[2]+'"></i><span>'+r[1]+'</span><b>'+esc(fmtPct(r[4],1))+'</b></div>';}).join("")+
    '<div class="cc-sub" style="margin-top:4px">Rings fill to 100%; Attainment can exceed it.</div></div></div></div>';}
function abWireRings(root,sl){var t=agg(sl.rows),V={fulfil:["Fulfillment",t.fulfil],attain:["Attainment",t.attain],fcacc:["FC accuracy",t.fcacc]},box=root.querySelector(".cc-rings");if(!box)return;
  function on(k){box.classList.toggle("hov",!!k);box.querySelectorAll("[data-k]").forEach(function(e){e.classList.toggle("on",e.getAttribute("data-k")===k);});var x=V[k||"fulfil"];
    root.querySelector("#ccRv").textContent=fmtPct(x[1],1);root.querySelector("#ccRk").textContent=x[0];}
  box.querySelectorAll("[data-k]").forEach(function(e){e.addEventListener("mouseenter",function(){on(e.getAttribute("data-k"));});e.addEventListener("mouseleave",function(){on(null);});});}

/* ---------- tier 3: four metric cards + recent activity ---------- */
function abKpis(sl){var t=agg(sl.rows),pf=function(x){return Math.max(0,Math.min(100,(x||0)*100)).toFixed(1)+"%";};
  var C=[["Daily FC",fmtKg(t.f),"KG","Dispatch covers "+fmtPct(t.attain,1),t.attain,false],["CDP",fmtKg(t.cdp),"KG","Dispatch ÷ CDP "+fmtPct(t.cov,1),t.cov,false],
    ["Shortfall","("+fmtKg(-t.short)+")","KG",(t.f?fmtPct(-t.short/t.f,1):"—")+" of Daily FC",t.f?-t.short/t.f:0,true],["Oversupply",fmtKg(t.over),"KG",(t.f?fmtPct(t.over/t.f,1):"—")+" of Daily FC",t.f?t.over/t.f:0,false]];
  return '<div class="cc-kpis">'+C.map(function(c){return '<div class="cc-card lift"><div class="cc-lbl">'+c[0]+'</div><div class="cc-kv'+(c[5]?" bad":"")+'">'+c[1]+'<small>'+c[2]+'</small></div><div class="cc-sub">'+esc(c[3])+'</div><div class="cc-bar"><i data-w="'+pf(c[4])+'"></i></div></div>';}).join("")+'</div>';}
function abActivity(sl,D){var days=D.act.slice(-2),B=bands(),rows=sl.rows.filter(function(r){return (r.k==="a"||r.k==="f")&&days.indexOf(r.d)>=0;});
  var G=groupBy(rows,["d","bp","p","ch"]).sort(function(a,b){return b.d<a.d?-1:b.d>a.d?1:Math.max(b.m.f,b.m.a)-Math.max(a.m.f,a.m.a);}).filter(function(g){return g.m.f>0||g.m.a>0;}),top=[];
  days.slice().reverse().forEach(function(d){top=top.concat(G.filter(function(g){return g.d===d;}).sort(function(a,b){return Math.max(b.m.f,b.m.a)-Math.max(a.m.f,a.m.a);}).slice(0,6));});
  function st(m){if(!m.f&&m.a>0)return ["nofc","No Daily FC"];if(m.a>1.1*m.f)return ["over","Over-dispatched"];if(m.fulfil!=null&&m.fulfil>=B.good)return ["ok","Fulfilled"];if(m.fulfil!=null&&m.fulfil>=B.warn)return ["part","Partial"];return ["short","Short"];}
  var cn=function(bp){return !bp||bp==="(none)"?"—":(typeof custName==="function"&&custName(bp))?custName(bp):bp;};
  return '<div class="cc-card cc-actw"><div class="cc-head"><h3>Recent activity</h3><span><span class="cc-sub">'+(days.length?esc(days.map(function(d){return dLabel(d);}).join(" & "))+' · largest orders · </span>':'')+'<button type="button" class="cc-more" data-ccgo="customers">All customers →</button></span></div>'+
    (top.length?'<div class="tblwrap"><table class="cc-act"><thead><tr><th>Date</th><th>Customer</th><th>Channel</th><th>Product</th><th>Daily FC</th><th>Dispatch</th><th>Fulfillment</th><th>Status</th></tr></thead><tbody>'+
      top.map(function(g){var s=st(g.m);return '<tr data-ccbp="'+esc(g.bp||"")+'" title="'+esc(g.bp&&g.bp!=="(none)"?"Filter to this customer":"")+'"><td>'+esc(dLabel(g.d))+'</td><td>'+esc(cn(g.bp))+'</td><td>'+esc(g.ch||"")+'</td><td>'+esc(g.p)+'</td><td>'+fmtKg(g.m.f)+'</td><td>'+fmtKg(g.m.a)+'</td><td>'+fmtPct(g.m.fulfil,1)+'</td><td><span class="pill '+s[0]+'">'+s[1]+'</span></td></tr>';}).join("")+'</tbody></table></div>':emptyBox("No dispatch or Daily FC on the latest days."))+'</div>';}

/* ---------- Overview in Dune ---------- */
var _pgOverviewA=pgOverview;pgOverview=function(el){_pgOverviewA(el);if(!isAbyss())return;var sl=slice();if(!sl.rows.length)return;
  var orb=el.querySelector(".orbwrap");if(orb)orb.remove();var oldK=el.querySelector(":scope > .kpis");if(oldK)oldK.remove();
  var D=abDays(sl),AC=abCol(),cc=document.createElement("div");cc.className="cc";
  cc.innerHTML=abHero(sl,D)+'<div class="cc-mid"><div class="cc-card"><div class="cc-head"><h3>Dispatch vs Daily FC</h3><span class="cc-ctl" data-html2canvas-ignore="true"><label class="lblchk" title="Cumulative attainment (Dispatch ÷ Daily FC) as a line on a right-hand % axis"><input type="checkbox" data-ccatt'+(abAttOn()?' checked':'')+'> Attainment line</label><label class="lblchk" title="Show values on this chart"><input type="checkbox" data-cclbl'+(labelsOn("ccTrend")?' checked':'')+'> Labels</label></span></div>'+
    '<div class="cc-leg" id="ccLeg">'+abLegend(AC)+'</div><div class="cc-trend" id="ccTrend"></div></div>'+abRings(sl)+'</div>'+abKpis(sl)+abActivity(sl,D);
  var hero=el.querySelector(".hero");if(hero&&hero.nextSibling)el.insertBefore(cc,hero.nextSibling);else el.insertBefore(cc,el.firstChild);
  AB_SL=sl;abTrend(cc.querySelector("#ccTrend"),sl,D,AB_MOUNT);abDraw(cc.querySelector(".cc-hero"),AB_MOUNT);abDraw(cc.querySelector(".cc-rings"),AB_MOUNT);abDraw(cc.querySelector(".cc-kpis"),AB_MOUNT);abWireRings(cc,sl);
  function redraw(){var h=cc.querySelector("#ccTrend");abTrend(h,sl,abDays(sl),false);cc.querySelector("#ccLeg").innerHTML=abLegend(abCol());}
  cc.querySelector("[data-ccatt]").addEventListener("change",function(e){lsSet("of_ov_att_ccTrend",e.target.checked);redraw();});
  cc.querySelector("[data-cclbl]").addEventListener("change",function(e){S.labelOv.ccTrend=e.target.checked;redraw();});
  cc.querySelectorAll("[data-ccbp]").forEach(function(tr){tr.addEventListener("click",function(){var bp=tr.getAttribute("data-ccbp");if(bp&&bp!=="(none)")applyFilters({bp:[bp]},"customers");});});
  var go=cc.querySelector("[data-ccgo]");if(go)go.addEventListener("click",function(){goPage("customers");});};
/* motion: staggered entrance when a page opens (or the theme switches to Dune); Chart.js eases in over 1.2 s then */
function abEnter(page){var sel=".pagehead,.sumhead,.cc-hero,.cc-mid > .cc-card,.cc-kpis > .cc-card,.cc-actw,.cc-tk,#page > .kpis > .kpi,.grid > section.v,.sumwrap";var els=Array.prototype.filter.call(page.querySelectorAll(sel),function(e){return e.offsetParent!==null;});
  if(AB_FIRST){AB_FIRST=false;els=Array.prototype.slice.call(document.querySelectorAll("#slicebar > .sl,#tabs button")).concat(els);}
  els.forEach(function(e,i){e.style.setProperty("--i",Math.min(i,16));e.classList.remove("ab-in");void e.offsetWidth;e.classList.add("ab-in");e.addEventListener("animationend",function h(){e.classList.remove("ab-in");e.removeEventListener("animationend",h);});});}
var _renderPageA=renderPage;renderPage=function(k){var th=document.documentElement.getAttribute("data-theme");AB_MOUNT=isAbyss()&&!reducedMotion()&&S.ready&&(S.page!==AB_LAST||th!==AB_THEME);if(S.ready){AB_LAST=S.page;AB_THEME=th;}
  try{_renderPageA(k);}finally{var m=AB_MOUNT;AB_MOUNT=false;if(m)abEnter(document.getElementById("page"));}};
var _baseOptsA=baseOpts;baseOpts=function(o){var r=_baseOptsA(o);if(AB_MOUNT&&!(o&&o.noAnim))r.animation={duration:1200,easing:"easeOutCubic"};return r;};
var AB_RT=null;addEventListener("resize",function(){clearTimeout(AB_RT);AB_RT=setTimeout(function(){var h=document.getElementById("ccTrend");if(h&&isAbyss()&&AB_SL)abTrend(h,AB_SL,abDays(AB_SL),false);},200);});
(function(){var ub=document.getElementById("userBadge");if(!ub||document.getElementById("livePulse"))return;var s=document.createElement("span");s.className="livepulse";s.id="livePulse";s.title="Live — showing the data loaded in this dashboard";
  s.innerHTML='<i></i>Live';ub.parentNode.insertBefore(s,ub);})();
