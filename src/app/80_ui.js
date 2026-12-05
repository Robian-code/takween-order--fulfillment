
/* ================= Use Monthly FC · fixed tables & steady scrolling · screenshot without slicers ================= */
/* --- Use Monthly FC (like "Use budget" on Sales Executive): off removes Monthly FC from every page --- */
function useMfc(){return lsGet("of_use_mfc",true)!==false;}
var _filterRows2=filterRows;filterRows=function(f,skip){var r=_filterRows2(f,skip);return useMfc()?r:r.filter(function(x){return x.k!=="m";});};
var _agg2=agg;agg=function(rows){var o=_agg2(rows);if(!useMfc()){o.m=null;o.udp=null;o.V=Object.assign({},o.V,{MFC:NaN});}return o;};
var _renderChips2=renderChips;renderChips=function(){_renderChips2();if(useMfc())return;var box=document.getElementById("chips");
  var c='<span class="chip" title="Use Monthly FC is off — Monthly FC is left out of every page, chart, email and export">Monthly FC: off<button type="button" data-mfcon aria-label="Turn Monthly FC back on">×</button></span>';
  var clr=box.querySelector(".clear");if(clr)clr.insertAdjacentHTML("beforebegin",c);else box.insertAdjacentHTML("beforeend",c);};
function setUseMfc(on){lsSet("of_use_mfc",!!on);_cache={};var cb=document.getElementById("optMfc");if(cb)cb.checked=!!on;audit("Use Monthly FC",on?"on":"off");renderSlicers();renderPage();}
(function(){var cb=document.getElementById("optMfc");if(cb){cb.checked=useMfc();cb.addEventListener("change",function(){setUseMfc(cb.checked);});}
  document.getElementById("chips").addEventListener("click",function(e){if(e.target.closest("[data-mfcon]")){e.stopPropagation();setUseMfc(true);}},true);})();
var _extraSheets2=extraSheets;extraSheets=function(wb,sl,byDims,add){_extraSheets2(wb,sl,byDims,add);
  if(!useMfc()&&wb.Sheets.Filters)XLSX.utils.sheet_add_aoa(wb.Sheets.Filters,[["Monthly FC","Left out (Use Monthly FC is off)"]],{origin:-1});};

/* --- tables don't move: keep the page and every table where they were when slicers change --- */
var _renderPage2=renderPage,_lastPage=null;
/* the element that scrolls the report: the report area itself in Fit to screen (the whole capture on phones), else the window */
function scrEl(){var r=document.getElementById("report"),c=document.getElementById("capture"),ov=function(e){return e&&/(auto|scroll)/.test(getComputedStyle(e).overflowY);};
  return ov(r)?r:ov(c)?c:(document.scrollingElement||document.documentElement);}
function scrIsWin(s){return s===document.scrollingElement||s===document.documentElement||s===document.body;}
function viewTop(){var s=scrEl(),sb=document.getElementById("slicebar"),r=sb&&getComputedStyle(sb).position==="sticky"&&scrIsWin(s)?sb.getBoundingClientRect().bottom:0;return Math.max(0,r,scrIsWin(s)?0:s.getBoundingClientRect().top);}
renderPage=function(k){var el=document.getElementById("page"),same=_lastPage===S.page&&!!el,tabs=[],ai=-1,at=0,sc=scrEl(),x=sc.scrollLeft,y=sc.scrollTop;
  if(same){Array.prototype.forEach.call(el.querySelectorAll(".tblwrap"),function(t){tabs.push([t.scrollTop,t.scrollLeft]);});el.style.minHeight=el.offsetHeight+"px";
    // anchor on the first panel still in view, so it stays put even when panels above change height. When the report scrolls inside the
    // window (Fit to screen) the first panel that starts inside the view is the anchor: the browser does not anchor inside that box.
    var win=scrIsWin(sc),top=viewTop(),bot=win?window.innerHeight:sc.getBoundingClientRect().bottom,vs=el.querySelectorAll(".v, .sumwrap, .kpis"),i,r;
    if(!win)for(i=0;i<vs.length;i++){r=vs[i].getBoundingClientRect();if(r.top>=top-1&&r.top<bot-8){ai=i;at=r.top;break;}}
    if(ai<0)for(i=0;i<vs.length;i++){r=vs[i].getBoundingClientRect();if(r.bottom>top+8){ai=i;at=r.top;break;}}}
  _renderPage2(k);_lastPage=S.page;if(typeof fitBalance==="function"){try{fitBalance();}catch(e){}} // Fit to screen row balancing changes heights: before the position is restored
  if(same){Array.prototype.forEach.call(el.querySelectorAll(".tblwrap"),function(t,i){if(tabs[i]){t.scrollTop=tabs[i][0];t.scrollLeft=tabs[i][1];}});
    sc.scrollTo(x,y);var v2=ai>=0?el.querySelectorAll(".v, .sumwrap, .kpis")[ai]:null;if(v2&&y>0)sc.scrollBy(0,v2.getBoundingClientRect().top-at);
    requestAnimationFrame(function(){el.style.minHeight="";});}};
var _goPage2=goPage;goPage=function(p){_lastPage=null;_goPage2(p);var s=scrEl();if(!scrIsWin(s))s.scrollTo(0,0);};

/* --- screenshots: hide slicers & chips on request; tables print in full on full-page captures --- */
function shotHideSl(){return lsGet("of_shot_hide_sl",false)===true;}
var _shotPrefs2=shotPrefs;shotPrefs=function(){var p=_shotPrefs2();if(shotHideSl()){p.slicers="none";p.chips=false;}return p;};
if(window.html2canvas){var _h2c=window.html2canvas;window.html2canvas=function(el,opts){opts=opts||{};var full=!!opts.onclone,oc=opts.onclone,area=!full&&el&&el.id==="capture";
  opts.onclone=function(doc){doc.documentElement.classList.add(full?"shot-full":"shot-area");
    // Fit to screen scrolls the report inside the window: a capture lays the page out in full (an area pick keeps the screen as it is)
    if(!area)doc.documentElement.classList.remove("fit");
    if(shotHideSl()){var sb=doc.getElementById("slicebar"),ch=doc.getElementById("chips");if(full){if(sb)sb.style.display="none";}else{if(sb)sb.style.visibility="hidden";if(ch)ch.style.visibility="hidden";}}
    if(oc)return oc.apply(this,arguments);};
  return _h2c(el,opts);};}
(function(){var cb=document.getElementById("shotHideSl");if(cb){cb.checked=shotHideSl();cb.addEventListener("click",function(e){e.stopPropagation();});cb.addEventListener("change",function(){lsSet("of_shot_hide_sl",cb.checked);toast(cb.checked?"Screenshots will leave out the slicers and filter chips.":"Screenshots will include the slicers again.");});}
  var q=document.getElementById("shotQuick");if(q)q.addEventListener("click",function(){document.getElementById("shotMenu").classList.add("hidden");
    var o=Object.assign({},_shotPrefs2(),{slicers:"none",chips:false});setTimeout(function(){shootFull(o);},60);});})();
/* ---------- Takween corporate logo in the top-right corner of every page, in every theme ---------- */
function corpLogo(){var pg=document.getElementById("page");if(!pg||pg.querySelector(":scope > .corplogo"))return;var i=document.createElement("img");i.className="corplogo";i.src=LOGO_TILE;i.alt="Takween — 180 Takween Solutions";pg.insertBefore(i,pg.firstChild);}
var _renderPageL=renderPage;renderPage=function(k){_renderPageL(k);try{corpLogo();}catch(e){}};
