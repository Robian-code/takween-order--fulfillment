/* ================= v3.0.1 · clicking and moving between pages faster (no number changes) =================
   Measured on the Fulfillment 360° page with one month (27,000 rows): about 10,000 elements, and every button of the
   daily stand-up drew the whole page again (0.3–0.5 s here, more on a laptop). Each drawing also made the browser work
   out the layout of the whole page over and over: about 90 times on one opening of that page, because a few helpers
   changed an element and then read its size or position, element by element.
   - pagePartDone: after one part of a page is drawn again on its own, the steps renderPage runs after a page (click
     targets, sign-in rules, the drill, Excel, chart-style and screenshot buttons) run again; each skips what it marked.
   - moStagger (the entrance motion) and fitBalance (fit to screen): all changes first, one layout, then all reads or the
     rest, instead of one layout per element. The same classes end on the same elements.
   - css: a CSS variable a theme does not define is remembered as empty until the next page drawing, instead of asking
     the browser again for every chart colour. */
function pagePartDone(el){el=el||document.getElementById("page");
  try{wireClicks(el);}catch(e){}try{applyAuthAttrs(el);}catch(e){}
  try{drMark();}catch(e){}try{cxMark();}catch(e){}try{csMark();}catch(e){}try{spMarkCams();}catch(e){}}
moStagger=function(nodes){if(!moOK())return;var L=Array.prototype.slice.call(nodes);if(!L.length)return;
  L.forEach(function(n){n.classList.remove("mo-in");});void L[0].offsetWidth; /* one layout restarts every entrance */
  L.forEach(function(n,i){n.style.setProperty("--i",Math.min(i,8));n.classList.add("mo-in");});};
fitBalance=function(){var pg=document.getElementById("page");if(!pg)return;var on=fitOn(),G=[];
  pg.querySelectorAll(".grid").forEach(function(g){var V=Array.prototype.filter.call(g.children,function(v){return v.classList&&v.classList.contains("v");});V.forEach(function(v){v.classList.remove("fit-follow");});G.push(V);});
  if(!on)return;
  /* the reads: visuals in the same row share their top (a grid placed lower moves every visual in it alike) */
  var R=G.map(function(V){var rows={};V.forEach(function(v){var k=Math.round(v.offsetTop/4);(rows[k]=rows[k]||[]).push(v);});return rows;});
  R.forEach(function(rows){Object.keys(rows).forEach(function(k){var L=rows[k];if(L.length<2||!L.some(function(v){return v.querySelector(":scope > .chartbox");}))return;
    L.forEach(function(v){if(!v.querySelector(":scope > .chartbox")&&v.querySelector(":scope > .tblwrap"))v.classList.add("fit-follow");});});});};
var CSS_MISS=Object.create(null),_cssZ=css;
css=function(n){if(CSS_MISS[n])return "";var v=_cssZ(n);if(!v)CSS_MISS[n]=1;return v;};
var _renderPageZ=renderPage;renderPage=function(){CSS_MISS=Object.create(null);return _renderPageZ.apply(this,arguments);};
/* ---------- results that are remembered until their inputs change ----------
   With a million rows, opening the 360° page again took 3 s and the Overview 2 s although nothing had changed: about ten
   summaries were worked out again from all the rows on every drawing (the council facts, the full-picture levels, the
   overview rows, the stand-up orders, the delay-loaded rows, the Overview's insights, the base row filter …). Each is now
   remembered with everything it reads in its key:
   - its arguments (an object by its identity: the engine's results and row lists are replaced, never changed, when the
     data changes) and, where it reads them, the dashboard's slicers (S.f, as text);
   - the data (the cache object the engine itself uses, the rows array and its length, the data epoch FAST_EP), the
     compiled formulas, Use Monthly FC, the item and customer masters and the Meridian rows;
   - the settings and the stand-up notes, as text, taken again at every page drawing, every saved setting, every stored
     view preference and every stand-up save.
   A remembered result is shared: in a test run (window.__TEST__) it is frozen, so a caller that changed one would fail
   loudly. tests/speed-v301.cjs draws every page with this on and off and compares the pages. */
var ZM_ON=true,ZM={c:null,q:"",s:null,dirty:true,m:new Map(),hits:0,miss:0},ZM_ID=new WeakMap(),ZM_N=0;
function zid(o){if(o==null)return "_";if(typeof o!=="object"&&typeof o!=="function")return typeof o+":"+String(o);var v=ZM_ID.get(o);if(!v){v=++ZM_N;ZM_ID.set(o,v);}return "#"+v;}
function zSlow(){var st="";try{st=typeof suStore==="function"?JSON.stringify(suStore()):"";}catch(e){st="?";}return JSON.stringify(S.settings||{})+"|"+st;}
function zQuick(){return zid(_cache)+"|"+zid(S.rows)+"|"+S.rows.length+"|"+FAST_EP+"|"+fastFnVer()+"|"+(useMfc()?1:0)+"|"+zid(S.im)+"|"+zid(S.cm)+"|"+zid(S.mt)+"|"+(S.mt&&S.mt.v||0)+"|"+JSON.stringify(S.scope||null)+"|"+(S.role||"");}
function zStore(){var q=zQuick();if(q!==ZM.q){ZM.q=q;ZM.m=new Map();ZM.dirty=true;}
  if(ZM.dirty){ZM.dirty=false;var s=zSlow();if(s!==ZM.s){ZM.s=s;ZM.m=new Map();}}
  return ZM.m;}
