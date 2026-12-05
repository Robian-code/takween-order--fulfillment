/* ================= v3.0.14 · Hallmark redesign of Glass, Dark and Dune (Light, the corporate theme, untouched) =================
   You approved the design (the preview with Overview, Fulfillment 360° and Data in the three themes) and asked for it on the
   most used screens first. How it is built:
   - One switch: <html data-hm="glass|dark|dune"> while one of those three is the theme in force (System counts as Dark
     while the computer is in dark mode). Light — and System in light mode — never carries it, so every rule of the redesign
     (styles.css, the block that starts "v3.0.14 · Hallmark") leaves the corporate look exactly as it was.
   - The system: one set of tokens per theme (--hm-*), one type scale, sentence-case labels, controls 32–40 px, tables with
     horizontal rules only, the slicer label inside its control, the corporate touches (Takween Gothic heads, the wave at the
     top right, the logo tile, numbered exhibits, the source line and a brand strip at the foot).
   - Two drawings made from figures the pages already show (nothing new is counted):
       · Fulfillment 360°, Analysis: "Where the ordered KG went" — one bar of the ordered KG split into on time in full,
         sent but changed, dispatched late and backlog (rcSlice, the same figures as the tiles under it);
       · Data: "In the dashboard now" beside the drop zone — one line per tab that carries a count (Files, Masters and
         cleaning, Sales, Quality), read from the tab bar itself; each line opens its tab.
     Both are drawn on every theme and shown only under data-hm, so Light stays as it was.
   Nothing is sent anywhere and no library is added. Every id, handler and test hook stays where it was. */
function hmTheme(){var a=document.documentElement.getAttribute("data-theme");
  if(a==="glass")return "glass";if(a==="abyss")return "dune";if(a==="dark")return "dark";
  if(!a||a==="system"){try{return window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"";}catch(e){return "";}}
  return "";}
function hmApply(){var t=hmTheme(),r=document.documentElement;if(t){if(r.getAttribute("data-hm")!==t)r.setAttribute("data-hm",t);}else if(r.hasAttribute("data-hm"))r.removeAttribute("data-hm");}
(function(){hmApply();
  try{new MutationObserver(hmApply).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});}catch(e){}
  try{var mq=window.matchMedia("(prefers-color-scheme: dark)");if(mq.addEventListener)mq.addEventListener("change",hmApply);else if(mq.addListener)mq.addListener(hmApply);}catch(e){}})();

/* ---------- Fulfillment 360°: where the ordered KG went ---------- */
var HM_WENT=[["ok","On time, in full","otif"],["chg","Sent, but changed","changed"],["late","Dispatched late","timing"],["miss","Backlog, not dispatched","missed"]];
function hmWentHtml(R){var tot=0;HM_WENT.forEach(function(x){tot+=Math.max(0,R[x[2]]||0);});if(!(R.f>0)||!(tot>0))return "";
  var note={ok:fmtKg((R.by.exact||0)+(R.by.pack||0))+" KG as ordered on the day",chg:"quality "+fmtKg(R.by.quality)+", size "+fmtKg(R.by.size)+", category "+fmtKg(R.by.cat)+" KG",
    late:fmtKg(R.by.late)+" KG sent after the Daily FC day",miss:"short "+fmtKg(R.by.short)+", nothing dispatched "+fmtKg(R.by.none)+" KG"};
  var lab=HM_WENT.map(function(x){return x[1]+" "+fmtPct(R[x[2]],1);}).join(", ");
  return '<section class="hm-only hm-went" aria-labelledby="hmWentH"><div class="hm-went-h"><h3 id="hmWentH">Where the ordered KG went</h3><span>'+esc(fmtKg(R.f))+' KG in '+esc(fmtKg(R.lines.length))+' order lines</span></div>'+
    '<div class="hm-bar" role="img" aria-label="'+esc(lab)+'">'+HM_WENT.map(function(x){var v=Math.max(0,R[x[2]]||0);return v>0?'<i class="hm-s-'+x[0]+'" style="flex-grow:'+(v/tot*1000).toFixed(1)+'"></i>':'';}).join("")+'</div>'+
    '<div class="hm-went-k">'+HM_WENT.map(function(x){return '<div><div class="hm-k"><span class="hm-sw hm-s-'+x[0]+'" aria-hidden="true"></span>'+esc(x[1])+'</div><div class="hm-v">'+esc(fmtPct(R[x[2]],1))+'</div><p>'+esc(note[x[0]])+'</p></div>';}).join("")+'</div></section>';}
function hmWentMount(el){var k=el.querySelector("#page > .kpis:not(.rc-cat)")||el.querySelector(":scope > .kpis:not(.rc-cat)");if(!k||!el.querySelector(".kpis.rc-cat"))return;
  var R=null;try{R=rcSlice(slice());}catch(e){return;}if(!R)return;var h=hmWentHtml(R);if(!h)return;var box=document.createElement("div");box.innerHTML=h;k.parentNode.insertBefore(box.firstChild,k);}
var _pgRcaHM=pgRca;pgRca=function(el){_pgRcaHM(el);try{hmWentMount(el);}catch(e){console.error(e);}};EXTRA_PAGES.rca=pgRca;

/* ---------- Data: in the dashboard now ---------- */
var HM_NOW=[["files","Files"],["masters","Masters and cleaning"],["sales","Sales"],["quality","Quality"]];
function hmNowMount(el){var drop=el.querySelector("#drop"),sec=drop&&drop.closest("section.v"),bar=el.querySelector(".dt-tabs");if(!sec||!bar||sec.querySelector(".hm-now"))return;
  var rows=HM_NOW.map(function(x){var b=bar.querySelector('[data-dt="'+x[0]+'"]');if(!b)return "";var badge=b.querySelector(".dt-b"),v=badge?badge.textContent.trim():"";
    var ok=v==="✓"||(/^\d+$/.test(v)&&x[0]==="files"),st=!v?"":(v==="✓"?"Loaded":x[0]==="files"?v+(v==="1"?" file":" files"):x[0]==="quality"?v+(v==="1"?" note":" notes"):v);
    return '<li><span class="hm-chip '+(ok?"hm-ok":v?"hm-warn":"hm-none")+'">'+esc(st||"Nothing yet")+'</span><span class="hm-now-n">'+esc(x[1])+'</span><button type="button" class="hm-lnk" data-hm-dt="'+x[0]+'" aria-label="Open '+esc(x[1])+'">Open</button></li>';}).join("");
  if(!rows)return;var box=document.createElement("div");box.className="hm-only hm-now";
  box.innerHTML='<h4>In the dashboard now</h4><ul>'+rows+'</ul>';sec.classList.add("hm-load");sec.appendChild(box);
  box.querySelectorAll("[data-hm-dt]").forEach(function(b){b.addEventListener("click",function(){var t=bar.querySelector('[data-dt="'+b.getAttribute("data-hm-dt")+'"]');if(t){t.click();t.focus();}});});}
var _pgDataHM=pgData;pgData=function(el){_pgDataHM(el);try{hmNowMount(el);}catch(e){console.error(e);}};
if(window.__TEST__)window.__HM={theme:hmTheme,went:function(){var R=rcSlice(slice());return {f:R.f,otif:R.otif,changed:R.changed,timing:R.timing,missed:R.missed};}};
