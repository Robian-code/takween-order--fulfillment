/* ================= 360° day widgets — Dune only (v1.22) =================
   From a "home widgets" build prompt, only what carries meaning for fulfilment data:
   - its live energy card → On time in full, day by day: a glowing gold line over the period, a cursor riding it with a
     dashed drop line, and a big reading of the day under the cursor; the line lights up behind the cursor.
   - its thermostat → a 270° tick dial for the selected day's on time in full: ticks light up to the value, the colour
     runs red → amber → green through the fulfilment bands, the knob and the glow follow, the value springs (damped,
     a small overshoot) from day to day, and an On track / Watch / Act now pill cross-fades when the band changes.
   - its music card → the failure pulse: one bar per day (not fulfilled KG, mirrored about a centre line) that lights
     up as the replay passes it, with previous / play-pause / next buttons that drive one shared day player.
   Left out on purpose (decoration, not data): the beat, the spinning cover, the floating cards.
   Motion: one requestAnimationFrame loop, only while something moves and the widgets are on screen; every frame is a
   pure function of time and a few anchors. On arrival the replay runs once through the period and stops on the latest
   day (it ends complete); Play replays. Reduced motion: no replay, no spring — the latest day, still; the buttons step.
   Honest labels: "Replaying", "Paused", "Latest day" — never "Live" (the data is daily, not live).                 */
var DW={key:"",x:-1,playing:false,t0:0,x0:0,raf:0,V:null,pg:null,th:null,arrive:false};
var DW_SEC=0.5,DW_SPRING={k:80,c:10},DW_COL={bad:[240,106,91],warn:[242,181,68],good:[61,214,140]};
function dwOn(){return document.documentElement.getAttribute("data-theme")==="abyss";}
function dwNow(){return performance.now()/1000;}
function dwDays(R){var by={};(R.lines||[]).forEach(function(f){var o=by[f.d]||(by[f.d]={d:f.d,f:0,ok:0});o.f+=f.f;f.al.forEach(function(a){if(a.cause==="exact"||a.cause==="pack")o.ok+=a.kg;});});
  return Object.keys(by).sort().map(function(d){var o=by[d];o.miss=Math.max(0,o.f-o.ok);o.otif=o.f?o.ok/o.f:0;return o;}).filter(function(o){return o.f>0.5;});}