function zDirty(){ZM.dirty=true;}
function zKeep(v,deep){if(!window.__TEST__||window.__ZFREEZE===false||!v||typeof v!=="object")return v; /* timing runs switch the test-only freezing off: freezing a list of a million rows costs time a real session never spends */Object.freeze(v);if(deep)(Array.isArray(v)?v:Object.keys(v).map(function(k){return v[k];})).forEach(function(x){if(x&&typeof x==="object"&&!Object.isFrozen(x))Object.freeze(x);});return v;}
function zMemo(name,fn,keyOf,opt){opt=opt||{};var limit=opt.limit||400;
  return function(){if(!ZM_ON||!S.ready)return fn.apply(this,arguments);var k;try{k=keyOf.apply(null,arguments);}catch(e){return fn.apply(this,arguments);}if(k==null)return fn.apply(this,arguments);k=name+"|"+k;
    var M=zStore();if(M.has(k)){ZM.hits++;var e=M.get(k);M.delete(k);M.set(k,e);return e;} /* most recent last */
    ZM.miss++;var v=fn.apply(this,arguments);zKeep(v,opt.deep);M.set(k,v);
    var n=0;M.forEach(function(x,kk){if(kk.indexOf(name+"|")===0)n++;});if(n>limit){var it=M.keys();for(var r=it.next();!r.done&&n>limit;r=it.next()){if(r.value.indexOf(name+"|")===0){M.delete(r.value);n--;}}}
    return v;};}
function zF(){var f=Object.assign({},S.f);return JSON.stringify(f);}
function zSl(sl){return sl?(sl.from||"")+"~"+(sl.to||"")+"~"+zid(sl.rows):"_";}
/* the drawings and the saves that may change what the settings key reads */
var _renderPageZM=renderPage;renderPage=function(){zDirty();return _renderPageZM.apply(this,arguments);};
var _saveSettingsZM=saveSettings;saveSettings=function(){zDirty();return _saveSettingsZM.apply(this,arguments);};
var _lsSetZM=lsSet;lsSet=function(){var r=_lsSetZM.apply(this,arguments);zDirty();return r;};
if(typeof suSave==="function"){var _suSaveZM=suSave;suSave=function(){var r=_suSaveZM.apply(this,arguments);zDirty();return r;};}
var _suRedrawZM=suRedraw;suRedraw=function(){zDirty();return _suRedrawZM.apply(this,arguments);};
/* the remembered functions */
/* only the row filters the 360° panels ask for again and again (the dates and slicers, or the slicers with no dates); a slicer
   list's own filter (skip) is not kept, and at most six lists are: each can hold a million rows */
filterRows=zMemo("filterRows",filterRows,function(f,skip){return skip?null:JSON.stringify(f||{});},{limit:6});
insights=zMemo("insights",insights,function(sl){return zSl(sl)+"|"+zF();},{deep:true});
dailySeries=zMemo("dailySeries",dailySeries,function(sl){return zSl(sl);});
dkData=zMemo("dkData",dkData,function(sl){return (sl&&sl.to||"")+"|"+zF();});
/* one order at a time (fdOrder in 94_fdelta.js) is not remembered: it is cheap, its list is new every time, and the delta adds its own fields to that order */
suOrders=zMemo("suOrders",suOrders,function(lines){return lines&&lines.length>1?zid(lines):null;},{deep:true});
cnFacts=zMemo("cnFacts",cnFacts,function(sl,focus){return zSl(sl)+"|"+zF()+"|"+(focus||"");});
dkFull=zMemo("dkFull",dkFull,function(lines,over){return zid(lines)+"|"+zid(over);});
dkFullLevels=zMemo("dkFullLevels",dkFullLevels,function(R,p,day){return zid(R)+"|"+p+"|"+(day||"");},{deep:true});
ovdRows=zMemo("ovdRows",ovdRows,function(D,sl,d){return zid(D)+"|"+zSl(sl)+"|"+d;});
ntRows=zMemo("ntRows",ntRows,function(sl){return zSl(sl)+"|"+zF();},{deep:true});
exData=zMemo("exData",exData,function(sl){return zSl(sl)+"|"+zF();});
if(window.__TEST__)window.__ZS={on:function(v){if(v!==undefined){ZM_ON=!!v;ZM.m=new Map();ZM.q="";}return ZM_ON;},stats:function(){return {hits:ZM.hits,miss:ZM.miss,size:ZM.m.size};},reset:function(){ZM.hits=0;ZM.miss=0;}};
