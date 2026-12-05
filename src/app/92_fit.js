/* ================= Fit to screen — the page balances itself to the screen (v1.20) =================
   Ideas from cruip/tailwind-dashboard-template (a `flex h-screen overflow-hidden` shell whose content area scrolls),
   CoreUI (header · body · footer column), craigrileyuk/tailwind-fluid-typography and theunwindfront/tailwindcss-fluid-scale
   (sizes locked between two viewport widths with clamp()). Rebuilt in the app's own CSS and JS; none of their code is loaded.
   - html.fit: the body never scrolls. Header, slicers and tabs stay; the report area scrolls inside (on phones the
     slicers scroll with the report). Classic (the long page) is one click away: Fit in the header.
   - --u (styles.css): 1px up to 1440 px wide, rising linearly to 1.5px at 3840 px. The build writes every size in px
     as calc(var(--u)*N), so text, padding, gaps and controls scale together; the deck stage and off-screen renders
     reset --u to 1px (they have their own scale).
   - --wh: the measured height of the work area. Chart boxes (relative, flex-1, min-height) and tables (flex-1,
     overflow auto, sticky headers) size from it; a table next to a chart follows the chart's height and scrolls.
   - Chart.js: responsive, no fixed aspect ratio; fonts and bar widths scale with --u.                       */
function fitOn(){return lsGet("of_fit",true)!==false;}
/* Zoom (v1.27, header − 100 % + Reset, like the browser's): one factor on --u, so text, spacing and chart fonts change
   together; kept in this browser. The screen part grows from 1 at 1440 px to 1.5 at 3840 px — but not when the browser
   itself is zoomed out (device pixel ratio below 1): the page then follows the browser instead of growing back. */
var ZOOM_STEPS=[0.5,0.67,0.75,0.8,0.9,1,1.1,1.25,1.5];
function zoomGet(){var z=+lsGet("of_zoom",1);return ZOOM_STEPS.indexOf(z)>=0?z:1;}
function fitBase(){var w=window.innerWidth||1440,dpr=window.devicePixelRatio||1;return dpr<0.99?1:Math.min(1.5,Math.max(1,0.000208333*w+0.7));}
function fitU(){return Math.round(fitBase()*zoomGet()*1000)/1000;}
function fitSetU(){document.documentElement.style.setProperty("--u",fitU()+"px");}
function zoomShow(){var z=zoomGet(),i=ZOOM_STEPS.indexOf(z),w=document.querySelector(".hzoom");if(!w)return;w.querySelector(".hz-v").textContent=Math.round(z*100)+"%";
  w.querySelector('[data-z="-1"]').disabled=i<=0;w.querySelector('[data-z="1"]').disabled=i>=ZOOM_STEPS.length-1;w.querySelector('[data-z="0"]').disabled=z===1;}
function zoomStep(d){var i=ZOOM_STEPS.indexOf(zoomGet()),z=d===0?1:ZOOM_STEPS[Math.max(0,Math.min(ZOOM_STEPS.length-1,i+d))];if(z===zoomGet()&&d!==0)return;
  lsSet("of_zoom",z);fitSetU();fitMeasure();zoomShow();if(S.ready)renderPage(true);toast("Zoom "+Math.round(z*100)+"%"+(z===1?"":" — Reset (or Alt + 0) goes back to 100 %"));}
function fitMeasure(){var de=document.documentElement,s=scrEl(),h=scrIsWin(s)?window.innerHeight:s.clientHeight;de.style.setProperty("--wh",Math.max(320,Math.round(h||0))+"px");}
function fitBalance(){var pg=document.getElementById("page");if(!pg)return;var on=fitOn();
  pg.querySelectorAll(".grid").forEach(function(g){var rows={};Array.prototype.forEach.call(g.children,function(v){if(!v.classList||!v.classList.contains("v"))return;v.classList.remove("fit-follow");if(on){var k=Math.round(v.offsetTop/4);(rows[k]=rows[k]||[]).push(v);}});
    Object.keys(rows).forEach(function(k){var R=rows[k];if(R.length<2||!R.some(function(v){return v.querySelector(":scope > .chartbox");}))return;
      R.forEach(function(v){if(!v.querySelector(":scope > .chartbox")&&v.querySelector(":scope > .tblwrap"))v.classList.add("fit-follow");});});});}
function fitApply(){document.documentElement.classList.toggle("fit",fitOn());var b=document.getElementById("btnFit");if(b){b.setAttribute("aria-pressed",fitOn()?"true":"false");b.classList.toggle("on",fitOn());}fitMeasure();}
/* chart fonts follow --u (not on the deck stage or off-screen renders, which have their own scale) */
function fitFonts(o,u,d){if(!o||typeof o!=="object"||d>7)return;Object.keys(o).forEach(function(k){var v=o[k];if(!v||typeof v!=="object"||Array.isArray(v))return;
  if(k==="font"||k==="titleFont"||k==="bodyFont"||k==="footerFont"){if(typeof v.size==="number")v.size=Math.round(v.size*u*10)/10;return;}if(Object.getPrototypeOf(v)===Object.prototype)fitFonts(v,u,d+1);});}
