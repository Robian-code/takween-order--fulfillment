/* ================= v3.0.9 · Data page in groups — a few clicks instead of one long page =================
   You asked for the Data page to be friendlier: instead of every card piled one under another, the page opens with
   "Load data" on top and the cards in groups behind tabs: Files, Masters & cleaning, Sales, Builder, Depots, Quality,
   Save & backup, and All (the whole page as before). Each tab says what is in it. The tab you chose is remembered in
   this browser. Nothing is removed: every card is still there, in the same order, under its tab.
   Loads last, so it groups every card the other modules put on the page. */
var DT_GROUPS=[
  {k:"files",label:"Files",re:/^Loaded files/i},
  {k:"masters",label:"Masters & cleaning",re:/^(Item master|Customer master|Master data|Master cleaning|Source lookup)/i},
  {k:"sales",label:"Sales",re:/^(Sales actual|Meridian)/i},
  {k:"build",label:"Builder",re:/^Compiled Data builder/i},
  {k:"depots",label:"Depots",re:/^Depot cleaner/i},
  {k:"quality",label:"Quality",re:/^(Data quality|Definitions)/i},
  {k:"keep",label:"Save & backup",re:/^(Backup|Keep the data)/i}];
var DT_PIN=/^Load data/i;
function dtTab(){var t=lsGet("of_data_tab",null);if(t&&(t==="all"||DT_GROUPS.some(function(g){return g.k===t;})))return t;return window.__TEST__?"all":"files";}
function dtGroupOf(sec){var t=((sec.querySelector(":scope > .vt h3")||{}).textContent||"").trim();if(DT_PIN.test(t))return "pin";
  for(var i=0;i<DT_GROUPS.length;i++)if(DT_GROUPS[i].re.test(t))return DT_GROUPS[i].k;return "files";}
function dtBadge(k,secs){
  if(k==="files")return S.datasets.length?String(S.datasets.length):"";
  if(k==="masters"){var n=(S.im?1:0)+(S.cm?1:0),nn=mmNewTotal();return (n?n+" of 2":"")+(nn?(n?" · ":"")+fmtKg(nn)+" new":"");} /* v4.7.0 */
  if(k==="sales")return (S.sales||[]).length?"✓":"";
  if(k==="quality"){var w=0;secs.forEach(function(s){w+=s.querySelectorAll(".watch .w.r,.watch .w.a").length;});return w?String(w):"";}
  return "";}
function dtApply(el){var grid=el.querySelector(".grid");if(!grid||grid.querySelector(":scope > .dt-tabs"))return;
  var secs=Array.prototype.filter.call(grid.children,function(c){return c.matches("section.v");}),by={};
  secs.forEach(function(s){var g=dtGroupOf(s);s.setAttribute("data-dtg",g);(by[g]=by[g]||[]).push(s);});
  var groups=DT_GROUPS.filter(function(g){return by[g.k]&&by[g.k].length;});if(groups.length<2)return;
  var cur=dtTab();if(cur!=="all"&&!by[cur])cur=groups[0].k;
  var bar=document.createElement("div");bar.className="dt-tabs";bar.setAttribute("role","tablist");bar.setAttribute("aria-label","Data page sections");bar.setAttribute("data-html2canvas-ignore","true");
  bar.innerHTML=groups.concat([{k:"all",label:"All"}]).map(function(g){var b=g.k==="all"?"":dtBadge(g.k,by[g.k]);
    return '<button type="button" role="tab" data-dt="'+g.k+'" aria-selected="'+(g.k===cur)+'"'+(g.k===cur?' class="on"':'')+'>'+esc(g.label)+(b?' <span class="dt-b">'+esc(b)+'</span>':'')+'</button>';}).join("");
  var pin=by.pin&&by.pin[by.pin.length-1];if(pin&&pin.nextSibling)grid.insertBefore(bar,pin.nextSibling);else grid.insertBefore(bar,grid.firstChild);
  function show(k){secs.forEach(function(s){var g=s.getAttribute("data-dtg");s.classList.toggle("dt-off",!(g==="pin"||k==="all"||g===k));});
    bar.querySelectorAll("[data-dt]").forEach(function(b){var on=b.getAttribute("data-dt")===k;b.classList.toggle("on",on);b.setAttribute("aria-selected",String(on));b.tabIndex=on?0:-1;}); /* v3.0.16 (audit): one Tab stop for the tab bar; the arrow keys move between the tabs */grid.setAttribute("data-dt",k);}
  bar.querySelectorAll("[data-dt]").forEach(function(b){b.addEventListener("click",function(){var k=b.getAttribute("data-dt");lsSet("of_data_tab",k);show(k);});
    b.addEventListener("keydown",function(e){if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;var bs=[].slice.call(bar.querySelectorAll("[data-dt]")),i=bs.indexOf(b),n=bs[(i+(e.key==="ArrowRight"?1:bs.length-1))%bs.length];n.focus();n.click();e.preventDefault();});});
  show(cur);
  /* some cards arrive a moment later (the backup list is read from the browser's store first): group them as they come,
     keep them under the tab bar, and show or hide them with the tab in force */
  if(window.MutationObserver){var mo=new MutationObserver(function(){if(!document.body.contains(grid)){mo.disconnect();return;}
    Array.prototype.forEach.call(grid.children,function(c){if(!c.matches("section.v")||c.hasAttribute("data-dtg"))return;var g=dtGroupOf(c);c.setAttribute("data-dtg",g);secs.push(c);
      if(g!=="pin"&&(bar.compareDocumentPosition(c)&Node.DOCUMENT_POSITION_PRECEDING))grid.insertBefore(c,bar.nextSibling);
      var k=grid.getAttribute("data-dt")||cur;c.classList.toggle("dt-off",!(g==="pin"||k==="all"||g===k));});});
    mo.observe(grid,{childList:true});}}
var _pgDataDT=pgData;pgData=function(el){_pgDataDT(el);try{dtApply(el);}catch(e){console.error(e);}};
/* a link elsewhere that points to a card on the Data page opens its tab */
function dtOpenFor(id){var el=document.getElementById(id),sec=el&&el.closest("section.v[data-dtg]");if(!sec)return;var g=sec.getAttribute("data-dtg");if(g==="pin")return;var b=document.querySelector('.dt-tabs [data-dt="'+g+'"]');if(b&&!sec.offsetParent)b.click();}
if(window.__TEST__)window.__DT={groups:function(){return [].map.call(document.querySelectorAll("#page section.v[data-dtg]"),function(s){return [(s.querySelector(".vt h3")||{}).textContent,s.getAttribute("data-dtg"),!s.classList.contains("dt-off")];});},tab:dtTab};