function dwSpring(from,to,s){if(s<=0)return from;var w=Math.sqrt(DW_SPRING.k),z=DW_SPRING.c/(2*w),wd=w*Math.sqrt(1-z*z);return to+(from-to)*Math.exp(-z*w*s)*(Math.cos(wd*s)+((z*w)/wd)*Math.sin(wd*s));}
function dwMix(a,b,k){k=Math.max(0,Math.min(1,k));return [0,1,2].map(function(i){return Math.round(a[i]+(b[i]-a[i])*k);});}
function dwColor(v){var B=bands();if(v>=B.good)return DW_COL.good;if(v>=B.warn)return dwMix(DW_COL.warn,DW_COL.good,(v-B.warn)/Math.max(1e-6,B.good-B.warn));return dwMix(DW_COL.bad,DW_COL.warn,v/Math.max(1e-6,B.warn));}
function dwBand(v){var B=bands();return v>=B.good?"ok":v>=B.warn?"watch":"act";}
function dwPos(now){var V=DW.V;if(!V)return 0;var n=V.days.length;if(!DW.playing)return DW.x;var x=DW.x0+Math.max(0,now-DW.t0)/DW_SEC;if(x>=n-1){x=n-1;DW.playing=false;DW.x=x;}return x;}
function dwWeekday(d){try{return new Date(d+"T00:00:00Z").toLocaleDateString("en-GB",{weekday:"short",timeZone:"UTC"});}catch(e){return "";}}
var DW_ID=0;
function dwHtml(V){var id="dw"+(++DW_ID),n=V.days.length,last=V.days[n-1],B=bands();
  var ticks="";for(var i=0;i<49;i++){var a=(-135+270*i/48)*Math.PI/180,s=Math.sin(a),c=Math.cos(a);ticks+='<line x1="'+(150+98*s).toFixed(2)+'" y1="'+(158-98*c).toFixed(2)+'" x2="'+(150+110*s).toFixed(2)+'" y2="'+(158-110*c).toFixed(2)+'"/>';}
  var mx=Math.max.apply(null,V.days.map(function(o){return o.miss;}).concat([1]));
  var bars=V.days.map(function(o,j){return '<span data-j="'+j+'" style="height:calc(var(--u) * '+(6+80*o.miss/mx).toFixed(1)+')" title="'+esc(dLabel(o.d)+": "+fmtKg(o.miss)+" KG not fulfilled")+'"></span>';}).join("");
  return '<div class="dw">'+
    '<article class="dw-card dw-line" tabindex="0" aria-label="On time in full, day by day — arrow keys step through the days, Space plays or pauses">'+
      '<svg class="dw-svg" aria-hidden="true"><defs><linearGradient id="'+id+'a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9A24A" stop-opacity=".34"/><stop offset="1" stop-color="#C9A24A" stop-opacity="0"/></linearGradient>'+
        '<filter id="'+id+'b" x="-10%" y="-60%" width="120%" height="220%"><feGaussianBlur stdDeviation="6"/></filter><filter id="'+id+'h" x="-10%" y="-100%" width="120%" height="300%"><feGaussianBlur stdDeviation="18"/></filter>'+
        '<filter id="'+id+'d" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="5"/></filter><clipPath id="'+id+'c"><rect class="dw-clip" x="0" y="0" width="0" height="2000"/></clipPath></defs>'+
        '<path class="dw-area" fill="url(#'+id+'a)"/><line class="dw-tgt"/><path class="dw-dim"/><g clip-path="url(#'+id+'c)"><path class="dw-haze" filter="url(#'+id+'h)"/><path class="dw-glow" filter="url(#'+id+'b)"/><path class="dw-ln"/></g>'+
        '<line class="dw-drop"/><g class="dw-cur"><circle r="17" class="dw-halo" filter="url(#'+id+'d)"/><circle r="7.5" fill="#fff"/></g><text class="dw-tgtl" text-anchor="end"></text></svg>'+
      '<p class="dw-k">On time in full · day by day</p><p class="dw-v"><span class="dw-num">'+(last.otif*100).toFixed(1)+'</span><span class="dw-u">%</span></p>'+
      '<p class="dw-sub"><span class="dw-date"></span><span class="dw-kg"></span></p>'+
      '<p class="dw-pill"><span class="dw-dot"></span><span class="dw-pl">Latest day</span></p></article>'+
    '<article class="dw-card dw-dial" aria-label="On time in full, selected day"><div class="dw-glowl"></div>'+
      '<svg class="dw-dsvg" viewBox="0 0 300 300" aria-hidden="true"><g class="dw-ticks">'+ticks+'</g><g class="dw-knob"><circle r="9.5" class="dw-kglow"/><circle r="7.5" fill="#fff"/></g></svg>'+
      '<p class="dw-dk">On time in full</p><p class="dw-dv"><span class="dw-dnum">'+Math.round(last.otif*100)+'%</span></p><p class="dw-dd"></p>'+
      '<p class="dw-mode"><span class="dw-m dw-m-ok">On track</span><span class="dw-m dw-m-watch">'+pv("Watch","Near target")+'</span><span class="dw-m dw-m-act">'+pv("Act now","Below target")+'</span></p></article>'+
    '<article class="dw-card dw-pulse" aria-label="Not fulfilled, day by day"><div class="dw-heat"></div>'+
      '<p class="dw-pk">Not fulfilled · day by day</p><p class="dw-pv"></p><p class="dw-ps"></p>'+
      '<div class="dw-bars">'+bars+'</div>'+
      '<div class="dw-tr"><button type="button" class="dw-prev" aria-label="Previous day"><svg viewBox="0 0 18 18" aria-hidden="true"><rect x="1" y="0.5" width="2.6" height="17" rx="0.6"/><path d="M16.6 0.6v16.8L4.4 9z"/></svg></button>'+
        '<button type="button" class="dw-play" aria-label="Play"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="dw-ico-play" d="M7 3.2v17.6c0 .8.9 1.3 1.6.8l13-8.8a1 1 0 0 0 0-1.6l-13-8.8C7.9 1.9 7 2.4 7 3.2z"/><g class="dw-ico-pause"><rect x="5" y="2.5" width="5" height="19" rx="0.8"/><rect x="14" y="2.5" width="5" height="19" rx="0.8"/></g></svg></button>'+
        '<button type="button" class="dw-next" aria-label="Next day"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M1.4 0.6v16.8L13.6 9z"/><rect x="14.4" y="0.5" width="2.6" height="17" rx="0.6"/></svg></button>'+
        '<button type="button" class="dw-open" title="Open this day on the dashboard">Open day</button></div></article></div>';}
