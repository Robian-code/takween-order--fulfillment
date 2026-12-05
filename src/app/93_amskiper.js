/* ================= Dune × skiper-ui (v1.21) =================
   Ideas from nischayhq/skiper-ui (a Next.js / React / motion clone of Skiper UI), rebuilt in the app's own CSS and JS —
   none of its code or packages is loaded:
   - Spotlight cards (its FeatureCard: --x / --y follow the pointer): in Dune every panel, KPI and hero card carries a
     soft gold light and a gold edge that follow the pointer (.am-lit, --mx / --my; one rAF per frame).
   - Theme reveal (its theme-animations: View Transitions with a circle clip-path): changing the theme opens the new one
     in a circle from the Theme box. Browsers without View Transitions just switch.
   - Bezel cards (its MinimalCard layered shadows): Dune KPI tiles read as coins — parchment rim, gold ring — with a
     gold sheen that crosses each value once when the page draws.
   - Pill call to action (its WrapButton): Save into file is a pill with an arrow in a ring that turns on hover;
     buttons give a little on press (scale .96, 150 ms — jakubkrehel/skills better-ui).
   All of it stops with "reduce motion", the spotlight is off on touch screens, and captures (screenshots, e-mail
   images, deck export) never show the light.                                                                     */
function amOn(){return document.documentElement.getAttribute("data-theme")==="abyss";}
function amSpotOk(){return amOn()&&!reducedMotion()&&!(window.matchMedia&&matchMedia("(pointer: coarse)").matches);}
var AM_LIT=null,AM_RAF=0,AM_EV=null;
function amUnlit(){if(AM_LIT){AM_LIT.classList.remove("am-lit");AM_LIT=null;}}
document.addEventListener("pointermove",function(e){if(!amSpotOk()){if(AM_LIT)amUnlit();return;}AM_EV=e;if(AM_RAF)return;
  AM_RAF=requestAnimationFrame(function(){AM_RAF=0;var ev=AM_EV,t=ev&&ev.target&&ev.target.closest?ev.target.closest("#page .kpi, #page .cc-card, #page .v"):null;
    if(AM_LIT!==t)amUnlit();if(!t)return;var r=t.getBoundingClientRect();t.style.setProperty("--mx",Math.round(ev.clientX-r.left)+"px");t.style.setProperty("--my",Math.round(ev.clientY-r.top)+"px");if(AM_LIT!==t){t.classList.add("am-lit");AM_LIT=t;}});},{passive:true});
document.addEventListener("pointerleave",amUnlit);document.addEventListener("pointerdown",function(e){if(e.pointerType==="touch")amUnlit();},{passive:true});
/* ---- chart choreography (Dune, on arrival: a new page or a new theme; slicing stays quick) ----
   Bars rise in a wave (45 ms per bar, 140 ms per series, ease-out), lines draw themselves point by point (a trim-path
   draw), points pop in, rings sweep round. Never on the deck stage, off-screen renders, the e-mail capture (animation
   off) or with reduced motion; a chart that sets its own animation keeps it.                                        */
var AM_UNTIL=0,AM_PG=null,AM_TH=false;
function amFresh(){return performance.now()<AM_UNTIL;}
var _renderPageAm=renderPage;renderPage=function(k){if(amOn()&&!reducedMotion()&&(S.page!==AM_PG||AM_TH))AM_UNTIL=performance.now()+700;AM_PG=S.page;AM_TH=false;_renderPageAm(k);};
function amProg(n){var per=Math.max(10,Math.min(70,1000/Math.max(1,n)));
  return {x:{type:"number",easing:"linear",duration:per,from:NaN,delay:function(c){if(c.type!=="data"||c.xStarted)return 0;c.xStarted=true;return c.index*per;}},
    y:{type:"number",easing:"linear",duration:per,from:function(c){if(c.index===0)return c.chart.chartArea?c.chart.chartArea.bottom:0;var p=c.chart.getDatasetMeta(c.datasetIndex).data[c.index-1];return p?p.getProps(["y"],true).y:NaN;},delay:function(c){if(c.type!=="data"||c.yStarted)return 0;c.yStarted=true;return c.index*per;}}};}