var FIT_DONE=window.WeakSet?new WeakSet():null;
var _mkFit=mk;mk=function(id,cfg,target){var el=target||document.getElementById(id),u=fitU();
  if(FIT_DONE&&el&&cfg&&cfg.options&&!FIT_DONE.has(cfg.options)&&Math.abs(u-1)>0.001&&!(el.closest&&el.closest(".dk-scaler,.offscreen"))){var o=cfg.options;FIT_DONE.add(o);o.plugins=o.plugins||{};var tt=o.plugins.tooltip=o.plugins.tooltip||{};
    if(!tt.bodyFont)tt.bodyFont={size:12};if(!tt.titleFont)tt.titleFont={size:12,weight:"bold"};fitFonts(o,u,0);}
  if(Math.abs(u-1)>0.001&&cfg&&cfg.data&&!(el&&el.closest&&el.closest(".dk-scaler,.offscreen")))(cfg.data.datasets||[]).forEach(function(ds){if(ds.$fitB)return;ds.$fitB=1;["maxBarThickness","barThickness"].forEach(function(k){if(typeof ds[k]==="number")ds[k]=Math.round(ds[k]*u);});if(ds.maxBarThickness==null&&(ds.type||cfg.type)==="bar")ds.maxBarThickness=Math.round(46*u);});
  return _mkFit(id,cfg,target);};
var _renderPageFit=renderPage;renderPage=function(k){fitMeasure();_renderPageFit(k);}; // fitBalance runs inside 80_ui’s renderPage, before the page position is restored
/* v4.6.2 · the header's height, for the slicer bar that sticks below it (the header now wraps onto a second line when its
   controls do not fit the window) */
(function(){var h=document.querySelector(".appbar");if(!h)return;var R=document.documentElement,last=-1;function set(){var v=Math.round(h.getBoundingClientRect().height);if(v===last)return;last=v;R.style.setProperty("--hdr-h",v+"px");if(typeof navInset==="function")try{navInset();}catch(e){}}
  set();if(window.ResizeObserver)new ResizeObserver(set).observe(h);else addEventListener("resize",set);})();
(function(){var hdr=document.querySelector(".appbar"),em=document.getElementById("btnEmail");if(hdr&&em&&!document.getElementById("btnFit")){var b=document.createElement("button");b.type="button";b.className="hbtn";b.id="btnFit";
    b.title="Fit to screen: the page fits the window — header, slicers and tabs stay, the report scrolls inside. Click for the classic long page.";
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg><span class="lbl">Fit screen</span>';
    var zw=document.createElement("div");zw.className="hzoom";zw.setAttribute("role","group");zw.setAttribute("aria-label","Zoom");
    zw.innerHTML='<button type="button" class="hz-b" data-z="-1" title="Smaller — text and layout (Alt + −)" aria-label="Zoom out">−</button><span class="hz-v" aria-live="polite">100%</span><button type="button" class="hz-b" data-z="1" title="Larger — text and layout (Alt + =)" aria-label="Zoom in">+</button><button type="button" class="hz-r" data-z="0" title="Back to 100 % (Alt + 0)">Reset</button>';
    em.parentNode.insertBefore(zw,em);zw.addEventListener("click",function(e){var t=e.target.closest("[data-z]");if(t&&!t.disabled)zoomStep(+t.getAttribute("data-z"));});
    em.parentNode.insertBefore(b,em);b.addEventListener("click",function(){lsSet("of_fit",!fitOn());fitApply();audit("Layout",fitOn()?"Fit to screen":"Classic");toast(fitOn()?"Fit to screen: the report scrolls inside the window.":"Classic layout: the whole page scrolls.");if(S.ready)renderPage(true);});}
  fitSetU();fitApply();zoomShow();
  document.addEventListener("keydown",function(e){if(!e.altKey||e.ctrlKey||e.metaKey)return;var k=e.key;if(k==="="||k==="+"){e.preventDefault();zoomStep(1);}else if(k==="-"||k==="_"){e.preventDefault();zoomStep(-1);}else if(k==="0"){e.preventDefault();zoomStep(0);}});
  var lastU=fitU(),rt=null;addEventListener("resize",function(){clearTimeout(rt);rt=setTimeout(function(){fitSetU();fitMeasure();var u=fitU();if(Math.abs(u-lastU)>0.02&&S.ready){lastU=u;renderPage(true);}else fitBalance();},150);});
  if(window.ResizeObserver){var ro=new ResizeObserver(function(){fitMeasure();});["report","capture"].forEach(function(id){var e=document.getElementById(id);if(e)ro.observe(e);});}})();