/* geometry of the line card: measured, so the SVG draws in screen pixels (no stretched strokes) */
function dwLayout(V){var svg=V.root.querySelector(".dw-svg"),r=svg.getBoundingClientRect(),W=Math.max(200,Math.round(r.width)),H=Math.max(120,Math.round(r.height));svg.setAttribute("viewBox","0 0 "+W+" "+H);V.W=W;V.H=H;
  var n=V.days.length,u=parseFloat(getComputedStyle(V.root).getPropertyValue("--u"))||1,L=36*u,Rr=36*u,top=H*(W<520?0.6:0.47),bot=H-28*u,B=bands(),lo=Math.min.apply(null,V.days.map(function(o){return o.otif;}).concat([B.warn]))-0.05,hi=1;lo=Math.max(0,Math.floor(lo*20)/20);
  V.X=function(i){return n>1?L+i*(W-L-Rr)/(n-1):W/2;};V.Y=function(v){return bot-(v-lo)/Math.max(1e-6,hi-lo)*(bot-top);};
  V.px=function(x){return n>1?L+x*(W-L-Rr)/(n-1):W/2;};V.py=function(x){var a=Math.floor(x),b=Math.min(n-1,a+1),k=x-a;return V.Y(V.days[a].otif)*(1-k)+V.Y(V.days[b].otif)*k;};
  var d=V.days.map(function(o,i){return (i?"L":"M")+V.X(i).toFixed(1)+" "+V.Y(o.otif).toFixed(1);}).join("");
  ["dw-dim","dw-haze","dw-glow","dw-ln"].forEach(function(c){V.root.querySelector("."+c).setAttribute("d",d);});
  V.root.querySelector(".dw-area").setAttribute("d",d+"L"+V.X(n-1).toFixed(1)+" "+H+"L"+V.X(0).toFixed(1)+" "+H+"Z");
  var ty=V.Y(B.good),tg=V.root.querySelector(".dw-tgt"),tl=V.root.querySelector(".dw-tgtl");if(B.good>lo){tg.setAttribute("x1",L);tg.setAttribute("x2",W-Rr);tg.setAttribute("y1",ty.toFixed(1));tg.setAttribute("y2",ty.toFixed(1));tl.setAttribute("x",(W-Rr).toFixed(1));tl.setAttribute("y",(ty-6).toFixed(1));tl.textContent=fmtPct(B.good,0)+" target";}else{tg.setAttribute("display","none");tl.textContent="";}
  V.root.querySelector(".dw-clip").setAttribute("height",H);V.root.querySelector(".dw-drop").setAttribute("y2",H);}
function dwDay(V,i){var o=V.days[i],n=V.days.length,q=function(s){return V.root.querySelector(s);};
  q(".dw-num").textContent=(o.otif*100).toFixed(1);q(".dw-date").textContent=dwWeekday(o.d)+" "+dLabel(o.d)+" · day "+(i+1)+" of "+n;q(".dw-kg").textContent=fmtKg(o.ok)+" of "+fmtKg(o.f)+" KG on time, in full";
  q(".dw-dd").textContent=dLabel(o.d);q(".dw-dial").setAttribute("data-band",dwBand(o.otif));
  q(".dw-pv").innerHTML=fmtKg(o.miss)+'<small>KG</small>';q(".dw-ps").textContent=fmtPct(o.f?o.miss/o.f:0,1)+" of "+dLabel(o.d)+"’s Daily FC";
  q(".dw-heat").style.opacity=(0.25+0.75*Math.min(1,(o.f?o.miss/o.f:0)/0.4)).toFixed(3);
  V.bars.forEach(function(b,j){b.className=j<i?"lit":j===i?"cur":"";});}