var AM_DONE=window.WeakSet?new WeakSet():null;
function amChoreo(cfg){if(!AM_DONE||AM_DONE.has(cfg))return;AM_DONE.add(cfg);var type=cfg.type,o=cfg.options=cfg.options||{},ds=(cfg.data&&cfg.data.datasets)||[];if(o.animation===false)return;
  if(type==="doughnut"||type==="pie"||type==="polarArea"){o.animation=Object.assign({},o.animation||{},{animateRotate:true,animateScale:true,duration:900,easing:"easeOutQuart"});return;}
  var horiz=o.indexAxis==="y",stacked=!!(o.scales&&((o.scales.x&&o.scales.x.stacked)||(o.scales.y&&o.scales.y.stacked)));
  ds.forEach(function(d,di){if(d.animation!==undefined||d.animations!==undefined)return;var t=d.type||type;
    if(t==="bar")d.animation={duration:stacked?620:700,easing:"easeOutQuart",delay:function(c){return c.type==="data"&&c.mode==="default"?Math.min(c.dataIndex,24)*45+di*140:0;}};
    else if(t==="line"&&d.showLine!==false&&!horiz)d.animations=amProg((d.data||[]).length);
    else if(t==="line"||t==="scatter"||t==="bubble")d.animations={radius:{type:"number",from:0,duration:520,easing:"easeOutQuart",delay:function(c){return c.type==="data"&&c.mode==="default"?Math.min(c.dataIndex,30)*30+di*120:0;}}};});}
var _mkAm=mk;mk=function(id,cfg,target){var el=target||document.getElementById(id);
  if(cfg&&el&&amFresh()&&amOn()&&!reducedMotion()&&!(typeof DK!=="undefined"&&DK.exporting)&&!(window.Chart&&Chart.defaults.animation===false)&&!(el.closest&&el.closest(".dk-scaler,.offscreen,.dk")))try{amChoreo(cfg);}catch(e){console.error(e);}
  return _mkAm(id,cfg,target);};
document.addEventListener("change",function(e){if(e.target&&e.target.id==="optTheme")AM_TH=true;},true);
/* theme reveal: the change is replayed inside a view transition, the new theme opens in a circle from the Theme box */
var AM_VT=false;
document.addEventListener("change",function(e){var sel=e.target;if(!sel||sel.id!=="optTheme"||AM_VT||!document.startViewTransition||reducedMotion())return;e.stopImmediatePropagation();
  var r=sel.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,R=Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y))),de=document.documentElement;
  de.style.setProperty("--vt-x",Math.round(x)+"px");de.style.setProperty("--vt-y",Math.round(y)+"px");de.style.setProperty("--vt-r",R+"px");amUnlit();
  // colours switch at once inside the reveal (no per-element colour transitions: jakubkrehel/skills better-ui)
  // a transition the browser abandons (the window resized, the tab hidden) only skips the circle: its promises are caught
  try{var vt=document.startViewTransition(function(){de.classList.add("am-notrans");AM_VT=true;try{sel.dispatchEvent(new Event("change",{bubbles:true}));}finally{AM_VT=false;}return new Promise(function(res){setTimeout(function(){requestAnimationFrame(function(){de.classList.remove("am-notrans");});res();},0);});});
    if(vt)["ready","finished","updateCallbackDone"].forEach(function(k){if(vt[k]&&vt[k].catch)vt[k].catch(function(){de.classList.remove("am-notrans");});});}
  catch(err){AM_VT=true;try{sel.dispatchEvent(new Event("change",{bubbles:true}));}finally{AM_VT=false;}}},true);