function dwState(V){var n=V.days.length,end=!DW.playing&&Math.round(DW.x)>=n-1,q=function(s){return V.root.querySelector(s);};
  V.root.classList.toggle("dw-playing",DW.playing);q(".dw-pl").textContent=DW.playing?"Replaying":end?"Latest day":"Paused";
  var pb=q(".dw-play");pb.setAttribute("aria-label",DW.playing?"Pause":end?"Replay the period":"Play");}
function dwFrame(now){var V=DW.V;DW.raf=0;if(!V||!V.root.isConnected)return;var n=V.days.length,x=dwPos(now),i=Math.max(0,Math.min(n-1,Math.round(x))),red=reducedMotion();
  if(i!==V.i){V.i=i;V.spr={from:V.val,to:V.days[i].otif*100,at:now};dwDay(V,i);}
  V.val=red?V.spr.to:dwSpring(V.spr.from,V.spr.to,now-V.spr.at);
  var cx=V.px(x),cy=V.py(x);V.cur.setAttribute("transform","translate("+cx.toFixed(1)+" "+cy.toFixed(1)+")");V.drop.setAttribute("x1",cx.toFixed(1));V.drop.setAttribute("x2",cx.toFixed(1));V.drop.setAttribute("y1",(cy+6).toFixed(1));V.clip.setAttribute("width",Math.max(0,cx).toFixed(1));
  var v=Math.max(0,Math.min(100,V.val)),col=dwColor(v/100),acc=col.join(" "),knob=-135+270*v/100;V.dialCard.style.setProperty("--accent",acc);
  V.ticks.forEach(function(t,j){var deg=-135+270*j/48;if(deg<=knob+0.01){t.style.stroke="rgb("+acc+")";t.style.strokeOpacity=(0.5+0.5*(knob>-135?(deg+135)/(knob+135):1)).toFixed(3);}else{t.style.stroke="";t.style.strokeOpacity="";}});
  var ka=knob*Math.PI/180;V.knob.setAttribute("transform","translate("+(150+104*Math.sin(ka)).toFixed(2)+" "+(158-104*Math.cos(ka)).toFixed(2)+")");V.dnum.textContent=Math.round(V.val)+"%";
  dwState(V);
  if((DW.playing||now-V.spr.at<2.2)&&V.vis&&!red)DW.raf=requestAnimationFrame(function(ts){dwFrame(ts/1000);});}
function dwKick(){if(DW.raf)cancelAnimationFrame(DW.raf);DW.raf=requestAnimationFrame(function(ts){dwFrame(ts/1000);});}
function dwSet(x,play){var V=DW.V;if(!V)return;var n=V.days.length,now=dwNow();DW.x=Math.max(0,Math.min(n-1,x));DW.playing=!!play&&!reducedMotion()&&n>1;if(DW.playing){DW.x0=DW.x;DW.t0=now;}dwKick();}
function dwToggle(){var V=DW.V;if(!V)return;var n=V.days.length,now=dwNow();if(DW.playing){DW.x=Math.round(dwPos(now));DW.playing=false;dwKick();return;}
  var i=Math.round(DW.x);if(reducedMotion()){dwSet(i>=n-1?0:i+1,false);return;}dwSet(i>=n-1?0:i,true);}
function dwMount(el,R,sl){if(!dwOn()||lsGet("of_rc_view","lines")==="deck")return;var days=dwDays(R);if(days.length<2)return;
  var after=el.querySelector(".kpis.rc-cat")||el.querySelector(".kpis");if(!after)return;var key=sl.from+"|"+sl.to,n=days.length;
  var V={days:days,i:-1,val:0,vis:true};after.insertAdjacentHTML("afterend",dwHtml(V));V.root=after.nextElementSibling;
  V.cur=V.root.querySelector(".dw-cur");V.drop=V.root.querySelector(".dw-drop");V.clip=V.root.querySelector(".dw-clip");V.dialCard=V.root.querySelector(".dw-dial");V.ticks=[].slice.call(V.root.querySelectorAll(".dw-ticks line"));V.knob=V.root.querySelector(".dw-knob");V.dnum=V.root.querySelector(".dw-dnum");V.bars=[].slice.call(V.root.querySelectorAll(".dw-bars span"));
  var fresh=DW.arrive,same=DW.key===key&&DW.x>=0;DW.arrive=false;DW.V=V;DW.key=key;if(DW.raf){cancelAnimationFrame(DW.raf);DW.raf=0;}
  var last=days[n-1];V.val=last.otif*100;V.spr={from:V.val,to:V.val,at:-1e9};
  if(fresh&&!reducedMotion()){DW.x=0;DW.playing=true;DW.x0=0;DW.t0=dwNow()+0.45;V.val=days[0].otif*100;V.spr={from:0,to:V.val,at:dwNow()};}
  else if(same&&!fresh){DW.x=Math.min(n-1,DW.x);if(DW.playing){DW.x0=DW.x;DW.t0=dwNow();}}else{DW.x=n-1;DW.playing=false;}
  dwLayout(V);
  // the player: buttons, keys, the pointer over the line, a click on a bar
  V.root.querySelector(".dw-prev").addEventListener("click",function(){dwSet(Math.round(dwPos(dwNow()))-1,false);});
  V.root.querySelector(".dw-next").addEventListener("click",function(){dwSet(Math.round(dwPos(dwNow()))+1,false);});
  V.root.querySelector(".dw-play").addEventListener("click",dwToggle);
  V.root.querySelector(".dw-open").addEventListener("click",function(){var o=V.days[Math.max(0,V.i)];if(o)applyFilters({from:o.d,to:o.d});});
  V.bars.forEach(function(b,j){b.addEventListener("click",function(){dwSet(j,false);});});
  var line=V.root.querySelector(".dw-line"),xAt=function(e){var r=line.getBoundingClientRect(),px=(e.clientX-r.left)*(V.W/Math.max(1,r.width)),L=V.px(0),Rx=V.px(n-1);return (px-L)/Math.max(1,Rx-L)*(n-1);};
  line.addEventListener("pointermove",function(e){if(e.pointerType==="touch"&&!e.isPrimary)return;DW.playing=false;DW.x=Math.max(0,Math.min(n-1,xAt(e)));dwKick();});
  line.addEventListener("pointerleave",function(){if(!DW.playing){DW.x=Math.round(DW.x);dwKick();}});
  line.addEventListener("click",function(e){dwSet(Math.round(xAt(e)),false);});
  line.addEventListener("keydown",function(e){var i=Math.round(dwPos(dwNow()));if(e.key==="ArrowRight"){e.preventDefault();dwSet(i+1,false);}else if(e.key==="ArrowLeft"){e.preventDefault();dwSet(i-1,false);}else if(e.key==="Home"){e.preventDefault();dwSet(0,false);}else if(e.key==="End"){e.preventDefault();dwSet(n-1,false);}else if(e.key===" "||e.key==="Enter"){e.preventDefault();dwToggle();}});
  if(window.ResizeObserver){var ro=new ResizeObserver(function(){if(!V.root.isConnected){ro.disconnect();return;}dwLayout(V);dwKick();});ro.observe(line);}
  if(window.IntersectionObserver){var io=new IntersectionObserver(function(es){if(!V.root.isConnected){io.disconnect();return;}var vis=es[es.length-1].isIntersecting&&!document.hidden;
    if(!vis&&V.vis&&DW.playing){DW.x=dwPos(dwNow());DW.x0=DW.x;}V.vis=vis;if(vis){if(DW.playing){DW.x0=DW.x;DW.t0=dwNow();}dwKick();}});io.observe(V.root);}
  dwKick();}
// arriving (a new page or a new theme) replays the period; slicing keeps the selected day
var _renderPageDW=renderPage;renderPage=function(k){var th=document.documentElement.getAttribute("data-theme");DW.arrive=S.page!==DW.pg||th!==DW.th;DW.pg=S.page;DW.th=th;_renderPageDW(k);};
var _pgRcaDW=pgRca;pgRca=function(el){_pgRcaDW(el);try{var sl=slice();if(S.rows.length&&sl.from&&sl.to)dwMount(el,rcSlice(sl),sl);}catch(e){console.error(e);}};EXTRA_PAGES.rca=pgRca;
